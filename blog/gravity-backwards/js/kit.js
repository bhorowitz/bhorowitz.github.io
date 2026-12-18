/* Shared helpers for the widgets: random numbers, canvases, arrows, small charts, and the 2D quadtree. No libraries. */
"use strict";
window.Kit = (() => {
const C = { ink: "#e9e7e1", haze: "#a5a6a3", edge: "#2a2e39", grid: "#20242e", bg: "#0a0c11", a: "#ff7a5c", b: "#5b9dff", hot: "#f2b65a" };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => Math.sqrt(-2 * Math.log(Math.max(r(), 1e-12))) * Math.cos(2 * Math.PI * r());
function fit(cv) {                               // size the canvas to its box; returns a context in CSS pixels, with its width and height
  const d = Math.min(3, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.font = "12px system-ui, sans-serif"; return [g, w, h];
}
function arrow(g, x, y, dx, dy, color, lw = 1.4) {
  const l = Math.hypot(dx, dy); if (l < 1.2) return; const ux = dx / l, uy = dy / l, h = Math.min(6, l * .5);
  g.strokeStyle = g.fillStyle = color; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx - ux * h * .7, y + dy - uy * h * .7); g.stroke();
  g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx - h * (ux - .5 * uy), y + dy - h * (uy + .5 * ux)); g.lineTo(x + dx - h * (ux + .5 * uy), y + dy - h * (uy - .5 * ux)); g.fill();
}
const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function erfc(x) { const t = 1 / (1 + .3275911 * x); return (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); }
const pct = v => v >= .1 ? (100 * v).toFixed(0) + "%" : v >= .01 ? (100 * v).toFixed(1) + "%" : v >= .001 ? (100 * v).toFixed(2) + "%" : (100 * v).toFixed(3) + "%";
const pow10 = e => "10" + String(e).replace(/[-0-9]/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] || "⁻");

// log-log chart. series: [{pts: [[x, y]...], color, dash, name, dots}]
function loglog(cv, { x, y, series, xlabel, ylabel, marks = [] }) {
  const [g, w, h] = fit(cv); if (!w) return; g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
  const L = 42, R = w - 12, T = 24, B = h - 34, lx = Math.log10(x[0]), hx = Math.log10(x[1]), ly = Math.log10(y[0]), hy = Math.log10(y[1]);
  const X = v => L + (Math.log10(v) - lx) / (hx - lx) * (R - L), Y = v => B - (Math.log10(Math.max(v, 1e-30)) - ly) / (hy - ly) * (B - T);
  g.lineWidth = 1; g.font = "11px system-ui, sans-serif"; g.textAlign = "right";
  for (let e = Math.ceil(ly - 1e-9); e <= hy + 1e-9; e++) { g.strokeStyle = C.grid; g.beginPath(); g.moveTo(L, Y(10 ** e)); g.lineTo(R, Y(10 ** e)); g.stroke(); g.fillStyle = C.haze; g.fillText(pow10(e), L - 5, Y(10 ** e) + 4); }
  g.textAlign = "center"; for (let e = Math.ceil(lx - 1e-9); e <= hx + 1e-9; e++) { g.strokeStyle = C.grid; g.beginPath(); g.moveTo(X(10 ** e), T); g.lineTo(X(10 ** e), B); g.stroke(); g.fillStyle = C.haze; g.fillText(e < 4 ? String(10 ** e) : pow10(e), X(10 ** e), B + 14); }
  g.fillText(xlabel, (L + R) / 2, h - 5); g.textAlign = "left"; g.fillText(ylabel, 6, 14);
  g.save(); g.beginPath(); g.rect(L, T - 6, R - L + 8, B - T + 8); g.clip();
  for (const s of series) { g.strokeStyle = g.fillStyle = s.color; g.lineWidth = s.lw || 2; g.globalAlpha = s.alpha || 1; g.setLineDash(s.dash || []); g.beginPath(); s.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); g.setLineDash([]); if (s.dots) s.pts.forEach(p => dot(g, X(p[0]), Y(p[1]), 3, s.color)); g.globalAlpha = 1; }
  for (const m of marks) { g.strokeStyle = C.bg; g.lineWidth = 2; dot(g, X(m.x), Y(m.y), 6, m.color); g.beginPath(); g.arc(X(m.x), Y(m.y), 6, 0, 7); g.stroke(); }
  g.restore();
  for (const s of series) if (s.name) { const p = s.pts[s.at == null ? s.pts.length - 1 : Math.min(s.at, s.pts.length - 1)]; if (!p) continue; g.fillStyle = C.ink; g.textAlign = s.align || "right"; g.fillText(s.name, X(p[0]) + (s.dx || 0), Y(p[1]) + (s.dy == null ? -8 : s.dy)); }
  g.textAlign = "left";
}

