/* Toy widgets: one gas cell, drawn in 3D as (time, log density, log temperature). No libraries.
 *
 * Toy.bridge(el)  the stochastic interpolant with the exact drift of a Gaussian-mixture target
 * Toy.simple(el)  a cloud of points becomes a shape, with the exact drift
 * Toy.guideShape(el, nets)  autoguidance on the same shapes with trained networks (data/toy_shapes.js, scripts/blog/toy_shapes.py)
 * Toy.guide(el)   autoguidance with two snapshots of a small trained network (data/toy_ag.js, scripts/blog/toy_ag.py)
 *
 * The mixture below must match scripts/blog/toy_ag.py. x = (log10 rho_gas / mean, log10 T - 5); delta = log10 of the
 * dark-matter overdensity of the cell. Interpolant: X_t = (1-t) x0 + t^2 x1 + s (1-t) W_t, x0 = (delta, delta/2 - 1/2). */
"use strict";
window.Toy = (() => {

// ---------- the target p(x1 | delta)
const sig = z => 1 / (1 + Math.exp(-z));
const SD = [[0.10, 0.09], [0.22, 0.28], [0.16, 0.08]];
const NAMES = ["cool", "warm-hot", "hot bubble"];
function mixture(d) {
  const hot = 0.20 * sig((d - 1) / 0.25), whim = 0.45 * sig((d - 0.4) / 0.3);
  return { w: [1 - hot - whim, whim, hot], mu: [[d, -0.95 + 0.55 * d], [d - 0.05, 0.45 + 0.25 * d], [d - 0.55, 1.55]] };
}
const source = d => [d, 0.5 * d - 0.5];
const HOT = 1.2;                                   // log T - 5 above which a sample counts as hot (10^6.2 K)
function density(u, v, M) {                         // p(x1 = (u, v) | delta)
  let p = 0;
  for (let k = 0; k < 3; k++) { const a = (u - M.mu[k][0]) / SD[k][0], b = (v - M.mu[k][1]) / SD[k][1]; p += M.w[k] * Math.exp(-0.5 * (a * a + b * b)) / (2 * Math.PI * SD[k][0] * SD[k][1]); }
  return p;
}

// ---------- drifts. b(t, x) = E[ -x0 + 2t x1 - s W_t | X_t = x ]
function exactDrift(s) {
  return (t, x, d, M, x0, out) => {
    if (t <= 0) { out[0] = -x0[0]; out[1] = -x0[1]; return; }
    const a = 1 - t, be = t * t, sg = s * (1 - t), lp = [0, 0, 0], e1 = [[0, 0], [0, 0], [0, 0]], ew = [[0, 0], [0, 0], [0, 0]];
    for (let k = 0; k < 3; k++) {
      lp[k] = Math.log(M.w[k] + 1e-300);
      for (let j = 0; j < 2; j++) {
        const v2 = SD[k][j] ** 2, C = be * be * v2 + sg * sg * t, r = x[j] - (a * x0[j] + be * M.mu[k][j]);
        lp[k] += -0.5 * r * r / C - 0.5 * Math.log(C);
        e1[k][j] = M.mu[k][j] + be * v2 * r / C; ew[k][j] = sg * t * r / C;
      }
    }
    const m = Math.max(...lp); let z = 0; const r = lp.map(l => { const e = Math.exp(l - m); z += e; return e; });
    for (let j = 0; j < 2; j++) { let E1 = 0, EW = 0; for (let k = 0; k < 3; k++) { E1 += r[k] * e1[k][j]; EW += r[k] * ew[k][j]; } out[j] = -x0[j] + 2 * t * E1 / z - s * EW / z; }
  };
}
const SILU = Float64Array.from({ length: 4098 }, (_, k) => { const x = (k - 2048) / 128; return x / (1 + Math.exp(-x)); });   // table on [-16, 16]
const silu = x => { if (x >= 16) return x; if (x <= -16) return 0; const q = (x + 16) * 128, k = q | 0; return SILU[k] + (q - k) * (SILU[k + 1] - SILU[k]); };
function network(layers, nfreq) {                   // SiLU MLP from toy_ag.py: input [x, delta, sin(2^k pi t), cos(2^k pi t)]
  const L = layers.map(l => ({ W: Float32Array.from(l.w), b: Float32Array.from(l.b), o: l.shape[0], i: l.shape[1] }));
  const buf = [new Float32Array(3 + 2 * nfreq), ...L.map(l => new Float32Array(l.o))];
  return (t, x, d, out) => {
    const f = buf[0]; f[0] = x[0]; f[1] = x[1]; f[2] = d;
    for (let k = 0; k < nfreq; k++) { const w = Math.PI * 2 ** k * t; f[3 + k] = Math.sin(w); f[3 + nfreq + k] = Math.cos(w); }
    for (let n = 0; n < L.length; n++) {
      const { W, b, o, i } = L[n], src = buf[n], dst = buf[n + 1], last = n === L.length - 1;
      for (let r = 0; r < o; r++) {
        let a0 = b[r], a1 = 0, a2 = 0, a3 = 0, c = 0, off = r * i;   // four running sums: several times faster than one
        for (; c + 3 < i; c += 4, off += 4) { a0 += W[off] * src[c]; a1 += W[off + 1] * src[c + 1]; a2 += W[off + 2] * src[c + 2]; a3 += W[off + 3] * src[c + 3]; }
        for (; c < i; c++, off++) a0 += W[off] * src[c];
        const acc = a0 + a1 + a2 + a3; dst[r] = last ? acc : silu(acc);
      }
    }
    out[0] = buf[L.length][0]; out[1] = buf[L.length][1];
  };
}

// ---------- seeded noise, so that paths change only when asked to
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(n, seed) { const r = rng(seed), z = new Float32Array(n); for (let i = 0; i < n; i += 2) { const u = Math.max(r(), 1e-12), v = r(), m = Math.sqrt(-2 * Math.log(u)); z[i] = m * Math.cos(2 * Math.PI * v); if (i + 1 < n) z[i + 1] = m * Math.sin(2 * Math.PI * v); } return z; }

// Euler-Maruyama as in the paper: X += b dt + s (1-t) sqrt(dt) xi, no noise on the last step. Paths: (P, N+1, 2).
function integrate(drift, d, s, P, N, noise, starts) {   // starts: optional (P, 2) start points; default x0(delta) for all
  const M = d === null ? null : mixture(d), x0 = d === null ? [0, 0] : source(d), out = new Float32Array(P * (N + 1) * 2), b = [0, 0], x = [0, 0], dt = 1 / N;
  for (let p = 0; p < P; p++) {
    x[0] = starts ? starts[2 * p] : x0[0]; x[1] = starts ? starts[2 * p + 1] : x0[1]; let o = p * (N + 1) * 2; out[o] = x[0]; out[o + 1] = x[1];
    for (let i = 0; i < N; i++) {
      const t = i * dt; drift(t, x, d, M, x0, b);
      const g = i === N - 1 ? 0 : s * (1 - t) * Math.sqrt(dt), z = (p * N + i) * 2;
      x[0] += b[0] * dt + g * noise[z]; x[1] += b[1] * dt + g * noise[z + 1];
      o += 2; out[o] = x[0]; out[o + 1] = x[1];
    }
  }
  return out;
}

// ---------- the 3D picture. World: t along X, the second state coordinate up (Y), the first in depth (Z).
// Orthographic, so the end planes are affine images. A "world" says what is drawn on them and how paths are colored.
const TX = 1.45;
function tcol(v) {                                  // color of a path by its final temperature: cool blue, warm violet, hot orange
  const s = [[-1.4, [91, 156, 255]], [0.3, [178, 140, 255]], [0.95, [255, 120, 160]], [1.4, [255, 174, 66]]];
  if (v <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (v <= s[i][0]) { const f = (v - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return s[i - 1][1].map((c, j) => c + f * (s[i][1][j] - c)); }
  return s[s.length - 1][1];
}
const css = c => `rgb(${c.map(Math.round)})`;
const CELL = {                                      // the one-cell toy: (log density, log T - 5) given delta
  U: [-1.3, 2.7], V: [-1.9, 2.3], xlabel: "gas density →", ylabel: "log T ↑", key: st => st.d,
  density: st => { const M = mixture(st.d); return (u, v) => density(u, v, M); }, color: (u, v) => tcol(v),
  bucket: (u, v) => Math.round(Math.max(-1.6, Math.min(1.6, v)) * 6), bucketColor: k => tcol(k / 6),
  dot: st => source(st.d), dotLabel: "x₀ from the dark matter",
  mean: st => { const M = mixture(st.d); return [0, 1].map(j => M.w.reduce((s, w, k) => s + w * M.mu[k][j], 0)); },
};

function Scene(canvas, opts) {
  const WD = opts.world || CELL, U = WD.U, V = WD.V;
  const wx = t => (t - 0.5) * 2 * TX, wz = u => -((u - U[0]) / (U[1] - U[0]) * 2 - 1), wy = v => (v - V[0]) / (V[1] - V[0]) * 2 - 1;
  const st = { yaw: -0.62, pitch: 0.32, zoom: 1, paths: null, N: 0, P: 0, grow: 1, d: 0, mean: false };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let heat = null, heatFor = null, srcImg = null, raf = 0;
  // looking along the time axis everything overlaps: there, fade the start plane and the paths, dim the target, keep the end points
  const shade = (a, b) => { const e = Math.min(1, Math.max(0, (Math.abs(Math.sin(st.yaw)) * Math.cos(st.pitch) - .8) / .17)); return a + (b - a) * e * e * (3 - 2 * e); };
  const proj = (p, W, H) => {
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    const x1 = cy * p[0] + sy * p[2], z1 = -sy * p[0] + cy * p[2], y2 = cp * p[1] - sp * z1;
    const S = Math.min(W / 4.1, H / 2.9) * st.zoom * shade(1, 1.2); return [W / 2 + S * x1, H * 0.53 - S * y2];
  };
  function heatImage(f, color) {                     // a density f(u, v) as a translucent image for an end plane
    const n = 120, c = document.createElement("canvas"); c.width = c.height = n;
    const g = c.getContext("2d"), im = g.createImageData(n, n); let mx = 0; const P = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = U[0] + (i + .5) / n * (U[1] - U[0]), v = V[1] - (j + .5) / n * (V[1] - V[0]); const p = f(u, v); P[j * n + i] = p; mx = Math.max(mx, p); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = U[0] + (i + .5) / n * (U[1] - U[0]), v = V[1] - (j + .5) / n * (V[1] - V[0]), a = Math.pow(P[j * n + i] / mx, 0.35), c0 = color(u, v), o = 4 * (j * n + i); im.data[o] = c0[0]; im.data[o + 1] = c0[1]; im.data[o + 2] = c0[2]; im.data[o + 3] = 200 * a; }
    g.putImageData(im, 0, 0); return c;
  }
  const plane = (g, img, o, eu, ev, alpha) => { g.save(); g.setTransform((eu[0] - o[0]) / img.width, (eu[1] - o[1]) / img.width, (ev[0] - o[0]) / img.height, (ev[1] - o[1]) / img.height, o[0], o[1]); g.globalAlpha = alpha; g.drawImage(img, 0, 0); g.restore(); };
  function draw() {
    raf = 0; const dpr = devicePixelRatio || 1, W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const g = canvas.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#07080c"; g.fillRect(0, 0, W, H);
    const P3 = (t, u, v) => proj([wx(t), wy(v), wz(u)], W, H), fs = Math.max(11, 12.5 * dpr);
    // the two end planes
    for (const t of [0, 1]) {
      const o = P3(t, U[0], V[1]), eu = P3(t, U[1], V[1]), ev = P3(t, U[0], V[0]), q = P3(t, U[1], V[0]);
      if (t === 1) { if (heatFor !== WD.key(st)) { heat = heatImage(WD.density(st), WD.color); heatFor = WD.key(st); } plane(g, heat, o, eu, ev, shade(.85, .3)); }
      if (t === 0 && WD.source) { if (!srcImg) srcImg = heatImage(WD.source, () => [200, 200, 210]); plane(g, srcImg, o, eu, ev, shade(.7, 0)); }
      g.strokeStyle = "#3a4050"; g.lineWidth = dpr; g.beginPath(); g.moveTo(...o); g.lineTo(...eu); g.lineTo(...q); g.lineTo(...ev); g.closePath(); g.stroke();
    }
    // axes and labels
    g.font = `${fs}px system-ui, sans-serif`; g.fillStyle = "#a5a6a3"; g.strokeStyle = "#5a5f6e";
    const a0 = P3(0, U[0], V[0]), a1 = P3(1, U[0], V[0]); g.beginPath(); g.moveTo(...a0); g.lineTo(...a1); g.stroke();
    g.globalAlpha = shade(1, 0); for (let k = 0; k <= 4; k++) { const p = P3(k / 4, U[0], V[0]); g.fillText(`t=${k / 4}`, p[0] - fs, p[1] + fs * 1.3); } g.globalAlpha = 1;
    const lt = P3(1, U[1], V[0]), lt2 = P3(1, U[1], V[1]); g.fillText(WD.ylabel, lt2[0] + 6 * dpr, lt2[1] + 4 * dpr);
    const ld = P3(1, U[1], V[0]), ld0 = P3(1, U[0], V[0]); g.fillText(WD.xlabel, (ld[0] + ld0[0]) / 2 - 3 * fs, Math.max(ld[1], ld0[1]) + fs * 1.4);
    const s0 = WD.dot ? WD.dot(st) : null, sp = s0 && P3(0, s0[0], s0[1]);
    // paths, bucketed by color, drawn up to the current time
    if (st.paths) {
      const { paths, N, P } = st, n = Math.max(1, Math.round(st.grow * N)), buckets = new Map();
      for (let p = 0; p < P; p++) { const e = (p * (N + 1) + N) * 2, k = WD.bucket(paths[e], paths[e + 1]); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(p); }
      g.lineWidth = 1.1 * dpr; g.globalAlpha = (opts.alpha || 0.22) * shade(1, st.grow < 1 ? .5 : .12);
      for (const [k, list] of buckets) {
        g.strokeStyle = css(WD.bucketColor(k)); g.beginPath();
        for (const p of list) { const o = p * (N + 1) * 2; let q = P3(0, paths[o], paths[o + 1]); g.moveTo(q[0], q[1]); for (let i = 1; i <= n; i++) { q = P3(i / N, paths[o + 2 * i], paths[o + 2 * i + 1]); g.lineTo(q[0], q[1]); } }
        g.stroke();
      }
      g.globalAlpha = 0.95;
      for (const [k, list] of buckets) { g.fillStyle = css(WD.bucketColor(k)); for (const p of list) { const o = (p * (N + 1) + n) * 2, q = P3(n / N, paths[o], paths[o + 1]); g.fillRect(q[0] - 1.3 * dpr, q[1] - 1.3 * dpr, 2.6 * dpr, 2.6 * dpr); } }
      g.globalAlpha = 1;
    }
    if (sp && shade(1, 0) > .5) { g.fillStyle = "#fff"; g.beginPath(); g.arc(sp[0], sp[1], 4 * dpr, 0, 7); g.fill(); g.fillStyle = "#e9e7e1"; g.fillText(WD.dotLabel, sp[0] - 3 * fs, sp[1] - 1.2 * fs); }
    if (st.mean && WD.mean && sp) {                    // what a regression network would answer: the conditional mean
      const m = WD.mean(st), q = P3(1, m[0], m[1]);
      g.setLineDash([4 * dpr, 3 * dpr]); g.strokeStyle = "#fff"; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(...sp); g.lineTo(...q); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(q[0], q[1], 6 * dpr, 0, 7); g.stroke(); g.fillStyle = "#fff"; g.fillText("regression answer (the mean)", q[0] + 9 * dpr, q[1] + 4 * dpr);
    }
    if (opts.after) opts.after(g, W, H, dpr);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  // dragging rotates; buttons give the two useful views
  const drag = new Map();
  canvas.addEventListener("pointerdown", e => { canvas.setPointerCapture(e.pointerId); drag.set(e.pointerId, [e.clientX, e.clientY]); });
  canvas.addEventListener("pointermove", e => { const p = drag.get(e.pointerId); if (!p) return; st.yaw += (e.clientX - p[0]) * 0.008; st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + (e.clientY - p[1]) * 0.008)); drag.set(e.pointerId, [e.clientX, e.clientY]); kick(); });
  for (const t of ["pointerup", "pointercancel"]) canvas.addEventListener(t, e => drag.delete(e.pointerId));
  canvas.addEventListener("keydown", e => { const f = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (f) { e.preventDefault(); st.yaw += f[0]; st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + f[1])); kick(); } });
  new ResizeObserver(kick).observe(canvas);
  let anim = null;
  function view(yaw, pitch) { const a = [st.yaw, st.pitch], t0 = performance.now(); cancelAnimationFrame(anim); const f = now => { const u = still ? 1 : Math.min(1, (now - t0) / 700), e = u * u * (3 - 2 * u); st.yaw = a[0] + (yaw - a[0]) * e; st.pitch = a[1] + (pitch - a[1]) * e; draw(); if (u < 1) anim = requestAnimationFrame(f); }; anim = requestAnimationFrame(f); }
  function show(paths, N, P, grow) {
    st.paths = paths; st.N = N; st.P = P;
    if (!grow || still) { st.grow = 1; kick(); return; }
    const t0 = performance.now(); cancelAnimationFrame(anim); const f = now => { st.grow = Math.min(1, (now - t0) / 1600); draw(); if (st.grow < 1) anim = requestAnimationFrame(f); }; anim = requestAnimationFrame(f);
  }
  return { st, show, kick, view, side: () => view(-Math.PI / 2 + 0.001, 0), along: () => view(-0.62, 0.32) };
}

