import { Icon } from "../icons";
import { card } from "../ui";

const heads = [["Run"], ["Steps"], ["Outliers"], ["Smoothing"], ["Range"], ["Column"], ["Removed", 1], ["%", 1], ["Noise before", 1], ["Noise after", 1], ["Change", 1], ["Unit"]];
const badge = (m, tone) => m === "none"
  ? <span className="text-slate-300">—</span>
  : <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${tone}`}>{m}</span>;

export default function HistoryTable({ history }) {
  return (
    <div className={`${card} overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon name="table" /></span>
          <h2 className="text-sm font-semibold text-slate-900">Run history</h2>
          {history.length > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{history.length}</span>}
        </div>
      </div>
      {!history.length && <p className="px-5 py-6 text-center text-sm text-slate-500">Apply a cleaning method to see results here.</p>}
      {history.length > 0 && (
        <div className="max-h-[420px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur">
              <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                {heads.map(([h, right]) => <th key={h} className={`whitespace-nowrap px-4 py-2.5 font-semibold ${right ? "text-right" : ""}`}>{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...history].reverse().flatMap((h) => h.report.map((r, j) => {
                const ch = r.noise_before ? (100 * (r.noise_after - r.noise_before)) / r.noise_before : null;
                return (
                  <tr key={`${h.n}${r.column}`} title={h.undone ? "Undone (Redo to apply again)" : undefined}
                    className={`hover:bg-brand-50/30 ${h.undone ? "text-slate-400 line-through opacity-60" : "text-slate-700"} ${j === 0 ? "border-t border-slate-200" : ""}`}>
                    <td className="px-4 py-2 font-semibold tabular-nums">{j === 0 ? <>#{h.n}{h.undone && <span className="ml-1 text-[10px] font-normal no-underline">undone</span>}</> : ""}</td>
                    <td className="whitespace-nowrap px-4 py-2" title={r.step_sizes?.length ? `Step sizes: ${r.step_sizes.join(", ")} ${r.unit}` : undefined}>
                      {h.steps?.enabled ? badge(`${r.steps ?? 0} corrected`, "bg-amber-50 text-amber-700") : badge("none")}</td>
                    <td className="px-4 py-2">{badge(h.outlier.method, "bg-rose-50 text-rose-700")}</td>
                    <td className="px-4 py-2">{badge(h.smooth.method, "bg-brand-50 text-brand-700")}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-xs tabular-nums text-slate-500">{h.range ? `${h.range.start.slice(5, 16)} → ${h.range.end.slice(5, 16)}` : "whole data"}</td>
                    <td className="px-4 py-2 font-semibold">{r.column}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.outliers.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.outlier_pct}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.noise_before?.toFixed(3)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.noise_after?.toFixed(3)}</td>
                    <td className={`px-4 py-2 text-right text-xs font-semibold tabular-nums ${ch == null ? "" : ch < -0.5 ? "text-emerald-600" : ch > 0.5 ? "text-amber-600" : "text-slate-400"}`}>
                      {ch == null ? "" : `${ch > 0 ? "+" : ""}${ch.toFixed(1)}%`}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-500">{r.unit}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
