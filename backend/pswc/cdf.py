"""CDF files: INTERMAGNET ImagCDF 1.3 layout with NASA ISTP attributes added, so one file satisfies both.

File names (one pattern for every instrument, only the instrument part changes):
    <station>_<instrument>_<coverage>_<cadence>_<level>.cdf      e.g. son_xianhuashun_20260801_pt1s_1.cdf
    coverage: YYYYMMDD (one day), YYYYMMDD_HH (one hour) or YYYYMMDD-YYYYMMDD (several days)
    cadence:  ISO 8601 (pt1s, pt5s, pt1m);  level: 1 = raw, 2 = edited (outliers removed / smoothed)
Times are TT2000 (UTC with leap seconds) and mark the START of each sample; the series is regular and gaps hold 99999.0.
"""
import datetime as dt
import os
import tempfile

import cdflib
import numpy as np
import pandas as pd
from cdflib.epochs import CDFepoch

from .config import (ACKNOWLEDGEMENT, CDF_CADENCE_S, CDF_ELEMENTS, CDF_ELEMENTS_RECORDED, CDF_TEMPERATURE, CENTRE,
                     INSTITUTION, INSTRUMENT_NAMES, PI_NAME, STATION_INFO, TERMS_OF_USE)

FILL = 99999.0                                    # ImagCDF missing-data value (outside every valid range)
TT2000, DOUBLE = 33, 45                           # CDF data type codes
TT2000_FILL = -9223372036854775808                # ISTP fill value for TT2000 (never used inside the time series)
TT2000_MIN = int(np.ravel(CDFepoch.parse("1900-01-01T00:00:00.000000000"))[0])
TT2000_MAX = int(np.ravel(CDFepoch.parse("2100-01-01T00:00:00.000000000"))[0])
ANGLES = {"D", "I"}                               # elements in degrees of arc; everything else in nT
VALID = {"D": (-180.0, 180.0), "I": (-90.0, 90.0), "F": (0.0, 88880.0), "S": (0.0, 88880.0)}
DESC = {"X": "northward", "Y": "eastward", "Z": "vertical (down)", "H": "horizontal intensity", "D": "declination",
        "I": "inclination", "F": "total field (from the vector sensor)", "S": "total field (independent scalar sensor)"}
LEVEL_TEXT = {1: "Level 1 (raw)", 2: "Level 2 (edited: outliers removed and/or smoothed)"}


def _cadence_token(sec):
    return f"pt{sec}s" if sec < 60 else f"pt{sec // 60}m"


def _resolution(sec):
    return f"{sec} s" if sec < 60 else f"{sec // 60} min"


def _regular(df, kind, sec):
    """Regular series at the instrument's cadence, stamped at the start of each sample (60 Hz GFGM is averaged here)."""
    cols = [c for c in CDF_ELEMENTS[kind] if c in df] + [c for c in [CDF_TEMPERATURE.get(kind)] if c and c in df]
    return df[cols].resample(f"{sec}s", label="left", closed="left").mean()


def file_name(station, kind, first, last, sec, level):
    """first/last = time stamps of the first and last sample."""
    if first.floor("h") == last.floor("h") and last - first < pd.Timedelta(hours=1):
        cov = f"{first:%Y%m%d_%H}"
    elif first.normalize() == last.normalize():
        cov = f"{first:%Y%m%d}"
    else:
        cov = f"{first:%Y%m%d}-{last:%Y%m%d}"
    return f"{(station or 'pswc').lower()}_{INSTRUMENT_NAMES[kind].lower()}_{cov}_{_cadence_token(sec)}_{level}.cdf"


def _tt2000(index):
    """datetime64 (UTC) -> TT2000. Stamps are whole seconds, so the float conversion is exact."""
    return np.asarray(CDFepoch.timestamp_to_tt2000(index.values.astype("datetime64[ns]").astype("int64") / 1e9), dtype=np.int64)


