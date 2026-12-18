/* Gas on a fixed grid and on a grid that moves with it.
 * A 1D periodic density profile is carried at constant speed v by a second-order upwind scheme with a monotonized-central slope limiter. The moving grid
 * travels at f * v, so in its own frame the gas only moves at (1 - f) * v and much less of it is passed between cells
 * each step. Passing material between cells is what smears it (numerical diffusion). Both grids have 64 cells and take
 * the same time step (Courant number 0.5 on the fixed grid).
 * The view travels with the gas, so the exact profile stands still and only the smearing changes. The run is paced in wall-clock
 * time (LAPS_PER_SEC) rather than per frame, and the curves are drawn through cell centres, so nothing strobes. */
"use strict";
window.Advect = (() => {
const N = 64, H = 1 / N, C = 0.5, SIG = .03, LAPS_PER_SEC = .4, END = 6, COL = { exact: "rgba(243,241,228,.75)", fixed: "#ff9b7a", move: "#7fc8ff", grid: "#23324d", haze: "#a9b4c0" };
function q0(x) { x = ((x % 1) + 1) % 1; let q = .15; if (x > .12 && x < .32) q += 1; q += .9 * Math.exp(-((x - .62) ** 2) / (2 * SIG ** 2)); return q; }
// Fluxes through each cell's right face from limited linear reconstructions (MUSCL), for Courant number c >= 0.
function upwind(q, c) {
  const n = q.length, F = new Float64Array(n), o = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = q[i] - q[(i - 1 + n) % n], b = q[(i + 1) % n] - q[i];
    const sl = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 2 * Math.abs(a), 2 * Math.abs(b)); F[i] = c * (q[i] + .5 * (1 - c) * sl); }
  for (let i = 0; i < n; i++) o[i] = q[i] - (F[i] - F[(i - 1 + n) % n]); return o;
}

