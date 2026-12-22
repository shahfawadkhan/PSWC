'''Shrink series for plotting.'''
import numpy as np
import pandas as pd


def decimate(s, n=4000):
    """Reduce a series for plotting. Keeps the min and max of each bucket so spikes stay visible, and keeps one empty
    (missing) point in every bucket that has one, so gaps - e.g. removed outliers - still break the line at any zoom."""
    v, k = s.to_numpy(float), len(s)
    if k <= n: return s.index, v
    m = -(-k // (n // 3)); pad = (-k) % m
    vp = np.concatenate([v, np.full(pad, np.nan)]).reshape(-1, m)
    real = np.concatenate([np.ones(k, bool), np.zeros(pad, bool)]).reshape(-1, m)     # padding is not a gap
    nan = np.isnan(vp) & real
    lo, hi = np.where(np.isnan(vp), np.inf, vp).argmin(1), np.where(np.isnan(vp), -np.inf, vp).argmax(1)
    base = np.arange(vp.shape[0]) * m
    picks = [base + lo, base + hi]
    has_gap = nan.any(1)
    picks.append((base + nan.argmax(1))[has_gap])                   # the first missing point of each bucket with a gap
    i = np.unique(np.minimum(np.concatenate(picks), k - 1))
    return s.index[i], v[i]


def pack(idx, v):
    return {"t": list(pd.DatetimeIndex(idx).strftime("%Y-%m-%dT%H:%M:%S.%f")),
            "v": np.where(np.isnan(v), None, np.round(v, 3)).tolist()}
