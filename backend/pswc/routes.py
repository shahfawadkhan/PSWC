"""HTTP routes (the 'doors' the web page calls)."""
import io
import numpy as np
import pandas as pd
from flask import Blueprint, jsonify, request, send_file

from . import cdfview, pulsations
from .cdf import write_cdf
from .cleaning import METHODS, clean_column, noise
from .cleaning.outliers import apply_outliers
from .cleaning.steps import correct_steps
from .config import (DEFAULT_OUTLIER_WINDOW_S, DEFAULT_SMOOTH_WINDOW_S, INSTRUMENT_NAMES, LT_OFFSET_HOURS, MAX_DAYS,
                     AUX_COLUMNS, STATIONS, UNITS)
from .plotdata import decimate, pack
from .readers import load
from .store import get, put

bp = Blueprint("api", __name__, url_prefix="/api")

def _zone():
    """Time zone the page wants to see: 'utc' or 'lt' (Pakistan local time = UTC + 5)."""
    z = request.args.get("zone", "utc").lower()
    return z if z in ("utc", "lt") else "utc"

def _offset(zone):
    return pd.Timedelta(hours=LT_OFFSET_HOURS) if zone == "lt" else pd.Timedelta(0)

def _pad_seconds(o, sm, st=None):
    """Extra data taken around a selected range so the window edges are not distorted."""
    stp = (st.get("window_s") or 120) + (st.get("max_transition_s") or 30) if st and st.get("enabled") else 0
    return 1.5 * max(o.get("window_s") or 0, sm.get("window_s") or 0, 5 * (sm.get("halflife_s") or 0), stp)

def _suffix(ops):
    return "clsm" if {"cl", "sm"} <= ops else "cl" if "cl" in ops else "sm" if "sm" in ops else ""

def _summary(i, d):
    df, lt = d["raw"], _offset("lt")
    dt = float(np.median(np.diff(df.index.values[:200000])) / np.timedelta64(1, "s"))
    big = np.diff(df.index.values) > np.timedelta64(int(max(3 * dt, 1) * 1e9), "ns")
    files = [dict(index=k, name=f["name"], rows=f["rows"], start_utc=str(f["start"]), end_utc=str(f["end"]),
                  start_lt=str(f["start"] + lt), end_lt=str(f["end"] + lt)) for k, f in enumerate(d["files"])]
    return dict(id=i, instrument=d["kind"], native=d["native"], station=d["station"], station_name=STATIONS.get(d["station"]),
                rows=len(df), start_utc=str(df.index[0]), end_utc=str(df.index[-1]),
                start_lt=str(df.index[0] + lt), end_lt=str(df.index[-1] + lt), sampling_s=dt, columns=list(df.columns),
                missing={c: int(df[c].isna().sum()) for c in df.columns}, gaps=int(big.sum()), files=files, max_days=MAX_DAYS[d["kind"]],
                units={c: UNITS.get(c, "") for c in df.columns}, duplicates=d["duplicates"],
                default_windows={"outlier": DEFAULT_OUTLIER_WINDOW_S[d["kind"]], "smooth": DEFAULT_SMOOTH_WINDOW_S[d["kind"]]},
                pulsation_bands=pulsations.available(dt))       # Pi/Pc bands this sampling rate can resolve (one day)

@bp.get("/methods")
def methods():
    return jsonify(METHODS)

@bp.get("/stations")
def stations():
    return jsonify([{"code": c, "name": n} for c, n in STATIONS.items()])

def _new_dataset(files, instrument="auto", pick="auto"):
    kind, native, df, spans, guess, dups = load(files, instrument)
    code = guess if pick == "auto" else pick
    d = {"raw": df, "clean": None, "mask": None, "kind": kind, "native": native, "files": spans, "ops": set(), "duplicates": dups,
         "station": code if code in STATIONS else None}          # data is stored in UTC
    return _summary(put(d), d)


@bp.post("/upload")
def upload():
    files = [(f.filename, f.read()) for f in request.files.getlist("files")]
    return jsonify(_new_dataset(files, request.form.get("instrument", "auto"), request.form.get("station", "auto")))

def _col_steps(st, c):
    """Step settings for one column: the steps the user switched off (UTC times) for that column only."""
    return {**st, "skip": (st.get("skip_utc") or {}).get(c, [])} if st else st


