/* The "network" toy of the first post, sampled by three students while they train, for two sizes of student and two strengths of guidance. Points come from data/toy_students.js
 * (scripts/blog/build_distill.py toy): the same 1,200 starts and noises for every student and every stage, so points slide
 * between stages. Off-shape shares are from 20,000 points. */
"use strict";
window.Students = (() => {
const ARMS = [["more", "Continued training", "on the original data", "more"], ["sft", "SFT", "the teacher's trajectories", "sft"], ["onpolicy", "On-policy", "its own trajectories", "own"], ["teacher", "Teacher", "two networks", "teach"]];
const SIZE = [["full", "As large as the teacher's networks"], ["small", "20 times smaller"]], GUIDE = [["1", "Gentle, w = 1"], ["4", "Strong, w = 4"]];
const L = 2.3;                                      // half-width of the picture
const unpack = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const v = new Uint16Array(u.buffer), o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] / 65535 * 5 - 2.5; return o; };
const WEB = [[-1.35, 1.0], [1.25, 1.35], [0.35, -1.35], [-1.5, -1.05], [0.05, 0.15]], LINKS = [[0, 4], [1, 4], [2, 4], [3, 4], [0, 3], [1, 2], [0, 1]];
const COMPS = (() => {                              // the target: five knots and seven links of three Gaussians each, as in scripts/blog/toy_shapes.py
  const c = WEB.map(m => [0.1, m[0], m[1], 0.09, 0.09, 0]);
  for (const [i, j] of LINKS) { const a = WEB[i], b = WEB[j], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]); for (let q = 0; q < 3; q++) c.push([0.5 / 21, a[0] + (q + .5) / 3 * (b[0] - a[0]), a[1] + (q + .5) / 3 * (b[1] - a[1]), len / 6.6, 0.05, ang]); }
  return c.map(([w, x, y, s, t, a]) => [w / (2 * Math.PI * s * t), x, y, Math.cos(a), Math.sin(a), s, t]);
})();
const density = (x, y) => { let p = 0; for (const [w, a, b, c, s, u, v] of COMPS) { const X = x - a, Y = y - b, q = (c * X + s * Y) / u, r = (c * Y - s * X) / v; p += w * Math.exp(-.5 * (q * q + r * r)); } return p; };
function mount(root, D) {
  root.classList.add("toy", "tv"); const U = D.updates, K = U.length - 1, thr = Math.exp(D.thr);
  root.innerHTML = `<div class="cells four">${ARMS.map(([k, n, d, c]) => `<figure><canvas role="img" aria-label="End points of the ${n} sampler over the target network"></canvas><figcaption><i class="sw ${c}"></i><b>${n}</b> ${d}<strong data-s="${k}"></strong></figcaption></figure>`).join("")}</div>
  <div class="toy-controls tv-controls"><fieldset><legend>Students</legend>${SIZE.map(([k, t]) => `<button type="button" data-size="${k}">${t}</button>`).join("")}</fieldset><fieldset><legend>Guidance</legend>${GUIDE.map(([k, t]) => `<button type="button" data-guide="${k}">${t}</button>`).join("")}</fieldset>
  <div class="tv-time"><button type="button" data-do="play">Train</button><label><b>Training updates <output></output></b><input type="range" min="0" max="${K}" step="any" value="${K}" aria-label="Training updates"></label></div></div>`;
  const $ = s => root.querySelector(s), cvs = [...root.querySelectorAll("canvas")], seen = new Map();
  const points = r => { if (!seen.has(r)) seen.set(r, r.pts.map(unpack)); return seen.get(r); };
  let size = "small", guide = "4", P, off, s = K, raf = 0, play = 0, glow = null;
  function back(n) {                                // the target as a faint glow
    const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), im = g.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = density((i + .5) / n * 2 * L - L, L - (j + .5) / n * 2 * L), a = Math.min(1, p / 1.2) ** .5, o = 4 * (j * n + i); im.data[o] = 70; im.data[o + 1] = 84; im.data[o + 2] = 120; im.data[o + 3] = 170 * a; }
    g.putImageData(im, 0, 0); return c;
  }
  function draw() {
    raf = 0; const dpr = devicePixelRatio || 1, k = Math.min(K, Math.floor(s)), w = s - k; if (!glow) glow = back(160);
    cvs.forEach((c, a) => {
      const n = Math.round(c.clientWidth * dpr); if (!n) return; if (c.width !== n) c.width = c.height = n; const g = c.getContext("2d");
      g.fillStyle = "#07080c"; g.fillRect(0, 0, n, n); g.drawImage(glow, 0, 0, n, n);
      const A = P[a][Math.min(k, P[a].length - 1)], B = P[a][Math.min(k + 1, P[a].length - 1)], r = 1.9 * dpr, bad = [];
      g.fillStyle = "#e9e7e1"; for (let i = 0; i < A.length; i += 2) { const x = A[i] + w * (B[i] - A[i]), y = A[i + 1] + w * (B[i + 1] - A[i + 1]); if (density(x, y) < thr) bad.push(x, y); else g.fillRect((x + L) / 2 / L * n - r / 2, (L - y) / 2 / L * n - r / 2, r, r); }
      g.fillStyle = "#ff4d5e"; for (let i = 0; i < bad.length; i += 2) g.fillRect((bad[i] + L) / 2 / L * n - r * .6, (L - bad[i + 1]) / 2 / L * n - r * .6, r * 1.2, r * 1.2);
      const o = off[a], v = o[Math.min(k, o.length - 1)] * (1 - w) + o[Math.min(k + 1, o.length - 1)] * w, t = `${v.toFixed(0)}% off the shape`, e = $(`[data-s=${ARMS[a][0]}]`); if (e.textContent !== t) e.textContent = t;
    });
    $("output").textContent = Math.round(U[k] + w * ((U[k + 1] ?? U[k]) - U[k])).toLocaleString("en-US"); $("[data-do=play]").textContent = play ? "Pause" : "Train";
  }
  function pick() {                                 // the runs for the chosen size and guidance
    const q = D.runs[size], R = ARMS.map(([k]) => k === "teacher" ? D.teacher[guide] : k === "more" ? q.more : q[guide][k]); P = R.map(points); off = R.map(r => r.off);
    root.querySelectorAll("[data-size]").forEach(b => b.setAttribute("aria-pressed", b.dataset.size === size)); root.querySelectorAll("[data-guide]").forEach(b => b.setAttribute("aria-pressed", b.dataset.guide === guide)); kick();
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); }, input = $("input");
  const step = last => now => { if (!play) return; s = Math.min(K, s + Math.max(0, Math.min(now - last, 100)) / 450); input.value = s; if (s >= K) play = 0; draw(); if (play) play = requestAnimationFrame(step(now)); };
  input.oninput = () => { play = 0; s = +input.value; kick(); };
  $("[data-do=play]").onclick = () => { if (play) { cancelAnimationFrame(play); play = 0; kick(); return; } if (s >= K) s = 0; play = requestAnimationFrame(step(performance.now())); };
  root.querySelectorAll("[data-size]").forEach(b => b.onclick = () => { size = b.dataset.size; pick(); }); root.querySelectorAll("[data-guide]").forEach(b => b.onclick = () => { guide = b.dataset.guide; pick(); });
  pick(); new ResizeObserver(kick).observe(cvs[0]); kick();
}
return { mount };
})();
