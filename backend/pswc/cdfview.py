"""CDF viewer service: opens any CDF once, keeps it in memory, and answers the viewer's questions
(summary, plot data for any time range, paged records, standards check, conversions)."""
import io
import os
import re
import tempfile
import threading
import uuid
from collections import OrderedDict

import cdflib
import numpy as np
import pandas as pd
from cdflib.epochs import CDFepoch

from .plotdata import decimate, pack

OPEN = OrderedDict()                          # token -> parsed file; only the last few are kept
MAX_OPEN = 8
LOCK = threading.Lock()
TIME_TYPES = ("CDF_TIME_TT2000", "CDF_EPOCH", "CDF_EPOCH16")


# ---------------------------------------------------------------- parsing
def _plain(v, dtype=""):
    """numpy / CDF values -> text or numbers for the page. Time values become ISO strings."""
    if dtype in TIME_TYPES:
        try:
            return [str(s) for s in np.atleast_1d(CDFepoch.encode(np.atleast_1d(v)))]
        except Exception:
            pass
    if isinstance(v, (str, bytes)):
        return [v.decode(errors="replace") if isinstance(v, bytes) else v]
    out = []
    for x in np.atleast_1d(np.asarray(v, dtype=object)).ravel():
        if isinstance(x, (float, np.floating)):
            out.append(None if not np.isfinite(x) else float(x))
        elif isinstance(x, (int, np.integer)):
            out.append(int(x))
        else:
            out.append(str(x))
    return out


def _parse(raw, name):
    path = os.path.join(tempfile.mkdtemp(prefix="pswc_view_"), "f.cdf")
    with open(path, "wb") as f:
        f.write(raw)
    c = None
    try:
        c = cdflib.CDF(path)
        info = c.cdf_info()
        glob, gtypes = {}, {}
        for k in c.globalattsget():
            vals = []
            for e in range(max(c.attinq(k).max_gr_entry + 1, 1)):
                try:
                    a = c.attget(k, e)
                except Exception:
                    continue
                vals += _plain(a.Data, a.Data_Type)
                gtypes[k] = a.Data_Type
            glob[k] = vals
        meta, times, data = [], {}, {}
        for v in list(info.zVariables) + list(info.rVariables):
            q = c.varinq(v)
            dtype, recs = q.Data_Type_Description, q.Last_Rec + 1
            raw_at = c.varattsget(v)
            attrs = {k: ", ".join("" if x is None else str(x) for x in _plain(val, dtype if (dtype in TIME_TYPES and k in ("FILLVAL", "VALIDMIN", "VALIDMAX")) else ""))
                     for k, val in raw_at.items()}
            m = {"name": v, "type": dtype, "records": recs, "dims": list(q.Dim_Sizes), "compressed": bool(q.Compress),
                 "rec_vary": bool(q.Rec_Vary), "zvar": q.Var_Type == "zVariable", "attrs": attrs, "columns": []}
            meta.append(m)
            if not recs or not q.Rec_Vary:
                continue
            if dtype in TIME_TYPES:
                try:
                    times[v] = pd.DatetimeIndex(CDFepoch.to_datetime(c.varget(v)))
                    m["time"] = True
                except Exception:
                    pass
                continue
            if dtype in ("CDF_CHAR", "CDF_UCHAR") or len(q.Dim_Sizes) > 1:
                continue
            arr = np.asarray(c.varget(v), dtype=float)
            fill = raw_at.get("FILLVAL")
            fillv = float(np.ravel(fill)[0]) if fill is not None and np.size(fill) else None
            if arr.ndim == 1:
                cols = {v: arr}
            else:                                         # vector variable: one column per component, named by its labels
                labels = None
                ptr = raw_at.get("LABL_PTR_1")
                if ptr and ptr in info.zVariables:
                    try:
                        labels = [str(s).strip() for s in np.ravel(c.varget(ptr))]
                    except Exception:
                        labels = None
                cols = {f"{v}[{labels[i] if labels and i < len(labels) else i}]": arr[:, i] for i in range(arr.shape[1])}
            for comp, (cn, a) in enumerate(cols.items()):
                a = a.copy()
                bad = ~np.isfinite(a)
                if fillv is not None:
                    bad |= np.isclose(a, fillv)
                a[bad] = np.nan
                data[cn] = {"values": a, "var": v, "comp": comp if arr.ndim > 1 else 0, "units": attrs.get("UNITS", ""),
                            "depend": raw_at.get("DEPEND_0"), "depend_time": raw_at.get("DEPEND_TIME"),
                            "data": attrs.get("VAR_TYPE") == "data"}
                m["columns"].append(cn)
        # THEMIS-style files: DEPEND_0 is a virtual epoch without records; the real times are Unix seconds in DEPEND_TIME
        for cn, d in list(data.items()):
            dt_ = d.get("depend_time")
            if d["depend"] not in times and dt_ in data and dt_ not in times:
                secs = data[dt_]["values"]
                times[dt_] = pd.DatetimeIndex(pd.to_datetime(np.where(np.isfinite(secs), secs, 0) * 1e9, unit="ns"))
                next(m for m in meta if m["name"] == dt_)["time"] = True
            if d["depend"] not in times and dt_ in times:
                d["depend"] = dt_
        for k in list(data):
            if k in times:
                del data[k]                                   # a time variable is not plotted as data
        # attach each column to a time variable of the same length
        for cn, d in data.items():
            t = d["depend"] if d["depend"] in times and len(times[d["depend"]]) == len(d["values"]) else \
                next((k for k, ti in times.items() if len(ti) == len(d["values"])), None)
            d["time"] = t
        return {"name": name, "raw": raw, "size": len(raw), "version": str(info.Version), "majority": str(info.Majority),
                "encoding": str(info.Encoding), "checksum": bool(info.Checksum), "glob": glob, "gtypes": gtypes,
                "meta": meta, "times": times, "data": {k: d for k, d in data.items() if d["time"]}}
    finally:
        del c
        try:
            os.remove(path)
        except OSError:
            pass


