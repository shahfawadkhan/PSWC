import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";
import { Icon } from "../icons";
import { card, segWrap, seg } from "../ui";
import ComparePanel from "./ComparePanel";
import BeforeAfter from "./BeforeAfter";
import PulsationPanel from "./PulsationPanel";
import { useState } from "react";

const Plot = (factory.default || factory)(Plotly);

const FONT = { family: "Inter, Segoe UI, sans-serif", size: 12, color: "#334155" };
const GRID = "#EEF1F5", LINE = "#CBD5E1";
const C = { raw: "#A0ABBE", clean: "#1F4B99", out: "#DC2626" };

// Min / max / mean / range of what is on screen (the plotted series keep each bucket's min and max, so min and max are exact).
function readout(s) {
  if (!s) return null;
  let mn = Infinity, mx = -Infinity, sum = 0, k = 0;
  for (const x of s.v) if (x != null) { if (x < mn) mn = x; if (x > mx) mx = x; sum += x; k++; }
  return k ? { mn, mx, mean: sum / k, range: mx - mn } : null;
}

function Readouts({ cols, data, units }) {
  return (
    <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cols.length, 4)}, minmax(0, 1fr))` }}>
      {cols.map((c) => {
        const clean = !!data[c].clean, r = readout(clean ? data[c].clean : data[c].raw), u = units?.[c] || "";
        if (!r) return null;
        const cell = (k, v, strong) => (
          <div className="min-w-0">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">{k}</div>
            <div className={`truncate font-mono text-[13px] tabular-nums ${strong ? "font-semibold text-brand-700" : "text-slate-800"}`}>{v.toFixed(2)}</div>
          </div>
        );
        return (
          <div key={c} className="flex items-center gap-3 rounded-xl bg-slate-50/80 px-3 py-2 ring-1 ring-slate-100">
            <div className="flex-none leading-tight">
              <div className="text-sm font-bold text-slate-900">{c}</div>
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">{clean ? "cleaned" : "raw"}{u ? ` · ${u}` : ""}</div>
            </div>
            <div className="grid flex-1 grid-cols-4 gap-2 border-l border-slate-200 pl-3">
              {cell("Min", r.mn)}{cell("Max", r.mx)}{cell("Mean", r.mean)}{cell("Range", r.range, true)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const undoBtn = "inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-white";

// One panel per column, all on one shared time axis (zooming one zooms all).
export default function PlotCard({ ds, datasets = [], zone, col, setCol, view, setView, show, setShow, shown, data, detected, onRelayout, onGraph, title, win, procLabel, onUndo, onRedo, canUndo, canRedo, busy, zoom, version }) {
  const cols = data ? shown.filter((c) => data[c]) : [];
  const [cmp, setCmp] = useState("ba");             // Compare: "ba" = before / after cleaning (current data), "inst" = instruments
  const inst = view === "compare" && cmp === "inst";
  const hasClean = cols.some((c) => data[c].clean);
  const mode = hasClean ? show : "raw";               // before any cleaning there is only raw data
  const n = Math.max(cols.length, 1), gap = n > 1 ? 0.045 : 0, h = (1 - gap * (n - 1)) / n;
  // total height: 200 px per panel, 150 px when there are 5 or more (fewer scrolls); given to Plotly too,
  // because Plotly does not notice when its box grows (e.g. switching Single -> Stacked)
  // "Both" view of one component: a small panel underneath shows raw - cleaned (what the cleaning changed, and by how much)
  const showDiff = view === "single" && mode === "both" && cols.length === 1 && !!data[cols[0]].diff;
  const height = view === "stacked" ? Math.max(500, 160 + (n >= 5 ? 150 : 200) * n) : showDiff ? 600 : 500;
  const traces = [], layout = {
    height, autosize: true,
    font: FONT,
    title: { text: title, font: { size: 13, color: "#0F172A" }, x: 0, xref: "paper", xanchor: "left", y: 1, yref: "paper", yanchor: "bottom", pad: { b: 12 } },
    uirevision: `${ds.id}${view}${col}${zone}${win.start}${win.end}${mode}`,   // switching raw/cleaned rescales the y axis
    margin: { l: 84, r: 24, t: 78, b: 84 }, paper_bgcolor: "#fff", plot_bgcolor: "#fff",
    hovermode: "x unified", hoverlabel: { bgcolor: "#fff", bordercolor: LINE, font: { family: FONT.family, size: 12, color: "#0F172A" } },
    xaxis: { title: { text: zone === "lt" ? "Time (LT, UTC+5)" : "Time (UTC)", standoff: 8 }, range: zoom || [win.start, win.end], type: "date", minallowed: win.start, maxallowed: win.end,   /* type set: with no data yet Plotly would guess "linear" and fail on the time limits */ gridcolor: GRID,
      showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, anchor: n > 1 ? `y${n}` : "y", showspikes: true, spikecolor: "#94A3B8", spikethickness: 1, spikedash: "dot" },
    legend: { orientation: "h", x: 0.5, xanchor: "center", yref: "container", y: 0.01, yanchor: "bottom", font: { size: 11.5 } },   // below the time-axis title
  };
  cols.forEach((c, i) => {
    const d = data[c], ya = i ? `y${i + 1}` : "y", top = 1 - i * (h + gap);
    const unit = ds.units?.[c], first = i === 0;
    const tr = (s, name, extra) => s && traces.push({ x: s.t, y: s.v, name, yaxis: ya, legendgroup: name, showlegend: first, connectgaps: false, type: "scatter", hovertemplate: "%{y:.2f}", ...extra });
    if (mode !== "clean") tr(d.raw, "raw", { mode: "lines", line: { color: mode === "raw" ? C.clean : C.raw, width: mode === "raw" ? 1.2 : 1 } });
    if (mode !== "raw") tr(d.clean, procLabel, { mode: "lines", line: { color: C.clean, width: 1.3 }, opacity: mode === "both" ? 0.9 : 1 });
    if (mode === "both") tr(d.out, "removed / capped", { mode: "markers", marker: { color: C.out, size: 5, line: { color: "#fff", width: 0.8 } } });
    // step 1 (Detect): outliers found but not removed yet, drawn in red on the data
    if (detected?.[c] && mode !== "clean") {
      const k = detected[c];
      traces.push({ x: k.t, y: k.v, name: `detected outliers (press Apply to remove)`, yaxis: ya, legendgroup: "det", showlegend: first,
        type: "scatter", mode: "markers", marker: { color: C.out, size: 7, symbol: "circle-open", line: { color: C.out, width: 2 } }, hovertemplate: "%{y:.2f} (outlier)" });
    }
    const S = detected?.[c]?.steps || [];   // steps found by Detect: orange diamonds at the middle of each jump, with its size
    if (S.length && mode !== "clean")
      traces.push({ ...{ x: S.map((p) => p.t), y: S.map((p) => (p.before + p.after) / 2), type: "scatter", mode: "markers+text",
        text: S.map((p) => `${p.size > 0 ? "+" : "−"}${Math.abs(p.size).toFixed(1)}`), textposition: "middle right", textfont: { size: 10, color: "#B45309" },
        marker: { color: "#F59E0B", size: 11, symbol: "diamond-tall", line: { color: "#B45309", width: 1 } },
        customdata: S.map((p) => [p.size, p.before, p.after]),
        hovertemplate: "step %{customdata[0]:+.2f}<br>level %{customdata[1]:.2f} → %{customdata[2]:.2f}<extra></extra>" }, name: "detected steps (press Apply to correct)", yaxis: ya, legendgroup: "steps", showlegend: first });
    layout[first ? "yaxis" : `yaxis${i + 1}`] = {
      domain: [Math.max(0, top - h), top], title: { text: unit ? `${c} (${unit})` : c, font: { size: 12, color: "#0F172A" } },
      exponentformat: "none", tickformat: "~f", hoverformat: ".2f", separatethousands: false,   // plain numbers: no "k", no commas
      gridcolor: GRID, zeroline: false, showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, automargin: true,
    };
  });
  if (showDiff) {
    const c = cols[0], unit = ds.units?.[c];
    layout.yaxis.domain = [0.31, 1];
    layout.yaxis2 = { domain: [0, 0.23], title: { text: `raw − cleaned${unit ? ` (${unit})` : ""}`, font: { size: 11, color: "#0F172A" } },
      exponentformat: "none", tickformat: "~f", hoverformat: ".2f", gridcolor: GRID, zeroline: true, zerolinecolor: "#CBD5E1",
      showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, automargin: true };
    layout.xaxis.anchor = "y2";
    traces.push({ x: data[c].diff.t, y: data[c].diff.v, name: "difference (raw − cleaned)", yaxis: "y2", type: "scatter", mode: "lines",
      connectgaps: false, line: { color: "#B45309", width: 1 }, hovertemplate: "%{y:.2f}" });
  }

  return (
    <div className={`${card} mb-5 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon name="activity" /></span>
          <h2 className="text-sm font-semibold text-slate-900" title="Drag to zoom, double-click to reset">Plot</h2>
          <div className={segWrap}>
            <button className={seg(view === "single")} onClick={() => setView("single")}>Single</button>
            <button className={seg(view === "stacked")} onClick={() => setView("stacked")}>Stacked</button>
            <button className={seg(view === "compare")} onClick={() => setView("compare")} title="Before / after cleaning, or several instruments">Compare</button>
            <button className={seg(view === "pulsations")} onClick={() => setView("pulsations")} title="Pi / Pc pulsations: FFT band-pass, inverse FFT, spectrogram and detected events">Pulsations</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!inst && (canUndo || canRedo) && (
            <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
              <button className={undoBtn} onClick={onUndo} disabled={busy || !canUndo} title="Undo the last Apply (Ctrl+Z)">
                <Icon name="reset" className="h-3.5 w-3.5" /> Undo
              </button>
              <span className="w-px bg-slate-200" />
              <button className={undoBtn} onClick={onRedo} disabled={busy || !canRedo} title="Apply again what was undone (Ctrl+Y)">
                <Icon name="reset" className="h-3.5 w-3.5 -scale-x-100" /> Redo
              </button>
            </div>
          )}
          {hasClean && view !== "compare" && view !== "pulsations" && (
            <div className={segWrap} title="Raw = original data; Cleaned = after outlier removal / smoothing; Both = compare, with removed points in red">
              {[["raw", "Raw"], ["clean", "Cleaned"], ["both", "Both"]].map(([k, t]) => (
                <button key={k} className={seg(mode === k)} onClick={() => setShow(k)}>{t}</button>
              ))}
            </div>
          )}
          {view === "compare" && (
            <div className={segWrap}>
              <button className={seg(cmp === "ba")} onClick={() => setCmp("ba")} title="This data before and after cleaning">Before / After</button>
              <button className={seg(cmp === "inst")} onClick={() => setCmp("inst")} title="The same component from several instruments">Instruments</button>
            </div>
          )}
          {(view === "single" || (view === "compare" && cmp === "ba")) && (
            <div className={segWrap}>
              {ds.columns.map((c) => <button key={c} onClick={() => setCol(c)} className={`${seg(c === col)} min-w-[40px]`}>{c}</button>)}
            </div>
          )}
        </div>
      </div>
      {view === "pulsations" ? <PulsationPanel ds={ds} zone={zone} win={win} hasRun={canUndo} title={title} version={version} />
        : inst ? <ComparePanel datasets={datasets} ds={ds} zone={zone} win={win} title={title} />
        : view === "compare" ? (cols[0] ? <BeforeAfter c={cols[0]} d={data[cols[0]]} unit={ds.units?.[cols[0]]} zone={zone} win={win} zoom={zoom} title={title}
            procLabel={procLabel} detected={detected?.[cols[0]]} onRelayout={onRelayout} /> : null) : (<>
        {cols.length > 0 && <Readouts cols={cols} data={data} units={ds.units} />}
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-100">
          <Plot data={traces} layout={layout} onRelayout={onRelayout} onInitialized={(f, gd) => onGraph(gd)} onUpdate={(f, gd) => onGraph(gd)}
            useResizeHandler style={{ width: "100%", height }}
            config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"] }} />
        </div>
      </>)}
    </div>
  );
}
