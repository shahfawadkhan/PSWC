import { useEffect, useMemo, useRef, useState } from "react";
import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";
import { getPulsations } from "../api";
import FftSpectrum from "./FftSpectrum";
import { Icon, Spinner } from "../icons";
import { segWrap, seg, chip, selectCls, secondaryBtn, AUX_COLUMNS } from "../ui";

const Plot = (factory.default || factory)(Plotly);
const FONT = { family: "Inter, Segoe UI, sans-serif", size: 11, color: "#334155" };
const GRID = "#EEF1F5", LINE = "#CBD5E1";
const COLORS = ["#1F4B99", "#0E7490", "#7C3AED", "#B45309"];
const SENS = [["High", 3], ["Normal", 5], ["Low", 8]];       // k: how far above the usual band level counts as an event
const fmtP = (s) => (s >= 60 ? `${+(s / 60).toFixed(1)} min` : `${+s.toFixed(s < 1 ? 2 : 1)} s`);
const fmtF = (f) => (f >= 1 ? `${+f.toFixed(2)} Hz` : `${+(f * 1000).toFixed(f < 0.01 ? 1 : 0)} mHz`);
// does the event look like its type (time of day, duration, size, raw-data jumps)? rules of thumb from the IAGA definitions
const VERDICT = {
  fits: ["Fits", "bg-emerald-50 text-emerald-700 ring-emerald-200", "rgba(245,158,11,0.10)"],
  check: ["Check", "bg-amber-50 text-amber-700 ring-amber-200", "rgba(245,158,11,0.10)"],
  doubtful: ["Doubtful", "bg-rose-50 text-rose-700 ring-rose-200", "rgba(244,63,94,0.07)"],
};

