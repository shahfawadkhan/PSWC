import Section from "./Section";
import { Icon } from "../icons";
import { csvUrl, cdfUrl } from "../api";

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
export default function ExportPanel({ ds, zone, query, hasRun, hasPlot, onPng, onSaveSettings, onViewCdf }) {
  const go = (url, which) => (window.location = url(ds.id, { zone, ...query(which) }));   // url builder is always explicit
  return (
    <Section n="3" title="Export" disabled={!ds}>
      <button onClick={onViewCdf} disabled={!ds}
        className="mb-2 flex w-full items-center justify-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700 transition hover:border-brand-300 hover:bg-brand-100 disabled:opacity-50">
        <Icon name="eye" /> View CDF
      </button>
      <div className="-mx-1 space-y-0.5">
        <Row icon="fileText" title="ASCII file (cleaned)" disabled={!hasRun} onClick={() => go(csvUrl, "clean")} />
        <Row icon="file" title="Raw ASCII file" disabled={!ds} onClick={() => go(csvUrl, "raw")} />
        <Row icon="database" title="CDF file (cleaned)" disabled={!hasRun} onClick={() => go(cdfUrl, "clean")} />
        <Row icon="database" title="Raw CDF file" disabled={!ds} onClick={() => go(cdfUrl, "raw")} />
        <Row icon="image" title="PNG (graph)" disabled={!ds || !hasPlot} onClick={onPng} />
        <Row icon="code" title="Settings (JSON)" disabled={!ds} onClick={onSaveSettings} />
      </div>
    </Section>
  );
}
