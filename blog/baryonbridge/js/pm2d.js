/* A two-dimensional particle-mesh code that shows its force calculation, step by step. No libraries.
 *
 * PM2D.mount(el). N^2 particles on an N^2 mesh (periodic, grid units). Time is the linear growth factor D (= a in a
 * matter-only universe). With p = D^{3/2} dx/dD the equations of motion are
 *     dx/dD = p D^{-3/2},   dp/dD = -(3/2) D^{-1/2} grad(phi),   lap(phi) = delta,
 * whose growing mode is the Zel'dovich solution x = q + D psi. Kick-drift-kick, steps uniform in D, with either
 *   FastPM factors (Feng et al. 2016): exact for the Zel'dovich solution, whatever the step count, or
 *   standard factors: force and momentum held constant over each step, the integrals of the time weights exact. */
"use strict";
window.PM2D = (() => {

// ---------- complex FFT on N x N (N a power of two), in place on separate re/im arrays
function fft1(re, im, off, stride, n, inv) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = off + i * stride, c = off + j * stride; [re[a], re[c]] = [re[c], re[a]]; [im[a], im[c]] = [im[c], im[a]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
      const a = off + (i + k) * stride, b = off + (i + k + len / 2) * stride, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
function fft2(re, im, n, inv) {
  for (let r = 0; r < n; r++) fft1(re, im, r * n, 1, n, inv);
  for (let c = 0; c < n; c++) fft1(re, im, c, n, n, inv);
  if (inv) { const s = 1 / (n * n); for (let i = 0; i < n * n; i++) { re[i] *= s; im[i] *= s; } }
}

// ---------- the simulation
const N = 128, NP = N * N;
function wave(i) { return 2 * Math.PI * (i < N / 2 ? i : i - N) / N; }
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function initial(seed) {                    // Zel'dovich displacement psi for a Gaussian field with P(k) ~ k^-1.4, rms delta(D=1) ~ 2.5
  const r = rng(seed), re = new Float64Array(NP), im = new Float64Array(NP);
  for (let i = 0; i < NP; i++) { const u = Math.max(r(), 1e-12), v = r(), m = Math.sqrt(-2 * Math.log(u)); re[i] = m * Math.cos(2 * Math.PI * v); }
  fft2(re, im, N, false);
  const px = [new Float64Array(NP), new Float64Array(NP)], py = [new Float64Array(NP), new Float64Array(NP)], d = [new Float64Array(NP), new Float64Array(NP)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, kx = wave(x), ky = wave(y), k2 = kx * kx + ky * ky;
    if (!k2) continue; const k = Math.sqrt(k2), a = Math.pow(k, -0.7) * Math.exp(-k2 / (2 * 0.9 ** 2));
    const dr = re[i] * a, di = im[i] * a;         // delta_L(k); psi_k = i k delta / k^2
    d[0][i] = dr; d[1][i] = di;
    px[0][i] = -kx * di / k2; px[1][i] = kx * dr / k2; py[0][i] = -ky * di / k2; py[1][i] = ky * dr / k2;
  }
  fft2(px[0], px[1], N, true); fft2(py[0], py[1], N, true); fft2(d[0], d[1], N, true);
  let s = 0; for (let i = 0; i < NP; i++) s += d[0][i] ** 2; const norm = 2.5 / Math.sqrt(s / NP);
  const psi = new Float32Array(2 * NP); for (let i = 0; i < NP; i++) { psi[2 * i] = px[0][i] * norm; psi[2 * i + 1] = py[0][i] * norm; }
  return psi;
}

function makeSim(psi, D0) {
  const x = new Float32Array(2 * NP), p = new Float32Array(2 * NP);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = j * N + i, o = 2 * n;
    x[o] = ((i + .5 + D0 * psi[o]) % N + N) % N; x[o + 1] = ((j + .5 + D0 * psi[o + 1]) % N + N) % N;
    p[o] = D0 ** 1.5 * psi[o]; p[o + 1] = D0 ** 1.5 * psi[o + 1]; }
  return { x, p, D: D0, f: null, last: null };
}

// One force evaluation; keeps every intermediate field for the panels.
function forces(x) {
  const rho = new Float64Array(NP);
  for (let n = 0; n < NP; n++) {               // 1. paint: cloud in cell, mean one particle per cell
    const gx = x[2 * n] - .5, gy = x[2 * n + 1] - .5, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const x0 = (ix + N) % N, x1 = (ix + 1) % N, y0 = (iy + N) % N, y1 = (iy + 1) % N;
    rho[y0 * N + x0] += (1 - fx) * (1 - fy); rho[y0 * N + x1] += fx * (1 - fy); rho[y1 * N + x0] += (1 - fx) * fy; rho[y1 * N + x1] += fx * fy;
  }
  const dre = Float64Array.from(rho, v => v - 1), dim = new Float64Array(NP);
  fft2(dre, dim, N, false);                    // 2. to Fourier space
  const delta_k = [Float64Array.from(dre), Float64Array.from(dim)];
  const phr = new Float64Array(NP), phi = new Float64Array(NP), gxr = new Float64Array(NP), gxi = new Float64Array(NP), gyr = new Float64Array(NP), gyi = new Float64Array(NP);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const n = j * N + i, kx = wave(i), ky = wave(j), k2 = kx * kx + ky * ky; if (!k2) continue;
    phr[n] = -dre[n] / k2; phi[n] = -dim[n] / k2;     // 3. solve Poisson: phi_k = -delta_k / k^2
    const dx = (8 * Math.sin(kx) - Math.sin(2 * kx)) / 6, dy = (8 * Math.sin(ky) - Math.sin(2 * ky)) / 6;   // 4. gradient (4th-order difference, as FastPM)
    gxr[n] = -dx * phi[n]; gxi[n] = dx * phr[n]; gyr[n] = -dy * phi[n]; gyi[n] = dy * phr[n];
  }
  const phi_k = [Float64Array.from(phr), Float64Array.from(phi)];
  fft2(phr, phi, N, true); fft2(gxr, gxi, N, true); fft2(gyr, gyi, N, true);   // 5. back to real space
  const acc = new Float32Array(2 * NP);
  for (let n = 0; n < NP; n++) {               // 6. read the gradient back at each particle (same cloud-in-cell weights)
    const gx = x[2 * n] - .5, gy = x[2 * n + 1] - .5, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const c = [[(iy + N) % N * N + (ix + N) % N, (1 - fx) * (1 - fy)], [(iy + N) % N * N + (ix + 1) % N, fx * (1 - fy)], [(iy + 1) % N * N + (ix + N) % N, (1 - fx) * fy], [(iy + 1) % N * N + (ix + 1) % N, fx * fy]];
    let ax = 0, ay = 0; for (const [m, w] of c) { ax += w * gxr[m]; ay += w * gyr[m]; } acc[2 * n] = ax; acc[2 * n + 1] = ay;   // grad phi
  }
  return { rho, delta_k, phi_k, phi: phr, gx: gxr, gy: gyr, grad: acc };
}

function step(sim, D2, fastpm) {               // kick - drift - kick from sim.D to D2
  const D1 = sim.D, Dh = 0.5 * (D1 + D2), { x, p } = sim;
  if (!sim.f) sim.f = forces(x);
  // FastPM: dp = -grad(phi) (Db^1.5 - Da^1.5) / Df (exact if grad(phi) grows as D)   standard: dp = -3 (sqrt(Db) - sqrt(Da)) grad(phi)
  const kick = (Da, Db, Df, g) => { const c = fastpm ? (Db ** 1.5 - Da ** 1.5) / Df : 3 * (Math.sqrt(Db) - Math.sqrt(Da)); for (let i = 0; i < 2 * NP; i++) p[i] -= c * g[i]; };
  kick(D1, Dh, D1, sim.f.grad);
  const cd = fastpm ? (D2 - D1) / Dh ** 1.5 : 2 * (1 / Math.sqrt(D1) - 1 / Math.sqrt(D2));
  for (let i = 0; i < 2 * NP; i++) x[i] = ((x[i] + cd * p[i]) % N + N) % N;
  sim.f = forces(x); kick(Dh, D2, D2, sim.f.grad); sim.D = D2;
}
function run(psi, D0, steps, fastpm) { const s = makeSim(psi, D0); for (let i = 1; i <= steps; i++) step(s, D0 + (1 - D0) * i / steps, fastpm); return s; }
function power(rho) {                           // binned P(k) of the density contrast
  const re = Float64Array.from(rho, v => v - 1), im = new Float64Array(NP); fft2(re, im, N, false);
  const nb = 24, P = new Float64Array(nb), c = new Float64Array(nb), lo = Math.log(2 * Math.PI / N), hi = Math.log(Math.PI);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = Math.hypot(wave(i), wave(j)); if (!k) continue; const b = Math.floor((Math.log(k) - lo) / (hi - lo) * nb); if (b < 0 || b >= nb) continue; P[b] += re[j * N + i] ** 2 + im[j * N + i] ** 2; c[b]++; }
  return Array.from(P, (v, b) => ({ k: Math.exp(lo + (b + .5) / nb * (hi - lo)), P: c[b] ? v / c[b] : NaN }));
}