// ---------- shared controls
const CELLS = [["Void", -0.6], ["Filament", 0.5], ["Near a halo", 1.5]];
function buttons(el, items, on, pick) {
  el.innerHTML = items.map(([t], i) => `<button type="button" data-i="${i}">${t}</button>`).join("");
  const bs = [...el.children]; const set = i => bs.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
  bs.forEach((b, i) => b.onclick = () => { set(i); on(items[i][1], i); }); set(pick);
}
const frac = (paths, N, P) => { let h = 0; for (let p = 0; p < P; p++) if (paths[(p * (N + 1) + N) * 2 + 1] > HOT) h++; return h / P; };
const truthHot = d => { const M = mixture(d); let h = 0; for (let k = 0; k < 3; k++) h += M.w[k] * (1 - 0.5 * (1 + erf((HOT - M.mu[k][1]) / (SD[k][1] * Math.SQRT2)))); return h; };
function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
const pct = x => `${(100 * x).toFixed(0)}%`;

// ---------- widget 0: a cloud of points becomes a shape (exact drift for a Gaussian mixture with full covariances)
const S0 = 0.45;                                    // the start: x0 ~ N(0, S0^2 I)
function comp(w, mu, sa, sb, ang) { const c = Math.cos(ang), s = Math.sin(ang); return { w, mu, S: [c * c * sa * sa + s * s * sb * sb, c * s * (sa * sa - sb * sb), s * s * sa * sa + c * c * sb * sb] }; }
function filament(a, b, w, n = 3) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Array.from({ length: n }, (_, i) => { const f = (i + .5) / n; return comp(w / n, [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])], L / n / 2.2, 0.05, ang); }); }
const WEB = [[-1.35, 1.0], [1.25, 1.35], [0.35, -1.35], [-1.5, -1.05], [0.05, 0.15]];
const SHAPES = [
  ["Two clusters", [comp(0.65, [-1.0, 0.75], 0.22, 0.22, 0), comp(0.35, [1.1, -0.85], 0.22, 0.22, 0)]],
  ["Ring", Array.from({ length: 24 }, (_, i) => comp(1 / 24, [1.35 * Math.cos(i * Math.PI / 12), 1.35 * Math.sin(i * Math.PI / 12)], 0.12, 0.07, i * Math.PI / 12 + Math.PI / 2))],
  ["Network", [...WEB.map(c => comp(0.1, c, 0.09, 0.09, 0)), ...[[0, 4], [1, 4], [2, 4], [3, 4], [0, 3], [1, 2], [0, 1]].flatMap(([i, j]) => filament(WEB[i], WEB[j], 0.5 / 7))]],
];
function shapeDensity(cs) { return (u, v) => cs.reduce((p, { w, mu, S }) => { const det = S[0] * S[2] - S[1] * S[1], a = u - mu[0], b = v - mu[1]; return p + w * Math.exp(-0.5 * (S[2] * a * a - 2 * S[1] * a * b + S[0] * b * b) / det) / (2 * Math.PI * Math.sqrt(det)); }, 0); }
function cloudDrift(cs, s) {                         // b = E[-x0 + 2t x1 - s W | X_t = x], x0 ~ N(0, S0^2), W_t ~ N(0, t)
  const lp = new Float64Array(cs.length), q = new Float64Array(2 * cs.length);
  return (t, x, d, M, x0, out) => {
    const a = 1 - t, be = t * t, sg = s * (1 - t), iso = a * a * S0 * S0 + sg * sg * t; let mx = -Infinity;
    cs.forEach(({ w, mu, S }, k) => {
      const c0 = iso + be * be * S[0], c1 = be * be * S[1], c2 = iso + be * be * S[2], det = c0 * c2 - c1 * c1, r0 = x[0] - be * mu[0], r1 = x[1] - be * mu[1];
      const q0 = (c2 * r0 - c1 * r1) / det, q1 = (c0 * r1 - c1 * r0) / det; q[2 * k] = q0; q[2 * k + 1] = q1;
      lp[k] = Math.log(w) - 0.5 * (r0 * q0 + r1 * q1) - 0.5 * Math.log(det); mx = Math.max(mx, lp[k]); });
    let z = 0, b0 = 0, b1 = 0;
    cs.forEach(({ mu, S }, k) => { const r = Math.exp(lp[k] - mx), q0 = q[2 * k], q1 = q[2 * k + 1]; z += r;
      const e10 = mu[0] + be * (S[0] * q0 + S[1] * q1), e11 = mu[1] + be * (S[1] * q0 + S[2] * q1);   // E[x1 | x, k]
      b0 += r * (-a * S0 * S0 * q0 + 2 * t * e10 - s * sg * t * q0); b1 += r * (-a * S0 * S0 * q1 + 2 * t * e11 - s * sg * t * q1); });
    out[0] = b0 / z; out[1] = b1 / z;
  };
}
const hue = k => { const h = k / 16 * 6, c = [[255, 120, 90], [255, 190, 70], [150, 220, 110], [90, 200, 230], [120, 140, 255], [220, 120, 230]], i = Math.floor(h) % 6, f = h - Math.floor(h); return c[i].map((v, j) => v + f * (c[(i + 1) % 6][j] - v)); };
const CLOUD = {
  U: [-2.3, 2.3], V: [-2.3, 2.3], xlabel: "x →", ylabel: "y ↑", key: st => st.shape,
  density: st => shapeDensity(SHAPES[st.shape ?? 0][1]), source: (u, v) => Math.exp(-(u * u + v * v) / (2 * S0 * S0)),
  bucket: (u, v) => Math.round((Math.atan2(v, u) + Math.PI) / (2 * Math.PI) * 16) % 16, bucketColor: hue,
  color: (u, v) => hue(Math.round((Math.atan2(v, u) + Math.PI) / (2 * Math.PI) * 16) % 16),
};
function simple(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<canvas class="toy-gl" tabindex="0" role="img" aria-label="Paths from a round cloud of points at t = 0 to a chosen shape at t = 1. Drag to rotate."></canvas>
  <div class="toy-controls tv-controls">
    <fieldset><legend>Target</legend><div data-shapes></div></fieldset>
    <label><b>Noise <output data-out="s"></output></b><input data-in="s" type="range" min="0" max="2" step="0.05" value="1"></label>
    <fieldset><legend>View</legend><button type="button" data-do="along">Along the path</button><button type="button" data-do="side">Look at t = 1</button><button type="button" data-do="new">New points</button></fieldset>
  </div>`;
  const $ = s => root.querySelector(s), P = 300, N = 100;
  let shape = 2, s = 1, seed = 3, noise = gauss(P * N * 2, seed), starts = gauss(2 * P, seed + 1000).map(v => v * S0);
  const sc = Scene($("canvas"), { world: CLOUD, alpha: 0.2 });
  function run(grow = true) { sc.st.shape = shape; sc.show(integrate(cloudDrift(SHAPES[shape][1], s), null, s, P, N, noise, starts), N, P, grow); $("[data-out=s]").textContent = s === 0 ? "none" : `×${s.toFixed(2)}`; }
  buttons($("[data-shapes]"), SHAPES.map(([t], i) => [t, i]), v => { shape = v; run(); }, shape);
  $("[data-in=s]").oninput = e => { s = +e.target.value; run(false); };
  $("[data-do=new]").onclick = () => { seed++; noise = gauss(P * N * 2, seed); starts = gauss(2 * P, seed + 1000).map(v => v * S0); run(); };
  $("[data-do=side]").onclick = sc.side; $("[data-do=along]").onclick = sc.along;
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); run(); } }, { threshold: 0.3 }).observe(root);
}

// ---------- widget 0b: autoguidance on the shapes
const guided = (strong, weak, w, bw = [0, 0]) => (t, x, d, M, x0, out) => { strong(t, x, d || 0, out); if (w) { const b0 = out[0], b1 = out[1]; weak(t, x, d || 0, bw); out[0] = b0 + w * (b0 - bw[0]); out[1] = b1 + w * (b1 - bw[1]); } };
const what = w => w === -1 ? "the weak network alone" : w === 0 ? "the trained network, unguided" : w < 0 ? "between the weak and the trained network" : `the trained network guided with w = ${w.toFixed(2)}`;
const WSLIDER = `<label class="toy-w"><b>Guidance weight w <output data-out="w"></output></b><input data-in="w" type="range" min="-1" max="3" step="0.05" value="0">
      <span class="toy-ticks"><span style="left:0">↑ weak network</span><span style="left:25%">↑ trained network</span><span style="left:50%">↑ w = 1</span></span></label>`;
function guideShape(root, nets) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<canvas class="toy-gl" tabindex="0" role="img" aria-label="Paths from a round cloud to a shape, sampled with a small trained network and autoguidance. Drag to rotate."></canvas>
  <div class="toy-controls tv-controls">
    ${WSLIDER}
    <fieldset><legend>Target</legend><div data-shapes></div></fieldset>
    <fieldset><legend>View</legend><button type="button" data-do="along">Along the path</button><button type="button" data-do="side">Look at t = 1</button><button type="button" data-do="new">New points</button></fieldset>
  </div><p class="toy-read" aria-live="polite"></p>`;
  const $ = s => root.querySelector(s), ALL = 350, N = 50, net = nets.nets.map(n => [network(n.strong, nets.nfreq), network(n.weak, nets.nfreq), Math.exp(n.logp)]);
  let P = ALL, shape = 2, w = 0, seed = 21, noise, starts, last = null, pending = 0;
  const draws = () => { noise = gauss(ALL * N * 2, seed); starts = gauss(2 * ALL, seed + 1000).map(v => v * S0); };
  const inset = (g, W, H, dpr) => {                  // the end points face on, over the target's outline
    if (!last) return; const n = Math.min(190 * dpr, W * .3), x0 = W - n - 10 * dpr, y0 = 10 * dpr, f = shapeDensity(SHAPES[shape][1]), thr = net[shape][2];
    const X = u => x0 + (u - CLOUD.U[0]) / (CLOUD.U[1] - CLOUD.U[0]) * n, Y = v => y0 + n - (v - CLOUD.V[0]) / (CLOUD.V[1] - CLOUD.V[0]) * n;
    g.fillStyle = "rgba(7,8,12,.88)"; g.fillRect(x0, y0, n, n + 18 * dpr); g.strokeStyle = "#3a4050"; g.lineWidth = dpr; g.strokeRect(x0, y0, n, n);
    const r = 2.2 * dpr; for (let p = 0; p < P; p++) { const o = (p * (N + 1) + N) * 2, u = last[o], v = last[o + 1]; if (u < CLOUD.U[0] || u > CLOUD.U[1] || v < CLOUD.V[0] || v > CLOUD.V[1]) continue;
      g.fillStyle = f(u, v) < thr ? "#ff5a4d" : "#e9e7e1"; g.fillRect(X(u) - r / 2, Y(v) - r / 2, r, r); }
    g.fillStyle = "#a5a6a3"; g.font = `${11 * dpr}px system-ui, sans-serif`; g.fillText("end points; red: off the shape", x0 + 3 * dpr, y0 + n + 13 * dpr);
  };
  const sc = Scene($("canvas"), { world: CLOUD, alpha: 0.14, after: inset });
  function run(grow, n = ALL) {                      // fewer points while the slider moves, all of them on release
    P = n; last = integrate(guided(net[shape][0], net[shape][1], w), null, 1, P, N, noise, starts); sc.st.shape = shape; sc.show(last, N, P, grow);
    const f = shapeDensity(SHAPES[shape][1]), thr = net[shape][2]; let off = 0; for (let p = 0; p < P; p++) { const o = (p * (N + 1) + N) * 2; if (f(last[o], last[o + 1]) < thr) off++; }
    $(".toy-read").textContent = `${what(w)}: ${pct(off / P)} of the points end off the shape; a perfect sampler would leave 2% there.`;
    $("[data-out=w]").textContent = w.toFixed(2);
  }
  draws();
  buttons($("[data-shapes]"), SHAPES.map(([t], i) => [t, i]), v => { shape = v; run(true); }, shape);
  $("[data-in=w]").oninput = e => { w = +e.target.value; if (!pending) pending = requestAnimationFrame(() => { pending = 0; run(false, 120); }); };
  $("[data-in=w]").onchange = () => { cancelAnimationFrame(pending); pending = 0; run(false); };
  $("[data-do=new]").onclick = () => { seed++; draws(); run(true); };
  $("[data-do=side]").onclick = sc.side; $("[data-do=along]").onclick = sc.along;
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); run(true); } }, { threshold: 0.3 }).observe(root);
}

