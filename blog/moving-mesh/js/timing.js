/* Time per step for the gravity solve on a 1024^3 mesh, FFT against one warm-started multigrid V-cycle (Table 2 of the paper,
 * NERSC Perlmutter A100 GPUs). Two lines, named at their ends, with a hover readout per GPU count. */
"use strict";
window.Timing = (() => {
const GPUS = [4, 8, 16, 32, 64, 128];
const SERIES = [
  { name: "FFT", col: "#6d7280", v: [null, 522.5, 300.7, 180.8, 108.6, 123.3] },
  { name: "Multigrid, one warm V-cycle", col: "#c8601e", v: [655.8, 357.9, 190.8, 110.3, 74.5, 51.7] },
];
function mount(root) {
  if (!root) return;
  const W = 640, Hh = 320, L = 54, R = 190, T = 16, B = 46, x = i => L + i * (W - L - R) / (GPUS.length - 1), y = v => T + (1 - v / 700) * (Hh - T - B);
  let s = `<p class="chart-h">Time per step for the force calculation, 1024³ mesh</p><div style="position:relative"><svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Line chart of milliseconds per step against number of GPUs. Multigrid is below FFT at every GPU count, and FFT does not fit on 4 GPUs.">`;
  for (const v of [0, 200, 400, 600]) s += `<line class="${v ? "ax" : "base"}" x1="${L}" x2="${W - R + 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  s += `<text x="${L - 8}" y="${T - 4}" text-anchor="end">ms</text>`;
  GPUS.forEach((g, i) => s += `<text x="${x(i)}" y="${Hh - B + 20}" text-anchor="middle">${g}</text>`);
  s += `<text x="${(L + W - R) / 2}" y="${Hh - 6}" text-anchor="middle">GPUs</text>`;
  for (const S of SERIES) {
    const pts = S.v.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
    s += `<polyline fill="none" stroke="${S.col}" stroke-width="2" stroke-linejoin="round" points="${pts.map(p => p.join(",")).join(" ")}"/>`;
    for (const [px, py] of pts) s += `<circle cx="${px}" cy="${py}" r="4" fill="${S.col}" stroke="var(--paper)" stroke-width="2"/>`;
    const [lx, ly] = pts[pts.length - 1]; s += `<text class="lab" x="${lx + 10}" y="${ly + 4}" style="fill:var(--ink)">${S.name}</text>`;
  }
  s += `<text x="${x(0) + 6}" y="${y(150)}">FFT: out of</text><text x="${x(0) + 6}" y="${y(150) + 16}">memory</text>`;
  GPUS.forEach((g, i) => s += `<rect data-i="${i}" x="${x(i) - 28}" y="${T}" width="56" height="${Hh - T - B}" fill="transparent"/>`);
  s += `</svg><div class="tip" hidden></div></div>
  <details><summary>Table</summary><table><thead><tr><th>GPUs</th><th>FFT (ms)</th><th>Multigrid (ms)</th><th>Speed-up</th></tr></thead><tbody>${GPUS.map((g, i) => `<tr><td>${g}</td><td>${SERIES[0].v[i] ?? "out of memory"}</td><td>${SERIES[1].v[i]}</td><td>${SERIES[0].v[i] ? (SERIES[0].v[i] / SERIES[1].v[i]).toFixed(2) + "×" : "–"}</td></tr>`).join("")}</tbody></table></details>`;
  root.innerHTML = s;
  const tip = root.querySelector(".tip"), svg = root.querySelector("svg");
  root.querySelectorAll("rect[data-i]").forEach(r => {
    r.onpointerenter = () => { const i = +r.dataset.i, f = SERIES[0].v[i], m = SERIES[1].v[i];
      tip.innerHTML = `<b>${GPUS[i]} GPUs</b><div>FFT <b>${f ?? "out of memory"}${f ? " ms" : ""}</b></div><div>Multigrid <b>${m} ms</b></div>${f ? `<div>Speed-up <b>${(f / m).toFixed(2)}×</b></div>` : ""}`;
      const sc = svg.clientWidth / W; tip.style.left = Math.min(x(i) * sc + 12, svg.clientWidth - 150) + "px"; tip.style.top = "10px"; tip.hidden = false; };
    r.onpointerleave = () => tip.hidden = true;
  });
}
return { mount };
})();
