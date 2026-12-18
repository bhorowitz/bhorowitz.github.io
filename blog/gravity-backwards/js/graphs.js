/* Three kinds of graph diagram. Walk: the tree walk as a graph, a looping animation. Chain: the leapfrog and its adjoint with real numbers,
 * a looping animation. Wires: from positions to forces, a still. Everything shown is computed here. */
"use strict";
(() => {
const { C, rng, gauss, fit, dot, quadtree, once, visible } = Kit, DIM = "#3a3f4d", SQ = Math.SQRT2;
const num = (v, d = 2) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(d);

// ---- a looping animation with one Pause button. It runs only on screen, and shows its last frame to readers who ask for less motion.
const FOOT = `<div class="gw-foot"><p class="wd-read" aria-live="off"></p><button type="button" data-p="play">Pause</button></div>`;
function loop(root, { first, last, ms, show, again, hold = 4000 }) {
  const btn = root.querySelector('[data-p="play"]'); let k = last(), timer = 0, seen = false, on = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tick = () => { clearTimeout(timer); btn.textContent = on ? "Pause" : "Play"; if (!on || !seen) return; timer = setTimeout(() => { if (k >= last()) { if (again) again(); k = first(); } else k++; show(k); tick(); }, k >= last() ? hold : ms(k)); };
  btn.onclick = () => { on = !on; if (on && k >= last()) { if (again) again(); k = first(); show(k); } tick(); };
  new IntersectionObserver(es => { const v = es[es.length - 1].isIntersecting; if (v && !seen && on) { k = first(); show(k); } seen = v; tick(); }, { threshold: .35 }).observe(root);
  return { redraw: () => show(k), end: () => { k = last(); show(k); } };
}
function arrowLine(g, x0, y0, x1, y1, color, lw, r0 = 0, r1 = 0, head = true) {       // from the rim of one node to the rim of the next
  const d = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / d, v = (y1 - y0) / d, a = x0 + u * r0, b = y0 + v * r0, c = x1 - u * r1, e = y1 - v * r1, h = 5 + lw;
  g.strokeStyle = g.fillStyle = color; g.lineWidth = lw; g.beginPath(); g.moveTo(a, b); g.lineTo(c - (head ? u * h * .8 : 0), e - (head ? v * h * .8 : 0)); g.stroke();
  if (head) { g.beginPath(); g.moveTo(c, e); g.lineTo(c - h * u - h * .5 * v, e - h * v + h * .5 * u); g.lineTo(c - h * u + h * .5 * v, e - h * v - h * .5 * u); g.fill(); }
}

// ================================================================ the walk
// three loose clumps and a few strays, spread enough that every leaf of the tree holds one particle
function loose(N, seed) { const r = rng(seed), x = new Float64Array(2 * N), hub = [[.27, .71, .075], [.74, .3, .07], [.8, .82, .05]]; for (let i = 0; i < N; i++) { const h = hub[i % 4], ok = () => { if (x[2 * i] < .03 || x[2 * i] > .97 || x[2 * i + 1] < .03 || x[2 * i + 1] > .97) return false; for (let j = 0; j < i; j++) if (Math.hypot(x[2 * i] - x[2 * j], x[2 * i + 1] - x[2 * j + 1]) < .035) return false; return true; }; do { x[2 * i] = h ? h[0] + h[2] * gauss(r) : r(); x[2 * i + 1] = h ? h[1] + h[2] * gauss(r) : r(); } while (!ok()); } return x; }
const Walk = { mount(root, mode) {
  const N = 26, x = loose(N, 8), T = quadtree(x, N, 9), depth = Math.max(...T.map(t => t.depth)); const beta = mode === "sto" ? .7 : 1, tx = .56, ty = .47; let seed = 3, ev = [];
  T.forEach((t, k) => t.kids.forEach(c => T[c].up = k)); T[0].up = -1;
  let q = 0; (function place(k) { const t = T[k]; if (t.leaf) { t.gx = q++; return; } t.kids.forEach(place); t.gx = (T[t.kids[0]].gx + T[t.kids[t.kids.length - 1]].gx) / 2; })(0); const leaves = q;
  const mu = Array.from({ length: N }, (_, i) => { const a = 2.2 * x[2 * i] + 1.6 * x[2 * i + 1] + (i % 5) * .35; return [Math.cos(a), Math.sin(a)]; }); T.forEach(t => { t.mu = [0, 0]; for (const i of t.idx) { t.mu[0] += mu[i][0]; t.mu[1] += mu[i][1]; } });
  root.classList.add("wd", "tv", "gw");
  root.innerHTML = `<div class="wd-left"><div class="wd-view"><canvas class="wd-main" aria-label="Particles, the boxes of the tree and the target."></canvas></div></div>
<div class="wd-side"><canvas class="gw-tree" role="img" aria-label="The tree drawn as a graph, the whole box on top and single particles at the bottom. Colors show which nodes the walk opened, accepted or never reached."></canvas>
<p class="gw-key">${{ bh: [["o", C.ink, "opened"], ["f", C.b, "accepted, evaluated"], ["f", DIM, "never reached"]], sto: [["o", C.ink, "opened"], ["f", C.b, "accepted"], ["f", C.hot, "random descent"], ["f", DIM, "never reached"]], adj: [["f", C.hot, "carries or uses the sums of <i>μ</i>"], ["f", C.b, "uses the masses"], ["o", C.ink, "opened"], ["f", DIM, "not used"]] }[mode].map(([s, c, t]) => `<span><i style="${s === "o" ? "border:2px solid " + c : "background:" + c}"></i>${t}</span>`).join("")}${mode === "bh" ? "<span>Numbers: distance / diagonal, compared with β = 1</span>" : mode === "sto" ? "<span>×: how much the swap counts</span>" : ""}</p></div>
${FOOT}`;
  const $ = s => root.querySelector(s), inside = t => tx >= t.x0 && tx < t.x0 + t.s && ty >= t.y0 && ty < t.y0 + t.s, ratio = t => Math.hypot(t.cx - tx, t.cy - ty) / (t.s * SQ);
  function walk(tag) { const out = [], down = [], r = rng(seed); (function go(k) { const t = T[k];
      if (t.leaf) return out.push({ k, act: "leaf", tag, cost: 1, note: "" });
      const f = ratio(t); if (inside(t) || f < beta) { out.push({ k, act: "open", tag, cost: 0, note: inside(t) ? "target inside" : `${f.toFixed(2)} < ${beta}` }); return t.kids.forEach(go); }
      out.push({ k, act: "take", tag, cost: 1, note: `${f.toFixed(2)} ≥ ${beta}` });
      if (mode !== "sto") return; let c = k, P = 1; while (!T[c].leaf) { const a = T[c], pick = Math.floor(r() * a.n); let j = 0, acc = 0; for (; j < a.kids.length - 1; j++) { acc += T[a.kids[j]].n; if (pick < acc) break; } const kid = a.kids[j], p = Math.min(1, Math.max(1, ratio(a)) / Math.max(1e-9, ratio(T[kid]))) * .999;
        if (r() > p) { down.push({ k: c, act: "stop", tag, cost: 0, note: "stop" }); break; } P *= p; down.push({ k: c, act: "swap", kid, tag, cost: a.kids.length + 1, note: `× ${(1 / P).toFixed(1)}` }); P *= T[kid].n / a.n; c = kid; }
    })(0); return [...out, ...down]; }
  function plan() { ev = []; if (mode === "adj") { for (let d = depth; d >= 0; d--) ev.push({ act: "sum", d, cost: 0 }); ev.push(...walk("t"), ...walk("s")); } else ev = walk("t"); }
  function show(k) {
    const st = new Map(), hot = new Set(), path = new Set(); let cost = 0, last = k ? ev[k - 1] : null, level = 99; const second = mode === "adj" && last && last.tag === "s";
    for (let i = 0; i < k; i++) { const e = ev[i]; cost += e.cost; if (e.act === "sum") level = e.d; else if (second && e.tag === "t") continue; else if (e.act === "swap") { T[e.k].kids.forEach(c => hot.add(c)); path.add(e.kid); } else if (e.act !== "stop") st.set(e.k, e.act); }
    const color = second ? C.hot : C.b, cur = last && last.k != null && k < ev.length ? last.k : -1, up = mode === "adj" && last && last.act === "sum";
    { // the boxes on the map
      const [g, w] = fit($(".wd-main")); g.fillStyle = C.bg; g.fillRect(0, 0, w, w); const box = (t, f, s, l) => { if (f) { g.fillStyle = f; g.fillRect(w * t.x0, w * (1 - t.y0 - t.s), w * t.s, w * t.s); } if (s) { g.strokeStyle = s; g.lineWidth = l; g.strokeRect(w * t.x0 + .5, w * (1 - t.y0 - t.s) + .5, w * t.s - 1, w * t.s - 1); } };
      T.forEach(t => box(t, null, "#1b1f29", 1)); st.forEach((a, i) => { if (a === "take") box(T[i], second ? "rgba(242,182,90,.14)" : "rgba(91,157,255,.14)", color, 1.2); else if (a === "open") box(T[i], null, "rgba(233,231,225,.35)", 1); }); hot.forEach(i => box(T[i], "rgba(242,182,90,.15)", C.hot, 1)); if (cur >= 0) box(T[cur], null, C.ink, 2.2);
      for (let i = 0; i < N; i++) { dot(g, w * x[2 * i], w * (1 - x[2 * i + 1]), 2.2, C.ink); if (mode === "adj") arrowLine(g, w * x[2 * i], w * (1 - x[2 * i + 1]), w * x[2 * i] + 11 * mu[i][0], w * (1 - x[2 * i + 1]) - 11 * mu[i][1], "rgba(242,182,90,.75)", 1.1); }
      st.forEach((a, i) => { if (a === "take") dot(g, w * T[i].cx, w * (1 - T[i].cy), 3 + Math.sqrt(T[i].n), color); }); if (!up) { if (cur >= 0) { g.setLineDash([4, 4]); g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.moveTo(w * tx, w * (1 - ty)); g.lineTo(w * T[cur].cx, w * (1 - T[cur].cy)); g.stroke(); g.setLineDash([]); } dot(g, w * tx, w * (1 - ty), 6.5, C.bg); dot(g, w * tx, w * (1 - ty), 5, C.a); g.font = "12px system-ui, sans-serif"; g.fillStyle = C.ink; g.fillText("target", w * tx + 9, w * (1 - ty) + 4); }
    }
    { // the graph
      const [g, w, h] = fit($(".gw-tree")), R = w < 480 ? 4.2 : 7, X = t => 14 + (t.gx + .5) / leaves * (w - 28), Y = t => 30 + t.depth / depth * (h - 44); g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
      T.forEach((t, i) => { if (t.up < 0) return; const p = T[t.up], seen = st.has(i), on = up && t.depth - 1 === level, am = hot.has(i); if (on || (am && path.has(i))) { on ? arrowLine(g, X(t), Y(t), X(p), Y(p), C.hot, 1.6, R, R) : arrowLine(g, X(p), Y(p), X(t), Y(t), C.hot, 2.4, R, R); return; } g.strokeStyle = am ? C.hot : seen ? (st.get(i) === "open" ? "#9a9b98" : color) : "#252a35"; g.lineWidth = seen || am ? 1.5 : 1; g.beginPath(); g.moveTo(X(p), Y(p)); g.lineTo(X(t), Y(t)); g.stroke(); });
      T.forEach((t, i) => { const a = st.get(i), am = hot.has(i), known = mode === "adj" && !a && (up ? t.depth >= level : true) && k > 0; dot(g, X(t), Y(t), R, C.bg); if (a === "open") { g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.arc(X(t), Y(t), R - 1, 0, 7); g.stroke(); } else dot(g, X(t), Y(t), a || am ? R : R * .8, a ? color : am ? C.hot : known && up ? C.hot : DIM);
        if (i === cur) { g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.arc(X(t), Y(t), R + 4, 0, 7); g.stroke(); } });
      g.font = "11px system-ui, sans-serif"; g.fillStyle = C.haze; g.textAlign = "center"; g.fillText("whole box", X(T[0]), 14); g.textAlign = "left";
      if (cur >= 0 && last.note && mode !== "adj") { const t = T[cur], W = g.measureText(last.note).width + 10, lx = X(t) + R + 7 + W > w ? X(t) - R - 7 - W : X(t) + R + 7; g.fillStyle = "#1b2130"; g.fillRect(lx, Y(t) - 9, W, 18); g.fillStyle = C.ink; g.fillText(last.note, lx + 5, Y(t) + 4); }
    }
    const end = k === ev.length, base = ev.filter(e => e.act === "take" || e.act === "leaf").length;
    $(".wd-read").innerHTML = mode === "bh" ? (end ? `Done. ${st.size} of ${T.length} nodes visited, <b>${cost}</b> evaluations instead of ${N}.` : `Evaluations so far: <b>${cost}</b>. One by one it would take ${N}.`)
      : mode === "sto" ? (end ? `This roll: <b>${cost}</b> evaluations, ${base} for Barnes–Hut and ${cost - base} for the dice. The next roll takes other paths.` : `Barnes–Hut stopped at the blue nodes, after ${base} evaluations. The dice add <b>${cost - base}</b> so far.`)
      : end ? `Done. One tree, one sweep up, two identical walks down: both halves of the gradient for <b>${cost}</b> evaluations instead of ${2 * N}.` : up || !k ? "<b>1.</b> The sums of <i>μ</i> go up the tree, once." : second ? "<b>3.</b> Second walk, with the sums of <i>μ</i>: the source half." : "<b>2.</b> First walk, with the masses: the target half.";
  }
  plan(); visible(root, () => { const base = () => ev.filter(e => e.act !== "swap" && e.act !== "stop").length, last = () => ev.length;
    const A = loop(root, { first: () => mode === "sto" ? base() : 0, last, show, again: mode === "sto" ? () => { seed++; plan(); } : null, hold: mode === "sto" ? 2600 : 4500, ms: k => mode === "bh" ? 600 : mode === "sto" ? 800 : k <= depth ? 750 : ev[k] && ev[k - 1].tag !== ev[k].tag ? 1100 : 170 });
    new ResizeObserver(once(A.redraw)).observe(root); });
  return { T, get ev() { return ev; } };
} };

// ================================================================ the chain: separation x of two particles that attract each other, one dimension
const EPS = .7, DT = .6, f = x => -x / (x * x + EPS * EPS) ** 1.5, df = x => (2 * x * x - EPS * EPS) / (x * x + EPS * EPS) ** 2.5;
function run(x0, v0, K, goal) { // nodes in forward order; ops: what made them
  const X = [x0], V = [v0], ops = []; for (let s = 0; s < K; s++) { V.push(V[V.length - 1] + DT / 2 * f(X[s])); ops.push(["kick", s, 2 * s]); X.push(X[s] + DT * V[2 * s + 1]); ops.push(["drift", s, 2 * s + 1]); V.push(V[2 * s + 1] + DT / 2 * f(X[s + 1])); ops.push(["kick", s + 1, 2 * s + 1]); }
  return { X, V, ops, L: .5 * (X[K] - goal) ** 2 };
}
function adjoint(r, K, goal) { // lam[s], mu[j] accumulate; snap after every reversed op
  const lam = Array(K + 1).fill(null), mu = Array(2 * K + 1).fill(null), log = []; lam[K] = r.X[K] - goal; mu[2 * K] = 0; log.push({ kind: "loss", lam: [...lam], mu: [...mu] });
  for (let i = r.ops.length - 1; i >= 0; i--) { const [k, s, j] = r.ops[i]; let a, b, c;
    if (k === "kick") { a = lam[s] || 0; c = mu[j + 1]; b = DT / 2 * df(r.X[s]) * c; lam[s] = a + b; mu[j] = c; } else { a = mu[j]; c = lam[s + 1]; b = DT * c; mu[j] = a + b; lam[s] = c; }
    log.push({ kind: k, s, j, a, b, c, i, lam: [...lam], mu: [...mu] }); }
  return { lam, mu, log };
}
const Chain = { run, adjoint, mount(root) {
  const goal = .4, x0 = 1.6; let K = 2, r, A;
  root.classList.add("wd", "tv", "gr"); root.innerHTML = `<canvas class="gr-cv" role="img" aria-label="Graph of a leapfrog integration. Positions on the upper row, velocities on the lower row, joined by kicks and drifts. Values flow right, gradients flow back along the same lines."></canvas>
${FOOT}`;
  const $ = s => root.querySelector(s);
  function plan() { K = $(".gr-cv").clientWidth > 560 ? 2 : 1; r = run(x0, .1, K, goal); A = adjoint(r, K, goal); }
  const last = () => r.ops.length + 1 + A.log.length;
  function show(k) {
    const [g, w, h] = fit($(".gr-cv")), nf = Math.min(k, r.ops.length), loss = k > r.ops.length, nb = Math.max(0, k - r.ops.length - 1), cur = nb ? A.log[nb - 1] : null, S = cur || { lam: [], mu: [] }, cols = 3 * K + 2, R = w < 560 ? 19 : 25, pad = R + (w < 560 ? 4 : 14), cx = c => pad + c / (cols - 1) * (w - 2 * pad), yx = h * .27, yv = h * .7;
    g.fillStyle = C.bg; g.fillRect(0, 0, w, h); const px = s => cx(s ? 3 * s - 1 : 0), pv = j => cx(j ? (j % 2 ? (3 * (j - 1) / 2 + 1) : 3 * j / 2) : 0), OP = r.ops; const rail = "#4a4f5c", back = i => cur && cur.i != null && i >= cur.i, now = i => cur && cur.i === i;
    // identity wires along the two rows
    for (let i = 0; i < OP.length; i++) { const [kd, s, j] = OP[i], done = i < nf, b = back(i), col = b ? C.hot : done ? (i === nf - 1 && !loss ? C.ink : "#8d8f8d") : "#2a2f3b", lw = now(i) || (i === nf - 1 && !loss) ? 2.6 : 1.5;
      const L = kd === "kick" ? [pv(j), yv, pv(j + 1), yv] : [px(s), yx, px(s + 1), yx], D = kd === "kick" ? [px(s), yx, pv(j + 1), yv] : [pv(j), yv, px(s + 1), yx];
      for (const [q, e] of [L, D].entries()) { b ? arrowLine(g, e[2], e[3], e[0], e[1], col, lw, R, R + 1) : arrowLine(g, ...e, col, lw, R, R + 1); if (q) { const t = kd === "kick" ? (b ? "½Δt F′" : "½Δt F") : "Δt", mx = (e[0] + e[2]) / 2, my = (e[1] + e[3]) / 2; g.font = (w < 560 ? "10px" : "12px") + " system-ui, sans-serif"; const tw = g.measureText(t).width + 8; g.fillStyle = C.bg; g.fillRect(mx - tw / 2, my - 9, tw, 18); g.fillStyle = col === "#2a2f3b" ? "#666b78" : col; g.textAlign = "center"; g.fillText(t, mx, my + 4); } } }
    // loss
    const lx = cx(cols - 1); { const col = nb ? C.hot : loss ? C.ink : "#2a2f3b"; nb ? arrowLine(g, lx, (yx + yv) / 2, px(K), yx, col, cur.kind === "loss" ? 2.6 : 1.5, R, R + 1) : arrowLine(g, px(K), yx, lx, (yx + yv) / 2, col, loss ? 2.6 : 1.5, R, R + 1); }
    const node = (X, Y, name, idx, val, gr, gname, lit, stored) => { g.fillStyle = val == null ? "#11141b" : "#1b2130"; g.strokeStyle = lit ? C.hot : val == null ? "#2a2f3b" : stored ? C.b : "#6b7080"; g.lineWidth = lit ? 2.6 : 1.5; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); g.stroke(); g.textAlign = "center"; g.fillStyle = val == null ? "#5a5f6c" : C.ink; g.font = (w < 560 ? "11px" : "13px") + " system-ui, sans-serif"; g.fillText(val == null ? "" : num(val), X, Y + 5);
      g.fillStyle = C.haze; g.font = "italic " + (w < 560 ? "11px" : "13px") + " Georgia, serif"; const up = name === "x"; g.fillText(name + idx, X, up ? Y - R - 7 : Y + R + 16); if (gr != null) { g.fillStyle = C.hot; g.font = "600 " + (w < 560 ? "11px" : "13px") + " system-ui, sans-serif"; g.fillText(gname + " " + num(gr), X, up ? Y - R - 23 : Y + R + 33); } };
    const SUBS = "₀₁₂₃₄₅₆₇", hf = j => j % 2 ? SUBS[(j - 1) / 2] + "₊½" : SUBS[j / 2];
    for (let s = 0; s <= K; s++) { const made = s === 0 || nf >= 3 * (s - 1) + 2; node(px(s), yx, "x", SUBS[s], made ? r.X[s] : null, S.lam[s], "λ", cur && (cur.kind === "kick" ? cur.s === s : cur.kind === "drift" ? cur.s === s : s === K), made); }
    for (let j = 0; j <= 2 * K; j++) { const made = j === 0 || nf >= (j % 2 ? 3 * (j - 1) / 2 + 1 : 3 * j / 2); node(pv(j), yv, "v", hf(j), made ? r.V[j] : null, S.mu[j], "μ", cur && cur.kind !== "loss" && cur.j === j, false); }
    { const Y = (yx + yv) / 2; g.fillStyle = loss ? "#1b2130" : "#11141b"; g.strokeStyle = loss ? C.ink : "#2a2f3b"; g.lineWidth = 1.5; g.beginPath(); g.rect(lx - R, Y - R * .75, 2 * R, R * 1.5); g.fill(); g.stroke(); g.textAlign = "center"; g.fillStyle = C.ink; g.font = (w < 560 ? "11px" : "13px") + " system-ui, sans-serif"; if (loss) g.fillText(num(r.L), lx, Y + 5); g.fillStyle = C.haze; g.font = "italic 13px Georgia, serif"; g.fillText("L", lx, Y + R * .75 + 16); }
    g.font = "12px system-ui, sans-serif"; g.textAlign = "left"; g.fillStyle = nb ? C.hot : C.haze; g.textAlign = "center"; g.fillText(nb ? "← gradients" : "values →", w / 2, h - 8); g.textAlign = "left";
    let t; const op = nf ? OP[nf - 1] : null, v = j => `<i>v</i>${hf(j)}`, X = s => `<i>x</i>${SUBS[s]}`, Lm = s => `<i>λ</i>${SUBS[s]}`, M = j => `<i>μ</i>${hf(j)}`;
    if (!k) t = `Two particles attract each other: <i>x</i> is their distance, <i>v</i> how fast it changes. The distance should end at ${goal}.`;
    else if (!loss) t = op[0] === "kick" ? `<b>Kick.</b> The force at ${X(op[1])} changes the velocity.` : `<b>Drift.</b> The velocity changes the distance. ${X(op[1] + 1)} is kept for the way back (blue ring).`;
    else if (!nb) t = `<b>Compare.</b> The distance ended at ${num(r.X[K])} instead of ${goal}: <i>L</i> = ${num(r.L)}. Now the same lines run backwards.`;
    else if (cur.kind === "loss") t = `<b>Start at the end.</b> ${Lm(K)} is the miss, ${num(cur.lam[K])}. The last velocity doesn't enter <i>L</i>, so ${M(2 * K)} = 0.`;
    else if (nb === A.log.length) { const e = 1e-4, Lp = (run(x0 + e, .1, K, goal).L - run(x0 - e, .1, K, goal).L) / (2 * e), Vp = (run(x0, .1 + e, K, goal).L - run(x0, .1 - e, K, goal).L) / (2 * e); t = `<b>Done.</b> One pass back gives ${Lm(0)} = <b>${num(A.lam[0], 3)}</b> and ${M(0)} = <b>${num(A.mu[0], 3)}</b>. Nudging the start by hand and running again gives ${num(Lp, 3)} and ${num(Vp, 3)}.`; }
    else t = cur.kind === "kick" ? `<b>Kick, backwards.</b> ${X(cur.s)} fed this kick, so ${Lm(cur.s)} gains ½Δ<i>t</i> <i>F</i>′(${X(cur.s)}) ${M(cur.j + 1)}. That is what ${X(cur.s)} was kept for.` : `<b>Drift, backwards.</b> ${v(cur.j)} moved the particles, so ${M(cur.j)} gains Δ<i>t</i> ${Lm(cur.s + 1)}.`;
    $(".wd-read").innerHTML = t;
  }
  let W = 0; visible(root, () => { plan(); const A1 = loop(root, { first: () => 0, last, show, hold: 6500, ms: k => k === 0 ? 2600 : k < r.ops.length ? 900 : k <= r.ops.length + 1 ? 2600 : 1700 });
    new ResizeObserver(once(() => { const w = $(".gr-cv").clientWidth; if (w === W) return; W = w; const n = K; plan(); n === K ? A1.redraw() : A1.end(); })).observe(root); });
} };

// ================================================================ the wires: every force depends on every position
const POS = [0, .55, 1.0, 1.75, 2.3], E2 = .35 ** 2, kp = d => (E2 - 2 * d * d) / (d * d + E2) ** 2.5, MU = { smooth: [.8, .95, 1.05, 1.2, 1.3] };
function wires(mu) { const n = POS.length, J = POS.map((a, i) => POS.map((b, k) => i === k ? 0 : kp(b - a))); for (let i = 0; i < n; i++) J[i][i] = -J[i].reduce((a, b) => a + b, 0); return { J, target: POS.map((_, k) => J[k][k] * mu[k]), source: POS.map((_, k) => POS.reduce((a, _, i) => i === k ? a : a + J[i][k] * mu[i], 0)) }; }
const Wires = { wires, POS, mount(root) {
  const n = POS.length, k = 2, mu = MU.smooth, W = wires(mu); root.classList.add("wd", "wr");
  root.innerHTML = [["first", "Our first version", `follows only the line to the particle's own force and finds <b>${num(W.target[k])}</b>.`], ["all", "The gradient", `needs the other four as well. They bring ${num(W.source[k])}, and the sum is <b>${num(W.target[k] + W.source[k])}</b>.`]].map(([w, t, c]) => `<figure><canvas class="gr-cv" data-w="${w}" role="img" aria-label="${t}: five positions on top, five forces below. ${w === "all" ? "All five lines into the third position are drawn." : "Only the line from the third force to the third position is drawn, the others are dashed."}"></canvas><figcaption><b>${t}</b> ${c}</figcaption></figure>`).join("");
  function paint(cv) {
    const [g, w, h] = fit(cv), R = w < 420 ? 17 : 21, X = i => w * (.1 + .8 * i / (n - 1)), yx = 56, yf = h - 50, all = cv.dataset.w === "all", font = (w < 420 ? "11px" : "12px") + " system-ui, sans-serif"; if (!w) return;
    g.fillStyle = C.bg; g.fillRect(0, 0, w, h); const vals = POS.map((_, i) => W.J[i][k] * mu[i]), top = Math.max(...vals.map(Math.abs)); g.strokeStyle = "#1d212b"; g.lineWidth = 1; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== k) { g.beginPath(); g.moveTo(X(a), yx + R); g.lineTo(X(b), yf - R); g.stroke(); }
    for (let i = 0; i < n; i++) { const own = i === k, on = own || all; g.setLineDash(on ? [] : [4, 5]); arrowLine(g, X(i), yf, X(k), yx, on ? (own ? C.b : C.hot) : "#6b5f49", on ? 1.4 + 3.2 * Math.abs(vals[i]) / top : 1.2, R, R + 2, on); g.setLineDash([]); }
    g.font = font; g.textAlign = "center"; for (let i = 0; i < n; i++) { const own = i === k; if (!own && !all) continue; const t = own ? .5 : .3, x = X(i) + t * (X(k) - X(i)), y = yf - R + t * (yx - yf + 2 * R), s = (vals[i] >= 0 ? "+" : "") + num(vals[i], 1), tw = g.measureText(s).width + 8; g.fillStyle = C.bg; g.fillRect(x - tw / 2, y - 8, tw, 16); g.fillStyle = own ? C.b : C.hot; g.fillText(s, x, y + 4); }
    const nd = (x, y, name, i, c) => { g.fillStyle = "#1b2130"; g.strokeStyle = c || "#555a68"; g.lineWidth = c ? 2.6 : 1.4; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke(); g.fillStyle = C.ink; g.font = "italic 15px Georgia, serif"; g.fillText(name + "₁₂₃₄₅"[i], x, y + 5); };
    for (let i = 0; i < n; i++) { nd(X(i), yx, "x", i, i === k ? C.ink : null); nd(X(i), yf, "F", i, i === k ? C.b : all ? C.hot : null); g.font = font; g.fillStyle = C.haze; g.fillText((i ? "" : "μ = ") + num(mu[i]), X(i), yf + R + 17); }
    g.font = "600 14px system-ui, sans-serif"; g.fillStyle = all ? C.ink : C.b; g.fillText(num(W.target[k] + (all ? W.source[k] : 0)), X(k), yx - R - 10); g.textAlign = "left"; g.font = "11px system-ui, sans-serif"; g.fillStyle = C.haze; g.fillText("positions", 8, 16);
  }
  visible(root, () => new ResizeObserver(once(() => root.querySelectorAll("canvas").forEach(paint))).observe(root));
} };
// ================================================================ brute force against the graph: the same sums for every target, side by side
const Versus = { mount(root) {
  const N = 40, x = loose(N, 8), T = quadtree(x, N, 9), depth = Math.max(...T.map(t => t.depth)), beta = 1, order = []; T.forEach((t, k) => t.kids.forEach(c => T[c].up = k)); T[0].up = -1;
  (function place(k) { const t = T[k]; if (t.leaf) { t.gx = order.length; order.push(t.idx[0]); return; } t.kids.forEach(place); t.gx = (T[t.kids[0]].gx + T[t.kids[t.kids.length - 1]].gx) / 2; })(0); const M = order.length;
  const walks = order.map(i => { const tx = x[2 * i], ty = x[2 * i + 1], out = []; (function go(k) { const t = T[k], far = !(tx >= t.x0 && tx < t.x0 + t.s && ty >= t.y0 && ty < t.y0 + t.s) && Math.hypot(t.cx - tx, t.cy - ty) / (t.s * SQ) >= beta; if (t.leaf ? t.idx[0] !== i : far) out.push(k); else t.kids.forEach(go); })(0); return out; }), all = walks.reduce((a, w) => a + w.length, 0);
  root.classList.add("wd", "tv", "wr", "vs"); root.innerHTML = `<figure><canvas class="gr-cv" data-w="brute" role="img" aria-label="Every particle on top is joined to every gradient below."></canvas><figcaption><b>Brute force</b> One line for every pair. <span class="vs-n" data-n="brute"></span></figcaption></figure><figure><canvas class="gr-cv" data-w="tree" role="img" aria-label="The particles on top are joined to a tree that hangs below them. Each gradient at the bottom is joined to a few nodes of the tree."></canvas><figcaption><b>Graph</b> Sums go through the tree, then a few lines to each target. <span class="vs-n" data-n="tree"></span></figcaption></figure>${FOOT}`;
  const $ = s => root.querySelector(s), last = () => depth + 1 + M;
  function show(k) { const up = k <= depth, level = depth - k + 1, done = Math.max(0, k - depth - 1), cur = done && k < last() ? done - 1 : -1;
    for (const cv of root.querySelectorAll("canvas")) { const [g, w, h] = fit(cv); if (!w) continue; const tree = cv.dataset.w === "tree", X = q => 10 + (q + .5) / M * (w - 20), y0 = 30, yb = h - 26, hang = h * .5, Y = t => t.leaf ? y0 : y0 + (1 - t.depth / depth) * hang + 10; g.fillStyle = C.bg; g.fillRect(0, 0, w, h);
      if (tree) T.forEach((t, i) => { if (t.up < 0) return; const p = T[t.up], on = k > 0 && (done > 0 || t.depth >= level), now = up && k && t.depth === level; g.strokeStyle = on ? C.hot : "#252a35"; g.globalAlpha = on ? (now ? 1 : .55) : 1; g.lineWidth = now ? 2 : 1.1; g.beginPath(); g.moveTo(X(t.gx), Y(t)); g.lineTo(X(p.gx), Y(p)); g.stroke(); g.globalAlpha = 1; });
      const fan = (q, c, a, lw) => { g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = lw; g.beginPath(); if (tree) for (const n of walks[q]) { g.moveTo(X(T[n].gx), Y(T[n])); g.lineTo(X(q), yb); } else for (let j = 0; j < M; j++) if (j !== q) { g.moveTo(X(j), y0); g.lineTo(X(q), yb); } g.stroke(); g.globalAlpha = 1; };
      for (let q = 0; q < done; q++) if (q !== cur) fan(q, C.b, tree ? .3 : .16, 1); if (cur >= 0) fan(cur, C.ink, .95, 1.3);
      if (tree) T.forEach((t, i) => { if (!t.leaf) dot(g, X(t.gx), Y(t), cur >= 0 && walks[cur].includes(i) ? 4.5 : 3, cur >= 0 && walks[cur].includes(i) ? C.ink : k && (done || t.depth >= level - 1) ? C.hot : DIM); });
      for (let q = 0; q < M; q++) { dot(g, X(q), y0, 2.6, C.hot); dot(g, X(q), yb, q === cur ? 4.5 : 2.6, q < done ? (q === cur ? C.ink : C.b) : DIM); } g.font = "11px system-ui, sans-serif"; g.fillStyle = C.haze; g.fillText("incoming, one μ per particle", 6, 14); g.fillText("outgoing, one gradient per particle", 6, h - 6); }
    const nt = walks.slice(0, done).reduce((a, w) => a + w.length, 0); $('[data-n="brute"]').innerHTML = `So far: <b>${done * (M - 1)}</b>.`; $('[data-n="tree"]').innerHTML = `So far: <b>${nt}</b>.`;
    $(".wd-read").innerHTML = k >= last() ? `The same ${M} gradients: <b>${M * (M - 1)}</b> evaluations on the left, <b>${all}</b> on the right, where a box stands in for its particles.` : !k ? `${M} particles, each with an incoming vector <i>μ</i>.` : up ? "First the sums of <i>μ</i> go through the tree. That happens once." : "Now one target after the other collects its gradient."; }
  visible(root, () => { const A = loop(root, { first: () => 0, last, show, hold: 6000, ms: k => k <= depth ? 450 : 190 }); new ResizeObserver(once(A.redraw)).observe(root); });
  return { all, M };
} };
window.Graphs = { Walk, Chain, Wires, Versus };
})();
