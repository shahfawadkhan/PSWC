import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-basic-dist-min";
import { Icon } from "../icons";
import { card, segWrap, seg } from "../ui";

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

// One panel per column, all on one shared time axis (zooming one zooms all).
export default function PlotCard({ ds, zone, col, setCol, view, setView, shown, data, onRelayout, onGraph, title, win, procLabel }) {
  const cols = data ? shown.filter((c) => data[c]) : [];
  const n = Math.max(cols.length, 1), gap = n > 1 ? 0.045 : 0, h = (1 - gap * (n - 1)) / n;
  // total height: 200 px per panel, 150 px when there are 5 or more (fewer scrolls); given to Plotly too,
  // because Plotly does not notice when its box grows (e.g. switching Single -> Stacked)
  const height = view === "stacked" ? Math.max(500, 160 + (n >= 5 ? 150 : 200) * n) : 500;
  const traces = [], layout = {
    height, autosize: true,
    font: FONT,
    title: { text: title, font: { size: 13, color: "#0F172A" }, x: 0, xref: "paper", xanchor: "left", y: 1, yref: "paper", yanchor: "bottom", pad: { b: 12 } },
    uirevision: `${ds.id}${view}${col}${zone}${win.start}${win.end}`,
    margin: { l: 84, r: 24, t: 78, b: 84 }, paper_bgcolor: "#fff", plot_bgcolor: "#fff",
    hovermode: "x unified", hoverlabel: { bgcolor: "#fff", bordercolor: LINE, font: { family: FONT.family, size: 12, color: "#0F172A" } },
    xaxis: { title: { text: zone === "lt" ? "Time (LT, UTC+5)" : "Time (UTC)", standoff: 8 }, range: [win.start, win.end], gridcolor: GRID,
      showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, anchor: n > 1 ? `y${n}` : "y", showspikes: true, spikecolor: "#94A3B8", spikethickness: 1, spikedash: "dot" },
    legend: { orientation: "h", x: 0.5, xanchor: "center", yref: "container", y: 0.01, yanchor: "bottom", font: { size: 11.5 } },   // below the time-axis title
  };
  cols.forEach((c, i) => {
    const d = data[c], ya = i ? `y${i + 1}` : "y", top = 1 - i * (h + gap);
    const unit = ds.units?.[c], first = i === 0;
    const tr = (s, name, extra) => s && traces.push({ x: s.t, y: s.v, name, yaxis: ya, legendgroup: name, showlegend: first, connectgaps: false, type: "scatter", hovertemplate: "%{y:.2f}", ...extra });
    tr(d.raw, "raw", { mode: "lines", line: { color: C.raw, width: 1 } });
    tr(d.clean, procLabel, { mode: "lines", line: { color: C.clean, width: 1.3 }, opacity: 0.9 });
    tr(d.out, "removed / capped", { mode: "markers", marker: { color: C.out, size: 5, line: { color: "#fff", width: 0.8 } } });
    layout[first ? "yaxis" : `yaxis${i + 1}`] = {
      domain: [Math.max(0, top - h), top], title: { text: unit ? `${c} (${unit})` : c, font: { size: 12, color: "#0F172A" } },
      exponentformat: "none", tickformat: "~f", hoverformat: ".2f", separatethousands: false,   // plain numbers: no "k", no commas
      gridcolor: GRID, zeroline: false, showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, automargin: true,
    };
  });

  return (
    <div className={`${card} mb-5 p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon name="activity" /></span>
          <h2 className="text-sm font-semibold text-slate-900" title="Drag to zoom, double-click to reset">Plot</h2>
          <div className={segWrap}>
            <button className={seg(view === "single")} onClick={() => setView("single")}>Single</button>
            <button className={seg(view === "stacked")} onClick={() => setView("stacked")}>Stacked</button>
          </div>
        </div>
        {view === "single" && (
          <div className={segWrap}>
            {ds.columns.map((c) => <button key={c} onClick={() => setCol(c)} className={`${seg(c === col)} min-w-[40px]`}>{c}</button>)}
          </div>
        )}
      </div>
      {cols.length > 0 && <Readouts cols={cols} data={data} units={ds.units} />}
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-100">
        <Plot data={traces} layout={layout} onRelayout={onRelayout} onInitialized={(f, gd) => onGraph(gd)} onUpdate={(f, gd) => onGraph(gd)}
          useResizeHandler style={{ width: "100%", height }}
          config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"] }} />
      </div>
    </div>
  );
}