// ---------- drawing
const MAG = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
const ramp = t => { t = Math.max(0, Math.min(1, t)) * (MAG.length - 1); const i = Math.min(MAG.length - 2, Math.floor(t)), f = t - i; return MAG[i].map((c, j) => c + f * (MAG[i + 1][j] - c)); };
const DIV = t => { t = Math.max(-1, Math.min(1, t)); const e = t < 0 ? [60, 110, 220] : [220, 80, 50], a = Math.abs(t); return e.map(c => 255 + a * (c - 255)); };
function image(cv, f, shift) {                  // f(i, j) -> rgb for an N x N field
  cv.width = cv.height = N; const g = cv.getContext("2d"), im = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = shift ? (i + N / 2) % N : i, b = shift ? (j + N / 2) % N : j, c = f(a, b), o = 4 * ((N - 1 - j) * N + i); im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0);
}
function overlay(cv) {                          // a second, high-resolution canvas on top, for points and arrows
  const dpr = devicePixelRatio || 1, s = Math.round(cv.clientWidth * dpr); if (cv.width !== s) cv.width = cv.height = s;
  const g = cv.getContext("2d"); g.clearRect(0, 0, s, s); return [g, s / N, dpr];
}
function arrows(g, sc, dpr, pts, color, len) {
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 1.2 * dpr;
  for (const [x, y, ax, ay] of pts) { const X = x * sc, Y = (N - y) * sc, dx = -ax * len * sc, dy = ay * len * sc, l = Math.hypot(dx, dy); if (l < 1) continue;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(X + dx, Y + dy); g.stroke(); const ux = dx / l, uy = dy / l, h = Math.min(4 * dpr, l * .45);
    g.beginPath(); g.moveTo(X + dx, Y + dy); g.lineTo(X + dx - h * (ux - .5 * uy), Y + dy - h * (uy + .5 * ux)); g.lineTo(X + dx - h * (ux + .5 * uy), Y + dy - h * (uy - .5 * ux)); g.fill(); }
}

