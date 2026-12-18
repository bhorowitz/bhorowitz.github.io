/* One sightline, two kinds of data: a toy maximum a posteriori fit that runs in the browser.
   Hidden white noise s -> smooth Gaussian field -> lognormal density (a stand-in for gravity)
   -> Lyman-alpha flux F = exp(-A rho^beta) and galaxy counts with mean nbar rho^b.
   The fit minimises  1/2 |s|^2  +  1/2 sum w (F - d)^2 / sigma^2  +  sum (lambda - n ln lambda)  with Adam. */
"use strict";
const Sightline = (() => {
const N = 200, W = 3, SIG2 = 1.3, A = 0.3, BETA = 1.6, NBAR = 0.08, BIAS = 2;
const STEPS = 2000, PER_FRAME = 20, LR = 0.05;
const R = Math.ceil(4 * W), KER = [];
{ let ss = 0; for (let j = -R; j <= R; j++) { const k = Math.exp(-j * j / (2 * W * W)); KER.push(k); ss += k * k; } const c = Math.sqrt(SIG2 / ss); for (let j = 0; j < KER.length; j++) KER[j] *= c; }

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
function poisson(r, lam) { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }
// periodic convolution with the symmetric kernel; it is its own adjoint
function conv(x) { const y = new Float64Array(N); for (let i = 0; i < N; i++) { let a = 0; for (let j = -R; j <= R; j++) a += KER[j + R] * x[(i + j + N) % N]; y[i] = a; } return y; }
function forward(s) {
  const dl = conv(s), rho = new Float64Array(N), F = new Float64Array(N), lam = new Float64Array(N);
  for (let i = 0; i < N; i++) { rho[i] = Math.exp(dl[i] - SIG2 / 2); F[i] = Math.exp(-A * rho[i] ** BETA); lam[i] = NBAR * rho[i] ** BIAS; }
  return { dl, rho, F, lam };
}
function universe(seed) {
  const r = rng(seed * 7919 + 13), s = Float64Array.from({ length: N }, () => normal(r)), t = forward(s);
  const n = Int32Array.from(t.lam, l => poisson(r, l)), e = Float64Array.from({ length: N }, () => normal(r));
  let c = 40, best = -1;                                    // the interloper goes into the emptiest stretch away from the ends
  for (let i = 40; i < N - 40; i++) { let a = 0; for (let j = -4; j <= 4; j++) a += t.F[i + j]; if (a > best) { best = a; c = i; } }
  return { s, ...t, n, e, c };
}
function corr(a, b) { let ma = 0, mb = 0; for (let i = 0; i < N; i++) { ma += a[i]; mb += b[i]; } ma /= N; mb /= N; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < N; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; } return ab / Math.sqrt(aa * bb); }

function mount(root) {
  root.classList.add("toy", "tv", "sl");
  root.innerHTML = `<canvas class="sl-gl" role="img" aria-label="Two panels along one line of sight. Top: noisy transmitted flux and the model fitted to it. Bottom: the true density, the fitted density, and the galaxies found along the line."></canvas>
  <div class="tv-controls">
    <fieldset><legend>Data used in the fit</legend><button type="button" data-k="spec">Spectrum</button><button type="button" data-k="gal">Galaxies</button></fieldset>
    <fieldset><legend>Prior</legend><button type="button" data-p="1">On</button><button type="button" data-p="0">Off</button></fieldset>
    <div class="tv-sliders"><label><b>Spectrum S/N <output></output></b><input type="range" min="1" max="15" step="0.5" value="3" aria-label="Signal-to-noise ratio per pixel"></label></div>
    <fieldset><legend>Run</legend><button type="button" data-do="new">New universe</button><button type="button" data-do="again">Fit again</button></fieldset>
  </div><p class="toy-read" aria-live="polite"></p>`;
  const $ = s => root.querySelector(s), cv = $("canvas"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = { spec: true, gal: true, prior: true, snr: 3, seed: 13 };
  let u, d, w, s, m1, m2, t = 0, cur, raf = 0, seen = false;

  function data() {
    const sig = 1 / st.snr; d = new Float64Array(N); w = new Float64Array(N).fill(1);
    for (let i = 0; i < N; i++) { d[i] = u.F[i] + sig * u.e[i]; d[i] *= 1 - 0.9 * Math.exp(-((i - u.c) ** 2) / (2 * 1.6 * 1.6)); if (Math.abs(i - u.c) <= 6) w[i] = 0; }   // an interloper line, always masked
  }
  function restart() { data(); s = new Float64Array(N); m1 = new Float64Array(N); m2 = new Float64Array(N); t = 0; cur = forward(s); $(".toy-read").textContent = ""; go(); }
  function step() {
    const m = forward(s), g0 = new Float64Array(N), iv = st.snr * st.snr;
    for (let i = 0; i < N; i++) {
      if (st.spec) g0[i] -= (m.F[i] - d[i]) * w[i] * iv * m.F[i] * A * BETA * m.rho[i] ** BETA;
      if (st.gal) g0[i] += BIAS * (m.lam[i] - u.n[i]);
    }
    const g = conv(g0); t++;
    for (let i = 0; i < N; i++) {
      if (st.prior) g[i] += s[i];
      m1[i] = 0.9 * m1[i] + 0.1 * g[i]; m2[i] = 0.999 * m2[i] + 0.001 * g[i] * g[i];
      s[i] -= LR * (m1[i] / (1 - 0.9 ** t)) / (Math.sqrt(m2[i] / (1 - 0.999 ** t)) + 1e-8);
    }
  }
  function stats() {
    let chi = 0, nw = 0; for (let i = 0; i < N; i++) { chi += w[i] * ((cur.F[i] - d[i]) * st.snr) ** 2; nw += w[i]; }
    return { r: corr(cur.dl, u.dl), chi: chi / nw };
  }
  function tick() {
    raf = 0; for (let k = 0; k < PER_FRAME && t < STEPS; k++) step(); cur = forward(s); draw();
    if (t < STEPS) { if (seen) raf = requestAnimationFrame(tick); } else report();
  }
  function go() { cancelAnimationFrame(raf); raf = 0; if (still) { while (t < STEPS) step(); cur = forward(s); draw(); report(); } else if (seen) raf = requestAnimationFrame(tick); else draw(); }
  function report() {
    const { r, chi } = stats(); let msg = `Fitted for ${STEPS} steps. The correlation between fitted and true log density is ${r.toFixed(2)}.`;
    if (st.spec) msg += ` \u03c7\u00b2 per unmasked spectrum pixel: ${chi.toFixed(2)}${chi < 0.7 ? ", well below 1: the fit is reproducing the noise." : "."}`;
    if (!st.spec && !st.gal) msg += " With no data, the prior alone returns the mean density.";
    $(".toy-read").textContent = msg;
  }
  function draw() {
    const dpr = devicePixelRatio || 1, Wd = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr); if (!Wd || !H || !u) return;
    if (cv.width !== Wd || cv.height !== H) { cv.width = Wd; cv.height = H; }
    const g = cv.getContext("2d"), f = 12 * dpr, L = 3.6 * f, Rt = 0.8 * f, gap = 2.2 * f, top = 1.7 * f, bot = 1.9 * f;
    const ph = (H - top - bot - gap) / 2, X = i => L + (i + 0.5) / N * (Wd - L - Rt);
    g.fillStyle = "#07080c"; g.fillRect(0, 0, Wd, H); g.font = `${f}px system-ui, sans-serif`; g.textBaseline = "middle";
    const panel = (y0, lo, hi, ticks, title, keys) => {
      const Y = v => y0 + ph - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * ph;
      g.strokeStyle = "#23324d"; g.lineWidth = dpr; g.strokeRect(L, y0, Wd - L - Rt, ph);
      g.fillStyle = "#a9b4c0"; g.textAlign = "right"; for (const v of ticks) { g.fillText(String(v), L - 0.4 * f, Y(v)); g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + 0.35 * f, Y(v)); g.stroke(); }
      g.textAlign = "left"; g.fillStyle = "#f3f1e4"; g.fillText(title, L, y0 - 0.8 * f);
      let x = Wd - Rt; g.textAlign = "right"; for (const [txt, col] of keys.slice().reverse()) { g.fillStyle = "#a9b4c0"; g.fillText(txt, x, y0 - 0.8 * f); x -= g.measureText(txt).width + 0.45 * f; g.fillStyle = col; g.fillRect(x - 0.7 * f, y0 - 0.8 * f - 1.5 * dpr, 0.7 * f, 3 * dpr); x -= 1.6 * f; }
      return Y;
    };
    const line = (Y, v, col, wid, dash) => { g.strokeStyle = col; g.lineWidth = wid * dpr; g.setLineDash(dash ? [4 * dpr, 4 * dpr] : []); g.beginPath(); for (let i = 0; i < N; i++) g[i ? "lineTo" : "moveTo"](X(i), Y(v[i])); g.stroke(); g.setLineDash([]); };
    // spectrum
    const y1 = top, Yf = panel(y1, -0.3, 1.4, [0, 0.5, 1], "Spectrum: transmitted flux", st.spec ? [["data", "#8792a6"], ["model", "#faec93"]] : [["data (not used)", "#8792a6"]]);
    { g.fillStyle = "#ffffff14"; g.fillRect(X(u.c - 6.5), y1, X(u.c + 6.5) - X(u.c - 6.5), ph); g.fillStyle = "#a9b4c0"; g.textAlign = "center"; g.fillText("masked", X(u.c), y1 + ph - 0.9 * f); }
    const r = 1.6 * dpr; for (let i = 0; i < N; i++) { g.fillStyle = w[i] ? (st.spec ? "#8792a6" : "#4b5263") : "#3a3f4d"; g.fillRect(X(i) - r, Yf(d[i]) - r, 2 * r, 2 * r); }
    if (st.spec) line(Yf, cur.F, "#faec93", 2);
    // density
    const y2 = top + ph + gap, lo = -4, hi = 3.4, Yd = panel(y2, lo, hi, [-3, 0, 3], "Density along the sightline (log)", [["truth", "#f3f1e4"], ["fit", "#faec93"], [st.gal ? "galaxies" : "galaxies (not used)", "#5fd0ff"]]);
    const lr = v => v.map(x => x - SIG2 / 2);
    line(Yd, lr(u.dl), "#f3f1e4", 1.5, true); line(Yd, lr(cur.dl), "#faec93", 2);
    g.fillStyle = st.gal ? "#5fd0ff" : "#2f5466"; const tri = 0.42 * f;
    for (let i = 0; i < N; i++) for (let k = 0; k < u.n[i]; k++) { const x = X(i), y = y2 + ph - 0.3 * f - k * tri * 1.15; g.beginPath(); g.moveTo(x, y - tri); g.lineTo(x + tri * 0.6, y); g.lineTo(x - tri * 0.6, y); g.closePath(); g.fill(); }
    const { r: rr } = stats(); g.textAlign = "left"; g.fillStyle = "#a9b4c0";
    g.fillText(`step ${t} of ${STEPS} \u00b7 correlation with truth ${rr.toFixed(2)}`, L, H - 0.8 * f);
    g.textAlign = "right"; g.fillText("position along the line of sight \u2192", Wd - Rt, H - 0.8 * f);
  }
  const press = () => {
    root.querySelectorAll("[data-k]").forEach(b => b.setAttribute("aria-pressed", st[b.dataset.k]));
    root.querySelectorAll("[data-p]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.p === +st.prior));
    $("output").textContent = st.snr;
  };
  root.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { st[b.dataset.k] = !st[b.dataset.k]; press(); restart(); });
  root.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { st.prior = b.dataset.p === "1"; press(); restart(); });
  $("input").oninput = e => { st.snr = +e.target.value; press(); restart(); };
  $("[data-do=new]").onclick = () => { st.seed++; u = universe(st.seed); restart(); };
  $("[data-do=again]").onclick = restart;
  u = universe(st.seed); press(); data(); s = new Float64Array(N); m1 = new Float64Array(N); m2 = new Float64Array(N); cur = forward(s);
  new ResizeObserver(() => { if (!raf) draw(); }).observe(cv);
  new IntersectionObserver(es => { const was = seen; seen = es.some(e => e.isIntersecting); if (seen && !was && t < STEPS) go(); }, { threshold: 0.25 }).observe(root);
}
return { mount, universe, forward };
})();
