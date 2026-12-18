/* Three SVG charts, drawn at the width of their figure, with tooltips. Numbers: data/charts.js (scripts/blog/build_distill.py charts). */
"use strict";
window.Charts = (() => {
const C = { onpolicy: "#257de0", sft: "#f47230", more: "#00b894", teacher: "#6d7280" }, NAME = { onpolicy: "On-policy", sft: "SFT", more: "Continued training", teacher: "Teacher" };
const NS = "http://www.w3.org/2000/svg";
const el = (p, t, a = {}, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; p.append(e); return e; };
function frame(root, H, draw) {                     // an SVG redrawn on resize, and one tooltip
  const svg = document.createElementNS(NS, "svg"), tip = document.createElement("div"), box = document.createElement("div"); tip.className = "tip"; tip.hidden = true; box.style.position = "relative"; box.append(svg, tip); root.append(box);
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", root.dataset.alt || "");
  const show = (x, y, head, rows) => { tip.textContent = ""; const b = document.createElement("b"); b.textContent = head; tip.append(b);
    for (const [v, n] of rows) { const d = document.createElement("div"), q = document.createElement("b"); q.textContent = v; d.append(q, " " + n); tip.append(d); }
    tip.hidden = false; const w = tip.offsetWidth, W = box.clientWidth; tip.style.left = Math.max(0, Math.min(W - w, x + 14 + w > W ? x - w - 14 : x + 14)) + "px"; tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + "px"; };
  const go = () => { const W = box.clientWidth; if (!W) return; const h = typeof H === "function" ? H(W) : H; svg.setAttribute("viewBox", `0 0 ${W} ${h}`); svg.setAttribute("height", h); svg.textContent = ""; tip.hidden = true; draw(svg, W, h, show, () => { tip.hidden = true; }); };
  new ResizeObserver(go).observe(box); go(); return go;
}
const line = (p, xy, c, a = {}) => el(p, "path", { d: "M" + xy.map(q => q.map(v => v.toFixed(1)).join(",")).join("L"), fill: "none", stroke: c, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", ...a });
const spot = (svg, x, y, show, hide, head, rows) => { const h = el(svg, "circle", { cx: x, cy: y, r: 13, fill: "transparent", tabindex: 0, "aria-label": head + ": " + rows.map(r => r.join(" ")).join(", ") }); h.onpointerenter = h.onfocus = () => show(x, y, head, rows); h.onpointerleave = h.onblur = hide; };

// shares of the guided gain, as bars with 95% intervals
function recovered(root, D) {
  const rows = [["more", "Continued training"], ["sft", "SFT: teacher's runs"], ["onpolicy", "On-policy: own runs"]];
  frame(root, 188, (svg, W, H, show, hide) => {
    const L = Math.min(160, W * .36), r = 14, x = v => L + (v + 12) / 124 * (W - L - r), base = 152;
    for (const v of [0, 25, 50, 75, 100]) { el(svg, "line", { x1: x(v), x2: x(v), y1: 22, y2: base, stroke: v === 100 ? "#5a5f6e" : "#dcdfe7", "stroke-width": v === 100 ? 1.5 : 1, ...(v === 100 ? { "stroke-dasharray": "6 4" } : {}) }); el(svg, "text", { x: x(v), y: base + 19, "text-anchor": "middle" }, v + "%"); }
    el(svg, "text", { x: x(100), y: 13, "text-anchor": W < 420 ? "end" : "middle" }, "two guided networks");
    rows.forEach(([k, name], i) => { const [v, lo, hi] = D.recovered[k], y = 34 + i * 40, h = 20;
      el(svg, "text", { x: 0, y: y + 15 }, W < 420 ? name.split(":")[0] : name); const X0 = x(0), X1 = x(v);
      el(svg, "path", { d: `M${X0},${y}H${X1 - 4}q4,0 4,4v${h - 8}q0,4 -4,4H${X0}z`, fill: C[k] });
      el(svg, "line", { x1: x(lo), x2: x(hi), y1: y + h + 5, y2: y + h + 5, stroke: "#1b1d24", "stroke-width": 1.5 }); for (const q of [lo, hi]) el(svg, "line", { x1: x(q), x2: x(q), y1: y + h + 2, y2: y + h + 8, stroke: "#1b1d24", "stroke-width": 1.5 });
      const inside = X1 - X0 > 50; const t = el(svg, "text", { x: inside ? X1 - 8 : x(hi) + 8, y: y + 15, "text-anchor": inside ? "end" : "start", class: "v" }, Math.round(v) + "%"); if (inside) t.setAttribute("style", `fill:${k === "onpolicy" ? "#fff" : "#1b1d24"}`);
      const hit = el(svg, "rect", { x: L, y: y - 4, width: W - L, height: 34, fill: "transparent", tabindex: 0, "aria-label": `${name}: ${Math.round(v)}%, 95% interval ${Math.round(lo)} to ${Math.round(hi)}%` }); hit.onpointerenter = hit.onfocus = () => show(x(v), y, name, [[Math.round(v) + "%", "of the gain"], [`${Math.round(lo)} to ${Math.round(hi)}%`, "95% interval over boxes"]]); hit.onpointerleave = hit.onblur = hide; });
  });
}

// how much of the teacher's correction is still missing, along training
function gap(root, D) {
  frame(root, W => Math.max(230, Math.min(300, W * .5)), (svg, W, H, show, hide) => {
    const L = 46, r = 12, T = 12, B = H - 44, x = u => L + u / 5600 * (W - L - r), y = g => B - (g - 0) / 1 * (B - T);
    for (const g of [0, .25, .5, .75, 1]) { el(svg, "line", { x1: L, x2: W - r, y1: y(g), y2: y(g), stroke: "#dcdfe7" }); el(svg, "text", { x: L - 8, y: y(g) + 4, "text-anchor": "end" }, `${100 * g}%`); }
    for (const u of [0, 1000, 2000, 3000, 4000, 5000]) el(svg, "text", { x: x(u), y: B + 19, "text-anchor": "middle" }, u.toLocaleString("en-US")); el(svg, "text", { x: (L + W - r) / 2, y: B + 38, "text-anchor": "middle" }, "training updates");
    line(svg, D.gap.sft.map(([u, g]) => [x(u), y(g)]), C.sft, { "stroke-width": 5, opacity: .75 }); line(svg, D.gap.onpolicy.map(([u, g]) => [x(u), y(g)]), C.onpolicy);
    el(svg, "text", { x: W - r, y: y(1) + 17, "text-anchor": "end" }, "100%: nothing learned yet"); el(svg, "text", { x: W - r, y: y(0) - 7, "text-anchor": "end" }, "0%: a perfect copy");
    const bar = el(svg, "line", { y1: T, y2: B, stroke: "#5a5f6e", visibility: "hidden" }), hit = el(svg, "rect", { x: L, y: T, width: W - L - r, height: B - T, fill: "transparent" });
    hit.onpointermove = e => { const b = svg.getBoundingClientRect(), u = (e.clientX - b.left - L) / (W - L - r) * 5600, A = D.gap.onpolicy; let i = 0; A.forEach((p, j) => { if (Math.abs(p[0] - u) < Math.abs(A[i][0] - u)) i = j; });
      bar.setAttribute("x1", x(A[i][0])); bar.setAttribute("x2", x(A[i][0])); bar.setAttribute("visibility", "visible"); show(x(A[i][0]), y(A[i][1]), `around update ${A[i][0].toLocaleString("en-US")}`, [[(100 * A[i][1]).toFixed(1) + "%", "on-policy"], [(100 * D.gap.sft[i][1]).toFixed(1) + "%", "SFT"]]); };
    hit.onpointerleave = () => { bar.setAttribute("visibility", "hidden"); hide(); };
  });
}

// ImageNet-64: two distances to real images, for the teacher at every weight and for the students along training
function images(root, D) {
  const seg = document.createElement("div"); seg.className = "seg"; seg.innerHTML = `<span>Guidance weight of the teacher</span>` + ["0.7", "1", "2"].map(w => `<button type="button" data-w="${w}">w = ${w}</button>`).join(""); root.append(seg); let w = "2";
  const go = frame(root, W => Math.max(330, Math.min(440, W * .62)), (svg, W, H, show, hide) => {
    const L = 46, r = 16, T = 14, B = H - 46, x = f => L + (f - 3.75) / 2.4 * (W - L - r), y = f => B - (f - 65) / 90 * (B - T);
    for (const f of [70, 90, 110, 130, 150]) { el(svg, "line", { x1: L, x2: W - r, y1: y(f), y2: y(f), stroke: "#dcdfe7" }); el(svg, "text", { x: L - 8, y: y(f) + 4, "text-anchor": "end" }, f); }
    for (const f of [4, 4.5, 5, 5.5, 6]) el(svg, "text", { x: x(f), y: B + 19, "text-anchor": "middle" }, f.toFixed(1)); el(svg, "text", { x: (L + W - r) / 2, y: B + 39, "text-anchor": "middle" }, "FID (lower is better)");
    el(svg, "text", { x: L + 6, y: T - 2 }, "FD with DINOv2 features (lower is better)");
    line(svg, D.teacher.map(([, a, b]) => [x(a), y(b)]), "#a9aeba");
    for (const [v, a, b] of D.teacher) { const on = +w === v, X = x(a), Y = y(b); el(svg, "circle", { cx: X, cy: Y, r: on ? 7 : 4, fill: on ? C.teacher : "#a9aeba", stroke: "#fbfbfd", "stroke-width": 2 });
      if (v === 0) el(svg, "text", { x: X + 10, y: Y + 4 }, "no guidance"); else if (on) el(svg, "text", { x: X + (v === 2 ? 4 : 13), y: Y + (v === 2 ? 23 : -5), "text-anchor": v === 2 ? "middle" : "start", class: "v" }, `teacher, w = ${v}`); }
    for (const k of ["sft", "onpolicy"]) { const P = D.img[w][k]; line(svg, [D.teacher[0].slice(1), ...P.map(p => p.slice(1))].map(([a, b]) => [x(a), y(b)]), C[k], { "stroke-dasharray": k === "sft" ? "7 4" : "none" });
      P.forEach(([, a, b]) => el(svg, "circle", { cx: x(a), cy: y(b), r: 4.5, fill: C[k], stroke: "#fbfbfd", "stroke-width": 2 })); }
    if (w === "2") { const s = D.img[w].sft.at(-1), o = D.img[w].onpolicy.at(-1); el(svg, "text", { x: x(s[1]), y: y(s[2]) - 13, "text-anchor": "middle", class: "v" }, "SFT"); el(svg, "text", { x: x(o[1]) , y: y(o[2]) + 22, "text-anchor": "middle", class: "v" }, "on-policy"); }
    for (const [v, a, b] of D.teacher) spot(svg, x(a), y(b), show, hide, v ? `Teacher, w = ${v}` : "One network, no guidance", [[a.toFixed(2), "FID"], [b.toFixed(1), "FD"]]);
    for (const k of ["sft", "onpolicy"]) for (const [u, a, b] of D.img[w][k]) spot(svg, x(a), y(b), show, hide, `${NAME[k]}, ${u.toLocaleString("en-US")} updates`, [[a.toFixed(2), "FID"], [b.toFixed(1), "FD"]]);
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.w === w));
  });
  seg.querySelectorAll("button").forEach(b => b.onclick = () => { w = b.dataset.w; go(); });
  const d = document.createElement("details"), rows = ["0.7", "1", "2"].flatMap(v => D.img[v].onpolicy.map(([u, a, b], i) => [v, u.toLocaleString("en-US"), a.toFixed(2), D.img[v].sft[i][1].toFixed(2), b.toFixed(1), D.img[v].sft[i][2].toFixed(1)]));
  d.innerHTML = `<summary>The numbers</summary><div class="scroll"><table><thead><tr><th>w</th><th>Updates</th><th>FID, on-policy</th><th>FID, SFT</th><th>FD, on-policy</th><th>FD, SFT</th></tr></thead><tbody>${rows.map(q => `<tr>${q.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; root.append(d);
}

// hot gas along training: share of the guided gain at every checkpoint
function learn(root, M) {
  frame(root, W => Math.max(250, Math.min(330, W * .5)), (svg, W, H, show, hide) => {
    const L = 50, r = 14, T = 14, B = H - 44, x = u => L + u / 5600 * (W - L - r), y = v => B - (v + 8) / 128 * (B - T);
    for (const v of [0, 25, 50, 75, 100]) { el(svg, "line", { x1: L, x2: W - r, y1: y(v), y2: y(v), stroke: v === 100 ? "#5a5f6e" : "#dcdfe7", "stroke-width": v === 100 ? 1.5 : 1, ...(v === 100 ? { "stroke-dasharray": "6 4" } : {}) }); el(svg, "text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v + "%"); }
    for (const u of [0, 1000, 2000, 3000, 4000, 5000]) el(svg, "text", { x: x(u), y: B + 19, "text-anchor": "middle" }, u.toLocaleString("en-US")); el(svg, "text", { x: (L + W - r) / 2, y: B + 38, "text-anchor": "middle" }, "training updates");
    el(svg, "text", { x: L + 8, y: y(100) - 8 }, "the teacher: two networks"); el(svg, "text", { x: W - r, y: y(0) - 8, "text-anchor": "end" }, "single network before distillation");
    for (const k of ["sft", "onpolicy"]) { const P = M.learn[k], d = k === "sft" ? -2.5 : 2.5;
      for (const [u, , lo, hi] of P) if (u) el(svg, "line", { x1: x(u) + d, x2: x(u) + d, y1: y(Math.max(lo, -8)), y2: y(Math.min(hi, 120)), stroke: C[k], "stroke-width": 1.5, opacity: .4 });
      line(svg, P.map(([u, v]) => [x(u) + (u ? d : 0), y(v)]), C[k]); P.forEach(([u, v]) => el(svg, "circle", { cx: x(u) + (u ? d : 0), cy: y(v), r: 4.5, fill: C[k], stroke: "#fbfbfd", "stroke-width": 2 })); }
    M.learn.sft.forEach(([u, v, lo, hi], i) => { const o = M.learn.onpolicy[i]; spot(svg, x(u), y((v + o[1]) / 2), show, hide, `After ${u.toLocaleString("en-US")} updates`, u ? [[Math.round(v) + "%", `SFT (${Math.round(lo)} to ${Math.round(hi)})`], [Math.round(o[1]) + "%", `on-policy (${Math.round(o[2])} to ${Math.round(o[3])})`]] : [["0%", "both start here"]]); });
  });
}

// gas above a threshold temperature, relative to the simulation
function byT(root, M) {
  const K = [["unguided", "#1b1d24", "2 4"], ["more", C.more, ""], ["sft", C.sft, "7 4"], ["onpolicy", C.onpolicy, ""], ["teacher", C.teacher, ""]], NM = { ...NAME, unguided: "No guidance" };
  frame(root, W => Math.max(260, Math.min(340, W * .52)), (svg, W, H, show, hide) => {
    const all = Object.values(M.byT).flat(), hiV = Math.ceil(Math.max(...all, 1.05) * 10) / 10, loV = Math.floor(Math.min(...all) * 10) / 10, L = 50, r = 14, T = 14, B = H - 46, x = q => L + 8 + (q - 5) / 1.25 * (W - L - r - 16), y = v => B - (v - loV) / (hiV - loV) * (B - T);
    for (let v = loV; v < hiV + 1e-6; v += .1) { const one = Math.abs(v - 1) < 1e-6; el(svg, "line", { x1: L, x2: W - r, y1: y(v), y2: y(v), stroke: one ? "#5a5f6e" : "#dcdfe7", "stroke-width": one ? 1.5 : 1, ...(one ? { "stroke-dasharray": "6 4" } : {}) }); el(svg, "text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, Math.round(100 * v) + "%"); }
    const lab = { 5: "100,000 K", 5.5: "300,000 K", 6: "1 million K" }; for (const q in lab) el(svg, "text", { x: x(+q), y: B + 19, "text-anchor": +q === 5 && W < 520 ? "start" : "middle" }, W < 520 ? { 5: "0.1M K", 5.5: "0.3M K", 6: "1M K" }[q] : lab[q]);
    el(svg, "text", { x: (L + W - r) / 2, y: B + 39, "text-anchor": "middle" }, "gas hotter than"); el(svg, "text", { x: L + 8, y: y(1) - 8 }, "as much as in the simulation");
    for (const [k, c, dash] of K) line(svg, M.thr.map((q, i) => [x(q), y(M.byT[k][i])]), c, dash ? { "stroke-dasharray": dash } : {});
    M.thr.forEach((q, i) => { const h = el(svg, "rect", { x: x(q) - 14, y: T, width: 28, height: B - T, fill: "transparent", tabindex: 0, "aria-label": `Hotter than 10^${q} K: ` + K.map(([k]) => `${NM[k]} ${Math.round(100 * M.byT[k][i])}%`).join(", ") }); h.onpointerenter = h.onfocus = () => show(x(q), y(M.byT.teacher[i]) + 60, `Hotter than ${Number((10 ** q).toPrecision(2)).toLocaleString("en-US")} K`, K.map(([k]) => [Math.round(100 * M.byT[k][i]) + "%", NM[k]])); h.onpointerleave = h.onblur = hide; });
  });
}

// what is still missing of the correction, by place on the path
function path(root, M) {
  frame(root, 220, (svg, W, H, show, hide) => {
    const L = 50, r = 10, T = 12, B = H - 44, x = t => L + t * (W - L - r), y = g => B - g / .8 * (B - T);
    for (const g of [0, .2, .4, .6, .8]) { el(svg, "line", { x1: L, x2: W - r, y1: y(g), y2: y(g), stroke: "#dcdfe7" }); el(svg, "text", { x: L - 8, y: y(g) + 4, "text-anchor": "end" }, `${Math.round(100 * g)}%`); }
    M.bands.forEach(([a, b], i) => { const X0 = x(a) + 1, w = x(b) - x(a) - 2; ["sft", "onpolicy"].forEach((k, j) => { const g = M.gapT[k][i], bw = w / 2 - 1, X = X0 + j * (bw + 2); el(svg, "path", { d: `M${X},${B}V${y(g) + 3}q0,-3 3,-3h${Math.max(0, bw - 6)}q3,0 3,3V${B}z`, fill: C[k] }); });
      const h = el(svg, "rect", { x: X0, y: T, width: w, height: B - T, fill: "transparent", tabindex: 0, "aria-label": `t from ${a} to ${b}: SFT ${Math.round(100 * M.gapT.sft[i])}%, on-policy ${Math.round(100 * M.gapT.onpolicy[i])}%` }); h.onpointerenter = h.onfocus = () => show(X0 + w / 2, y(M.gapT.sft[i]) + 40, `t = ${a} to ${b}`, [[(100 * M.gapT.sft[i]).toFixed(1) + "%", "missing, SFT"], [(100 * M.gapT.onpolicy[i]).toFixed(1) + "%", "missing, on-policy"]]); h.onpointerleave = h.onblur = hide; });
    el(svg, "text", { x: x(0), y: B + 19 }, "dark matter, t = 0"); el(svg, "text", { x: x(1), y: B + 19, "text-anchor": "end" }, "gas, t = 1"); el(svg, "text", { x: (L + W - r) / 2, y: B + 38, "text-anchor": "middle" }, "place on the path");
  });
}
return { recovered, gap, images, learn, byT, path };
})();