const HTML = `
<div class="pm-panels">
  <figure><div class="pm-view"><canvas data-p="0"></canvas><canvas class="pm-top" data-o="0"></canvas></div><figcaption><b>1. Particles</b> positions $\\mathbf x_i$</figcaption></figure>
  <figure><div class="pm-view"><canvas data-p="1"></canvas></div><figcaption><b>2. Paint</b> the density $1+\\delta$ on a grid</figcaption></figure>
  <figure><div class="pm-view"><canvas data-p="2"></canvas></div><figcaption><b>3. Transform</b> $\\delta_{\\mathbf k}$, large scales in the middle</figcaption></figure>
  <figure><div class="pm-view"><canvas data-p="3"></canvas></div><figcaption><b>4. Solve</b> $\\phi_{\\mathbf k}=-\\delta_{\\mathbf k}/k^2$</figcaption></figure>
  <figure><div class="pm-view"><canvas data-p="4"></canvas><canvas class="pm-top" data-o="4"></canvas></div><figcaption><b>5. Transform back</b> $\\phi$ and the force $-\\nabla\\phi$ (hover)</figcaption></figure>
  <figure><div class="pm-view"><canvas data-p="5"></canvas><canvas class="pm-top" data-o="5"></canvas></div><figcaption><b>6. Read back</b> the force at every particle</figcaption></figure>
</div>
<div class="pm-side">
  <div class="pm-controls">
    <div class="pm-time"><button type="button" data-do="play">Run</button><button type="button" data-do="step">One step</button><button type="button" data-do="reset">Reset</button></div>
    <p class="pm-state" aria-live="polite"></p>
    <fieldset><legend>Number of time steps</legend><div data-steps></div></fieldset>
    <fieldset><legend>Integrator</legend><button type="button" data-do="fastpm" aria-pressed="true">FastPM</button><button type="button" data-do="std" aria-pressed="false">Standard</button></fieldset>
    <button type="button" data-do="seed">New universe</button>
  </div>
  <figure class="pm-chart"><canvas></canvas><figcaption>Clustering at the end of each run, relative to a run with 100 steps</figcaption></figure>
</div>`;

