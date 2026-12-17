# PSWC magnetometer cleaning app (outliers + smoothing)

Upload Xianhuashun (NED) / dIdD / LAMA / GFGM / Overhauser files, get one standard UTC table, remove outliers, smooth, compare runs, download (ASCII, PNG, CDF).

Overhauser files (DDMMYYYY.txt, lines "HHMMSS F quality", UTC) are told apart from GFGM .txt files by their content; readings with quality below 50 are set missing.

## Run (Windows PowerShell, two terminals)
Backend (needs Python 3.10+):
    cd backend
    python -m pip install -r requirements.txt
    python app.py
Frontend (needs Node.js 18+):
    cd frontend
    npm install
    npm run dev
Open http://localhost:5173

## Methods
Outliers work on the residual from a running median; spread is measured robustly (MAD), and a "minimum size" (default 2, column unit) stops tiny natural wiggles from being flagged:
hampel (|residual| > k x local MAD, k 5), zscore (robust z: spread over 5 x the window, k 6, catches more), trim (remove beyond the hampel limit), cap (clip to that limit, keeps every point), threshold (fixed size from the median), range, manual.
Smoothing: mean, median, exp (exponential, optional zero-phase). "Centered" off = trailing window, for real-time use.
Windows are in seconds (time-based, so gaps do not distort them). Defaults per instrument (outlier / smoothing): Xianhuashun 60 / 11 s, dIdD 120 / 15 s, LAMA 1200 / 180 s, GFGM 60 / 11 s.
Rule of thumb (tested on real data): a pulsation is damaged when the window is about half its period; windows at least as long as the period are safe. Smoothing windows of 60 s remove Pc1-Pc4 waves.
Fill values (9999999 / all-9s) become NaN on reading and stay gaps. Noise = robust noise of first differences.

## Notes
- Time: data is stored in UTC. NED files are written in Pakistan local time (LT = UTC+5, confirmed) and shifted on reading; dIdD, LAMA and GFGM files are already UTC. The page can show either zone.
- Units: X/Y/Z/F/H in nT, LAMA D in arc-minutes, dIdD Inc/Dec in degrees, GFGM Temp in °C, Overhauser F in nT (quality has no unit). The threshold method uses the unit of the column.
- If several files hold the same timestamp, the first is kept; the count of dropped duplicates is shown.
- GFGM times are rebuilt from header start/end (constant ~60.095 Hz); falls back to whole-second labels.
- Datasets live in server memory (last 4); a restart needs a re-upload.
- Not included yet: CDF output, Pi/Pc and earthquake modules, server integration.
