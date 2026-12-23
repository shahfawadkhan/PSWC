import { useEffect, useMemo, useRef, useState } from "react";
import factory from "react-plotly.js/factory";
import Plotly from "plotly.js-cartesian-dist-min";
import { viewCdf, openCdfFile, cdfSeries, cdfRows, cdfValidate, cdfFileUrl, processCdf } from "../api";
import { Icon, Spinner } from "../icons";
import { segWrap, seg, secondaryBtn, textInputCls } from "../ui";

const Plot = (factory.default || factory)(Plotly);
const LINE = "#CBD5E1", GRID = "#EEF1F5";
const COLORS = ["#1F4B99", "#0E7490", "#7C3AED", "#B45309", "#BE123C", "#15803D", "#0369A1", "#A21CAF"];
const kb = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const num = (v, d = 3) => (v == null ? "—" : Math.abs(v) >= 1e6 ? v.toExponential(3) : (+v.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d }));
const short = (t) => (t ? String(t).replace("T", " ").slice(0, 19) : "—");
const g1 = (s, k) => (s.globals[k] || []).join(", ");
const label = (c) => c.replace("GeomagneticField", "");
const unitTxt = (u) => (u === "Degrees of arc" ? "°" : u || "");

// ------------------------------------------------------------------ Plot
function PlotTab({ doc }) {
  const s = doc.summary, cols = s.columns;
  const color = (c) => COLORS[cols.findIndex((x) => x.name === c) % COLORS.length];
  const initial = useMemo(() => {
    const d = cols.filter((c) => c.data).map((c) => c.name);
    return (d.length ? d : cols.map((c) => c.name)).slice(0, 6);
  }, [s.token]);
  const [sel, setSel] = useState(initial);
  const [mode, setMode] = useState("stacked");
  const [range, setRange] = useState(null);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null), req = useRef(0);

  useEffect(() => {
    if (!sel.length) { setData(null); return; }
    const n = ++req.current; setBusy(true);
    cdfSeries(s.token, sel, range).then((d) => { if (n === req.current) setData(d); }).finally(() => n === req.current && setBusy(false));
  }, [sel.join("|"), range && range.join("|"), s.token]);

  const onRelayout = (ev) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (ev["xaxis.range[0]"]) setRange([String(ev["xaxis.range[0]"]), String(ev["xaxis.range[1]"])]);
      else if (ev["xaxis.autorange"]) setRange(null);
    }, 250);
  };

  const shown = data ? sel.filter((c) => data[c]) : [];
  const n = mode === "stacked" ? Math.max(shown.length, 1) : 1, gap = n > 1 ? 0.04 : 0, h = (1 - gap * (n - 1)) / n;
  const layout = {
    font: { family: "Inter, Segoe UI, sans-serif", size: 11, color: "#334155" }, showlegend: mode === "overlay",
    legend: { orientation: "h", y: 1.02, yanchor: "bottom", x: 0 }, uirevision: `${s.token}${mode}`,
    margin: { l: 92, r: 18, t: mode === "overlay" ? 30 : 12, b: 44 }, paper_bgcolor: "#fff", plot_bgcolor: "#fff", hovermode: "x unified",
    xaxis: { title: { text: "Time (UTC)", standoff: 6 }, gridcolor: GRID, showline: true, linecolor: LINE, ticks: "outside", tickcolor: LINE,
      anchor: n > 1 ? `y${n}` : "y", showspikes: true, spikedash: "dot", spikecolor: "#94A3B8", spikethickness: 1, ...(range ? { range } : {}) },
  };
  const traces = shown.map((c, i) => {
    const k = mode === "stacked" ? i : 0, top = 1 - k * (h + gap);
    if (mode === "stacked" || i === 0) {
      layout[k ? `yaxis${k + 1}` : "yaxis"] = {
        domain: [Math.max(0, top - h), top], gridcolor: GRID, zeroline: false, showline: true, linecolor: LINE, automargin: true,
        exponentformat: "none", tickformat: "~f", hoverformat: ".4f",
        title: { text: mode === "stacked" ? `${label(c)}${unitTxt(data[c].units) ? ` (${unitTxt(data[c].units)})` : ""}` : unitTxt(data[c].units), font: { size: 11 } },
      };
    }
    return { x: data[c].t, y: data[c].v, name: label(c), type: "scatter", mode: "lines", connectgaps: false, yaxis: k ? `y${k + 1}` : "y",
      line: { color: color(c), width: 1.1 }, hovertemplate: "%{y:.4f}" };
  });
  const full = shown.length && shown.every((c) => data[c].full);
  const toggle = (c) => setSel(sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]);
  const groups = [["Data variables", cols.filter((c) => c.data)], ["Support variables", cols.filter((c) => !c.data)]].filter(([, l]) => l.length);

  return (
    <div className="grid h-full gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <div className="space-y-4 overflow-auto">
        {groups.map(([title, list]) => (
          <div key={title}>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
            <div className="space-y-0.5">
              {list.map((c) => (
                <label key={c.name} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-slate-50" title={c.name}>
                  <input type="checkbox" checked={sel.includes(c.name)} onChange={() => toggle(c.name)} className="accent-brand-600" />
                  <span className="h-2 w-2 flex-none rounded-full" style={{ background: color(c.name) }} />
                  <span className="truncate font-mono text-slate-700">{label(c.name)}</span>
                  <span className="ml-auto flex-none text-[10px] text-slate-400">{unitTxt(c.units)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className={segWrap}>
            <button className={seg(mode === "stacked")} onClick={() => setMode("stacked")}>Stacked</button>
            <button className={seg(mode === "overlay")} onClick={() => setMode("overlay")}>Overlay</button>
          </div>
          {range && <button className={`${secondaryBtn} h-8 text-xs`} onClick={() => setRange(null)}>Reset zoom</button>}
          {busy && <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><Spinner className="h-3.5 w-3.5" /> loading</span>}
          {!busy && shown.length > 0 && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${full ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-200"}`}
              title={full ? "Every record in this range is drawn" : "Reduced for drawing (each bucket keeps its min and max); zoom in for full resolution"}>
              {full ? "full resolution" : "overview: zoom for full resolution"}
            </span>
          )}
          <span className="ml-auto text-[11px] text-slate-400">Drag to zoom · double-click to reset · camera icon saves PNG</span>
        </div>
        {!sel.length && <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">Tick one or more variables to plot.</p>}
        {sel.length > 0 && (
          <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <Plot data={traces} layout={layout} onRelayout={onRelayout} useResizeHandler
              style={{ width: "100%", height: mode === "stacked" ? Math.max(380, 50 + 150 * shown.length) : 440 }}
              config={{ displaylogo: false, modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d"],
                toImageOptions: { filename: s.name.replace(/\.cdf$/i, ""), width: 1600, height: Math.max(800, 240 * n) } }} />
          </div>
        )}
        {shown.length > 0 && (
          <table className="mt-3 w-full text-xs">
            <thead className="text-left text-[10.5px] uppercase tracking-wider text-slate-400">
              <tr>{["Variable", "Min", "Mean", "Max", "Std dev", "Missing", "Records"].map((x, i) => <th key={x} className={`px-2 py-1 font-semibold ${i ? "text-right" : ""}`}>{x}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((c) => { const st = data[c].stats; return (
                <tr key={c}>
                  <td className="px-2 py-1"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: color(c) }} /><span className="font-mono">{label(c)}</span></td>
                  {[st.min, st.mean, st.max, st.std].map((v, i) => <td key={i} className="px-2 py-1 text-right font-mono tabular-nums">{num(v)}</td>)}
                  <td className={`px-2 py-1 text-right font-mono tabular-nums ${st.missing ? "text-amber-600" : "text-slate-400"}`}>{st.missing.toLocaleString()}</td>
                  <td className="px-2 py-1 text-right font-mono tabular-nums text-slate-500">{st.count.toLocaleString()}</td>
                </tr>); })}
            </tbody>
          </table>
        )}
        <p className="mt-1 text-[11px] text-slate-400">Statistics are for {range ? "the zoomed time range" : "the whole file"}, computed from every record.</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Quality (standards check + data coverage)
const LV = { pass: ["check", "text-emerald-600 bg-emerald-50", "Passed"], warn: ["alert", "text-amber-600 bg-amber-50", "Warning"],
  fail: ["x", "text-rose-600 bg-rose-50", "Failed"], info: ["info", "text-sky-600 bg-sky-50", "Note"] };

function Ring({ score }) {
  const r = 34, c = 2 * Math.PI * r, col = score >= 90 ? "#10B981" : score >= 70 ? "#F59E0B" : "#E11D48";
  return (
    <svg viewBox="0 0 84 84" className="h-24 w-24">
      <circle cx="42" cy="42" r={r} fill="none" stroke="#EEF1F5" strokeWidth="8" />
      <circle cx="42" cy="42" r={r} fill="none" stroke={col} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 42 42)" />
      <text x="42" y="46" textAnchor="middle" fontSize="18" fontWeight="700" fill="#0F172A" fontFamily="Inter, sans-serif">{score}</text>
    </svg>
  );
}

function QualityTab({ doc, setDoc }) {
  const s = doc.summary;
  const [filter, setFilter] = useState("problems");
  useEffect(() => { if (!doc.check) cdfValidate(s.token).then((v) => setDoc({ ...doc, check: v })); }, [s.token]);
  if (!doc.check) return <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner /> Checking the file against ImagCDF and ISTP…</div>;
  const { score, counts, checks } = doc.check;
  const list = checks.filter((c) => filter === "all" ? true : filter === "problems" ? c.level === "fail" || c.level === "warn" : c.standard === filter);
  const cell = (v) => (v == null ? "#E2E8F0" : v >= 0.999 ? "#10B981" : v >= 0.9 ? "#84CC16" : v >= 0.5 ? "#F59E0B" : "#E11D48");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-100">
        <Ring score={score} />
        <div>
          <div className="text-lg font-semibold text-slate-900">Standards score {score}/100</div>
          <div className="mt-1 text-sm text-slate-500">Checked against INTERMAGNET ImagCDF 1.3, NASA ISTP and general CDF practice, plus the data values themselves.</div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
            {["fail", "warn", "pass", "info"].map((k) => (
              <span key={k} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${LV[k][1]}`}><Icon name={LV[k][0]} className="h-3.5 w-3.5" /> {counts[k]} {LV[k][2].toLowerCase()}</span>
            ))}
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Checks</h3>
          <div className={`${segWrap} ml-auto`}>
            {[["problems", "Problems"], ["all", "All"], ["ImagCDF", "ImagCDF"], ["ISTP", "ISTP"], ["CDF", "CDF"], ["Data", "Data"]].map(([k, t]) => (
              <button key={k} className={seg(filter === k)} onClick={() => setFilter(k)}>{t}</button>
            ))}
          </div>
        </div>
        {!list.length && <p className="rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-800 ring-1 ring-emerald-100">No problems found.</p>}
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl ring-1 ring-slate-200">
          {list.map((c, i) => (
            <div key={i} className="flex items-start gap-3 bg-white px-4 py-2.5">
              <span className={`mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full ${LV[c.level][1]}`}><Icon name={LV[c.level][0]} className="h-3.5 w-3.5" strokeWidth={2.4} /></span>
              <div className="min-w-0 flex-1">
                <div className="text-sm text-slate-800">{c.title}</div>
                {c.detail && <div className="mt-0.5 break-words text-xs text-slate-500">{c.detail}</div>}
              </div>
              <span className="flex-none rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-500">{c.standard}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-1 text-sm font-semibold text-slate-900">Data coverage</h3>
        <p className="mb-3 text-xs text-slate-500">Each strip runs from the first to the last record; colour shows the share of valid (non-missing) samples in each slice.</p>
        <div className="space-y-1.5">
          {s.columns.map((c) => (
            <div key={c.name} className="grid grid-cols-[160px_1fr] items-center gap-3">
              <span className="truncate font-mono text-xs text-slate-600" title={c.name}>{label(c.name)}</span>
              <div className="flex h-4 overflow-hidden rounded ring-1 ring-slate-200">
                {c.coverage.map((v, i) => <span key={i} className="flex-1" style={{ background: cell(v) }} title={v == null ? "no records" : `${(v * 100).toFixed(1)} % valid`} />)}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-[11px] text-slate-500">
          {[["#10B981", "complete"], ["#84CC16", "≥ 90 %"], ["#F59E0B", "≥ 50 %"], ["#E11D48", "< 50 %"], ["#E2E8F0", "no records"]].map(([c, t]) => (
            <span key={t} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Summary
const STANDARDS = [
  ["ImagCDF 1.3", "INTERMAGNET, geomagnetic observatories", ["FormatDescription", "FormatVersion", "Title", "IagaCode", "ElementsRecorded", "PublicationLevel",
    "PublicationDate", "ObservatoryName", "Latitude", "Longitude", "Elevation", "Institution", "VectorSensOrient", "StandardLevel", "Source", "TermsOfUse", "LeapSecondLastUpdated"]],
  ["ISTP", "NASA SPDF, space physics / satellite data", ["Project", "Source_name", "Discipline", "Data_type", "Descriptor", "Data_version", "Logical_source",
    "Logical_file_id", "Logical_source_description", "PI_name", "PI_affiliation", "TEXT", "Instrument_type", "Mission_group", "Rules_of_use", "Acknowledgement",
    "Generation_date", "Generated_by", "Time_resolution", "File_naming_convention", "MODS"]],
];

function Field({ k, v, mono }) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-100">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{k}</div>
      <div className={`mt-0.5 truncate text-sm font-semibold text-slate-800 ${mono ? "font-mono" : ""}`} title={String(v)}>{v || "—"}</div>
    </div>
  );
}

function SummaryTab({ doc }) {
  const s = doc.summary, t0 = Object.values(s.times)[0] || {};
  const stats = s.variables.flatMap((v) => Object.entries(v.stats || {}).map(([c, st]) => [c, v.attrs.UNITS, st]));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 lg:grid-cols-2">
        {STANDARDS.map(([name, who, keys]) => {
          const have = keys.filter((k) => s.globals[k]?.length), ok = have.length === keys.length, none = !have.length;
          return (
            <div key={name} className={`rounded-xl p-4 ring-1 ${ok ? "bg-emerald-50/50 ring-emerald-200" : none ? "bg-slate-50 ring-slate-200" : "bg-amber-50/50 ring-amber-200"}`}>
              <div className="flex items-center gap-2">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-white ${ok ? "bg-emerald-500" : none ? "bg-slate-300" : "bg-amber-500"}`}>
                  <Icon name={ok ? "check" : none ? "x" : "alert"} className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span className="text-sm font-semibold text-slate-900">{name}</span>
                <span className="truncate text-xs text-slate-500">{who}</span>
                <span className="ml-auto font-mono text-xs font-semibold text-slate-600">{have.length}/{keys.length}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {keys.map((k) => (
                  <span key={k} className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] ${s.globals[k]?.length ? "bg-white text-slate-600 ring-1 ring-slate-200" : "bg-slate-100 text-slate-400 line-through"}`}
                    title={(s.globals[k] || []).join(" | ")}>{k}</span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Field k="Station / source" v={[g1(s, "IagaCode"), g1(s, "ObservatoryName")].filter(Boolean).join(" · ") || g1(s, "Source_name")} />
        <Field k="Location" v={g1(s, "Latitude") && `${g1(s, "Latitude")}° N, ${g1(s, "Longitude")}° E, ${g1(s, "Elevation")} m`} mono />
        <Field k="Instrument" v={(g1(s, "Descriptor").split(">")[1]) || g1(s, "Descriptor")} />
        <Field k="Elements / type" v={g1(s, "ElementsRecorded") || g1(s, "Instrument_type")} mono />
        <Field k="Level" v={(g1(s, "Data_type").split(">")[1]) || g1(s, "Data_type")} />
        <Field k="Time span (UTC)" v={`${short(t0.first)} → ${short(t0.last)}`} mono />
        <Field k="Records · step" v={t0.records ? `${t0.records.toLocaleString()} · ${num(t0.step_s)} s` : ""} mono />
        <Field k="Institution · PI" v={[g1(s, "Institution") || g1(s, "PI_affiliation"), g1(s, "PI_name")].filter(Boolean).join(" · ")} />
        <Field k="CDF file" v={`v${s.version} · ${s.majority.replace("_", " ").toLowerCase()} · ${s.checksum ? "MD5" : "no checksum"}`} />
        <Field k="Variables" v={`${s.variables.length} (${s.columns.length} plottable)`} />
        <Field k="Created" v={short(g1(s, "PublicationDate") || g1(s, "Generation_date"))} mono />
        <Field k="Processing" v={g1(s, "PSWC_processing") || g1(s, "MODS")} />
      </div>
      <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wider text-slate-500">
            <tr>{["Variable", "Units", "Min", "Mean", "Max", "Missing"].map((x, i) => <th key={x} className={`px-4 py-2 font-semibold ${i > 1 ? "text-right" : ""}`}>{x}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stats.map(([c, u, st]) => (
              <tr key={c}>
                <td className="px-4 py-1.5 font-mono text-[13px] font-semibold text-slate-800">{c}</td>
                <td className="px-4 py-1.5 text-slate-500">{u}</td>
                {[st.min, st.mean, st.max].map((v, i) => <td key={i} className="px-4 py-1.5 text-right font-mono tabular-nums">{num(v)}</td>)}
                <td className={`px-4 py-1.5 text-right font-mono tabular-nums ${st.missing ? "text-amber-600" : "text-slate-400"}`}>{st.missing.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(g1(s, "TermsOfUse") || g1(s, "Rules_of_use")) && (
        <p className="text-xs leading-relaxed text-slate-500"><b className="font-semibold text-slate-600">Terms of use: </b>{g1(s, "TermsOfUse") || g1(s, "Rules_of_use")}</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Variables / Attributes (searchable)
function Search({ q, setQ, placeholder }) {
  return (
    <div className="relative mb-3">
      <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className={`${textInputCls} pl-9`} />
    </div>
  );
}

function VariablesTab({ doc }) {
  const s = doc.summary;
  const [q, setQ] = useState(""), [open, setOpen] = useState(null);
  const ql = q.toLowerCase();
  const list = s.variables.filter((v) => !q || v.name.toLowerCase().includes(ql) || Object.entries(v.attrs).some(([k, x]) => `${k} ${x}`.toLowerCase().includes(ql)));
  return (
    <div>
      <Search q={q} setQ={setQ} placeholder="Search variables and their attributes…" />
      <div className="space-y-2">
        {list.map((v) => (
          <div key={v.name} className="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <button onClick={() => setOpen(open === v.name ? null : v.name)} className="flex w-full items-center gap-3 bg-white px-4 py-2.5 text-left hover:bg-slate-50">
              <Icon name="right" className={`h-3.5 w-3.5 text-slate-400 transition ${open === v.name || q ? "rotate-90" : ""}`} />
              <span className="font-mono text-[13px] font-semibold text-slate-800">{v.name}</span>
              {v.attrs.VAR_TYPE && <span className="rounded bg-slate-100 px-1.5 text-[10.5px] font-semibold text-slate-500">{v.attrs.VAR_TYPE}</span>}
              <span className="text-xs text-slate-500">{v.type}{v.dims.length ? ` [${v.dims.join("×")}]` : ""} · {v.records.toLocaleString()} rec{v.compressed ? " · gzip" : ""}</span>
              <span className="ml-auto truncate text-xs text-slate-400">{v.attrs.CATDESC || v.attrs.FIELDNAM}</span>
            </button>
            {(open === v.name || q) && (
              <dl className="grid grid-cols-[180px_1fr] gap-x-4 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-xs">
                {Object.entries(v.attrs).map(([k, val]) => [
                  <dt key={`k${k}`} className={`py-1 font-mono ${q && `${k} ${val}`.toLowerCase().includes(ql) ? "font-semibold text-brand-700" : "text-slate-500"}`}>{k}</dt>,
                  <dd key={`v${k}`} className="break-words py-1 font-mono text-slate-800">{val}</dd>,
                ])}
              </dl>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AttributesTab({ doc }) {
  const [q, setQ] = useState("");
  const ql = q.toLowerCase();
  const list = Object.entries(doc.summary.globals).filter(([k, v]) => !q || `${k} ${v.join(" ")}`.toLowerCase().includes(ql));
  return (
    <div>
      <Search q={q} setQ={setQ} placeholder="Search global attributes…" />
      <dl className="grid grid-cols-[230px_1fr] gap-x-4 rounded-xl px-4 py-2 text-xs ring-1 ring-slate-200">
        {list.map(([k, v]) => [
          <dt key={`k${k}`} className="border-b border-slate-100 py-1.5 font-mono text-slate-500">{k}</dt>,
          <dd key={`v${k}`} className="break-words border-b border-slate-100 py-1.5 text-slate-800">{v.map((x, i) => <div key={i}>{String(x)}</div>)}</dd>,
        ])}
      </dl>
    </div>
  );
}

// ------------------------------------------------------------------ Data (paged records, jump to time)
function DataTab({ doc }) {
  const s = doc.summary, tvars = Object.keys(s.times);
  const [tv, setTv] = useState(tvars[0]);
  const [page, setPage] = useState(null);
  const [at, setAt] = useState("");
  const LIMIT = 100;
  const go = (opts) => tv && cdfRows(s.token, tv, { limit: LIMIT, ...opts }).then(setPage);
  useEffect(() => { go({ offset: 0 }); }, [tv, s.token]);
  if (!tvars.length) return <p className="text-sm text-slate-500">This file has no time variable.</p>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {tvars.length > 1 && (
          <select className={`${textInputCls} w-auto`} value={tv} onChange={(e) => setTv(e.target.value)}>
            {tvars.map((t) => <option key={t}>{t}</option>)}
          </select>
        )}
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (at) go({ at }); }}>
          <input className={`${textInputCls} w-56`} placeholder="Jump to time, e.g. 2024-08-01 00:30" value={at} onChange={(e) => setAt(e.target.value)} />
          <button className={`${secondaryBtn} h-9 text-xs`}>Go</button>
        </form>
        {page && (
          <div className="ml-auto flex items-center gap-2 text-xs text-slate-500">
            <button className={`${secondaryBtn} h-8 px-2`} disabled={page.offset === 0} onClick={() => go({ offset: Math.max(0, page.offset - LIMIT) })}><Icon name="left" /></button>
            <span className="font-mono tabular-nums">{(page.offset + 1).toLocaleString()}–{Math.min(page.offset + LIMIT, page.total).toLocaleString()} of {page.total.toLocaleString()}</span>
            <button className={`${secondaryBtn} h-8 px-2`} disabled={page.offset + LIMIT >= page.total} onClick={() => go({ offset: page.offset + LIMIT })}><Icon name="right" /></button>
          </div>
        )}
      </div>
      {page && (
        <div className="max-h-[52vh] overflow-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-left text-[11px] text-slate-500">
              <tr><th className="px-3 py-2 font-semibold">#</th><th className="px-3 py-2 font-semibold">{page.time} (UTC)</th>
                {page.columns.map((c) => <th key={c} className="px-3 py-2 text-right font-mono font-semibold">{label(c)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {page.rows.map((r, k) => (
                <tr key={k} className="hover:bg-brand-50/30">
                  <td className="px-3 py-1 font-mono text-slate-400">{(page.offset + k + 1).toLocaleString()}</td>
                  <td className="whitespace-nowrap px-3 py-1 font-mono text-slate-600">{r[0].slice(0, 23)}</td>
                  {r.slice(1).map((x, i) => <td key={i} className={`px-3 py-1 text-right font-mono tabular-nums ${x == null ? "text-amber-600" : "text-slate-800"}`}>{x == null ? "missing" : num(x, 4)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ the viewer
const TABS = [["plot", "Plot"], ["quality", "Quality check"], ["summary", "Summary"], ["variables", "Variables"], ["data", "Data"], ["attributes", "Attributes"]];

export default function CdfViewer({ ds, query, zone, hasRun, onClose, onProcess }) {
  const [docs, setDocs] = useState([]);            // open files: { key, summary, check?, portal? }
  const [active, setActive] = useState(null);
  const [level, setLevel] = useState(hasRun ? "clean" : "raw");
  const [tab, setTab] = useState("plot");
  const [busy, setBusy] = useState(""), [err, setErr] = useState(""), [drag, setDrag] = useState(false);
  const picker = useRef(null);

  const add = (doc) => { setDocs((d) => [...d.filter((x) => x.key !== doc.key), doc]); setActive(doc.key); };
  const run = (msg, job) => { setBusy(msg); setErr(""); return job().catch((e) => setErr(e.message)).finally(() => setBusy("")); };
  const openPortal = (lv) => ds && run("Building the CDF for the working data…",
    () => viewCdf(ds.id, { zone, ...query(lv) }).then((s) => add({ key: "portal", portal: true, summary: s })));
  const openFiles = (list) => [...list].filter((f) => /\.cdf$/i.test(f.name)).reduce((p, f) =>
    p.then(() => run(`Opening ${f.name}…`, () => openCdfFile(f).then((s) => add({ key: `${f.name}:${s.token}`, summary: s })))), Promise.resolve());

  useEffect(() => { if (ds) openPortal(level); }, [level]);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const doc = docs.find((d) => d.key === active);
  const setDoc = (nd) => setDocs((d) => d.map((x) => (x.key === nd.key ? nd : x)));
  const close = (key) => { const rest = docs.filter((d) => d.key !== key); setDocs(rest); if (active === key) setActive(rest.at(-1)?.key || null); };
  const toPortal = () => run("Loading into the portal…", () => processCdf(doc.summary.token).then((d) => { onProcess(d); onClose(); }));

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 xl:p-6">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); openFiles(e.dataTransfer.files); }}>
        {drag && <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-2xl border-4 border-dashed border-brand-400 bg-brand-50/80 text-lg font-semibold text-brand-700">Drop .cdf files to open them</div>}

        {/* header: title, open files as tabs, actions */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600 text-white shadow-sm"><Icon name="database" /></span>
          <div className="leading-tight">
            <h2 className="text-base font-semibold text-slate-900">CDF viewer</h2>
            <div className="text-[11px] text-slate-500">ImagCDF · ISTP · any CDF file</div>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {docs.map((d) => (
              <span key={d.key} className={`group inline-flex max-w-[280px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium ring-1 transition ${
                active === d.key ? "bg-brand-50 text-brand-800 ring-brand-200" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                <button onClick={() => setActive(d.key)} className="truncate font-mono" title={d.summary.name}>{d.portal ? `● ${d.summary.name}` : d.summary.name}</button>
                {!d.portal && <button onClick={() => close(d.key)} className="text-slate-400 hover:text-rose-600" aria-label="Close file"><Icon name="x" className="h-3 w-3" /></button>}
              </span>
            ))}
            <input ref={picker} type="file" accept=".cdf" multiple className="hidden" onChange={(e) => { openFiles(e.target.files); e.target.value = ""; }} />
            <button className={`${secondaryBtn} h-8 text-xs`} onClick={() => picker.current.click()}><Icon name="folder" className="h-3.5 w-3.5" /> Open CDF…</button>
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close"><Icon name="x" /></button>
        </div>

        {doc && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-5 py-2">
            {TABS.map(([k, t]) => (
              <button key={k} onClick={() => setTab(k)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${tab === k ? "bg-white text-brand-700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}>
                {k === "quality" && doc.check ? <>{t} <span className={`ml-1 rounded px-1 text-[11px] ${doc.check.score >= 90 ? "bg-emerald-100 text-emerald-700" : doc.check.score >= 70 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700"}`}>{doc.check.score}</span></> : t}
              </button>
            ))}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {doc.portal && (
                <div className={segWrap}>
                  <button className={seg(level === "raw")} onClick={() => setLevel("raw")}>Raw (L1)</button>
                  <button className={seg(level === "clean")} disabled={!hasRun} onClick={() => setLevel("clean")}>Cleaned (L2)</button>
                </div>
              )}
              <span className="font-mono text-[11px] text-slate-400">{kb(doc.summary.size)}</span>
              <a className={`${secondaryBtn} h-8 text-xs`} href={cdfFileUrl(doc.summary.token, "cdf")}><Icon name="download" className="h-3.5 w-3.5" /> CDF</a>
              <a className={`${secondaryBtn} h-8 text-xs`} href={cdfFileUrl(doc.summary.token, "csv")} title="All variables as CSV (UTC)"><Icon name="table" className="h-3.5 w-3.5" /> CSV</a>
              <a className={`${secondaryBtn} h-8 text-xs`} href={cdfFileUrl(doc.summary.token, "skt")} title="Skeleton table: all metadata as text"><Icon name="code" className="h-3.5 w-3.5" /> Skeleton</a>
              {!doc.portal && onProcess && (
                <button className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-brand-700" onClick={toPortal}>
                  <Icon name="play" className="h-3.5 w-3.5" /> Process in portal
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-auto px-5 py-4">
          {busy && <div className="mb-3 flex items-center gap-2 text-sm text-slate-500"><Spinner /> {busy}</div>}
          {err && <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{err}</div>}
          {!doc && !busy && (
            <button onClick={() => picker.current.click()}
              className="flex h-64 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 hover:border-brand-300 hover:bg-brand-50/40">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon name="folder" className="h-6 w-6" /></span>
              <span className="text-sm"><b className="text-brand-700">Choose .cdf files</b> or drop them here: ImagCDF, ISTP or any other CDF</span>
            </button>
          )}
          {doc && tab === "plot" && <PlotTab key={doc.key} doc={doc} />}
          {doc && tab === "quality" && <QualityTab key={doc.key} doc={doc} setDoc={setDoc} />}
          {doc && tab === "summary" && <SummaryTab doc={doc} />}
          {doc && tab === "variables" && <VariablesTab key={doc.key} doc={doc} />}
          {doc && tab === "data" && <DataTab key={doc.key} doc={doc} />}
          {doc && tab === "attributes" && <AttributesTab key={doc.key} doc={doc} />}
        </div>
      </div>
    </div>
  );
}
