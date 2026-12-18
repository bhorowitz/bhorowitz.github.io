/* An inverse problem solved through the fine-tuned network, step by step (recorded by inv/rt_gn.py and inv/blast_gn.py --trace). */
"use strict";
window.Solve = (() => {
const COL = "#338ced", TRUE = "#f2b65a";
function mount(root, D) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="cells sq three"><figure><p class="hd">Seen: the end, with noise</p><canvas role="img" aria-label="Observed final state"></canvas><figcaption>The only thing we are given</figcaption></figure><figure><p class="hd">Predicted final state</p><canvas role="img" aria-label="Final state predicted from the current estimate"></canvas><figcaption>The network's prediction. Misfit <span class="num" data-o="chi"></span> (1 would be noise only)</figcaption></figure><figure><p class="hd">Current estimate of the initial state</p><canvas role="img" aria-label="Current estimate of the initial state"></canvas><figcaption data-o="cap"></figcaption></figure></div>
  <div class="tv-controls"><fieldset><legend>Problem</legend><button type="button" data-p="rt">Rayleigh–Taylor</button><button type="button" data-p="blast">Blast in clumps</button></fieldset><fieldset><legend>Flow</legend><button type="button" data-i="0">A</button><button type="button" data-i="1">B</button></fieldset><fieldset><legend>Right panel</legend><button type="button" data-do="truth">Show the true start</button></fieldset>
  <div class="tv-time"><button type="button" data-do="play">Solve</button><label><b>Step <output></output></b><input type="range" min="0" value="0" aria-label="Step of the solve"></label></div></div>`;
  const $ = s => root.querySelector(s), cv = root.querySelectorAll("canvas"), range = $("input"); let p = "rt", i = 0, n = 0, truth = false, im = null, start = null, timer = 0;
  function curves(d) {
    const c = cv[2], g = Sprite.size(c), W = c.width, dpr = W / (c.clientWidth || 1); g.fillStyle = "#0d0f15"; g.fillRect(0, 0, W, W); const Y = [.75, .25], A = W * .06;   // both interfaces, with their bends drawn about 10 times too large
    if (c.clientWidth > 200) { g.font = `${12 * dpr}px system-ui, sans-serif`; g.fillStyle = "#a5a6a3"; g.fillText("light fluid", 10 * dpr, W * .055); g.fillText("heavy fluid", 10 * dpr, W * .515); g.fillText("light fluid", 10 * dpr, W * .965); }
    const line = (e, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w * dpr; g.setLineDash(dash.map(q => q * dpr)); g.lineJoin = "round"; e.forEach((r, k) => { g.beginPath(); r.forEach((v, x) => g[x ? "lineTo" : "moveTo"]((x + .5) / 128 * W, W * Y[k] - A * v)); g.stroke(); }); g.setLineDash([]); };
    if (truth) line(d.truth, TRUE, 2, []); line(d.curve[n], COL, 2.5, truth ? [6, 4] : []);
  }
  function draw() {
    const d = D[p][i]; n = Math.min(n, d.n - 1); range.max = d.n - 1; range.value = n; $("output").textContent = `${d.step[n]} of ${d.step[d.n - 1]}`; $("[data-o=chi]").textContent = d.chi2[n].toFixed(1);
    if (im) { Sprite.cell(cv[0], im, 0); Sprite.cell(cv[1], im, n + 1); } const pct = (100 * d.err[n]).toFixed(d.err[n] < .1 ? 1 : 0) + "%";
    if (p === "rt") { curves(d); $("[data-o=cap]").innerHTML = `The bends of both interfaces, drawn about 10 times too large${truth ? '. <span style="color:#f2b65a">Gold: the true ones</span>' : ""}. Error <span class="num">${pct}</span>`; }
    else { if (start) Sprite.cell(cv[2], start, truth ? 0 : n + 1); $("[data-o=cap]").innerHTML = truth ? "The true clumps before the explosion, never shown to the network" : `Clumps before the explosion. Error where the blast has been: <span class="num">${pct}</span>`; }
    Sprite.pressed(root, "p", p); Sprite.pressed(root, "i", i); $("[data-do=truth]").setAttribute("aria-pressed", truth);
  }
  async function pick() { const f = D[p][i].flow, key = p + i, got = await Promise.all([Sprite.load(`solve_${p}_${f}`), p === "blast" ? Sprite.load(`solve_${p}_${f}_start`) : null]); if (key === p + i) { [im, start] = got; draw(); } }
  const stop = () => { clearInterval(timer); timer = 0; $("[data-do=play]").textContent = "Solve"; };
  const go = () => { stop(); n = 0; draw(); $("[data-do=play]").textContent = "Stop"; timer = setInterval(() => { if (n >= D[p][i].n - 1) return stop(); n++; draw(); }, 420); };
  root.addEventListener("click", e => { const d = (e.target.closest("button") || { dataset: {} }).dataset; if (d.p) { p = d.p; stop(); n = 0; pick(); } else if (d.i) { i = +d.i; stop(); n = 0; pick(); } else if (d.do === "truth") { truth = !truth; draw(); } else if (d.do === "play") timer ? stop() : go(); });
  range.oninput = () => { stop(); n = +range.value; draw(); }; new ResizeObserver(draw).observe(cv[0]); Sprite.seen(root, pick);
}
return { mount };
})();
