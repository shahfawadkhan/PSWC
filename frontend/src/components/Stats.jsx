import { Icon } from "../icons";

function Tile({ icon, label, value, sub, warn, mono }) {
  return (
    <div className={`flex items-start gap-3 rounded-2xl border bg-white px-4 py-3 shadow-card ${warn ? "border-amber-200 bg-amber-50/50" : "border-slate-200/80"}`}>
      <span className={`mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg ${warn ? "bg-amber-100 text-amber-600" : "bg-brand-50 text-brand-600"}`}>
        <Icon name={icon} />
      </span>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        <div className={`truncate text-[15px] font-semibold tabular-nums text-slate-900 ${mono ? "font-mono text-[14px]" : ""}`} title={String(value)}>{value}</div>
        {sub && <div className="truncate text-[11.5px] tabular-nums text-slate-500" title={sub}>{sub}</div>}
      </div>
    </div>
  );
}

export default function Stats({ ds, zone }) {
  const Z = zone.toUpperCase();
  const missing = Object.entries(ds.missing).filter(([, v]) => v > 0);
  const hz = ds.sampling_s < 1 ? `${(1 / ds.sampling_s).toFixed(ds.sampling_s < 0.1 ? 1 : 2)} Hz` : `every ${ds.sampling_s.toFixed(ds.sampling_s % 1 ? 3 : 0)} s`;
  return (
    <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
      <Tile icon="pin" label="Station" value={ds.station || "Not set"} sub={ds.station ? ds.station_name : "Pick one in Upload"} warn={!ds.station} />
      <Tile icon="cpu" label="Instrument" value={ds.instrument.toUpperCase()} sub={`Recorded in ${ds.native}`} />
      <Tile icon="database" label="Data" value={`${ds.rows.toLocaleString()} rows`} sub={`${ds.files.length} file${ds.files.length > 1 ? "s" : ""} · ${hz}`} />
      <Tile icon="clock" label={`Time span (${Z})`} value={ds[`start_${zone}`].slice(0, 16)} sub={`to ${ds[`end_${zone}`].slice(0, 16)}`} mono />
      <Tile icon="activity" label="Gaps" value={ds.gaps ? ds.gaps.toLocaleString() : "None"} sub={ds.gaps ? "breaks longer than 3 samples" : "continuous data"} warn={ds.gaps > 0} />
      <Tile icon="alert" label="Missing values" value={missing.length ? missing.reduce((s, [, v]) => s + v, 0).toLocaleString() : "None"}
        sub={missing.length ? missing.map(([k, v]) => `${k}: ${v.toLocaleString()}`).join(" · ") : "all columns complete"} warn={missing.length > 0} />
      {ds.duplicates > 0 && <Tile icon="layers" label="Duplicate times" value={ds.duplicates.toLocaleString()} sub="dropped (same time in two files)" warn />}
    </div>
  );
}
