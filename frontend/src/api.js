// All calls to the backend. Set VITE_API_URL when the backend is on another address.
export const API = import.meta.env.VITE_API_URL || "";

// The hosted backend sleeps after ~15 min without use and needs up to a minute to wake.
// While it wakes, the browser only sees "Failed to fetch" (or a 502/503/504), so those are reported as a NetworkError.
export class NetworkError extends Error {}
const WAKE_MSG = "Cannot reach the processing server. It may be waking up after being idle (this can take up to a minute). Please try again shortly.";

const request = async (path, opts) => {
  let r;
  try { r = await fetch(API + path, opts); }
  catch { throw new NetworkError(WAKE_MSG); }
  if (r.status >= 502 && r.status <= 504) throw new NetworkError(WAKE_MSG);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
};

// Keep asking until the server answers (or give up after maxMs). onWaiting() is called once if the first try fails.
export async function wakeServer(onWaiting, maxMs = 120000) {
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    try { return await request("/api/methods"); }
    catch (e) {
      if (!(e instanceof NetworkError) || Date.now() - t0 > maxMs) throw e;
      if (i === 0 && onWaiting) onWaiting();
      await new Promise((res) => setTimeout(res, 4000));
    }
  }
}

export const getMethods = () => request("/api/methods");
export const getStations = () => request("/api/stations");

export const uploadFiles = (files, instrument, station) => {
  const f = new FormData();
  files.forEach((x) => f.append("files", x));
  f.append("instrument", instrument);
  f.append("station", station);
  return request("/api/upload", { method: "POST", body: f });
};

const postJson = (path, body) => request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const processRun = (id, body) => postJson(`/api/datasets/${id}/process`, body);
export const detectOutliers = (id, body) => postJson(`/api/datasets/${id}/detect`, body);   // find outliers only; data unchanged
export const resetCleaning = (id) => postJson(`/api/datasets/${id}/reset`, {});
export const undoRun = (id) => postJson(`/api/datasets/${id}/undo`, {});
export const redoRun = (id) => postJson(`/api/datasets/${id}/redo`, {});

// std = true: a common component (X, Y, Z, H, D, F, I) in common units, calculated if needed, for comparing instruments
export const getSeries = (id, col, range, zone, std = false) => {
  const q = new URLSearchParams({ col, zone });
  if (range) { q.set("start", range[0]); q.set("end", range[1]); }
  if (std) q.set("std", "1");
  return request(`/api/datasets/${id}/series?${q}`);
};
export const getComponents = (id) => request(`/api/datasets/${id}/components`);

// Pi/Pc pulsations for the plot window: q = { band, cols: [..], which: "raw"|"clean", k, start, end, zone }
export const getPulsations = (id, q) =>
  request(`/api/datasets/${id}/pulsations?${new URLSearchParams({ ...q, cols: q.cols.join("|") })}`);

// FFT amplitude spectrum of the plot window: q = { cols: [..], which, start, end, zone }
export const getSpectrum = (id, q) =>
  request(`/api/datasets/${id}/spectrum?${new URLSearchParams({ ...q, cols: q.cols.join("|") })}`);

// q: { which: "raw"|"clean", scope: "file"|"window"|"all", zone, file, start, end }
export const csvUrl = (id, q) => `${API}/api/datasets/${id}/csv?${new URLSearchParams(q)}`;
// Same selection as csvUrl, as a CDF file (ImagCDF 1.3 + ISTP; times always UTC; level 1 raw / level 2 cleaned)
export const cdfUrl = (id, q) => `${API}/api/datasets/${id}/cdf?${new URLSearchParams(q)}`;
// CDF viewer. Opening returns a summary with a token; later calls use the token.
export const viewCdf = (id, q) => request(`/api/datasets/${id}/cdf/view?${new URLSearchParams(q)}`);   // the portal's own CDF
export const openCdfFile = (file) => {                                                                 // any .cdf file
  const f = new FormData();
  f.append("file", file);
  return request("/api/cdf/open", { method: "POST", body: f });
};
export const cdfSeries = (tok, cols, range) => {
  const q = new URLSearchParams({ cols: cols.join("|") });
  if (range) { q.set("start", range[0]); q.set("end", range[1]); }
  return request(`/api/cdf/${tok}/series?${q}`);
};
export const cdfRows = (tok, time, { offset = 0, at, limit = 100 } = {}) =>
  request(`/api/cdf/${tok}/rows?${new URLSearchParams({ time, offset, limit, ...(at ? { at } : {}) })}`);
export const cdfValidate = (tok) => request(`/api/cdf/${tok}/validate`);
export const cdfFileUrl = (tok, fmt) => `${API}/api/cdf/${tok}/file/${fmt}`;                          // cdf | csv | skt
export const processCdf = (tok) => request(`/api/cdf/${tok}/process`, { method: "POST" });
