import { Icon } from "../icons";
import { card } from "../ui";

// One step of the sidebar workflow (1 Upload, 2 Clean, 3 Export). The card stays solid; only its contents dim when disabled.
export default function Section({ n, title, disabled, done, children }) {
  return (
    <section className={`${card} p-5`}>
      <div className="mb-4 flex items-center gap-3">
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-bold transition ${
          done ? "bg-emerald-500 text-white shadow-sm" : disabled ? "bg-slate-100 text-slate-400 ring-1 ring-slate-200" : "bg-brand-600 text-white shadow-sm"}`}>
          {done ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> : n}
        </span>
        <h2 className={`text-sm font-semibold ${disabled ? "text-slate-400" : "text-slate-900"}`}>{title}</h2>
      </div>
      <div className={disabled ? "pointer-events-none select-none opacity-50" : ""}>{children}</div>
    </section>
  );
}

// Short line joining two steps; solid once the step above is done.
export function Connector({ done }) {
  return (
    <div className="flex h-5 pl-[34px]" aria-hidden="true">
      <span className={`w-0.5 rounded-full ${done ? "bg-emerald-400" : "border-l-2 border-dashed border-slate-300"}`} />
    </div>
  );
}
