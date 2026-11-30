// Small line icons (24x24, stroke = currentColor).
const P = {
  upload: "M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  download: "M12 4v11M7 10l5 5 5-5M4 20h16",
  left: "M15 18l-6-6 6-6",
  right: "M9 18l6-6-6-6",
  file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5",
  fileText: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
  image: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM20 15l-5-5L5 20M9.5 9.5h.01",
  code: "M8 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h1M16 4h1a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-1",
  sliders: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4",
  alert: "M12 3l9.5 17H2.5zM12 10v4M12 17h.01",
  check: "M5 12.5l4.5 4.5L19 7",
  reset: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  x: "M6 6l12 12M18 6L6 18",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  database: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  pin: "M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  cpu: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  table: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
};

export function Icon({ name, className = "h-4 w-4", strokeWidth = 1.8 }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

export function Spinner({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} animate-spin`} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// PSWC mark: the Earth with magnetic field lines
export function Logo({ className = "h-10 w-10" }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="11" fill="#1F4B99" />
      <path d="M20 14.5C11 7 3.5 13.5 9.5 20S20 20 20 20M20 14.5c9-7.5 16.5-1 10.5 5.5S20 20 20 20" stroke="#fff" strokeWidth="1.6" fill="none" opacity=".55" />
      <path d="M20 25.5c-9 7.5-16.5 1-10.5-5.5M20 25.5c9 7.5 16.5 1 10.5-5.5" stroke="#fff" strokeWidth="1.6" fill="none" opacity=".55" />
      <circle cx="20" cy="20" r="5.5" fill="#fff" />
      <path d="M15 19.5c2.5-1.5 7.5-1.5 10 0" stroke="#1F4B99" strokeWidth="1.2" fill="none" opacity=".5" />
    </svg>
  );
}
