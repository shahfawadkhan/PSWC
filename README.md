# PSWC magnetometer cleaning app (outliers + smoothing)

Upload NED / dIdD / LAMA / GFGM files, get one standard UTC table, remove outliers, smooth, compare runs, download.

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
Outliers: hampel (median/MAD), threshold (max deviation from local median, in the column's unit), zscore (rolling), trim (percentile of residual), cap (clip residual to percentiles), range.
Smoothing: mean, median, exp (exponential, optional zero-phase). "Centered" off = trailing window, for real-time use.
Windows are in seconds (time-based, so gaps do not distort them). Default window = 11 samples.
Fill values (9999999 / all-9s) become NaN on reading and stay gaps. Noise = robust noise of first differences.

## Notes
- Time: data is stored in UTC. NED files are written in Pakistan local time (LT = UTC+5, confirmed) and shifted on reading; dIdD, LAMA and GFGM files are already UTC. The page can show either zone.
- Units: X/Y/Z/F/H in nT, LAMA D in arc-minutes, dIdD Inc/Dec in degrees, GFGM Temp in °C. The threshold method uses the unit of the column.
- If several files hold the same timestamp, the first is kept; the count of dropped duplicates is shown.
- GFGM times are rebuilt from header start/end (constant ~60.095 Hz); falls back to whole-second labels.
- Datasets live in server memory (last 4); a restart needs a re-upload.
- Not included yet: CDF output, Pi/Pc and earthquake modules, server integration.
