'''Outlier detection and removal.

All detectors work on the residual r = value - running median (time window, centred), so slow geomagnetic
variations are not treated as outliers. Spread is measured robustly (median absolute deviation, MAD), so a spike
cannot hide itself by inflating the spread. A "minimum size" keeps tiny natural wiggles from ever being flagged.
Window rule: a wave is damaged when the window is about half its period; windows as long as the period are safe.
'''
import numpy as np
import pandas as pd

MAD_SIGMA = 1.4826            # MAD x 1.4826 = standard deviation for normally distributed noise


def roll(s, w, **kw): return s.rolling(pd.Timedelta(seconds=float(w)), **kw)


def _residual(s, w):
    med = roll(s, w, center=True, min_periods=3).median()
    return med, s - med


def _limit(r, p, spread_mult=1):
    """Robust limit for |residual|: k x spread (MAD of the residual over spread_mult x the window), never below the minimum size."""
    spread = roll(r.abs(), p["window_s"] * spread_mult, center=True, min_periods=3).median() * MAD_SIGMA
    return np.maximum(p["k"] * spread.clip(lower=0.01), float(p.get("min_nT") or 0))


def find_outliers(s, m, p):
    if m == "range":
        return (s < p["min"]) | (s > p["max"])
    med, r = _residual(s, p["window_s"])
    if m == "threshold":
        return r.abs() > p["nT"]
    if m in ("hampel", "trim"):                                  # local robust limit (trim = remove beyond it)
        return r.abs() > _limit(r, p)
    if m == "zscore":                                            # robust z-score: spread over 5 x the window (stricter:
        return r.abs() > _limit(r, p, spread_mult=5)             # catches more spikes, removes a few more good points)
    raise ValueError(f"unknown outlier method {m}")


def apply_outliers(s, o):
    """Apply the chosen outlier method. Returns (values, mask of flagged points)."""
    m = o.get("method", "none")
    mask, x = pd.Series(False, index=s.index), s.copy()
    if m == "manual":                                # single outliers: replace the chosen range by a straight line
        a, e = o["range_utc"]
        mask = pd.Series((s.index >= a) & (s.index <= e), index=s.index)
        return s.mask(mask).interpolate(method="time", limit_area="inside"), mask
    if m == "cap":                                   # capping: pull extremes back to the robust limit (values kept)
        med, r = _residual(s, o["window_s"])
        lim = _limit(r, o)
        x, mask = (med + r.clip(-lim, lim)).fillna(s), r.abs() > lim
    elif m != "none":
        mask = find_outliers(s, m, o)
        x = s.mask(mask)
        if o.get("interpolate"):
            x = x.where(~mask, x.interpolate(method="time", limit_area="inside"))
    return x, mask
