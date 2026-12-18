/* The response to a nudge: solver, network trained on values, network trained on values and JVPs. Test flows 0-5 in order, two jumps to the final time. */
"use strict";
window.Compare = (() => {
const N = { rt: ["Bend the interface", "More gravity", "Heavier fluid"], blast: ["Change the clumps", "Change them another way", "More energy"] };
function mount(root, D) {
  root.classList.add("toy", "tv"); const fig = (h, l) => `<figure><p class="hd">${h}</p><canvas role="img" aria-label="${l}"></canvas><figcaption></figcaption></figure>`;
  root.innerHTML = `<div class="cells sq three">${fig("The simulator's answer", "Response of the simulator")}${fig('<i class="sw val"></i>Trained on values', "Response of the values-only network")}${fig('<i class="sw jvp"></i>Values and JVPs', "Response of the network trained with JVPs")}</div>
  <div class="cells sq three duo" style="margin-top:.9rem"><figure><p class="hd">Below each network</p><figcaption>Its answer minus the simulator's. White means no mistake.</figcaption></figure>${fig("What it gets wrong", "Error of the values-only network")}${fig("What it gets wrong", "Error of the network trained with JVPs")}</div>
  <div class="tv-controls"><fieldset><legend>Problem</legend><button type="button" data-p="rt">Rayleigh–Taylor</button><button type="button" data-p="blast">Blast in clumps</button></fieldset><fieldset data-o="n"></fieldset><fieldset><legend>Test flow</legend>${[1, 2, 3, 4, 5, 6].map((q, i) => `<button type="button" data-i="${i}">${q}</button>`).join("")}</fieldset></div>`;
  const $ = s => root.querySelector(s), cv = root.querySelectorAll("canvas"), cap = root.querySelectorAll("figcaption"); root.querySelector(".duo").classList.remove("duo"); let p = "rt", i = 0, k = 1, im = null;
  function draw() { if (!im) return; const r = 3 * i + k, [a, b] = D[p][r]; cv.forEach((c, j) => Sprite.cell(c, im, 5 * r + j)); cap[0].textContent = "The exact response of the final density"; cap[4].innerHTML = `Error <span class="num">${a.toFixed(1)}%</span>. Colors 3 times stronger than above`; cap[5].innerHTML = `Error <span class="num">${b.toFixed(1)}%</span>. Colors 3 times stronger than above`; }
  async function pick() { $("[data-o=n]").innerHTML = `<legend>Perturbation</legend>` + N[p].map((s, j) => `<button type="button" data-k="${j}">${s}</button>`).join(""); Sprite.pressed(root, "p", p); Sprite.pressed(root, "k", k); Sprite.pressed(root, "i", i); const q = p, got = await Sprite.load(`compare_${p}`); if (q === p) { im = got; draw(); } }
  root.addEventListener("click", e => { const d = (e.target.closest("button") || { dataset: {} }).dataset; if (d.p) p = d.p; else if (d.i) i = +d.i; else if (d.k) k = +d.k; else return; pick(); }); new ResizeObserver(draw).observe(cv[0]); Sprite.seen(root, pick);
}
return { mount };
})();
