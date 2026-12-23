import Section from "./Section";
import MethodPicker from "./MethodPicker";
import { Icon, Spinner } from "../icons";
import { textInputCls, primaryBtn, ghostBtn, secondaryBtn, labelCls, hintCls, segWrap, seg, chip } from "../ui";


export default function CleanPanel({ ds, methods, zone, cols, setCols, outlier, setOutlier, smooth, setSmooth, scope, setScope, rStart, setRStart, rEnd, setREnd, zoom, useZoom, useWindow, onApply, onDetect, detected, detectedWhere, onReset, canRedo, busy, hasRun }) {
  const ready = ds && methods;
  const toggle = (c) => setCols(cols.includes(c) ? cols.filter((x) => x !== c) : [...cols, c]);
  const Z = zone.toUpperCase();
  return (
    <Section n="2" title="Clean" disabled={!ready} done={hasRun}>
      {!ready && <p className={hintCls}>Upload a file first.</p>}
      {ready && (<>
        <span className={labelCls}>Columns</span>
        <div className="flex flex-wrap gap-1.5">
          {ds.columns.map((c) => <button key={c} type="button" onClick={() => toggle(c)} className={chip(cols.includes(c))}>{c}</button>)}
        </div>

        <MethodPicker title="Outliers" icon={<Icon name="alert" className="h-4 w-4 text-rose-500" />} group="outlier" methods={methods} ds={ds} state={outlier} setState={setOutlier} />
        {outlier.method === "manual" && (
          <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs leading-relaxed text-sky-800 ring-1 ring-sky-100">
            Manual: the selected range is replaced by a straight line. Choose <b>Selected range</b> below (zoom onto the outlier, then press <b>Use plot zoom</b>).
          </p>
        )}
        <MethodPicker title="Smoothing" icon={<Icon name="activity" className="h-4 w-4 text-brand-500" />} group="smooth" methods={methods} ds={ds} state={smooth} setState={setSmooth} />

        <div className="mt-4">
          <span className={labelCls}>Apply to</span>
          <div className={`${segWrap} flex w-full`}>
            {[["file", "This file"], ["all", "All files"], ["range", "Selected range"]].map(([k, t]) => (
              <button key={k} type="button" className={`${seg(scope === k)} flex-1`} onClick={() => setScope(k)}>{t}</button>
            ))}
          </div>
          {scope === "range" && (
            <div className="mt-3 space-y-2.5 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <label className="block"><span className={labelCls}>Start ({Z})</span>
                <input className={textInputCls} placeholder="YYYY-MM-DD HH:MM:SS" value={rStart} onChange={(e) => setRStart(e.target.value)} /></label>
              <label className="block"><span className={labelCls}>End ({Z})</span>
                <input className={textInputCls} placeholder="YYYY-MM-DD HH:MM:SS" value={rEnd} onChange={(e) => setREnd(e.target.value)} /></label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={`${secondaryBtn} h-8 text-xs`} disabled={!zoom} onClick={useZoom}>Use plot zoom</button>
                <button type="button" className={`${secondaryBtn} h-8 text-xs`} onClick={useWindow}>Use plot window</button>
              </div>
              <p className={hintCls}>Only this part changes; earlier cleaning elsewhere is kept.</p>
            </div>
          )}
        </div>

        {/* step 1: Detect marks the outliers in red, nothing changes; step 2: Apply removes them (and smooths) */}
        <button className={`${ghostBtn} mt-5 justify-center`} onClick={onDetect}
          disabled={busy || !cols.length || ["none", "manual"].includes(outlier.method)}>
          <Icon name="search" className="h-4 w-4" /> 1 · Detect outliers
        </button>
        {detected && (
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 ring-1 ring-rose-100">
            {Object.entries(detected).map(([c, v]) => `${c}: ${v.count.toLocaleString()}`).join(" · ")} outliers found (red){detectedWhere ? ` ${detectedWhere}` : ""}. Press Apply to remove them.
          </p>
        )}
        <button className={`${primaryBtn} mt-2`} onClick={onApply} disabled={busy || !cols.length}>
          {busy ? <Spinner /> : <Icon name="sliders" />} 2 · Apply
        </button>
        <button className={`${ghostBtn} mt-2`} onClick={onReset} disabled={busy || !(hasRun || canRedo)}>
          <Icon name="x" className="h-3.5 w-3.5" /> Reset cleaning (back to raw)
        </button>
      </>)}
    </Section>
  );
}
