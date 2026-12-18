/* Gravity run forward, the gradient run backward, and the initial conditions improved, in the browser.
 * 2D gravity (force 1/r) in a disk with a uniform neutralizing background, so a cold lattice is at rest and small ripples grow as
 * exp(w t), w^2 = 2G. Unknowns: the ripple s of every particle; x(0) = q + s, v(0) = w s (the growing mode). Kick-drift-kick, every
 * pair summed. The backward pass is the exact reverse of those steps; its only costly part is the pair sum
 *   (J^T mu)_k = sum_j m K_kj (mu_j - mu_k) + G mu_k.   Loss: the energy distance between the particles and the target points. */
"use strict";
window.Adjoint = (() => {
const { C, rng, fit, arrow, dot, loglog, once, visible } = Kit, G = 4, OM = Math.sqrt(2 * G), STEPS = 24, DT = 1 / STEPS, EPS2 = .05 ** 2, RIN2 = .3 ** 2, P = 1 / 8;
const q = []; { const h = .083; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) { const X = (i + (j & 1) * .5) * h, Y = j * h * .866; if (X * X + Y * Y < 1) q.push(X, Y); } } const N = q.length / 2, MASS = 1 / N;
function accel(x, f) { f.fill(0); for (let i = 0; i < N; i++) { const a = x[2 * i], b = x[2 * i + 1]; let fx = G * a, fy = G * b; for (let j = 0; j < i; j++) { const u = x[2 * j] - a, v = x[2 * j + 1] - b, w = G * MASS / (u * u + v * v + EPS2); fx += w * u; fy += w * v; f[2 * j] -= w * u; f[2 * j + 1] -= w * v; } f[2 * i] += fx; f[2 * i + 1] += fy; } }
function jt(x, mu, out, mode, r) {               // J(x)^T mu; "half" keeps only the target term, "sto" samples the far pairs
  out.fill(0); const half = mode === "half", sto = mode === "sto";
  for (let i = 0; i < N; i++) { const a = x[2 * i], b = x[2 * i + 1], m0 = mu[2 * i], m1 = mu[2 * i + 1]; let g0 = G * m0, g1 = G * m1;
    for (let j = 0; j < i; j++) { const u = x[2 * j] - a, v = x[2 * j + 1] - b, r2 = u * u + v * v; let w = G * MASS; if (sto && r2 > RIN2) { if (r() > P) continue; w /= P; } const A = w / (r2 + EPS2), B = -2 * A / (r2 + EPS2);
      if (half) { let d = u * m0 + v * m1; g0 -= A * m0 + B * u * d; g1 -= A * m1 + B * v * d; d = u * mu[2 * j] + v * mu[2 * j + 1]; out[2 * j] -= A * mu[2 * j] + B * u * d; out[2 * j + 1] -= A * mu[2 * j + 1] + B * v * d; }
      else { const p0 = mu[2 * j] - m0, p1 = mu[2 * j + 1] - m1, d = u * p0 + v * p1, t0 = A * p0 + B * u * d, t1 = A * p1 + B * v * d; g0 += t0; g1 += t1; out[2 * j] -= t0; out[2 * j + 1] -= t1; } }
    out[2 * i] += g0; out[2 * i + 1] += g1; }
}
function forward(s) { const x = new Float64Array(2 * N), v = new Float64Array(2 * N), f = new Float64Array(2 * N), X = []; for (let i = 0; i < 2 * N; i++) { x[i] = q[i] + s[i]; v[i] = OM * s[i]; } accel(x, f); X.push(x.slice()); for (let n = 0; n < STEPS; n++) { for (let i = 0; i < 2 * N; i++) { v[i] += .5 * DT * f[i]; x[i] += DT * v[i]; } accel(x, f); for (let i = 0; i < 2 * N; i++) v[i] += .5 * DT * f[i]; X.push(x.slice()); } return X; }
function loss(x, t, g) {                         // energy distance and its gradient
  let L = 0; g.fill(0); const M = t.length / 2, a = 2 / (N * M), b = 1 / (N * N);
  for (let i = 0; i < N; i++) { const X = x[2 * i], Y = x[2 * i + 1]; for (let j = 0; j < M; j++) { const u = X - t[2 * j], v = Y - t[2 * j + 1], r = Math.sqrt(u * u + v * v + 1e-4); L += a * r; g[2 * i] += a * u / r; g[2 * i + 1] += a * v / r; }
    for (let j = 0; j < i; j++) { const u = X - x[2 * j], v = Y - x[2 * j + 1], r = Math.sqrt(u * u + v * v + 1e-4); L -= 2 * b * r; const c = 2 * b / r; g[2 * i] -= c * u; g[2 * i + 1] -= c * v; g[2 * j] += c * u; g[2 * j + 1] += c * v; } }
  return L;
}
const self = t => { let s = 0; const M = t.length / 2; for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) s += Math.sqrt((t[2 * i] - t[2 * j]) ** 2 + (t[2 * i + 1] - t[2 * j + 1]) ** 2 + 1e-4); return s / (M * M); };
function backward(X, t, mode, r) { const lx = new Float64Array(2 * N), lv = new Float64Array(2 * N), h = new Float64Array(2 * N), Lx = Array(STEPS + 1), L = loss(X[STEPS], t, lx); Lx[STEPS] = lx.slice(); for (let n = STEPS; n > 0; n--) { jt(X[n], lv, h, mode, r); for (let i = 0; i < 2 * N; i++) { lx[i] += .5 * DT * h[i]; lv[i] += DT * lx[i]; } jt(X[n - 1], lv, h, mode, r); for (let i = 0; i < 2 * N; i++) lx[i] += .5 * DT * h[i]; Lx[n - 1] = lx.slice(); } const g = new Float64Array(2 * N); for (let i = 0; i < 2 * N; i++) g[i] = lx[i] + OM * lv[i]; return { L, Lx, g }; }

