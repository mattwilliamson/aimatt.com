// 87 · Quiet engineer. No dependencies: one small fragment shader for the horizon,
// two 2D canvases for the work cards, and a handful of small interactions.

const STILL = document.documentElement.classList.contains('still');
const PHONE = matchMedia('(max-width: 860px)').matches;
const DPR = Math.min(window.devicePixelRatio || 1, PHONE ? 1.5 : 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ */
/* Horizon: a floor of points running to one warm line of light.       */
/* ------------------------------------------------------------------ */
const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T, HZ, ML, DAWN, PX, SP, GX, IN, CH; uniform vec2 M; uniform vec3 W;
out vec4 o;
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
void main(){
  vec2 fc = gl_FragCoord.xy;
  float S = R.y;
  float hy = R.y*(1.0-HZ);
  vec2 p = vec2((fc.x-0.5*R.x)/S, (fc.y-hy)/S);
  vec3 warm = vec3(1.0, 0.58, 0.25);
  vec3 cream = vec3(1.0, 0.93, 0.84);
  vec3 col = vec3(0.0);

  float mx = ML * (M.x-0.5*R.x)/S;
  float gx = GX*(1.0 - 0.6*ML) + mx*0.45;
  float hx = exp(-pow((p.x - gx)*(1.05 - 0.4*DAWN), 2.0));
  float ay = abs(p.y);
  float glow = exp(-ay*(11.0 - 3.0*DAWN));
  float haze = exp(-max(p.y,0.0)*(6.5 - 1.5*DAWN));
  float core = exp(-ay*S/(1.1*PX));
  float bloom = exp(-pow((p.x - gx)*3.2, 2.0) - ay*ay*900.0);
  col += warm * glow * (0.08 + 0.15*DAWN) * (0.3 + 0.7*hx) * IN;
  col += warm * haze * (0.016 + 0.035*DAWN) * hx;
  float reach = smoothstep(IN*1.7, IN*1.7 - 0.35, abs(p.x - gx));
  col += cream * core * (0.22 + 0.78*hx) * (0.7 + 0.4*DAWN) * reach;
  col += cream * bloom * (0.16 + 0.12*DAWN);
  col += warm * exp(-pow((p.x - gx)*2.2, 2.0) - max(p.y,0.0)*9.0) * 0.06 * step(0.0, p.y);

  if (p.y < 0.0) {
    float y = -p.y;
    float rise = clamp((IN*1.25 - y*1.8)*3.0, 0.0, 1.0);
    float camH = CH;
    float z = camH/y;
    float x = p.x*z;
    float drift = T*0.055;
    vec2 g = vec2(x, z + drift)/SP;
    vec2 id = floor(g + 0.5);
    vec2 q = g - id;
    vec2 fw = fwidth(g);
    float fwm = max(fw.x, fw.y);
    float r = 0.085;
    float aa = max(length(fw)*0.7, 1e-4);
    float dm = smoothstep(r+aa, r-aa, length(q));
    dm = mix(dm, 3.14159*r*r, smoothstep(0.30, 0.85, fwm));
    float rnd = h21(id);

    float fade = exp(-z*0.16);
    float b = (0.30 + 0.16*rnd)*fade + glow*0.6;
    vec3 dc = mix(vec3(0.86,0.85,0.83), warm, clamp(0.2 + 0.9*glow, 0.0, 1.0));

    // the pointer is a small lamp held over the floor
    float my = (M.y - hy)/S;
    if (ML > 0.01 && my < -0.004) {
      vec2 d = vec2(p.x - (M.x-0.5*R.x)/S, (p.y - my)*2.4);
      float lamp = exp(-dot(d,d)*16.0/(0.25 + 1.5*(-my)));
      b += 2.4*ML*lamp;
      dc = mix(dc, cream, 0.6*ML*lamp);
      col += warm*ML*lamp*0.045;
    }

    // traffic: a few lights travel each lane toward the horizon
    float lane = id.x;
    float lh = h11(lane*1.731 + 3.0);
    float act = step(lh, 0.085 + 0.30*W.x);
    float speed = (1.6 + 2.4*h11(lane + 9.1))*(1.0 + 1.4*W.x);
    float per = 34.0 + 40.0*h11(lane + 2.2);
    float head = mod(T*speed + lh*311.0, per);
    float zc = id.y - drift/SP;
    float seg = head - zc;
    float trail = act*step(0.0, seg)*(1.0 - smoothstep(0.0, 9.0, seg))*step(0.5, zc);
    float hot = act*exp(-abs(seg)*2.2)*step(0.5, zc);

    // "the AI inside them": a slow interference shimmer across the floor
    float s = sin(id.x*0.42 + T*1.1)*sin(id.y*0.23 - T*0.8) + 0.6*sin((id.x+id.y)*0.17 + T*0.6);
    b += W.y*0.75*smoothstep(0.55, 1.2, s)*(0.4 + fade);

    // "millions of people": every point glows on its own
    float tw = pow(0.5 + 0.5*sin(T*(0.7 + rnd*1.9) + rnd*61.0), 5.0);
    b += W.z*tw*(0.35 + 0.9*fade);
    dc = mix(dc, warm, 0.5*W.z*tw);

    col += dc*dm*b*rise;
    col += warm*dm*(trail*1.1 + hot*2.2)*(0.5 + fade)*rise;
    col += warm*exp(-y*26.0)*0.04*(1.0 + DAWN);
    col += warm*exp(-abs(p.x - gx)*(5.0 + 2.0/(y*8.0+0.2)))*exp(-y*4.0)*0.07*(1.0 + 0.8*DAWN);
  }

  vec2 uv = fc/R;
  float vig = smoothstep(1.3, 0.3, length((uv - vec2(0.5, 1.0 - HZ))*vec2(1.0, 1.25)));
  col *= mix(0.55, 1.0, vig);
  col = 1.0 - exp(-col*1.3);
  col += vec3(0.027, 0.027, 0.024);
  col += (h21(fc + fract(T*7.0)*91.0) - 0.5)*0.014;
  o = vec4(col, 1.0);
}`;

function makeHorizon(canvas, opts) {
  let gl;
  try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const U = {}; for (const n of ['R', 'T', 'HZ', 'ML', 'DAWN', 'PX', 'SP', 'GX', 'IN', 'CH', 'M', 'W']) U[n] = gl.getUniformLocation(prog, n);

  const st = { hz: opts.hz, dawn: opts.dawn || 0, m: [0, 0], mt: [0, 0], ml: 0, mlt: 0, w: [0, 0, 0], wt: [0, 0, 0], t: opts.t0 || 20, intro: (STILL || !opts.intro) ? 1 : 0, visible: true, raf: 0, last: 0 };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * DPR)); canvas.height = Math.max(1, Math.round(r.height * DPR));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const draw = () => {
    gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.T, st.t); gl.uniform1f(U.HZ, st.hz);
    gl.uniform1f(U.ML, st.ml); gl.uniform1f(U.IN, 1 - Math.pow(1 - st.intro, 3)); gl.uniform1f(U.DAWN, st.dawn); gl.uniform1f(U.PX, DPR);
    const narrow = canvas.width / DPR < 700;
    gl.uniform1f(U.SP, narrow ? 0.075 : 0.12); gl.uniform1f(U.CH, narrow ? 0.26 : 0.5); gl.uniform1f(U.GX, narrow ? 0.0 : (opts.gx ?? 0.0));
    gl.uniform2f(U.M, st.m[0], st.m[1]); gl.uniform3f(U.W, ...st.w);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const frame = (now) => {
    st.raf = 0;
    const dt = Math.min(0.05, st.last ? (now - st.last) / 1000 : 0.016); st.last = now;
    st.t += dt;
    if (st.intro < 1) st.intro = Math.min(1, st.intro + dt / 2.4);
    const k = 1 - Math.pow(0.001, dt);       // frame-rate independent easing
    st.m[0] = lerp(st.m[0], st.mt[0], k * 0.9); st.m[1] = lerp(st.m[1], st.mt[1], k * 0.9);
    st.ml = lerp(st.ml, st.mlt, k * 0.5);
    for (let i = 0; i < 3; i++) st.w[i] = lerp(st.w[i], st.wt[i], k * 0.45);
    if (opts.dawnFn) st.dawn = opts.dawnFn();
    draw();
    if (st.visible && !document.hidden) st.raf = requestAnimationFrame(frame);
  };
  const play = () => { if (STILL) { draw(); return; } if (!st.raf && st.visible && !document.hidden) { st.last = 0; st.raf = requestAnimationFrame(frame); } };
  resize();
  new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; play(); }, { rootMargin: '60px' }).observe(canvas);
  document.addEventListener('visibilitychange', play);
  draw(); play();
  return {
    st, play,
    pointer(x, y, on) { const r = canvas.getBoundingClientRect(); st.mt = [(x - r.left) * DPR, (r.bottom - y) * DPR]; if (!st.ml && on) st.m = [...st.mt]; st.mlt = on ? 1 : 0; },
    weights(w) { st.wt = w; if (STILL) { st.w = [...w]; draw(); } },
    setHz(hz) { st.hz = hz; if (STILL) draw(); },
  };
}

/* ------------------------------------------------------------------ */
/* Hero: the sentence opens                                            */
/* ------------------------------------------------------------------ */
const hero = document.querySelector('.hero');
const copy = document.querySelector('.hero__copy');
const heroCanvas = document.getElementById('horizon');
const heroHz = () => {
  const h = hero.getBoundingClientRect().height;
  const bottom = copy.offsetTop + copy.offsetHeight;
  return clamp((bottom + (PHONE ? 34 : 56)) / h, 0.6, 0.82);
};
let H1 = null;
try { H1 = makeHorizon(heroCanvas, { hz: heroHz(), t0: 24, gx: 0.34, intro: true }); } catch (e) { console.warn(e); }
const syncHz = () => { const hz = heroHz(); hero.style.setProperty('--hz', (hz * 100).toFixed(2) + '%'); H1?.setHz(hz); };
syncHz(); addEventListener('resize', syncHz);
document.fonts?.ready.then(syncHz);
if (H1 && !PHONE) {
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') H1.pointer(e.clientX, e.clientY, true); });
  hero.addEventListener('pointerleave', (e) => H1.pointer(e.clientX, e.clientY, false));
}

const nameEl = document.getElementById('name');
nameEl.addEventListener('pointerenter', () => { if (STILL) return; nameEl.classList.remove('sheen'); void nameEl.offsetWidth; nameEl.classList.add('sheen'); });

const line = document.getElementById('line');
const phs = [...line.querySelectorAll('.ph')];
const caps = [...document.querySelectorAll('.cap__p')];
let cur = 0, pinned = 0, closeT = 0, touched = false;
function open(k) {
  clearTimeout(closeT);
  if (k === cur) return; cur = k;
  line.classList.toggle('is-open', k > 0);
  phs.forEach((b) => { const on = +b.dataset.k === k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
  caps.forEach((c) => c.classList.toggle('is-on', +c.dataset.k === k));
  H1?.weights([k === 1 ? 1 : 0, k === 2 ? 1 : 0, k === 3 ? 1 : 0]);
}
const settle = () => { closeT = setTimeout(() => open(pinned), 260); };
phs.forEach((b) => {
  const k = +b.dataset.k;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { stopTour(); open(k); } });
  b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') settle(); });
  b.addEventListener('focus', () => { stopTour(); open(k); });
  b.addEventListener('blur', settle);
  b.addEventListener('click', () => { stopTour(); pinned = pinned === k ? 0 : k; open(pinned || (matchMedia('(hover: hover)').matches ? k : 0)); });
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { pinned = 0; open(0); } });

// One slow, unattended pass through the three phrases, so phones and the
// incurious still see the sentence open. Any interaction ends it for good.
let tourT = 0, touring = !STILL;
function stopTour() { if (!touring) return; touring = false; clearTimeout(tourT); }
if (touring) {
  const steps = [1, 2, 3, 0]; let i = 0;
  const next = () => { if (!touring) return; open(steps[i]); i++; if (i < steps.length) tourT = setTimeout(next, 4200); else touring = false; };
  tourT = setTimeout(next, 5200);
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, () => { if (touring) { stopTour(); open(pinned); } }, { once: true, passive: true }));
}

/* ------------------------------------------------------------------ */
/* Card figures                                                        */
/* ------------------------------------------------------------------ */
function fitCanvas(c) {
  const r = c.getBoundingClientRect();
  c.width = Math.max(1, Math.round(r.width * DPR)); c.height = Math.max(1, Math.round(r.height * DPR));
  return [c.width, c.height];
}
function animated(c, step, fps = 60) {
  let vis = false, raf = 0, last = 0;
  const loop = (now) => {
    raf = 0;
    if (now - last >= 1000 / fps - 2) { step((now - last) / 1000 || 0.016); last = now; }
    if (vis && !document.hidden) raf = requestAnimationFrame(loop);
  };
  const play = () => { if (STILL) return; if (!raf && vis && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; play(); }, { rootMargin: '80px' }).observe(c);
  document.addEventListener('visibilitychange', play);
}

// Pulse: call audio as a dot-matrix spectrogram, drifting left.
function spectro(c) {
  const ctx = c.getContext('2d');
  let W, Hh, cols, rows, cell, grid, t = 11.3;
  const levels = 9;
  const colAt = (tt) => {
    const out = new Float32Array(rows);
    const talk = clamp(0.95 + 0.5 * Math.sin(tt * 0.37) + 0.3 * Math.sin(tt * 1.13 + 0.5), 0, 1);
    const syl = (0.15 + 0.85 * Math.pow(Math.max(0, Math.sin(tt * 3.6 + Math.sin(tt * 1.3) * 2.2)), 0.5)) * talk;
    const f0 = 0.055 + 0.012 * Math.sin(tt * 0.9) + 0.006 * Math.sin(tt * 2.7);
    const fA = 0.22 + 0.07 * Math.sin(tt * 1.7), fB = 0.48 + 0.1 * Math.sin(tt * 1.1 + 2);
    for (let y = 0; y < rows; y++) {
      const fy = y / rows;
      let v = 0;
      const bw = 0.9 / rows; for (let k = 1; k <= 16; k++) { const d = (fy - k * f0) / bw; v += Math.exp(-d * d) * (1 / Math.sqrt(k)); }
      const form = Math.exp(-Math.pow((fy - fA) / 0.09, 2)) + 0.75 * Math.exp(-Math.pow((fy - fB) / 0.12, 2)) + 0.35 * Math.exp(-fy * 3);
      v = v * form * syl * 2.3 + 0.05 * Math.random() * (1 - fy) + (Math.random() < 0.004 ? 0.25 : 0);
      out[y] = Math.min(1, v);
    }
    return out;
  };
  const init = () => {
    [W, Hh] = fitCanvas(c);
    cell = Math.round((PHONE ? 6.5 : 7) * DPR);
    cols = Math.ceil(W / cell) + 1; rows = Math.ceil(Hh / cell);
    grid = []; for (let i = 0; i < cols; i++) grid.push(colAt(t - (cols - i) * 0.045));
    draw(0);
  };
  const fills = [];
  for (let l = 1; l <= levels; l++) {
    const a = l / levels;
    const r = 255, g = Math.round(lerp(150, 236, a * a)), b = Math.round(lerp(70, 214, a * a));
    fills.push(`rgba(${r},${g},${b},${(0.10 + 0.9 * a).toFixed(3)})`);
  }
  let off = 0;
  const draw = (o) => {
    ctx.fillStyle = '#060605'; ctx.fillRect(0, 0, W, Hh);
    // unlit matrix
    ctx.fillStyle = 'rgba(255,244,228,0.06)';
    ctx.beginPath();
    for (let i = 0; i < cols; i++) for (let y = 0; y < rows; y++) { const px = i * cell - o + cell / 2, py = Hh - (y + 0.5) * cell; ctx.moveTo(px + 0.8 * DPR, py); ctx.arc(px, py, 0.8 * DPR, 0, 6.283); }
    ctx.fill();
    for (let l = 1; l <= levels; l++) {
      ctx.fillStyle = fills[l - 1]; ctx.beginPath();
      const lo = (l - 0.5) / levels, hi = (l + 0.5) / levels;
      for (let i = 0; i < cols; i++) {
        const col = grid[i]; const px = i * cell - o + cell / 2;
        for (let y = 0; y < rows; y++) {
          const v = col[y]; if (v < lo || v >= hi || v < 0.08) continue;
          const py = Hh - (y + 0.5) * cell, rr = (0.9 + 1.5 * v) * DPR;
          ctx.moveTo(px + rr, py); ctx.arc(px, py, rr, 0, 6.283);
        }
      }
      ctx.fill();
    }
    // fade the edges into the card
    const gL = ctx.createLinearGradient(0, 0, W, 0);
    gL.addColorStop(0, 'rgba(6,6,5,1)'); gL.addColorStop(0.12, 'rgba(6,6,5,0)'); gL.addColorStop(0.88, 'rgba(6,6,5,0)'); gL.addColorStop(1, 'rgba(6,6,5,1)');
    ctx.fillStyle = gL; ctx.fillRect(0, 0, W, Hh);
  };
  init();
  new ResizeObserver(init).observe(c);
  animated(c, (dt) => {
    off += dt * 26 * DPR;
    while (off >= cell) { off -= cell; t += 0.045; grid.shift(); grid.push(colAt(t)); }
    draw(off);
  }, 60);
}

// TelAPI: ~180 services, one point each, on a golden-angle spiral; requests fan outward.
function services(c) {
  const ctx = c.getContext('2d');
  const N = 180, GA = Math.PI * (3 - Math.sqrt(5));
  let W, Hh, cx, cy, R, rot = 0.4, t = 0, mouse = null;
  const sparks = [];
  const glowAt = new Float32Array(N);
  const pos = (i) => { const r = Math.sqrt((i + 0.6) / N) * R, a = i * GA + rot; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const init = () => { [W, Hh] = fitCanvas(c); cx = W / 2; cy = Hh * 0.47; R = Math.min(W, Hh) * 0.4; draw(); };
  const spawn = () => { const start = Math.floor(Math.random() * 8); sparks.push({ i: start, step: Math.random() < 0.5 ? 13 : 21, p: 0, v: 2.4 + Math.random() * 1.6 }); };
  const draw = () => {
    ctx.fillStyle = '#060605'; ctx.fillRect(0, 0, W, Hh);
    const P = []; for (let i = 0; i < N; i++) P.push(pos(i));
    // parastichies: the spiral's own curves, as faint links
    ctx.lineWidth = 1 * DPR; ctx.strokeStyle = 'rgba(255,244,228,0.07)'; ctx.beginPath();
    for (let i = 0; i < N; i++) for (const s of [13, 21]) { const j = i + s; if (j < N) { ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); } }
    ctx.stroke();
    // sparks
    for (const s of sparks) {
      const a = P[s.i], bIdx = s.i + s.step; if (bIdx >= N) continue; const b = P[bIdx];
      const x = lerp(a[0], b[0], s.p), y = lerp(a[1], b[1], s.p);
      const g = ctx.createLinearGradient(a[0], a[1], x, y); g.addColorStop(0, 'rgba(255,179,106,0)'); g.addColorStop(1, 'rgba(255,190,130,0.85)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.4 * DPR; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(x, y); ctx.stroke();
    }
    for (let i = 0; i < N; i++) {
      let gl = glowAt[i];
      if (mouse) { const dx = P[i][0] - mouse[0], dy = P[i][1] - mouse[1]; gl = Math.max(gl, Math.exp(-(dx * dx + dy * dy) / (2 * Math.pow(46 * DPR, 2)))); }
      const r = (1.5 + 0.9 * Math.sqrt(1 - i / N) + 1.6 * gl) * DPR;
      ctx.fillStyle = gl > 0.04 ? `rgba(255,${Math.round(lerp(236, 186, gl))},${Math.round(lerp(220, 120, gl))},${(0.55 + 0.45 * gl).toFixed(3)})` : 'rgba(243,240,234,0.55)';
      ctx.beginPath(); ctx.arc(P[i][0], P[i][1], r, 0, 6.283); ctx.fill();
      if (gl > 0.2) { ctx.fillStyle = `rgba(255,179,106,${(0.10 * gl).toFixed(3)})`; ctx.beginPath(); ctx.arc(P[i][0], P[i][1], r * 4, 0, 6.283); ctx.fill(); }
    }
  };
  init();
  if (STILL) { for (let i = 0; i < N; i += 13) glowAt[i] = 0.5 * Math.random(); draw(); }
  new ResizeObserver(init).observe(c);
  const card = c.closest('.card');
  card.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(); mouse = [(e.clientX - r.left) * DPR, (e.clientY - r.top) * DPR]; if (STILL) draw(); });
  card.addEventListener('pointerleave', () => { mouse = null; if (STILL) draw(); });
  let acc = 0;
  animated(c, (dt) => {
    t += dt; rot += dt * 0.025; acc += dt;
    if (acc > 0.32 && sparks.length < 14) { acc = 0; spawn(); }
    for (let i = 0; i < N; i++) glowAt[i] *= Math.pow(0.12, dt);
    for (let k = sparks.length - 1; k >= 0; k--) {
      const s = sparks[k]; s.p += dt * s.v;
      if (s.p >= 1) { s.i += s.step; s.p = 0; if (s.i < N) glowAt[s.i] = 1; if (s.i + s.step >= N) sparks.splice(k, 1); }
    }
    draw();
  }, 60);
}

document.querySelectorAll('canvas.viz').forEach((c) => (c.dataset.viz === 'spectro' ? spectro : services)(c));

/* ------------------------------------------------------------------ */
/* Small things                                                        */
/* ------------------------------------------------------------------ */
// Local time in Rhinebeck
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
const tick = () => {
  const s = fmt.format(new Date()).replace(':', '<span class="colon">:</span>');
  document.querySelectorAll('.clock').forEach((el) => { el.innerHTML = s; });
};
tick(); setInterval(tick, 15000);

// Header gains a glass bar once you leave the first screen
const top = document.querySelector('.top');
const onScroll = () => top.classList.toggle('is-scrolled', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// Card edge light follows the pointer
document.querySelectorAll('.card').forEach((card) => card.addEventListener('pointermove', (e) => {
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

// Gentle reveals
if (!STILL) {
  const groups = [
    ...document.querySelectorAll('.sec__head, .layers__intro, .more__col, .end__copy'),
  ];
  const items = [
    ['.cards > .card', 0.12], ['.record__list > li', 0.08], ['.tl > li', 0.07], ['.stack > li', 0.025], ['.repos > li', 0.04],
  ];
  groups.forEach((el) => el.classList.add('rv'));
  items.forEach(([sel, step]) => document.querySelectorAll(sel).forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--d', `${(i * step).toFixed(3)}s`); }));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));
}

// Timeline line draws itself up to "Today" as you scroll
const tl = document.querySelector('.tl');
const tlProgress = () => {
  if (STILL) { tl.style.setProperty('--tl', 1); return; }
  const r = tl.getBoundingClientRect();
  const p = clamp((innerHeight * 0.9 - r.top) / (innerHeight * 0.55), 0, 1);
  tl.style.setProperty('--tl', p.toFixed(3));
};
addEventListener('scroll', tlProgress, { passive: true }); tlProgress();

// Layers: the row under the pointer (or at the middle of the screen) lights up
const stack = document.getElementById('stack');
const rowsEl = [...stack.children];
const readout = document.getElementById('layer-name');
let hovering = false;
const light = (li) => {
  rowsEl.forEach((r) => r.classList.toggle('is-on', r === li));
  stack.classList.toggle('is-hover', !!li);
  if (li && readout) readout.textContent = li.querySelector('.stack__l').textContent;
};
rowsEl.forEach((li) => li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; light(li); } }));
stack.addEventListener('pointerleave', () => { hovering = false; scanStack(); });
function scanStack() {
  if (hovering || STILL) return;
  const sr = stack.getBoundingClientRect();
  if (sr.bottom < 0 || sr.top > innerHeight) return;
  const mid = innerHeight * 0.55;
  let best = null, bd = 1e9;
  for (const r of rowsEl) { const b = r.getBoundingClientRect(); const d = Math.abs((b.top + b.bottom) / 2 - mid); if (d < bd) { bd = d; best = r; } }
  light(sr.top < mid && sr.bottom > mid ? best : null);
}
addEventListener('scroll', scanStack, { passive: true });

// The end: the same horizon, and the light comes up as you arrive
const end = document.querySelector('.end');
const endCanvas = document.getElementById('horizon-end');
const endHz = () => (PHONE ? 0.8 : 0.74);
const dawn = () => {
  const r = end.getBoundingClientRect();
  return clamp(1 - r.top / (innerHeight * 0.9), 0, 1);
};
let H2 = null;
try { H2 = makeHorizon(endCanvas, { hz: endHz(), t0: 61, dawn: STILL ? 1 : dawn(), dawnFn: dawn }); } catch (e) { console.warn(e); }
if (H2 && !PHONE) {
  end.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') H2.pointer(e.clientX, e.clientY, true); });
  end.addEventListener('pointerleave', (e) => H2.pointer(e.clientX, e.clientY, false));
}
if (!H1) document.documentElement.classList.add('no-gl');
