import { useEffect, useRef, useState } from "react";
import { getMethods, getSeries, getStations, processRun, detectOutliers, resetCleaning, undoRun, redoRun, uploadFiles, wakeServer, NetworkError } from "./api";
import Plotly from "plotly.js-cartesian-dist-min";
import { addDays, addSeconds } from "./time";
import { stepKey } from "./steps";
import Header from "./components/Header";
import UploadPanel from "./components/UploadPanel";
import CleanPanel from "./components/CleanPanel";
import ExportPanel from "./components/ExportPanel";
import Stats, { DatasetDetails } from "./components/Stats";
import FileBar from "./components/FileBar";
import PlotCard from "./components/PlotCard";
import HistoryTable from "./components/HistoryTable";
import Welcome from "./components/Welcome";
import { Connector } from "./components/Section";
import CdfViewer from "./components/CdfViewer";
import { instName, AUX_COLUMNS } from "./ui";
import { Icon, Spinner } from "./icons";

export default function App() {
  const [methods, setMethods] = useState(null);
  const [stations, setStations] = useState([]);
  const [files, setFiles] = useState([]);
  const [instrument, setInstrument] = useState("auto");
  const [station, setStation] = useState("auto");
  const [ds, setDs] = useState(null);
  const [datasets, setDatasets] = useState([]);    // every dataset loaded in this session (the server keeps the last 4), for comparing
  const [zone, setZone] = useState("utc");          // time zone shown: "utc" or "lt" (Pakistan time = UTC + 5)
  const [fileIdx, setFileIdx] = useState(0);
  const [mode, setMode] = useState("file");         // "file" = the file's own span, "day" = 24 h days in the shown zone
  const [days, setDays] = useState(1);
  const [dayShift, setDayShift] = useState(0);
  const [cols, setCols] = useState([]);
  const [col, setCol] = useState("");
  const [outlier, setOutlier] = useState({ method: "none" });
  const [smooth, setSmooth] = useState({ method: "none" });
  const [steps, setSteps] = useState({ enabled: false, mode: "between", min_nT: 3, window_s: 120, max_transition_s: 30 });   // step (level-shift) correction
  const [skip, setSkip] = useState([]);             // detected steps the user switched off ("column|time"), not corrected by Apply
  const toggleStep = (c, t) => setSkip((l) => (l.includes(stepKey(c, t)) ? l.filter((k) => k !== stepKey(c, t)) : [...l, stepKey(c, t)]));
  const [scope, setScope] = useState("file");       // clean "all" files, "this file" (default) or a selected "range"
  const [rStart, setRStart] = useState("");
  const [rEnd, setREnd] = useState("");
  const [zoom, setZoom] = useState(null);
  const [history, setHistory] = useState([]);
  const [data, setData] = useState(null);           // { column: series } for the columns being plotted
  const [view, setView] = useState("single");       // "single" = one component, "stacked" = all components in panels
  const [show, setShow] = useState("both");         // plot shows "raw", "clean" (after cleaning) or "both"
  const [detected, setDetected] = useState(null);   // { column: {count, t, v} } from "Detect outliers", shown in red until Apply
  const [detectedWhere, setDetectedWhere] = useState("");   // which part of the data Detect searched, said in the red note
  useEffect(() => { setDetected(null); setSkip([]); }, [ds, outlier, steps.enabled, steps.min_nT, steps.window_s, steps.max_transition_s, cols.join("|"), scope, fileIdx, rStart, rEnd]);   // (the correction mode does not change what is found)   // settings changed: detect again
  const req = useRef(0);                            // ignores answers to older plot requests
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const timer = useRef(null);
  const graph = useRef(null);                   // the plot element, used for the PNG export
  const [ops, setOps] = useState([]);           // what was applied: "cl" (outliers) and/or "sm" (smoothing)

  const [details, setDetails] = useState(false);       // dataset details side panel
  const [server, setServer] = useState("checking");    // "checking" | "waking" | "online" | "offline"
  const connect = () => wakeServer(() => setServer("waking"))
    .then((m) => { setMethods(m); setServer("online"); getStations().then(setStations).catch(() => {}); return true; })
    .catch((e) => { setServer("offline"); setError(e.message); return false; });
  useEffect(() => {
    connect();
    const keepAwake = setInterval(() => getMethods().catch(() => {}), 10 * 60 * 1000);   // stops the server sleeping while the page is open
    return () => clearInterval(keepAwake);
  }, []);

  // The time window shown in the plot (strings in the shown zone)
  let win = null;
  if (ds) {
    const f = ds.files[fileIdx], s0 = f[`start_${zone}`].slice(0, 19);
    if (mode === "day") {
      const start = addDays(`${s0.slice(0, 10)} 00:00:00`, dayShift * days);
      win = { start, end: addDays(start, days) };
    } else {
      win = { start: s0, end: days === 1 ? f[`end_${zone}`].slice(0, 19) : addDays(s0, days) };
    }
  }

  const shown = !ds || view === "pulsations" ? [] : view === "stacked" ? ds.columns.filter((c) => !AUX_COLUMNS.includes(c)) : col ? [col] : [];   // Single and Compare (before/after) use the chosen column; Pulsations loads its own data
  const loadSeries = (range) => {
    if (!ds || !win || !shown.length) return;
    const n = ++req.current, r = range || [win.start, win.end];
    Promise.all(shown.map((c) => getSeries(ds.id, c, r, zone)))
      .then((a) => { if (n === req.current) setData(Object.fromEntries(shown.map((c, i) => [c, a[i]]))); })
      .catch((e) => setError(e.message));
  };
  useEffect(() => { setZoom(null); loadSeries(null); }, [ds, col, view, zone, win && win.start, win && win.end]);
  useEffect(() => { if (version) loadSeries(zoom); }, [version]);

  const run = async (job) => {
    setBusy(true); setError("");
    try { await job(); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const onUpload = () => run(async () => {
    let d;
    try { d = await uploadFiles(files, instrument, station); }
    catch (e) {                                   // server asleep: wait for it, then send the files once more
      if (!(e instanceof NetworkError)) throw e;
      setServer("waking");
      if (!(await connect())) throw e;
      d = await uploadFiles(files, instrument, station);
    }
    applyDataset(d);
  });

  // make a dataset (from an upload, or a CDF sent from the viewer) the working data
  const applyDataset = (d) => {
    setDs(d); setZone(d.native.toLowerCase()); setFileIdx(0); setMode("file"); setDays(1); setDayShift(0);
    setDatasets((l) => [...l.filter((x) => x.id !== d.id), d].slice(-4));
    if (view === "compare") setView("single");
    setCols(d.columns.filter((c) => !AUX_COLUMNS.includes(c))); setCol(d.columns[0]);
    setHistory([]); setData(null); setOutlier({ method: "none" }); setSmooth({ method: "none" }); setSteps((s) => ({ ...s, enabled: false }));
    setScope("file"); setRStart(""); setREnd(""); setOps([]); setShow("both");
  };

  // the time range a Detect / Apply works on ("This file", "All files" or a selected range)
  const cleanRange = () => {
    if (scope === "range" && (!rStart || !rEnd)) throw new Error("Type a start and an end time for the range, or press 'Use plot zoom'.");
    if (scope === "range") return { start: rStart, end: rEnd };
    if (scope === "file") { const f = ds.files[fileIdx]; return { start: f[`start_${zone}`], end: f[`end_${zone}`] }; }
    return null;
  };

  // step 1: mark the outliers in red on the raw data; nothing is changed yet
  const onDetect = () => run(async () => {
    setDetected(await detectOutliers(ds.id, { columns: cols, outlier, steps, zone, range: cleanRange() })); setSkip([]);
    const f = ds.files[fileIdx], many = ds.files.length > 1;
    setDetectedWhere(scope === "all" ? (many ? `in all ${ds.files.length} files` : "")
      : scope === "file" ? (many ? `in ${f.name} only (${f[`start_${zone}`].slice(0, 16)} to ${f[`end_${zone}`].slice(0, 16)}); choose "All files" to search every file` : "")
      : `between ${rStart.slice(0, 16)} and ${rEnd.slice(0, 16)} only`);
    setShow("raw");
  });

  // step 2: remove them (interpolated if ticked) and smooth; the plot then shows the new data
  const onApply = () => run(async () => {
    const range = cleanRange();
    const skipBy = {};                              // switched-off steps, per column
    skip.forEach((k) => { const [c, t] = k.split("|"); (skipBy[c] = skipBy[c] || []).push(t); });
    const r = await processRun(ds.id, { columns: cols, outlier, smooth, steps: { ...steps, skip: skipBy }, zone, range });
    setOps(r.ops);
    setHistory((h) => { const kept = h.filter((x) => !x.undone); return [...kept, { n: kept.length + 1, outlier, smooth, steps, range, report: r.report, detectedBefore: detected, skipBefore: skip }]; });   // a new run drops undone ones
    setDetected(null);
    setVersion((v) => v + 1);
    setShow("clean");                               // show the transformed data straight after Apply
  });

  const onReset = () => run(async () => { await resetCleaning(ds.id); setHistory([]); setOps([]); setShow("both"); setVersion((v) => v + 1); });

  // undo / redo whole runs (the server rebuilds the cleaned data from the raw data); undone runs stay in the history, greyed
  const canUndo = history.some((h) => !h.undone), canRedo = history.some((h) => h.undone);
  const onUndo = () => canUndo && run(async () => {
    const r = await undoRun(ds.id);
    const i = history.map((x) => !x.undone).lastIndexOf(true), before = history[i]?.detectedBefore || null;
    setOps(r.ops);
    setHistory((h) => h.map((x, k) => (k === i ? { ...x, undone: true } : x)));
    setDetected(before); setSkip(history[i]?.skipBefore || []);                            // back to the screen before that Apply: its red detected points return
    setShow(before ? "raw" : r.runs ? "clean" : "both"); setVersion((v) => v + 1);
  });
  const onRedo = () => canRedo && run(async () => {
    const r = await redoRun(ds.id);
    setOps(r.ops);
    setHistory((h) => { const i = h.findIndex((x) => x.undone); return h.map((x, k) => (k === i ? { ...x, undone: false } : x)); });
    setDetected(null); setShow("clean"); setVersion((v) => v + 1);
  });
  useEffect(() => {                                 // Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z), but not while typing in a box
    const k = (e) => {
      if (!(e.ctrlKey || e.metaKey) || ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) { e.preventDefault(); onUndo(); }
      else if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); onRedo(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // file / day navigation
  const chooseFile = (i) => { setFileIdx(Math.max(0, Math.min(ds.files.length - 1, i))); setDayShift(0); };
  const chooseMode = (m) => { setMode(m); setDayShift(0); };
  const chooseDays = (n) => { setDays(n); setDayShift(0); };
  const chooseZone = (z) => { setZone(z); setDayShift(0); };
  const step = (dir) => (mode === "file" ? chooseFile(fileIdx + dir) : setDayShift((s) => s + dir));
  const dsStart = ds ? ds[`start_${zone}`].slice(0, 19) : "", dsEnd = ds ? ds[`end_${zone}`].slice(0, 19) : "";
  const canPrev = ds && (mode === "file" ? fileIdx > 0 : win.start > `${dsStart.slice(0, 10)} 00:00:00`);
  const canNext = ds && (mode === "file" ? fileIdx < ds.files.length - 1 : win.end <= dsEnd);

  // title above the plot: station | file name(s) | time span (zone)
  let title = "";
  if (ds) {
    const [a, b] = zoom ? zoom.map((x) => String(x).replace("T", " ").slice(0, 19)) : [win.start, win.end];   // what is on screen (follows zoom / pan)
    const inWin = ds.files.filter((f) => f[`end_${zone}`].slice(0, 19) >= a && f[`start_${zone}`].slice(0, 19) <= b);
    const label = !inWin.length ? ds.files[fileIdx].name : inWin.length === 1 ? inWin[0].name : `${inWin[0].name} ... ${inWin[inWin.length - 1].name} (${inWin.length} files)`;
    title = `<b>${ds.station || instName(ds.instrument)}</b> | ${label}<br>${a.slice(0, 16)} to ${b.slice(0, 16)} (${zone.toUpperCase()})`;
  }

  const onRelayout = (ev) => {            // zoom: remember the range and ask the backend for finer detail
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (ev["xaxis.range[0]"]) { const r = [ev["xaxis.range[0]"], ev["xaxis.range[1]"]]; setZoom(r); loadSeries(r); }
      else if (ev["xaxis.autorange"]) { setZoom(null); loadSeries(null); }
    }, 300);
  };
  const useZoom = () => { if (zoom) { setRStart(String(zoom[0]).slice(0, 19)); setREnd(String(zoom[1]).slice(0, 19)); } };
  const useWindow = () => { setRStart(win.start); setREnd(win.end); };

  // PNG of the plot, named like the ASCII file: original name + _cl / _sm / _clsm (raw: _raw) + column
  const suffix = ops.includes("cl") && ops.includes("sm") ? "clsm" : ops.includes("cl") ? "cl" : ops.includes("sm") ? "sm" : "raw";
  const code = ds ? ds.station || instName(ds.instrument) : "";
  const day8 = (s) => s.slice(0, 10).replaceAll("-", "");
  const base = !ds ? "" : mode === "file" && days === 1 ? ds.files[fileIdx].name.replace(/\.[^.]+$/, "") : `${code}_${day8(win.start)}_${day8(addSeconds(win.end, -1))}_${zone.toUpperCase()}`;
  const onPng = () => Plotly.downloadImage(graph.current, { format: "png", width: 1600, height: view === "stacked" ? Math.max(800, 300 * shown.length) : 800, scale: 1,
    filename: `${base}_${suffix}_${view === "stacked" ? shown.join("") : col}` });
  // legend name of the processed line: says what was applied
  const active = history.filter((h) => !h.undone);
  const procLabel = [active.some((h) => h.steps?.enabled) && "steps corrected", active.some((h) => h.outlier.method !== "none") && "outliers removed",
    active.some((h) => h.smooth.method !== "none") && "smoothed"].filter(Boolean).join(" + ") || "cleaned";

  // which data an export / CDF view covers: the file shown, or the whole plot window when several days are shown
  const exportQuery = (which) => (mode === "file" && days === 1 ? { which, scope: "file", file: fileIdx } : { which, scope: "window", start: win.start, end: win.end });
  const [cdfOpen, setCdfOpen] = useState(false);

  const onSaveSettings = () => {
    const blob = new Blob([JSON.stringify({ instrument: ds.instrument, station: ds.station, file_time: ds.native, time_shown: zone.toUpperCase(), columns: cols, outlier, smooth, steps, history: history.map((h) => ({ outlier: h.outlier, smooth: h.smooth, steps: h.steps, range: h.range })) }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "cleaning_settings.json"; a.click();
  };

  return (
    <div className="flex h-screen flex-col">
      <Header busy={busy} zone={zone} setZone={chooseZone} server={server} onRetry={() => { setError(""); setServer("checking"); connect(); }} onCdf={() => setCdfOpen(true)} />
      {cdfOpen && <CdfViewer ds={ds} query={exportQuery} zone={zone} hasRun={canUndo} onClose={() => setCdfOpen(false)} onProcess={applyDataset} />}
      <div className="grid min-h-0 flex-1 grid-cols-[360px_1fr]">
        <aside className="overflow-auto border-r border-slate-200 bg-[#FBFBFC] p-4">
          <UploadPanel {...{ files, setFiles, instrument, setInstrument, stations, station, setStation, ds, onUpload, busy }} />
          <Connector done={!!ds} />
          <CleanPanel {...{ ds, methods, zone, cols, setCols, outlier, setOutlier, smooth, setSmooth, steps, setSteps, scope, setScope, rStart, setRStart, rEnd, setREnd, zoom, useZoom, useWindow, onApply, onDetect, detected, detectedWhere, skip, onReset, canRedo, busy, hasRun: canUndo }} />
          <Connector done={canUndo} />
          <ExportPanel {...{ ds, zone, onPng, onSaveSettings }} query={exportQuery} hasRun={canUndo} hasPlot={!!data} onViewCdf={() => setCdfOpen(true)} />
        </aside>
        <main className="dotgrid overflow-auto px-6 py-5">
          {server === "waking" && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-card">
              <Spinner className="mt-0.5 h-4 w-4 flex-none text-amber-600" />
              <span><b className="font-semibold">Waking up the processing server…</b> It sleeps after 15 minutes without use and takes up to a minute to start. This page will continue on its own.</span>
            </div>
          )}
          {error && (
            <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-card">
              <Icon name="alert" className="mt-0.5 h-4 w-4 flex-none text-rose-500" />
              <span className="flex-1 font-medium">{error}</span>
              <button onClick={() => setError("")} className="rounded-md p-0.5 text-rose-400 transition hover:bg-rose-100 hover:text-rose-700" aria-label="Dismiss">
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
          )}
          {!ds && <Welcome />}
          {ds && (<>
            <Stats ds={ds} zone={zone} onDetails={() => setDetails(true)} />
            {details && <DatasetDetails ds={ds} zone={zone} onClose={() => setDetails(false)} />}
            <FileBar {...{ ds, fileIdx, chooseFile, mode, chooseMode, days, chooseDays, step, canPrev, canNext }} />
            <PlotCard {...{ ds, datasets, zone, col, setCol, view, setView, show, setShow, shown, data, detected, onRelayout, title, win, procLabel, onUndo, onRedo, canUndo, canRedo, busy, zoom, version, skip, toggleStep, stepMode: steps.mode }} onGraph={(gd) => (graph.current = gd)} />
            <HistoryTable history={history} />
          </>)}
        </main>
      </div>
    </div>
  );
}
