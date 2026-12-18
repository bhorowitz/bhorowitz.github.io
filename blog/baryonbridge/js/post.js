/* Page behavior: the widgets, then LaTeX (the widgets write some of it), and films that respect reduced motion. */
"use strict";
Toy.simple(document.getElementById("toy-simple"));
Toy.bridge(document.getElementById("toy-bridge"));
Toy.guideShape(document.getElementById("toy-guide-shape"), window.TOY_SHAPES);
Toy.guide(document.getElementById("toy-guide"), window.TOY_NETS);
PM2D.mount(document.getElementById("pm2d"));
window.viewer = CosmoViewer.mount(document.getElementById("cosmo-viewer"));
// Write math in index.html as $...$ (inline) or $$...$$ (display).
renderMathInElement(document.body, {
  delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false,
});
// Animated WebP films play by themselves; readers who ask for less motion get a still frame and a link to the film.
if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelectorAll("img[data-anim]").forEach(im => {
  const film = im.src; im.src = im.dataset.still; const a = document.createElement("a"); a.href = film; a.textContent = "Play the animation";
  a.className = "film-link"; im.after(a);
});

// Footnotes open on hover (CSS). A tap or Enter toggles one; a tap elsewhere or Escape closes it.
document.addEventListener("click", e => {
  const ref = e.target.closest(".fn-ref"), fn = ref && ref.parentElement;
  document.querySelectorAll(".fn.open").forEach(x => { if (x !== fn) x.classList.remove("open"); });
  if (fn) fn.classList.toggle("open");
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".fn.open").forEach(x => x.classList.remove("open"));
});
