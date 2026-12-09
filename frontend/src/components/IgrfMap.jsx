import { useEffect, useMemo, useRef, useState } from "react";
import { fieldGrid, sample, FIRST_YEAR, LAST_YEAR } from "../igrf/model";
import { GENERATION } from "../igrf/coeffs";
import { COAST } from "../igrf/coast";

// Banded colours like a contour map: one band per 2500 nT, from 20 000 to 70 000 nT (turbo colour scale, slightly lightened).
const LO = 20000, HI = 70000, STEP = 2500, NB = (HI - LO) / STEP;
const turbo = (t) => [
  0.13572138 + t * (4.6153926 + t * (-42.66032258 + t * (132.13108234 + t * (-152.94239396 + t * 59.28637943)))),
  0.09140261 + t * (2.19418839 + t * (4.84296658 + t * (-14.18503333 + t * (4.27729857 + t * 2.82956604)))),
  0.1066733 + t * (12.64194608 + t * (-60.58204836 + t * (110.36276771 + t * (-89.90310912 + t * 27.34824973)))),
].map((c) => Math.round(255 * (0.86 * Math.min(1, Math.max(0, c)) + 0.14)));
const BANDS = Array.from({ length: NB }, (_, k) => turbo((k + 0.5) / NB));
const band = (f) => BANDS[Math.min(NB - 1, Math.max(0, Math.floor((f - LO) / STEP)))];

const cache = new Map();                                        // year -> grid (20 ms each, computed once)
const gridFor = (y) => { if (!cache.has(y)) cache.set(y, fieldGrid(y)); return cache.get(y); };
const nowYear = Math.min(LAST_YEAR, new Date().getUTCFullYear());
const fmt = (v) => Math.round(v).toLocaleString("en-US");

// PSWC observatories shown on the map. Sonmiani: official coordinates; Islamabad: approximate (city), until the official ones are given.
// dx/dy place each label beside its marker so the two (close together on a world map) do not overlap.
const OBSERVATORIES = [
  { name: "Sonmiani", lat: 25.1949, lon: 64.7479, label: { right: "calc(100% + 6px)", top: "4px" } },
  { name: "Islamabad", lat: 33.68, lon: 73.05, label: { left: "calc(100% + 6px)", bottom: "4px" } },
];

