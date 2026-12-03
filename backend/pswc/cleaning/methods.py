"""Method list the web page uses to build its dropdowns and boxes.
A default of None means "use the instrument's default" (DEFAULT_OUTLIER_WINDOW_S / DEFAULT_SMOOTH_WINDOW_S in config)."""

W = {"key": "window_s", "label": "Window (s)", "default": None}
K = {"key": "k", "label": "k x robust spread (MAD)", "default": 5}
MIN = {"key": "min_nT", "label": "Minimum size (column unit)", "default": 2}
C = {"key": "center", "label": "Centered (untick = real-time/trailing)", "type": "bool", "default": True}
METHODS = {
    "outlier": {"none": [], "manual": [],
                "hampel": [W, K, MIN],
                "threshold": [W, {"key": "nT", "label": "Max deviation from median (column unit)", "default": 10}],
                "zscore": [W, {**K, "label": "k x robust z", "default": 6}, MIN],
                "trim": [W, K, MIN],
                "cap": [W, K, MIN],
                "range": [{"key": "min", "label": "Min", "default": 0}, {"key": "max", "label": "Max", "default": 100000}]},
    "smooth": {"none": [], "mean": [W, C], "median": [W, C],
               "exp": [{"key": "halflife_s", "label": "Half-life (s)", "default": None},
                       {"key": "zero_phase", "label": "Zero phase (no lag)", "type": "bool", "default": True}]}}
