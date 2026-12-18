/* Interactive 3D Tycho, with a time slider. No libraries, WebGL 2 only.
 *
 * Use:  <div id="tycho-viewer"></div>  +  TychoViewer.mount(document.getElementById("tycho-viewer"))
 * Data: data/tycho3d_data.js  window.TYCHO       the 2009 cube (184^3) and the Chandra image   (scripts/98_build_viewer.py)
 *       data/tycho_time.js    window.TYCHO_TIME  smaller cubes from 1678 to 2009               (scripts/101_build_film.py)
 * Both are loaded when the viewer comes near the screen. They are .js files, not .bin, so the page also
 * works when opened straight from disk. Coordinates are simulation cells, measured from the cube center. */
"use strict";
window.TychoViewer = (() => {

const HTML = `
<div class="tv-panes">
  <figure>
    <div class="tv-view"><canvas class="tv-gl" tabindex="0" role="application" aria-label="3D model of the remnant. Arrow keys rotate, plus and minus zoom, 0 returns to the view from Earth."></canvas>
      <div class="tv-over tv-year"></div><div class="tv-over tv-bar"></div>
      <svg class="tv-axes" viewBox="-52 -52 104 104" aria-hidden="true"></svg><div class="tv-over tv-msg" role="status">Loading the 3D model…</div></div>
    <figcaption>Model <span class="tv-state" aria-live="polite"></span></figcaption>
  </figure>
  <figure>
    <div class="tv-view"><canvas class="tv-sky" role="img" aria-label="Chandra X-ray image of the remnant in the selected energy bands"></canvas>
      <div class="tv-over tv-bar"></div><div class="tv-over tv-nesw">north up, east left</div></div>
    <figcaption>Chandra <span>2007 and 2009, always seen from Earth</span></figcaption>
  </figure>
</div>
<div class="tv-controls">
  <div class="tv-time"><button data-do="play" disabled>Play</button>
    <label><b>Year <output data-out="t"></output></b><input data-in="t" type="range" min="0" max="1" step="any" value="1" disabled></label></div>
  <fieldset><legend>View</legend><button data-do="earth">From Earth</button><button data-do="side">From the side</button><button data-do="spin" aria-pressed="false">Spin</button><button data-do="reset">Reset</button></fieldset>
  <fieldset data-bands><legend>X-ray energy</legend></fieldset>
  <div class="tv-sliders">
    <label><b>Brightness <output data-out="g"></output></b><input data-in="g" type="range" min="-2" max="4" step=".05" value="0"></label>
    <label><b>Cut away the front <output data-out="c"></output></b><input data-in="c" type="range" min="0" max=".99" step=".005" value="0"></label>
    <label><b>Slice thickness <output data-out="d"></output></b><input data-in="d" type="range" min=".02" max="1" step=".005" value="1"></label></div>
</div>`;

// ---------- small math: quaternions [x,y,z,w]; the identity is the view from Earth
const mul = (a, b) => [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
                       a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const norm = q => { const l = Math.hypot(...q); return q.map(v => v / l); };
const rot = (ax, t) => [...ax.map(v => v * Math.sin(t / 2)), Math.cos(t / 2)];
const mat = ([x, y, z, w]) => [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w),  2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w),
                               2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)];       // rows: screen right, up, toward the viewer
function slerp(a, b, t) {
  let d = a.reduce((s, v, i) => s + v * b[i], 0);
  if (d < 0) { b = b.map(v => -v); d = -d; }
  if (d > .9995) return norm(a.map((v, i) => v + t * (b[i] - v)));
  const h = Math.acos(d); return a.map((v, i) => (Math.sin((1 - t) * h) * v + Math.sin(t * h) * b[i]) / Math.sin(h));
}

