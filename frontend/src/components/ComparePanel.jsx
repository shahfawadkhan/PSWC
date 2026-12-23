import { useEffect, useMemo, useRef, useState } from "react";
import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";
import { getComponents, getSeries } from "../api";
import { Spinner } from "../icons";
import { segWrap, seg, chip, selectCls, instName } from "../ui";

const Plot = (factory.default || factory)(Plotly);
const FONT = { family: "Inter, Segoe UI, sans-serif", size: 11, color: "#334155" };
const GRID = "#EEF1F5", LINE = "#CBD5E1";
const COLORS = ["#1F4B99", "#B45309", "#0E7490", "#7C3AED"];
const NAMES = { X: "X (north)", Y: "Y (east)", Z: "Z (down)", H: "H (horizontal)", D: "D (declination)", F: "F (total field)", I: "I (inclination)" };
const label = (d) => `${instName(d.instrument)}${d.station ? ` · ${d.station}` : ""}`;

// Her expected output: one component from several instruments on one time axis, to compare instruments and check cleaning.
// Components an instrument does not record (e.g. H and D for X/Y/Z sensors) are calculated by the server, in common units.
export default function ComparePanel({ datasets, ds, zone, win, title }) {
  const [comps, setComps] = useState({});                 // dataset id -> components it can provide
  const [sel, setSel] = useState(() => datasets.map((d) => d.id));
  const [comp, setComp] = useState("F");
  const [layoutMode, setLayoutMode] = useState("stacked"); // "stacked" = one panel each; "overlay" = variations on one axis
  const [source, setSource] = useState("clean");           // use cleaned data where it exists
  const [series, setSeries] = useState({}), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const req = useRef(0);

  useEffect(() => {                                        // which components each dataset can give
    datasets.forEach((d) => { if (!comps[d.id]) getComponents(d.id).then((c) => setComps((m) => ({ ...m, [d.id]: c }))).catch(() => setComps((m) => ({ ...m, [d.id]: [] }))); });
    setSel((s) => [...new Set([...s.filter((id) => datasets.some((d) => d.id === id)), ...datasets.map((d) => d.id)])]);
  }, [datasets.map((d) => d.id).join("|")]);

  const common = useMemo(() => ["X", "Y", "Z", "H", "D", "F", "I"].filter((c) => sel.some((id) => comps[id]?.includes(c))), [sel.join("|"), comps]);
  useEffect(() => { if (common.length && !common.includes(comp)) setComp(common.includes("F") ? "F" : common[0]); }, [common.join("|")]);

  useEffect(() => {
    const ids = sel.filter((id) => comps[id]?.includes(comp));
    if (!ids.length) { setSeries({}); return; }
    const n = ++req.current; setBusy(true); setErr("");
    Promise.all(ids.map((id) => getSeries(id, comp, [win.start, win.end], zone, true).then((r) => [id, r]).catch((e) => [id, { error: e.message }])))
      .then((all) => { if (n === req.current) setSeries(Object.fromEntries(all)); })
      .finally(() => n === req.current && setBusy(false));
  }, [sel.join("|"), comp, win.start, win.end, zone, Object.keys(comps).length]);

  const rows = datasets.filter((d) => sel.includes(d.id) && series[d.id] && !series[d.id].error);
  const pick = (r) => (source === "clean" && r.clean ? r.clean : r.raw);
  const empty = (r) => !pick(r).v.some((v) => v != null);
  const shownRows = rows.filter((d) => !empty(series[d.id]));
  const n = layoutMode === "stacked" ? Math.max(shownRows.length, 1) : 1, gap = n > 1 ? 0.05 : 0, h = (1 - gap * (n - 1)) / n;
  const height = layoutMode === "stacked" ? Math.max(420, 140 + 190 * shownRows.length) : 480;
  const unit = shownRows[0] ? series[shownRows[0].id].unit : "";
  const layout = {
    height, font: FONT, paper_bgcolor: "#fff", plot_bgcolor: "#fff", hovermode: "x unified", showlegend: layoutMode === "overlay",
    legend: { orientation: "h", x: 0.5, xanchor: "center", yref: "container", y: 0.01, yanchor: "bottom" },
    margin: { l: 90, r: 24, t: 64, b: layoutMode === "overlay" ? 80 : 50 }, uirevision: `${comp}${layoutMode}${win.start}${win.end}`,
    title: { text: `<b>${NAMES[comp] || comp}</b> · instrument comparison<br><span style="font-size:11px;color:#64748B">${win.start.slice(0, 16)} to ${win.end.slice(0, 16)} (${zone.toUpperCase()})${layoutMode === "overlay" ? " · each series minus its own mean" : ""}</span>`,
      font: { size: 12.5, color: "#0F172A" }, x: 0, xref: "paper", xanchor: "left", y: 1, yref: "paper", yanchor: "bottom", pad: { b: 8 } },
    xaxis: { range: [win.start, win.end], title: { text: zone === "lt" ? "Time (LT, UTC+5)" : "Time (UTC)", standoff: 6 }, gridcolor: GRID, showline: true, linecolor: LINE,
      ticks: "outside", tickcolor: LINE, anchor: n > 1 ? `y${n}` : "y", showspikes: true, spikedash: "dot", spikecolor: "#94A3B8", spikethickness: 1 },
  };
  const traces = [];
  shownRows.forEach((d, i) => {
    const r = series[d.id], s = pick(r), color = COLORS[datasets.findIndex((x) => x.id === d.id) % COLORS.length];
    const k = layoutMode === "stacked" ? i : 0, ax = k ? `${k + 1}` : "";
    let y = s.v;
    if (layoutMode === "overlay") { const g = y.filter((v) => v != null), m = g.reduce((a, b) => a + b, 0) / g.length; y = y.map((v) => (v == null ? null : v - m)); }
    if (layoutMode === "stacked" || i === 0) {
      const top = 1 - k * (h + gap);
      layout[`yaxis${ax}`] = { domain: [Math.max(0, top - h), top], gridcolor: GRID, zeroline: layoutMode === "overlay", zerolinecolor: "#CBD5E1", showline: true,
        linecolor: LINE, ticks: "outside", tickcolor: LINE, exponentformat: "none", tickformat: "~f", hoverformat: ".2f", automargin: true,
        title: { text: layoutMode === "stacked" ? `${label(d)}<br>${comp} (${r.unit})` : `${comp} variation (${unit})`, font: { size: 10.5, color: "#0F172A" } } };
    }
    traces.push({ x: s.t, y, yaxis: `y${ax}`, name: label(d), type: "scatter", mode: "lines", connectgaps: false, line: { color, width: 1.1 }, hovertemplate: "%{y:.2f}" });
  });

  if (datasets.length < 2) {
    return (
      <div className="mt-4 rounded-xl bg-slate-50 px-5 py-6 text-sm text-slate-600 ring-1 ring-slate-100">
        <b className="font-semibold text-slate-800">Load at least two datasets to compare.</b> Upload files from another instrument (each upload is kept, up to 4);
        then come back to <i>Compare</i>. The time window is the one in the file bar above, so choose files that cover the same period.
      </div>
    );
  }
  const missing = datasets.filter((d) => sel.includes(d.id) && (series[d.id]?.error || (series[d.id] && empty(series[d.id])) || (comps[d.id] && !comps[d.id].includes(comp))));
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Component
          <select className={selectCls} value={comp} onChange={(e) => setComp(e.target.value)}>
            {common.map((c) => <option key={c} value={c}>{NAMES[c]}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {datasets.map((d, i) => (
            <button key={d.id} className={chip(sel.includes(d.id))} onClick={() => setSel(sel.includes(d.id) ? sel.filter((x) => x !== d.id) : [...sel, d.id])}
              title={`${d.files.length} file(s), ${d.start_utc.slice(0, 10)} to ${d.end_utc.slice(0, 10)} UTC`}>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{label(d)}{d.id === ds.id ? " (current)" : ""}
            </button>
          ))}
        </div>
        <div className={segWrap}>
          <button className={seg(layoutMode === "stacked")} onClick={() => setLayoutMode("stacked")}>Stacked</button>
          <button className={seg(layoutMode === "overlay")} onClick={() => setLayoutMode("overlay")} title="Each series minus its own mean, on one axis: compares the shape of the variations">Overlay</button>
        </div>
        <div className={segWrap} title="Use the cleaned data where a dataset has been cleaned">
          <button className={seg(source === "raw")} onClick={() => setSource("raw")}>Raw</button>
          <button className={seg(source === "clean")} onClick={() => setSource("clean")}>Cleaned</button>
        </div>
        {busy && <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><Spinner className="h-3.5 w-3.5" /> loading</span>}
      </div>
      {missing.length > 0 && (
        <p className="mt-2 text-xs text-amber-700">No {comp} data in this window for: {missing.map(label).join(", ")}.</p>
      )}
      {err && <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{err}</div>}
      {shownRows.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-100">
          <Plot data={traces} layout={layout} useResizeHandler style={{ width: "100%", height }}
            config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"],
              toImageOptions: { filename: `compare_${comp}_${win.start.slice(0, 10).replaceAll("-", "")}_${zone.toUpperCase()}`, width: 1600, height: Math.max(800, height * 1.4) } }} />
        </div>
      )}
    </div>
  );
}
