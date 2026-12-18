/* A one-dimensional inverse problem. Two students see the same runs of a hidden curve F; the second also sees its slope there. Each student is the
 * smoothest curve through what it was shown (a Gaussian process with a fixed length scale). Then both are used backwards: given y, Newton steps find x.
 * Slopes.experiment() gives the averages quoted in the post. */
"use strict";
window.Slopes = (() => {
const F = x => x + .074 * Math.sin(11.5 * x + .6) + .012 * Math.sin(24 * x + 2), dF = x => 1 + .851 * Math.cos(11.5 * x + .6) + .288 * Math.cos(24 * x + 2), ELL = .11, COST = 3.3;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const runs = (n, seed) => { const u = rng(seed * 7919 + n); return Array.from({ length: n }, (_, i) => (i + .1 + .8 * u()) / n); };           // one random run in each of n equal parts
function student(X, slopes) {
  const n = X.length, m = slopes ? 2 * n : n, L = new Float64Array(m * m), a = new Float64Array(m), k = (u, v, du, dv) => { const r = (u - v) / ELL, e = Math.exp(-r * r / 2); return !du && !dv ? e : du && dv ? e * (1 - r * r) / ELL ** 2 : (du ? -1 : 1) * e * r / ELL; };
  const pt = i => [X[i % n], i >= n], mean = x => x; for (let i = 0; i < m; i++) { const [u, du] = pt(i); a[i] = du ? dF(u) - 1 : F(u) - mean(u); for (let j = 0; j <= i; j++) { const [v, dv] = pt(j); L[i * m + j] = k(u, v, du, dv) + (i === j ? (du ? 1e-5 / ELL ** 2 : 1e-6) : 0); } }
  for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = L[i * m + j]; for (let q = 0; q < j; q++) s -= L[i * m + q] * L[j * m + q]; L[i * m + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * m + j]; }
  for (let i = 0; i < m; i++) { let s = a[i]; for (let q = 0; q < i; q++) s -= L[i * m + q] * a[q]; a[i] = s / L[i * m + i]; } for (let i = m - 1; i >= 0; i--) { let s = a[i]; for (let q = i + 1; q < m; q++) s -= L[q * m + i] * a[q]; a[i] = s / L[i * m + i]; }
  const at = (x, d) => { let s = d ? 1 : mean(x); for (let i = 0; i < m; i++) { const [v, dv] = pt(i); s += a[i] * k(x, v, d, dv); } return s; }; return { f: x => at(x, false), df: x => at(x, true) };
}
function invert(s, y, x0 = .5) {                                          // damped Newton steps on (f(x) - y)^2
  const path = [x0]; let x = x0, r = s.f(x) - y; for (let it = 0; it < 25; it++) { const J = s.df(x); let d = -r * J / (J * J + 1e-3), ok = false; d = Math.max(-.3, Math.min(.3, d)); for (let q = 0; q < 12; q++) { const z = Math.max(0, Math.min(1, x + d)), rz = s.f(z) - y; if (Math.abs(rz) < Math.abs(r)) { x = z; r = rz; ok = true; break; } d /= 2; } if (!ok) break; path.push(x); if (Math.abs(r) < 1e-5) break; } return path;
}
function grade(n, slopes, sets = 60) { let ev = 0, ex = 0, c = 0; for (let q = 0; q < sets; q++) { const s = student(runs(n, 100 + q), slopes); for (let j = 0; j < 40; j++) { const x = (j + .5) / 40; ev += Math.abs(s.f(x) - F(x)); ex += Math.abs(invert(s, F(x)).at(-1) - x); c++; } } return [ev / c, ex / c]; }
const many = n => Math.round(n * COST); const experiment = () => Object.fromEntries([3, 4, 5, 6, 8].map(n => [n, { values: grade(n, false), slopes: grade(n, true), moreRuns: grade(many(n), false) }]));
function mount(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="cells plot two">${[["val", "Fitted to values"], ["jvp", "Fitted to values and derivatives"]].map(([c, t]) => `<figure><p class="hd"><i class="sw ${c}"></i>${t}</p><canvas tabindex="0" role="slider" aria-label="${t}: drag up or down to change the observed result" aria-valuemin="0" aria-valuemax="100"></canvas><figcaption></figcaption></figure>`).join("")}</div>
  <div class="tv-controls"><fieldset><legend>Runs of the simulator, right side</legend>${[3, 4, 5, 6].map(n => `<button type="button" data-n="${n}">${n}</button>`).join("")}</fieldset><fieldset><legend>The left side gets</legend><button type="button" data-c="0">the same runs</button><button type="button" data-c="1">as much simulator time</button></fieldset><fieldset><legend>Runs at</legend><button type="button" data-do="new">other places</button></fieldset></div><p class="toy-read" aria-live="polite"></p>`;
  const cv = root.querySelectorAll("canvas"), cap = root.querySelectorAll("figcaption"), COL = ["#e76624", "#338ced"]; let n = 5, c = 0, seed = 3, y = F(.75), S, X;
  const pad = () => ({ l: .06, r: .03, t: .04, b: .1 });
  function plot(j) {
    const g = Sprite.size(cv[j], .8), W = cv[j].width, H = cv[j].height, d = W / (cv[j].clientWidth || 1), q = pad(), x = v => W * (q.l + v * (1 - q.l - q.r)), Y = v => H * (1 - q.b - (v + .08) / 1.2 * (1 - q.t - q.b)), s = S[j]; if (!W) return;
    g.fillStyle = "#07080c"; g.fillRect(0, 0, W, H); const curve = (f, col, w, dash = []) => { g.beginPath(); for (let i = 0; i <= 200; i++) g[i ? "lineTo" : "moveTo"](x(i / 200), Y(f(i / 200))); g.strokeStyle = col; g.lineWidth = w * d; g.setLineDash(dash.map(v => v * d)); g.stroke(); g.setLineDash([]); };
    g.save(); g.beginPath(); g.rect(x(0), 0, x(1) - x(0), H); g.clip(); curve(F, "#8b8f9b", 1.5, [5, 5]); curve(s.f, COL[j], 2.5);
    const path = invert(s, y), got = path.at(-1); let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; F(m) < y ? lo = m : hi = m; } const tr = (lo + hi) / 2;
    g.strokeStyle = "#f2b65a"; g.lineWidth = 1.5 * d; g.beginPath(); g.moveTo(x(0), Y(y)); g.lineTo(x(1), Y(y)); g.stroke(); g.restore();
    g.strokeStyle = "#e9e7e1"; g.lineWidth = 1.2 * d; g.beginPath(); path.forEach((v, i) => { const yy = Y(s.f(v)); if (i) { g.lineTo(x(v), Y(s.f(path[i - 1]) + s.df(path[i - 1]) * (v - path[i - 1]))); g.lineTo(x(v), yy); } else g.moveTo(x(v), yy); }); g.stroke(); g.fillStyle = "#e9e7e1"; path.forEach(v => { g.beginPath(); g.arc(x(v), Y(s.f(v)), 2.6 * d, 0, 7); g.fill(); });
    const drop = (v, col, yy, dash) => { g.strokeStyle = col; g.setLineDash(dash); g.beginPath(); g.moveTo(x(v), yy); g.lineTo(x(v), Y(-.08)); g.stroke(); g.setLineDash([]); g.beginPath(); g.fillStyle = col; g.arc(x(v), Y(-.08), 5 * d, 0, 7); g.fill(); }; drop(tr, "#8b8f9b", Y(y), [4 * d, 4 * d]); drop(got, COL[j], Y(s.f(got)), []);
    for (const v of X[j]) { if (j) { const k = dF(v), L = .055 / Math.hypot(1, k); g.strokeStyle = "#fff"; g.lineWidth = 2.5 * d; g.beginPath(); g.moveTo(x(v - L), Y(F(v) - k * L)); g.lineTo(x(v + L), Y(F(v) + k * L)); g.stroke(); } g.beginPath(); g.fillStyle = "#fff"; g.arc(x(v), Y(F(v)), 4 * d, 0, 7); g.fill(); }
    g.fillStyle = "#a5a6a3"; g.font = `${12.5 * d}px system-ui, sans-serif`; g.textAlign = "center"; g.fillText("start, x", x(.5), H - 6 * d); g.textAlign = "left"; g.fillStyle = "#f2b65a"; g.fillText("observed end: drag me", x(.015), Y(y) - 7 * d);
    cap[j].innerHTML = `Recovered start <span class="num">${got.toFixed(2)}</span>, true start <span class="num">${tr.toFixed(2)}</span>`; cv[j].setAttribute("aria-valuenow", Math.round(100 * y));
  }
  const pts = v => v.toFixed(v < .01 ? 4 : 3);
  function text() { const m = X[0].length, a = grade(m, false)[1], b = grade(n, true)[1]; root.querySelector(".toy-read").textContent = `Over many starts and many choices of runs, the average error of the recovered start is ${pts(a)} with ${m} values and ${pts(b)} with ${n} values and slopes. Gray dashes: the true curve. White steps: the way from the middle to the answer, along each student's own slopes.`; }
  function make() { X = [runs(c ? many(n) : n, seed), runs(n, seed)]; S = [student(X[0], false), student(X[1], true)]; plot(0); plot(1); text(); Sprite.pressed(root, "n", n); Sprite.pressed(root, "c", c); }
  const both = () => { plot(0); plot(1); }; cv.forEach(q => { let on = false; const go = e => { const b = q.getBoundingClientRect(), P = pad(); y = Math.max(F(0), Math.min(F(1), (1 - P.b - (e.clientY - b.top) / b.height) / (1 - P.t - P.b) * 1.2 - .08)); both(); }; q.onpointerdown = e => { on = true; q.setPointerCapture(e.pointerId); go(e); }; q.onpointermove = e => { if (on) go(e); }; q.onpointerup = q.onpointercancel = () => { on = false; }; q.onkeydown = e => { const s = { ArrowUp: .02, ArrowDown: -.02 }[e.key]; if (s) { e.preventDefault(); y = Math.max(F(0), Math.min(F(1), y + s)); both(); } }; });
  root.addEventListener("click", e => { const d = (e.target.closest("button") || { dataset: {} }).dataset; if (d.n) n = +d.n; else if (d.c) c = +d.c; else if (d.do) seed++; else return; make(); }); new ResizeObserver(both).observe(cv[0]); make();
}
return { mount, experiment, F, dF, student, invert, grade };
})();