def open_cdf(raw, name):
    """Parse once and keep it; returns a token for later requests."""
    f = _parse(raw, name)
    tok = uuid.uuid4().hex[:10]
    with LOCK:
        OPEN[tok] = f
        while len(OPEN) > MAX_OPEN:
            OPEN.popitem(last=False)
    return tok


def get(tok):
    with LOCK:
        if tok not in OPEN:
            raise LookupError("This CDF is no longer open (the server may have restarted). Open it again.")
        OPEN.move_to_end(tok)
        return OPEN[tok]


# ---------------------------------------------------------------- answers
def _stats(a):
    g = a[np.isfinite(a)]
    return {"min": float(g.min()) if g.size else None, "max": float(g.max()) if g.size else None,
            "mean": float(g.mean()) if g.size else None, "std": float(g.std()) if g.size > 1 else None,
            "missing": int((~np.isfinite(a)).sum()), "count": int(a.size)}


def _coverage(t, a, buckets=160):
    """Share of valid samples in equal time slices, for the quality timeline (1 = complete, 0 = all missing)."""
    if not len(t):
        return []
    edges = np.linspace(t[0].value, t[-1].value + 1, buckets + 1)
    k = np.clip(np.searchsorted(edges, t.asi8, side="right") - 1, 0, buckets - 1)
    tot = np.bincount(k, minlength=buckets)
    ok = np.bincount(k, weights=np.isfinite(a).astype(float), minlength=buckets)
    return [None if n == 0 else round(o / n, 3) for o, n in zip(ok, tot)]


