/* Page behavior: the widgets, then LaTeX (the widgets write some of it), and films that respect reduced motion. */
"use strict";
const at = id => document.getElementById(id);
Cover.mount(at("cover"), at("cover-play")); Graphs.Versus.mount(at("versus")); Graphs.Wires.mount(at("wires")); Halves.mount(at("halves2d")); Graphs.Walk.mount(at("walk-bh"), "bh"); Graphs.Walk.mount(at("walk-adj"), "adj"); Charts.Cost.mount(at("cost"));
Graphs.Walk.mount(at("walk-sto"), "sto"); Tree2D.mount(at("tree2d")); Shell.mount(at("shell2d")); Orbits.mount(at("orbits2")); Charts.Growth.mount(at("growth")); Sweep.mount(at("sweep")); PK.mount(at("pk"), window.PK_DATA); HMC.mount(at("hmc-player"), window.HMC_DATA);
// Write math in index.html as $...$ (inline) or $$...$$ (display).
renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
// The opening film plays by itself; readers who ask for less motion get a still frame and a link to the film.
if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelectorAll("img[data-anim]").forEach(im => {
  const film = im.src; im.src = im.dataset.still; const a = document.createElement("a"); a.href = film; a.textContent = "Play the animation"; a.className = "film-link"; im.after(a);
});
