/* Which patches look at which: plain ViT attention and the windows of Poseidon-T (patch 4, window 16 patches, shift 8, patches merged 2 x 2 between levels). */
"use strict";
window.Tokens = (() => {
const MODE = [
  { t: "Plain ViT", n: 32, g: () => 0, s: "Every patch looks at every other patch. That is simple and sees everything at once, but the work grows with the square of the number of patches." },
  { t: "Windows", n: 32, g: i => Math.floor(i / 16), s: "Poseidon, first layer. The picture is cut into four windows, and a patch only looks inside its own." },
  { t: "Shifted windows", n: 32, g: i => Math.floor((i + 8) / 16), s: "Second layer. The windows move by half their size, so patches that were separated by an edge can now talk." },
  { t: "Merged, 8 pixels", n: 16, g: () => 0, s: "One level down, each block of 2 × 2 patches has been merged into one. A single window now covers the whole picture." },
  { t: "Merged, 32 pixels", n: 4, g: () => 0, s: "At the bottom of the U the whole flow is 16 patches. Here it is cheap to pass news from one end of the box to the other. Then the levels are undone one by one, back to full resolution." },
];
function mount(root) {
  root.classList.add("toy", "tv");
  root.innerHTML = `<div class="tokens"><canvas tabindex="0" role="application" aria-label="A flow cut into patches. Move over it, or use the arrow keys, to choose a patch."></canvas><div><div class="tv-controls"><fieldset><legend>Attention</legend>${MODE.map((m, i) => `<button type="button" data-m="${i}">${m.t}</button>`).join("")}</fieldset></div><p aria-live="polite"><strong></strong><span data-o="of"></span></p><p data-o="s"></p></div></div>`;
  const c = root.querySelector("canvas"), $ = s => root.querySelector(s); let m = 1, at = [.3, .72], im = null;
  function draw() {
    const { n, g: grp, s } = MODE[m], i = Math.min(n - 1, Math.floor(at[0] * n)), j = Math.min(n - 1, Math.floor(at[1] * n)); let seen = 0;
    if (im) Sprite.cell(c, im, 48); const g = Sprite.size(c), w = c.width / n;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { if (grp(a) === grp(i) && grp(b) === grp(j)) seen++; else { g.fillStyle = "#050609cc"; g.fillRect(a * w, b * w, w + 1, w + 1); } }
    g.strokeStyle = "#ffffff38"; g.lineWidth = 1; g.beginPath(); for (let a = 1; a < n; a++) { const q = Math.round(a * w) + .5; g.moveTo(q, 0); g.lineTo(q, c.height); g.moveTo(0, q); g.lineTo(c.width, q); } g.stroke();
    g.strokeStyle = "#ff4d5e"; g.lineWidth = 3 * Math.min(2, devicePixelRatio || 1); g.strokeRect(i * w, j * w, w, w);
    $("strong").textContent = seen.toLocaleString("en-US"); $("[data-o=of]").textContent = `of ${(n * n).toLocaleString("en-US")} patches are seen by the red one, each ${128 / n} × ${128 / n} pixels`; $("[data-o=s]").textContent = s; Sprite.pressed(root, "m", m);
  }
  const move = e => { const b = c.getBoundingClientRect(); at = [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height].map(v => Math.max(0, Math.min(.999, v))); draw(); };
  c.onpointermove = c.onpointerdown = move; c.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); at = at.map((v, q) => Math.max(.001, Math.min(.999, v + d[q] / MODE[m].n))); draw(); } };
  root.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { m = +b.dataset.m; draw(); } }); new ResizeObserver(draw).observe(c);
  Sprite.seen(root, async () => { im = await Sprite.load("flow_rt_0"); draw(); });
}
return { mount };
})();