def write_cdf(df, kind, station, level, ops=""):
    """df: one dataset in UTC with the portal's column names. Returns (file name, bytes)."""
    sec = CDF_CADENCE_S[kind]
    g = _regular(df, kind, sec)
    if not len(g):
        raise ValueError("No data in the selected range.")
    name = file_name(station, kind, g.index[0], g.index[-1], sec, level)
    info = STATION_INFO.get(station or "", {})
    obs, iname = info.get("name", station or "Unknown"), INSTRUMENT_NAMES[kind]
    elements = CDF_ELEMENTS[kind]
    now = dt.datetime.now(dt.timezone.utc)
    G = {
        # --- INTERMAGNET ImagCDF 1.3 ---
        "FormatDescription": "INTERMAGNET CDF Format",
        "FormatVersion": "1.3",
        "Title": "Geomagnetic time series data",
        "IagaCode": station or "",
        "ElementsRecorded": CDF_ELEMENTS_RECORDED[kind],
        "PublicationLevel": str(level),
        "PublicationDate": [int(np.ravel(CDFepoch.timestamp_to_tt2000(float(int(now.timestamp()))))[0]), "CDF_TIME_TT2000"],
        "ObservatoryName": obs,
        "Latitude": [float(info.get("lat", FILL)), "CDF_DOUBLE"],
        "Longitude": [float(info.get("lon", FILL)), "CDF_DOUBLE"],
        "Elevation": [float(info.get("elev", FILL)), "CDF_DOUBLE"],
        "Institution": INSTITUTION,
        "VectorSensOrient": CDF_ELEMENTS_RECORDED[kind][:3] if len(CDF_ELEMENTS_RECORDED[kind]) >= 3 else " ",   # scalar-only (Overhauser): none
        "StandardLevel": "None",
        "Source": "institute",
        "TermsOfUse": TERMS_OF_USE,
        "LeapSecondLastUpdated": [20170101, "CDF_INT4"],
        # --- NASA ISTP ---
        "Project": CENTRE,
        "Source_name": f"{station or 'PSWC'}>{obs} magnetic observatory",
        "Discipline": "Space Physics>Magnetospheric Science",
        "Data_type": f"L{level}>{LEVEL_TEXT[level]}",
        "Descriptor": f"{iname.upper()}>{iname} magnetometer",
        "Data_version": "1",
        "Logical_source": f"{(station or 'pswc').lower()}_{iname.lower()}_l{level}_{_cadence_token(sec)}",
        "Logical_file_id": name[:-4],
        "Logical_source_description": f"{obs} {iname} magnetometer, {_resolution(sec)} values, {LEVEL_TEXT[level]}",
        "PI_name": PI_NAME,
        "PI_affiliation": INSTITUTION,
        "TEXT": (f"Ground-based geomagnetic field measurements from the {iname} magnetometer at {obs}, processed by the "
                 f"PSWC portal. Time stamps mark the start of each {_resolution(sec)} sample (UTC); missing samples are 99999.0."),
        "Instrument_type": "Ground-Based Magnetometers, Riometers, Sounders",
        "Mission_group": "Ground-Based Investigations",
        "Rules_of_use": TERMS_OF_USE,
        "Acknowledgement": ACKNOWLEDGEMENT,
        "Generation_date": now.strftime("%Y%m%d"),
        "Generated_by": "PSWC magnetometer processing portal",
        "Time_resolution": _resolution(sec),
        "File_naming_convention": "source_descriptor_yyyyMMdd_cadence_level",
        "MODS": "Version 1: first release",
        # --- portal: lets the portal read its own files back ---
        "PSWC_instrument": kind,
        "PSWC_processing": ops or "none",
    }
    G = {k: {0: v} for k, v in G.items()}

    path = os.path.join(tempfile.mkdtemp(prefix="pswc_cdf_"), name)
    w = cdflib.cdfwrite.CDF(path, cdf_spec={"Majority": "row_major", "Checksum": True})
    try:
        w.write_globalattrs(G)
        w.write_var({"Variable": "DataTimes", "Data_Type": TT2000, "Num_Elements": 1, "Rec_Vary": True, "Dim_Sizes": [],
                     "Compress": 0}, {                    # time variables are never compressed (ISTP)
            "FIELDNAM": "Time", "CATDESC": "Start of each sample, TT2000 (ns since J2000, leap seconds included)",
            "VAR_TYPE": "support_data", "UNITS": "ns", "LABLAXIS": "UT", "MONOTON": "INCREASE", "TIME_BASE": "J2000",
            "TIME_SCALE": "Terrestrial Time", "BIN_LOCATION": [0.0, "CDF_DOUBLE"], "FORMAT": "A29",
            "FILLVAL": [TT2000_FILL, "CDF_TIME_TT2000"], "VALIDMIN": [TT2000_MIN, "CDF_TIME_TT2000"],
            "VALIDMAX": [TT2000_MAX, "CDF_TIME_TT2000"],
        }, _tt2000(g.index))
        for col, e in elements.items():
            if col not in g:
                continue
            v = g[col].to_numpy(float)
            if kind == "lama" and e == "D":
                v = v / 60.0                              # LAMA declination: arc-minutes -> degrees of arc
            lo, hi = VALID.get(e, (-88880.0, 88880.0))
            w.write_var({"Variable": f"GeomagneticField{e}", "Data_Type": DOUBLE, "Num_Elements": 1, "Rec_Vary": True,
                         "Dim_Sizes": [], "Compress": 6}, {
                "FIELDNAM": f"Geomagnetic Field Element {e}", "CATDESC": f"Geomagnetic field {e}: {DESC[e]}",
                "UNITS": "Degrees of arc" if e in ANGLES else "nT", "FILLVAL": [FILL, "CDF_DOUBLE"],
                "VALIDMIN": [lo, "CDF_DOUBLE"], "VALIDMAX": [hi, "CDF_DOUBLE"], "DEPEND_0": "DataTimes",
                "DISPLAY_TYPE": "time_series", "LABLAXIS": e, "VAR_TYPE": "data", "FORMAT": "F10.3",
                "SI_conversion": "0.0174532925>rad" if e in ANGLES else "1e-9>T",
            }, np.where(np.isfinite(v), v, FILL))
        tcol = CDF_TEMPERATURE.get(kind)
        if tcol and tcol in g:
            v = g[tcol].to_numpy(float)
            w.write_var({"Variable": "Temperature1", "Data_Type": DOUBLE, "Num_Elements": 1, "Rec_Vary": True,
                         "Dim_Sizes": [], "Compress": 6}, {
                "FIELDNAM": "Temperature sensor", "CATDESC": "Sensor temperature", "UNITS": "Celsius",
                "FILLVAL": [FILL, "CDF_DOUBLE"], "VALIDMIN": [-60.0, "CDF_DOUBLE"], "VALIDMAX": [100.0, "CDF_DOUBLE"],
                "DEPEND_0": "DataTimes", "DISPLAY_TYPE": "time_series", "LABLAXIS": "T1", "VAR_TYPE": "data", "FORMAT": "F7.2",
            }, np.where(np.isfinite(v), v, FILL))
    finally:
        w.close()
    with open(path, "rb") as f:
        data = f.read()
    os.remove(path)
    return name, data


