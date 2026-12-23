"""Step (level-shift / baseline-jump) detection and correction.

A step is a sudden, lasting change of level: e.g. a car parked next to the sensor, equipment moved, an instrument
re-zeroing. Outlier methods cannot remove it (only the one or two samples in the middle of the jump look odd), so the
data after each step is shifted back by the step size and the samples during the jump are filled by a straight line.

At each time t the level before (median of [t - g - W, t - g]) and after (median of [t + g, t + g + W]) is compared,
where g is half the longest allowed jump time and W the level window. A step is accepted when
  * |after - before| >= min_nT, and
  * both sides are flat compared with the jump: |jump| >= FLAT x the spread (IQR) inside each side window.
The second test rejects natural slow changes (a ramp has a large spread inside its windows), so normal geomagnetic
variation is left alone. Real sudden events (e.g. a storm sudden commencement) can still look like steps: the steps
are shown for review before they are applied.
"""
import numpy as np
import pandas as pd

FLAT = 4.0          # jump must be this many times larger than the spread inside the level windows


def _sample_s(s):
    v = s.index.values
    return float(np.median(np.diff(v[: min(len(v), 200001)])) / np.timedelta64(1, "s")) if len(v) > 1 else 1.0


def find_steps(s, st):
    """Steps in one column: list of {t (UTC, middle of the jump), a, b (jump start / end), size, before, after}."""
    s = s.dropna()
    if len(s) < 20:
        return []
    dt = _sample_s(s)
    if dt < 1:                                           # fast data (60 Hz): look for steps in 1 s medians
        s = s.resample("1s").median().dropna()
        dt = 1.0
    W = max(float(st.get("window_s") or 120), 10 * dt)
    g = max(float(st.get("max_transition_s") or 30) / 2, dt)
    h = max(10.0, 2 * dt)                                 # short window right next to the jump
    min_nT = float(st.get("min_nT") or 3)
    t, tv = s.index, s.index.values
    roll = lambda w: s.rolling(f"{int(round(w))}s", min_periods=2)
    med, q75, q25, edge = roll(W).median(), roll(W).quantile(0.75), roll(W).quantile(0.25), roll(h).median()
    iqr = q75 - q25
    gd, Wd, hd = (pd.Timedelta(seconds=v) for v in (g, W, h))

    def at(series, times, span):                          # trailing-window value ending at the given times
        i = np.searchsorted(tv, times.values, side="right") - 1
        ok = (i >= 0) & (times.values - span.to_timedelta64() >= tv[0]) & (times.values <= tv[-1])
        out = np.full(len(times), np.nan)
        out[ok] = series.to_numpy()[i[ok]]
        return out

    before, sp_b, e_b = at(med, t - gd, Wd), at(iqr, t - gd, Wd), at(edge, t - gd, hd)
    after, sp_a, e_a = at(med, t + gd + Wd, Wd), at(iqr, t + gd + Wd, Wd), at(edge, t + gd + hd, hd)
    jump = after - before
    spread = np.fmax(np.fmax(sp_b, sp_a), 1e-9)
    with np.errstate(invalid="ignore"):
        ok = (np.isfinite(jump) & (np.abs(jump) >= min_nT) & (np.abs(jump) >= FLAT * spread)
              # sudden: right next to the jump the data is already at the before / after levels (a ramp is not)
              & (np.abs(e_b - before) <= 0.2 * np.abs(jump)) & (np.abs(e_a - after) <= 0.2 * np.abs(jump))
              & (np.abs(e_a - e_b) >= 0.8 * np.abs(jump)))
    if not ok.any():
        return []
    idx = np.flatnonzero(ok)                              # neighbouring candidate times form one step
    groups, cur = [], [idx[0]]
    for i in idx[1:]:
        if (t[i] - t[cur[-1]]) <= Wd:
            cur.append(i)
        else:
            groups.append(cur); cur = [i]
    groups.append(cur)
    x = s.to_numpy(float)
    k2 = max(1, int(round(g / 2 / dt)))
    steps = []
    for gi in groups:
        k = gi[int(np.argmax(np.abs(jump[gi]) / spread[gi]))]
        b0, a0, size = before[k], after[k], jump[k]
        lo = np.searchsorted(tv, (t[gi[0]] - gd).to_datetime64())
        hi = np.searchsorted(tv, (t[gi[-1]] + gd).to_datetime64(), side="right")
        seg = x[lo:hi]
        if len(seg) < 3:
            continue
        sm = pd.Series(seg).rolling(3, center=True, min_periods=1).median().to_numpy()
        mid = (b0 + a0) / 2                               # middle of the jump: where the data crosses half-way,
        cross = np.flatnonzero(np.diff(np.sign(sm - mid)) != 0)   # taking the steepest crossing if there are several
        if len(cross):
            slope = [abs(sm[min(c + k2, len(sm) - 1)] - sm[max(c - k2 + 1, 0)]) for c in cross]
            m = lo + int(cross[int(np.argmax(slope))]) + 1
        else:
            m = lo + int(np.argmax(np.abs(np.diff(sm)))) + 1
        tol = 0.15 * abs(size)                            # samples clearly between the two levels belong to the jump
        a_i = b_i = m
        while a_i - 1 >= lo and min(b0, a0) + tol < x[a_i - 1] < max(b0, a0) - tol and t[m] - t[a_i - 1] <= gd:
            a_i -= 1
        while b_i < hi and min(b0, a0) + tol < x[b_i] < max(b0, a0) - tol and t[b_i] - t[m] <= gd:
            b_i += 1
        ja, jb = t[a_i], t[max(a_i, b_i - 1)] if b_i > m else t[m]
        steps.append({"t": t[m], "a": ja, "b": jb, "size": float(size), "before": float(b0), "after": float(a0)})
    return steps


