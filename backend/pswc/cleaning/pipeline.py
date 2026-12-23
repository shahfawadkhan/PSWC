'''Full cleaning of one column: step correction (if on), then outliers, then smoothing; gaps stay gaps.'''
import numpy as np

from .outliers import apply_outliers
from .steps import correct_steps
from .smoothing import smooth


def noise(s):                                                    # robust noise from first differences
    d = np.diff(s.to_numpy()); d = d[np.isfinite(d)]
    return float(1.4826 * np.median(np.abs(d - np.median(d))) / np.sqrt(2)) if len(d) else None


def clean_column(s, o, sm, st=None):
    """Returns (cleaned values, mask of replaced/removed points, steps corrected)."""
    steps, jump = [], None
    if st and st.get("enabled"):                     # level shifts first, so outliers are judged on the joined-up data
        s0, jump, steps = correct_steps(s, st)
    else:
        s0 = s
    x, mask = apply_outliers(s0, o)
    if jump is not None:
        mask = mask | jump
    gaps = x.isna()
    return smooth(x, sm).mask(gaps), mask & s.notna(), steps
