/* Page behavior: the widgets and charts, then LaTeX, and the film for readers who ask for less motion. */
"use strict";
const at = id => document.getElementById(id);
Sketch.hero(at("lesson"));
Sketch.mount(at("sketch"));
Drive.mount(at("drive"));
Students.mount(at("toy-students"), window.TOY_STUDENTS);
Charts.recovered(at("chart-recovered"), window.CHARTS);
Charts.gap(at("chart-gap"), window.CHARTS);
Charts.images(at("chart-images"), window.CHARTS);
Charts.learn(at("chart-learn"), window.MORE);
Charts.byT(at("chart-byt"), window.MORE);
Charts.path(at("chart-path"), window.MORE);
window.viewer = BoxViewer.mount(at("box-viewer"));
renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelectorAll("img[data-anim]").forEach(im => {
  const film = im.src; im.src = im.dataset.still; const a = document.createElement("a"); a.href = film; a.textContent = "Play the animation"; a.className = "film-link"; im.after(a);
});