// maxWidth (optional CSS value) limits the size, e.g. so the map fits the screen height.
export default function IgrfMap({ bare = false, maxWidth }) {
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [year, setYear] = useState(reduced ? nowYear : FIRST_YEAR);
  const [playing, setPlaying] = useState(!reduced);
  const [hover, setHover] = useState(null);
  const [width, setWidth] = useState(0);
  const box = useRef(null), canvas = useRef(null);
  const grid = useMemo(() => gridFor(year), [year]);

  useEffect(() => {                                             // follow the card width
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {                                             // paint the field, one pixel at a time
    if (!width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(width * dpr), H = Math.round(W / 2);
    const cv = canvas.current; cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
    for (let y = 0; y < H; y++) {
      const lat = 90 - ((y + 0.5) / H) * 180;
      for (let x = 0; x < W; x++) {
        const c = band(sample(grid, lat, -180 + ((x + 0.5) / W) * 360)), k = 4 * (y * W + x);
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [grid, width]);

  useEffect(() => {                                             // animation: one year per step, short pause at the end
    if (!playing) return;
    const t = setTimeout(() => setYear((y) => (y >= LAST_YEAR ? FIRST_YEAR : y + 1)), year >= LAST_YEAR ? 1600 : 110);
    return () => clearTimeout(t);
  }, [playing, year]);

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const lon = -180 + ((e.clientX - r.left) / r.width) * 360, lat = 90 - ((e.clientY - r.top) / r.height) * 180;
    setHover({ lat, lon, f: sample(grid, lat, lon), x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
  };

  return (
    <div className={`${bare ? "" : "rounded-2xl border border-slate-200 bg-white p-4 shadow-card"} mx-auto w-full`} style={maxWidth ? { maxWidth } : undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="leading-tight">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brand-600">{GENERATION} model simulation</div>
          <div className="text-sm font-semibold text-slate-900">Total field intensity F at the Earth's surface</div>
        </div>
        <div className="text-right font-mono text-2xl font-semibold tabular-nums text-slate-900">{year}</div>
      </div>

      <div ref={box} className="relative mt-3 overflow-hidden rounded-xl shadow-lift ring-1 ring-slate-200" style={{ aspectRatio: "2 / 1" }}
        onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        <svg viewBox="-180 -90 360 180" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          {[-60, -30, 0, 30, 60].map((l) => <line key={`a${l}`} x1="-180" x2="180" y1={l} y2={l} stroke="#fff" strokeOpacity=".45" strokeWidth=".6" vectorEffect="non-scaling-stroke" />)}
          {[-120, -60, 0, 60, 120].map((l) => <line key={`o${l}`} y1="-90" y2="90" x1={l} x2={l} stroke="#fff" strokeOpacity=".45" strokeWidth=".6" vectorEffect="non-scaling-stroke" />)}
          <path d={COAST} fill="none" stroke="#0F172A" strokeOpacity=".7" strokeWidth=".9" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <span className="pointer-events-none absolute rounded bg-white/85 px-1 font-mono text-[10px] font-semibold text-slate-800 shadow-sm"
          style={{ left: `${((grid.minAt[1] + 180) / 360) * 100}%`, top: `${((90 - grid.minAt[0]) / 180) * 100}%`, transform: "translate(-50%, -50%)" }}>
          {fmt(grid.min)}
        </span>
        <span className="pointer-events-none absolute rounded bg-white/85 px-1 font-mono text-[10px] font-semibold text-slate-800 shadow-sm"
          style={{ left: `${((grid.maxAt[1] + 180) / 360) * 100}%`, top: `${((90 - grid.maxAt[0]) / 180) * 100}%`, transform: "translate(-50%, -50%)" }}>
          {fmt(grid.max)}
        </span>
        {OBSERVATORIES.map((o) => (
          <span key={o.name} className="pointer-events-none absolute z-[5] h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-900 shadow"
            style={{ left: `${((o.lon + 180) / 360) * 100}%`, top: `${((90 - o.lat) / 180) * 100}%`, transform: "translate(-50%, -50%)" }}>
            <span className="absolute whitespace-nowrap rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white shadow" style={o.label}>
              {o.name}<span className="ml-1 font-mono font-normal text-slate-300">{fmt(sample(grid, o.lat, o.lon))} nT</span>
            </span>
          </span>
        ))}
        {hover && (
          <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-1 font-mono text-[11px] text-white shadow"
            style={{ left: Math.min(hover.x + 12, hover.w - 150), top: Math.max(hover.y - 34, 4) }}>
            {hover.lat.toFixed(1)}°, {hover.lon.toFixed(1)}° · F {fmt(hover.f)} nT
          </span>
        )}
      </div>

      <div className="mt-2.5 flex h-2 overflow-hidden rounded-full">
        {BANDS.map((c, k) => <span key={k} className="flex-1" style={{ background: `rgb(${c.join(",")})` }} />)}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-500">
        {[20, 30, 40, 50, 60, 70].map((v) => <span key={v}>{v}k</span>)}
      </div>

      <div className="mt-2 flex items-center gap-3">
        <button onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pause" : "Play"}
          className="grid h-8 w-8 flex-none place-items-center rounded-full bg-brand-600 text-white shadow-sm transition hover:bg-brand-700">
          {playing
            ? <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            : <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5" fill="currentColor"><path d="M7 5v14l12-7z" /></svg>}
        </button>
        <input type="range" min={FIRST_YEAR} max={LAST_YEAR} value={year} aria-label="Year"
          onChange={(e) => { setPlaying(false); setYear(Number(e.target.value)); }} className="h-1.5 flex-1 cursor-pointer accent-brand-600" />
        <span className="font-mono text-[11px] tabular-nums text-slate-500" title="Contours every 2,500 nT; labels mark the weakest and strongest field">{FIRST_YEAR}–{LAST_YEAR}</span>
      </div>
    </div>
  );
}