def summary(tok):
    f = get(tok)
    meta = []
    for m in f["meta"]:
        mm = {k: v for k, v in m.items()}
        mm["stats"] = {cn: _stats(f["data"][cn]["values"]) for cn in m["columns"] if cn in f["data"]}
        meta.append(mm)
    times = {k: {"records": len(t), "first": str(t[0]) if len(t) else None, "last": str(t[-1]) if len(t) else None,
                 "step_s": float(np.median(np.diff(t.asi8[:200000])) / 1e9) if len(t) > 1 else None} for k, t in f["times"].items()}
    cols = [{"name": cn, "var": d["var"], "units": d["units"], "time": d["time"], "data": d["data"],
             "coverage": _coverage(f["times"][d["time"]], d["values"])} for cn, d in f["data"].items()]
    return {"token": tok, "name": f["name"], "size": f["size"], "version": f["version"], "majority": f["majority"],
            "encoding": f["encoding"], "checksum": f["checksum"], "globals": f["glob"], "variables": meta,
            "times": times, "columns": cols}


def series(tok, names, start=None, end=None, n=4000):
    """Plot data for the chosen columns: reduced for the whole file, full resolution once zoomed in far enough."""
    f = get(tok)
    out = {}
    for cn in names:
        d = f["data"].get(cn)
        if not d:
            continue
        s = pd.Series(d["values"], index=f["times"][d["time"]])
        if start and end:
            s = s.loc[pd.Timestamp(start):pd.Timestamp(end)]
        idx, v = decimate(s, n)
        out[cn] = {**pack(idx, v), "units": d["units"], "stats": _stats(s.to_numpy(float)), "full": len(s) <= n}
    return out


def rows(tok, tvar, offset=0, limit=100, at=None):
    """One page of records for a time variable (all its columns), optionally starting at a given time."""
    f = get(tok)
    t = f["times"][tvar]
    cols = [cn for cn, d in f["data"].items() if d["time"] == tvar]
    if at:
        offset = int(np.searchsorted(t.asi8, pd.Timestamp(at).value))
    offset = max(0, min(int(offset), max(len(t) - 1, 0)))
    sl = slice(offset, offset + int(limit))
    body = [[str(ts)] + [None if not np.isfinite(x) else round(float(x), 6) for x in vals]
            for ts, *vals in zip(t[sl], *[f["data"][cn]["values"][sl] for cn in cols])]
    return {"time": tvar, "columns": cols, "offset": offset, "total": len(t), "rows": body}


def to_csv(tok):
    f = get(tok)
    frames = []
    for tvar, t in f["times"].items():
        cols = {cn: d["values"] for cn, d in f["data"].items() if d["time"] == tvar}
        if cols:
            frames.append(pd.DataFrame(cols, index=t.rename(f"{tvar} (UTC)")))
    df = pd.concat(frames, axis=1) if frames else pd.DataFrame()
    return df.to_csv(date_format="%Y-%m-%dT%H:%M:%S.%f", float_format="%.6g").encode()


def to_skt(tok):
    """A skeleton-table style text listing of all metadata (the format NASA's skeleton tools use)."""
    f = get(tok)
    q = lambda s: '"' + str(s).replace('"', "'") + '"'
    L = [f'! Skeleton table for the "{f["name"]}" CDF.', "! Written by the PSWC CDF viewer.", "", "#header", "",
         f"                       CDF NAME: {f['name']}", f"                  DATA ENCODING: {f['encoding']}",
         f"                       MAJORITY: {f['majority'].upper().replace('_MAJOR', '')}", "", "#GLOBALattributes", ""]
    for k, vals in f["glob"].items():
        t = f["gtypes"].get(k, "CDF_CHAR")
        for i, v in enumerate(vals or [""]):
            L.append(f"  {q(k) if i == 0 else '':<28} {i + 1}:    {t:<16} {{ {q(v) if t == 'CDF_CHAR' else v} }}" + (" ." if i == len(vals) - 1 else ""))
    L += ["", "#zVariables", ""]
    for m in f["meta"]:
        L.append(f"  {q(m['name'])}")
        L.append(f"                  {m['type']:<16} 1   {len(m['dims'])}   {' '.join(map(str, m['dims'])) or ' '}   {'T' if m['rec_vary'] else 'F'}")
        for k, v in m["attrs"].items():
            L.append(f"    {q(k):<22} {{ {q(v)} }}")
        L.append("")
    L.append("#end")
    return "\n".join(L).encode()


