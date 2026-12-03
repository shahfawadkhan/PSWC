import { useEffect } from "react";
import { Icon } from "../icons";
import { card, instName } from "../ui";

const rate = (s) => (s < 1 ? `${(1 / s).toFixed(s < 0.1 ? 1 : 2)} Hz` : `${s.toFixed(s % 1 ? 3 : 0)} s`);
const missingOf = (ds) => Object.entries(ds.missing).filter(([, v]) => v > 0);

// One line with the essentials; everything else is in the Details panel.
export default function Stats({ ds, zone, onDetails }) {
  const Z = zone.toUpperCase(), missing = missingOf(ds);
  const warn = [
    ds.gaps > 0 && `${ds.gaps.toLocaleString()} gap${ds.gaps > 1 ? "s" : ""}`,
    missing.length > 0 && `${missing.reduce((s, [, v]) => s + v, 0).toLocaleString()} missing`,
    ds.duplicates > 0 && `${ds.duplicates.toLocaleString()} duplicate times`,
    !ds.station && "no station",
  ].filter(Boolean);
  const item = (k, v, mono) => (
    <span className="whitespace-nowrap"><span className="text-slate-400">{k} </span>
      <span className={`font-semibold text-slate-800 ${mono ? "font-mono tabular-nums" : ""}`}>{v}</span></span>
  );
  return (
    <div className={`${card} mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-sm`}>
      {item("Station", ds.station || "—")}
      {item("Instrument", instName(ds.instrument))}
      {item("Rows", ds.rows.toLocaleString(), true)}
      {item("Rate", rate(ds.sampling_s), true)}
      {item(Z, `${ds[`start_${zone}`].slice(0, 16)} → ${ds[`end_${zone}`].slice(0, 16)}`, true)}
      {warn.map((w) => (
        <span key={w} className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
          <Icon name="alert" className="h-3 w-3" />{w}
        </span>
      ))}
      <button onClick={onDetails} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
        Details <Icon name="right" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// Side panel: full dataset information, file list and notes.
export function DatasetDetails({ ds, zone, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const Z = zone.toUpperCase(), missing = missingOf(ds);
  const rows = [
    ["Station", ds.station ? `${ds.station} · ${ds.station_name}` : "Not set"],
    ["Instrument", `${instName(ds.instrument)} (recorded in ${ds.native})`],
    ["Rows", ds.rows.toLocaleString()],
    ["Files", ds.files.length],
    ["Sampling", `${rate(ds.sampling_s)} (${ds.sampling_s.toFixed(4)} s)`],
    [`Start (${Z})`, ds[`start_${zone}`].slice(0, 19)],
    [`End (${Z})`, ds[`end_${zone}`].slice(0, 19)],
    ["Gaps", ds.gaps ? `${ds.gaps} (breaks longer than 3 samples)` : "None"],
    ["Missing values", missing.length ? missing.map(([k, v]) => `${k}: ${v.toLocaleString()}`).join(", ") : "None"],
    ["Duplicate times dropped", ds.duplicates ? ds.duplicates.toLocaleString() : "None"],
    ["Units", Object.entries(ds.units || {}).map(([k, u]) => `${k} ${u}`).join(", ")],
  ];
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Dataset details</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="flex-1 overflow-auto px-6 py-5">
          <dl className="divide-y divide-slate-100 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[170px_1fr] gap-3 py-2">
                <dt className="text-slate-500">{k}</dt><dd className="font-medium tabular-nums text-slate-800">{v}</dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 text-sm font-semibold text-slate-900">Files ({ds.files.length})</h3>
          <table className="mt-2 w-full text-xs">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
              <th className="py-1.5 pr-2 font-semibold">#</th><th className="py-1.5 pr-2 font-semibold">Name</th>
              <th className="py-1.5 pr-2 font-semibold">Start ({Z})</th><th className="py-1.5 text-right font-semibold">Rows</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {ds.files.map((f) => (
                <tr key={f.index} className="text-slate-700">
                  <td className="py-1.5 pr-2 text-slate-400">{f.index + 1}</td>
                  <td className="max-w-[230px] truncate py-1.5 pr-2" title={f.name}>{f.name}</td>
                  <td className="py-1.5 pr-2 font-mono tabular-nums">{f[`start_${zone}`].slice(0, 16)}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{f.rows.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            Data is stored in UTC; LT = UTC + 5 (Pakistan). Xianhuashun files are recorded in LT, other instruments in UTC.
            ASCII exports are named after the original file plus _cl, _sm or _clsm (raw: _raw).
            CDF exports (ImagCDF 1.3 + ISTP, always UTC) are named station_instrument_date_cadence_level.cdf,
            e.g. son_xianhuashun_20260801_pt1s_1.cdf (level 1 = raw, 2 = cleaned). GFGM is averaged to 1 s in CDF.
          </p>
        </div>
      </aside>
    </div>
  );
}
