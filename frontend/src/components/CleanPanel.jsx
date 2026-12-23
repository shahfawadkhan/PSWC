import Section from "./Section";
import MethodPicker from "./MethodPicker";
import { Icon, Spinner } from "../icons";
import { textInputCls, inputCls, primaryBtn, ghostBtn, secondaryBtn, labelCls, hintCls, segWrap, seg, chip } from "../ui";

const fmtStep = (v) => `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`;

// Step (level-shift) correction: a sudden, lasting jump (car parked by the sensor, equipment moved) is joined up again.
function StepPicker({ steps, setSteps }) {   // segWrap / seg come from ../ui
  const set = (k, v) => setSteps({ ...steps, [k]: v });
  const num = (k, label, title) => (
    <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-600" title={title}>
      <span>{label}</span>
      <input type="number" step="any" className={inputCls} value={steps[k] ?? ""} onChange={(e) => set(k, parseFloat(e.target.value))} />
    </div>
  );
  return (
    <div className={`mt-3 rounded-xl p-3 ring-1 transition ${steps.enabled ? "bg-amber-50/60 ring-amber-100" : "bg-slate-50 ring-slate-100"}`}>
      <label className="flex cursor-pointer items-center justify-between gap-2" title="Find sudden, lasting level changes and shift the data after each one back, so the levels join up. Review the steps (Detect) before applying: a real sudden event can also look like a step.">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <svg viewBox="0 0 16 16" className="h-4 w-4 text-amber-600" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M1.5 4.5h6v7h7" /></svg>Step correction
        </span>
        <input type="checkbox" className="h-4 w-4 rounded accent-amber-600" checked={steps.enabled} onChange={(e) => set("enabled", e.target.checked)} />
      </label>
      {steps.enabled && (<>
        <div className={`${segWrap} mt-2.5 flex w-full`} title="What Apply moves">
          {[["between", "Between paired steps"], ["after", "All data after a step"]].map(([k, t]) => (
            <button key={k} type="button" className={`${seg(steps.mode === k)} flex-1 text-[11px]`} onClick={() => set("mode", k)}>{t}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
          {steps.mode === "between"
            ? "A step and a later step back (something arrives, then leaves): only the data between them is moved; data before and after stays as recorded."
            : "The level before the first step is kept; all data after each step is shifted back by its size."}
        </p>
        {num("min_nT", "Minimum step (column unit)", "Smaller level changes are left alone")}
        {num("max_transition_s", "Longest jump time (s)", "A step must happen within this time; slower changes are natural variation and are left alone")}
        {num("window_s", "Level window (s)", "How long the level must stay flat before and after the jump")}
      </>)}
    </div>
  );
}

export default function CleanPanel({ ds, methods, zone, cols, setCols, outlier, setOutlier, smooth, setSmooth, steps, setSteps, scope, setScope, rStart, setRStart, rEnd, setREnd, zoom, useZoom, useWindow, onApply, onDetect, detected, detectedWhere, skip = [], onReset, canRedo, busy, hasRun }) {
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

        <StepPicker steps={steps} setSteps={setSteps} />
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
          disabled={busy || !cols.length || (["none", "manual"].includes(outlier.method) && !steps.enabled)}>
          <Icon name="search" className="h-4 w-4" /> 1 · Detect {steps.enabled ? (["none", "manual"].includes(outlier.method) ? "steps" : "steps & outliers") : "outliers"}
        </button>
        {detected && (
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800 ring-1 ring-rose-100">
            {!["none", "manual"].includes(outlier.method) && <>{Object.entries(detected).map(([c, v]) => `${c}: ${v.count.toLocaleString()}`).join(" · ")} outliers found (red). </>}
            {steps.enabled && (Object.values(detected).some((v) => v.steps?.length)
              ? <span className="text-amber-800">Steps (orange): {Object.entries(detected).filter(([, v]) => v.steps?.length)
                  .map(([c, v]) => `${c} ${v.steps.map((p) => skip.includes(`${c}|${p.t}`) ? "skip" : fmtStep(p.size)).join(", ")}`).join(" · ")}.
                  {" "}Click a marker on the plot to skip it (grey){skip.length ? ` — ${skip.length} skipped` : ""}. </span>
              : <span className="text-slate-600">No steps found. </span>)}
            {detectedWhere ? `Searched ${detectedWhere}. ` : ""}Press Apply to correct them.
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
