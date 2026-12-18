/* Page behavior: the widgets and charts, then LaTeX, and the film for readers who ask for less motion. */
"use strict";
const at = id => document.getElementById(id);
Flows.mount(at("flows"), window.FLOWS);
Tokens.mount(at("tokens"));
Solve.mount(at("solve"), window.SOLVE);
Slopes.mount(at("slopes"));
Compare.mount(at("compare"), window.COMPARE);
Charts.gain(at("chart-rt"), window.NUMBERS, ["rt1", "rt2"], ["first 64 flows", "second 64 flows"]);
Charts.gain(at("chart-blast"), window.NUMBERS, ["blast"], [""]);
Charts.clock(at("chart-clock"), window.NUMBERS.clock);
renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
if (matchMedia("(prefers-reduced-motion: reduce)").matches) document.querySelectorAll("img[data-anim]").forEach(im => {
  const film = im.src; im.src = im.dataset.still; const a = document.createElement("a"); a.href = film; a.textContent = "Play the animation"; a.className = "film-link"; im.after(a);
});
