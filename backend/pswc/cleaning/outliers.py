'''Outlier detection and removal.

All detectors work on the residual r = value - running median (time window, centred), so slow geomagnetic
variations are not treated as outliers. Spread is measured robustly (median absolute deviation, MAD), so a spike
cannot hide itself by inflating the spread. A "minimum size" keeps tiny natural wiggles from ever being flagged.
Window rule: a wave is damaged when the window is about half its period; windows as long as the period are safe.

Spike or level change: an outlier leaves the signal and comes back, so it lies outside the levels on both sides of it.
A sample in the middle of a sudden but lasting change of level (e.g. a car parked by the sensor) lies between the
level before and the level after; it is real data, removing it changes nothing, so such samples are not flagged.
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


def _side_levels(s, w):
    """Median level just before each sample ([t - w, t)) and just after it ((t, t + w]), the sample itself excluded."""
    W = pd.Timedelta(seconds=float(w))
    before = s.rolling(W, closed="left", min_periods=3).median()
    rev = pd.Series(s.to_numpy()[::-1], index=pd.to_datetime(-s.index.asi8[::-1]))      # time reversed: "after" becomes "before"
    after = rev.rolling(W, closed="left", min_periods=3).median().to_numpy()[::-1]
    return before, pd.Series(after, index=s.index)


def on_level_change(s, lim, w):
    """Samples that sit between a clearly different level before and after them: the middle of a sudden, lasting
    change of level, not a spike. lim = the size limit used for outliers (scalar or per sample)."""
    b, a = _side_levels(s, w)
    lo, hi = np.minimum(b, a), np.maximum(b, a)
    return ((hi - lo) > lim) & (s >= lo) & (s <= hi)


def find_outliers(s, m, p):
    if m == "range":
        return (s < p["min"]) | (s > p["max"])
    med, r = _residual(s, p["window_s"])
    if m == "threshold":
        lim = p["nT"]
    elif m in ("hampel", "trim"):                                # local robust limit (trim = remove beyond it)
        lim = _limit(r, p)
    elif m == "zscore":                                          # robust z-score: spread over 5 x the window (stricter:
        lim = _limit(r, p, spread_mult=5)                        # catches more spikes, removes a few more good points)
    else:
        raise ValueError(f"unknown outlier method {m}")
    hit = r.abs() > lim
    if hit.any():                                                # not the middle of a level change (real data)
        hit &= ~on_level_change(s, lim, p["window_s"])
    return hit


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
        keep = on_level_change(s, lim, o["window_s"])            # the middle of a level change is real data: not capped
        x, mask = (med + r.clip(-lim, lim)).fillna(s).where(~keep, s), (r.abs() > lim) & ~keep
    elif m != "none":
        mask = find_outliers(s, m, o)
        x = s.mask(mask)
        if o.get("interpolate"):
            x = x.where(~mask, x.interpolate(method="time", limit_area="inside"))
    return x, mask