// ---------- look: the same curve in the shader and for the Chandra image
const A = 4, TINT = [[1, .35, .29], [.27, .84, .42], [.36, .53, 1]], EARTH = [0, 0, 0, 1];
const tone = x => Math.asinh(A * Math.max(x, 0)) / Math.asinh(A);
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FRAG = `#version 300 es
precision highp float;precision highp sampler3D;
uniform sampler3D V0,V1;          // emission now and at the next stored time
uniform float w,H,cell;           // blend weight, half-size of the cube, size of one of its cells
uniform mat3 R;uniform vec2 res,off,range;uniform float view,gain;uniform int band;out vec4 o;
vec3 tone(vec3 x){return asinh(${A}.*max(x,0.))/asinh(${A}.);}
void main(){
 vec2 s=(gl_FragCoord.xy/res*2.-1.)*view-off;
 vec3 d=R*vec3(0,0,-1),p=R*vec3(s,0);
 vec3 iv=1./(d+vec3(equal(d,vec3(0)))*1e-6),a=(-H-p)*iv,b=(H-p)*iv,lo=min(a,b),hi=max(a,b);
 float t0=max(max(max(lo.x,lo.y),lo.z),range.x),t1=min(min(min(hi.x,hi.y),hi.z),range.y);
 vec3 c=vec3(0);
 if(t1>t0){                       // add up the light along the line of sight (the gas is transparent)
  float m=ceil((t1-t0)/(.8*cell)),h=(t1-t0)/m;
  for(float i=0.;i<m;i++){vec3 q=(p+d*(t0+(i+.5)*h))/(2.*H)+.5;c+=w>0.?mix(texture(V0,q).rgb,texture(V1,q).rgb,w):texture(V0,q).rgb;}
  c*=h*gain;}
 c=band<0?tone(c):vec3(tone(c)[band]);
 if(band>=0){vec3 t=band==0?vec3(${TINT[0]}):band==1?vec3(${TINT[1]}):vec3(${TINT[2]});float y=c.x;c=mix(t*y*1.15,vec3(1),smoothstep(.75,1.25,y));}
 o=vec4(c,1);}`;

const addScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(Error("Can't find " + src)); document.head.append(s); });
async function unpack(b64) {                                  // base64 -> gzip -> bytes
  const b = atob(b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

function mount(root, dir = "data/") {
  root.classList.add("tv"); root.innerHTML = HTML;
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const cv = $(".tv-gl"), sky = $(".tv-sky"), msg = $(".tv-msg"), input = n => $(`[data-in=${n}]`), out = n => $(`[data-out=${n}]`);
  const st = { q: EARTH, zoom: 1, band: -1, gain: 1, cut: 0, depth: 1, time: 1, spin: false, play: false, ok: false };
  let M, T = null, gl, U = {}, full, tex = [], skyF, skyC = document.createElement("canvas"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0, scale = 1, last = 0, slow = 0, settle = 0, anim = null; const drag = new Map();

  // ---------- graphics
  function initGL() {
    gl = cv.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw Error("The 3D view needs WebGL 2, which this browser doesn't offer.");
    const P = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(P, s);
    }
    gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
    gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray());
    for (const u of ["V0", "V1", "w", "H", "cell", "R", "res", "off", "range", "view", "gain", "band"]) U[u] = gl.getUniformLocation(P, u);
    gl.uniform1i(U.V0, 0); gl.uniform1i(U.V1, 1);
  }
  // Bytes hold the cube root of the emission. Unpack to small floats (11/11/10 bits) so that filtering acts on true emission.
  function upload(bytes, n, vmax) {
    if (gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < n) throw Error("This device's graphics chip can't hold the model.");
    const f = (v, m) => { if (v <= 0) return 0; let e = Math.floor(Math.log2(v)), x = Math.round((v / 2 ** e - 1) * 2 ** m); if (x === 2 ** m) { x = 0; e++; } return e < -14 ? Math.round(v * 2 ** (14 + m)) : ((e + 15) << m) | x; };
    const L = [0, 1, 2].map(b => Uint32Array.from({ length: 256 }, (_, i) => (f((i / 255) ** 3 * vmax[b] * 4096, b === 2 ? 5 : 6) << [0, 11, 22][b]) >>> 0));
    const n3 = n ** 3, t = new Uint32Array(n3); for (let i = 0; i < n3; i++) t[i] = L[0][bytes[i]] | L[1][bytes[i + n3]] | L[2][bytes[i + 2 * n3]];
    const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, x); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R11F_G11F_B10F, n, n, n);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV, t);
    for (const [a, b] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"], ["WRAP_R", "CLAMP_TO_EDGE"]]) gl.texParameteri(gl.TEXTURE_3D, gl["TEXTURE_" + a], gl[b]);
    if (gl.getError()) throw Error("The model didn't fit in this device's graphics memory."); return x;
  }
  const half = () => M.sky_n * M.sky_pix / 2 / M.pix;            // both panels span the same angle
  function now() {                                              // which cube(s) to draw for the chosen year
    if (!T || st.time >= 1) return { a: full, b: full, w: 0, H: M.n / 2, cell: 1, rad: M.radius, year: M.year };
    const yr = T.year[0] + st.time * (M.year - T.year[0]), K = T.year.length - 1;
    let k = 0; while (k < K - 1 && T.year[k + 1] <= yr) k++;
    const w = Math.min(1, (yr - T.year[k]) / (T.year[k + 1] - T.year[k])), H = T.half[k] + w * (T.half[k + 1] - T.half[k]);
    return { a: tex[k], b: tex[k + 1], w, H, cell: 2 * H / T.n, rad: M.radius * H / T.half[K], year: yr };
  }
  const boost = () => st.depth < 1 ? st.depth ** -.8 : 1;        // a thin slice holds little light: brighten it, and say so
  function drawModel(c) {
    const px = Math.max(64, Math.round(Math.min(cv.clientWidth * devicePixelRatio, 1100) * scale));
    if (cv.width !== px) cv.width = cv.height = px; gl.viewport(0, 0, px, px);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, c.a); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, c.b);
    const near = -c.rad + st.cut * 2 * c.rad;
    gl.uniform1f(U.w, c.w); gl.uniform1f(U.H, c.H); gl.uniform1f(U.cell, c.cell); gl.uniformMatrix3fv(U.R, false, mat(st.q));
    gl.uniform2f(U.res, px, px); gl.uniform2f(U.off, M.offset[1] / M.pix, M.offset[0] / M.pix);
    gl.uniform2f(U.range, st.cut > 0 || st.depth < 1 ? near : -1e4, st.depth < 1 ? near + st.depth * 2 * c.rad : 1e4);
    gl.uniform1f(U.view, half() / st.zoom); gl.uniform1f(U.gain, st.gain * boost() / 4096); gl.uniform1i(U.band, st.band); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function drawSky() {
    const n = M.sky_n, n2 = n * n, c = skyC.getContext("2d"), im = c.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const s = (n - 1 - y) * n + x, i = 4 * (y * n + x); let v;
      if (st.band < 0) v = [0, 1, 2].map(b => tone(skyF[b * n2 + s] * st.gain));
      else { const t = tone(skyF[st.band * n2 + s] * st.gain); let h = Math.min(Math.max((t - .75) / .5, 0), 1); h = h * h * (3 - 2 * h); v = TINT[st.band].map(q => q * t * 1.15 * (1 - h) + h); }
      for (let b = 0; b < 3; b++) im.data[i + b] = Math.min(v[b], 1) * 255 + .5; im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0); placeSky();
  }
  function placeSky() { const p = Math.round(sky.clientWidth * devicePixelRatio), w = p * st.zoom; sky.width = sky.height = p; const c = sky.getContext("2d"); c.imageSmoothingQuality = "high"; c.fillRect(0, 0, p, p); c.drawImage(skyC, (p - w) / 2, (p - w) / 2, w, w); }

  // ---------- words around the picture
  const say = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  function labels(c) {
    const m = mat(st.q), ang = Math.round(Math.acos(Math.max(-1, Math.min(1, m[8]))) * 180 / Math.PI), turned = Math.abs(m[0]) < .9995 || ang > 0, past = st.time < 1, e = $(".tv-state"), bo = boost();
    const t = st.depth < 1 ? `slice, shown ×${bo.toFixed(bo < 10 ? 1 : 0)} brighter; depth is inferred` : st.cut ? `front ${Math.round(st.cut * 100)}% removed; depth is inferred`
            : past ? "simulated past, brightness rescaled" : turned ? `turned ${ang}° from Earth's view; depth is inferred` : "seen from Earth, fitted to the data";
    say(e, t); e.classList.toggle("warn", turned || past || st.cut > 0 || st.depth < 1);
    const year = String(Math.floor(c.year)); say($(".tv-year"), year); say(out("t"), year);
    const frac = pc => pc / M.pc / half() * st.zoom / 2, pc = [.2, .5, 1, 2].filter(v => frac(v) < .34).pop() || .2;
    $$(".tv-bar").forEach(b => b.innerHTML = `${pc} pc (${(pc * 3.2616).toPrecision(2)} light-years)<i style="width:${frac(pc) * cv.clientWidth}px"></i>`);
    const ax = [["N", [0, 1, 0], "#e9e7e1"], ["E", [-1, 0, 0], "#e9e7e1"], ["Earth", [0, 0, 1], "#f2b65a"]]
      .map(([t, v, c]) => ({ t, c, p: [0, 1, 2].map(i => m[3 * i] * v[0] + m[3 * i + 1] * v[1] + m[3 * i + 2] * v[2]) })).sort((a, b) => a.p[2] - b.p[2]);
    $(".tv-axes").innerHTML = ax.map(({ t, c, p }) => { const x = p[0] * 30, y = -p[1] * 30, l = Math.hypot(x, y), f = p[2] >= -.02 ? 1 : .45;
      return l < 3 ? `<circle r="4" fill="none" stroke="${c}" stroke-width="1.5" opacity="${f}"/><circle r="1.4" fill="${c}" opacity="${f}"/><text x="7" y="17" opacity="${f}">${t}</text>`
        : `<g opacity="${f}"><line x2="${x}" y2="${y}" stroke="${c}" stroke-width="1.8"/><circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/><text x="${x * (1 + 10 / l)}" y="${y * (1 + 10 / l) + 4}" text-anchor="middle">${t}</text></g>`; }).join("");
    const size = 2 * c.rad * M.pc; say(out("g"), "×" + st.gain.toFixed(st.gain < 10 ? 1 : 0)); say(out("c"), st.cut ? `${(st.cut * size).toFixed(1)} pc` : "none"); say(out("d"), st.depth < 1 ? `${(st.depth * size).toFixed(2)} pc` : "all");
    $("[data-do=spin]").setAttribute("aria-pressed", st.spin); say($("[data-do=play]"), st.play ? "Pause" : "Play");
    $$("[data-bands] button").forEach((b, i) => b.setAttribute("aria-pressed", i - 1 === st.band));
  }

  // ---------- draw only when something changes; lower the resolution while moving if the device is slow, then sharpen
  function frame(t) {
    raf = 0; if (!st.ok) return; let moving = false; const dt = Math.min(t - last, 200);
    if (anim) { const u = Math.min((t - anim.t) / anim.d, 1), e = u * u * (3 - 2 * u); st.q = slerp(anim.a, anim.b, e); if (anim.z) { st.zoom = anim.z[0] * (anim.z[1] / anim.z[0]) ** e; placeSky(); } if (u >= 1) anim = null; else moving = true; }
    if (st.spin) { st.q = norm(mul(st.q, rot([0, 1, 0], dt * 3e-4))); moving = true; }
    if (st.play) { st.time = Math.min(1, st.time + dt / 11000); input("t").value = st.time; if (st.time >= 1) st.play = false; else moving = true; }
    if (moving || drag.size) { if (t - last < 400) { slow = .7 * slow + .3 * (t - last); if (slow > 45 && scale > .3) scale *= .85; } settle = t + 180; } else if (t >= settle) scale = 1;
    last = t; const c = now(); drawModel(c); labels(c); if (moving || scale < 1) kick();
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function go(q, z = 1) { st.spin = false; anim = { a: st.q, b: q, z: z !== st.zoom ? [st.zoom, z] : null, t: performance.now(), d: still ? 1 : 900 }; kick(); }
  function turn(dx, dy) { anim = null; st.q = norm(mul(mul(rot([0, 1, 0], dx), rot([1, 0, 0], dy)), st.q)); kick(); }
  function zoom(f) { anim = null; st.zoom = Math.min(12, Math.max(.8, st.zoom * f)); if (st.ok) placeSky(); kick(); }
  const set = (n, v) => { input(n).value = v; input(n).dispatchEvent(new Event("input")); };

  // ---------- input. One finger up or down scrolls the page on phones; sideways drags and two fingers move the model.
  cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); drag.set(e.pointerId, [e.clientX, e.clientY]); st.spin = false; });
  cv.addEventListener("pointermove", e => {
    const p = drag.get(e.pointerId); if (!p) return; const q = [e.clientX, e.clientY];
    if (drag.size === 1) { const k = 3.2 / cv.clientWidth; turn((q[0] - p[0]) * k, (q[1] - p[1]) * k); }
    else { const o = [...drag].find(([i]) => i !== e.pointerId)[1]; zoom(Math.hypot(q[0] - o[0], q[1] - o[1]) / Math.max(1, Math.hypot(p[0] - o[0], p[1] - o[1]))); }
    drag.set(e.pointerId, q);
  });
  for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, e => { drag.delete(e.pointerId); kick(); });
  cv.addEventListener("wheel", e => { if (!e.ctrlKey && document.activeElement !== cv) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0015) * (e.ctrlKey ? 4 : 1))); }, { passive: false });   // a plain scroll moves the page until the model has been clicked
  cv.addEventListener("keydown", e => { const a = .09, f = { ArrowLeft: () => turn(-a, 0), ArrowRight: () => turn(a, 0), ArrowUp: () => turn(0, -a), ArrowDown: () => turn(0, a), "+": () => zoom(1.15), "=": () => zoom(1.15), "-": () => zoom(1 / 1.15), "0": () => go(EARTH) }[e.key]; if (f) { e.preventDefault(); st.spin = false; f(); } });
  cv.addEventListener("webglcontextlost", e => { e.preventDefault(); st.ok = false; msg.textContent = "The graphics chip reset. Reload the page to continue."; });
  const act = {
    earth: () => go(EARTH), side: () => go(rot([0, 1, 0], Math.PI / 2)), spin: () => { anim = null; st.spin = !st.spin; last = performance.now(); kick(); },
    play: () => { st.play = !st.play; if (st.play && st.time >= 1) st.time = 0; last = performance.now(); kick(); },
    reset: () => { st.play = false; set("g", 0); set("c", 0); set("d", 1); set("t", 1); st.band = -1; if (st.ok) drawSky(); go(EARTH); } };
  $$("[data-do]").forEach(b => b.onclick = () => act[b.dataset.do]());
  input("g").oninput = e => { st.gain = 2 ** e.target.value; if (st.ok) drawSky(); kick(); };
  input("c").oninput = e => { st.cut = +e.target.value; kick(); };
  input("d").oninput = e => { st.depth = +e.target.value; kick(); };
  input("t").oninput = e => { st.time = +e.target.value; st.play = false; kick(); };
  new ResizeObserver(() => { if (st.ok) { placeSky(); kick(); } }).observe(cv);

  // ---------- loading
  async function load() {
    try {
      await addScript(dir + "tycho3d_data.js"); M = TYCHO.meta; initGL();
      const [v, i] = await Promise.all([unpack(TYCHO.vol), unpack(TYCHO.img)]); delete window.TYCHO;
      full = upload(v, M.n, M.vmax); skyF = Float32Array.from(new Uint16Array(i.buffer), x => x / 65535 * M.sky_max); skyC.width = skyC.height = M.sky_n;
      ["All three", ...M.bands].forEach((t, i) => { const b = document.createElement("button"); b.innerHTML = (i ? `<i style="background:rgb(${TINT[i - 1].map(q => q * 255)})"></i>` : "") + t; b.onclick = () => { st.band = i - 1; drawSky(); kick(); }; $("[data-bands]").append(b); });
      st.ok = true; msg.textContent = ""; drawSky(); kick();
    } catch (e) { msg.textContent = e.message; console.error(e); return; }
    try {
      await addScript(dir + "tycho_time.js"); const m = TYCHO_TIME.meta, n3 = 3 * m.n ** 3, v = await unpack(TYCHO_TIME.vol); delete window.TYCHO_TIME;
      for (let k = 0; k < m.year.length; k++) { tex.push(upload(v.subarray(k * n3, (k + 1) * n3), m.n, m.vmax[k])); await new Promise(r => setTimeout(r)); }
      T = m; input("t").disabled = $("[data-do=play]").disabled = false; st.timeReady = true; kick();
    } catch (e) { console.error(e); $(".tv-time").hidden = true; }                       // the 2009 model still works without it
  }
  new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); load(); } }, { rootMargin: "1200px" }).observe(root);
  return st;
}
return { mount };
})();