# ---------------------------------------------------------------- standards check
IMAG_REQ = ["FormatDescription", "FormatVersion", "Title", "IagaCode", "ElementsRecorded", "PublicationLevel", "PublicationDate",
            "ObservatoryName", "Latitude", "Longitude", "Elevation", "Institution", "StandardLevel", "Source"]
IMAG_OPT = ["VectorSensOrient", "TermsOfUse", "StandardName", "StandardVersion", "UniqueIdentifier", "LeapSecondLastUpdated"]
ISTP_REQ = ["Data_type", "Data_version", "Descriptor", "Logical_file_id", "Logical_source", "Logical_source_description",
            "PI_name", "PI_affiliation", "Source_name", "TEXT"]
ISTP_REC = ["Project", "Discipline", "Instrument_type", "Mission_group", "Acknowledgement", "Rules_of_use", "Generation_date",
            "MODS", "Time_resolution"]
INSTRUMENT_TYPES = {"Activity Indices", "Dust and Debris", "Electric Fields (space)", "Engineering", "Ephemeris/Attitude/Ancillary",
                    "Ground-Based HF-Radars", "Ground-Based Imagers", "Ground-Based Magnetometers, Riometers, Sounders",
                    "Ground-Based VLF/ELF/ULF, Photometers", "Housekeeping", "Imaging and Remote Sensing (ITM/Earth)",
                    "Imaging and Remote Sensing (Magnetosphere/Earth)", "Imaging and Remote Sensing (Sun)", "Magnetic Fields (Balloon)",
                    "Magnetic Fields (space)", "Particles (space)", "Plasma and Solar Wind", "Radio and Plasma Waves (space)"}


