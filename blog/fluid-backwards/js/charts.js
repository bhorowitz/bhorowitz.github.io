/* Two SVG charts. Numbers: data/numbers.js (web/scripts/build.py numbers). Frame and tooltip follow the distillation post. */
"use strict";
window.Charts = (() => {
const C = { values: "#f47230", jvp: "#257de0", big: "#6d7280", none: "#1b1d24" }, NS = "http://www.w3.org/2000/svg";
const el = (p, t, a = {}, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; p.append(e); return e; };
function frame(root, H, draw) {
  const svg = document.createElementNS(NS, "svg"), tip = document.createElement("div"), box = document.createElement("div"); tip.className = "tip"; tip.hidden = true; box.style.position = "relative"; box.append(svg, tip); root.append(box); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", root.dataset.alt || "");
  const show = (x, y, head, rows) => { tip.textContent = ""; const b = document.createElement("b"); b.textContent = head; tip.append(b); for (const [v, n] of rows) { const d = document.createElement("div"), q = document.createElement("b"); q.textContent = v; d.append(q, " " + n); tip.append(d); } tip.hidden = false; const w = tip.offsetWidth, W = box.clientWidth; tip.style.left = Math.max(0, Math.min(W - w, x + 14 + w > W ? x - w - 14 : x + 14)) + "px"; tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + "px"; };
  const go = () => { const W = box.clientWidth; if (!W) return; const h = typeof H === "function" ? H(W) : H; svg.setAttribute("viewBox", `0 0 ${W} ${h}`); svg.setAttribute("height", h); svg.textContent = ""; tip.hidden = true; draw(svg, W, h, show, () => { tip.hidden = true; }); }; new ResizeObserver(go).observe(box); go();
}
const sign = v => (v > 0 ? "+" : "−") + Math.abs(v).toFixed(Math.abs(v) < 1 ? 1 : 0) + "%";

// change of each error when JVPs are added, with 95% intervals
const ROWS = [["field", "Final state, forward", "Final state, forward"], ["nudge", "Response to a perturbation", "Response to a perturbation"], null, ["start", "Interface shape", "Clumps the blast has hit"], ["outside", null, "Clumps outside the blast"], ["gravity", "Gravity", "Explosion energy"], ["ratio", "Density ratio", null], ["final", "Final state, simulated", "Final state, simulated"], ["evals", "Simulator gradients", "Simulator gradients"]];
function gain(root, N, keys, names) {
  const col = names.length > 1 ? 2 : 1, idx = keys[0] === "blast" ? 2 : 1, rows = ROWS.filter(r => !r || r[idx]), step = 40, TOP = 26;
  frame(root, TOP + rows.length * step - 14 + 40, (svg, W, H, show, hide) => {
    const L = Math.min(190, W * .42), r = 14, lo = -42, hi = 25, x = v => L + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (W - L - r), B = H - 34;
    for (const v of [-40, -20, 0, 20]) { el(svg, "line", { x1: x(v), x2: x(v), y1: TOP - 6, y2: B, stroke: v ? "#dcdfe7" : "#5a5f6e", "stroke-width": v ? 1 : 1.5 }); el(svg, "text", { x: x(v), y: B + 19, "text-anchor": "middle" }, v ? sign(v) : "no change"); }
    el(svg, "text", { x: x(-2), y: 10, "text-anchor": "end" }, "← JVPs better"); el(svg, "text", { x: x(2), y: 10 }, W < 480 ? "worse →" : "JVPs worse →");
    let y = TOP + 12; for (const q of rows) { if (!q) { el(svg, "text", { x: 0, y: y - 2, class: "v" }, "Running backwards"); y += step - 14; continue; }
      const [k] = q, name = q[idx]; el(svg, "text", { x: 0, y: y + 4 }, name);
      keys.forEach((s, j) => { const d = N[s][k]; if (!d) return; const Y = y + (col === 2 ? (j ? 7 : -7) : 0), hollow = j === 1; el(svg, "line", { x1: x(d[1]), x2: x(d[2]), y1: Y, y2: Y, stroke: C.jvp, "stroke-width": 2, "stroke-linecap": "round", opacity: .55 }); el(svg, "circle", { cx: x(d[0]), cy: Y, r: 5.5, fill: hollow ? "#fbfbfd" : C.jvp, stroke: hollow ? C.jvp : "#fbfbfd", "stroke-width": 2 });
        const h = el(svg, "rect", { x: L, y: Y - (col === 2 ? 7 : 14), width: W - L, height: col === 2 ? 14 : 28, fill: "transparent", tabindex: 0, "aria-label": `${name}, ${names[j]}: ${sign(d[0])}, 95% interval ${sign(d[1])} to ${sign(d[2])}` }); h.onpointerenter = h.onfocus = () => show(x(d[0]), Y, names[j] ? `${name}, ${names[j]}` : name, [[sign(d[0]), "change"], [`${sign(d[1])} to ${sign(d[2])}`, "95% interval over flows"], [`${d[5]} of ${d[6]}`, "flows better with JVPs"]]); h.onpointerleave = h.onblur = hide; });
      y += step; }
  });
}

// misfit against the clock
function clock(root, K) {
  const S = [["solver", C.none, "No network", "2 4"], ["A64L_j2", C.values, "Values only", "7 4"], ["B64_j2", C.jvp, "Values and JVPs", ""]];
  frame(root, W => Math.max(270, Math.min(360, W * .52)), (svg, W, H, show, hide) => {
    const L = 46, r = 14, T = 16, B = H - 46, x = t => L + t / 360 * (W - L - r), ly = v => Math.log10(v), y = v => B - (ly(v) - ly(.9)) / (ly(150) - ly(.9)) * (B - T);
    for (const v of [1, 3, 10, 30, 100]) { el(svg, "line", { x1: L, x2: W - r, y1: y(v), y2: y(v), stroke: v === 1 ? "#5a5f6e" : "#dcdfe7", "stroke-width": v === 1 ? 1.5 : 1, ...(v === 1 ? { "stroke-dasharray": "6 4" } : {}) }); el(svg, "text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v); }
    for (const t of [0, 60, 120, 180, 240, 300, 360]) el(svg, "text", { x: x(t), y: B + 19, "text-anchor": t === 360 ? "end" : "middle" }, t / 60 + (t ? "" : " min")); el(svg, "text", { x: (L + W - r) / 2, y: B + 39, "text-anchor": "middle" }, "minutes on one GPU"); el(svg, "text", { x: W - r, y: y(1) - 13, "text-anchor": "end" }, "nothing left but noise");
    for (const [k, c, , dash] of S) { const P = K.T.map((t, i) => [t, K.cur[k][i]]).filter(q => q[1] != null); el(svg, "path", { d: "M" + P.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("L"), fill: "none", stroke: c, "stroke-width": 2.5, "stroke-linejoin": "round", ...(dash ? { "stroke-dasharray": dash } : {}) }); if (k !== "solver") el(svg, "circle", { cx: x(P[0][0]), cy: y(P[0][1]), r: 4.5, fill: c, stroke: "#fbfbfd", "stroke-width": 2 }); }
    const a = K.T.findIndex((t, i) => K.cur.B64_j2[i] != null); if (W > 560) ["the networks", "hand over to", "the simulator"].forEach((s, i) => el(svg, "text", { x: x(K.T[a]) - 9, y: y(K.cur.B64_j2[a]) + 6 + 16 * i, "text-anchor": "end" }, s));
    const bar = el(svg, "line", { y1: T, y2: B, stroke: "#5a5f6e", visibility: "hidden" }), hit = el(svg, "rect", { x: L, y: T, width: W - L - r, height: B - T, fill: "transparent" });
    hit.onpointermove = e => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(K.T.length - 1, Math.round((e.clientX - b.left - L) / (W - L - r) * 360 / 4))); bar.setAttribute("x1", x(K.T[i])); bar.setAttribute("x2", x(K.T[i])); bar.setAttribute("visibility", "visible"); show(x(K.T[i]), T + 80, `After ${K.T[i]} seconds`, S.map(([k, , n]) => [K.cur[k][i] == null ? "–" : K.cur[k][i].toFixed(K.cur[k][i] < 10 ? 2 : 0), n + (K.cur[k][i] == null ? " (still solving)" : "")])); }; hit.onpointerleave = () => { bar.setAttribute("visibility", "hidden"); hide(); };
  });
}
return { gain, clock };
})();
