/* Mesh playground: the same three haloes covered by a fixed grid, a refinement tree, or a moving mesh.
 * The density is analytic (a uniform background plus periodic Gaussian haloes), so no particles are needed.
 * Moving mesh: x = xi + grad psi on a 32x32 periodic grid. Each step solves  lap(psi_dot) = kappa * smooth(1 - m / <m>)
 * with an FFT (flat Laplacian, a simplification of the paper's curvilinear operator), where m = det(I + Hess psi) * rho(x)^alpha
 * is the "mass" per cell. alpha = 1 asks for equal mass per cell (Pen 1995); alpha = 0 leaves the grid uniform.
 * A step is halved until no cell is compressed below the chosen volume and no cell is too skewed, the toy's version of the limiters. */
"use strict";
window.MeshPlay = (() => {
const N = 32, H = 1 / N, KAPPA = 0.55;
const COL = { line: "rgba(243,241,228,.78)", thin: "rgba(243,241,228,.32)", hot: "#faec93", halo: "#ff9b7a" };

// ---- 2D FFT for the periodic Poisson solve (radix 2, N = 32) ----
function fft1(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
function fft2(re, im, inv) {
  const r = new Float64Array(N), i_ = new Float64Array(N);
  for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) { r[x] = re[y * N + x]; i_[x] = im[y * N + x]; } fft1(r, i_, inv); for (let x = 0; x < N; x++) { re[y * N + x] = r[x]; im[y * N + x] = i_[x]; } }
  for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) { r[y] = re[y * N + x]; i_[y] = im[y * N + x]; } fft1(r, i_, inv); for (let y = 0; y < N; y++) { re[y * N + x] = r[y]; im[y * N + x] = i_[y]; } }
  if (inv) for (let k = 0; k < N * N; k++) { re[k] /= N * N; im[k] /= N * N; }
}
const LAMBDA = new Float64Array(N * N);
for (let ky = 0; ky < N; ky++) for (let kx = 0; kx < N; kx++) LAMBDA[ky * N + kx] = -4 / (H * H) * (Math.sin(Math.PI * kx / N) ** 2 + Math.sin(Math.PI * ky / N) ** 2);
function poisson(f) { // solve lap(u) = f, periodic, zero mean
  const re = Float64Array.from(f), im = new Float64Array(N * N); fft2(re, im, false);
  re[0] = im[0] = 0; for (let k = 1; k < N * N; k++) { re[k] /= LAMBDA[k]; im[k] /= LAMBDA[k]; }
  fft2(re, im, true); return re;
}

// ---- the density field ----
const START = [{ x: .30, y: .34, a: 70, s: .030 }, { x: .68, y: .62, a: 30, s: .042 }, { x: .62, y: .22, a: 14, s: .055 }];
function wrapd(d) { return d - Math.round(d); }
function rho(h, x, y) { let r = 1; for (const o of h) { const dx = wrapd(x - o.x), dy = wrapd(y - o.y); r += o.a * Math.exp(-(dx * dx + dy * dy) / (2 * o.s * o.s)); } return r; }

// ---- mesh geometry from psi ----
const at = (a, i, j) => a[((j + N) % N) * N + ((i + N) % N)];
function geom(psi) {
  const dx = new Float64Array(N * N), dy = new Float64Array(N * N), det = new Float64Array(N * N); let minDet = 1e9, minEig = 1e9;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    dx[k] = (at(psi, i + 1, j) - at(psi, i - 1, j)) / (2 * H); dy[k] = (at(psi, i, j + 1) - at(psi, i, j - 1)) / (2 * H);
    const a = 1 + (at(psi, i + 1, j) - 2 * psi[k] + at(psi, i - 1, j)) / (H * H), d = 1 + (at(psi, i, j + 1) - 2 * psi[k] + at(psi, i, j - 1)) / (H * H);
    const b = (at(psi, i + 1, j + 1) - at(psi, i + 1, j - 1) - at(psi, i - 1, j + 1) + at(psi, i - 1, j - 1)) / (4 * H * H);
    det[k] = a * d - b * b; const e = (a + d) / 2 - Math.sqrt(((a - d) / 2) ** 2 + b * b);
    if (det[k] < minDet) minDet = det[k]; if (e < minEig) minEig = e;
  }
  return { dx, dy, det, minDet, minEig };
}

