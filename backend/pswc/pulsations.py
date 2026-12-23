"""Pi / Pc geomagnetic pulsations: FFT band-pass filtering, spectrogram and event detection (numpy only).

Bands (IAGA): continuous Pc1-Pc5 and irregular Pi1-Pi2, given as period ranges in seconds.
A band is offered only when the data can resolve it: periods must be longer than ~2.5 samples (Nyquist with margin)
and shorter than a third of the analysed time span.
"""
import numpy as np
import pandas as pd

BANDS = {  # name: (shortest period s, longest period s, description)
    "Pc1": (0.2, 5, "continuous, 0.2-5 s"), "Pc2": (5, 10, "continuous, 5-10 s"), "Pc3": (10, 45, "continuous, 10-45 s"),
    "Pc4": (45, 150, "continuous, 45-150 s"), "Pc5": (150, 600, "continuous, 150-600 s"),
    "Pi1": (1, 40, "irregular, 1-40 s"), "Pi2": (40, 150, "irregular, 40-150 s"),
}
ORDER = ["Pi1", "Pi2", "Pc1", "Pc2", "Pc3", "Pc4", "Pc5"]


def available(dt, span_s=86400):
    """Bands the data can resolve, with the period range that is actually usable."""
    out = []
    for b in ORDER:
        lo, hi, desc = BANDS[b]
        lo_ok = max(lo, 2.5 * dt)
        if lo_ok < hi and hi <= span_s / 3:
            out.append({"band": b, "min_s": lo_ok, "max_s": hi, "desc": desc, "partial": lo_ok > lo})
    return out


def _grid(s, step):
    """Regular series with the given step (bin means), so it also reduces 60 Hz data; empty bins are NaN."""
    t0 = s.index[0].floor("s")
    sec = (s.index - t0).total_seconds().to_numpy()
    v = s.to_numpy(float)
    ok = np.isfinite(v)
    k = np.floor(sec / step).astype(np.int64)
    n = int(k.max()) + 1
    tot = np.bincount(k[ok], weights=v[ok], minlength=n)
    cnt = np.bincount(k[ok], minlength=n)
    x = np.where(cnt > 0, tot / np.maximum(cnt, 1), np.nan)
    return t0, x


def _fill(x, max_gap):
    """Linear fill for the FFT; returns filled values and the mask of gaps longer than max_gap samples (kept empty)."""
    bad = ~np.isfinite(x)
    if not bad.any():
        return x, bad
    i = np.arange(len(x))
    y = x.copy()
    y[bad] = np.interp(i[bad], i[~bad], x[~bad]) if (~bad).any() else 0.0
    long_gap = np.zeros(len(x), bool)                      # runs of missing samples longer than max_gap
    edges = np.flatnonzero(np.diff(np.r_[0, bad.astype(int), 0]))
    for a, b in zip(edges[::2], edges[1::2]):
        if b - a > max_gap:
            long_gap[a:b] = True
    return y, long_gap


def bandpass(x, dt, lo_s, hi_s):
    """Zero-phase FFT band-pass between periods lo_s and hi_s, with cosine-tapered band edges (less ringing)."""
    n = len(x)
    y = x - np.polyval(np.polyfit(np.arange(n), x, 1), np.arange(n))        # remove mean and linear trend
    taper = np.ones(n)
    m = max(1, int(0.02 * n))                                                 # 2 % cosine taper at both ends
    taper[:m] = 0.5 * (1 - np.cos(np.pi * np.arange(m) / m))
    taper[-m:] = taper[:m][::-1]
    F = np.fft.rfft(y * taper)
    f = np.fft.rfftfreq(n, dt)
    f1, f2 = 1.0 / hi_s, 1.0 / lo_s
    w = np.zeros_like(f)
    w[(f >= f1) & (f <= f2)] = 1.0
    for a, b, rising in ((f1 * 0.8, f1, True), (f2, f2 * 1.25, False)):      # smooth band edges
        sel = (f > a) & (f < b)
        ph = (f[sel] - a) / (b - a)
        w[sel] = 0.5 * (1 - np.cos(np.pi * ph)) if rising else 0.5 * (1 + np.cos(np.pi * ph))
    return np.fft.irfft(F * w, n)


