import { useState } from "react";
import Section from "./Section";
import { Icon, Spinner } from "../icons";
import { selectCls, primaryBtn, labelCls, hintCls, segWrap, seg } from "../ui";

const size = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

export default function UploadPanel({ files, setFiles, instrument, setInstrument, stations, station, setStation, ds, zone, setZone, onUpload, busy }) {
  const [over, setOver] = useState(false);
  const total = files.reduce((s, f) => s + f.size, 0);
  const drop = (e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) setFiles([...e.dataTransfer.files]); };
  return (
    <Section n="1" title="Upload" subtitle="Instrument files or .zip archives" done={!!ds}>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
        className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
          over ? "border-brand-400 bg-brand-50" : "border-slate-200 bg-slate-50/60 hover:border-brand-300 hover:bg-brand-50/40"}`}>
        <input type="file" multiple className="hidden" onChange={(e) => setFiles([...e.target.files])} />
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-slate-200 transition group-hover:ring-brand-200">
          <Icon name="upload" className="h-5 w-5" />
        </span>
        {files.length ? (
          <span className="text-sm font-semibold text-slate-800">{files.length} file{files.length > 1 ? "s" : ""} selected <span className="font-normal text-slate-500">· {size(total)}</span></span>
        ) : (
          <span className="text-sm text-slate-600"><span className="font-semibold text-brand-700">Choose files</span> or drag them here</span>
        )}
        <span className="text-[11px] text-slate-400">NED .csv · dIdD .mag · LAMA .SON · GFGM .txt · .zip</span>
      </label>

      {files.length > 0 && (
        <ul className="mt-2 space-y-1">
          {files.slice(0, 3).map((f) => (
            <li key={f.name + f.size} className="flex items-center gap-2 truncate text-xs text-slate-600" title={f.name}>
              <Icon name="file" className="h-3.5 w-3.5 flex-none text-slate-400" /><span className="truncate">{f.name}</span>
            </li>
          ))}
          {files.length > 3 && <li className="pl-5 text-xs text-slate-400">+ {files.length - 3} more</li>}
        </ul>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="block">
          <span className={labelCls}>Instrument</span>
          <select className={`${selectCls} w-full`} value={instrument} onChange={(e) => setInstrument(e.target.value)}>
            <option value="auto">Auto-detect</option><option value="ned">NED</option><option value="didd">dIdD</option>
            <option value="lama">LAMA</option><option value="gfgm">GFGM</option>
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

      <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">Show data in</span>
          <div className={segWrap}>
            {["utc", "lt"].map((z) => (
              <button key={z} type="button" disabled={!ds} onClick={() => setZone(z)} className={seg(ds && zone === z)}>{z.toUpperCase()}</button>
            ))}
          </div>
        </div>
        <p className={`${hintCls} mt-2`}>
          {ds ? <>This {ds.instrument.toUpperCase()} data is recorded in <b className="font-semibold text-slate-700">{ds.native}</b>. </> : "NED files are in LT, all other instruments in UTC. "}
          LT = UTC + 5 (Pakistan).
        </p>
      </div>

      <button className={`${primaryBtn} mt-4`} onClick={onUpload} disabled={busy || !files.length}>
        {busy ? <Spinner /> : <Icon name="upload" />} {busy ? "Working…" : "Upload and read"}
      </button>
    </Section>
  );
}