// Pi/Pc pulsations for the plot window: FFT band-pass of each component, spectrogram and detected events.
export default function PulsationPanel({ ds, zone, win, hasRun, title, version }) {
  const bands = ds.pulsation_bands || [];
  const comps0 = useMemo(() => {
    const prefer = [["X", "Y", "Z"], ["H", "D", "Z"]].find((s) => s.every((c) => ds.columns.includes(c)));
    return prefer || ds.columns.filter((c) => !AUX_COLUMNS.includes(c)).slice(0, 3);
  }, [ds.id]);
  const [band, setBand] = useState(() => (bands.find((b) => b.band === "Pi2") || bands[0] || {}).band);
  const [comps, setComps] = useState(comps0);
  const [which, setWhich] = useState(hasRun ? "clean" : "raw");
  const [k, setK] = useState(5);
  const [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [range, setRange] = useState(null);
  const [open, setOpen] = useState(null);       // event row whose checks are shown
  const req = useRef(0), graph = useRef(null);

  useEffect(() => { setComps(comps0); setRange(null); }, [ds.id]);
  useEffect(() => { if (!hasRun && which === "clean") setWhich("raw"); }, [hasRun]);   // everything undone: back to raw
  useEffect(() => {
    if (!band || !comps.length) return;
    const n = ++req.current; setBusy(true); setErr(""); setRange(null);
    getPulsations(ds.id, { band, cols: comps, which, k, start: win.start, end: win.end, zone })
      .then((r) => n === req.current && (setRes(r), setOpen(null))).catch((e) => n === req.current && setErr(e.message))
      .finally(() => n === req.current && setBusy(false));
  }, [ds.id, band, comps.join("|"), which, k, win.start, win.end, zone, which === "clean" ? version : 0]);   // cleaned data changed (Apply / Undo / Redo): analyse again

  if (!bands.length) return <p className="mt-4 text-sm text-slate-500">This data's sampling rate is too coarse for Pi/Pc pulsations.</p>;
  const toggle = (c) => setComps(comps.includes(c) ? comps.filter((x) => x !== c) : [...comps, c]);
  const cols = res ? comps.filter((c) => res.components[c]) : [];
  const sp = res?.spectrogram;

  // layout: one panel per filtered component, the spectrogram (taller) at the bottom, one shared time axis
  const nP = cols.length, hasSp = !!sp, wSp = hasSp ? 1.6 : 0, gap = 0.035;
  const unit = (1 - gap * (nP + (hasSp ? 1 : 0) - 1)) / (nP + wSp);
  const height = 120 + 150 * nP + (hasSp ? 240 : 0);
  const xr = range || [win.start, win.end];
  const layout = {
    height, font: FONT, paper_bgcolor: "#fff", plot_bgcolor: "#fff", showlegend: false, hovermode: "x unified",
    margin: { l: 84, r: 70, t: 56, b: 50 }, uirevision: `${ds.id}${band}${comps.join("")}${win.start}`,
    title: { text: `${title}<br><span style="font-size:11px;color:#64748B">${band}: ${res ? `${fmtP(res.min_s)} – ${fmtP(res.max_s)}` : ""} band-pass (FFT)</span>`,
      font: { size: 12.5, color: "#0F172A" }, x: 0, xref: "paper", xanchor: "left", y: 1, yref: "paper", yanchor: "bottom", pad: { b: 8 } },
    xaxis: { range: xr, type: "date", minallowed: win.start, maxallowed: win.end,   /* type set: with no data yet Plotly would guess "linear" and fail on the time limits */ title: { text: zone === "lt" ? "Time (LT, UTC+5)" : "Time (UTC)", standoff: 6 }, gridcolor: GRID, showline: true,
      linecolor: LINE, ticks: "outside", tickcolor: LINE, anchor: nP + (hasSp ? 1 : 0) > 1 ? `y${nP + (hasSp ? 1 : 0)}` : "y" },   // time axis under the bottom panel
    shapes: (res?.events || []).map((e) => ({ type: "rect", xref: "x", yref: "paper", x0: e.start, x1: e.end, y0: 0, y1: 1,
      fillcolor: (VERDICT[e.verdict] || VERDICT.check)[2], line: { width: 0 }, layer: "below" })),
  };
  const traces = [];
  let top = 1;
  cols.forEach((c, i) => {
    const ax = i ? `${i + 1}` : "";
    layout[`yaxis${ax}`] = { domain: [top - unit, top], title: { text: `${c} (${res.units?.[c] || "nT"})`, font: { size: 11 } }, gridcolor: GRID,
      zeroline: true, zerolinecolor: "#E2E8F0", showline: true, linecolor: LINE, exponentformat: "none", tickformat: "~f", hoverformat: ".3f", automargin: true };
    traces.push({ x: res.components[c].t, y: res.components[c].v, yaxis: `y${ax}`, name: c, type: "scatter", mode: "lines", connectgaps: false,
      line: { color: COLORS[i % COLORS.length], width: 1 }, hovertemplate: "%{y:.3f}" });
    top -= unit + gap;
  });
  if (hasSp) {
    const ax = `${nP + 1}`;
    layout[`yaxis${ax}`] = { domain: [0, Math.max(0, top)], type: "log", title: { text: `Period (s) · ${sp.col}`, font: { size: 11 } },
      autorange: "reversed", showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE };
    const flat = sp.db.flat().filter(Number.isFinite).sort((a, b) => a - b);
    const q = (p) => flat[Math.floor(p * (flat.length - 1))];
    traces.push({ type: "heatmap", x: sp.t, y: sp.period_s, z: sp.db, yaxis: `y${ax}`, colorscale: "Viridis", zmin: q(0.05), zmax: q(0.995),
      colorbar: { title: { text: "dB", side: "right" }, thickness: 10, len: Math.max(0.15, top), y: Math.max(0, top) / 2, x: 1.01 },
      hovertemplate: "%{x}<br>period %{y:.2f} s<br>%{z:.1f} dB<extra></extra>" });
    layout.shapes.push(...[res.min_s, res.max_s].map((p) => ({ type: "line", xref: "paper", x0: 0, x1: 1, yref: `y${ax}`, y0: p, y1: p,
      line: { color: "#F59E0B", width: 1, dash: "dot" } })));
  }

  const onRelayout = (ev) => {
    if (ev["xaxis.range[0]"]) setRange([String(ev["xaxis.range[0]"]), String(ev["xaxis.range[1]"])]);
    else if (ev["xaxis.autorange"]) setRange(null);
  };
  const csv = () => {
    const q = (t) => `"${String(t).replace(/"/g, '""')}"`;
    const rows = [["band", "type", "start", "end", "duration_s", "period_s", "frequency_hz", "cycles", "amplitude_nT", "components", "verdict", "notes"],
      ...(res?.events || []).map((e) => [band, e.type, e.start, e.end, e.duration_s, e.period_s ?? "", e.freq_hz ?? "", e.cycles ?? "", e.amp,
        e.components.join(" "), e.verdict, q((e.checks || []).filter((c) => !c.ok).map((c) => c.text).join("; "))])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    a.download = `${title.replace(/<[^>]+>/g, "").split("|")[0].trim()}_${band}_events_${zone.toUpperCase()}.csv`; a.click();
  };

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Band
          <select className={selectCls} value={band} onChange={(e) => setBand(e.target.value)}>
            {bands.map((b) => <option key={b.band} value={b.band}>{b.band} · {fmtP(b.min_s)}–{fmtP(b.max_s)}{b.partial ? " (partly)" : ""}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {ds.columns.filter((c) => !AUX_COLUMNS.includes(c)).map((c) => <button key={c} onClick={() => toggle(c)} className={chip(comps.includes(c))}>{c}</button>)}
        </div>
        <div className={segWrap} title="Analyse the raw data or the cleaned data (after Apply)">
          <button className={seg(which === "raw")} onClick={() => setWhich("raw")}>Raw</button>
          <button className={seg(which === "clean")} disabled={!hasRun} onClick={() => setWhich("clean")}>Cleaned</button>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"
          title="An event is band activity above k x its usual level, lasting at least ~5 cycles (Pc) or ~2 cycles (Pi)">Sensitivity
          <select className={selectCls} value={k} onChange={(e) => setK(Number(e.target.value))}>
            {SENS.map(([t, v]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        {busy && <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><Spinner className="h-3.5 w-3.5" /> analysing</span>}
      </div>

      {res?.about && res.band === band && (
        <p className="mt-2 max-w-4xl text-xs leading-relaxed text-slate-500"><span className="font-semibold text-slate-700">{band}:</span> {res.about}</p>
      )}

      {/* step 1: the FFT spectrum of the window shows which pulsations are present; step 2: the chosen band, filtered (inverse FFT) */}
      <FftSpectrum {...{ ds, zone, win, comps, which, version, band, setBand }} />

      {err && <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{err}</div>}
      {res && !err && (<>
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-100">
          <Plot data={traces} layout={layout} onRelayout={onRelayout} onInitialized={(f, gd) => (graph.current = gd)} onUpdate={(f, gd) => (graph.current = gd)}
            useResizeHandler style={{ width: "100%", height }}
            config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"],
              toImageOptions: { filename: `${title.replace(/<[^>]+>/g, "").split("|")[0].trim()}_${band}_${zone.toUpperCase()}`, width: 1600, height: Math.max(900, height * 1.4) } }} />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Detected {band} events</h3>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">{res.events.length}</span>
          {range && <button className={`${secondaryBtn} h-7 text-xs`} onClick={() => setRange(null)}>Show whole window</button>}
          <button className={`${secondaryBtn} ml-auto h-7 text-xs`} disabled={!res.events.length} onClick={csv}><Icon name="download" className="h-3.5 w-3.5" /> Events CSV</button>
        </div>
        {res.events.length > 0 && <p className="mt-1 text-[11px] text-slate-500">
          Verdict compares each event with what its type usually looks like (time of day in LT, duration, size at low latitude) and checks the raw data for a sudden step or spike, which the filter turns into a fake burst. These are hints from the IAGA definitions, not proof. Click a verdict for the reasons.</p>}
        {!res.events.length && <p className="mt-2 text-sm text-slate-500">No {band} activity clearly above the usual level in this window.</p>}
        {res.events.length > 0 && (
          <div className="mt-2 max-h-72 overflow-auto rounded-xl ring-1 ring-slate-200">
            <table className="w-full whitespace-nowrap text-xs">
              <thead className="sticky top-0 bg-slate-50 text-left text-[10.5px] uppercase tracking-wider text-slate-500">
                <tr>{["#", "Type", `Start (${zone.toUpperCase()})`, "End", "Duration", "Period", "Frequency", "Cycles", "Peak amplitude", "Components", "Verdict", ""].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {res.events.map((e, i) => { const [vt, vc] = VERDICT[e.verdict] || VERDICT.check; return [
                  <tr key={i} className="hover:bg-amber-50/40">
                    <td className="px-3 py-1.5 text-slate-400">{i + 1}</td>
                    <td className="px-3 py-1.5 font-semibold text-slate-700">{e.type || band}</td>
                    <td className="px-3 py-1.5 font-mono">{e.start.replace("T", " ")}</td>
                    <td className="px-3 py-1.5 font-mono">{e.end.slice(11)}</td>
                    <td className="px-3 py-1.5 font-mono">{fmtP(e.duration_s)}</td>
                    <td className="px-3 py-1.5 font-mono">{e.period_s ? fmtP(e.period_s) : "—"}</td>
                    <td className="px-3 py-1.5 font-mono">{e.freq_hz ? fmtF(e.freq_hz) : "—"}</td>
                    <td className="px-3 py-1.5 font-mono">{e.cycles ?? "—"}</td>
                    <td className="px-3 py-1.5 font-mono">{e.amp.toFixed(2)} nT</td>
                    <td className="px-3 py-1.5">{e.components.join(", ")}</td>
                    <td className="px-3 py-1.5">
                      <button onClick={() => setOpen(open === i ? null : i)} title="Show the reasons"
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${vc}`}>{e.verdict === "fits" ? `${vt} ${e.type}` : vt} {open === i ? "▴" : "▾"}</button>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button className="font-semibold text-brand-700 hover:underline" onClick={() => {
                        const pad = Math.max(e.duration_s, 120) * 1000, a = new Date(e.start.replace(" ", "T") + "Z").getTime() - pad, b = new Date(e.end.replace(" ", "T") + "Z").getTime() + pad;
                        setRange([new Date(a).toISOString().slice(0, 19).replace("T", " "), new Date(b).toISOString().slice(0, 19).replace("T", " ")]);
                      }}>Zoom</button>
                    </td>
                  </tr>,
                  open === i && (
                    <tr key={`${i}c`} className="bg-slate-50/70">
                      <td />
                      <td colSpan={11} className="whitespace-normal px-3 py-2">
                        <ul className="space-y-0.5">
                          {(e.checks || []).map((c, j) => (
                            <li key={j} className={c.ok ? "text-slate-600" : c.hard ? "text-rose-700" : "text-amber-700"}>
                              <span className="mr-1.5 font-bold">{c.ok ? "✓" : "✗"}</span>{c.text}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )]; })}
              </tbody>
            </table>
          </div>
        )}
      </>)}
    </div>
  );
}
