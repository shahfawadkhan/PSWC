import { inputCls, selectCls } from "../ui";

// A missing default comes from the instrument (windows chosen from tests on real data); half-life = half the smoothing window.
export function defaults(spec, group, ds) {
  const w = ds.default_windows?.[group === "outlier" ? "outlier" : "smooth"] ?? Math.round(11 * ds.sampling_s * 1000) / 1000;
  const o = {};
  spec.forEach((p) => (o[p.key] = p.default ?? (p.key === "halflife_s" ? w / 2 : w)));
  return o;
}

export default function MethodPicker({ title, icon, group, methods, ds, state, setState }) {
  const spec = methods[group][state.method] || [];
  const pick = (m) => setState({ method: m, ...defaults(methods[group][m], group, ds) });
  const set = (k, v) => setState({ ...state, [k]: v });
  const active = state.method !== "none";
  const checkbox = (key, label) => (
    <label key={key} className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
      <input type="checkbox" className="h-3.5 w-3.5 rounded accent-brand-600" checked={!!state[key]} onChange={(e) => set(key, e.target.checked)} />{label}
    </label>
  );
  return (
    <div className={`mt-3 rounded-xl p-3 ring-1 transition ${active ? "bg-brand-50/50 ring-brand-100" : "bg-slate-50 ring-slate-100"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">{icon}{title}</span>
        <select className={`${selectCls} min-w-[120px]`} value={state.method} onChange={(e) => pick(e.target.value)}>
          {Object.keys(methods[group]).map((m) => <option key={m}>{m}</option>)}
        </select>
      </div>
      {spec.map((p) => p.type === "bool" ? checkbox(p.key, p.label) : (
        <div key={p.key} className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-600">
          <span>{p.label}</span>
          <input type="number" step="any" className={inputCls} value={state[p.key] ?? ""} onChange={(e) => set(p.key, parseFloat(e.target.value))} />
        </div>
      ))}
      {group === "outlier" && active && state.method !== "cap" && checkbox("interpolate", "Replace removed points by interpolation")}
    </div>
  );
}
