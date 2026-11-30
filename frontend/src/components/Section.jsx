import { Icon } from "../icons";
import { card } from "../ui";

// One step of the sidebar workflow (1 Upload, 2 Clean, 3 Export).
export default function Section({ n, title, subtitle, disabled, done, children }) {
  return (
    <section className={`${card} mb-4 p-5 transition ${disabled ? "opacity-60" : ""}`}>
      <div className="mb-4 flex items-center gap-3">
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-bold ${
          done ? "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200" : disabled ? "bg-slate-100 text-slate-400" : "bg-brand-600 text-white shadow-sm"}`}>
          {done ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} /> : n}
        </span>
        <div className="leading-tight">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-[11.5px] text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
