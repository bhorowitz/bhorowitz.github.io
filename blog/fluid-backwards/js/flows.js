/* The four test problems: a film of each flow, and the solver's exact response to a small change of the start. Data: web/scripts/films.py. */
"use strict";
window.Flows = (() => {
const P = {
  rt: { name: "Rayleigh–Taylor", shows: "Density", nudge: ["The interface is bent a little", "Gravity is a little stronger"], text: "A heavy layer lies inside a light fluid, and gravity pulls outward from its middle, up in the upper half and down in the lower one. So both interfaces are top-heavy, and any dent grows into bubbles and fingers." },
  blast: { name: "Blast in clumps", shows: "Density, logarithmic", nudge: ["The clumps are a little different", "The explosion is a little stronger"], text: "An explosion goes off in clumpy gas. The shock wave runs ahead through thin gas, lags behind dense clumps, and sweeps both into a shell." },
  cool: { name: "Cooling remnant", shows: "Density, logarithmic", nudge: ["The clumps are a little different", "The explosion is a little stronger"], text: "A supernova in clumpy gas, with the gas allowed to radiate its heat away. The shocked shell loses its pressure, so it becomes thin, dense and wrinkled." },
  turb: { name: "Turbulence", shows: "Vorticity, the local spin of the fluid", nudge: ["The first eddies are a little different"], text: "Eddies stir each other into thin sheets and slowly fade. Small differences in the start are stretched and folded along with everything else." },
};
function mount(root, D) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="cells sq two"><figure><p class="hd">The flow</p><canvas role="img" aria-label="Film of the flow"></canvas><figcaption data-o="shows"></figcaption></figure><figure><p class="hd">What a small change of the start does</p><canvas role="img" aria-label="Map of the response"></canvas><figcaption>Red: more than before. Blue: less.</figcaption></figure></div>
  <div class="tv-controls"><fieldset><legend>Problem</legend>${Object.keys(P).map(k => `<button type="button" data-p="${k}">${P[k].name}</button>`).join("")}</fieldset>
  <fieldset><legend>Start</legend><button type="button" data-i="0">A</button><button type="button" data-i="1">B</button></fieldset>
  <fieldset data-o="nudges"></fieldset>
  <div class="tv-time"><button type="button" data-do="play">Pause</button><label><b>Time <output></output></b><input type="range" min="0" max="48" value="0" aria-label="Time"></label></div></div><p class="toy-read"></p>`;
  const $ = s => root.querySelector(s), cv = root.querySelectorAll("canvas"), range = $("input"); let p = "rt", i = 0, k = 0, t = 0, play = !Sprite.still(), im = [null, null], last = 0, hold = 0;
  const draw = () => { const n = Math.round(t); im.forEach((q, j) => q && Sprite.cell(cv[j], q, n)); range.value = n; $("output").textContent = `${Math.round(100 * n / 48)}%`; };
  async function pick() {
    Sprite.pressed(root, "p", p); Sprite.pressed(root, "i", i); $("[data-o=shows]").textContent = P[p].shows; $("[data-o=nudges]").innerHTML = `<legend>The change</legend>` + P[p].nudge.map((s, j) => `<button type="button" data-k="${j}">${s}</button>`).join(""); Sprite.pressed(root, "k", k); $(".toy-read").textContent = P[p].text;
    const key = p + i + k, got = await Promise.all([Sprite.load(`flow_${p}_${i}`), Sprite.load(`nudge_${p}_${i}_${k}`)]); if (key === p + i + k) { im = got; draw(); }
  }
  function tick(now) { if (play && now - last > 65) { last = now; if (t < 48) { t++; draw(); } else if (++hold > 22) { hold = 0; t = 0; } } requestAnimationFrame(tick); }
  const button = () => { $("[data-do=play]").textContent = play ? "Pause" : "Play"; };
  root.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.p) { p = d.p; k = 0; t = 0; pick(); } else if (d.i) { i = +d.i; pick(); } else if (d.k) { k = +d.k; pick(); } else { play = !play; if (play && t >= 48) t = 0; button(); } });
  range.oninput = () => { t = +range.value; play = false; button(); draw(); }; new ResizeObserver(draw).observe(cv[0]);
  if (!play) t = 48; button(); Sprite.seen(root, () => { pick(); requestAnimationFrame(tick); });
}
return { mount };
})();
