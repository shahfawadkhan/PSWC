import Section from "./Section";
import { Icon } from "../icons";
import { hintCls } from "../ui";
import { csvUrl } from "../api";

function Row({ icon, title, sub, disabled, onClick }) {
  return (
    <button disabled={disabled} onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-brand-200 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-slate-100 text-slate-600 transition group-hover:bg-white group-hover:text-brand-600 group-disabled:group-hover:bg-slate-100">
        <Icon name={icon} />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-sm font-semibold text-slate-800">{title}</span>
        <span className="block truncate text-[11.5px] text-slate-500">{sub}</span>
      </span>
      <Icon name="download" className="h-4 w-4 flex-none text-slate-300 transition group-hover:text-brand-500" />
    </button>
  );
}

export default function ExportPanel({ ds, zone, mode, days, fileIdx, win, hasRun, hasPlot, onPng, onSaveSettings }) {
  // always the working file: the one shown in the plot (one file, or the whole window when several days are shown)
  const query = (which) => (mode === "file" && days === 1 ? { which, scope: "file", file: fileIdx } : { which, scope: "window", start: win.start, end: win.end });
  const go = (which) => (window.location = csvUrl(ds.id, { zone, ...query(which) }));
  return (
    <Section n="3" title="Export" subtitle="Saves the working file shown in the plot" disabled={!ds}>
      <div className="space-y-2">
        <Row icon="fileText" title="ASCII file" sub="Cleaned data · name + _cl / _sm / _clsm" disabled={!hasRun} onClick={() => go("clean")} />
        <Row icon="file" title="Raw ASCII file" sub="Original values · name + _raw" disabled={!ds} onClick={() => go("raw")} />
        <Row icon="image" title="PNG (graph)" sub="The plot as shown" disabled={!ds || !hasPlot} onClick={onPng} />
        <Row icon="code" title="Settings (JSON)" sub="Methods and runs, to repeat later" disabled={!ds} onClick={onSaveSettings} />
      </div>
      <p className={`${hintCls} mt-3`}>Times in exported files are in {zone.toUpperCase()}.</p>
    </Section>
  );
}