function mount(root) {
  root.classList.add("pm", "tv"); root.innerHTML = HTML;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const D0 = 0.04; let seed = 7, psi, sim, steps = 10, fastpm = true, playing = false, ref = null, runs = [], probe = null, raf = 0;
  const SC = [4, 10, 40];
  $("[data-steps]").innerHTML = SC.map(s => `<button type="button" data-n="${s}">${s}</button>`).join("");
  const mark = () => { $$("[data-n]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.n === steps)); $("[data-do=fastpm]").setAttribute("aria-pressed", fastpm); $("[data-do=std]").setAttribute("aria-pressed", !fastpm); };
  const k = () => Math.round((sim.D - D0) / (1 - D0) * steps);

  function draw() {
    raf = 0; const f = sim.f || (sim.f = forces(sim.x)), P = $$("[data-p]"), O = n => $(`[data-o="${n}"]`);
    // 1 particles
    image(P[0], () => [7, 8, 12]);
    { const [g, sc, dpr] = overlay(O(0)); g.fillStyle = "rgba(233,231,225,.55)"; const r = Math.max(1, .9 * dpr); for (let n = 0; n < NP; n++) g.fillRect(sim.x[2 * n] * sc - r / 2, (N - sim.x[2 * n + 1]) * sc - r / 2, r, r); }
    // 2 density
    image(P[1], (i, j) => ramp(Math.log10(f.rho[j * N + i] + .1) / 1.6 + .45));
    // 3 and 4: Fourier amplitudes (log), shifted so that k = 0 is in the middle
    const amp = (A, i, j) => Math.hypot(A[0][j * N + i], A[1][j * N + i]);
    let m3 = 0, m4 = 0; for (let n = 1; n < NP; n++) { m3 = Math.max(m3, Math.hypot(f.delta_k[0][n], f.delta_k[1][n])); m4 = Math.max(m4, Math.hypot(f.phi_k[0][n], f.phi_k[1][n])); }
    image(P[2], (i, j) => ramp(1 + Math.log10(amp(f.delta_k, i, j) / m3 + 1e-9) / 3.5), true);
    image(P[3], (i, j) => ramp(1 + Math.log10(amp(f.phi_k, i, j) / m4 + 1e-9) / 3.5), true);
    // 5 potential + force arrows on a coarse grid
    let mp = 0; for (let n = 0; n < NP; n++) mp = Math.max(mp, Math.abs(f.phi[n]));
    image(P[4], (i, j) => DIV(f.phi[j * N + i] / mp));
    let mg = 0; for (let n = 0; n < NP; n++) mg = Math.max(mg, Math.hypot(f.gx[n], f.gy[n]));
    { const [g, sc, dpr] = overlay(O(4)), pts = []; for (let j = 4; j < N; j += 8) for (let i = 4; i < N; i += 8) pts.push([i + .5, j + .5, f.gx[j * N + i], f.gy[j * N + i]]);
      arrows(g, sc, dpr, pts, "rgba(20,22,30,.8)", 7 / mg);
      if (probe) { const i = Math.floor(probe[0]) % N, j = Math.floor(probe[1]) % N; arrows(g, sc, dpr, [[probe[0], probe[1], f.gx[j * N + i], f.gy[j * N + i]]], "#000", 16 / mg); g.beginPath(); g.arc(probe[0] * sc, (N - probe[1]) * sc, 3 * dpr, 0, 7); g.fill(); } }
    // 6 particles with their accelerations
    image(P[5], () => [7, 8, 12]);
    { const [g, sc, dpr] = overlay(O(5)); g.fillStyle = "rgba(233,231,225,.35)"; const r = Math.max(1, .9 * dpr); for (let n = 0; n < NP; n++) g.fillRect(sim.x[2 * n] * sc - r / 2, (N - sim.x[2 * n + 1]) * sc - r / 2, r, r);
      const pts = []; for (let n = 0; n < NP; n += 37) pts.push([sim.x[2 * n], sim.x[2 * n + 1], f.grad[2 * n], f.grad[2 * n + 1]]); arrows(g, sc, dpr, pts, "#f2b65a", 7 / mg); }
    $(".pm-state").textContent = `a = ${sim.D.toFixed(2)}, step ${k()} of ${steps} (${fastpm ? "FastPM" : "standard"})`;
    $("[data-do=play]").textContent = playing ? "Pause" : sim.D >= 1 - 1e-9 ? "Run again" : "Run";
    chart();
  }
  function chart() {
    const cv = $(".pm-chart canvas"), dpr = devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr); if (!W) return;
    cv.width = W; cv.height = H; const g = cv.getContext("2d"); g.fillStyle = "#0c0e14"; g.fillRect(0, 0, W, H);
    const L = 46 * dpr, R = W - 12 * dpr, T = 12 * dpr, B = H - 30 * dpr, lo = 0.2, hi = 1.3, kx = kk => L + (Math.log(kk) - Math.log(2 * Math.PI / N)) / (Math.log(Math.PI) - Math.log(2 * Math.PI / N)) * (R - L), ry = r => B - (r - lo) / (hi - lo) * (B - T);
    g.font = `${11 * dpr}px system-ui, sans-serif`; g.fillStyle = "#a5a6a3"; g.strokeStyle = "#2a2e39"; g.lineWidth = dpr;
    for (const r of [0.4, 0.6, 0.8, 1, 1.2]) { g.beginPath(); g.moveTo(L, ry(r)); g.lineTo(R, ry(r)); g.stroke(); g.fillText(r.toFixed(1), 8 * dpr, ry(r) + 4 * dpr); }
    g.strokeStyle = "#e9e7e1"; g.beginPath(); g.moveTo(L, ry(1)); g.lineTo(R, ry(1)); g.stroke();
    g.fillText("large scales", L, H - 9 * dpr); g.fillText("small scales", R - 70 * dpr, H - 9 * dpr);
    if (!ref) return; let y = T + 12 * dpr;
    for (const r of runs) {
      g.strokeStyle = r.fastpm ? "#f2b65a" : "#6fa8ff"; g.lineWidth = (r.now ? 2.4 : 1.2) * dpr; g.globalAlpha = r.now ? 1 : 0.55; g.beginPath(); let first = true;
      r.pk.forEach((b, i) => { if (!(b.P > 0) || !(ref[i].P > 0)) return; const X = kx(b.k), Y = ry(Math.max(lo, Math.min(hi, b.P / ref[i].P))); first ? g.moveTo(X, Y) : g.lineTo(X, Y); first = false; }); g.stroke();
      g.fillStyle = g.strokeStyle; g.fillText(`${r.fastpm ? "FastPM" : "standard"}, ${r.steps} steps`, R - 150 * dpr, y); y += 14 * dpr; g.globalAlpha = 1;
    }
  }
  const kick = () => { if (sim && !raf) raf = requestAnimationFrame(draw); };   // nothing to draw until the demo scrolls into view
  function finish() { if (sim.D < 1 - 1e-9) return; runs = runs.filter(r => !(r.steps === steps && r.fastpm === fastpm)); runs.forEach(r => r.now = false); runs.push({ steps, fastpm, pk: power(sim.f.rho), now: true }); runs = runs.slice(-6); }
  function advance() { if (sim.D >= 1 - 1e-9) return false; step(sim, D0 + (1 - D0) * (k() + 1) / steps, fastpm); finish(); return true; }
  function loop() { if (!playing) return; if (!advance()) { playing = false; kick(); return; } draw(); setTimeout(() => requestAnimationFrame(loop), steps > 20 ? 0 : 260); }
  function reset() { playing = false; sim = makeSim(psi, D0); kick(); }
  function newSeed() { psi = initial(seed); runs = []; ref = null; reset(); setTimeout(() => { ref = power(run(psi, D0, 100, true).f.rho); kick(); }, 50); }
  $$("[data-n]").forEach(b => b.onclick = () => { steps = +b.dataset.n; mark(); reset(); });
  $("[data-do=fastpm]").onclick = () => { fastpm = true; mark(); reset(); };
  $("[data-do=std]").onclick = () => { fastpm = false; mark(); reset(); };
  $("[data-do=seed]").onclick = () => { seed++; newSeed(); };
  $("[data-do=reset]").onclick = reset;
  $("[data-do=step]").onclick = () => { playing = false; advance(); kick(); };
  $("[data-do=play]").onclick = () => { if (playing) { playing = false; kick(); return; } if (sim.D >= 1 - 1e-9) sim = makeSim(psi, D0); playing = true; loop(); };
  const top5 = $(`[data-o="4"]`);
  top5.addEventListener("pointermove", e => { const r = top5.getBoundingClientRect(); probe = [(e.clientX - r.left) / r.width * N, N - (e.clientY - r.top) / r.height * N]; kick(); });
  top5.addEventListener("pointerleave", () => { probe = null; kick(); });
  new ResizeObserver(kick).observe(root);
  mark();
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); newSeed(); } }, { rootMargin: "300px" }).observe(root);
}
return { mount };
})();
