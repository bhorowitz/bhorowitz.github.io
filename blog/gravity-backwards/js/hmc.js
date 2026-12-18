/* The closing animation: posterior samples of two forward models given the same data, next to the triangle plot they build up.
 * Data: data/hmc.js (chains, contours and per-frame numbers) and media/hmc_*.webp (one tile per frame), from scripts/blog/build_hmc.py. */
"use strict";
window.HMC = (() => {
const { C, fit, dot, visible } = Kit, SEC = .95;
const HTML = `
<div class="hm-stage">
  <div class="hm-fields">
    <p class="hm-h"></p><p class="hm-h">Truth</p><p class="hm-h"><i style="background:${C.a}"></i>Particle mesh</p><p class="hm-h"><i style="background:${C.b}"></i>TreePM</p>
    <p class="hm-v">Initial conditions</p><div class="wd-view"><canvas data-f="t_ic"></canvas></div><div class="wd-view"><canvas data-f="pm_ic"></canvas></div><div class="wd-view"><canvas data-f="tree_ic"></canvas></div>
    <p class="hm-v">Matter today</p><div class="wd-view"><canvas data-f="t_z0"></canvas></div><div class="wd-view"><canvas data-f="pm_z0"></canvas></div><div class="wd-view"><canvas data-f="tree_z0"></canvas></div>
    <p class="hm-v hm-e"></p><p class="hm-n">Ω<sub>m</sub> 0.300<br>σ<sub>8</sub> 0.800</p><p class="hm-n" data-n="pm"></p><p class="hm-n" data-n="tree"></p>
  </div>
  <div class="hm-tri"><canvas aria-label="Triangle plot of Omega_m and sigma_8 for both models, filling up as the animation plays."></canvas></div>
</div>
<div class="tv-controls"><div class="tv-time"><button type="button" data-do="play">Play</button><label><b>Posterior sample <output></output></b><input type="range" min="0" step="1"></label></div>
<fieldset><legend>Also show</legend><button type="button" data-do="soft" aria-pressed="false"><i style="background:#b58cff"></i>TreePM with a softer force (0.5 cells)</button><button type="button" data-do="prior" aria-pressed="false"><i style="background:${C.haze}"></i>Prior</button></fieldset></div>`;
function mount(root, D) {
  root.classList.add("tv", "hm"); root.innerHTML = HTML; const $ = s => root.querySelector(s), K = D.frames, img = {}; let k = 0, f = 1, playing = false, soft = false, prior = false, t0 = 0;
  $("input").max = K - 1;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, LIM = D.lim, COL = { pm: C.a, tree: C.b, soft: "#b58cff" };
  for (const n of ["truth", "pm_ic", "pm_z0", "tree_ic", "tree_z0"]) { const i = new Image(); i.onload = () => { img[n] = i; paint(); }; i.src = `media/hmc_${n}.webp`; }
  function tile(g, w, n, j, a) { const i = img[n]; if (!i) return; const s = i.width / D.cols; g.globalAlpha = a; g.drawImage(i, (j % D.cols) * s, Math.floor(j / D.cols) * s, s, s, 0, 0, w, w); g.globalAlpha = 1; }
  function fields() { for (const c of root.querySelectorAll("[data-f]")) { const [g, w] = fit(c), n = c.dataset.f; g.imageSmoothingQuality = "high"; if (n[0] === "t" && n[1] === "_") { const i = img.truth; if (i) g.drawImage(i, n === "t_ic" ? 0 : i.width / 2, 0, i.width / 2, i.height, 0, 0, w, w); continue; } if (k && f < 1) tile(g, w, n, k - 1, 1); tile(g, w, n, k, k ? f : 1); }
    for (const a of ["pm", "tree"]) $(`[data-n="${a}"]`).innerHTML = `Ω<sub>m</sub> ${D[a].theta[k][0].toFixed(3)}<br>σ<sub>8</sub> ${D[a].theta[k][1].toFixed(3)}`; }
  function triangle() {
    const [g, w, h] = fit($(".hm-tri canvas")); if (!w) return; const L = 46, B = h - 42, T = 8, R = w - 10, gap = 8, sx = (R - L - gap) * .64, sy = (B - T - gap) * .64, x0 = L, x1 = L + sx, y0 = B, y1 = B - sy, X = v => x0 + (v - LIM[0][0]) / (LIM[0][1] - LIM[0][0]) * sx, Y = v => y0 - (v - LIM[1][0]) / (LIM[1][1] - LIM[1][0]) * sy;
    const mx = x1 + gap, mw = R - mx, my = y1 - gap, mh = my - T, p = (k + f) / K, arms = [...(soft ? ["soft"] : []), "pm", "tree"];
    g.strokeStyle = C.edge; g.lineWidth = 1; g.strokeRect(x0 + .5, y1 + .5, sx, sy); g.beginPath(); g.moveTo(x0, my + .5); g.lineTo(x1, my + .5); g.moveTo(mx + .5, y1); g.lineTo(mx + .5, y0); g.stroke(); g.font = "12px system-ui, sans-serif"; g.fillStyle = C.haze; g.textAlign = "center"; for (const v of [.2, .3, .4, .5, .6]) { g.fillText(v.toFixed(1), X(v), y0 + 17); } g.textAlign = "right"; for (const v of [.75, .8, .85, .9]) g.fillText(v.toFixed(2), x0 - 6, Y(v) + 4);
    g.fillStyle = C.ink; g.font = "14px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("matter density Ωₘ", (x0 + x1) / 2, h - 6); g.save(); g.translate(11, (y0 + y1) / 2); g.rotate(-Math.PI / 2); g.fillText("clumpiness σ₈", 0, 0); g.restore();
    g.save(); g.beginPath(); g.rect(x0, y1, sx, sy); g.clip();
    if (prior) { g.strokeStyle = C.haze; g.setLineDash([3, 4]); for (const s of [1.52, 2.45]) { g.beginPath(); g.ellipse(X(.3), Y(.8), s * .05 / (LIM[0][1] - LIM[0][0]) * sx, s * .08 / (LIM[1][1] - LIM[1][0]) * sy, 0, 0, 7); g.stroke(); } g.setLineDash([]); }
    for (const a of arms) { const A = D[a], n = Math.floor(A.chain.length * p); g.fillStyle = COL[a]; g.globalAlpha = a === "soft" ? .25 : .38; for (let i = 0; i < n; i++) g.fillRect(X(A.chain[i][0]) - 1, Y(A.chain[i][1]) - 1, 2, 2); g.globalAlpha = 1;
      A.contours.forEach((ps, l) => { g.strokeStyle = COL[a]; g.lineWidth = l ? 2.2 : 1.4; g.globalAlpha = .25 + .75 * p; for (const c of ps) { g.beginPath(); c.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); g.stroke(); } g.globalAlpha = 1; }); }
    g.restore(); g.setLineDash([4, 4]); g.strokeStyle = C.ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(.3), T); g.lineTo(X(.3), y0); g.moveTo(x0, Y(.8)); g.lineTo(R, Y(.8)); g.stroke(); g.setLineDash([]);
    { g.fillStyle = C.ink; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(X(.3) + r * Math.cos(a), Y(.8) + r * Math.sin(a)); } g.fill(); }
    for (const a of arms) { const A = D[a], n = Math.max(1, Math.floor(A.chain.length * p)); for (const d of [0, 1]) { const nb = 44, H = new Float64Array(nb), lo = LIM[d][0], hi = LIM[d][1]; for (let i = 0; i < n; i++) { const b = Math.floor((A.chain[i][d] - lo) / (hi - lo) * nb); if (b >= 0 && b < nb) H[b]++; } const S = H.map((v, i) => (H[Math.max(0, i - 1)] + 2 * v + H[Math.min(nb - 1, i + 1)]) / 4), m = Math.max(...S) * 1.06; const P = []; for (let i = 0; i < nb; i++) { const c = lo + (i + .5) / nb * (hi - lo); P.push(d ? [mx + S[i] / m * mw, Y(c)] : [X(c), my - S[i] / m * mh]); }
      g.fillStyle = g.strokeStyle = COL[a]; g.lineWidth = 2; g.beginPath(); P.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke(); g.globalAlpha = .18; g.lineTo(...(d ? [mx, P[nb - 1][1]] : [P[nb - 1][0], my])); g.lineTo(...(d ? [mx, P[0][1]] : [P[0][0], my])); g.fill(); g.globalAlpha = 1; } }
    for (const a of ["pm", "tree"]) { const q = D[a].theta[k], o = D[a].theta[Math.max(0, k - 1)], x = X(o[0] + (q[0] - o[0]) * f), y = Y(o[1] + (q[1] - o[1]) * f); dot(g, x, y, 8, C.bg); dot(g, x, y, 6.5, COL[a]); g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.stroke(); }
    g.textAlign = "left"; g.font = "12px system-ui, sans-serif"; let y = T + 14; for (const [n, c] of [["★ truth", null], ["particle mesh", C.a], ["TreePM", C.b], ...(soft ? [["TreePM, softer", COL.soft]] : []), ...(prior ? [["prior", C.haze]] : [])]) { if (c) { g.fillStyle = c; g.fillRect(mx + 4, y - 9, 10, 10); } g.fillStyle = C.ink; g.fillText(n, mx + (c ? 20 : 2), y); y += 18; }
  }
  function paint() { fields(); triangle(); $("output").textContent = `${k + 1} of ${K}`; $("input").value = k; $('[data-do="play"]').textContent = playing ? "Pause" : k === K - 1 ? "Replay" : "Play"; }
  function loop(t) { if (!playing) return; const e = (t - t0) / 1000 / SEC; if (e >= 1) { if (k === K - 1) { playing = false; f = 1; paint(); return; } k++; t0 = t; f = 0; } else f = k ? Math.min(1, e / .45) : 1; paint(); requestAnimationFrame(loop); }
  function play() { if (k === K - 1) k = 0; playing = true; t0 = performance.now(); f = k ? 0 : 1; requestAnimationFrame(loop); }
  $('[data-do="play"]').onclick = () => { if (playing) { playing = false; f = 1; paint(); } else play(); }; $("input").oninput = e => { playing = false; k = +e.target.value; f = 1; paint(); };
  $('[data-do="soft"]').onclick = e => { soft = !soft; e.currentTarget.setAttribute("aria-pressed", soft); paint(); }; $('[data-do="prior"]').onclick = e => { prior = !prior; e.currentTarget.setAttribute("aria-pressed", prior); paint(); };
  new ResizeObserver(() => paint()).observe(root); if (still) { k = K - 1; paint(); } else new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); play(); } }, { threshold: .45 }).observe($(".hm-stage"));
}
return { mount };
})();
