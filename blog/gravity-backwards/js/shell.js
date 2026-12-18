/* The stochastic backward: one particle's gradient, exact inside r_in, and a shell of whole tree cells kept with probability p and
 * counted 1/p times. Same pair formula as treepm/grad.py: g_k = sum_j K(x_k - x_j) (lambda_j - lambda_k), K the Jacobian of the
 * short-range (erfc-split) force. The cells in the shell have a fixed size, as the roulette level in the code. */
"use strict";
window.Shell = (() => {
const { C, rng, gauss, fit, arrow, dot, erfc, pct, loglog, scene, drag, once, visible } = Kit, N = 2600, RS = .055, RIN = 4 * RS, RCUT = 8 * RS, EPS2 = .004 ** 2, M = 32;
const A = r => { const u = r / (2 * RS); return (erfc(u) + r / (RS * Math.sqrt(Math.PI)) * Math.exp(-u * u)) / Math.pow(r * r + EPS2, 1.5); };
const HTML = `
<div class="wd-view"><canvas class="wd-main" aria-label="Particles around one target. Cells in an outer ring are kept or dropped at random. Drag to move the target."></canvas></div>
<div class="wd-side">
  <div class="tv-sliders"><label><b>Keep probability p <output data-o="p"></output></b><input type="range" data-i="p" min="0" max="5" step="1" value="3"></label></div>
  <div class="pm-time"><button type="button" data-do="draw">Draw once</button><button type="button" data-do="many">Draw 200</button><button type="button" data-do="reset">Clear</button></div>
  <p class="wd-read" aria-live="polite"></p>
  <figure class="pm-chart"><canvas class="wd-scatter"></canvas><figcaption>Each dot is one estimate of this particle's gradient, minus the exact one. White: the average so far. Red: stopping at the inner circle.</figcaption></figure>
  <figure class="pm-chart"><canvas class="wd-chart"></canvas><figcaption>Error of the average so far, relative to the gradient</figcaption></figure>
</div>`;
function mount(root) {
  root.classList.add("wd", "tv"); root.innerHTML = HTML; const $ = s => root.querySelector(s), x = scene(N, 5), r0 = rng(3);
  const lam = new Float64Array(2 * N), W = Array.from({ length: 10 }, () => [gauss(r0) * 5, gauss(r0) * 5, 7 * r0(), gauss(r0), gauss(r0)]); for (let i = 0; i < N; i++) for (const [a, b, c, u, v] of W) { const s = Math.sin(a * x[2 * i] + b * x[2 * i + 1] + c); lam[2 * i] += u * s; lam[2 * i + 1] += v * s; }
  const lamAt = (X, Y) => W.reduce((o, [a, b, c, u, v]) => { const s = Math.sin(a * X + b * Y + c); return [o[0] + u * s, o[1] + v * s]; }, [0, 0]);
  const cells = new Map(); for (let i = 0; i < N; i++) { const k = Math.floor(x[2 * i] * M) + M * Math.floor(x[2 * i + 1] * M); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  let tx = .46, ty = .56, p = .125, seed = 1, parts = null, last = null, draws = [], hist = [], sum = [0, 0];
  function prepare() {                           // contributions: the exact inner part, and one vector per shell cell
    const l0 = lamAt(tx, ty), inner = [0, 0]; let nin = 0, nsh = 0; const shell = [];
    for (const [k, idx] of cells) { const X0 = (k % M) / M, Y0 = Math.floor(k / M) / M, dx = Math.max(X0 - tx, 0, tx - X0 - 1 / M), dy = Math.max(Y0 - ty, 0, ty - Y0 - 1 / M), far = Math.hypot(dx, dy) > RIN, v = [0, 0]; let c = 0;
      for (const i of idx) { const a = x[2 * i] - tx, b = x[2 * i + 1] - ty, r = Math.hypot(a, b); if (r > RCUT || r < 1e-9) continue; c++; const h = 1e-4 * RS + 1e-3 * r, Ar = A(r), dA = (A(r + h) - A(Math.max(1e-9, r - h))) / (h + Math.min(h, r)) / r, u = lam[2 * i] - l0[0], w = lam[2 * i + 1] - l0[1], q = a * u + b * w; v[0] += Ar * u + dA * a * q; v[1] += Ar * w + dA * b * q; }
      if (!c) continue; if (far) { nsh += c; shell.push({ X0, Y0, v, c }); } else { nin += c; inner[0] += v[0]; inner[1] += v[1]; } }
    const full = shell.reduce((o, s) => [o[0] + s.v[0], o[1] + s.v[1]], [...inner]); parts = { inner, shell, full, nin, nsh, G: Math.hypot(...full) }; clear();
  }
  function clear() { draws = []; hist = []; sum = [0, 0]; last = null; }
  function one() { const r = rng(seed++ * 104729 + 17), keep = parts.shell.map(() => r() < p), g = [...parts.inner]; let c = parts.nin; parts.shell.forEach((s, i) => { if (keep[i]) { g[0] += s.v[0] / p; g[1] += s.v[1] / p; c += s.c; } }); last = { keep, c }; const e = [(g[0] - parts.full[0]) / parts.G, (g[1] - parts.full[1]) / parts.G]; draws.push(e); sum[0] += e[0]; sum[1] += e[1]; hist.push([draws.length, Math.hypot(sum[0], sum[1]) / draws.length]); }
  function paint() {
    const [g, w] = fit($(".wd-main")), X = v => v * w, Y = v => (1 - v) * w; g.fillStyle = C.bg; g.fillRect(0, 0, w, w); if (!last) one();
    g.fillStyle = "rgba(91,157,255,.10)"; g.beginPath(); g.arc(X(tx), Y(ty), RIN * w, 0, 7); g.fill();
    parts.shell.forEach((s, i) => { const on = last.keep[i]; g.fillStyle = on ? "rgba(242,182,90,.30)" : "rgba(233,231,225,.035)"; g.fillRect(X(s.X0) + .5, Y(s.Y0 + 1 / M) + .5, w / M - 1, w / M - 1); if (on) { g.strokeStyle = C.hot; g.lineWidth = 1.4; g.strokeRect(X(s.X0) + 1, Y(s.Y0 + 1 / M) + 1, w / M - 2, w / M - 2); } });
    for (let i = 0; i < N; i++) { const d = Math.hypot(x[2 * i] - tx, x[2 * i + 1] - ty); g.fillStyle = d < RIN ? "#9cc3ff" : d < RCUT ? "rgba(233,231,225,.6)" : "rgba(233,231,225,.2)"; g.fillRect(X(x[2 * i]) - .9, Y(x[2 * i + 1]) - .9, 1.8, 1.8); }
    for (const [r, c] of [[RIN, C.b], [RCUT, C.haze]]) { g.strokeStyle = c; g.lineWidth = 1.5; g.setLineDash(r === RCUT ? [5, 5] : []); g.beginPath(); g.arc(X(tx), Y(ty), r * w, 0, 7); g.stroke(); } g.setLineDash([]);
    g.strokeStyle = C.bg; g.lineWidth = 2; dot(g, X(tx), Y(ty), 6, C.ink); g.beginPath(); g.arc(X(tx), Y(ty), 7, 0, 7); g.stroke();
    const tr = [(parts.inner[0] - parts.full[0]) / parts.G, (parts.inner[1] - parts.full[1]) / parts.G], bias = Math.hypot(...tr);
    { const [g, w, h] = fit($(".wd-scatter")); g.fillStyle = C.bg; g.fillRect(0, 0, w, h); const sd = Math.sqrt(parts.shell.reduce((a, s) => a + (s.v[0] ** 2 + s.v[1] ** 2) * (1 / p - 1), 0)) / parts.G, m = Math.max(bias * 1.5, sd * 1.9, 1e-6), s = h / 2 - 4, cx = w / 2, cy = h / 2; g.strokeStyle = C.edge; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke();
      g.globalAlpha = .6; for (const e of draws.slice(-1500)) dot(g, cx + e[0] / m * s, cy - e[1] / m * s, 2, C.hot); g.globalAlpha = 1; dot(g, cx + tr[0] / m * s, cy - tr[1] / m * s, 5, C.a); dot(g, cx + sum[0] / draws.length / m * s, cy - sum[1] / draws.length / m * s, 4.5, C.ink); g.fillStyle = C.haze; g.font = "11px system-ui, sans-serif"; g.fillText("±" + pct(m), 6, h - 7); }
    const top = 10 ** Math.ceil(Math.log10(Math.max(bias, ...hist.slice(0, 5).map(d => d[1])) * 1.2)); loglog($(".wd-chart"), { x: [1, 1000], y: [top / 1e4, top], xlabel: "draws averaged", ylabel: "", series: [{ pts: [[1, bias], [1000, bias]], color: C.a, dash: [5, 4], name: "stop at the inner circle", dx: -4 }, { pts: hist.filter(d => d[0] <= 1000), color: C.hot, name: "", lw: 2 }] });
    const c = last.c; $(".wd-read").innerHTML = `Exact out to the dashed circle: <b>${parts.nin + parts.nsh}</b> pairs. Stopping at the inner circle: <b>${parts.nin}</b> pairs, always off by <b>${pct(bias)}</b>. This draw: <b>${c}</b> pairs. Average of <b>${draws.length}</b> draw${draws.length > 1 ? "s" : ""}: off by <b>${pct(hist[hist.length - 1][1])}</b>.`;
    $('[data-o="p"]').textContent = p === 1 ? "1" : "1/" + Math.round(1 / p);
  }
  const draw = once(paint);
  $('[data-i="p"]').oninput = e => { p = 2 ** -e.target.value; clear(); draw(); }; $('[data-do="draw"]').onclick = () => { one(); draw(); }; $('[data-do="reset"]').onclick = () => { clear(); draw(); };
  $('[data-do="many"]').onclick = () => { let k = 0; const go = () => { for (let i = 0; i < 8 && k < 200; i++, k++) one(); paint(); if (k < 200) requestAnimationFrame(go); }; go(); };
  drag($(".wd-main"), (a, b) => { tx = a; ty = b; prepare(); draw(); }); visible(root, () => { prepare(); draw(); new ResizeObserver(draw).observe(root); });
}
return { mount };
})();
