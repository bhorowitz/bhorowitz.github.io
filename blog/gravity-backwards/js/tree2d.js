/* Barnes-Hut opened for one particle, and the stochastic version of Madan et al. (2025) on the same tree.
 * Positions live in the unit square, the force law is the three-dimensional 1/r^2 one (Plummer softened), so errors behave as in the
 * real code. The far field criterion is the code's: accept a node when distance / diagonal >= beta.
 * Two questions can be asked: the force on one particle, or the energy of all of them (sum of 1/r over pairs). The expected error of a
 * stochastic total is the root of the summed squared errors per particle, because the draws are independent and unbiased. */
"use strict";
window.Tree2D = (() => {
const { C, rng, fit, arrow, dot, pct, loglog, quadtree, scene, drag, once, visible } = Kit, N = 1400, EPS2 = .004 ** 2;
const HTML = `
<div class="wd-left"><div class="wd-view"><canvas class="wd-main" aria-label="Particles with the tree cells used for one target particle. Drag to move the target."></canvas></div>
  <figure class="pm-chart" data-q="energy"><canvas class="wd-sum"></canvas><figcaption>The errors added up, one particle after another, relative to the total energy. <span data-only="sto">Faint: other draws.</span></figcaption></figure>
</div>
<div class="wd-side">
  <fieldset><legend>Compute</legend><button type="button" data-v="force" aria-pressed="true">Force on one particle</button><button type="button" data-v="energy" aria-pressed="false">Energy of all particles</button></fieldset>
  <fieldset><legend>Method</legend><button type="button" data-m="det" aria-pressed="true">Barnes–Hut</button><button type="button" data-m="sto" aria-pressed="false">Stochastic</button></fieldset>
  <div class="tv-sliders"><label><b>Opening parameter β <output data-o="b"></output></b><input type="range" data-i="b" min="0.5" max="4" step="0.1" value="1.2"></label>
  <label data-only="sto"><b>Samples per cell <output data-o="s"></output></b><input type="range" data-i="s" min="0" max="6" step="1" value="0"></label></div>
  <div data-only="sto"><button type="button" data-do="draw">Draw again</button></div>
  <p class="wd-read" aria-live="polite"></p>
  <p class="wd-why"></p>
  <figure class="pm-chart"><canvas class="wd-chart"></canvas><figcaption>Error against work, <span data-q="force">averaged over 60 targets</span><span data-q="energy">for the total energy</span>. The larger dot is the current setting.</figcaption></figure>
</div>`;
const kForce = (dx, dy, m, o) => { const r2 = dx * dx + dy * dy + EPS2, w = m / (r2 * Math.sqrt(r2)); o[0] += w * dx; o[1] += w * dy; }, kPot = (dx, dy, m, o) => { o[0] += m / Math.sqrt(dx * dx + dy * dy + EPS2); };
let kern = kForce; const withPot = f => { kern = kPot; try { return f(); } finally { kern = kForce; } };
function direct(x, tx, ty, self) { const o = [0, 0]; for (let i = 0; i < N; i++) if (i !== self) kern(x[2 * i] - tx, x[2 * i + 1] - ty, 1, o); return o; }
function nodeF(nd, tx, ty, self, x, o, s) {      // a leaf is summed exactly, without the target itself
  if (nd.leaf) { for (const i of nd.idx) if (i !== self) kern(x[2 * i] - tx, x[2 * i + 1] - ty, s, o); return nd.idx.length; }
  kern(nd.cx - tx, nd.cy - ty, nd.n * s, o); return 1;
}
const ratio = (nd, tx, ty) => { const a = nd.cx - tx, b = nd.cy - ty; return Math.sqrt(a * a + b * b) / (nd.s * Math.SQRT2); };
const inside = (nd, tx, ty) => tx >= nd.x0 && tx < nd.x0 + nd.s && ty >= nd.y0 && ty < nd.y0 + nd.s;
function walk(T, tx, ty, beta) { const out = [], st = [0]; while (st.length) { const nd = T[st.pop()]; if (nd.leaf || (!inside(nd, tx, ty) && ratio(nd, tx, ty) >= beta)) out.push(nd); else st.push(...nd.kids); } return out; }
// Each sample walks from an accepted cell toward one of its particles. At every step it swaps the cell's contribution for that of its
// children, divided by the probability of having got there; a roulette with the ratio of far-field ratios decides when to stop.
function correct(T, root, tx, ty, self, x, S, r, o, trace) {
  let work = 0; for (let s = 0; s < S; s++) { let nd = root, P = 1; while (!nd.leaf) {
    const pick = Math.floor(r() * nd.n); let k = 0, acc = 0; for (; k < nd.kids.length - 1; k++) { acc += T[nd.kids[k]].n; if (pick < acc) break; } const kid = T[nd.kids[k]];
    const p = Math.min(1, Math.max(1, ratio(nd, tx, ty)) / Math.max(1e-9, ratio(kid, tx, ty))) * .999; if (r() > p) break; P *= p;
    for (const c of nd.kids) work += nodeF(T[c], tx, ty, self, x, o, 1 / (P * S)); kern(nd.cx - tx, nd.cy - ty, -nd.n / (P * S), o); work++;
    P *= kid.n / nd.n; if (trace) trace.push([nd, kid]); nd = kid; } }
  return work;
}
function solve(T, x, tx, ty, self, beta, S, r, trace) { const o = [0, 0], cells = walk(T, tx, ty, beta); let work = 0; for (const nd of cells) { work += nodeF(nd, tx, ty, self, x, o, 1); if (S && !nd.leaf) work += correct(T, nd, tx, ty, self, x, S, r, o, trace); } return { f: o, cells, work }; }

function mount(root) {
  root.classList.add("wd", "tv"); root.innerHTML = HTML; const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const x = scene(N, 5), T = quadtree(x, N); let mode = "det", beta = 1.2, S = 1, tx = .42, ty = .52, seed = 1, cloud = [], curves, what = "force", en = null, rest = 0; const memo = { force: null, energy: null };
  const targets = Array.from({ length: 60 }, (_, i) => i * 23 % N), exact = targets.map(i => direct(x, x[2 * i], x[2 * i + 1], i)), norm = Math.sqrt(exact.reduce((a, f) => a + f[0] ** 2 + f[1] ** 2, 0));
  function score(b, s) { const r = rng(99); let e = 0, w = 0; const R = s ? 8 : 1; targets.forEach((i, k) => { for (let q = 0; q < R; q++) { const a = solve(T, x, x[2 * i], x[2 * i + 1], i, b, s, r); e += ((a.f[0] - exact[k][0]) ** 2 + (a.f[1] - exact[k][1]) ** 2) / R; w += a.work / R; } }); return [w / targets.length, Math.sqrt(e) / norm]; }
  // ---- the energy of all particles: error of every particle's potential, in units of the total
  const order = Array.from({ length: N }, (_, i) => i); { const r = rng(4); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
  let pot = null, potSum = 0; const potential = () => { if (!pot) { pot = withPot(() => order.map(i => direct(x, x[2 * i], x[2 * i + 1], i)[0])); potSum = pot.reduce((a, b) => a + b, 0); } };
  function energy(b, s, r, n = N) { potential(); return withPot(() => { const e = new Float64Array(n); let w = 0; for (let k = 0; k < n; k++) { const i = order[k], a = solve(T, x, x[2 * i], x[2 * i + 1], i, b, s, r); e[k] = (a.f[0] - pot[k]) / potSum; w += a.work; } return { e, work: w / n }; }); }
  const total = e => e.reduce((a, b) => a + b, 0);
  function scoreE(b, s) { if (!s) { const a = energy(b, 0); return [a.work, Math.abs(total(a.e))]; } const n = 350, R = Math.max(1, 8 / s), r = rng(99); let v = 0, w = 0; for (let q = 0; q < R; q++) { const a = energy(b, s, r, n); v += a.e.reduce((p, c) => p + c * c, 0) / R; w += a.work / R; } return [w, Math.sqrt(v * N / n)]; }
  const ref = () => direct(x, tx, ty, -1);
  function redraw() {
    if (what === "energy") { const D = Math.max(1, Math.floor(6 / S)); en = { det: energy(beta, 0), sto: mode === "sto" ? Array.from({ length: D }, (_, i) => energy(beta, S, rng(seed * 7919 + 13 + 31 * i))) : [] }; paintE(); return; }
    cloud = []; if (mode === "sto") { const r = rng(1000 + seed); for (let i = 0; i < 150; i++) cloud.push(solve(T, x, tx, ty, -1, beta, S, r).f); } paint(); }
  const draw = once(redraw), LOW = "#4fd0c0", HIGH = C.a;
  function paintE() {
    const [g, w] = fit($(".wd-main")), now = mode === "sto" ? en.sto[0] : en.det; g.fillStyle = C.bg; g.fillRect(0, 0, w, w);
    const abs = Array.from(now.e, Math.abs).sort((p, q) => p - q), top = abs[Math.floor(.85 * N)] || 1; let low = 0;
    for (let k = 0; k < N; k++) { const i = order[k], v = now.e[k]; if (v < 0) low++; g.globalAlpha = .25 + .75 * Math.min(1, Math.abs(v) / top); dot(g, w * x[2 * i], w * (1 - x[2 * i + 1]), 2.3, v < 0 ? LOW : HIGH); } g.globalAlpha = 1;
    g.fillStyle = "rgba(5,6,9,.8)"; g.fillRect(8, 8, 206, 46); g.font = "12px system-ui, sans-serif"; dot(g, 20, 22, 4.5, LOW); dot(g, 20, 41, 4.5, HIGH); g.fillStyle = C.ink; g.fillText("this particle's energy is too low", 31, 26); g.fillText("too high", 31, 45);
    // running sum
    const [h, W, H] = fit($(".wd-sum")); h.fillStyle = C.bg; h.fillRect(0, 0, W, H); const run = e => { let a = 0; return Array.from(e, v => a += v); }, det = run(en.det.e), sto = en.sto.map(a => run(a.e)), all = [det, ...sto].flat(); let lo = Math.min(0, ...all.filter((_, i) => i % 7 === 0)), hi = Math.max(0, ...all.filter((_, i) => i % 7 === 0)); const pad = .16 * (hi - lo); lo -= pad; hi += pad * 1.6;
    const X = k => 8 + k / N * (W - 16), Y = v => H - 6 - (v - lo) / (hi - lo) * (H - 12), line = (a, c, lw, al) => { h.strokeStyle = c; h.lineWidth = lw; h.globalAlpha = al; h.beginPath(); h.moveTo(X(0), Y(0)); for (let k = 0; k < N; k += 4) h.lineTo(X(k + 1), Y(a[k])); h.lineTo(X(N), Y(a[N - 1])); h.stroke(); h.globalAlpha = 1; };
    h.strokeStyle = C.haze; h.lineWidth = 1; h.setLineDash([3, 3]); h.beginPath(); h.moveTo(8, Y(0)); h.lineTo(W - 8, Y(0)); h.stroke(); h.setLineDash([]); sto.slice(1).forEach(a => line(a, C.hot, 1, .35)); line(det, C.b, 2.2, 1); if (sto.length) line(sto[0], C.hot, 2, 1);
    h.font = "11px system-ui, sans-serif"; h.fillStyle = C.haze; h.fillText("exact", 10, Y(0) - 6); h.fillStyle = C.ink; h.textAlign = "right"; const q = Math.round(.62 * N); h.fillText("Barnes–Hut", X(q) - 10, Y(det[q]) + 14); if (sto.length) h.fillText("stochastic", W - 10, Y(Math.max(...sto.map(a => a[N - 1]))) - 8); h.textAlign = "left";
    const pl = Math.round(100 * low / N), small = v => v < 1e-5 ? "less than 0.001%" : pct(v);
    $(".wd-read").innerHTML = `<b>${Math.round(now.work)}</b> evaluations per particle. <b>${pl}%</b> of the particles come out too low, <b>${100 - pl}%</b> too high. Total energy off by <b>${small(Math.abs(total(now.e)))}</b>` + (mode === "sto" ? `. For the error typical of this setting, Barnes–Hut needs <b data-need>…</b> evaluations per particle.` : ", the same every time.");
    labels();
  }
  function labels() {
    const W = { "force det": "", "energy det": "Barnes–Hut errs in the same direction for nearly every particle, so 1,400 small errors pile up in the total. Press <b>Stochastic</b> to compare.",
      "force sto": "<b>Why the stochastic tree loses here.</b> One particle's force has to be right by itself. Nothing cancels the noise of a draw, so it replaces the error of Barnes–Hut with one of similar size, for more work.",
      "energy sto": "<b>Why the stochastic tree wins here.</b> The total adds up 1,400 errors. Those of Barnes–Hut nearly all have the same sign, so they pile up. The random ones miss in both directions, and mostly cancel. So this tree can stay coarse, with a small β, and still get the total right." }[what + " " + mode];
    $(".wd-why").innerHTML = W; $(".wd-why").hidden = !W;
    $('[data-o="b"]').textContent = beta.toFixed(1); $('[data-o="s"]').textContent = S; clearTimeout(rest); if (memo[what] && (mode === "det" || memo[what].sto[what === "energy" ? S : beta.toFixed(1)])) chart(); else rest = setTimeout(chart, 180);
  }
  function paint() {
    const [g, w] = fit($(".wd-main")), X = v => v * w, Y = v => (1 - v) * w; g.fillStyle = C.bg; g.fillRect(0, 0, w, w);
    const trace = [], a = solve(T, x, tx, ty, -1, beta, mode === "sto" ? S : 0, rng(seed * 7919 + 13), trace), f0 = ref(), F = Math.hypot(...f0);
    let cells = 0, single = 0; g.fillStyle = "rgba(233,231,225,.5)"; for (let i = 0; i < N; i++) g.fillRect(X(x[2 * i]) - .8, Y(x[2 * i + 1]) - .8, 1.6, 1.6);
    for (const nd of a.cells) { if (nd.leaf) { single++; dot(g, X(nd.cx), Y(nd.cy), 1.5, C.ink); continue; } cells++; g.fillStyle = "rgba(91,157,255,.10)"; g.fillRect(X(nd.x0), Y(nd.y0 + nd.s), w * nd.s, w * nd.s); g.strokeStyle = "rgba(91,157,255,.75)"; g.lineWidth = 1; g.strokeRect(X(nd.x0) + .5, Y(nd.y0 + nd.s) + .5, w * nd.s - 1, w * nd.s - 1); dot(g, X(nd.cx), Y(nd.cy), 1.6 + 1.1 * Math.sqrt(Math.log2(nd.n)), C.b); }
    if (mode === "sto") for (const [p, c] of trace.slice(0, 900)) { g.strokeStyle = C.hot; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X(p.cx), Y(p.cy)); g.lineTo(X(c.cx), Y(c.cy)); g.stroke(); dot(g, X(c.cx), Y(c.cy), 2, C.hot); }
    arrow(g, X(tx), Y(ty), a.f[0] / F * w * .13, -a.f[1] / F * w * .13, C.ink, 2.4); g.strokeStyle = C.bg; g.lineWidth = 2; dot(g, X(tx), Y(ty), 6, C.ink); g.beginPath(); g.arc(X(tx), Y(ty), 7, 0, 7); g.stroke();
    // inset: where the estimates land, relative to the exact force
    const s = Math.max(120, w * .27), ix = w - s - 8, iy = w - s - 8, det = solve(T, x, tx, ty, -1, beta, 0).f, errs = [...cloud, det].map(f => [(f[0] - f0[0]) / F, (f[1] - f0[1]) / F]); let m = 1e-4; const rad = errs.map(e => Math.hypot(...e)).sort((p, q) => p - q); m = Math.max(1e-5, rad[Math.floor(.95 * (rad.length - 1))], Math.hypot(...errs[errs.length - 1])) * 1.25;
    g.fillStyle = "rgba(5,6,9,.88)"; g.fillRect(ix, iy, s, s); g.strokeStyle = C.edge; g.strokeRect(ix + .5, iy + .5, s - 1, s - 1); g.beginPath(); g.moveTo(ix, iy + s / 2); g.lineTo(ix + s, iy + s / 2); g.moveTo(ix + s / 2, iy); g.lineTo(ix + s / 2, iy + s); g.stroke();
    g.save(); g.beginPath(); g.rect(ix, iy, s, s); g.clip(); const P = e => [ix + s / 2 + e[0] / m * s / 2, iy + s / 2 - e[1] / m * s / 2]; let mx = 0, my = 0; errs.slice(0, -1).forEach(e => { mx += e[0] / cloud.length; my += e[1] / cloud.length; const p = P(e); g.globalAlpha = .55; dot(g, p[0], p[1], 2, C.hot); }); g.globalAlpha = 1; { const p = P(errs[errs.length - 1]); dot(g, p[0], p[1], 4.5, C.b); if (cloud.length) { const q = P([mx, my]); dot(g, q[0], q[1], 4.5, C.ink); } } g.restore();
    g.font = "11px system-ui, sans-serif"; g.fillStyle = C.haze; g.fillText("error of the force", ix + 6, iy + 14); g.fillText("±" + pct(m), ix + 6, iy + s - 7);
    const e = Math.hypot(a.f[0] - f0[0], a.f[1] - f0[1]) / F;
    $(".wd-read").innerHTML = mode === "det" ? `<b>${cells}</b> cells and <b>${single}</b> single particles stand in for ${N.toLocaleString("en")} particles. Force error here: <b>${pct(e)}</b>, the same every time.` : `This draw: <b>${a.work}</b> evaluations, error <b>${pct(e)}</b>. Average of 150 draws, at 150 times the work (white dot): <b>${pct(Math.hypot(mx, my))}</b>. Barnes–Hut alone (blue dot): <b>${pct(Math.hypot(...errs[errs.length - 1]))}</b>.`;
    labels();
  }
  function chart() {
    const E = what === "energy", sc = E ? scoreE : score; const B = [.5, .7, 1, 1.4, 2, 2.8, 4], key = E ? S : beta.toFixed(1); curves = memo[what] || (memo[what] = { det: (E ? [...B, 5.6, 8, 11] : B).map(b => sc(b, 0)), sto: {} });
    const k = key; if (mode === "sto" && !curves.sto[k]) curves.sto[k] = E ? B.map(b => sc(b, S)) : [1, 2, 4, 8, 16, 32, 64].map(s => sc(beta, s)); const now = mode === "det" ? sc(beta, 0) : E ? sc(beta, S) : curves.sto[k][Math.log2(S)];
    if (E && mode === "sto") { const d = curves.det, i = d.findIndex(p => p[1] <= now[1]), el = $("[data-need]"); let t = `more than ${Math.round(d[d.length - 1][0])} (where its curve ends)`; if (i > 0) { const [a, b] = [d[i - 1], d[i]], u = Math.log(a[1] / now[1]) / Math.log(a[1] / b[1]); t = "about " + Math.round(a[0] * (b[0] / a[0]) ** u / 10) * 10; } else if (i === 0) t = "only " + Math.round(d[0][0]); if (el) el.textContent = t; }
    loglog($(".wd-chart"), { x: [30, 30000], y: E ? [1e-7, .1] : [1e-4, .1], xlabel: E ? "evaluations per particle" : "force evaluations per particle", ylabel: "relative error", series: [{ pts: curves.det, color: C.b, dots: true, name: "Barnes–Hut, rising β", ...(E ? { at: 2, align: "left", dx: 10, dy: 0 } : { align: "center", dy: 16, dx: -8 }) }, ...(mode === "sto" ? [{ pts: curves.sto[k], color: C.hot, dots: true, name: E ? "stochastic, rising β" : "stochastic, more samples", ...(E ? { align: "left", dx: 10, dy: 4 } : { dy: -32 }) }] : [])], marks: [{ x: now[0], y: now[1], color: mode === "det" ? C.b : C.hot }] });
  }
  const mark = () => { $$("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === mode)); $$("[data-only]").forEach(e => e.hidden = e.dataset.only !== mode); $$("[data-v]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === what)); $$("[data-q]").forEach(e => e.hidden = e.dataset.q !== what); $(".wd-main").style.cursor = what === "force" ? "" : "default"; };
  $$("[data-v]").forEach(b => b.onclick = () => { what = b.dataset.v; const sl = $('[data-i="s"]'); sl.max = what === "energy" ? 4 : 6; S = 2 ** +sl.value; mark(); draw(); });   // the energy needs 1,400 walks per draw
  $$("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; mark(); draw(); });
  $('[data-i="b"]').oninput = e => { beta = +e.target.value; draw(); }; $('[data-i="s"]').oninput = e => { S = 2 ** +e.target.value; draw(); }; $('[data-do="draw"]').onclick = () => { seed++; draw(); };
  drag($(".wd-main"), (a, b) => { if (what !== "force") return; tx = a; ty = b; draw(); }); mark(); visible(root, () => { draw(); new ResizeObserver(draw).observe(root); });
}
return { mount, _t: { solve, direct, scene, quadtree, N } };
})();
