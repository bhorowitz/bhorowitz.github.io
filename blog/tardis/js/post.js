/* Page behaviour: LaTeX, videos that play only while on screen, the sightline toy, and the click-to-load 3D map. */
"use strict";
// Write maths in index.html as $...$ (inline) or $$...$$ (display). A plain dollar sign is \$.
renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
// Readers who ask their system for less motion get paused videos with controls.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const watch = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting: on }) => { if (on) v.play().catch(() => {}); else v.pause(); }), { threshold: .35 });
document.querySelectorAll("video[data-auto]").forEach(v => { if (!still) watch.observe(v); });
Sightline.mount(document.getElementById("sightline"));
// The MPIA viewer is heavy, so it loads only on request.
document.querySelectorAll(".embed button[data-src]").forEach(b => b.onclick = () => {
  const f = document.createElement("iframe"); f.src = b.dataset.src; f.title = "Interactive 3D map of the CLAMATO DR2 Wiener-filtered flux, by Thomas Müller (MPIA)"; f.allow = "fullscreen"; f.allowFullscreen = true;
  b.replaceWith(f); f.focus();
});