def spectrogram(x, dt, lo_s, hi_s, max_cols=600):
    """Power spectral density (dB, nT^2/Hz) over time, for periods around the band."""
    seg = int(min(max(3 * hi_s / dt, 64), len(x) // 2 or 1))
    hop = max(1, seg // 2)
    if len(x) < seg or seg < 8:
        return None
    win = np.hanning(seg)
    starts = np.arange(0, len(x) - seg + 1, hop)
    frames = np.stack([x[i:i + seg] for i in starts])
    frames = (frames - frames.mean(axis=1, keepdims=True)) * win
    P = (np.abs(np.fft.rfft(frames, axis=1)) ** 2) * (2 * dt / (win ** 2).sum())
    f = np.fft.rfftfreq(seg, dt)
    keep = (f >= 1.0 / (hi_s * 3)) & (f <= min(1.0 / (lo_s / 3), 0.5 / dt)) & (f > 0)
    P, f = P[:, keep], f[keep]
    if len(starts) > max_cols:                                                # average neighbouring columns
        g = int(np.ceil(len(starts) / max_cols))
        cut = (len(starts) // g) * g
        P = P[:cut].reshape(-1, g, P.shape[1]).mean(axis=1)
        starts = starts[:cut:g] + (g - 1) * hop / 2
    if P.shape[1] > 160:                                                      # thin frequency rows on a log scale
        idx = np.unique(np.geomspace(1, P.shape[1], 160).astype(int) - 1)
        P, f = P[:, idx], f[idx]
    centres = (starts + seg / 2) * dt
    return {"t_s": centres, "period_s": 1.0 / f, "db": 10 * np.log10(P.T + 1e-12)}


def _envelope(y, w):
    """RMS over a running window of w samples."""
    c = np.cumsum(np.r_[0.0, y * y])
    w = max(1, min(int(w), len(y)))
    rms = np.sqrt(np.maximum((c[w:] - c[:-w]) / w, 0))
    pad = w // 2
    return np.r_[np.full(pad, rms[0]), rms, np.full(len(y) - len(rms) - pad, rms[-1])]


def detect(y, dt, lo_s, hi_s, k=5.0, min_amp=0.05, gaps=None, min_cycles=2):
    """Stretches where the band's RMS is clearly above its usual level (median + k x robust spread), lasting at least
    min_cycles periods of the band's centre period (Pc = continuous waves: ~5 cycles; Pi = irregular bursts: ~2)."""
    env = _envelope(y, max(hi_s, 3 * lo_s) / dt)
    if gaps is not None:
        env = np.where(gaps, np.nan, env)
    base = np.nanmedian(env)
    spread = 1.4826 * np.nanmedian(np.abs(env - base))
    thr = max(base + k * spread, min_amp)
    on = np.nan_to_num(env, nan=0) > thr
    edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    runs = [[a, b] for a, b in zip(edges[::2], edges[1::2])]
    merged = []
    for a, b in runs:                                                         # join events closer than one short period
        if merged and a - merged[-1][1] < lo_s / dt:
            merged[-1][1] = b
        else:
            merged.append([a, b])
    events = []
    for a, b in merged:
        if (b - a) * dt < min_cycles * np.sqrt(lo_s * hi_s):                  # too short for this kind of pulsation
            continue
        seg = y[a:b]
        F = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
        f = np.fft.rfftfreq(len(seg), dt)
        band = (f >= 1 / hi_s) & (f <= 1 / lo_s)
        period = float(1 / f[band][np.argmax(F[band])]) if band.any() else None
        events.append({"a": int(a), "b": int(b), "amp": float(np.nanmax(np.abs(seg))), "rms": float(np.nanmax(env[a:b])),
                       "period_s": period})
    return events, float(thr), env


def analyse(df, cols, band, k=5.0, offset=pd.Timedelta(0), max_points=4000):
    """Filtered components, spectrogram of the first component and detected events for one band.
    df: UTC table (may be 60 Hz); offset shifts returned times into the zone being shown."""
    from .plotdata import decimate, pack
    if band not in BANDS:
        raise ValueError(f"Unknown band {band}.")
    s0 = df[cols[0]].dropna()
    if len(s0) < 10:
        raise ValueError("Not enough data in this window.")
    dt = float(np.median(np.diff(s0.index.values[:200000])) / np.timedelta64(1, "s"))
    span = (df.index[-1] - df.index[0]).total_seconds()
    usable = {b["band"]: b for b in available(dt, span)}
    if band not in usable:
        raise ValueError(f"{band} ({BANDS[band][2]}) cannot be resolved by this data: sampling {dt:g} s over {span / 3600:.1f} h.")
    lo, hi = usable[band]["min_s"], usable[band]["max_s"]
    step = max(dt, lo / 8)                                                    # reduce fast data: >= 8 samples per shortest period
    out = {"band": band, "min_s": lo, "max_s": hi, "desc": BANDS[band][2], "step_s": step, "components": {}, "events": []}
    all_events = []
    for i, c in enumerate(cols):
        t0, x = _grid(df[c].dropna(), step)
        if np.isfinite(x).sum() < 16:
            continue
        xf, gaps = _fill(x, max_gap=max(3, int(lo / step)))
        y = bandpass(xf, step, lo, hi)
        y[gaps] = np.nan
        times = pd.DatetimeIndex(t0 + pd.to_timedelta(np.arange(len(y)) * step, unit="s"))
        # the filter rings at the edges of data gaps (e.g. between hourly files): ignore 2 long periods around each gap
        margin = int(2 * hi / step)
        near_gap = np.convolve(gaps.astype(float), np.ones(2 * margin + 1), mode="same") > 0 if gaps.any() else gaps
        evs, thr, _ = detect(np.where(gaps, 0, y), step, lo, hi, k=k, gaps=near_gap, min_cycles=5 if band.startswith("Pc") else 2)
        idx, v = decimate(pd.Series(y, index=times), max_points)
        out["components"][c] = {**pack(idx + offset, v), "threshold": thr, "rms": float(np.sqrt(np.nanmean(y ** 2)))}
        for e in evs:
            all_events.append({"col": c, "start": times[e["a"]], "end": times[min(e["b"], len(times) - 1)], **e})
        if i == 0:
            sp = spectrogram(np.where(gaps, 0, xf - np.nanmean(xf)), step, lo, hi)
            if sp is not None:
                st = t0 + pd.to_timedelta(sp["t_s"], unit="s") + offset
                out["spectrogram"] = {"col": c, "t": list(pd.DatetimeIndex(st).strftime("%Y-%m-%dT%H:%M:%S")),
                                      "period_s": [round(float(p), 4) for p in sp["period_s"]],
                                      "db": np.round(sp["db"], 2).tolist()}
    # one event list: overlapping detections on different components are merged
    all_events.sort(key=lambda e: e["start"])
    for e in all_events:
        last = out["events"][-1] if out["events"] else None
        if last and e["start"] <= last["_end"]:
            last["_end"] = max(last["_end"], e["end"])
            last["components"].append(e["col"])
            if e["amp"] > last["amp"]:
                last.update(amp=e["amp"], period_s=e["period_s"])
        else:
            out["events"].append({"_start": e["start"], "_end": e["end"], "components": [e["col"]], "amp": e["amp"], "period_s": e["period_s"]})
    for e in out["events"]:
        e["start"] = str(e.pop("_start") + offset)[:19]
        e["end"] = str(e.pop("_end") + offset)[:19]
        e["duration_s"] = (pd.Timestamp(e["end"]) - pd.Timestamp(e["start"])).total_seconds()
        e["components"] = sorted(set(e["components"]), key=cols.index)
        e["amp"] = round(e["amp"], 3)
        e["period_s"] = round(e["period_s"], 1) if e["period_s"] else None
    return out


def spectrum(df, cols, max_bins=300):
    """FFT amplitude spectrum of each component over the whole window (the 'which pulsations are there' view).
    Mean and linear trend removed, 10 % cosine taper, gaps filled; amplitudes in nT (2|F|/sum(window): a steady wave of
    A nT shows a peak of about A nT), the largest value kept in each log-spaced period bin so peaks are not averaged away. Also the RMS amplitude in each resolvable band (Parseval)."""
    s0 = df[cols[0]].dropna()
    if len(s0) < 64:
        raise ValueError("Not enough data in this window for a spectrum.")
    dt = float(np.median(np.diff(s0.index.values[:200000])) / np.timedelta64(1, "s"))
    span = (df.index[-1] - df.index[0]).total_seconds()
    step = max(dt, 0.1)                                                       # 60 Hz data reduced to 10 Hz (periods down to 0.25 s)
    bands = available(step, span)
    out = {"step_s": step, "components": {}, "bands": bands}
    for c in cols:
        t0, x = _grid(df[c].dropna(), step)
        if np.isfinite(x).sum() < 64:
            continue
        xf, _ = _fill(x, max_gap=len(x))
        n = len(xf)
        y = xf - np.polyval(np.polyfit(np.arange(n), xf, 1), np.arange(n))
        w = np.ones(n)                                                        # Tukey (10 %) window: little leakage, events near the edges keep their size
        m = max(1, int(0.05 * n))
        w[:m] = 0.5 * (1 - np.cos(np.pi * np.arange(m) / m))
        w[-m:] = w[:m][::-1]
        F = np.fft.rfft(y * w)
        f = np.fft.rfftfreq(n, step)
        P = np.abs(F) ** 2
        amp = 2 * np.sqrt(P) / w.sum()
        p = np.full_like(f, np.inf)
        p[1:] = 1 / f[1:]
        keep = (p >= 2.5 * step) & (p <= span / 3)
        pk, ak = p[keep], amp[keep]
        if not len(pk):
            continue
        edges = np.geomspace(pk.min(), pk.max() * 1.0001, max_bins + 1)
        k = np.clip(np.digitize(pk, edges) - 1, 0, max_bins - 1)
        top = np.zeros(max_bins)
        np.maximum.at(top, k, ak)
        ok = np.bincount(k, minlength=max_bins) > 0
        centre = np.sqrt(edges[:-1] * edges[1:])
        rms = {}
        for b in bands:                                                       # RMS of the band-passed signal, from the spectrum
            sel = (p >= b["min_s"]) & (p <= b["max_s"])
            rms[b["band"]] = round(float(np.sqrt(2 * P[sel].sum() / (n * (w ** 2).sum()))), 4)
        out["components"][c] = {"period_s": np.round(centre[ok], 4).tolist(), "amp": np.round(top[ok], 6).tolist(),
                                "band_rms": rms}
    if not out["components"]:
        raise ValueError("Not enough data in this window for a spectrum.")
    return out
