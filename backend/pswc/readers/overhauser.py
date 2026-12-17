import io
import re

import numpy as np
import pandas as pd

from ..config import OVERHAUSER_MIN_QUALITY


def read_overhauser(name, raw):
    """Overhauser scalar magnetometer, one file per day named DDMMYYYY.txt (UTC):
    lines "HHMMSS  F(nT)  quality". Quality 99 is best; below OVERHAUSER_MIN_QUALITY the reading is unreliable
    (tested on Oct 2022 data: half or more of those readings are > 2 nT off), so F is set missing there."""
    m = re.search(r"(\d{2})(\d{2})(\d{4})", name)
    if not m:
        raise ValueError("the file name must contain the date as DDMMYYYY, e.g. 23102022.txt")
    day = pd.Timestamp(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    d = pd.read_csv(io.BytesIO(raw), sep=r"\s+", header=None, usecols=[0, 1, 2], names=["t", "F", "Quality"],
                    dtype={"t": str}, on_bad_lines="skip", engine="python")
    d = d[d["t"].str.fullmatch(r"\d{6}", na=False)]
    sec = d["t"].str[:2].astype(int) * 3600 + d["t"].str[2:4].astype(int) * 60 + d["t"].str[4:6].astype(int)
    d.index = day + pd.to_timedelta(sec.to_numpy(), unit="s")
    d = d[["F", "Quality"]].apply(pd.to_numeric, errors="coerce")
    d.loc[d["Quality"] < OVERHAUSER_MIN_QUALITY, "F"] = np.nan
    return d.where(d.abs() < 9999990)
