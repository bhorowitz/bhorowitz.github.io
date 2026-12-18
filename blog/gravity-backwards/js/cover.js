/* The cover: a real quadtree of a clumpy 2D scene, drawn as a radial graph (the whole box in the center, single particles outside). It loops through the three
 * moves of the post: sums go up the tree, the walk for one target comes down, then random descents correct it, different with every roll. */
"use strict";
window.Cover = (() => {
const { C, rng, fit, quadtree, scene, dot } = Kit, N = 420, BETA = .75, SQ = Math.SQRT2, UP = 2600, DOWN = 2600, ROLL = 420, ROLLS = 26, PER = 3, FADE = 900, TOTAL = UP + DOWN + ROLL * ROLLS + FADE;
function mount(cv, btn) {
  const x = scene(N, 12), T = quadtree(x, N, 10), D = Math.max(...T.map(t => t.depth)), r = rng(4); let leaf = 0; T.forEach((t, k) => t.kids.forEach(c => T[c].up = k)); T[0].up = -1;
  (function place(k) { const t = T[k]; if (t.leaf) { t.g = leaf++; return; } t.kids.forEach(place); t.g = t.kids.reduce((a, c) => a + T[c].g, 0) / t.kids.length; })(0); T.forEach(t => { t.a = -Math.PI / 2 + 2 * Math.PI * t.g / leaf; t.r = (t.depth / D) ** .85; });
  let W = 0, H = 0, g, base, at = 0, last = 0, on = !matchMedia("(prefers-reduced-motion: reduce)").matches, seen = true, raf = 0, st, rolls;
  const pos = (r, a) => [W / 2 + r * (Math.min(W, H) / 2 - 12) * Math.cos(a), H / 2 + r * (Math.min(W, H) / 2 - 12) * Math.sin(a)], XY = t => pos(t.r, t.a);
  function edge(c, k) { const t = T[k], p = T[t.up], m = (t.r + p.r) / 2, q = pos(p.r, p.a), e = pos(t.r, t.a); c.moveTo(...q); if (t.up === 0) c.lineTo(...e); else c.bezierCurveTo(...pos(m, p.a), ...pos(m, t.a), ...e); }
  function plan() { const i = Math.floor(r() * N), tx = x[2 * i], ty = x[2 * i + 1], ratio = t => Math.hypot(t.cx - tx, t.cy - ty) / (t.s * SQ), inside = t => tx >= t.x0 && tx < t.x0 + t.s && ty >= t.y0 && ty < t.y0 + t.s; st = new Map(); const take = [];
    (function go(k) { const t = T[k]; if (t.leaf || (!inside(t) && ratio(t) >= BETA)) { st.set(k, "take"); if (!t.leaf) take.push(k); return; } st.set(k, "open"); t.kids.forEach(go); })(0);
    rolls = Array.from({ length: ROLLS }, () => { const E = []; for (const k of take) for (let z = 0; z < PER; z++) { let c = k; while (!T[c].leaf) { const a = T[c], pick = Math.floor(r() * a.n); let j = 0, acc = 0; for (; j < a.kids.length - 1; j++) { acc += T[a.kids[j]].n; if (pick < acc) break; } const q = a.kids[j]; if (r() > Math.min(1, Math.max(1, ratio(a)) / Math.max(1e-9, ratio(T[q]))) * .999) break; E.push(q); c = q; } } return E; }); }
  function size() { [g, W, H] = fit(cv); const d = cv.width / W; base = document.createElement("canvas"); base.width = cv.width; base.height = cv.height; const b = base.getContext("2d"); b.scale(d, d); b.fillStyle = "#050609"; b.fillRect(0, 0, W, H); b.strokeStyle = "#3a4359"; b.lineWidth = 1; b.beginPath(); T.forEach((t, k) => t.up >= 0 && edge(b, k)); b.stroke(); T.forEach(t => dot(b, ...XY(t), t.leaf ? 1.1 : 1.5, "#66708a")); }
  const strokes = (ks, color, lw, al) => { if (!ks.length || al <= 0) return; g.globalAlpha = Math.min(1, al); g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); ks.forEach(k => edge(g, k)); g.stroke(); g.globalAlpha = 1; };
  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(base, 0, 0); const d = cv.width / W; g.setTransform(d, 0, 0, d, 0, 0); g.lineCap = "round"; const t = at, level = Array.from({ length: D + 1 }, () => []); T.forEach((n, k) => n.up >= 0 && level[n.depth].push(k)); let label;
    if (t < UP) { const f = (1 - t / (UP - 300)) * (D + 2) - 1; for (let q = 1; q <= D; q++) { const a = q - f; if (a > 0) strokes(level[q], C.hot, 1.5, Math.max(.12, 1 - a / 3) * Math.min(1, a) * (t > UP - 500 ? (UP - t) / 500 : 1)); } label = "1  Upward pass: sums"; }
    else { const u = t - UP, f = u / (DOWN - 500) * (D + 1), end = Math.max(0, Math.min(1, (TOTAL - t) / FADE)), op = [], tk = []; st.forEach((a, k) => { if (k && T[k].depth <= f) (a === "open" ? op : tk).push(k); }); strokes(op, C.ink, 1.5, .8 * end); strokes(tk, C.b, 1.5, .9 * end);
      if (u > DOWN) { const v = (u - DOWN) / ROLL, old = new Set(); rolls.forEach((E, i) => { const a = v - i; if (a <= 0) return; E.forEach(k => old.add(k)); }); strokes([...old], C.hot, 1.2, .42 * end); rolls.forEach((E, i) => { const a = v - i; if (a > 0 && a < 3.4) strokes(E, "#ffd08a", 2.8, (1 - a / 3.4) * Math.min(1, a * 4) * end); }); }
      g.globalAlpha = end; op.forEach(k => dot(g, ...XY(T[k]), 2.2, C.ink)); tk.forEach(k => dot(g, ...XY(T[k]), T[k].leaf ? 2.2 : 2.4 + .55 * Math.sqrt(T[k].n), C.b)); if (st.get(0) === "open") dot(g, ...XY(T[0]), 3, C.ink); g.globalAlpha = 1; label = u < DOWN ? "2  Downward traversal" : "3  Random corrections"; }
    g.font = "600 13px system-ui, sans-serif"; g.fillStyle = t < UP ? C.hot : t < UP + DOWN ? C.b : C.hot; g.fillText(label, 4, H - 8);
  }
  function frame(now) { raf = 0; if (!on || !seen) { last = 0; return; } if (last) at += Math.min(60, now - last); last = now; if (at >= TOTAL) { at = 0; plan(); } draw(); raf = requestAnimationFrame(frame); }
  const go = () => { btn.textContent = on ? "Pause" : "Play"; if (!raf) raf = requestAnimationFrame(frame); };
  plan(); if (!on) at = TOTAL - FADE - 1; size(); draw(); new ResizeObserver(Kit.once(() => { size(); draw(); })).observe(cv); new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; go(); }).observe(cv); btn.onclick = () => { on = !on; go(); }; go();
  return { seek: t => { on = false; at = t; draw(); }, TOTAL };
}
return { mount };
})();