const line = (pts, w, r, t) => { const n = pts.length - 1, u = t * n, k = Math.min(n - 1, Math.floor(u)), f = u - k; return [pts[k][0] + f * (pts[k + 1][0] - pts[k][0]) + w * (r() - .5), pts[k][1] + f * (pts[k + 1][1] - pts[k][1]) + w * (r() - .5)]; };
const SHAPES = {
  "Ring": (u, r) => { const a = 2 * Math.PI * u, R = .68 + .07 * (r() - .5); return [R * Math.cos(a), R * Math.sin(a)]; },
  "Nabla": (u, r) => line([[0, -.62], [-.72, .56], [.72, .56], [0, -.62]], .07, r, u),
  "Spiral": (u, r) => { const k = u < .5 ? 0 : 1, t = (u * 2) % 1, a = Math.PI * k + .4 + 3.6 * t, R = .1 + .72 * t; return [R * Math.cos(a) + .06 * (r() - .5), R * Math.sin(a) + .06 * (r() - .5)]; },
  "Cosmic web": (u, r) => { const H = [[-.5, .42, .1], [.45, .5, .07], [.1, -.5, .09], [-.62, -.35, .05], [.72, -.18, .05]], E = [[0, 1], [0, 2], [1, 2], [0, 3], [1, 4], [2, 4], [2, 3]]; if (r() < .45) { const h = H[Math.floor(r() ** 1.4 * 5)], a = 7 * r(), R = h[2] * Math.sqrt(r()); return [h[0] + R * Math.cos(a), h[1] + R * Math.sin(a)]; } const e = E[Math.floor(u * 7) % 7]; return line([H[e[0]], H[e[1]]], .05, r, r()); },
};
const HTML = `
<div class="wd-view"><canvas class="wd-main" aria-label="A disk of particles collapsing toward a target shape, with arrows for the gradient."></canvas></div>
<div class="wd-side">
  <fieldset><legend>Target</legend>${Object.keys(SHAPES).map(k => `<button type="button" data-s="${k}">${k === "Nabla" ? "∇" : k}</button>`).join("")}</fieldset>
  <fieldset><legend>Gradient</legend><button type="button" data-m="full">Full</button><button type="button" data-m="sto">Stochastic</button><button type="button" data-m="half">Target half only</button></fieldset>
  <div class="pm-time"><button type="button" data-do="run">Optimize</button><button type="button" data-do="slow">One iteration, slowly</button><button type="button" data-do="reset">Start over</button></div>
  <div class="tv-sliders"><label class="hv-l"><b>Time <output></output></b><input type="range" min="0" max="${STEPS}" step="1" value="${STEPS}"></label></div>
  <p class="wd-read" aria-live="polite"></p>
  <figure class="pm-chart"><canvas class="wd-chart"></canvas><figcaption>Mismatch with the target after each iteration</figcaption></figure>
</div>`;
const COL = { full: C.b, sto: C.hot, half: C.a }, NAME = { full: "full", sto: "stochastic", half: "target half" };
function mount(root) {
  root.classList.add("wd", "tv"); root.innerHTML = HTML; const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  let shape = "Nabla", mode = "full", t, base, s, m1, m2, it, X, back = null, k = STEPS, show = false, running = false, slow = 0, hist = {}, r = rng(1);
  function target() { const a = rng(8), M = N; t = new Float64Array(2 * M); for (let i = 0; i < M; i++) { const p = SHAPES[shape]((i + .5) / M, a); t[2 * i] = p[0]; t[2 * i + 1] = p[1]; } base = self(t); }
  function reset(keep) { running = false; slow++; s = new Float64Array(2 * N); const a = rng(4); for (let i = 0; i < 2 * N; i++) s[i] = .002 * (a() - .5); m1 = new Float64Array(2 * N); m2 = new Float64Array(2 * N); it = 0; r = rng(77); back = null; show = false; k = STEPS; if (!keep) hist = {}; hist[mode] = []; X = forward(s); evaluate(); draw(); }
  function evaluate() { back = backward(X, t, mode, r); back.L -= base; hist[mode][it] = [it + 1, back.L]; }
  function update() { it++; const lr = .004 * Math.min(1, it / 5) * (it > 80 ? Math.max(.15, 1 - (it - 80) / 120) : 1); for (let i = 0; i < 2 * N; i++) { const g = back.g[i]; m1[i] = .85 * m1[i] + .15 * g; m2[i] = .99 * m2[i] + .01 * g * g; s[i] -= lr * (m1[i] / (1 - .85 ** it)) / (Math.sqrt(m2[i] / (1 - .99 ** it)) + 1e-12); } X = forward(s); evaluate(); }
  function paint() {
    const [g, w] = fit($(".wd-main")), z = w / 2.5, XX = v => w / 2 + v * z, YY = v => w / 2 - v * z, x = X[k]; g.fillStyle = C.bg; g.fillRect(0, 0, w, w);
    g.fillStyle = "rgba(91,157,255,.28)"; for (let i = 0; i < t.length / 2; i++) { g.beginPath(); g.arc(XX(t[2 * i]), YY(t[2 * i + 1]), w * .008, 0, 7); g.fill(); }
    for (let i = 0; i < N; i++) dot(g, XX(x[2 * i]), YY(x[2 * i + 1]), Math.max(1.3, w * .0032), C.ink); let mag = 0;
    if (show && back) { const l = back.Lx[k], a = []; for (let i = 0; i < N; i++) a.push(Math.hypot(l[2 * i], l[2 * i + 1])); mag = Math.sqrt(a.reduce((p, v) => p + v * v, 0)); const top = a.slice().sort((p, v) => p - v)[Math.floor(.95 * N)] || 1; for (let i = 0; i < N; i++) { const c = Math.min(1.5, a[i] / top) / (a[i] || 1) * w * .05; arrow(g, XX(x[2 * i]), YY(x[2 * i + 1]), -l[2 * i] * c, l[2 * i + 1] * c, C.hot, 1.3); } }
    g.font = "13px system-ui, sans-serif"; g.fillStyle = C.haze; g.fillText(k === 0 ? "t = 0, the initial conditions" : k === STEPS ? "t = 1, today" : `t = ${(k / STEPS).toFixed(2)}`, 12, 22); if (show) { g.fillStyle = C.hot; g.fillText("gradient, backwards in time: which way to push", 12, 41); }
    $("output").textContent = (k / STEPS).toFixed(2); $("input").value = k; $('[data-do="run"]').textContent = running ? "Pause" : "Optimize";
    $(".wd-read").innerHTML = `Iteration <b>${it}</b>, mismatch <b>${back.L.toExponential(1).replace("e-", " × 10<sup>−").replace("e+", " × 10<sup>")}</sup></b>.${mag ? ` Length of the gradient here: <b>${mag.toPrecision(2)}</b>.` : ""}`;
    const n = Math.max(100, ...Object.values(hist).map(h => h.length)); loglog($(".wd-chart"), { x: [1, n > 100 ? 1000 : 100], y: [1e-5, 1], xlabel: "iteration", ylabel: "", series: Object.entries(hist).filter(h => h[1].length).map(([m, h]) => ({ pts: h, color: COL[m], lw: m === mode ? 2.4 : 1.6 })) });
    const g2 = $(".wd-chart").getContext("2d"); g2.font = "11px system-ui, sans-serif"; let y = $(".wd-chart").clientHeight - 43 - 15 * (Object.keys(hist).length - 1); for (const m of Object.keys(hist)) { g2.fillStyle = COL[m]; g2.fillRect(52, y - 4, 14, 3); g2.fillStyle = C.ink; g2.fillText(NAME[m], 72, y); y += 15; }
  }
  const draw = once(paint), mark = () => { $$("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === mode)); $$("[data-s]").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === shape)); };
  function loop() { if (!running) return; if (it >= 250) { running = false; paint(); return; } update(); paint(); setTimeout(() => requestAnimationFrame(loop), 0); }
  function slowly() { running = false; const me = ++slow; show = false; k = 0; const wait = f => setTimeout(() => { if (me === slow) f(); }, 55);
    const fwd = () => { paint(); if (k < STEPS) { k++; wait(fwd); } else setTimeout(() => { if (me === slow) { show = true; bwd(); } }, 350); }, bwd = () => { paint(); if (k > 0) { k--; wait(bwd); } else setTimeout(() => { if (me === slow) { update(); show = false; k = 0; again(); } }, 500); }, again = () => { paint(); if (k < STEPS) { k++; wait(again); } }; fwd(); }
  $$("[data-s]").forEach(b => b.onclick = () => { shape = b.dataset.s; mark(); target(); reset(); }); $$("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; mark(); reset(true); });
  $('[data-do="run"]').onclick = () => { slow++; if (it >= 250) reset(true); running = !running; show = false; k = STEPS; paint(); loop(); }; $('[data-do="slow"]').onclick = slowly; $('[data-do="reset"]').onclick = () => reset();
  $("input").oninput = e => { running = false; slow++; k = +e.target.value; draw(); }; mark();
  visible(root, () => { target(); reset(); new ResizeObserver(draw).observe(root); });
}
return { mount, _t: { forward, backward, N } };
})();
