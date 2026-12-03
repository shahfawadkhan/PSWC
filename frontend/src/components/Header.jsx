import { useEffect, useState } from "react";
import { Icon, Logo, Spinner } from "../icons";
import { LT_OFFSET_H } from "../time";
import { segWrap, seg } from "../ui";

// Live UTC and Pakistan local time.
function Clocks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const hms = (d) => d.toISOString().slice(11, 19);
  const lt = new Date(now.getTime() + LT_OFFSET_H * 3600e3);
  return (
    <div className="flex items-center gap-4 font-mono text-[13px] font-semibold tabular-nums text-slate-800">
      {[["UTC", now], ["LT", lt]].map(([k, d]) => (
        <span key={k}><span className="mr-1.5 font-sans text-[10px] font-semibold uppercase tracking-wider text-slate-400">{k}</span>{hms(d)}</span>
      ))}
    </div>
  );
}

// Whether the processing server can be reached: a dot when online, words only when something is wrong.
function ServerStatus({ server, onRetry }) {
  if (server === "online") return <span className="h-2 w-2 rounded-full bg-emerald-500" title="Processing server online" />;
  const s = {
    checking: ["text-slate-500", "bg-slate-400 live-dot", "Connecting…"],
    waking: ["text-amber-700", "bg-amber-500 live-dot", "Server waking up…"],
    offline: ["text-rose-700", "bg-rose-500", "Server offline"],
  }[server];
  return (
    <span className={`inline-flex items-center gap-2 text-xs font-semibold ${s[0]}`}>
      <span className={`h-2 w-2 rounded-full ${s[1]}`} />{s[2]}
      {server === "offline" && <button onClick={onRetry} className="underline underline-offset-2">Retry</button>}
    </span>
  );
}

export default function Header({ busy, zone, setZone, server, onRetry, onCdf }) {
  return (
    <header className="relative z-20 flex h-[68px] flex-none items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
      <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand-800 via-brand-500 to-sky-400" />
      <div className="flex min-w-0 items-center gap-3.5">
        <Logo className="h-12 w-12 flex-none" />
        <div className="min-w-0 leading-tight">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand-600">Pakistan Space Weather Centre</div>
          <h1 className="text-[17px] font-semibold tracking-tight text-slate-900">Magnetometer Data Processing</h1>
        </div>
      </div>
      <div className="flex items-center gap-5">
        {busy && <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand-700"><Spinner className="h-3.5 w-3.5" /> Working…</span>}
        {server && <ServerStatus server={server} onRetry={onRetry} />}
        <button onClick={onCdf} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700">
          <Icon name="database" className="h-3.5 w-3.5" /> CDF viewer
        </button>
        <Clocks />
        <div className={segWrap} title="Time shown in plots, tables and exports (LT = UTC + 5)">
          {["utc", "lt"].map((z) => <button key={z} onClick={() => setZone(z)} className={`${seg(zone === z)} px-4`}>{z.toUpperCase()}</button>)}
        </div>
      </div>
    </header>
  );
}
