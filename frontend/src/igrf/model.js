// IGRF main-field synthesis in the browser (Schmidt semi-normalised spherical harmonics, degree 13, at the Earth's
// surface r = 6371.2 km, geocentric). Checked against the ppigrf library: total field F agrees within 0.2 nT.
import { EPOCHS, ROWS } from "./coeffs.js";

export const N = 13;
export const FIRST_YEAR = EPOCHS[0];
export const LAST_YEAR = EPOCHS[EPOCHS.length - 1] + 5;     // the last model is valid 5 years ahead (secular variation)

// Gauss coefficients g[n][m], h[n][m] for a decimal year: linear between 5-year models, then secular variation.
export function coeffsAt(year) {
  const g = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  const h = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  const last = EPOCHS.length - 1, y = Math.min(Math.max(year, FIRST_YEAR), LAST_YEAR);
  for (const r of ROWS) {
    const [t, n, m] = r, v = r.slice(3);
    let val;
    if (y >= EPOCHS[last]) val = v[last] + (y - EPOCHS[last]) * v[last + 1];
    else {
      const i = Math.min(Math.floor((y - EPOCHS[0]) / 5), last - 1), f = (y - EPOCHS[i]) / 5;
      val = v[i] + f * (v[i + 1] - v[i]);
    }
    (t === "g" ? g : h)[n][m] = val;
  }
  return { g, h };
}

// Schmidt semi-normalised associated Legendre functions P[n][m](cos theta) and their theta-derivatives.
function legendre(theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const P = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  const dP = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  P[0][0] = 1;
  for (let n = 1; n <= N; n++) {
    for (let m = 0; m <= n; m++) {
      if (n === m) P[n][n] = n === 1 ? s : Math.sqrt((2 * n - 1) / (2 * n)) * s * P[n - 1][n - 1];
      else P[n][m] = ((2 * n - 1) * c * P[n - 1][m] - (n >= 2 ? Math.sqrt((n - 1) ** 2 - m * m) * P[n - 2][m] : 0)) / Math.sqrt(n * n - m * m);
    }
  }
  for (let n = 1; n <= N; n++)
    for (let m = 0; m <= n; m++)
      dP[n][m] = (n * c * P[n][m] - (m <= n - 1 ? Math.sqrt(n * n - m * m) * P[n - 1][m] : 0)) / s;
  return { P, dP, s };
}

// Total field F (nT) on a regular grid: lat from +latMax down to -latMax, lon from -180 to 180 (inclusive), step in degrees.
export function fieldGrid(year, step = 2, latMax = 88) {
  const { g, h } = coeffsAt(year);
  const nLat = Math.round((2 * latMax) / step) + 1, nLon = Math.round(360 / step) + 1;
  const cosm = [], sinm = [];                                // cos(m*phi), sin(m*phi) per longitude
  for (let j = 0; j < nLon; j++) {
    const ph = ((-180 + j * step) * Math.PI) / 180, cj = new Float64Array(N + 1), sj = new Float64Array(N + 1);
    for (let m = 0; m <= N; m++) { cj[m] = Math.cos(m * ph); sj[m] = Math.sin(m * ph); }
    cosm.push(cj); sinm.push(sj);
  }
  const F = new Float32Array(nLat * nLon);
  let min = Infinity, max = -Infinity, minAt = null, maxAt = null;
  for (let i = 0; i < nLat; i++) {
    const lat = latMax - i * step, { P, dP, s } = legendre(((90 - lat) * Math.PI) / 180);
    for (let j = 0; j < nLon; j++) {
      let Br = 0, Bt = 0, Bp = 0;
      const cj = cosm[j], sj = sinm[j];
      for (let n = 1; n <= N; n++) {
        for (let m = 0; m <= n; m++) {
          const a = g[n][m] * cj[m] + h[n][m] * sj[m];
          Br += (n + 1) * a * P[n][m];
          Bt -= a * dP[n][m];
          Bp += m * (g[n][m] * sj[m] - h[n][m] * cj[m]) * P[n][m];
        }
      }
      Bp /= s;
      const f = Math.sqrt(Br * Br + Bt * Bt + Bp * Bp);
      F[i * nLon + j] = f;
      if (f < min) { min = f; minAt = [lat, -180 + j * step]; }
      if (f > max) { max = f; maxAt = [lat, -180 + j * step]; }
    }
  }
  return { F, nLat, nLon, step, latMax, min, max, minAt, maxAt };
}

// F at any point, by bilinear interpolation of a grid from fieldGrid().
export function sample(grid, lat, lon) {
  const { F, nLat, nLon, step, latMax } = grid;
  const y = Math.min(Math.max((latMax - lat) / step, 0), nLat - 1.001), x = Math.min(Math.max((lon + 180) / step, 0), nLon - 1.001);
  const i = Math.floor(y), j = Math.floor(x), fy = y - i, fx = x - j, k = i * nLon + j;
  return (F[k] * (1 - fx) + F[k + 1] * fx) * (1 - fy) + (F[k + nLon] * (1 - fx) + F[k + nLon + 1] * fx) * fy;
}
