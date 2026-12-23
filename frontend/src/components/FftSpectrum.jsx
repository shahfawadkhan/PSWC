import { useEffect, useRef, useState } from "react";
import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";
import { getSpectrum } from "../api";
import { Spinner } from "../icons";

const Plot = (factory.default || factory)(Plotly);
const FONT = { family: "Inter, Segoe UI, sans-serif", size: 11, color: "#334155" };
const GRID = "#EEF1F5", LINE = "#CBD5E1";
const COLORS = ["#1F4B99", "#0E7490", "#7C3AED", "#B45309"];
const fmtP = (s) => (s >= 60 ? `${+(s / 60).toFixed(1)} min` : `${+s.toFixed(s < 1 ? 2 : 1)} s`);

// The band a clicked period belongs to: the narrowest one containing it (Pc and Pi bands overlap)
const bandFor = (p, bands) => bands.filter((b) => p >= b.min_s && p <= b.max_s)
  .sort((a, b) => Math.log(a.max_s / a.min_s) - Math.log(b.max_s / b.min_s))[0];

// FFT amplitude spectrum (nT against period) of the whole plot window: peaks show which pulsations are present.
// The Pc / Pi bands are marked; clicking the graph or a band chip chooses the band analysed below.
export default function FftSpectrum({ ds, zone, win, comps, which, version, band, setBand }) {
  const [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const req = useRef(0);
  useEffect(() => {
    if (!comps.length) return;
    const n = ++req.current; setBusy(true); setErr("");
    getSpectrum(ds.id, { cols: comps, which, start: win.start, end: win.end, zone })
      .then((r) => n === req.current && setRes(r)).catch((e) => n === req.current && setErr(e.message))
      .finally(() => n === req.current && setBusy(false));
  }, [ds.id, comps.join("|"), which, win.start, win.end, zone, which === "clean" ? version : 0]);

  if (err) return <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{err}</div>;
  if (!res) return busy ? <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-500"><Spinner className="h-3.5 w-3.5" /> computing FFT spectrum</p> : null;

  const cols = comps.filter((c) => res.components[c]);
  const bands = res.bands;
  const pc = bands.filter((b) => b.band.startsWith("Pc")), pi = bands.filter((b) => b.band.startsWith("Pi"));
  const all = cols.flatMap((c) => res.components[c].period_s);
  const pMin = Math.min(...all), pMax = Math.max(...all);
  const shapes = [], annotations = [];
  pc.forEach((b, i) => {                       // Pc bands: alternating shaded columns, name at the top
    shapes.push({ type: "rect", xref: "x", yref: "paper", x0: b.min_s, x1: b.max_s, y0: 0, y1: 0.86, layer: "below", line: { width: 0 },
      fillcolor: i % 2 ? "rgba(148,163,184,0.06)" : "rgba(148,163,184,0.14)" });
    annotations.push({ x: Math.log10(Math.sqrt(b.min_s * b.max_s)), xref: "x", y: 0.86, yref: "paper", yanchor: "bottom", showarrow: false,
      text: b.band, font: { size: 10.5, color: b.band === band ? "#B45309" : "#475569" } });
  });
  pi.forEach((b, i) => {                       // Pi bands overlap the Pc bands: drawn as brackets above them
    const y = 0.93 + i * 0.045;
    shapes.push({ type: "line", xref: "x", yref: "paper", x0: b.min_s, x1: b.max_s, y0: y, y1: y, line: { color: b.band === band ? "#F59E0B" : "#94A3B8", width: 2 } });
    annotations.push({ x: Math.log10(b.max_s), xref: "x", y, yref: "paper", xanchor: "left", showarrow: false, text: ` ${b.band}`,
      font: { size: 10, color: b.band === band ? "#B45309" : "#64748B" } });
  });
  const sel = bands.find((b) => b.band === band);
  if (sel) shapes.push({ type: "rect", xref: "x", yref: "paper", x0: sel.min_s, x1: sel.max_s, y0: 0, y1: 0.86, layer: "below",
    line: { color: "#F59E0B", width: 1 }, fillcolor: "rgba(245,158,11,0.13)" });

  const traces = cols.map((c, i) => ({
    x: res.components[c].period_s, y: res.components[c].amp, name: c, type: "scatter", mode: "lines",
    line: { color: COLORS[i % COLORS.length], width: 1.2 },
    customdata: res.components[c].period_s.map((p) => 1000 / p),
    hovertemplate: `${c}: %{y:.3f} ${res.units?.[c] || "nT"}<br>period %{x:.1f} s · %{customdata:.2f} mHz<extra></extra>`,
  }));
  const layout = {
    height: 330, font: FONT, paper_bgcolor: "#fff", plot_bgcolor: "#fff", hovermode: "closest", shapes, annotations,
    margin: { l: 70, r: 24, t: 40, b: 46 }, uirevision: `${ds.id}${comps.join("")}${win.start}`,
    title: { text: `FFT amplitude spectrum · ${win.start.slice(0, 16)} to ${win.end.slice(0, 16)} (${zone.toUpperCase()})`, font: { size: 12, color: "#0F172A" },
      x: 0, xref: "paper", xanchor: "left", y: 0.98, yref: "container", yanchor: "top" },
    legend: { orientation: "h", x: 1, xanchor: "right", y: 1.1, yanchor: "bottom", font: { size: 11 } },
    xaxis: { type: "log", range: [Math.log10(pMin), Math.log10(pMax)], title: { text: "Period (s)", standoff: 4 }, gridcolor: GRID,
      showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE },
    yaxis: { type: "log", title: { text: "Amplitude (nT)", font: { size: 11 } }, gridcolor: GRID, showline: true, linecolor: LINE,
      ticks: "outside", tickcolor: LINE, exponentformat: "power", domain: [0, 0.86] },
  };
  const onClick = (ev) => { const p = ev.points?.[0]?.x, b = p && bandFor(p, bands); if (b) setBand(b.band); };
  const rms = (b) => Math.max(...cols.map((c) => res.components[c].band_rms?.[b] ?? 0));

  return (
    <div className="mt-3">
      <div className="overflow-hidden rounded-xl border border-slate-100">
        <Plot data={traces} layout={layout} onClick={onClick} useResizeHandler style={{ width: "100%", height: 330 }}
          config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"],
            toImageOptions: { filename: `fft_spectrum_${zone.toUpperCase()}`, width: 1600, height: 600 } }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="mr-1 font-semibold text-slate-600" title="RMS amplitude of the band-passed signal over the window (largest of the chosen components). Click a band to analyse it below.">
          Band amplitude (RMS)
        </span>
        {bands.map((b) => (
          <button key={b.band} onClick={() => setBand(b.band)} title={`${b.band}: ${fmtP(b.min_s)} – ${fmtP(b.max_s)} (${b.desc})`}
            className={`rounded-full border px-2.5 py-1 font-semibold transition ${b.band === band
              ? "border-amber-400 bg-amber-50 text-amber-800" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
            {b.band} <span className="font-mono font-normal">{rms(b.band).toFixed(2)} nT</span>
          </button>
        ))}
        {busy && <Spinner className="ml-1 h-3.5 w-3.5" />}
      </div>
    </div>
  );
}