def _first(v):
    return (v[0] if isinstance(v, (list, tuple, np.ndarray)) and len(v) else v) if v is not None else None


def read_cdf(name, raw):
    """Reads an ImagCDF file (ours or another observatory's). Returns (instrument or None, station or None, UTC table)."""
    path = os.path.join(tempfile.mkdtemp(prefix="pswc_cdf_"), "in.cdf")
    with open(path, "wb") as f:
        f.write(raw)
    c = None
    try:
        c = cdflib.CDF(path)
        ga = c.globalattsget()
        kind = _first(ga.get("PSWC_instrument"))
        if kind not in CDF_ELEMENTS:                      # not one of ours: try the instrument name in the file name
            low = name.lower()
            kind = next((k for k, n in INSTRUMENT_NAMES.items() if f"_{n.lower()}_" in low or f"_{k}_" in low), None)
        station = (_first(ga.get("IagaCode")) or "").strip().upper() or None
        back = {e: col for col, e in CDF_ELEMENTS.get(kind, {}).items()}
        series = []
        for var in c.cdf_info().zVariables:
            if not (var.startswith("GeomagneticField") or var.startswith("Temperature")) or var.endswith("Times"):
                continue
            at = c.varattsget(var)
            tvar = at.get("DEPEND_0") or ("DataTimes" if "DataTimes" in c.cdf_info().zVariables else "GeomagneticVectorTimes")
            t = pd.DatetimeIndex(CDFepoch.to_datetime(c.varget(tvar)))
            v = np.asarray(c.varget(var), dtype=float)
            fill = at.get("FILLVAL")
            v[(v == float(np.ravel(fill)[0])) if fill is not None else np.zeros(len(v), bool)] = np.nan
            v[np.abs(v) >= 88880.0] = np.nan                  # 99999 and other out-of-range markers
            if var.startswith("Temperature"):
                col = CDF_TEMPERATURE.get(kind, "Temp") if var == "Temperature1" else var
            else:
                e = var[len("GeomagneticField"):]
                col = back.get(e, e)
                if kind == "lama" and e == "D":
                    v = v * 60.0                              # back to the portal's LAMA unit (arc-minutes)
            series.append(pd.Series(v, index=t, name=col))
        if not series:
            raise ValueError("no GeomagneticField variables (is this an ImagCDF file?)")
        df = pd.concat(series, axis=1).sort_index()
        df = df[~df.index.duplicated()]
        return kind, station, df
    finally:
        del c                                             # the reader keeps the file open until it is deleted
        try:
            os.remove(path)
        except OSError:
            pass