function mount(root) {
  if (!root) return;
  root.innerHTML = `<canvas class="mm-plot" aria-label="Density along a periodic line: the exact profile, the fixed-grid result and the moving-grid result."></canvas>
  <div class="mm-key"><span><i style="background:${COL.exact}"></i>Exact</span><span><i style="background:${COL.fixed}"></i>Fixed grid</span><span><i style="background:${COL.move}"></i>Moving grid</span><span>The view moves with the gas; the strips below the plot show each grid&#8217;s cell edges, with an arrow for how fast it slides past the gas.</span></div>
  <div class="mm-row"><label><b>Mesh speed, as a fraction of the gas speed <output></output></b><input type="range" min="0" max="1" step=".05" value=".9"></label>
  <button data-a="play" aria-pressed="false">Play</button><button data-a="reset">Reset</button></div>
  <dl class="mm-read" style="max-width:30rem;margin-top:.8rem"></dl>`;
  const cv = root.querySelector("canvas"), ctx = cv.getContext("2d"), f = root.querySelector("input"), out = root.querySelector("output"), read = root.querySelector(".mm-read"), play = root.querySelector("[data-a=play]");
  let qf, qm, t, steps, running = false, raf = 0;
  const init = () => { qf = new Float64Array(N).map((_, i) => q0((i + .5) * H)); qm = Float64Array.from(qf); t = 0; steps = 0; };
  // The moving grid's own frame: its cells shift by a whole cell whenever the accumulated mesh displacement does, so the toy can use
  // the same upwind update. Shifting the array is exact; only the relative motion (1 - f) v costs accuracy.
  let meshShift = 0;
  function advance() {
    const fv = +f.value, dt = C * H; t += dt; steps++;
    qf = upwind(qf, C); qm = upwind(qm, C * (1 - fv)); meshShift += fv * dt;
  }
  // Height of the narrow cloud above the background, near where it should be, relative to its height at the start.
  function peak(q, x0) { let m = 0; for (let i = 0; i < N; i++) { const d = x0 + (i + .5) * H - (.62 + t); if (Math.abs(d - Math.round(d)) < 3 * SIG) m = Math.max(m, q[i]); } return m - .15; }
  let peak0 = 0;
  function draw() {
    const w = Math.round(cv.clientWidth * devicePixelRatio), h = Math.round(cv.clientHeight * devicePixelRatio);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const dp = devicePixelRatio, W = cv.width, Hh = cv.height, pad = 14 * dp, SB = 46 * dp, X = x => pad + x * (W - 2 * pad), Y = q => Hh - SB - pad - q / 1.25 * (Hh - SB - 2.6 * pad);
    ctx.fillStyle = "#05080f"; ctx.fillRect(0, 0, W, Hh); ctx.lineWidth = 2 * devicePixelRatio;
    ctx.strokeStyle = COL.grid; ctx.beginPath(); ctx.moveTo(pad, Y(0)); ctx.lineTo(W - pad, Y(0)); ctx.stroke();
    ctx.strokeStyle = COL.exact; ctx.setLineDash([5 * devicePixelRatio, 4 * devicePixelRatio]); ctx.beginPath();
    for (let k = 0; k <= 600; k++) { const x = k / 600, y = Y(q0(x)); k ? ctx.lineTo(X(x), y) : ctx.moveTo(X(x), y); } ctx.stroke(); ctx.setLineDash([]);
    // A smooth line through the cell centres, in the frame moving with the gas (x' = x - t), wrapped periodically.
    const curve = (q, x0, col) => {
      const p = []; for (let i = 0; i < N; i++) { const x = x0 + (i + .5) * H - t; p.push([((x % 1) + 1) % 1, q[i]]); }
      p.sort((a, b) => a[0] - b[0]); p.unshift([p[N - 1][0] - 1, p[N - 1][1]]); p.push([p[1][0] + 1, p[1][1]]);
      ctx.save(); ctx.beginPath(); ctx.rect(pad, 0, W - 2 * pad, Hh); ctx.clip();
      ctx.strokeStyle = col; ctx.lineWidth = 2 * devicePixelRatio; ctx.lineJoin = "round"; ctx.beginPath(); p.forEach(([x, v], k) => k ? ctx.lineTo(X(x), Y(v)) : ctx.moveTo(X(x), Y(v))); ctx.stroke(); ctx.restore();
    };
    curve(qf, 0, COL.fixed);
    // moving-grid cell i sits at (i + .5) H + meshShift in physical space
    const s = meshShift % H, base = Math.floor(meshShift / H); const qmPhys = new Float64Array(N); for (let i = 0; i < N; i++) qmPhys[i] = qm[((i - base) % N + N) % N];
    curve(qmPhys, s, COL.move);
    // The two meshes, in the same view: a strip of cell edges for each (every other edge, every eighth one brighter).
    const arrow = (x, y, len, col) => { // horizontal arrow from x, of signed length len
      const d = Math.sign(len) || 1, hd = 6 * dp; ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 2 * dp;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len - d * hd, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + len, y); ctx.lineTo(x + len - d * hd, y - 4 * dp); ctx.lineTo(x + len - d * hd, y + 4 * dp); ctx.closePath(); ctx.fill();
    };
    const strip = (x0, y0, col, name, rel) => {
      const hS = 15 * dp; ctx.fillStyle = "#0b111c"; ctx.fillRect(pad, y0, W - 2 * pad, hS);
      for (let i = 0; i < N; i += 2) { const x = ((x0 + i * H - t) % 1 + 1) % 1; ctx.strokeStyle = col; ctx.globalAlpha = i % 8 ? .35 : .95; ctx.lineWidth = (i % 8 ? 1 : 2) * dp;
        ctx.beginPath(); ctx.moveTo(X(x), y0 + 2 * dp); ctx.lineTo(X(x), y0 + hS - 2 * dp); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.font = `${11 * dp}px system-ui, sans-serif`; const tw = ctx.measureText(name).width;
      // How fast this grid drifts past the gas, as an arrow (leftward, since the gas moves right).
      const box = tw + 10 * dp + 70 * dp; ctx.fillStyle = "#05080fdd"; ctx.fillRect(pad, y0, box, hS); ctx.fillStyle = col; ctx.fillText(name, pad + 5 * dp, y0 + 11 * dp);
      const ax = pad + tw + 14 * dp;
      if (rel > .01) arrow(ax + 60 * dp, y0 + hS / 2, -Math.max(12 * dp, 60 * dp * rel), col); else { ctx.fillStyle = col; ctx.fillText("at rest", ax + 4 * dp, y0 + 11 * dp); }
    };
    strip(0, Hh - SB + 4 * dp, COL.fixed, "Fixed grid", 1);
    strip(meshShift, Hh - SB + 24 * dp, COL.move, "Moving grid", 1 - +f.value);
    // The real direction of the flow, since the view hides it.
    ctx.font = `${12 * dp}px system-ui, sans-serif`; ctx.fillStyle = COL.haze; ctx.fillText("Gas flows this way (the view follows it)", pad + 4 * dp, pad + 6 * dp);
    arrow(pad + ctx.measureText("Gas flows this way (the view follows it)").width + 12 * dp, pad + 2 * dp, 46 * dp, COL.haze);
    // Lap counter on the plot itself.
    ctx.font = `600 ${14 * dp}px system-ui, sans-serif`; ctx.fillStyle = COL.haze; ctx.textAlign = "right";
    ctx.fillText(`Lap ${Math.min(t, END).toFixed(1)} of ${END}`, W - pad, pad + 6 * dp); ctx.textAlign = "left";
    if (!peak0) peak0 = peak(qf, 0);
    read.innerHTML = `<dt>Height of the narrow cloud, fixed grid</dt><dd>${Math.round(100 * peak(qf, 0) / peak0)}%</dd><dt>Height of the narrow cloud, moving grid</dt><dd>${Math.round(100 * peak(qmPhys, s) / peak0)}%</dd>`;
  }
  // Paced by the clock: LAPS_PER_SEC laps a second whatever the frame rate, at most a few steps per frame.
  let last = 0, owed = 0;
  function loop(now) {
    raf = 0; if (!last) last = now; owed += Math.min(.1, (now - last) / 1000) * LAPS_PER_SEC / (C * H); last = now;
    for (let k = 0; k < 4 && owed >= 1 && t < END; k++, owed--) advance();
    draw();
    if (running && t < END) raf = requestAnimationFrame(loop); else { running = false; play.setAttribute("aria-pressed", "false"); play.textContent = t >= END ? "Play again" : "Play"; }
  }
  play.onclick = () => { if (t >= END) { init(); meshShift = 0; } running = !running; last = 0; owed = 0; play.setAttribute("aria-pressed", running); play.textContent = running ? "Pause" : "Play"; if (running && !raf) raf = requestAnimationFrame(loop); };
  root.querySelector("[data-a=reset]").onclick = () => { init(); meshShift = 0; draw(); };
  f.oninput = () => { out.textContent = Math.round(100 * f.value) + "%"; init(); meshShift = 0; draw(); };
  f.oninput(); new ResizeObserver(draw).observe(cv);
  // Start once on screen, unless the reader asked for less motion.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { ob.disconnect(); play.onclick(); } }, { threshold: .5 }).observe(cv);
}
return { mount };
})();
