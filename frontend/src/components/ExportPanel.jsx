import Section from "./Section";
import { Icon } from "../icons";
import { csvUrl } from "../api";

function Row({ icon, title, disabled, onClick }) {
  return (
    <button disabled={disabled} onClick={onClick}
      className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent">
      <Icon name={icon} className="h-4 w-4 flex-none text-slate-400 group-hover:text-brand-600 group-disabled:text-slate-300" />
      <span className="flex-1">{title}</span>
      <Icon name="download" className="h-3.5 w-3.5 flex-none text-slate-300 group-hover:text-brand-500" />
    </button>
  );
}

// Always saves the working file: what the plot shows (one file, or the whole window when several days are shown).
export default function ExportPanel({ ds, zone, mode, days, fileIdx, win, hasRun, hasPlot, onPng, onSaveSettings }) {
  const query = (which) => (mode === "file" && days === 1 ? { which, scope: "file", file: fileIdx } : { which, scope: "window", start: win.start, end: win.end });
  const go = (which) => (window.location = csvUrl(ds.id, { zone, ...query(which) }));
  return (
    <Section n="3" title="Export" disabled={!ds}>
      <div className="-mx-1 space-y-0.5">
        <Row icon="fileText" title="ASCII file (cleaned)" disabled={!hasRun} onClick={() => go("clean")} />
        <Row icon="file" title="Raw ASCII file" disabled={!ds} onClick={() => go("raw")} />
        <Row icon="image" title="PNG (graph)" disabled={!ds || !hasPlot} onClick={onPng} />
        <Row icon="code" title="Settings (JSON)" disabled={!ds} onClick={onSaveSettings} />
      </div>
    </Section>
  );
}
