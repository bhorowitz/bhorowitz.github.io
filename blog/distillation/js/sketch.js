/* A sketch, not data: where each method gives its lessons, and who answers. Time on the path runs left to right, the state is the
 * height. Runs follow the exact flow from one round cloud to two clumps; the student aims short of the clumps, so that its runs need correcting. */
"use strict";
window.Sketch = (() => {
const S0 = 0.5, M = 0.95, SHARP = [M, 0.09], POOR = [0.42, 0.3], TS = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88], Y0 = [-0.62, 0.2, 0.78, -0.16, 0.45], YMAX = 1.55;
const PANELS = [
  { key: "more", sw: "more", name: "Continued training", where: "Trains on bridge states built from the simulations and noise.", who: "Target: the original training objective.", dot: "#00a888", arrow: "#f2b65a" },
  { key: "sft", sw: "sft", name: "SFT", where: "Trains on the teacher's trajectories.", who: "Target: the teacher's drift at that state.", dot: "#e76624", run: "#a5a6a3", arrow: "#e9e7e1", s: SHARP },
  { key: "own", sw: "own", name: "On-policy", where: "Trains mostly on its own trajectories.", who: "Target: the teacher's drift at that state.", dot: "#338ced", run: "#338ced", arrow: "#e9e7e1", s: POOR }];
function field(y, t, [at, s]) {                      // mean velocity x1 - x0 at state y, for x0 ~ N(0, S0) and two clumps at +-at of width s
  const V = (1 - t) ** 2 * S0 * S0 + t * t * s * s + 1e-9, c = t * s * s - (1 - t) * S0 * S0; let a = 0, b = 0;
  for (const m of [-at, at]) { const d = y - t * m, w = Math.exp(-d * d / (2 * V)) + 1e-12; a += w * (m + c / V * d); b += w; } return a / b;
}
function run(y, s) { const p = [y]; for (let i = 0; i < 100; i++) { y += field(y, i / 100, s) / 100; p.push(y); } return p; }
const DATA = Y0.map((y, i) => [y, [0.98, -0.85, 0.9, -1.0, 0.86][i]]);
for (const p of PANELS) {
  p.runs = p.s ? Y0.map(y => run(y, p.s)) : DATA.map(([a, b]) => Array.from({ length: 101 }, (_, i) => a + (b - a) * i / 100));
  p.lessons = p.runs.map((r, j) => TS.map(t => { const y = r[Math.round(t * 100)]; return [t, y, p.s ? field(y, t, SHARP) : DATA[j][1] - DATA[j][0]]; }));
}
function canvas(c, aspect, ymax = YMAX) {                         // size the bitmap, paint the two end states; null while the canvas has no width
  const dpr = devicePixelRatio || 1, W = Math.round(c.clientWidth * dpr), H = Math.round(W * aspect); if (!W) return null; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d"), X = t => W * (0.07 + 0.86 * t), k = H * 0.42 / ymax, Y = y => H * 0.47 - k * y; g.fillStyle = "#07080c"; g.fillRect(0, 0, W, H);
  for (const [t, f, col] of [[0, y => Math.exp(-y * y / (2 * S0 * S0)), "90,110,160"], [1, y => Math.exp(-((Math.abs(y) - M) ** 2) / (2 * 0.13 ** 2)), "242,160,70"]]) for (let i = 0; i < 60; i++) { const y = ymax * (-0.97 + 1.94 * i / 59); g.fillStyle = `rgba(${col},${(0.75 * f(y)).toFixed(3)})`; g.fillRect(X(t) - 5 * dpr, Y(y) - H * 0.0085, 10 * dpr, H * 0.017); }
  g.font = `${11.5 * dpr}px system-ui, sans-serif`; g.fillStyle = "#a5a6a3"; g.textAlign = "left"; g.fillText("dark matter", X(0) - 5 * dpr, H - 8 * dpr); g.textAlign = "right"; g.fillText("gas", X(1) + 5 * dpr, H - 8 * dpr);
  return { g, X, Y, k, W, H, dpr };
}
function arrow({ g, X, Y, k, dpr }, t, y, v, col, size, wide) {
  const dx = X(1) - X(0), dy = -v * k, L = Math.hypot(dx, dy), ax = dx / L, ay = dy / L, x0 = X(t), y0 = Y(y), x1 = x0 + ax * size * dpr, y1 = y0 + ay * size * dpr, h = 5 * dpr;
  g.strokeStyle = g.fillStyle = col; g.lineWidth = wide * dpr; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - ax * h, y1 - ay * h); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - ax * h * 1.5 - ay * h * 0.7, y1 - ay * h * 1.5 + ax * h * 0.7); g.lineTo(x1 - ax * h * 1.5 + ay * h * 0.7, y1 - ay * h * 1.5 - ax * h * 0.7); g.closePath(); g.fill(); return [x1, y1];
}
function disc({ g, X, Y, dpr }, t, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(X(t), Y(y), r * dpr, 0, 2 * Math.PI); g.fill(); }
function animate(root, cv, step, draw) {              // runs only while visible; step(ms) advances the clock
  let raf = 0, last = null; const tick = now => { if (last !== null) step(Math.max(0, Math.min(100, now - last))); last = now; draw(); raf = requestAnimationFrame(tick); };
  new ResizeObserver(() => { if (!raf) draw(); }).observe(cv); draw(); if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  new IntersectionObserver(es => { const on = es.at(-1).isIntersecting; if (on && !raf) { last = null; raf = requestAnimationFrame(tick); } else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(root);
}
const EACH = 2300, HOLD = 2200, TOTAL = EACH * Y0.length + HOLD;
function mount(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="cells three">${PANELS.map(p => `<figure><canvas role="img" aria-label="Sketch: ${p.name}. ${p.where} ${p.who}"></canvas><figcaption><i class="sw ${p.sw}"></i><b>${p.name}</b><br>${p.where}<br>${p.who}</figcaption></figure>`).join("")}</div>`;
  const cvs = [...root.querySelectorAll("canvas")]; let clock = TOTAL - 1;
  animate(root, cvs[0], ms => { clock += ms; }, () => {
    const now = clock % TOTAL, cur = Math.min(Y0.length - 1, Math.floor(now / EACH)), u = Math.min(1, (now - cur * EACH) / (EACH * 0.85));
    cvs.forEach((c, k) => {
      const p = PANELS[k], f = canvas(c, 0.72); if (!f) return; const { g, X, Y, dpr } = f;
      for (let r = 0; r <= cur; r++) {
        const q = r < cur ? 1 : u, n = Math.round(100 * q), path = p.runs[r], fresh = r === cur;
        g.globalAlpha = fresh ? 0.95 : 0.4; g.strokeStyle = p.run || "#59607a"; g.lineWidth = (p.run ? 2 : 1) * dpr; g.setLineDash(p.run ? [] : [4 * dpr, 4 * dpr]);
        g.beginPath(); for (let i = 0; i <= (p.run ? n : 100); i++) g[i ? "lineTo" : "moveTo"](X(i / 100), Y(path[i])); g.stroke(); g.setLineDash([]);
        g.globalAlpha = fresh ? 1 : 0.7;
        for (const [t, y, v] of p.lessons[r]) if (t <= q) { arrow(f, t, y, v, p.arrow, 30, 1.7); disc(f, t, y, 3.6, p.dot); }
        if (p.run && fresh && q < 1) { g.globalAlpha = 1; disc(f, q, path[n], 4, "#fff"); }
      }
      g.globalAlpha = 1;
    });
  });
}

/* The opening diagram: one lesson at a time, SFT beside on-policy. Light is the teacher, color the student. Both students improve on the
 * same made-up schedule GAIN; the only difference between the panels is who makes the practice run. */
const GAIN = [0, 0.4, 0.65, 0.82, 0.92], STARTS = [0.55, -0.3, 0.16, -0.72], ASK = [0.2, 0.42, 0.62, 0.8], NAIVE = [0.12, 0.3], TALL = 1.22, LIGHT = "#e9e7e1";
const CROWD = Array.from({ length: 14 }, (_, i) => -1.04 + 2.08 * i / 13), RUN = 2600, LOOK = 1300, FIX = 1500, REST = 500, LESSON = RUN + LOOK + FIX + REST, END = 2600;
const HERO = [{ name: "SFT", col: "#e76624", sw: "sft", own: false, line: "The teacher generates the trajectory; the student is trained along it." }, { name: "On-policy", col: "#338ced", sw: "own", own: true, line: "The student generates the trajectory; the teacher supplies targets along it." }];
const answer = (y, t, a) => (1 - a) * field(y, t, NAIVE) + a * field(y, t, SHARP);
function go(y, a) { const p = [y]; for (let i = 0; i < 100; i++) { y += answer(y, i / 100, a) / 100; p.push(y); } return p; }
function hero(root) {
  const STEPS = ["Run", "Ask", "Correct"];
  root.classList.add("lesson");
  root.innerHTML = `<div class="steps" aria-hidden="true"><span class="n"></span>${STEPS.map((s, i) => `<span class="st"><b>${i + 1}</b> ${s}</span>`).join("")}</div><div class="pair">${HERO.map(p => `<div><h2><i class="sw ${p.sw}"></i>${p.name}</h2><p>${p.line}</p><canvas role="img" aria-label="Diagram of ${p.name}. ${p.line} At four points of the run, the student's direction is compared with the teacher's and turned toward it."></canvas></div>`).join("")}</div>`;
  const cvs = [...root.querySelectorAll("canvas")], st = [...root.querySelectorAll(".st")], count = root.querySelector(".n"), ease = u => u * u * (3 - 2 * u), clip = u => Math.max(0, Math.min(1, u));
  const runs = HERO.map(p => STARTS.map((y, r) => go(y, p.own ? GAIN[r] : 1))), total = LESSON * STARTS.length + END; let clock = RUN + LOOK * 0.8, shown = "";
  animate(root, cvs[0], ms => { clock = (clock + ms) % total; }, () => {
    const over = clock >= LESSON * STARTS.length, r = over ? STARTS.length - 1 : Math.floor(clock / LESSON), at = over ? LESSON : clock - r * LESSON;
    const q = clip(at / RUN), fix = ease(clip((at - RUN - LOOK) / FIX)), fade = 1 - clip((at - RUN - LOOK - FIX) / REST), a = GAIN[r] + (GAIN[r + 1] - GAIN[r]) * fix, step = over ? -1 : at < RUN ? 0 : at < RUN + LOOK ? 1 : 2;
    const key = `${r}${step}`; if (key !== shown) { shown = key; count.textContent = over ? "After 4 updates" : `Update ${r + 1} of 4`; st.forEach((e, i) => e.classList.toggle("on", i === step)); }
    const crowd = CROWD.map(y => go(y, a));
    cvs.forEach((c, k) => {
      const p = HERO[k], f = canvas(c, 0.66, TALL); if (!f) return; const { g, X, Y, dpr } = f, path = runs[k][r], n = Math.round(100 * q);
      g.strokeStyle = p.col; g.lineWidth = 1.1 * dpr; g.globalAlpha = over ? 0.75 : 0.34; for (const w of crowd) { g.beginPath(); w.forEach((y, i) => g[i ? "lineTo" : "moveTo"](X(i / 100), Y(y))); g.stroke(); }
      if (fade > 0) {
        const asked = clip((at - RUN) / 300), up = path[100] > 0 ? 1 : -1;
        g.globalAlpha = fade * (1 - 0.6 * asked); g.strokeStyle = p.own ? p.col : LIGHT; g.lineWidth = 3 * dpr; g.beginPath(); for (let i = 0; i <= n; i++) g[i ? "lineTo" : "moveTo"](X(i / 100), Y(path[i])); g.stroke();
        for (const [i, t] of ASK.entries()) if (t <= q) {
          const y = path[Math.round(t * 100)], ask = clip((at - RUN - i * 90) / 250);
          if (ask > 0) { g.globalAlpha = fade * ask; const size = 0.15 * c.clientWidth, A = arrow(f, t, y, field(y, t, SHARP), LIGHT, size, 2.4), B = arrow(f, t, y, answer(y, t, a), p.col, size, 2.8);
            if (i === 1) { g.font = `600 ${13 * dpr}px system-ui, sans-serif`; g.textAlign = "right"; g.globalAlpha *= 1 - clip((at - RUN - LOOK) / 300); g.fillStyle = LIGHT; g.fillText("teacher", A[0], A[1] + (up > 0 ? -10 : 20) * dpr); g.fillStyle = p.col; g.fillText("student", B[0], B[1] + (up > 0 ? 20 : -10) * dpr); } }
          g.globalAlpha = fade; disc(f, t, y, 5.4, "#07080c"); disc(f, t, y, 4, "#fff");
        }
        if (q < 1) { const col = p.own ? p.col : LIGHT; disc(f, q, path[n], 6, col); g.font = `600 ${13 * dpr}px system-ui, sans-serif`; g.textAlign = q > 0.8 ? "right" : "left"; g.fillStyle = col; g.fillText(p.own ? "student's run" : "teacher's run", X(q), Y(path[n]) + (up > 0 ? -14 : 24) * dpr); }
      }
      g.globalAlpha = 1;
    });
  });
}
return { mount, hero };
})();
