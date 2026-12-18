/* Interactive 3D view of one BaryonBridge sampling trajectory next to the hydro simulation. WebGL 2, no libraries.
 *
 * CosmoViewer.mount(el). Data (scripts/blog/build_viewer.py), loaded when the viewer nears the screen:
 *   data/cosmo_main.js  window.COSMO       hydro target and guided endpoint (128^3)
 *   data/cosmo_time.js  window.COSMO_TIME  states X_t, t = 0 ... 0.9 (64^3), and the unguided endpoint (128^3)
 * and the same at z = 2 in data/cosmo_z2_main.js and cosmo_z2_time.js, fetched when the reader asks for z = 2.
 * Every volume holds two normalized channels as bytes over [lo, hi]: log M_gas (z = 0) or log n_HI (z = 2), and log T.
 * meta.tf = [n0, kn, tau0, kt] sets the color map of the films (scripts/blog/films.py, gas_tf): a blue density web
 * with a soft threshold at n0 (from meta.n0_start at t = 0, where the field is still dark matter, to n0 at t = 1), and orange-white gas above tau0. */
"use strict";
window.CosmoViewer = (() => {

const HTML = `
<div class="cv-stage"><canvas class="cv-gl" tabindex="0" role="application" aria-label="Two 3D boxes of gas, model and hydro simulation, turned together. Drag to rotate; arrow keys rotate, plus and minus zoom."></canvas>
  <div class="cv-half"><div class="cv-t"></div><div class="cv-msg" role="status">Loading the boxes…</div></div>
  <div class="cv-half"><div class="cv-t">hydro</div></div></div>
<div class="cv-caps"><p><b>BaryonBridge</b> <span class="cv-state" aria-live="polite"></span></p><p><b>IllustrisTNG</b> <span>the hydro simulation of the same box: the target</span></p></div>
<p class="cv-key"></p>
<div class="tv-controls">
  <div class="tv-time"><button type="button" data-do="play" disabled>Play</button>
    <label><b>Time along the bridge <output data-out="t"></output></b><input data-in="t" type="range" min="0" max="1" step="any" value="1" disabled></label></div>
  <fieldset><legend>Redshift</legend><button type="button" data-z="0" aria-pressed="true">z = 0, today</button><button type="button" data-z="2" aria-pressed="false">z = 2</button></fieldset>
  <fieldset><legend>Autoguidance</legend><button type="button" data-do="ag" aria-pressed="true">On, w = 0.5</button><button type="button" data-do="noag" aria-pressed="false" disabled>Off</button></fieldset>
  <fieldset><legend>Show</legend><button type="button" data-mode="0" aria-pressed="true">Gas</button><button type="button" data-mode="1" aria-pressed="false">Hot gas only</button><button type="button" data-mode="2" aria-pressed="false">Density only</button></fieldset>
  <fieldset><legend>View</legend><button type="button" data-do="spin" aria-pressed="false">Spin</button><button type="button" data-do="reset">Reset</button></fieldset>
  <div class="tv-sliders">
    <label><b>Opacity <output data-out="g"></output></b><input data-in="g" type="range" min="-2" max="2" step=".05" value="0"></label>
    <label><b>Slice <output data-out="d"></output></b><input data-in="d" type="range" min=".04" max="1" step=".01" value="1"></label></div>
</div>`;

const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;precision highp sampler3D;
uniform sampler3D V0,V1;uniform vec4 tf;uniform float w,lo,hi,view,gain,cell;uniform mat3 R;uniform vec2 res,org,range;uniform int mode;out vec4 o;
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
   vec2 v=texture(V0,q).rg;if(w>0.)v=mix(v,texture(V1,q).rg,w);v=lo+v*(hi-lo);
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

const KEY = { 0: "Blue: denser gas. Orange and white: gas hotter than about half a million degrees.", 2: "Blue: neutral hydrogen, which makes the Lyman-α forest. Orange and white: gas hotter than about 100,000 degrees." };
const addScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(Error("Can't find " + src)); document.head.append(s); });
async function unpack(b64) {
  const b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

function mount(root, dir = "data/") {
  root.classList.add("tv", "cv"); root.innerHTML = HTML;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)], input = n => $(`[data-in=${n}]`), out = n => $(`[data-out=${n}]`);
  const cv = $(".cv-gl"), msg = $(".cv-msg"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const st = { M: HOME, zoom: 1, t: 1, ag: true, mode: 0, gain: 1, depth: 1, spin: false, play: false, ok: false };
  const sets = {}; let gl, U = {}, D = null, z = 0, chain = Promise.resolve(), raf = 0, last = 0, scale = 1, settle = 0; const drag = new Map();

  function initGL() {
    gl = cv.getContext("webgl2", { antialias: false });
    if (!gl) throw Error("The 3D view needs WebGL 2, which this browser doesn't offer.");
    const P = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(P, s); }
    gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
    gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray());
    for (const u of ["V0", "V1", "w", "lo", "hi", "view", "gain", "cell", "R", "res", "org", "range", "mode", "tf"]) U[u] = gl.getUniformLocation(P, u);
    gl.uniform1i(U.V0, 0); gl.uniform1i(U.V1, 1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }
  function upload(bytes, n) {
    const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, x);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, n, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, bytes);
    for (const [a, b] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"], ["WRAP_R", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_3D, gl["TEXTURE_" + a], gl[b]);
    if (gl.getError()) throw Error("The boxes didn't fit in this device's graphics memory."); return { x, n };
  }
  function now() {                                    // which volumes to blend for the chosen time
    const { tex, times, frames } = D;
    const end = st.ag || !tex.unguided ? tex.guided : tex.unguided;
    if (!times || st.t >= 1) return { a: end, b: end, w: 0 };
    const K = times.length; let k = 0; while (k < K - 1 && times[k + 1] <= st.t) k++;
    const t1 = k + 1 < K ? times[k + 1] : 1, b = k + 1 < K ? frames[k + 1] : end;
    return { a: frames[k], b, w: Math.min(1, (st.t - times[k]) / (t1 - times[k])) };
  }
  const stacked = () => cv.clientHeight > cv.clientWidth;
  function draw(t) {
    raf = 0; if (!st.ok || !D) return; const meta = D.meta, tex = D.tex, dt = Math.min(t - last, 100); let moving = drag.size > 0;
    if (st.spin) { st.M = ortho(mm(rotm([0, 1, 0], dt * 3e-4), st.M)); moving = true; }
    if (st.play) { st.t = Math.min(1, st.t + dt / 9000); input("t").value = st.t; if (st.t >= 1) st.play = false; else moving = true; }
    if (moving) { if (t - last < 300 && t - last > 34 && scale > .35) scale *= .85; settle = t + 200; } else if (t >= settle) scale = 1;
    last = t;
    const dpr = devicePixelRatio || 1, cw = cv.clientWidth, ch = cv.clientHeight, W = Math.max(64, Math.round(Math.min(cw * dpr, 1800) * scale)), H = Math.round(W * ch / cw);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.clearColor(.03, .035, .05, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const s = stacked(), pw = s ? W : Math.floor((W - 8) / 2), ph = s ? Math.floor((H - 8) / 2) : H, sz = Math.min(pw, ph);
    const M = st.M, R = new Float32Array([M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]]);
    gl.uniformMatrix3fv(U.R, false, R); gl.uniform1f(U.lo, meta.lo); gl.uniform1f(U.hi, meta.hi); gl.uniform1f(U.view, 1.95 / st.zoom);
    gl.uniform1f(U.gain, st.gain); gl.uniform1i(U.mode, st.mode); gl.uniform2f(U.range, st.depth < 1 ? -st.depth * 1.732 : -9, st.depth < 1 ? st.depth * 1.732 : 9);
    const c = now();
    [[c.a, c.b, c.w], [tex.hydro, tex.hydro, 0]].forEach(([A, B, w], i) => {
      const x0 = s ? 0 : i * (pw + 8), y0 = s ? (1 - i) * (ph + 8) : 0, ox = x0 + (pw - sz) / 2, oy = y0 + (ph - sz) / 2;
      gl.viewport(x0, y0, pw, ph); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, A.x); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, B.x);
      const t = i || st.t >= 1 ? 1 : st.t, n0 = meta.n0_start ?? meta.tf[0]; gl.uniform4fv(U.tf, [n0 + t * (meta.tf[0] - n0), ...meta.tf.slice(1)]);
      gl.uniform1f(U.w, w); gl.uniform1f(U.cell, 1.6 / Math.max(A.n, B.n)); gl.uniform2f(U.org, ox, oy); gl.uniform2f(U.res, sz, sz); gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    labels();
    if (moving || scale < 1) kick();
  }
  const say = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function labels() {
    say(out("t"), st.t.toFixed(2)); say($(".cv-t"), `t = ${st.t.toFixed(2)}`);
    say($(".cv-state"), st.t <= 0.001 ? "t = 0: the start, built from the FastPM dark matter" : st.t < 1 ? "on the way: part dark matter, part gas, part noise" : st.ag ? "t = 1: a sample of the gas, autoguided (w = 0.5)" : "t = 1: a sample of the gas, unguided");
    say(out("g"), "×" + st.gain.toFixed(st.gain < 10 ? 1 : 0)); say(out("d"), st.depth < 1 ? `${(st.depth * D.meta.box * 1.732).toFixed(1)} Mpc/h` : "all");
    $("[data-do=spin]").setAttribute("aria-pressed", st.spin); say($("[data-do=play]"), st.play ? "Pause" : "Play");
    $("[data-do=ag]").setAttribute("aria-pressed", st.ag); $("[data-do=noag]").setAttribute("aria-pressed", !st.ag);
    $$("[data-z]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.z === z));
    say($('[data-mode="0"]'), z ? "Hydrogen and hot gas" : "Gas"); say($('[data-mode="2"]'), z ? "Hydrogen only" : "Density only");
    say($(".cv-key"), KEY[z]); input("t").disabled = $("[data-do=play]").disabled = $("[data-do=noag]").disabled = !D.times;
    $$("[data-mode]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.mode === st.mode));
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  const turn = (dx, dy) => { st.M = ortho(mm(rotm(col(st.M, 1), dx), mm(rotm(col(st.M, 0), dy), st.M))); kick(); };
  const zoom = f => { st.zoom = Math.min(6, Math.max(.7, st.zoom * f)); kick(); };

  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); drag.set(e.pointerId, [e.clientX, e.clientY]); st.spin = false; });
  cv.addEventListener("pointermove", e => {
    const p = drag.get(e.pointerId); if (!p) return; const q = [e.clientX, e.clientY];
    if (drag.size === 1) { const k = 3.2 / Math.min(cv.clientWidth, cv.clientHeight * 2); turn(-(q[0] - p[0]) * k, -(q[1] - p[1]) * k); }
    else { const o = [...drag].find(([i]) => i !== e.pointerId)[1]; zoom(Math.hypot(q[0] - o[0], q[1] - o[1]) / Math.max(1, Math.hypot(p[0] - o[0], p[1] - o[1]))); }
    drag.set(e.pointerId, q);
  });
  for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, e => { drag.delete(e.pointerId); kick(); });
  cv.addEventListener("wheel", e => { if (!e.ctrlKey && document.activeElement !== cv) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0015))); }, { passive: false });
  cv.addEventListener("keydown", e => { const a = .09, f = { ArrowLeft: () => turn(a, 0), ArrowRight: () => turn(-a, 0), ArrowUp: () => turn(0, a), ArrowDown: () => turn(0, -a), "+": () => zoom(1.15), "=": () => zoom(1.15), "-": () => zoom(1 / 1.15), "0": () => { st.M = HOME; kick(); } }[e.key]; if (f) { e.preventDefault(); st.spin = false; f(); } });
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); st.ok = false; msg.textContent = "The graphics chip reset. Reload the page to continue."; });
  const act = {
    play: () => { st.play = !st.play; if (st.play && st.t >= 1) st.t = 0; last = performance.now(); kick(); },
    spin: () => { st.spin = !st.spin; last = performance.now(); kick(); },
    ag: () => { st.ag = true; kick(); }, noag: () => { st.ag = false; if (st.t < 1) { st.t = 1; input("t").value = 1; } kick(); },
    reset: () => { st.M = HOME; st.zoom = 1; st.spin = st.play = false; st.mode = 0; st.ag = true; input("g").value = 0; input("d").value = 1; st.gain = 1; st.depth = 1; st.t = 1; input("t").value = 1; kick(); } };
  $$("[data-do]").forEach(b => b.onclick = () => act[b.dataset.do]());
  $$("[data-mode]").forEach(b => b.onclick = () => { st.mode = +b.dataset.mode; kick(); });
  input("g").oninput = e => { st.gain = 2 ** +e.target.value; kick(); };
  input("d").oninput = e => { st.depth = +e.target.value; kick(); };
  input("t").oninput = e => { st.t = +e.target.value; st.play = false; kick(); };
  new ResizeObserver(kick).observe(cv);

  async function load(zz) {                           // one redshift: the two end states first, then the path between them
    const pre = dir + (zz ? `cosmo_z${zz}_` : "cosmo_"), d = { tex: {}, frames: [], times: null };
    await addScript(pre + "main.js"); const C = window.COSMO; delete window.COSMO; if (!gl) initGL();
    const [h, g] = await Promise.all([unpack(C.hydro), unpack(C.guided)]);
    d.meta = C.meta; d.tex.hydro = upload(h, d.meta.n); d.tex.guided = upload(g, d.meta.n); sets[zz] = d; show(zz);
    try {
      await addScript(pre + "time.js"); const T = window.COSMO_TIME, m = T.meta; delete window.COSMO_TIME; const [v, u] = await Promise.all([unpack(T.vol), unpack(T.unguided)]);
      const n3 = 2 * m.n ** 3; for (let k = 0; k < m.t.length; k++) { d.frames.push(upload(v.subarray(k * n3, (k + 1) * n3), m.n)); await new Promise(r => setTimeout(r)); }
      d.tex.unguided = upload(u, m.nu || 128); d.times = m.t; kick();
    } catch (e) { console.error(e); }                 // the end states still work without the path
  }
  let want = 0;
  function show(zz) {                                 // switch to a loaded redshift, if it is still the one asked for
    if (want !== zz) return; D = sets[zz]; z = zz; st.ok = true; msg.textContent = "";
    if (!D.times) { st.t = 1; st.ag = true; st.play = false; input("t").value = 1; } kick();
  }
  function ask(zz) {
    want = zz; if (sets[zz]) { show(zz); return; }
    msg.textContent = zz ? "Loading z = 2…" : "Loading the boxes…";
    chain = chain.then(() => sets[zz] || load(zz)).catch(e => { console.error(e); if (want === zz) { msg.textContent = e.message; if (D) { want = z; setTimeout(() => { msg.textContent = ""; }, 4000); } } });
  }
  $$("[data-z]").forEach(b => b.onclick = () => ask(+b.dataset.z));
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); ask(0); } }, { rootMargin: "1200px" }).observe(root);
  return st;
}
return { mount };
})();
