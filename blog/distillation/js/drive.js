/* Two students learn to drive the same road from the same teacher. No libraries.
 *
 * The car moves at constant speed; its state is (x, y, heading) and a driver chooses only how fast to turn. The teacher knows
 * the bend of the road and steers back to the middle. A student is a ridge fit (120 random cosine features) to the teacher's
 * turn rate at the states it was shown: a deliberately small model. Every round adds one lap of labeled states: for the SFT
 * student a lap driven by the teacher, for the on-policy student a lap driven by the student itself, labeled by the teacher.
 * The first lap is the teacher's for both. Drive.experiment() gives the averages quoted in the post (run it in node). */
"use strict";
window.Drive = (() => {
const R = a => 1 + 0.24 * Math.cos(3 * a) + 0.10 * Math.sin(2 * a), dR = a => -0.72 * Math.sin(3 * a) + 0.20 * Math.cos(2 * a), ddR = a => -2.16 * Math.cos(3 * a) - 0.40 * Math.sin(2 * a);
const DT = 0.02, LAP = 370, HALF = 0.11, EDGE = 1.6, NF = 120, RIDGE = 1e-4, SHOW = 2 * LAP;   // step, steps per lap, half-width of the road, edge of the map
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = u => () => Math.sqrt(-2 * Math.log(Math.max(u(), 1e-12))) * Math.cos(2 * Math.PI * u());
const offset = (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), q = dR(a) / R(a); return (r - R(a)) / Math.sqrt(1 + q * q); };   // distance from the middle, to first order
const clip = (v, m) => Math.max(-m, Math.min(m, v));
function teacher(x, y, h) {
  const a = Math.atan2(y, x), r = R(a), d = dR(a), n = Math.hypot(r, d), along = Math.atan2(d * Math.sin(a) + r * Math.cos(a), d * Math.cos(a) - r * Math.sin(a));
  const bend = (r * r + 2 * d * d - r * ddR(a)) / n ** 3, aim = along + clip(3 * offset(x, y), 1.2);
  return clip(bend + 8 * Math.atan2(Math.sin(aim - h), Math.cos(aim - h)), 12);
}
const FEAT = (() => { const g = normal(rng(8)), u = rng(6); return Array.from({ length: NF }, () => [1.5 * g(), 1.5 * g(), g(), g(), 2 * Math.PI * u()]); })();
function Student() {
  const A = new Float64Array(NF * NF), B = new Float64Array(NF), C = new Float64Array(NF), f = new Float64Array(NF); let n = 0;
  const phi = (x, y, h) => { const c = Math.cos(h), s = Math.sin(h); for (let k = 0; k < NF; k++) { const w = FEAT[k]; f[k] = Math.cos(w[0] * x + w[1] * y + w[2] * c + w[3] * s + w[4]); } };
  return {
    learn(states) {
      for (const [x, y, h] of states) { phi(x, y, h); const v = teacher(x, y, h); n++; for (let i = 0; i < NF; i++) { B[i] += f[i] * v; for (let j = 0; j <= i; j++) A[i * NF + j] += f[i] * f[j]; } }
      const L = A.slice(); for (let i = 0; i < NF; i++) L[i * NF + i] += RIDGE * n;     // least squares by Cholesky
      for (let i = 0; i < NF; i++) for (let j = 0; j <= i; j++) { let s = L[i * NF + j]; for (let k = 0; k < j; k++) s -= L[i * NF + k] * L[j * NF + k]; L[i * NF + j] = i === j ? Math.sqrt(s) : s / L[j * NF + j]; }
      for (let i = 0; i < NF; i++) { let s = B[i]; for (let k = 0; k < i; k++) s -= L[i * NF + k] * C[k]; C[i] = s / L[i * NF + i]; }
      for (let i = NF - 1; i >= 0; i--) { let s = C[i]; for (let k = i + 1; k < NF; k++) s -= L[k * NF + i] * C[k]; C[i] = s / L[i * NF + i]; }
    },
    act(x, y, h) { phi(x, y, h); let a = 0; for (let k = 0; k < NF; k++) a += f[k] * C[k]; return clip(a, 12); },
  };
}
function drive(policy, gust, seed, steps) {         // starts in the middle of the road; ends early at the edge of the map
  const g = normal(rng(seed)); let x = R(0), y = 0, h = Math.atan2(R(0), dR(0)); const p = [[x, y, h]];
  for (let i = 0; i < steps; i++) { h += policy(x, y, h) * DT + gust * Math.sqrt(DT) * g(); x += Math.cos(h) * DT; y += Math.sin(h) * DT; if (Math.abs(x) > EDGE || Math.abs(y) > EDGE) break; p.push([x, y, h]); }
  return p;
}
const ok = s => Math.abs(offset(s[0], s[1])) < HALF;
const share = (policy, gust, seed, tests) => { let m = 0; for (let q = 0; q < tests; q++) m += drive(policy, gust, seed + q, SHOW).filter(ok).length / (SHOW + 1); return m / tests; };
function Race(gust, seed) {                         // both students, round by round
  const first = drive(teacher, gust, seed * 1000, LAP), sides = [0, 1].map(() => { const s = Student(); s.learn(first); return { s, laps: [first] }; }); let round = 1;
  return { sides, gust, seed, get round() { return round; },
    next() { sides.forEach((q, i) => { const lap = drive(i ? q.s.act : teacher, gust, seed * 1000 + round, LAP); q.laps.push(lap); q.s.learn(lap); }); round++; },
    score: (tests = 20) => sides.map(q => share(q.s.act, gust, seed * 1000 + 500, tests)) };
}
function experiment(rounds, gust, seed, tests) { const r = Race(gust, seed), out = [r.score(tests)]; for (let i = 1; i < rounds; i++) { r.next(); out.push(r.score(tests)); } return out; }

// ---------- the widget
const WIND = [["None", 0], ["Light", 0.05], ["Gusty", 1.4]], MAX = 8;
const COL = ["#e76624", "#338ced"], NAME = ["SFT student", "On-policy student"], KEY = ["sft", "own"], LEARNS = ["learns from laps driven by the teacher", "learns from its own laps, corrected by the teacher"];
function mount(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="cells two">${NAME.map((n, i) => `<figure><canvas role="img" aria-label="${n} driving on a curved closed road"></canvas><figcaption><i class="sw ${KEY[i]}"></i><b>${n}</b> ${LEARNS[i]}<strong data-s="${i}"></strong></figcaption></figure>`).join("")}</div>
  <div class="toy-controls tv-controls">
    <fieldset><legend>Training</legend><button type="button" data-do="next">One more lap each</button><button type="button" data-do="reset">Start over</button></fieldset>
    <fieldset><legend>Wind</legend>${WIND.map(([t], i) => `<button type="button" data-w="${i}">${t}</button>`).join("")}</fieldset>
    <fieldset><legend>Show</legend><button type="button" data-do="again">Drive again</button></fieldset>
  </div><p class="toy-read" aria-live="polite"></p>`;
  const $ = s => root.querySelector(s), cvs = [...root.querySelectorAll("canvas")], still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let wind = 1, seed = 1, own = 100, race, paths = [], t0 = 0, raf = 0, go = 1, test = 0;
  function draw(i) {
    const c = cvs[i], dpr = devicePixelRatio || 1, n = Math.round(c.clientWidth * dpr); if (!n) return; if (c.width !== n) c.width = c.height = n;
    const g = c.getContext("2d"), k = n / (2 * EDGE), X = x => (x + EDGE) * k, Y = y => (EDGE - y) * k;
    g.fillStyle = "#07080c"; g.fillRect(0, 0, n, n);
    const road = () => { g.beginPath(); for (let j = 0; j <= 240; j++) { const a = j / 240 * 2 * Math.PI; g[j ? "lineTo" : "moveTo"](X(R(a) * Math.cos(a)), Y(R(a) * Math.sin(a))); } g.closePath(); };
    g.lineJoin = "round"; road(); g.strokeStyle = "#2b303d"; g.lineWidth = 2 * HALF * k; g.stroke(); road(); g.strokeStyle = "#555c6e"; g.lineWidth = dpr; g.setLineDash([6 * dpr, 6 * dpr]); g.stroke(); g.setLineDash([]);
    g.fillStyle = COL[i]; g.globalAlpha = 0.75; const r = 2.4 * dpr; for (const lap of race.sides[i].laps) for (let j = 0; j < lap.length; j += 5) g.fillRect(X(lap[j][0]) - r / 2, Y(lap[j][1]) - r / 2, r, r); g.globalAlpha = 1;
    const p = paths[i], m = Math.min(p.length - 1, Math.round(go * SHOW)); g.lineWidth = 2 * dpr; g.lineCap = "round";
    for (let j = 0; j < m;) { const on = ok(p[j]); g.beginPath(); g.moveTo(X(p[j][0]), Y(p[j][1])); while (j < m && ok(p[j]) === on) { j++; g.lineTo(X(p[j][0]), Y(p[j][1])); } g.strokeStyle = on ? "#f3f1ea" : "#ff4d5e"; g.stroke(); }
    const [x, y, h] = p[m]; g.save(); g.translate(X(x), Y(y)); g.rotate(-h); g.fillStyle = ok(p[m]) ? "#fff" : "#ff4d5e"; g.beginPath(); g.moveTo(9 * dpr, 0); g.lineTo(-6 * dpr, 5.5 * dpr); g.lineTo(-6 * dpr, -5.5 * dpr); g.closePath(); g.fill(); g.restore();
  }
  const both = () => { draw(0); draw(1); };
  const tick = now => { go = Math.min(1, Math.max(0, (now - t0) / 4200)); both(); raf = go < 1 ? requestAnimationFrame(tick) : 0; };
  function play() { paths = race.sides.map(q => drive(q.s.act, race.gust, race.seed * 1000 + 500 + test, SHOW)); cancelAnimationFrame(raf); if (still) { go = 1; both(); } else { t0 = performance.now(); go = 0; raf = requestAnimationFrame(tick); } }
  function show() {
    const s = race.score(20).map(v => Math.round(100 * v)); s.forEach((v, i) => { $(`[data-s="${i}"]`).textContent = `${v}% of the time on the road`; });
    const n = race.round; $(".toy-read").textContent = n === 1 ? "After 1 lap. The first lap is the teacher's, so the two students are still the same. Dots: the places where the teacher has shown what to do. Line: a new drive of two laps, red when off the road." : `After ${n} laps each. Dots: the places where the teacher has shown what to do. The percentages are averages over 20 new drives of two laps; the teacher itself scores ${own}%.`;
    $("[data-do=next]").disabled = n >= MAX; root.querySelectorAll("[data-w]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.w === wind)); play();
  }
  const reset = () => { test = 0; race = Race(WIND[wind][1], seed); own = Math.round(100 * share(teacher, WIND[wind][1], seed * 1000 + 500, 20)); show(); };
  $("[data-do=next]").onclick = () => { race.next(); show(); }; $("[data-do=reset]").onclick = () => { seed++; reset(); }; $("[data-do=again]").onclick = () => { test = (test + 1) % 20; play(); };
  root.querySelectorAll("[data-w]").forEach(b => b.onclick = () => { wind = +b.dataset.w; reset(); });
  new ResizeObserver(() => { if (race && !raf) both(); }).observe(cvs[0]);
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); reset(); } }, { threshold: 0.3 }).observe(root);
}
return { mount, experiment, WIND };
})();
