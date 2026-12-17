import { useState } from "react";
import Section from "./Section";
import { Icon, Spinner } from "../icons";
import { selectCls, primaryBtn, labelCls } from "../ui";

const size = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export default function UploadPanel({ files, setFiles, instrument, setInstrument, stations, station, setStation, ds, onUpload, busy }) {
  const [over, setOver] = useState(false);
  const total = files.reduce((s, f) => s + f.size, 0);
  const drop = (e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) setFiles([...e.dataTransfer.files]); };
  return (
    <Section n="1" title="Upload" done={!!ds}>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
        title="Xianhuashun .csv · dIdD .mag · LAMA .SON · GFGM .txt · Overhauser .txt (DDMMYYYY) · .zip · .cdf"
        className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3.5 transition ${
          over ? "border-brand-400 bg-brand-50" : "border-slate-200 bg-slate-50/60 hover:border-brand-300 hover:bg-brand-50/40"}`}>
        <input type="file" multiple className="hidden" onChange={(e) => setFiles([...e.target.files])} />
        <Icon name="upload" className="h-5 w-5 flex-none text-brand-600" />
        {files.length
          ? <span className="min-w-0 truncate text-sm font-semibold text-slate-800" title={files.map((f) => f.name).join("\n")}>
              {files.length} file{files.length > 1 ? "s" : ""} <span className="font-normal text-slate-500">· {size(total)}</span>
            </span>
          : <span className="text-sm text-slate-600"><span className="font-semibold text-brand-700">Choose files</span> or drop here</span>}
      </label>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className={labelCls}>Instrument</span>
          <select className={`${selectCls} w-full`} value={instrument} onChange={(e) => setInstrument(e.target.value)}>
            <option value="auto">Auto-detect</option><option value="ned">Xianhuashun</option><option value="didd">dIdD</option>
            <option value="lama">LAMA</option><option value="gfgm">GFGM</option><option value="overhauser">Overhauser</option>
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>Station</span>
          <select className={`${selectCls} w-full`} value={station} onChange={(e) => setStation(e.target.value)}>
            <option value="auto">Auto-detect</option>
            {stations.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
          </select>
        </label>
      </div>

      <button className={`${primaryBtn} mt-4`} onClick={onUpload} disabled={busy || !files.length}>
        {busy ? <Spinner /> : <Icon name="upload" />} {busy ? "Working…" : "Upload"}
      </button>
    </Section>
  );
}