// ---------- widget 1: the bridge
function bridge(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<canvas class="toy-gl" tabindex="0" role="img" aria-label="Paths of one gas cell from its dark-matter value at t = 0 to its gas density and temperature at t = 1. Drag to rotate."></canvas>
  <div class="toy-controls tv-controls">
    <fieldset><legend>Dark matter in the cell</legend><div data-cells></div></fieldset>
    <label><b>Noise <output data-out="s"></output></b><input data-in="s" type="range" min="0" max="2" step="0.05" value="1"></label>
    <fieldset><legend>Show</legend><button type="button" data-do="mean" aria-pressed="false">Regression answer</button><button type="button" data-do="new">New noise</button></fieldset>
    <fieldset><legend>View</legend><button type="button" data-do="along">Along the path</button><button type="button" data-do="side">Look at t = 1</button></fieldset>
  </div><p class="toy-read" aria-live="polite"></p>`;
  const $ = s => root.querySelector(s), P = 260, N = 100;
  let d = CELLS[2][1], s = 1, seed = 1, noise = gauss(P * N * 2, seed);
  const sc = Scene($("canvas"), { alpha: 0.2 });
  function run(grow = true) {
    const paths = integrate(exactDrift(s), d, s, P, N, noise); sc.st.d = d; sc.show(paths, N, P, grow);
    const f = frac(paths, N, P), uniq = s === 0 ? " With no noise every path is the same, so the sampler returns a single answer." : "";
    $(".toy-read").textContent = `${pct(f)} of these ${P} paths end hot (above 10⁶·² K); the target has ${pct(truthHot(d))}.${uniq}`;
    $("[data-out=s]").textContent = s === 0 ? "none" : `×${s.toFixed(2)}`;
  }
  buttons($("[data-cells]"), CELLS, v => { d = v; run(); }, 2);
  $("[data-in=s]").oninput = e => { s = +e.target.value; run(false); };
  $("[data-do=new]").onclick = () => { noise = gauss(P * N * 2, ++seed); run(); };
  $("[data-do=mean]").onclick = e => { sc.st.mean = !sc.st.mean; e.target.setAttribute("aria-pressed", sc.st.mean); sc.kick(); };
  $("[data-do=side]").onclick = sc.side; $("[data-do=along]").onclick = sc.along;
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); run(); } }, { threshold: 0.3 }).observe(root);
}

// ---------- widget 2: autoguidance
function guide(root, nets) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<canvas class="toy-gl" tabindex="0" role="img" aria-label="Paths of one gas cell sampled with the trained toy network and autoguidance. Drag to rotate."></canvas>
  <div class="toy-controls tv-controls">
    ${WSLIDER}
    <fieldset><legend>Dark matter in the cell</legend><div data-cells></div></fieldset>
    <fieldset><legend>View</legend><button type="button" data-do="along">Along the path</button><button type="button" data-do="side">Look at t = 1</button><button type="button" data-do="new">New noise</button></fieldset>
  </div><p class="toy-read" aria-live="polite"></p>`;
  const $ = s => root.querySelector(s), P = 300, N = 50;     // 50 steps keep the slider responsive; hot fractions move < 0.01
  const strong = network(nets.strong, nets.nfreq), weak = network(nets.weak, nets.nfreq);
  let d = CELLS[2][1], w = 0, seed = 11, noise = gauss(P * N * 2, seed), last = null, pending = 0;
  const hist = (g, W, H, dpr) => {                   // temperature histogram of the endpoints against the target
    if (!last) return; const x0 = W - 170 * dpr, y0 = 14 * dpr, w0 = 156 * dpr, h0 = 120 * dpr, nb = 36, lo = -1.6, hi = 2.2, c = new Float32Array(nb), M = mixture(d);
    for (let p = 0; p < P; p++) { const v = last[(p * (N + 1) + N) * 2 + 1], b = Math.floor((v - lo) / (hi - lo) * nb); if (b >= 0 && b < nb) c[b]++; }
    const dv = (hi - lo) / nb, f = v => M.w.reduce((s, wk, k) => s + wk * Math.exp(-0.5 * ((v - M.mu[k][1]) / SD[k][1]) ** 2) / (SD[k][1] * Math.sqrt(2 * Math.PI)), 0);
    let top = 0; for (let i = 0; i < nb; i++) top = Math.max(top, c[i] / P / dv, f(lo + (i + .5) * dv)); top = Math.min(top, 3.2);
    g.fillStyle = "rgba(7,8,12,.85)"; g.fillRect(x0 - 8 * dpr, y0 - 6 * dpr, w0 + 14 * dpr, h0 + 36 * dpr);
    for (let i = 0; i < nb; i++) { const v = lo + (i + .5) * dv, hgt = Math.min(1, c[i] / P / dv / top) * h0; g.fillStyle = css(tcol(v)); g.fillRect(x0 + i * w0 / nb, y0 + h0 - hgt, w0 / nb - dpr, hgt); }
    g.strokeStyle = "#fff"; g.lineWidth = 1.4 * dpr; g.beginPath(); for (let i = 0; i <= 120; i++) { const v = lo + i / 120 * (hi - lo), y = y0 + h0 - Math.min(1, f(v) / top) * h0, x = x0 + i / 120 * w0; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.fillStyle = "#a5a6a3"; g.font = `${11 * dpr}px system-ui, sans-serif`; g.fillText("end temperature: samples,", x0, y0 + h0 + 14 * dpr); g.fillText("and the target (white line)", x0, y0 + h0 + 27 * dpr);
  };
  const sc = Scene($("canvas"), { alpha: 0.16, after: hist });
  function run(grow) {
    const drift = guided(strong, weak, w);
    last = integrate(drift, d, 1, P, N, noise); sc.st.d = d; sc.show(last, N, P, grow);
    const f = frac(last, N, P), h = truthHot(d);
    $(".toy-read").textContent = `${what(w)}: ${pct(f)} of the paths end hot; the target has ${pct(h)}.`;
    $("[data-out=w]").textContent = w.toFixed(2);
  }
  const soon = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; run(false); }); };
  buttons($("[data-cells]"), CELLS, v => { d = v; run(true); }, 2);
  $("[data-in=w]").oninput = e => { w = +e.target.value; soon(); };
  $("[data-do=new]").onclick = () => { noise = gauss(P * N * 2, ++seed); run(true); };
  $("[data-do=side]").onclick = sc.side; $("[data-do=along]").onclick = sc.along;
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); run(true); } }, { threshold: 0.3 }).observe(root);
}

return { simple, guideShape, bridge, guide, mixture, NAMES };
})();
