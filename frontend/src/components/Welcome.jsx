import { Icon, Logo } from "../icons";
import { card } from "../ui";

const steps = [
  ["upload", "Upload", "One or many files from any instrument, or .zip archives. Files are combined into one time-ordered table."],
  ["sliders", "Clean", "Pick an outlier method and a smoothing method, then apply them to a file, all files, or a selected range."],
  ["download", "Check & export", "Compare raw and cleaned data in the plot and run table, then save ASCII files and PNG graphs."],
];
const instruments = [
  ["NED", ".csv", "1 s averages", "LT"], ["dIdD", ".mag", "5 s", "UTC"], ["LAMA", ".SON", "1 min", "UTC"], ["GFGM", ".txt / .zip", "60 Hz", "UTC"],
];

// The Earth's dipole field: loops from pole to pole, with dashes flowing along them; solar wind comes from the left.
function FieldIllustration() {
  const cx = 170, cy = 130, R = 30;
  const loop = (k, side) => {
    const w = 46 * k, hgt = 34 * k, s = side;
    return `M${cx} ${cy - R + 4} C ${cx + s * w} ${cy - R - hgt}, ${cx + s * w * 1.25} ${cy + R + hgt}, ${cx} ${cy + R - 4}`;
  };
  return (
    <svg viewBox="0 0 340 260" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="earth" cx="38%" cy="35%" r="75%">
          <stop offset="0" stopColor="#5F84CA" /><stop offset=".6" stopColor="#1F4B99" /><stop offset="1" stopColor="#0D2045" />
        </radialGradient>
        <radialGradient id="halo" r="50%"><stop offset="0" stopColor="#B9CCEC" stopOpacity=".55" /><stop offset="1" stopColor="#B9CCEC" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r="120" fill="url(#halo)" />
      {[0, 1, 2, 3].map((i) => (
        <path key={`w${i}`} d={`M8 ${70 + i * 40} H ${70 + (i % 2) * 18}`} stroke="#F59E0B" strokeOpacity=".55" strokeWidth="1.6" className="flow flow-slow" strokeLinecap="round" />
      ))}
      {[1, 2, 3].map((k) => [-1, 1].map((s) => (
        <path key={`${k}${s}`} d={loop(k, s)} fill="none" stroke="#3A64B5" strokeOpacity={0.75 - k * 0.15} strokeWidth="1.4" className={`flow ${k === 3 ? "flow-slow" : ""}`} />
      )))}
      <circle cx={cx} cy={cy} r={R} fill="url(#earth)" />
      <path d={`M${cx - R + 6} ${cy - 6} q ${R - 6} -10 ${2 * R - 12} 0 M${cx - R + 4} ${cy + 8} q ${R - 4} -8 ${2 * R - 8} 0`} stroke="#fff" strokeOpacity=".25" fill="none" />
      <circle cx={cx + 9} cy={cy - 10} r="3" fill="#F59E0B" />
      <text x={cx + 15} y={cy - 14} fontSize="9" fill="#0F172A" fontFamily="Inter, sans-serif" fontWeight="600">Sonmiani</text>
      <text x="8" y="56" fontSize="8.5" fill="#B45309" fontFamily="Inter, sans-serif" fontWeight="600" letterSpacing=".08em">SOLAR WIND</text>
    </svg>
  );
}

export default function Welcome() {
  return (
    <div className="mx-auto max-w-4xl py-6">
      <div className={`${card} relative overflow-hidden p-8`}>
        <div className="pointer-events-none absolute -right-6 -top-4 hidden h-[270px] w-[350px] md:block"><FieldIllustration /></div>
        <div className="relative flex items-center gap-4">
          <Logo className="h-12 w-12" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">Pakistan Space Weather Center</div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Magnetometer data processing</h2>
          </div>
        </div>
        <p className="relative mt-4 max-w-md text-[15px] leading-relaxed text-slate-600">
          Read raw files from the observatory magnetometers, convert them to one standard UTC time base, remove outliers and smooth the data, ready for HF prediction services and research.
        </p>

        <div className="relative mt-10 grid gap-4 sm:grid-cols-3">
          {steps.map(([icon, title, text], i) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white shadow-sm"><Icon name={icon} /></span>
                <span className="text-xs font-semibold text-slate-400">STEP {i + 1}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-slate-900">{title}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className={`${card} mt-5 p-6`}>
        <h3 className="text-sm font-semibold text-slate-900">Supported instruments</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {instruments.map(([name, ext, rate, tz]) => (
            <div key={name} className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-100">
              <div className="text-base font-semibold text-slate-900">{name}</div>
              <div className="mt-1 text-xs text-slate-500">{ext} · {rate}</div>
              <span className={`mt-3 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${tz === "LT" ? "bg-amber-50 text-amber-700 ring-1 ring-amber-100" : "bg-brand-50 text-brand-700 ring-1 ring-brand-100"}`}>
                Recorded in {tz}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">All data is stored in UTC and can be shown in Pakistan local time (LT = UTC + 5).</p>
      </div>
    </div>
  );
}
