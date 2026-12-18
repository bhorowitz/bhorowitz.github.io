/* Two 3D boxes of gas that turn together: a student (or the unguided network) next to its teacher (or the simulation).
 * WebGL 2, no libraries; shader and controls follow js/cosmo.js of the first post.
 * Data: data/box_<name>.js (scripts/blog/build_distill.py boxes), each fetched the first time it is shown. */
"use strict";
window.BoxViewer = (() => {
const SIDES = [[["unguided", "No guidance"], ["sft", "SFT"], ["onpolicy", "On-policy"]], [["teacher", "Teacher"], ["hydro", "Simulation"]]];
const ABOUT = { unguided: "one network, as first trained", sft: "one network, taught on the teacher's runs", onpolicy: "one network, taught on its own runs", teacher: "two networks, guided with w = 0.5", hydro: "the hydrodynamical simulation" };
const TITLE = { unguided: "No guidance", sft: "SFT student", onpolicy: "On-policy student", teacher: "Teacher", hydro: "IllustrisTNG" };
const HTML = `
<div class="cv-stage"><canvas class="cv-gl" tabindex="0" role="application" aria-label="Two 3D boxes of gas, turned together. Drag to rotate; arrow keys rotate, plus and minus zoom."></canvas>
  <div class="cv-half"><div class="cv-t"></div><div class="cv-msg" role="status">Loading the boxes…</div></div><div class="cv-half"><div class="cv-t"></div><div class="cv-msg" role="status"></div></div></div>
<div class="cv-caps"><p><span></span></p><p><span></span></p></div>
<p class="cv-key">Blue: denser gas. Orange and white: gas hotter than about half a million degrees.</p>
<div class="tv-controls">
  ${SIDES.map((o, i) => `<fieldset><legend>${i ? "Right box" : "Left box"}</legend>${o.map(([k, t]) => `<button type="button" data-side="${i}" data-k="${k}">${t}</button>`).join("")}</fieldset>`).join("")}
  <fieldset><legend>Show</legend><button type="button" data-mode="0">Gas</button><button type="button" data-mode="1">Hot gas only</button></fieldset>
  <fieldset><legend>View</legend><button type="button" data-do="spin" aria-pressed="false">Spin</button><button type="button" data-do="reset">Reset</button></fieldset>
  <div class="tv-sliders"><label><b>Slice <output></output></b><input type="range" min=".04" max="1" step=".01" value="1" aria-label="Slice thickness"></label></div>
</div>`;

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;precision highp sampler3D;
uniform sampler3D V0;uniform vec4 tf;uniform float lo,hi,view,gain,cell;uniform mat3 R;uniform vec2 res,org,range;uniform int mode;out vec4 o;
float sg(float z){return 1./(1.+exp(-z));}
vec3 afm(float x){return clamp(vec3(2.*x,2.*x-.5,2.*x-1.),0.,1.);}
void main(){
 vec2 s=((gl_FragCoord.xy-org)/res*2.-1.)*view;
 vec3 d=R*vec3(0,0,-1),p=R*vec3(s,3.);
 vec3 iv=1./(d+vec3(equal(d,vec3(0)))*1e-6),a=(-1.-p)*iv,b=(1.-p)*iv,l3=min(a,b),h3=max(a,b);
 float t0=max(max(max(l3.x,l3.y),l3.z),3.+range.x),t1=min(min(min(h3.x,h3.y),h3.z),3.+range.y);
 vec3 c=vec3(0);float T=1.;
 if(t1>t0){float n=ceil((t1-t0)/cell),h=(t1-t0)/n;
  for(float i=0.;i<n;i++){vec3 q=(p+d*(t0+(i+.5)*h))*.5+.5;q=q.zyx;
   vec2 v=texture(V0,q).rg;v=lo+v*(hi-lo);
   float dn=sg((v.x-tf.x)*tf.y),u=(v.y-tf.z)*tf.w,ht=sg(u),ew=4.*dn*dn*(1.-ht),eh=2.*ht*(.3+dn);
   vec3 col;
   if(mode==2){ew=4.*dn*dn;eh=0.;col=vec3(.30,.55,1.)*(.2+dn);}
   else{if(mode==1)ew=0.;col=(vec3(.30,.55,1.)*(.2+dn)*(1.-ht)*ew+afm(.45+.0514*u)*1.4*eh)/(ew+eh+1e-6);}
   float al=1.-exp(-(ew+eh)*gain*h);c+=T*al*col;T*=1.-al;if(T<.004)break;}}
 c+=T*vec3(.002,.0025,.004);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`;

// rotation as a 3x3 matrix whose columns are the world directions of screen right, up and toward the viewer
const rotm = (ax, t) => { const [x, y, z] = ax, c = Math.cos(t), s = Math.sin(t), C = 1 - c;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]; };
const mm = (A, B) => A.map((r, i) => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const col = (M, j) => [M[0][j], M[1][j], M[2][j]];
function ortho(M) { const n = v => { const l = Math.hypot(...v); return v.map(a => a / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const x = n(col(M, 0)), z = n(cr(x, col(M, 1))), y = cr(z, x); return [0, 1, 2].map(i => [x[i], y[i], z[i]]); }
const HOME = mm(rotm([0, 1, 0], 0.6), rotm([1, 0, 0], -0.35));    // the films' camera: yaw 0.6, pitch 0.35

const addScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(Error("Can't find " + src)); document.head.append(s); });
async function unpack(b64) {
  const b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

function mount(root, dir = "data/") {
  root.classList.add("tv", "cv"); root.innerHTML = HTML;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], cv = $(".cv-gl"), msg = $$(".cv-msg"), range = $("input");
  const st = { M: HOME, zoom: 1, mode: 0, depth: 1, spin: false, ok: false, want: ["onpolicy", "teacher"], on: [null, null] };
  const vols = {}; let gl, U = {}, raf = 0, last = 0, scale = 1, settle = 0; const drag = new Map();
  function initGL() {
    gl = cv.getContext("webgl2", { antialias: false }); if (!gl) throw Error("The 3D view needs WebGL 2, which this browser doesn't offer.");
    const P = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(P, s); }
    gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
    gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray()); for (const u of ["V0", "lo", "hi", "view", "gain", "cell", "R", "res", "org", "range", "mode", "tf"]) U[u] = gl.getUniformLocation(P, u);
    gl.uniform1i(U.V0, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); st.ok = true;
  }
  async function fetchVol(k) {
    await addScript(`${dir}box_${k}.js`); const D = window.BOXES[k], bytes = await unpack(D.vol); delete D.vol; if (!gl) initGL();
    const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, x); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, D.n, D.n, D.n, 0, gl.RG, gl.UNSIGNED_BYTE, bytes);
    for (const [a, b] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"], ["WRAP_R", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_3D, gl["TEXTURE_" + a], gl[b]);
    if (gl.getError()) throw Error("The boxes didn't fit in this device's graphics memory."); return { ...D, x };
  }
  function pick(i, k) {                             // keeps the old box on screen until the new one has arrived
    st.want[i] = k; if (!vols[k]) { msg[i].textContent = "Loading…"; vols[k] = fetchVol(k); }
    labels(); return vols[k].then(D => { if (st.want[i] === k) { st.on[i] = D; msg[i].textContent = ""; kick(); } }).catch(e => { console.error(e); delete vols[k]; if (st.want[i] === k) msg[i].textContent = e.message; });
  }
  function draw(t) {
    raf = 0; if (!st.ok) return; const dt = Math.min(t - last, 100); let moving = drag.size > 0;
    if (st.spin) { st.M = ortho(mm(rotm([0, 1, 0], dt * 3e-4), st.M)); moving = true; }
    if (moving) { if (t - last < 300 && t - last > 34 && scale > .35) scale *= .85; settle = t + 200; } else if (t >= settle) scale = 1; last = t;
    const dpr = devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight, W = Math.max(64, Math.round(Math.min(cw * dpr, 1800) * scale)), H = Math.round(W * ch / cw); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.clearColor(.03, .035, .05, 1); gl.clear(gl.COLOR_BUFFER_BIT); const s = ch > cw, pw = s ? W : Math.floor((W - 8) / 2), ph = s ? Math.floor((H - 8) / 2) : H, sz = Math.min(pw, ph), M = st.M;
    gl.uniformMatrix3fv(U.R, false, new Float32Array([M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]]));
    gl.uniform1f(U.view, 1.95 / st.zoom); gl.uniform1f(U.gain, 1); gl.uniform1i(U.mode, st.mode); gl.uniform2f(U.range, st.depth < 1 ? -st.depth * 1.732 : -9, st.depth < 1 ? st.depth * 1.732 : 9);
    st.on.forEach((D, i) => { if (!D) return; const x0 = s ? 0 : i * (pw + 8), y0 = s ? (1 - i) * (ph + 8) : 0; gl.viewport(x0, y0, pw, ph); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, D.x);
      gl.uniform4fv(U.tf, D.tf); gl.uniform1f(U.lo, D.lo); gl.uniform1f(U.hi, D.hi); gl.uniform1f(U.cell, 1.6 / D.n); gl.uniform2f(U.org, x0 + (pw - sz) / 2, y0 + (ph - sz) / 2); gl.uniform2f(U.res, sz, sz); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    labels(); if (moving || scale < 1) kick();
  }
  const say = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function labels() {
    st.want.forEach((k, i) => { say($$(".cv-t")[i], TITLE[k]); say($$(".cv-caps span")[i], ABOUT[k] + (window.BOXES && window.BOXES[k] ? `; ${window.BOXES[k].f6.toFixed(2)}% of the volume is above a million degrees` : "")); });
    $$("[data-side]").forEach(b => b.setAttribute("aria-pressed", st.want[+b.dataset.side] === b.dataset.k)); $$("[data-mode]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.mode === st.mode));
    $("[data-do=spin]").setAttribute("aria-pressed", st.spin); say($("output"), st.depth < 1 ? `${(st.depth * 25 * 1.732).toFixed(1)} Mpc/h` : "all");
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  const turn = (dx, dy) => { st.M = ortho(mm(rotm(col(st.M, 1), dx), mm(rotm(col(st.M, 0), dy), st.M))); kick(); }, zoom = f => { st.zoom = Math.min(6, Math.max(.7, st.zoom * f)); kick(); };
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); drag.set(e.pointerId, [e.clientX, e.clientY]); st.spin = false; });
  cv.addEventListener("pointermove", e => { const p = drag.get(e.pointerId); if (!p) return; const q = [e.clientX, e.clientY];
    if (drag.size === 1) { const k = 3.2 / Math.min(cv.clientWidth, cv.clientHeight * 2); turn(-(q[0] - p[0]) * k, -(q[1] - p[1]) * k); }
    else { const o = [...drag].find(([i]) => i !== e.pointerId)[1]; zoom(Math.hypot(q[0] - o[0], q[1] - o[1]) / Math.max(1, Math.hypot(p[0] - o[0], p[1] - o[1]))); } drag.set(e.pointerId, q); });
  for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, e => { drag.delete(e.pointerId); kick(); });
  cv.addEventListener("wheel", e => { if (!e.ctrlKey && document.activeElement !== cv) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0015))); }, { passive: false });
  cv.addEventListener("keydown", e => { const a = .09, f = { ArrowLeft: () => turn(a, 0), ArrowRight: () => turn(-a, 0), ArrowUp: () => turn(0, a), ArrowDown: () => turn(0, -a), "+": () => zoom(1.15), "=": () => zoom(1.15), "-": () => zoom(1 / 1.15), "0": () => { st.M = HOME; kick(); } }[e.key]; if (f) { e.preventDefault(); st.spin = false; f(); } });
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); st.ok = false; msg[0].textContent = "The graphics chip reset. Reload the page to continue."; });
  $("[data-do=spin]").onclick = () => { st.spin = !st.spin; last = performance.now(); kick(); };
  $("[data-do=reset]").onclick = () => { st.M = HOME; st.zoom = st.depth = 1; st.spin = false; st.mode = 0; range.value = 1; kick(); };
  $$("[data-side]").forEach(b => b.onclick = () => pick(+b.dataset.side, b.dataset.k)); $$("[data-mode]").forEach(b => b.onclick = () => { st.mode = +b.dataset.mode; kick(); });
  range.oninput = () => { st.depth = +range.value; kick(); }; new ResizeObserver(kick).observe(cv); labels();
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); pick(0, "onpolicy").then(() => pick(1, "teacher")); } }, { rootMargin: "1000px" }).observe(root);
  return st;
}
return { mount };
})();