def _apply_run(d, run):
    """Apply one cleaning run {columns, outlier, smooth, steps, range_utc}. Whole-data runs start again from the raw data;
    range runs change only their range and keep earlier cleaning elsewhere. Returns the run's report."""
    raw, o, sm, rng, st = d["raw"], dict(run["outlier"]), run["smooth"], run["range_utc"], run.get("steps") or {}
    if rng:
        a, e = rng
        o["range_utc"] = (a, e)
    if not rng or d["clean"] is None:
        d["clean"], d["mask"], d["ops"] = raw.copy(), pd.DataFrame(False, index=raw.index, columns=raw.columns), set()
    pad = pd.Timedelta(seconds=_pad_seconds(o, sm, st)) if rng else None
    report = []
    for c in run["columns"]:
        s = raw[c]
        if rng:
            x, m, steps = clean_column(s.loc[a - pad:e + pad], o, sm, _col_steps(st, c))
            x, m = x.loc[a:e], m.loc[a:e]
            steps = [p for p in steps if a <= p["t"] <= e]
            d["clean"].loc[x.index, c] = x.to_numpy()            # only this range changes; the rest of the cleaned data is kept
            d["mask"].loc[m.index, c] = m.to_numpy()
            s = s.loc[a:e]
        else:
            x, m, steps = clean_column(s, o, sm, _col_steps(st, c))
            d["clean"][c], d["mask"][c] = x, m
        report.append({"column": c, "unit": UNITS.get(c, ""), "outliers": int(m.sum()), "outlier_pct": round(100 * float(m.mean()), 3) if len(m) else 0.0,
                       "noise_before": noise(s), "noise_after": noise(x), "steps": len(steps),
                       "step_sizes": [round(p["size"], 2) for p in steps]})
    if o.get("method", "none") != "none" or st.get("enabled"): d["ops"].add("cl")
    if sm.get("method", "none") != "none": d["ops"].add("sm")
    return report


def _replay(d):
    """Rebuild the cleaned data from the raw data by applying the kept runs in order (used by undo / redo)."""
    d["clean"] = d["mask"] = None
    d["ops"] = set()
    for run in d.setdefault("runs", []):
        _apply_run(d, run)


def _state(d):
    return {"ops": sorted(d["ops"]), "runs": len(d.get("runs", [])), "redo": len(d.get("redo", []))}


@bp.post("/datasets/<i>/process")
def process(i):
    d, b = get(i), request.get_json()
    off = _offset((b.get("zone") or "utc").lower())
    rng = b.get("range")
    if rng:                                                      # clean only a part: times arrive in the zone the page shows
        a, e = pd.Timestamp(rng["start"]) - off, pd.Timestamp(rng["end"]) - off
        if a >= e:
            raise ValueError("The end of the range must be after its start.")
        rng = (a, e)
    elif b["outlier"].get("method") == "manual":
        raise ValueError("Manual removal needs a selected time range.")
    st = dict(b.get("steps") or {})
    st["skip_utc"] = {c: [str(pd.Timestamp(t) - off) for t in ts] for c, ts in (st.pop("skip", None) or {}).items()}   # page sends shown-zone times
    run = {"columns": list(b["columns"]), "outlier": dict(b["outlier"]), "smooth": dict(b["smooth"]), "steps": st, "range_utc": rng}
    report = _apply_run(d, run)
    d.setdefault("runs", []).append(run)
    d["redo"] = []                                               # a new run discards what was undone
    return jsonify(report=report, **_state(d))


@bp.post("/datasets/<i>/undo")
def undo(i):
    """Take back the last applied run: the cleaned data is rebuilt from the raw data without it."""
    d = get(i)
    if not d.get("runs"):
        raise ValueError("Nothing to undo.")
    d.setdefault("redo", []).append(d["runs"].pop())
    _replay(d)
    return jsonify(**_state(d))


@bp.post("/datasets/<i>/redo")
def redo(i):
    """Apply again the run that was last undone."""
    d = get(i)
    if not d.get("redo"):
        raise ValueError("Nothing to redo.")
    run = d["redo"].pop()
    _apply_run(d, run)
    d.setdefault("runs", []).append(run)
    return jsonify(**_state(d))