function mount(root) {
  if (!root) return;
  root.innerHTML = `<div class="mm-body"><canvas aria-label="A square box with three bright haloes and a mesh drawn over it. Drag a halo to move it."></canvas>
  <div class="mm-side">
    <div class="seg" role="group" aria-label="Mesh type"><span>Mesh</span><button data-m="fixed">Fixed</button><button data-m="tree">Tree</button><button data-m="move">Moving</button></div>
    <label><b>How strongly cells follow the mass <output data-o="alpha"></output></b><input type="range" data-i="alpha" min="0" max="1" step=".05" value="1"></label>
    <label><b>Smallest cell volume allowed <output data-o="vmin"></output></b><input type="range" data-i="vmin" min="0.03" max="1" step=".01" value="0.08"></label>
    <dl class="mm-read"></dl>
    <p class="mm-note"></p>
    <div><button data-act="reset">Reset haloes</button></div>
  </div></div>`;
  const cv = root.querySelector("canvas"), ctx = cv.getContext("2d"), read = root.querySelector(".mm-read"), note = root.querySelector(".mm-note");
  const inp = n => root.querySelector(`[data-i=${n}]`), out = n => root.querySelector(`[data-o=${n}]`);
  let halos = START.map(o => ({ ...o })), mode = "move", psi = new Float64Array(N * N), G = geom(psi), bg = null, dirtyBg = true, settled = 0, total = 0;
  const off = document.createElement("canvas"); off.width = off.height = 160; const octx = off.getContext("2d");

  function totalMass() { total = 1; for (const o of halos) total += o.a * 2 * Math.PI * o.s * o.s; }
  function drawBg() {
    const img = octx.createImageData(160, 160);
    for (let j = 0; j < 160; j++) for (let i = 0; i < 160; i++) {
      const r = rho(halos, (i + .5) / 160, (j + .5) / 160), t = Math.min(1, Math.log10(r) / 1.85), p = (j * 160 + i) * 4;
      img.data[p] = 10 + 225 * t ** 1.4; img.data[p + 1] = 20 + 150 * t ** 2; img.data[p + 2] = 38 + 60 * t; img.data[p + 3] = 255;
    }
    octx.putImageData(img, 0, 0); dirtyBg = false;
  }

  // One mesh-motion step, with the step halved until the limiters are satisfied.
  function step() {
    const alpha = +inp("alpha").value, vmin = +inp("vmin").value;
    const m = new Float64Array(N * N); let mean = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i * H + G.dx[k], y = j * H + G.dy[k]; m[k] = Math.max(G.det[k], 1e-3) * Math.pow(rho(halos, x, y), alpha); mean += m[k]; }
    mean /= N * N;
    const src = new Float64Array(N * N); let resid = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // binomial smoothing of the source, then the gain
      let s = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += (2 - Math.abs(a)) * (2 - Math.abs(b)) / 16 * (1 - at(m, i + a, j + b) / mean);
      src[j * N + i] = KAPPA * Math.max(-1, Math.min(1, s)); resid += Math.abs(s);
    }
    const dot = poisson(src);
    for (let dt = 1, tries = 0; tries < 9; tries++, dt /= 2) {
      const trial = psi.map((p, k) => p + dt * dot[k]), g = geom(trial);
      if (g.minDet >= vmin && g.minEig >= .12) { psi = trial; G = g; return resid / (N * N); }
    }
    return 0; // the limiter refuses any move: hold the mesh where it is
  }
  function relaxToUniform() { psi = psi.map(p => p * .8); G = geom(psi); }

  // ---- the refinement tree: split a square while it holds more than one fixed-grid cell's worth of mass ----
  function buildTree() {
    const leaves = [], cellMass = total / (N * N);
    (function split(x, y, s, d) {
      let r = 0; for (const [u, v] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) r += rho(halos, x + u * s, y + v * s) / 4;
      if (d < 4 || (r * s * s > cellMass && d < 8)) { const h = s / 2; split(x, y, h, d + 1); split(x + h, y, h, d + 1); split(x, y + h, h, d + 1); split(x + h, y + h, h, d + 1); }
      else leaves.push([x, y, s]);
    })(0, 0, 1, 0);
    return leaves;
  }

  function size() { const w = Math.round(cv.clientWidth * devicePixelRatio); if (cv.width !== w) { cv.width = cv.height = w; } return w; }
  function draw() {
    const W = size(); if (dirtyBg) drawBg();
    ctx.imageSmoothingEnabled = true; ctx.drawImage(off, 0, 0, W, W);
    ctx.lineWidth = Math.max(1, W / 600); ctx.strokeStyle = COL.line;
    let rows = [];
    if (mode === "fixed") {
      ctx.beginPath(); for (let i = 0; i <= N; i++) { const p = i * W / N; ctx.moveTo(p, 0); ctx.lineTo(p, W); ctx.moveTo(0, p); ctx.lineTo(W, p); } ctx.stroke();
      let on = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (rho(halos, (i + .5) * H, (j + .5) * H) > 4) on++;
      rows = [["Cells", "1,024"], ["Array shape", "32 × 32, fixed"], ["Smallest cell", "1/32 of the box"], ["Cells on the haloes", on.toLocaleString()]];
      note.textContent = "Every cell is the same size. Most of them cover nearly empty space, and only a handful land on the haloes.";
    } else if (mode === "tree") {
      const L = buildTree(); let smin = 1, on = 0; ctx.beginPath();
      for (const [x, y, s] of L) { ctx.rect(x * W, y * W, s * W, s * W); if (s < smin) smin = s; if (rho(halos, x + s / 2, y + s / 2) > 4) on++; } ctx.stroke();
      rows = [["Cells", L.length.toLocaleString()], ["Array shape", "changes as you drag", "warn"], ["Smallest cell", `1/${Math.round(1 / smin)} of the box`], ["Cells on the haloes", on.toLocaleString()]];
      note.textContent = "Cells split where the mass is. The resolution goes where it is needed, but the number of cells, and so the shape of every array, depends on the data.";
    } else {
      const X = (i, j) => { const k = ((j + N) % N) * N + ((i + N) % N); return [(i * H + G.dx[k]) * W, (j * H + G.dy[k]) * W]; }; // i or j = N is node 0 one box over
      ctx.beginPath();
      for (const [sx, sy] of [[-1, 0], [0, 0], [1, 0], [0, -1], [0, 1]]) {
        for (let j = 0; j < N; j++) { let [x0, y0] = X(0, j); ctx.moveTo(x0 + sx * W, y0 + sy * W); for (let i = 1; i <= N; i++) { const [x, y] = X(i, j); ctx.lineTo(x + sx * W, y + sy * W); } }
        for (let i = 0; i < N; i++) { let [x0, y0] = X(i, 0); ctx.moveTo(x0 + sx * W, y0 + sy * W); for (let j = 1; j <= N; j++) { const [x, y] = X(i, j); ctx.lineTo(x + sx * W, y + sy * W); } }
      }
      ctx.stroke();
      let on = 0; for (let k = 0; k < N * N; k++) { const i = k % N, j = (k / N) | 0; if (rho(halos, i * H + G.dx[k], j * H + G.dy[k]) > 4) on++; }
      rows = [["Cells", "1,024"], ["Array shape", "32 × 32, fixed"], ["Smallest cell", `1/${Math.round(N / Math.sqrt(Math.max(G.minDet, 1e-6)))} of the box`], ["Cells on the haloes", on.toLocaleString()]];
      note.textContent = +inp("alpha").value === 0 ? "With the response at zero, the mesh relaxes back to the fixed grid." :
        "The same 1,024 cells, moved. Cells crowd onto the haloes until they reach the volume limit, and stretch over the empty space between them.";
    }
    read.innerHTML = rows.map(([k, v, c]) => `<dt>${k}</dt><dd${c ? ` class="${c}"` : ""}>${v}</dd>`).join("");
  }

  let raf = 0;
  function loop() {
    raf = 0; let busy = false;
    if (mode === "move") { if (+inp("alpha").value === 0 && G.minDet < .999) { relaxToUniform(); busy = true; } else for (let n = 0; n < 3; n++) { const r = step(); if (r > 2e-3) busy = true; } }
    draw();
    if (busy && settled++ < 600) raf = requestAnimationFrame(loop);
  }
  const kick = () => { settled = 0; if (!raf) raf = requestAnimationFrame(loop); };

  function setMode(m) { mode = m; root.querySelectorAll("[data-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === m)); for (const n of ["alpha", "vmin"]) inp(n).closest("label").hidden = m !== "move"; kick(); }
  root.querySelectorAll("[data-m]").forEach(b => b.onclick = () => setMode(b.dataset.m));
  for (const n of ["alpha", "vmin"]) inp(n).oninput = () => { out("alpha").textContent = (+inp("alpha").value).toFixed(2); out("vmin").textContent = Math.round(100 * inp("vmin").value) + "%"; if (n === "vmin" && G.minDet < +inp("vmin").value) psi = new Float64Array(N * N), G = geom(psi); kick(); };
  inp("alpha").oninput(); root.querySelector("[data-act=reset]").onclick = () => { halos = START.map(o => ({ ...o })); totalMass(); dirtyBg = true; kick(); };

  // Dragging a halo. The mesh follows while you drag.
  let grab = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  cv.addEventListener("pointerdown", e => { const [x, y] = pos(e); let best = .12; for (const o of halos) { const d = Math.hypot(wrapd(x - o.x), wrapd(y - o.y)); if (d < best) { best = d; grab = o; } } if (grab) cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => { if (!grab) return; const [x, y] = pos(e); grab.x = ((x % 1) + 1) % 1; grab.y = ((y % 1) + 1) % 1; dirtyBg = true; totalMass(); kick(); });
  const drop = () => { grab = null; }; cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);
  new ResizeObserver(() => draw()).observe(cv);
  totalMass(); setMode("move");
}
return { mount };
})();
