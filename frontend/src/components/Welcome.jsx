import { Icon, Logo } from "../icons";
import { card } from "../ui";
import IgrfMap from "./IgrfMap";

const steps = [
  ["upload", "Upload", "Files from any instrument, or .zip archives, combined into one UTC table."],
  ["sliders", "Clean", "Remove outliers and smooth: one file, all files, or a selected range."],
  ["download", "Check & export", "Compare runs, then save ASCII files and PNG graphs."],
];
const instruments = [
  ["NED", "Fluxgate magnetometer", ".csv", "1 s", "LT", "X · Y · Z · F"],
  ["dIdD", "Observatory vector magnetometer", ".mag", "5 s", "UTC", "X · Y · Z · F · Inc · Dec"],
  ["LAMA", "Observatory magnetometer", ".SON", "1 min", "UTC", "H · D · Z · F"],
  ["GFGM", "APSCO high-resolution fluxgate", ".txt / .zip", "60 Hz", "UTC", "X · Y · Z · Temp"],
];

export default function Welcome() {
  return (
    <div className={`${card} relative mx-auto max-w-[1500px] overflow-hidden`}>
      {/* soft background glow behind the map side */}
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[720px] rounded-full bg-gradient-to-bl from-brand-50 via-sky-50/60 to-transparent blur-2xl" />
      <div className="relative grid gap-10 p-8 lg:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.4fr)] xl:p-10">
        <div className="flex flex-col justify-center">
          <div className="flex items-center gap-4">
            <Logo className="h-20 w-20 flex-none" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">Pakistan Space Weather Centre</div>
              <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-slate-900">Magnetometer data processing</h2>
            </div>
          </div>
          <p className="mt-5 text-[15px] leading-relaxed text-slate-600">
            Read raw observatory magnetometer files, convert them to one UTC time base, remove outliers and smooth the data for HF prediction services and research.
          </p>

          <ol className="relative mt-8 space-y-5">
            <span className="absolute bottom-4 left-[17px] top-4 border-l-2 border-dashed border-brand-200" />
            {steps.map(([icon, title, text], i) => (
              <li key={title} className="relative flex gap-4">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-brand-600 text-white shadow-sm ring-4 ring-white">
                  <Icon name={icon} />
                </span>
                <div className="pt-0.5">
                  <div className="text-sm font-semibold text-slate-900"><span className="mr-1.5 text-slate-400">{i + 1}.</span>{title}</div>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <IgrfMap bare />
      </div>

      {/* supported instruments: full-width strip along the bottom */}
      <div className="relative border-t border-slate-100 bg-slate-50/60 px-8 py-6 xl:px-10">
        <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Supported instruments</div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {instruments.map(([name, desc, ext, rate, tz, comps]) => (
            <div key={name} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-brand-50 text-brand-600"><Icon name="cpu" className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-slate-900">{name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${tz === "LT" ? "bg-amber-50 text-amber-700 ring-amber-100" : "bg-brand-50 text-brand-700 ring-brand-100"}`}>{tz}</span>
                </div>
                <div className="truncate text-xs text-slate-500">{desc}</div>
                <div className="mt-2 flex items-center gap-3 font-mono text-[11.5px] text-slate-600">
                  <span>{ext}</span><span className="text-slate-300">|</span><span>{rate}</span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-400">{comps}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