@bp.post("/datasets/<i>/detect")
def detect(i):
    """Step 1 of cleaning: find steps (if step correction is on) and outliers with the chosen settings, without changing
    any data. Returns, per column: outlier count and positions, and the steps (time, size). Times in the zone shown."""
    d, b = get(i), request.get_json()
    raw, off = d["raw"], _offset((b.get("zone") or "utc").lower())
    o, rng, st = dict(b["outlier"]), b.get("range"), dict(b.get("steps") or {})
    find_out = o.get("method", "none") not in ("none", "manual")
    if not find_out and not st.get("enabled"):
        raise ValueError("Choose an outlier method or turn on step correction to detect anything.")
    a = e = pad = None
    if rng:
        a, e = pd.Timestamp(rng["start"]) - off, pd.Timestamp(rng["end"]) - off
        pad = pd.Timedelta(seconds=_pad_seconds(o, {}, st))
    out = {}
    for c in b["columns"]:
        s = raw[c].loc[a - pad:e + pad] if rng else raw[c]
        steps, s0 = [], s
        if st.get("enabled"):
            s0, _, steps = correct_steps(s, {**st, "skip": []})   # all steps are listed; the page lets the user switch some off
            if rng:
                steps = [p for p in steps if a <= p["t"] <= e]
        m = (apply_outliers(s0, o)[1] if find_out else pd.Series(False, index=s.index)) & s.notna()
        if rng:
            m = m.loc[a:e]
        hit = s[m.reindex(s.index, fill_value=False)]                # drawn on the raw line
        hit = hit.iloc[:: max(1, len(hit) // 3000)]                  # enough points to draw
        out[c] = {"count": int(m.sum()), **pack(hit.index + off, hit.to_numpy(float)),
                  "steps": [{"t": str(p["t"] + off)[:19], "size": round(p["size"], 3), "before": round(p["before"], 3),
                             "after": round(p["after"], 3)} for p in steps]}
    return jsonify(out)


@bp.post("/datasets/<i>/reset")
def reset(i):
    d = get(i)
    d["clean"] = d["mask"] = None
    d["ops"] = set()
    d["runs"], d["redo"] = [], []
    return jsonify(ok=True)

@bp.get("/datasets/<i>/pulsations")
def pulsation_view(i):
    """FFT band-pass of the chosen components, spectrogram and detected events for one Pi/Pc band, in the plot window.
    Extra data around the window is used so the filter edges do not distort it; events outside the window are dropped."""
    d, zone, a = get(i), _zone(), request.args
    off = _offset(zone)
    df = d["clean"] if a.get("which") == "clean" and d["clean"] is not None else d["raw"]
    start, end = pd.Timestamp(a["start"]) - off, pd.Timestamp(a["end"]) - off
    hi = pulsations.BANDS.get(a.get("band"), (0, 600))[1]
    pad = pd.Timedelta(seconds=min(3 * hi, 3600))
    cols = [c for c in a.get("cols", "").split("|") if c in df.columns] or [c for c in df.columns if c not in AUX_COLUMNS][:3]
    res = pulsations.analyse(df.loc[start - pad:end + pad], cols, a.get("band", "Pc3"), k=float(a.get("k", 5)), offset=off)
    lo_s, hi_s = str(start + off)[:19], str(end + off)[:19]
    res["events"] = [e for e in res["events"] if e["end"] >= lo_s and e["start"] <= hi_s]
    res["units"] = {c: UNITS.get(c, "") for c in cols}
    return jsonify(res)


@bp.get("/datasets/<i>/spectrum")
def spectrum_view(i):
    """FFT amplitude spectrum (nT against period) of the chosen components over the plot window, with band RMS amplitudes."""
    d, zone, a = get(i), _zone(), request.args
    off = _offset(zone)
    df = d["clean"] if a.get("which") == "clean" and d["clean"] is not None else d["raw"]
    start, end = pd.Timestamp(a["start"]) - off, pd.Timestamp(a["end"]) - off
    cols = [c for c in a.get("cols", "").split("|") if c in df.columns] or [c for c in df.columns if c not in AUX_COLUMNS][:3]
    res = pulsations.spectrum(df.loc[start:end], cols)
    res["units"] = {c: UNITS.get(c, "") for c in cols}
    return jsonify(res)


@bp.get("/datasets/<i>/series")
def series(i):
    d, c, zone = get(i), request.args["col"], _zone()
    off = _offset(zone)
    a, e = request.args.get("start"), request.args.get("end")
    if a and e:   # the page sends the zoom range in the zone it is showing
        a, e = pd.Timestamp(a) - off, pd.Timestamp(e) - off
        sl = lambda s: s.loc[a:e]
    else:
        sl = lambda s: s

    def shown(s):   # reduced for plotting, times moved to the shown zone
        idx, v = decimate(s)
        return pack(idx + off, v)

    std = request.args.get("std") == "1"          # comparison mode: common components (H, D, Z, F) in common units
    if c not in d["raw"].columns and not std:
        raise ValueError(f"Column {c} is not in this dataset.")
    raw = sl(_component(d["raw"], c, d["kind"]) if std else d["raw"][c])
    out = {"raw": shown(raw), "clean": None, "out": None, "diff": None,
           "unit": STD_UNITS.get(c, "") if std else UNITS.get(c, "")}
    if d["clean"] is not None and (std or c in d["mask"]):
        cl = sl(_component(d["clean"], c, d["kind"]) if std else d["clean"][c])
        out["clean"] = shown(cl)
        # what the cleaning changed (raw - cleaned); at removed points the cleaned line is bridged, so the spike size shows
        out["diff"] = shown(raw - cl.reindex(raw.index).interpolate(method="time", limit_area="inside"))
        if not std:
            hit = raw[sl(d["mask"][c]).reindex(raw.index, fill_value=False)]
            hit = hit.iloc[:: max(1, len(hit) // 1500)]
            out["out"] = pack(hit.index + off, hit.to_numpy(float))
    return jsonify(out)


STD_UNITS = {"X": "nT", "Y": "nT", "Z": "nT", "H": "nT", "F": "nT", "D": "deg", "I": "deg"}


def _component(df, c, kind):
    """A component in common units for comparing instruments: X, Y, Z, H, F in nT; D, I in degrees.
    H, D, F and I are calculated from X, Y, Z when the instrument does not record them."""
    has = lambda *k: all(x in df.columns for x in k)
    if c == "D":
        if kind == "lama" and "D" in df: return df["D"] / 60.0              # LAMA D is in arc-minutes
        if has("X", "Y"): return np.degrees(np.arctan2(df["Y"], df["X"]))
        if "Dec" in df: return df["Dec"]
    if c == "I":
        if "Inc" in df: return df["Inc"]
        if has("X", "Y", "Z"): return np.degrees(np.arctan2(df["Z"], np.hypot(df["X"], df["Y"])))
        if has("H", "Z"): return np.degrees(np.arctan2(df["Z"], df["H"]))
    if c == "H":
        if "H" in df: return df["H"]
        if has("X", "Y"): return np.hypot(df["X"], df["Y"])
    if c == "F":
        if "F" in df: return df["F"]
        if has("X", "Y", "Z"): return np.sqrt(df["X"] ** 2 + df["Y"] ** 2 + df["Z"] ** 2)
        if has("H", "Z"): return np.hypot(df["H"], df["Z"])
    if c in ("X", "Y") and has("H", "D") and c not in df:
        dd = np.radians(df["D"] / (60.0 if kind == "lama" else 1.0))
        return df["H"] * (np.cos(dd) if c == "X" else np.sin(dd))
    if c in df:
        return df[c]
    raise ValueError(f"{c} is not available for this instrument.")


@bp.get("/datasets/<i>/components")
def components(i):
    """Common components this dataset can provide for comparison (recorded or calculated)."""
    d = get(i)
    ok = []
    for c in ("X", "Y", "Z", "H", "D", "F", "I"):
        try:
            _component(d["raw"].iloc[:5], c, d["kind"])
            ok.append(c)
        except (ValueError, KeyError):
            pass
    return jsonify(ok)

def _export_selection(d, zone):
    """The working data for an export: scope=file (one original file), window (the plot window) or all; raw or cleaned."""
    which, scope, off = request.args.get("which", "raw"), request.args.get("scope", "all"), _offset(zone)
    use_clean = which == "clean" and d["clean"] is not None
    df = d["clean"] if use_clean else d["raw"]
    code = d["station"] or INSTRUMENT_NAMES[d["kind"]]
    if scope == "file":
        f = d["files"][int(request.args["file"])]
        df, base = df.loc[f["start"]:f["end"]], f["name"].rsplit(".", 1)[0]
    elif scope == "window":
        a, e = pd.Timestamp(request.args["start"]) - off, pd.Timestamp(request.args["end"]) - off
        df, base = df.loc[a:e - pd.Timedelta(microseconds=1)], f"{code}_{a + off:%Y%m%d}_{e + off - pd.Timedelta(seconds=1):%Y%m%d}_{zone.upper()}"
    else:
        base = f"{code}_all"
    return df, use_clean, base


def _make_cdf(i):
    d = get(i)
    df, use_clean, _ = _export_selection(d, _zone())
    ops = "; ".join(t for o, t in (("cl", "outliers removed"), ("sm", "smoothed")) if use_clean and o in d["ops"])
    return write_cdf(df, d["kind"], d["station"], 2 if use_clean else 1, ops)


@bp.get("/datasets/<i>/cdf")
def cdf(i):
    """The working data as a CDF file (ImagCDF 1.3 + ISTP). Level 1 = raw, level 2 = cleaned. Times are always UTC."""
    name, data = _make_cdf(i)
    return send_file(io.BytesIO(data), mimetype="application/x-cdf", as_attachment=True, download_name=name)


# ---------------- CDF viewer: open a file once, then ask for summary, plot data, records, checks, conversions ----------------
@bp.get("/datasets/<i>/cdf/view")
def cdf_view(i):
    """Open the CDF the portal would write for the working data (no download needed)."""
    name, data = _make_cdf(i)
    return jsonify(cdfview.summary(cdfview.open_cdf(data, name)))


@bp.post("/cdf/open")
def cdf_open():
    """Open any .cdf file in the viewer (it is not added to the datasets)."""
    f = request.files.get("file")
    if not f or not f.filename.lower().endswith(".cdf"):
        raise ValueError("Choose a .cdf file.")
    return jsonify(cdfview.summary(cdfview.open_cdf(f.read(), f.filename)))


@bp.get("/cdf/<tok>/series")
def cdf_series(tok):
    cols = [c for c in request.args.get("cols", "").split("|") if c]
    return jsonify(cdfview.series(tok, cols, request.args.get("start"), request.args.get("end")))


@bp.get("/cdf/<tok>/rows")
def cdf_rows(tok):
    a = request.args
    return jsonify(cdfview.rows(tok, a["time"], a.get("offset", 0), min(int(a.get("limit", 100)), 1000), a.get("at")))


@bp.get("/cdf/<tok>/validate")
def cdf_validate(tok):
    return jsonify(cdfview.validate(tok))


@bp.get("/cdf/<tok>/file/<fmt>")
def cdf_file(tok, fmt):
    """Download the open file as .cdf, as CSV (all variables) or as a skeleton table (.skt)."""
    f, stem = cdfview.get(tok), cdfview.get(tok)["name"].rsplit(".", 1)[0]
    if fmt == "cdf":
        return send_file(io.BytesIO(f["raw"]), mimetype="application/x-cdf", as_attachment=True, download_name=f["name"])
    if fmt == "csv":
        return send_file(io.BytesIO(cdfview.to_csv(tok)), mimetype="text/csv", as_attachment=True, download_name=f"{stem}.csv")
    if fmt == "skt":
        return send_file(io.BytesIO(cdfview.to_skt(tok)), mimetype="text/plain", as_attachment=True, download_name=f"{stem}.skt")
    raise ValueError("Unknown format.")


@bp.post("/cdf/<tok>/process")
def cdf_process(tok):
    """Send an open CDF into the portal as a dataset (to plot, clean and export)."""
    f = cdfview.get(tok)
    return jsonify(_new_dataset([(f["name"], f["raw"])]))


@bp.get("/datasets/<i>/csv")
def csv(i):
    """scope=file (one original file), window (the plot window as one file) or all. Cleaned files get _cl, _sm or _clsm."""
    d, zone = get(i), _zone()
    off = _offset(zone)
    df, use_clean, base = _export_selection(d, zone)
    tag = _suffix(d["ops"]) if use_clean else ""
    df = df.copy()
    df.index = df.index + off
    df.index.name = f"time_{zone}"
    buf = io.BytesIO(df.to_csv(date_format="%Y-%m-%dT%H:%M:%S.%f", float_format="%.3f").encode())
    return send_file(buf, mimetype="text/csv", as_attachment=True, download_name=f"{base}_{tag or 'raw'}.csv")