// ---------- quadtree over points in the unit square; leaves hold one particle (or the maximum depth)
function quadtree(x, n, maxDepth = 12) {
  const nodes = [];
  (function build(idx, x0, y0, s, depth) {
    const me = nodes.length, nd = { x0, y0, s, depth, n: idx.length, cx: 0, cy: 0, kids: [], idx, leaf: idx.length === 1 || depth === maxDepth }; nodes.push(nd);
    for (const i of idx) { nd.cx += x[2 * i]; nd.cy += x[2 * i + 1]; } nd.cx /= idx.length; nd.cy /= idx.length;
    if (!nd.leaf) { const q = [[], [], [], []], h = s / 2; for (const i of idx) q[(x[2 * i] >= x0 + h ? 1 : 0) + (x[2 * i + 1] >= y0 + h ? 2 : 0)].push(i); q.forEach((a, k) => { if (a.length) nd.kids.push(build(a, x0 + (k & 1) * h, y0 + (k >> 1) * h, h, depth + 1)); }); }
    return me;
  })(Array.from({ length: n }, (_, i) => i), 0, 0, 1, 0);
  return nodes;
}
// a clumpy scene: halos on a few filaments, and some field particles
function scene(n, seed) {
  const r = rng(seed), x = new Float64Array(2 * n), hubs = [[.3, .68, .05, .24], [.72, .36, .035, .17], [.55, .83, .022, .08], [.16, .25, .022, .08], [.87, .74, .018, .05]], links = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 3]];
  for (let i = 0; i < n; i++) { let X, Y, u = r(), k = 0; do {
    u = r(); k = 0; while (k < hubs.length && u >= hubs[k][3]) u -= hubs[k++][3];
    if (k < hubs.length) { const h = hubs[k], a = 2 * Math.PI * r(), q = r(), rad = h[2] * .5 * q / Math.sqrt(1.02 - q * q) ; X = h[0] + rad * Math.cos(a); Y = h[1] + rad * Math.sin(a); }
    else if (u < .22) { const [a, b] = links[Math.floor(r() * links.length)], t = r(); X = hubs[a][0] + t * (hubs[b][0] - hubs[a][0]) + .018 * gauss(r); Y = hubs[a][1] + t * (hubs[b][1] - hubs[a][1]) + .05 * Math.sin(Math.PI * t) + .018 * gauss(r); }
    else { X = r(); Y = r(); } } while (X <= 0 || X >= 1 || Y <= 0 || Y >= 1); x[2 * i] = X; x[2 * i + 1] = Y; }
  return x;
}
// drag a point in the unit square drawn on a square canvas
function drag(cv, cb) { let on = false; const at = e => { const b = cv.getBoundingClientRect(); cb(Math.min(.999, Math.max(.001, (e.clientX - b.left) / b.width)), Math.min(.999, Math.max(.001, 1 - (e.clientY - b.top) / b.height))); };
  cv.addEventListener("pointerdown", e => { on = true; cv.setPointerCapture(e.pointerId); at(e); }); cv.addEventListener("pointermove", e => on && at(e)); cv.addEventListener("pointerup", () => on = false); cv.addEventListener("pointercancel", () => on = false); }
const once = fn => { let q = 0; return () => { if (!q) q = requestAnimationFrame(() => { q = 0; fn(); }); }; };
const visible = (el, fn) => new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); fn(); } }, { rootMargin: "300px" }).observe(el);
return { C, rng, gauss, fit, arrow, dot, erfc, pct, pow10, loglog, quadtree, scene, drag, once, visible };
})();
