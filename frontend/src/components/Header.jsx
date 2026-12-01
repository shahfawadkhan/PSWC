import { useEffect, useState } from "react";
import { Logo, Spinner } from "../icons";
import { LT_OFFSET_H } from "../time";

// Live UTC and Pakistan local time, like an operations-room clock.
function Clocks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const hms = (d) => d.toISOString().slice(11, 19);
  const lt = new Date(now.getTime() + LT_OFFSET_H * 3600e3);
  return (
    <div className="flex items-center rounded-xl border border-slate-200 bg-white shadow-sm">
      <span className="flex items-center gap-1.5 border-r border-slate-100 px-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live
      </span>
      {[["UTC", now], ["LT", lt]].map(([k, d]) => (
        <div key={k} className="px-3 py-1.5 leading-tight">
          <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">{k}{k === "LT" ? " · UTC+5" : ""}</div>
          <div className="font-mono text-[13.5px] font-semibold tabular-nums text-slate-800">{hms(d)}</div>
        </div>
      ))}
    </div>
  );
}

// Whether the processing server (backend) can be reached.
function ServerStatus({ server, onRetry }) {
  const s = {
    checking: ["bg-slate-50 text-slate-600 ring-slate-200", "bg-slate-400 live-dot", "Connecting…"],
    waking: ["bg-amber-50 text-amber-700 ring-amber-200", "bg-amber-500 live-dot", "Server waking up…"],
    online: ["bg-emerald-50 text-emerald-700 ring-emerald-200", "bg-emerald-500", "Server online"],
    offline: ["bg-rose-50 text-rose-700 ring-rose-200", "bg-rose-500", "Server offline"],
  }[server];
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${s[0]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s[1]}`} />{s[2]}
      {server === "offline" && <button onClick={onRetry} className="ml-1 underline underline-offset-2 hover:text-rose-900">Retry</button>}
    </span>
  );
}

export default function Header({ ds, busy, zone, server, onRetry }) {
  const chips = ds ? [
    ds.station && ["Station", ds.station],
    ["Instrument", ds.instrument.toUpperCase()],
    ["Rows", ds.rows.toLocaleString()],
    ["Shown in", zone === "lt" ? "LT" : "UTC"],
  ].filter(Boolean) : [];
  return (
    <header className="relative z-20 flex h-[72px] flex-none items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-6 backdrop-blur">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand-800 via-brand-500 to-sky-400" />
      <div className="flex min-w-0 items-center gap-3.5">
        <Logo className="h-11 w-11 flex-none" />
        <div className="min-w-0 leading-tight">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand-600">Pakistan Space Weather Center</div>
          <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">Magnetometer Data Processing</h1>
          <p className="truncate text-[11.5px] text-slate-500">Outlier removal and smoothing · Current progress (Phase-I)</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {server && <ServerStatus server={server} onRetry={onRetry} />}
        {busy && (
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">
            <Spinner className="h-3.5 w-3.5" /> Working…
          </span>
        )}
        {chips.map(([k, v]) => (
          <span key={k} className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs xl:inline-flex">
            <span className="text-slate-500">{k}</span><span className="font-mono font-semibold tabular-nums text-slate-800">{v}</span>
          </span>
        ))}
        <Clocks />
      </div>
    </header>
  );
}
