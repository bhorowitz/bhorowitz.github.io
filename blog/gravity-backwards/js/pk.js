/* Power of each solver relative to a converged run from the same initial conditions at the same cosmology. Data: data/pk.js. */
"use strict";
window.PK = (() => {
const { C, fit, dot } = Kit, S = [["treepm_0.25", "TreePM, softening 0.25", C.b, []], ["pm_mesh2", "Particle mesh, 2× finer mesh", C.a, [5, 4]], ["treepm_0.5", "TreePM, softening 0.5", C.b, [5, 4]], ["pm", "Particle mesh", C.a, []]];
function mount(root, D) {
  root.classList.add("pk"); root.innerHTML = `<canvas aria-label="Power relative to a converged simulation against wavenumber, for four solvers"></canvas><p class="pk-key">${S.map(([n, t, c, d]) => `<span><i style="border-top:3px ${d.length ? "dashed" : "solid"} ${c}"></i>${t} <b data-v="${n}"></b></span>`).join("")}</p>`;
  const cv = root.querySelector("canvas"), ks = D.k; let h = null; const K0 = ks[0], K1 = ks[ks.length - 1];
  function paint() { const [g, w, H] = fit(cv); if (!w) return; const L = 48, R = w - 14, T = 14, B = H - 40, X = k => L + Math.log(k / K0) / Math.log(K1 / K0) * (R - L), Y = v => B - (v - .6) / .5 * (B - T); g.fillStyle = C.bg; g.fillRect(0, 0, w, H);
    g.font = "12px system-ui, sans-serif"; g.lineWidth = 1; for (const v of [.6, .7, .8, .9, 1, 1.1]) { g.strokeStyle = v === 1 ? C.ink : C.grid; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke(); g.fillStyle = C.haze; g.textAlign = "right"; g.fillText(v.toFixed(1), L - 8, Y(v) + 4); } g.textAlign = "center"; for (const k of [.1, .2, .5, 1]) g.fillText(k, X(k), B + 17); g.fillText((w < 480 ? "wavenumber k (h/Mpc)" : "wavenumber k (h/Mpc): large scales left, small scales right"), (L + R) / 2, H - 6); g.textAlign = "left"; g.fillStyle = C.ink; g.fillText("converged simulation", L + 8, Y(1) - 7);
    g.save(); g.beginPath(); g.rect(L, T, R - L, B - T); g.clip(); for (const [n, , c, d] of S) { g.strokeStyle = c; g.lineWidth = 2.2; g.setLineDash(d); g.beginPath(); D.ratio[n].forEach((v, i) => i ? g.lineTo(X(ks[i]), Y(v)) : g.moveTo(X(ks[i]), Y(v))); g.stroke(); } g.restore(); g.setLineDash([]);
    const i = h == null ? ks.reduce((a, k, j) => Math.abs(k - 1) < Math.abs(ks[a] - 1) ? j : a, 0) : h; g.strokeStyle = C.haze; g.beginPath(); g.moveTo(X(ks[i]), T); g.lineTo(X(ks[i]), B); g.stroke(); for (const [n, , c] of S) { const v = D.ratio[n][i]; if (v > .6 && v < 1.1) dot(g, X(ks[i]), Y(v), 4, c); root.querySelector(`[data-v="${n}"]`).textContent = v.toFixed(2); } g.fillStyle = C.ink; g.textAlign = X(ks[i]) > w - 90 ? "right" : "left"; g.fillText(`k = ${ks[i].toFixed(2)}`, X(ks[i]) + (X(ks[i]) > w - 90 ? -7 : 7), B - 8); }
  cv.addEventListener("pointermove", e => { const b = cv.getBoundingClientRect(), k = K0 * Math.exp((e.clientX - b.left - 48) / (b.width - 62) * Math.log(K1 / K0)); h = ks.reduce((a, q, j) => Math.abs(Math.log(q / k)) < Math.abs(Math.log(ks[a] / k)) ? j : a, 0); paint(); }); cv.addEventListener("pointerleave", () => { h = null; paint(); }); new ResizeObserver(paint).observe(root);
}
return { mount };
})();