def validate(tok):
    f = get(tok)
    g, meta = f["glob"], {m["name"]: m for m in f["meta"]}
    res = []

    def add(std, level, title, detail=""):
        res.append({"standard": std, "level": level, "title": title, "detail": detail})

    def has(k):
        return bool(g.get(k)) and any(str(x).strip() for x in g[k])

    first = lambda k: str(g.get(k, [""])[0]).strip() if g.get(k) else ""

    # ---- general CDF
    add("CDF", "pass", f"Valid CDF file, library version {f['version']}", f"{f['majority'].replace('_', ' ')}, encoding {f['encoding']}")
    rv = [m["name"] for m in f["meta"] if not m["zvar"]]
    add("CDF", "warn" if rv else "pass", "Only zVariables used" if not rv else f"{len(rv)} rVariables (zVariables are recommended)", ", ".join(rv))
    add("CDF", "pass" if f["checksum"] else "info", "MD5 checksum present" if f["checksum"] else "No checksum (optional)")
    ct = [m["name"] for m in f["meta"] if m.get("time") and m["compressed"]]
    add("CDF", "warn" if ct else "pass", "Time variables not compressed" if not ct else "Time variables are compressed", ", ".join(ct))

    imag = has("FormatDescription") and "INTERMAGNET" in first("FormatDescription")

    # ---- time variables
    for tv, t in f["times"].items():
        v = t.asi8
        mono = bool(np.all(np.diff(v) > 0)) if len(v) > 1 else True
        add("ISTP", "pass" if mono else "fail", f"{tv}: times strictly increasing" if mono else f"{tv}: times not strictly increasing")
        tt = meta[tv]["type"] == "CDF_TIME_TT2000"
        if imag:
            if len(v) > 2:
                d = np.diff(v)
                step = np.median(d)
                irregular = int(np.sum(np.abs(d - step) > max(step * 0.01, 1)))
                add("ImagCDF", "pass" if irregular == 0 else "warn",
                    f"{tv}: regular {step / 1e9:g} s time steps" if not irregular else f"{tv}: {irregular:,} irregular time steps",
                    "ImagCDF expects a regular series with gaps written as fill values")
            add("ImagCDF", "pass" if tt else "fail", f"{tv}: type {meta[tv]['type']}", "" if tt else "ImagCDF time stamps must be CDF_TIME_TT2000")
        else:
            add("ISTP", "pass" if tt else "info", f"{tv}: type {meta[tv]['type']}", "" if tt else "CDF_TIME_TT2000 is recommended for new datasets")
    if f["times"] and "Epoch" not in f["times"]:
        add("ISTP", "info", "Time variable is not named 'Epoch'",
            "ImagCDF requires names like DataTimes, so this is expected" if imag else "ISTP tools often expect 'Epoch'")

    # ---- ImagCDF
    if not imag:
        add("ImagCDF", "info", "Not an ImagCDF file", "FormatDescription is not 'INTERMAGNET CDF Format'; ImagCDF checks skipped")
    else:
        miss = [k for k in IMAG_REQ if not has(k)]
        add("ImagCDF", "fail" if miss else "pass", f"All {len(IMAG_REQ)} required global attributes present" if not miss else f"{len(miss)} required global attributes missing", ", ".join(miss))
        miss_o = [k for k in IMAG_OPT if not has(k)]
        add("ImagCDF", "info", f"{len(IMAG_OPT) - len(miss_o)} of {len(IMAG_OPT)} optional attributes present", ", ".join(miss_o) and "not present: " + ", ".join(miss_o))
        add("ImagCDF", "pass" if first("FormatVersion") in ("1.1", "1.2", "1.3") else "warn", f"FormatVersion {first('FormatVersion') or '—'}")
        add("ImagCDF", "pass" if first("PublicationLevel") in ("1", "2", "3", "4") else "fail", f"PublicationLevel {first('PublicationLevel') or '—'}", "must be 1, 2, 3 or 4")
        add("ImagCDF", "pass" if first("StandardLevel") in ("None", "Partial", "Full") else "fail", f"StandardLevel {first('StandardLevel') or '—'}", "must be None, Partial or Full")
        if first("StandardLevel") == "Partial" and not has("PartialStandDesc"):
            add("ImagCDF", "fail", "PartialStandDesc missing", "required when StandardLevel is Partial")
        add("ImagCDF", "pass" if first("Source") in ("institute", "INTERMAGNET", "WDC") else "warn", f"Source {first('Source') or '—'}", "should be institute, INTERMAGNET or WDC")
        try:
            lat, lon = float(first("Latitude")), float(first("Longitude"))
            ok = -90 <= lat <= 90 and -180 <= lon <= 360
            add("ImagCDF", "pass" if ok else "fail", f"Location {lat}, {lon}", "" if ok else "latitude/longitude out of range")
        except ValueError:
            add("ImagCDF", "fail", "Latitude/Longitude are not numbers")
        el = first("ElementsRecorded")
        missing_v = [e for e in el if f"GeomagneticField{e}" not in meta]
        add("ImagCDF", "fail" if missing_v else "pass", f"Variables for elements '{el}' present" if not missing_v else f"No variable for element(s) {', '.join(missing_v)}")
        vec = any(set(s) <= set(el) for s in ("XYZ", "HDZ", "DIF"))
        add("ImagCDF", "pass" if vec else "warn", "Complete vector set (XYZ, HDZ or DIF)" if vec else "No complete vector set (XYZ, HDZ or DIF)")
        for name, m in meta.items():
            if not name.startswith("GeomagneticField"):
                continue
            need = [k for k in ("FIELDNAM", "UNITS", "FILLVAL", "VALIDMIN", "VALIDMAX", "DISPLAY_TYPE", "LABLAXIS") if k not in m["attrs"]]
            add("ImagCDF", "fail" if need else "pass", f"{name}: required attributes" + (" present" if not need else " missing"), ", ".join(need))
            if m["type"] not in ("CDF_DOUBLE", "CDF_REAL8"):
                add("ImagCDF", "warn", f"{name}: type {m['type']}", "ImagCDF uses CDF_DOUBLE")

    # ---- ISTP
    miss = [k for k in ISTP_REQ if not has(k)]
    add("ISTP", "fail" if miss else "pass", f"All {len(ISTP_REQ)} required global attributes present" if not miss else f"{len(miss)} required global attributes missing", ", ".join(miss))
    rec = [k for k in ISTP_REC if not has(k)]
    add("ISTP", "warn" if rec else "pass", f"All {len(ISTP_REC)} recommended global attributes present" if not rec else f"{len(rec)} recommended global attributes missing", ", ".join(rec))
    if has("Logical_file_id"):
        same = first("Logical_file_id") == re.sub(r"\.cdf$", "", f["name"], flags=re.I)
        add("ISTP", "pass" if same else "warn", "Logical_file_id matches the file name" if same else "Logical_file_id differs from the file name",
            "" if same else f"{first('Logical_file_id')} vs {f['name']}")
    if has("Instrument_type"):
        bad = [x for x in g["Instrument_type"] if x not in INSTRUMENT_TYPES]
        add("ISTP", "warn" if bad else "pass", "Instrument_type is an allowed value" if not bad else "Instrument_type not in the ISTP list", ", ".join(map(str, bad)))
    for name, m in meta.items():
        a, vt = m["attrs"], m["attrs"].get("VAR_TYPE", "")
        probs = []
        if vt not in ("data", "support_data", "metadata", "ignore_data"):
            probs.append("VAR_TYPE missing or invalid")
        for k in ("CATDESC", "FIELDNAM"):
            if k not in a:
                probs.append(f"{k} missing")
        if vt == "data":
            for k in ("DEPEND_0", "DISPLAY_TYPE", "FILLVAL", "VALIDMIN", "VALIDMAX"):
                if k not in a:
                    probs.append(f"{k} missing")
            if "FORMAT" not in a and "FORM_PTR" not in a:
                probs.append("FORMAT missing")
            if "UNITS" not in a and "UNIT_PTR" not in a:
                probs.append("UNITS missing")
            if "LABLAXIS" not in a and "LABL_PTR_1" not in a:
                probs.append("LABLAXIS missing")
            if a.get("DEPEND_0") and a["DEPEND_0"] not in meta:
                probs.append(f"DEPEND_0 points to missing variable {a['DEPEND_0']}")
            if a.get("DISPLAY_TYPE") and a["DISPLAY_TYPE"].split(">")[0] not in ("time_series", "spectrogram", "stack_plot", "image", "no_plot"):
                probs.append(f"DISPLAY_TYPE '{a['DISPLAY_TYPE']}' not allowed")
        lim = [(k, n) for k, n in (("CATDESC", 80), ("FIELDNAM", 30), ("LABLAXIS", 10), ("UNITS", 20)) if len(a.get(k, "")) > n]
        warns = [f"{k} longer than {n} characters" for k, n in lim]
        level = "fail" if probs else "warn" if warns else "pass"
        add("ISTP", level, f"{name}: variable attributes" + (" complete" if level == "pass" else ""), "; ".join(probs + warns))

    # ---- values against their valid range
    for cn, d in f["data"].items():
        a = f["meta"][[m["name"] for m in f["meta"]].index(d["var"])]["attrs"]
        try:                                              # vectors have one limit per component
            los, his = a["VALIDMIN"].split(","), a["VALIDMAX"].split(",")
            lo, hi = float(los[min(d["comp"], len(los) - 1)]), float(his[min(d["comp"], len(his) - 1)])
        except (KeyError, ValueError):
            continue
        v = d["values"]
        out = int(np.sum(np.isfinite(v) & ((v < lo) | (v > hi))))
        miss = int(np.sum(~np.isfinite(v)))
        add("Data", "warn" if out else "pass", f"{cn}: values within VALIDMIN..VALIDMAX" if not out else f"{cn}: {out:,} values outside {lo:g}..{hi:g}")
        if miss:
            add("Data", "info", f"{cn}: {miss:,} missing values ({100 * miss / max(len(v), 1):.2f} %)")

    counts = {k: sum(r["level"] == k for r in res) for k in ("pass", "warn", "fail", "info")}
    scored = counts["pass"] + counts["warn"] + counts["fail"]
    return {"score": round(100 * (counts["pass"] + 0.5 * counts["warn"]) / scored) if scored else 100, "counts": counts, "checks": res}
