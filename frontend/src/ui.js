// Instrument names shown to users (the keys are the internal codes used by the backend).
export const INSTRUMENT_NAMES = { ned: "Xianhuashun", didd: "dIdD", lama: "LAMA", gfgm: "GFGM", overhauser: "Overhauser" };
export const AUX_COLUMNS = ["Temp", "Quality"];   // support columns (sensor temperature, Overhauser signal quality): not cleaned by default
export const instName = (k) => INSTRUMENT_NAMES[k] || String(k).toUpperCase();

// Shared Tailwind class names: every card, input and button uses these, so the look stays consistent.
export const card = "rounded-2xl border border-slate-200/80 bg-white shadow-card";
export const cardCls = `${card} p-5`;

export const labelCls = "mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500";
export const hintCls = "text-xs leading-relaxed text-slate-500";

const field = "rounded-lg border border-slate-200 bg-white text-sm text-slate-800 shadow-sm transition "
  + "hover:border-slate-300 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 "
  + "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";
export const selectCls = `${field} h-9 px-2.5`;
export const inputCls = `${field} h-9 w-28 px-2.5 text-right tabular-nums`;
export const textInputCls = `${field} h-9 w-full px-2.5 tabular-nums placeholder:text-slate-400`;

export const primaryBtn = "inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white "
  + "shadow-sm transition hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-200 "
  + "disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none";
export const secondaryBtn = "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium "
  + "text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 "
  + "focus-visible:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white";
export const ghostBtn = `${secondaryBtn} w-full`;

// segmented control (UTC/LT, File/24 h, Single/Stacked ...)
export const segWrap = "inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5";
export const seg = (on) => `rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
  on ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`;

// toggle chips (columns, components)
export const chip = (on) => `rounded-full border px-3 py-1 text-xs font-semibold transition ${
  on ? "border-brand-600 bg-brand-600 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700"}`;
