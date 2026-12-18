/* The two halves of the gradient of a self-gravitating force. L = sum_i lambda_i . F_i with F_i = sum_j f(x_j - x_i), so
 *   dL/dx_k = - sum_j K_kj lambda_k   (k as target)   + sum_j K_kj lambda_j   (k as source)   = sum_j K_kj (lambda_j - lambda_k). */
"use strict";
window.Halves = (() => {
const { C, rng, gauss, fit, arrow, scene, once, visible } = Kit, N = 900, EPS2 = .04 ** 2;
const HTML = `
<div class="hv-panels">
  <figure><div class="wd-view"><canvas data-p="0"></canvas></div><figcaption><b>The incoming gradient</b> $\\mu$, drawn for one particle per small cell</figcaption></figure>
  <figure><div class="wd-view"><canvas data-p="1"></canvas></div><figcaption><b>Target half</b> how the force <em>on</em> a particle changes</figcaption></figure>
  <figure><div class="wd-view"><canvas data-p="2"></canvas></div><figcaption><b>Source half</b> how its pull on all the others changes</figcaption></figure>
  <figure><div class="wd-view"><canvas data-p="3"></canvas></div><figcaption><b>Sum</b> the gradient, drawn to the same scale</figcaption></figure>
</div>
<p class="wd-read"></p>`;
function mount(root) {
  root.classList.add("wd", "tv", "hv"); root.innerHTML = HTML; const $ = s => root.querySelector(s), x = scene(N, 5), r = rng(21);
  const W = Array.from({ length: 12 }, () => { const a = 2 * Math.PI * r(), k = 2 * Math.PI * (.6 + .8 * r()); return [k * Math.cos(a), k * Math.sin(a), 7 * r(), gauss(r), gauss(r)]; }), ell = 1;   // ell: how smooth the incoming gradient is, in box sizes
  const shown = []; { const seen = new Set(); for (let i = 0; i < N; i++) { const c = Math.floor(x[2 * i] * 22) + 22 * Math.floor(x[2 * i + 1] * 22); if (!seen.has(c)) { seen.add(c); shown.push(i); } } }   // one arrow per small cell
  function paint() {
    const lam = new Float64Array(2 * N); for (let i = 0; i < N; i++) for (const [a, b, c, u, v] of W) { const s = Math.cos((a * (x[2 * i] - .5) + b * (x[2 * i + 1] - .5)) / ell + c); lam[2 * i] += u * s; lam[2 * i + 1] += v * s; }
    const q = new Float64Array(2 * N), s = new Float64Array(2 * N);
    for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) { const a = x[2 * j] - x[2 * i], b = x[2 * j + 1] - x[2 * i + 1], R2 = a * a + b * b + EPS2, A = 1 / (R2 * Math.sqrt(R2)), B = -3 * A / R2, kxx = A + B * a * a, kxy = B * a * b, kyy = A + B * b * b;
      const l0 = lam[2 * i], l1 = lam[2 * i + 1], m0 = lam[2 * j], m1 = lam[2 * j + 1]; q[2 * i] -= kxx * l0 + kxy * l1; q[2 * i + 1] -= kxy * l0 + kyy * l1; q[2 * j] -= kxx * m0 + kxy * m1; q[2 * j + 1] -= kxy * m0 + kyy * m1; s[2 * i] += kxx * m0 + kxy * m1; s[2 * i + 1] += kxy * m0 + kyy * m1; s[2 * j] += kxx * l0 + kxy * l1; s[2 * j + 1] += kxy * l0 + kyy * l1; }
    const t = q.map((v, i) => v + s[i]), nrm = v => Math.sqrt(v.reduce((a, b) => a + b * b, 0)), big = v => { const m = []; for (const i of shown) m.push(Math.hypot(v[2 * i], v[2 * i + 1])); m.sort((a, b) => a - b); return m[Math.floor(.9 * m.length)]; };
    const sc = big(q); [[lam, C.ink, big(lam)], [q, C.b, sc], [s, C.hot, sc], [t, C.a, sc]].forEach(([v, col, m], k) => { const [g, w] = fit($(`[data-p="${k}"]`)); g.fillStyle = C.bg; g.fillRect(0, 0, w, w); g.fillStyle = "rgba(233,231,225,.4)"; for (let i = 0; i < N; i++) g.fillRect(x[2 * i] * w - .7, (1 - x[2 * i + 1]) * w - .7, 1.4, 1.4); for (const i of shown) { let a = v[2 * i] / m, b = v[2 * i + 1] / m; const l = Math.hypot(a, b); if (l > 1.6) { a *= 1.6 / l; b *= 1.6 / l; } arrow(g, x[2 * i] * w, (1 - x[2 * i + 1]) * w, a * w * .085, -b * w * .085, col, 1.2); } });
    const R = nrm(q) / nrm(t), cos = q.reduce((a, v, i) => a + v * t[i], 0) / nrm(q) / nrm(t);
    $(".wd-read").innerHTML = `The target half alone is <b>${R < 10 ? R.toFixed(1) : R.toFixed(0)} times</b> as long as the true gradient, and points <b>${(Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI).toFixed(0)}°</b> away from it.`;
  }
  const draw = once(paint); visible(root, () => { draw(); new ResizeObserver(draw).observe(root); });
}
return { mount };
})();