def pair_steps(steps):
    """Pair each step with a later step in the opposite direction (something arrives, then leaves), innermost first.
    Returns (pairs as (i, j) index tuples, indices of unpaired steps)."""
    stack, pairs = [], []
    for k, p in enumerate(steps):
        if stack and np.sign(p["size"]) != np.sign(steps[stack[-1]]["size"]):
            pairs.append((stack.pop(), k))
        else:
            stack.append(k)
    return pairs, stack


def _skipped(p, skip):
    return any(abs((p["t"] - pd.Timestamp(x)).total_seconds()) <= 10 for x in skip)


def correct_steps(s, st, steps=None):
    """Correct the steps that are not skipped. Returns (corrected series, mask of jump samples, steps corrected).
    mode "between" (default): paired steps (arrive / leave) move only the data between them, by a shift that goes
      linearly from the first step's size to the second's, so both ends join up; data outside stays as recorded.
      A step without a partner is treated as in "after".
    mode "after": the level before the first step is kept; all data after each step is shifted back by its size.
    The samples during each jump are replaced by a straight line."""
    steps = find_steps(s, st) if steps is None else steps
    steps = [p for p in steps if not _skipped(p, st.get("skip") or [])]
    x, mask = s.copy(), pd.Series(False, index=s.index)
    if not steps:
        return x, mask, steps
    tv = s.index
    shift = np.zeros(len(s))
    pairs, single = pair_steps(steps) if st.get("mode", "between") == "between" else ([], list(range(len(steps))))
    for i, j in pairs:
        a, b = steps[i], steps[j]
        inside = (tv > a["t"]) & (tv <= b["t"])
        f = ((tv[inside] - a["t"]) / (b["t"] - a["t"])).to_numpy(float)
        shift[inside] += a["size"] * (1 - f) - b["size"] * f              # +size of the first step ... -size of the second
    for k in single:
        shift[tv > steps[k]["t"]] += steps[k]["size"]
    for p in steps:
        mask |= (tv >= p["a"]) & (tv <= p["b"])
    x = (s - shift).mask(mask)
    x = x.where(~mask, x.interpolate(method="time", limit_area="inside"))
    return x, mask & s.notna(), steps
