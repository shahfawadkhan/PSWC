import { useState } from "react";
import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";

const Plot = (factory.default || factory)(Plotly);
const FONT = { family: "Inter, Segoe UI, sans-serif", size: 11.5, color: "#334155" };
const GRID = "#EEF1F5", LINE = "#CBD5E1";

// The current component before cleaning (top), after cleaning (middle) and the difference (bottom), on one time axis.
export default function BeforeAfter({ c, d, unit, zone, win, zoom, title, procLabel, detected, onRelayout }) {
  const [same, setSame] = useState(false);       // same y scale for before and after
  const hasClean = !!d?.clean;
  const u = unit ? ` (${unit})` : "";
  const removed = d?.out || detected;               // red points: removed (after Apply) or found by Detect
  const ax = (domain, text, extra = {}) => ({ domain, title: { text, font: { size: 11, color: "#0F172A" } }, gridcolor: GRID, zeroline: false,
    showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, exponentformat: "none", tickformat: "~f", hoverformat: ".2f", automargin: true, ...extra });
  const height = hasClean ? 750 : 450;
  const layout = {
    height, font: FONT, paper_bgcolor: "#fff", plot_bgcolor: "#fff", hovermode: "x unified", showlegend: false,
    margin: { l: 90, r: 24, t: 92, b: 50 }, uirevision: `${c}${win.start}${win.end}${same}`,   // room for the 3-line title
    title: { text: `${title}<br><span style="font-size:11px;color:#64748B">${c}: before and after cleaning${hasClean ? ` (${procLabel})` : ""}</span>`,
      font: { size: 12.5, color: "#0F172A" }, x: 0, xref: "paper", xanchor: "left", y: 0.97, yref: "container", yanchor: "top" },   // near the top, with a little space above
    xaxis: { range: zoom || [win.start, win.end], type: "date", minallowed: win.start, maxallowed: win.end,   /* type set: with no data yet Plotly would guess "linear" and fail on the time limits */ title: { text: zone === "lt" ? "Time (LT, UTC+5)" : "Time (UTC)", standoff: 6 }, gridcolor: GRID,
      showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE, anchor: hasClean ? "y3" : "y", showspikes: true, spikedash: "dot", spikecolor: "#94A3B8", spikethickness: 1 },
    yaxis: ax(hasClean ? [0.6, 1] : [0, 1], `Before${u}`),
    annotations: [],
  };
  const traces = [
    { x: d.raw.t, y: d.raw.v, yaxis: "y", name: "before", type: "scatter", mode: "lines", connectgaps: false, line: { color: "#64748B", width: 1 }, hovertemplate: "%{y:.2f}" },
  ];
  if (removed) traces.push({ x: removed.t, y: removed.v, yaxis: "y", name: hasClean ? "removed" : "detected", type: "scatter", mode: "markers",
    marker: { color: "#DC2626", size: 6, symbol: hasClean ? "circle" : "circle-open", line: { color: hasClean ? "#fff" : "#DC2626", width: hasClean ? 0.8 : 2 } }, hovertemplate: "%{y:.2f} (outlier)" });
  const S = detected?.steps || [];   // steps found by Detect (until Apply): orange diamonds on the before panel
  if (S.length) traces.push({ ...{ x: S.map((p) => p.t), y: S.map((p) => (p.before + p.after) / 2), type: "scatter", mode: "markers+text",
        text: S.map((p) => `${p.size > 0 ? "+" : "−"}${Math.abs(p.size).toFixed(1)}`), textposition: "middle right", textfont: { size: 10, color: "#B45309" },
        marker: { color: "#F59E0B", size: 11, symbol: "diamond-tall", line: { color: "#B45309", width: 1 } },
        customdata: S.map((p) => [p.size, p.before, p.after]),
        hovertemplate: "step %{customdata[0]:+.2f}<br>level %{customdata[1]:.2f} → %{customdata[2]:.2f}<extra></extra>" }, yaxis: "y", name: "steps" });
  if (hasClean) {
    layout.yaxis2 = ax([0.27, 0.56], `After${u}`, same ? { matches: "y" } : {});
    layout.yaxis3 = ax([0, 0.2], `Difference${u}`, { zeroline: true, zerolinecolor: "#CBD5E1" });
    traces.push({ x: d.clean.t, y: d.clean.v, yaxis: "y2", name: "after", type: "scatter", mode: "lines", connectgaps: false, line: { color: "#1F4B99", width: 1.2 }, hovertemplate: "%{y:.2f}" });
    if (d.diff) traces.push({ x: d.diff.t, y: d.diff.v, yaxis: "y3", name: "before − after", type: "scatter", mode: "lines", connectgaps: false, line: { color: "#B45309", width: 1 }, hovertemplate: "%{y:.2f}" });
  } else {
    layout.annotations.push({ text: "Apply a cleaning method to see the data after cleaning here.", xref: "paper", yref: "paper", x: 0.5, y: 0.5, showarrow: false,
      font: { size: 13, color: "#64748B" }, bgcolor: "rgba(255,255,255,0.85)" });
  }
  return (
    <div className="mt-3">
      {hasClean && (
        <label className="mb-2 flex w-fit cursor-pointer items-center gap-2 text-xs text-slate-600" title="Draw before and after with the same y axis, so their levels can be compared directly">
          <input type="checkbox" className="accent-brand-600" checked={same} onChange={(e) => setSame(e.target.checked)} /> Same scale for before and after
        </label>
      )}
      <div className="overflow-hidden rounded-xl border border-slate-100">
        <Plot data={traces} layout={layout} onRelayout={onRelayout} useResizeHandler style={{ width: "100%", height }}
          config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"],
            toImageOptions: { filename: `before_after_${c}`, width: 1600, height: Math.max(900, height * 1.3) } }} />
      </div>
    </div>
  );
}
