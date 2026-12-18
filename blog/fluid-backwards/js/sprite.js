/* Pictures cut from an atlas of 128 x 128 cells (media/*.webp, made by web/scripts/build.py), drawn on a canvas. */
"use strict";
window.Sprite = (() => {
const kept = {};
const load = name => kept[name] || (kept[name] = new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = `media/${name}.webp`; }));
function size(c, ratio = 1) { const d = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(w * ratio); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } return c.getContext("2d"); }
function cell(c, im, k) { const g = size(c), n = im.width / 128; if (!c.width) return; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(im, (k % n) * 128 + .5, Math.floor(k / n) * 128 + .5, 127, 127, 0, 0, c.width, c.height); }
/* run f while the element is on screen; redraw when it changes size */
function seen(el, start) { let on = false; new IntersectionObserver(e => { if (e[0].isIntersecting && !on) { on = true; start(); } }, { rootMargin: "400px" }).observe(el); }
const pressed = (root, key, v) => root.querySelectorAll(`[data-${key}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[key] === String(v)));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
return { load, cell, size, seen, pressed, still };
})();
