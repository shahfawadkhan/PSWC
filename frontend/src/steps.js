// Steps found by "Detect": drawing helpers shared by the plot and the before/after view.
// A step can be switched off (skipped) by clicking its marker; skipped steps are drawn grey and not corrected.

export const stepKey = (c, t) => `${c}|${t}`;

// Same pairing as the backend: a step pairs with a later step in the opposite direction (arrive, then leave).
export function pairSteps(steps) {
  const stack = [], pairs = [];
  steps.forEach((p, k) => {
    if (stack.length && Math.sign(p.size) !== Math.sign(steps[stack[stack.length - 1]].size)) pairs.push([stack.pop(), k]);
    else stack.push(k);
  });
  return pairs;
}

// One marker per step at the middle of its jump, with its size; click toggles it
export function stepTrace(S, c, skip, extra) {
  const off = S.map((p) => skip.includes(stepKey(c, p.t)));
  return {
    x: S.map((p) => p.t), y: S.map((p) => (p.before + p.after) / 2), type: "scatter", mode: "markers+text", meta: { kind: "step", col: c },
    text: S.map((p, i) => (off[i] ? "skip" : `${p.size > 0 ? "+" : "−"}${Math.abs(p.size).toFixed(1)}`)), textposition: "middle right",
    textfont: { size: 10, color: S.map((p, i) => (off[i] ? "#94A3B8" : "#B45309")) },
    marker: { size: 12, symbol: "diamond-tall", color: off.map((o) => (o ? "#fff" : "#F59E0B")), line: { color: off.map((o) => (o ? "#94A3B8" : "#B45309")), width: 1.5 } },
    customdata: S.map((p, i) => [p.size, p.before, p.after, p.t, off[i] ? "skipped — click to correct it" : "click to skip it"]),
    hovertemplate: "step %{customdata[0]:+.2f}<br>level %{customdata[1]:.2f} → %{customdata[2]:.2f}<br>%{customdata[4]}<extra></extra>",
    ...extra,
  };
}

// Light orange band over the data that Apply will move ("between" mode: between paired steps; "after": to the end)
export function stepShapes(S, c, skip, mode, yref, end) {
  const used = S.filter((p) => !skip.includes(stepKey(c, p.t)));
  if (!used.length) return [];
  const band = (x0, x1) => ({ type: "rect", xref: "x", yref: `${yref} domain`, x0, x1, y0: 0, y1: 1, layer: "below", line: { width: 0 }, fillcolor: "rgba(245,158,11,0.09)" });
  if (mode !== "between") return [band(used[0].t, end)];
  const pairs = pairSteps(used), paired = new Set(pairs.flat());
  return [...pairs.map(([i, j]) => band(used[i].t, used[j].t)), ...used.filter((_, k) => !paired.has(k)).map((p) => band(p.t, end))];
}

// Plotly click on a step marker: which column / step was clicked (or null)
export const clickedStep = (ev) => {
  const p = ev?.points?.find((q) => q.data?.meta?.kind === "step");
  return p ? { col: p.data.meta.col, t: p.customdata[3] } : null;
};
