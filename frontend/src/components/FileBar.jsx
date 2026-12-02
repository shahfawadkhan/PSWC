import { Icon } from "../icons";
import { card, selectCls, segWrap, seg, instName } from "../ui";

const nav = "inline-flex h-9 items-center gap-1.5 px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-white";

export default function FileBar({ ds, fileIdx, chooseFile, mode, chooseMode, days, chooseDays, step, canPrev, canNext }) {
  return (
    <div className={`${card} mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3`}>
      <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <button className={nav} disabled={!canPrev} onClick={() => step(-1)}><Icon name="left" /> Previous</button>
        <span className="w-px bg-slate-200" />
        <button className={nav} disabled={!canNext} onClick={() => step(1)}>Next <Icon name="right" /></button>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <Icon name="file" className="h-4 w-4 flex-none text-slate-400" />
        <select className={`${selectCls} min-w-0 max-w-md flex-1`} value={fileIdx} onChange={(e) => chooseFile(Number(e.target.value))}>
          {ds.files.map((f) => <option key={f.index} value={f.index}>{f.index + 1}. {f.name}</option>)}
        </select>
        <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium tabular-nums text-slate-600">{fileIdx + 1} / {ds.files.length}</span>
      </div>
      <div className="flex items-center gap-3 text-xs text-slate-600">
        <div className={segWrap}>
          <button className={seg(mode === "file")} onClick={() => chooseMode("file")}>File</button>
          <button className={seg(mode === "day")} onClick={() => chooseMode("day")}>24 h day</button>
        </div>
        <label className="flex items-center gap-2">
          <span className="font-medium">Days</span>
          <select className={selectCls} value={days} onChange={(e) => chooseDays(Number(e.target.value))} disabled={ds.max_days === 1}
            title={ds.max_days === 1 ? `Max 1 day for ${instName(ds.instrument)}: very large files` : undefined}>
            {Array.from({ length: ds.max_days }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {ds.max_days === 1 && <span className="text-slate-400">max 1 for {instName(ds.instrument)}</span>}
      </div>
    </div>
  );
}
