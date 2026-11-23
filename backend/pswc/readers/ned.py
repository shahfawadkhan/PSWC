import io

import pandas as pd

# header text -> column name; real files use "Time,X-axis magnetic field/nT,Y-axis ...,Z-axis ...,Total magnetic field/nT"
PREFIX = {"x": "X", "y": "Y", "z": "Z", "total": "F", "f": "F"}


def _name(header):
    h = str(header).strip().lower()
    for p, c in PREFIX.items():
        if h == p or h.startswith(p + "-") or h.startswith(p + " ") or h.startswith(p + "/") or (p == "total" and h.startswith(p)):
            return c
    return None


def read_ned(name, raw):
    """First column = time (Pakistan LT). Field columns are found by their header names, so an extra column
    (e.g. a trailing comma, an index column or a temperature column added later) does not shift X/Y/Z/F."""
    df = pd.read_csv(io.BytesIO(raw))
    df = df.loc[:, [not (str(c).startswith("Unnamed") and df[c].isna().all()) for c in df.columns]]   # empty columns
    tc = next((c for c in df.columns if str(c).strip().lower().startswith(("time", "date"))), df.columns[0])
    t = df.pop(tc)                                               # the "Time" column, else the first one
    df = df.loc[:, [not str(c).startswith("Unnamed") for c in df.columns]]   # e.g. an index column added by Excel
    names = {c: _name(c) for c in df.columns}
    if not any(names.values()):                                  # no header we recognize: fall back to position
        if len(df.columns) != 4:
            raise ValueError(f"expected columns Time, X, Y, Z, F but found {len(df.columns) + 1}: {[t.name, *df.columns]}")
        names = dict(zip(df.columns, ["X", "Y", "Z", "F"]))
    df = df[[c for c in df.columns if names[c]]].rename(columns=names)   # unknown extra columns are ignored
    df.index = pd.to_datetime(t)
    df = df.apply(pd.to_numeric, errors="coerce")
    return df.where(df.abs() < 9999990)                          # 9999999 = missing
