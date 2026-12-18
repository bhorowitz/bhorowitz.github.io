/* Page behaviour: LaTeX, videos that play only while on screen, and the three widgets. */
"use strict";
// Write maths in index.html as $...$ (inline) or $$...$$ (display). A plain dollar sign is \$.
renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
// Readers who ask their system for less motion get paused videos with controls.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const watch = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting: on }) => { if (on) v.play().catch(() => {}); else v.pause(); }), { threshold: .35 });
document.querySelectorAll("video[data-auto]").forEach(v => { if (!still) watch.observe(v); });
MeshPlay.mount(document.getElementById("playground"));
Timing.mount(document.getElementById("timing"));
Advect.mount(document.getElementById("advect"));
