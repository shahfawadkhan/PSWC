"""One reader per instrument; load() turns uploaded files into one UTC table."""
import io
import re
import zipfile

import pandas as pd

from ..config import INSTRUMENT_NAMES, LT_OFFSET_HOURS, NATIVE_ZONE
from ..cdf import read_cdf
from .didd import read_didd
from .gfgm import read_gfgm
from .lama import read_lama
from .ned import read_ned
from .overhauser import read_overhauser

READERS = {"ned": read_ned, "didd": read_didd, "lama": read_lama, "gfgm": read_gfgm, "overhauser": read_overhauser}
OVERHAUSER_LINE = re.compile(rb"^\s*\d{6}\s+\d+(\.\d+)?\s+\d+\s*$")


def detect(name, raw=b""):
    """Instrument from the file name; .txt files are told apart by their content (GFGM has a header, Overhauser does not)."""
    n = name.lower()
    if n.endswith(".son"): return "lama"
    if n.endswith(".mag"): return "didd"
    if n.endswith(".csv"): return "ned"
    if n.endswith(".txt"):
        head = raw[:2000]
        if b"FileHeadLength" in head or "gfgm" in n:
            return "gfgm"
        first = next((ln for ln in head.splitlines() if ln.strip()), b"")
        return "overhauser" if OVERHAUSER_LINE.match(first) else "gfgm"


def guess_station(kind, sel):
    """Station code found in the files, if any (LAMA headers start with it; GFGM names carry the station)."""
    name, raw = sel[0]
    if kind == "lama":
        tok = raw[:200].decode("ascii", "replace").split()[:1]
        return tok[0].upper() if tok else None
    if kind == "gfgm" and "sonmiani" in name.lower():
        return "SON"
    return None


def _read(kind, name, raw):
    """Read one file; an error names the file, so the user knows which upload is wrong."""
    try:
        return READERS[kind](name, raw)
    except Exception as e:
        raise ValueError(f"Could not read '{name}' as a {INSTRUMENT_NAMES[kind]} file: {e}. "
                         f"Check that the file is from this instrument (or set Instrument to auto-detect).") from e


def load(files, instrument):
    """Returns kind, native zone, one UTC table, a list of the files (name, start, end, rows), a station guess
    and the number of duplicate timestamps dropped (rows found in more than one file; the first one is kept)."""
    items = []
    for name, raw in files:                                      # expand zips
        if name.lower().endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                items += [(m, z.read(m)) for m in z.namelist() if not m.endswith("/")]
        else:
            items.append((name, raw))
    base = lambda n: n.replace("\\", "/").split("/")[-1]
    cdfs = [(n, r) for n, r in items if n.lower().endswith(".cdf")]
    if cdfs:                                                     # CDF files (written by this portal or other ImagCDF files)
        if len(cdfs) != len(items):
            raise ValueError("Upload CDF files on their own, not mixed with other file types.")
        kinds, stations, parts = set(), [], []
        for n, r in cdfs:
            try:
                k, st, p = read_cdf(base(n), r)
            except Exception as e:
                raise ValueError(f"Could not read '{base(n)}' as a CDF file: {e}.") from e
            kinds.add(k or (None if instrument == "auto" else instrument))
            stations.append(st)
            parts.append((base(n), p))
        kinds.discard(None)
        if len(kinds) != 1:
            raise ValueError(f"Could not work out one instrument from the CDF files (found: {sorted(kinds) or 'none'}). Pick it manually.")
        kind = kinds.pop()
        guess = next((s for s in stations if s), None)
        native = "UTC"                                           # CDF times are always UTC
    else:
        kinds = {detect(n, r) if instrument == "auto" else instrument for n, r in items}
        kinds.discard(None)
        if len(kinds) != 1:
            raise ValueError(f"Could not work out one instrument type (found: {sorted(kinds) or 'none'}). Pick it manually.")
        kind = kinds.pop()
        sel = [(base(n), r) for n, r in items if detect(n, r) == kind or instrument != "auto"]
        parts = [(n, _read(kind, n, r)) for n, r in sel]
        guess = guess_station(kind, sel)
        native = NATIVE_ZONE[kind]                               # NED files are in LT, all others in UTC
    parts = [(n, p) for n, p in parts if len(p)]
    if not parts:
        raise ValueError("No data rows found in the uploaded files.")
    shift = pd.Timedelta(hours=LT_OFFSET_HOURS if native == "LT" else 0)
    spans = sorted(({"name": n, "start": p.index.min() - shift, "end": p.index.max() - shift, "rows": len(p)} for n, p in parts),
                   key=lambda f: f["start"])
    df = pd.concat([p for _, p in parts]).sort_index()
    dup = df.index.duplicated()
    df = df[~dup]
    df.index = (df.index - shift).astype("datetime64[ns]")       # stored internally in UTC
    df.index.name = "time_utc"
    return kind, native, df.astype(float), spans, guess, int(dup.sum())
