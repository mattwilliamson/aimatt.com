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
  // 144: a little variety beside the amber: the horizon's far ends cool to violet and teal
  float nx = (p.x - gx) / (0.5*R.x/S);   // across the screen from the amber center, -1..1 (any aspect)
  vec3 dusk = mix(vec3(0.62, 0.40, 1.0), vec3(0.20, 0.86, 0.78), smoothstep(-0.6, 0.6, nx));
  float far = 1.0 - exp(-pow(nx*(nx > 0.0 ? 2.56 : 1.6), 2.0));   // hue only away from the amber center
  col += dusk * glow * (0.24 + 0.10*DAWN) * far * IN;
  col += dusk * haze * (0.040 + 0.030*DAWN) * far;
  float reach = smoothstep(IN*1.7, IN*1.7 - 0.35, abs(p.x - gx));
  col += mix(cream, dusk * 1.15, 0.7 * far) * core * (0.22 + 0.78*hx) * (0.7 + 0.4*DAWN) * reach;   // 144: line tinted at its ends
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
    dc = mix(dc, dusk, 0.6 * far * clamp(0.25 + 1.2*glow, 0.0, 1.0));   // 144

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
    float lc = h11(lane*3.7 + 1.3);   // 144: about half the lanes amber, the rest rose or teal
    float act = step(lh, 0.085 + (lc < 0.5 ? 0.0 : 0.09) + 0.30*W.x);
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
    vec3 laneCol = lc < 0.5 ? warm : (lc < 0.75 ? vec3(1.0, 0.40, 0.62) * 1.35 : vec3(0.26, 0.90, 0.80) * 1.35);
    col += laneCol*dm*(trail*1.1 + hot*2.2)*(0.5 + fade)*rise;
    col += warm*exp(-y*26.0)*0.04*(1.0 + DAWN);
    col += dusk*exp(-y*22.0)*0.06*far*(1.0 + DAWN);   // 144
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
const back = document.getElementById('back');   // 144: a plain way back to the opening line
function open(k) {
  clearTimeout(closeT);
  if (k === cur) return; cur = k;
  line.classList.toggle('is-open', k > 0);
  phs.forEach((b) => { const on = +b.dataset.k === k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
  caps.forEach((c) => c.classList.toggle('is-on', +c.dataset.k === k));
  if (back) { back.hidden = k === 0; requestAnimationFrame(() => back.classList.toggle('is-on', k > 0)); }
  H1?.weights([k === 1 ? 1 : 0, k === 2 ? 1 : 0, k === 3 ? 1 : 0]);
  edgeHook?.(k);   // 144: the edge light answers too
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
back?.addEventListener('click', () => { stopTour(); pinned = 0; open(0); });
// A click anywhere outside the sentence also lets go of a pinned phrase
document.addEventListener('click', (e) => { if (pinned && !e.target.closest('.ph, .back')) { pinned = 0; open(0); } });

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
/* Card figures: 110's glass (144). The same glass on the same floor,   */
/* a different light inside; both cards share one WebGL context.        */
/* ------------------------------------------------------------------ */
{
  const figs = [...document.querySelectorAll('canvas.viz')];
  let started = false;
  const start = () => {
    if (started) return; started = true;
    import('./glass.js').then(({ makeCardGlasses }) => {
      makeCardGlasses(figs.map((c) => ({ canvas: c, mode: +c.dataset.mode, card: c.closest('.card') })), { still: STILL, phone: PHONE });
    }).catch((e) => console.warn(e));
  };
  const gio = new IntersectionObserver(([e]) => { if (e.isIntersecting) { gio.disconnect(); start(); } }, { rootMargin: '100% 0px 100% 0px' });
  gio.observe(document.querySelector('.cards'));
}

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

/* ================================================================== */
/* 144: 138's edge light, as a layer over 87. An aurora at the frame   */
/* only (one fixed, click-through WebGL2 canvas); 87's horizon stays   */
/* the hero's main light. Also the bridge from the instrument's notes. */
/* ================================================================== */
let edgeHook = null;
{
  const root = document.documentElement;
  const SMALL = matchMedia('(max-width: 560px)').matches;
  const TEX = 'assets/curtain.webp';   // hugger (FLUX 3 Klein) aurora plate from 138: the fine structure of the rays
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));   // 138's clamp (defaults to 0..1)
  // The four lights (138), 0..1 display RGB.
  const toRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255); };
  const HUE = { pink: toRgb('#ff6fae'), violet: toRgb('#a07bff'), blue: toRgb('#5b93ff'), orange: toRgb('#ffa25e'), teal: toRgb('#4fd3c4') };
  const HUES = [HUE.pink, HUE.violet, HUE.blue, HUE.orange, HUE.teal];   // data-hue index (144: + teal)
  const PHRASE = [null, HUE.blue, HUE.violet, HUE.pink];            // data-k index
  const PHRASE2 = [null, HUE.teal, HUE.pink, HUE.orange];             // ...the hue each phrase's light shifts to as it travels

  /* ------------------------------------------------------------------ */
  /* The edge shader (138, with room for five heads at once)             */
  /* ------------------------------------------------------------------ */
  const NT = 64;            // trail samples: 5 heads x 12, plus the pointer in the last slot
  const NH = 5, NS = 12;
  const EVERT = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const EFRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes;        // viewport in CSS px
  uniform float uScale;     // canvas px per CSS px
  uniform float uT;
  uniform float uHero;      // 0..1: the tall aurora rising from the bottom edge (first and last screen)
  uniform float uAmb;       // 0..1: how present the edge is at all
  uniform float uReveal;    // how far round the frame the light has been painted (from the bottom center)
  uniform vec3  uTint; uniform float uTintAmt;
  uniform vec4  uTrail[${NT}]; // x, y (CSS px, y up), weight, slot (0..4 head, 10..14 tail, 99 = the edge's own color)
  uniform vec3  uHeadCol[${NH}];
  uniform vec4  uFlash;     // x, y, amount, radius
  uniform sampler2D uTex; uniform float uHasTex;
  out vec4 o;

  const vec3 C0 = vec3(1.000, 0.380, 0.660);   // pink
  const vec3 C1 = vec3(0.600, 0.430, 1.000);   // violet
  const vec3 C2 = vec3(0.330, 0.540, 1.000);   // blue
  const vec3 C3 = vec3(1.000, 0.600, 0.320);   // warm orange
  const vec3 C4 = vec3(0.250, 0.800, 0.720);   // teal (144)
  vec3 pc(int i){ return i == 0 ? C0 : i == 1 ? C1 : i == 2 ? C2 : i == 3 ? C3 : C4; }
  // Teal, blue, violet, pink, orange, and back the same way: cool never meets orange directly (that's gray).
  vec3 pal(float u){
    float f = (1.0 - abs(2.0 * fract(u) - 1.0)) * 3.999;
    const int ORD[5] = int[5](4, 2, 1, 0, 3);
    int i = int(floor(f)); float t = smoothstep(0.0, 1.0, fract(f));
    return mix(pc(ORD[i]), pc(ORD[min(i + 1, 4)]), t);
  }
  // Faint light leans violet, bright light keeps its hue: no muddy browns where orange fades.
  vec3 lit(vec3 col, float I){ return mix(mix(C1, C2, 0.35) * 0.95, col, smoothstep(0.03, 0.42, I)) * I; }
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float prof(float d, float h){ float x = max(d, 0.0) / h; return exp(-x - x * x * 0.12); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

  void main(){
    vec2 p = gl_FragCoord.xy / uScale;
    float W = uRes.x, H = uRes.y, S = min(W, H);
    float dB = p.y, dT = H - p.y, dL = p.x, dR = W - p.x;
    float Pm = 2.0 * (W + H);

    float k = S * 0.06;
    float dm0 = min(min(dB, dT), min(dL, dR));
    float wB = exp(-(dB - dm0) / k), wT = exp(-(dT - dm0) / k), wL = exp(-(dL - dm0) / k), wR = exp(-(dR - dm0) / k);
    float uB = (p.x - W * 0.5) / Pm;
    float uR = (W * 0.5 + p.y) / Pm;
    float uL = -(W * 0.5 + p.y) / Pm;
    float uTop = (W * 0.5 + H + (W - p.x)) / Pm;
    const float TAU = 6.2831853;
    vec2 acc = wB * vec2(cos(TAU * uB), sin(TAU * uB)) + wT * vec2(cos(TAU * uTop), sin(TAU * uTop))
             + wL * vec2(cos(TAU * uL), sin(TAU * uL)) + wR * vec2(cos(TAU * uR), sin(TAU * uR));
    float u = atan(acc.y, acc.x) / TAU;

    float rev = 1.0 - smoothstep(uReveal - 0.06, uReveal + 0.005, abs(u));

    float along = p.x / S;
    float wave = (fbm(vec2(along * 1.1 + uT * 0.025, uT * 0.04)) - 0.5) * S * 0.07 * uHero;
    float db = max(dB + wave * smoothstep(0.0, S * 0.08, dB), 0.0);
    float hgt = S * (0.028 + 0.15 * uHero);
    float rays = fbm(vec2(along * 19.0 + uT * 0.018, db / S * 0.7 - uT * 0.035));
    if (uHasTex > 0.5) {
      vec2 tuv = vec2(along * 0.36 + uT * 0.0022 + (rays - 0.5) * 0.015, clamp(0.965 - db / (S * 0.85), 0.02, 0.965));
      float tx = texture(uTex, tuv).r, avg = textureLod(uTex, tuv, 5.0).r;
      rays = mix(rays, pow(clamp(tx / (avg + 0.02), 0.0, 2.6), 2.6) * 0.5, 0.88);
    }
    rays = mix(1.0, 0.22 + 1.35 * rays, 0.4 + 0.6 * uHero);
    float pool = exp(-dB / (S * 0.022));
    float gB = prof(db, hgt) * rays * (0.5 + 0.5 * uHero) + pool * (0.45 + 0.2 * uHero);

    float sideW = S * (0.016 + 0.014 * uHero);
    float sideMod = 0.55 + 0.6 * fbm(vec2(p.y / S * 9.0, uT * 0.05 + 3.0));
    float lowBias = mix(0.45, 1.0, exp(-dB / (H * 0.55)));
    float gS = (prof(dL, sideW) + prof(dR, sideW)) * sideMod * lowBias * 0.5;
    float gT = prof(dT, S * 0.014) * (0.4 + 0.4 * fbm(vec2(along * 7.0, uT * 0.05 + 9.0))) * 0.3;

    float dE = min(min(dB, dT), min(dL, dR));
    float rim = exp(-dE / 1.6) * 0.5;

    vec3 base = pal(u + 0.35 + uT * 0.004);
    vec3 high = pal(u + 0.35 + uT * 0.004 - 0.12 - db / S * 0.3);
    vec3 cB = mix(base, high, smoothstep(0.0, hgt * 1.6, db) * uHero);
    base = mix(base, uTint, uTintAmt); cB = mix(cB, uTint, uTintAmt * 0.85);

    // thinking: heads of light running round the frame
    float hf = 0.0; vec3 hc = vec3(0.0);
    float sg = S * 0.048, sc = S * 0.007;
    for (int i = 0; i < ${NT}; i++){
      vec4 tp = uTrail[i];
      if (tp.z <= 0.001) continue;
      vec2 d = p - tp.xy; float r2 = dot(d, d);
      float g = tp.z * exp(-r2 / (sg * sg));
      float c = tp.w < 9.5 ? tp.z * exp(-r2 / (sc * sc)) : 0.0;     // only the head itself has a bright core
      vec3 col = tp.w > 98.0 ? base : uHeadCol[int(mod(tp.w, 10.0) + 0.5)];
      hc += col * g * 0.5 + mix(col, vec3(1.0), 0.45) * c * 0.65;
      hf += g;
    }

    float boost = rev * uAmb * (1.0 + 1.6 * hf);
    vec3 c = lit(cB, gB * boost) + lit(base, (gS + gT) * boost) + mix(base, vec3(1.0), 0.25) * rim * boost;
    c += hc;
    if (uFlash.z > 0.0){
      vec2 d = p - uFlash.xy; float r2 = dot(d, d);
      c += mix(C1, vec3(1.0), 0.35) * uFlash.z * exp(-r2 / (uFlash.w * uFlash.w));
    }

    float m = max(c.r, max(c.g, c.b));
    c *= (1.0 - exp(-m * 1.2)) / max(m, 1e-4);
    c += (h21(gl_FragCoord.xy + fract(uT) * 91.0) - 0.5) / 160.0;
    o = vec4(max(c, 0.0), 1.0);
  }`;

  const edge = (() => {
    const cv = $('#edge');
    let gl = null;
    try { gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
    if (!gl) { cv.remove(); return null; }
    try {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, EVERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, EFRAG)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      var U = {}; for (const n of ['uRes', 'uScale', 'uT', 'uHero', 'uAmb', 'uReveal', 'uTint', 'uTintAmt', 'uTrail', 'uHeadCol', 'uFlash', 'uTex', 'uHasTex']) U[n] = gl.getUniformLocation(pr, n);
    } catch (e) { console.warn(e); cv.remove(); return null; }
    gl.bindVertexArray(gl.createVertexArray());

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
    gl.uniform1i(U.uTex, 0); gl.uniform1f(U.uHasTex, 0);
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1f(U.uHasTex, 1); if (STILL) requestDraw();
    };
    img.src = TEX;

    let W = 0, H = 0, scale = 1;
    const resize = () => {
      W = innerWidth; H = innerHeight;
      scale = Math.min(devicePixelRatio || 1, 2) * (SMALL ? 0.5 : 0.6);
      cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
      gl.viewport(0, 0, cv.width, cv.height);
    };
    resize();
    const heads = new Float32Array(NH * 3);
    root.classList.add('gl');
    return {
      get W() { return W; }, get H() { return H; },
      resize,
      draw(s) {
        gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uScale, scale);
        gl.uniform1f(U.uT, s.t); gl.uniform1f(U.uHero, s.hero); gl.uniform1f(U.uAmb, s.amb);
        gl.uniform1f(U.uReveal, s.reveal);
        gl.uniform3fv(U.uTint, s.tint); gl.uniform1f(U.uTintAmt, s.tintAmt);
        gl.uniform4fv(U.uTrail, s.trail);
        for (let i = 0; i < NH; i++) heads.set(s.headCol[i], i * 3);
        gl.uniform3fv(U.uHeadCol, heads);
        gl.uniform4fv(U.uFlash, s.flash);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  })();

  /* The frame's path: a rounded rectangle just inside the viewport.
     u = 0 at the bottom center, increasing to the right (counterclockwise), wrapping at 1. */
  function framePoint(u, W, H) {
    const m = 2, R = SMALL ? 38 : 18;
    const x0 = m, y0 = m, x1 = W - m, y1 = H - m, cx = W / 2;
    const segs = [
      ['l', cx, y0, x1 - R, y0], ['a', x1 - R, y0 + R, -Math.PI / 2, 0],
      ['l', x1, y0 + R, x1, y1 - R], ['a', x1 - R, y1 - R, 0, Math.PI / 2],
      ['l', x1 - R, y1, x0 + R, y1], ['a', x0 + R, y1 - R, Math.PI / 2, Math.PI],
      ['l', x0, y1 - R, x0, y0 + R], ['a', x0 + R, y0 + R, Math.PI, Math.PI * 1.5],
      ['l', x0 + R, y0, cx, y0],
    ];
    const lens = segs.map(s => s[0] === 'l' ? Math.hypot(s[3] - s[1], s[4] - s[2]) : R * Math.abs(s[4] - s[3]));
    const L = lens.reduce((a, b) => a + b, 0);
    let d = ((u % 1) + 1) % 1 * L;
    for (let i = 0; i < segs.length; i++) {
      if (d <= lens[i] || i === segs.length - 1) {
        const s = segs[i], f = lens[i] ? d / lens[i] : 0;
        if (s[0] === 'l') return [lerp(s[1], s[3], f), lerp(s[2], s[4], f)];
        const a = lerp(s[3], s[4], f); return [s[1] + Math.cos(a) * R, s[2] + Math.sin(a) * R];
      }
      d -= lens[i];
    }
    return [cx, y0];
  }
  const uLeftAt = (yTop, W, H) => -(W / 2 + (H - yTop)) / (2 * (W + H));   // a point on the left edge, CSS y from the top
  const uBottomAt = (x, W, H) => (x - W / 2) / (2 * (W + H));             // a point on the bottom edge

  /* Thoughts: a head of light that runs part of the way round */
  const thoughts = [];
  let now = 0;
  function think({ from = 0, span = 1, dur = 2.2, color = HUE.violet, color2 = null, amp = 1, len = 0.16, delay = 0, onEnd } = {}) {
    if (!edge || STILL) { onEnd && onEnd(); return; }
    if (thoughts.length >= NH) thoughts.shift();
    thoughts.push({ from, span, dur, color, color2, amp, len, t0: now + delay, onEnd });
  }

  const state = {
    t: 0, hero: 0, amb: 0, reveal: STILL ? 1 : 0,
    tint: [1, 1, 1], tintAmt: 0,
    trail: new Float32Array(NT * 4), headCol: [HUE.pink, HUE.blue, HUE.violet, HUE.orange, HUE.pink], flash: new Float32Array(4)
  };
  const target = { hero: 1, amb: 1, tint: [1, 1, 1], tintAmt: 0 };
  let flash = { t0: -9, x: 0, y: 0, amp: 0 };
  const ptr = { x: -1, y: -1, on: false, w: 0 };

  function buildTrail() {
    const tr = state.trail; tr.fill(0);
    if (!edge) return;
    const W = edge.W, H = edge.H;
    let slot = 0;
    for (let ti = 0; ti < thoughts.length; ti++) {
      const th = thoughts[ti];
      const e = (now - th.t0) / th.dur;
      if (e < 0) continue;
      const pe = ease(clamp(e));
      const env = Math.min(clamp(e * 5), 1 - clamp((e - 0.82) / 0.18)) * th.amp;
      state.headCol[ti] = th.color2 ? th.color.map((v, c) => lerp(v, th.color2[c], pe)) : th.color;
      for (let k = 0; k < NS; k++) {
        const back = (k / (NS - 1)) * th.len * Math.min(1, pe * 3 + 0.08);
        const u = th.from + th.span * pe - Math.sign(th.span) * back;
        if (Math.sign(th.span) * (u - th.from) < -0.002) continue;
        const [x, y] = framePoint(u, W, H);
        const w = env * Math.pow(1 - k / NS, 1.7) * (k === 0 ? 1 : 0.85);
        const o = (slot++) * 4; tr[o] = x; tr[o + 1] = y; tr[o + 2] = w; tr[o + 3] = k === 0 ? ti : 10 + ti;
      }
    }
    if (ptr.w > 0.01) {   // the edge nearest the pointer warms as it comes close (desktop)
      const x = ptr.x, y = H - ptr.y;
      const dl = x, dr = W - x, db = y, dt = H - y, dm = Math.min(dl, dr, db, dt);
      let px = x, py = y;
      if (dm === dl) px = 2; else if (dm === dr) px = W - 2; else if (dm === db) py = 2; else py = H - 2;
      const w = ptr.w * clamp(1 - dm / (Math.min(W, H) * 0.32)) * 0.55;
      const o = (NT - 1) * 4; tr[o] = px; tr[o + 1] = py; tr[o + 2] = w; tr[o + 3] = 99;
    }
  }
  function meet(u, amp = 1) {
    if (!edge) return;
    const [x, y] = framePoint(u, edge.W, edge.H);
    flash = { t0: now, x, y, amp };
  }


  /* ---------------------------------------------------------------- */
  /* Thoughts that come from the page                                  */
  /* ---------------------------------------------------------------- */
  // The hero sentence: a head of light in the phrase's color runs once round the frame,
  // from the left edge level with the phrase. (87's horizon answers the phrase as before.)
  let lastK = 0;
  edgeHook = (k) => {
    if (k === lastK) return; lastK = k;
    if (k > 0) {
      target.tint = PHRASE[k]; target.tintAmt = 0.5;
      const b = phs[k - 1].getBoundingClientRect();
      if (edge) think({ from: uLeftAt(b.top + b.height / 2, edge.W, edge.H), span: -1, dur: 2.4, color: PHRASE[k], color2: PHRASE2[k], amp: 0.9, len: 0.2 });
    } else target.tintAmt = 0;
    if (STILL) { state.tint = target.tint; state.tintAmt = target.tintAmt; requestDraw(); }
  };

  // Sections: a short run of light up the left edge as each one arrives; the end: two heads
  // run down from the top center and meet at the bottom, as 87's horizon comes up.
  const endEl = $('.end'), playEl = $('#play'), stageEl = $('.play__stage');
  const seen = new WeakSet();
  const sio = new IntersectionObserver((es) => {
    for (const en of es) {
      const el = en.target;
      if (!en.isIntersecting || seen.has(el) || !edge) continue;
      seen.add(el);
      if (el === endEl) {
        think({ from: 0.5, span: -0.5, dur: 2.6, color: HUE.violet, color2: HUE.pink, amp: 0.8, len: 0.2 });
        think({ from: 0.5, span: 0.5, dur: 2.6, color: HUE.teal, color2: HUE.orange, amp: 0.8, len: 0.2, onEnd: () => meet(0, 0.7) });
      } else if (el.dataset.hue != null) {
        const h = +el.dataset.hue;
        think({ from: -(edge.W / 2) / (2 * (edge.W + edge.H)), span: -0.24, dur: 2.0, color: HUES[h], color2: HUES[(h + 1) % HUES.length], amp: 0.75, len: 0.15 });
      }
    }
  }, { threshold: [0.3] });
  [endEl, ...$$('.sec[data-hue]')].forEach((el) => sio.observe(el));

  // How present the frame is. Restrained so 87's horizon stays the hero's main light: a thin
  // glow at the frame on the first and last screens, fainter while you read, a little more
  // around the instrument. The tall aurora (138's hero) is kept low, under the horizon.
  function scrollTargets() {
    const vh = innerHeight;
    const heroVis = clamp(1 - scrollY / (vh * 0.75), 0, 1);
    const er = endEl.getBoundingClientRect();
    const endVis = clamp((vh - er.top) / (vh * 0.85), 0, 1);
    const pr = stageEl.getBoundingClientRect();
    const playVis = clamp(1 - Math.abs((pr.top + pr.height / 2) - vh / 2) / (vh * 0.8), 0, 1);
    target.hero = Math.max(heroVis, endVis) * 0.1 + playVis * 0.08;
    target.amb = Math.max(0.26, heroVis * 0.72, endVis * 0.72, playVis * 0.55);
  }

  // The instrument: each note sends a head of light in its color from the bottom edge, right
  // under the note, out to the nearer side, up it, and along the top to meet at the center.
  let noteTint = null, noteTintT = 0;
  addEventListener('ribbon-note', (e) => {
    const { x, rgb, ghost, vel = 0.8 } = e.detail;
    noteTint = rgb; noteTintT = (performance.now() - T0) / 1000 + (ghost ? 0.6 : 1.4);
    if (STILL) { requestDraw(); clearTimeout(stillT); stillT = setTimeout(requestDraw, 1500); return; }
    if (!edge) return;
    const W = edge.W, H = edge.H;
    const u0 = uBottomAt(clamp(x, 0, W), W, H);
    const span = (u0 >= 0 ? 0.5 : -0.5) - u0;
    think({ from: u0, span, dur: 1.3 + Math.abs(span) * 2.2, color: rgb, amp: ghost ? 0.4 : 0.7 + 0.35 * Math.min(1, vel), len: 0.13,
            onEnd: ghost ? undefined : () => meet(0.5, 0.45) });
  });
  let stillT = 0;
  let ribbonP = null;
  const loadRibbon = () => ribbonP || (ribbonP = import('./instrument.min.js').catch((e) => { console.warn(e); root.classList.add('no-ribbon'); ribbonP = null; }));
  new IntersectionObserver(([e]) => { if (e.isIntersecting) loadRibbon(); }, { rootMargin: '150% 0px 150% 0px' }).observe(stageEl);
  stageEl.addEventListener('focusin', loadRibbon);

  /* ---------------------------------------------------------------- */
  /* The edge's loop                                                   */
  /* ---------------------------------------------------------------- */
  let raf = 0, last = performance.now(), visible = !document.hidden, skip = false;
  const T0 = performance.now();
  function requestDraw() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(ts) {
    raf = 0;
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    now = (ts - T0) / 1000;
    let tintTo = null, tintAmt = 0;
    if (lastK > 0) { tintTo = PHRASE[lastK]; tintAmt = 0.5; }
    else if (noteTint && now < noteTintT) { tintTo = noteTint; tintAmt = 0.5; }
    if (tintTo) target.tint = tintTo;
    target.tintAmt = tintAmt;
    if (STILL) {
      state.t = 40; state.hero = target.hero; state.amb = target.amb; state.reveal = 1;
      state.tint = target.tint; state.tintAmt = target.tintAmt;
      state.trail.fill(0); state.flash.fill(0);
      if (edge) edge.draw(state);
      return;
    }
    state.t = now;
    // the opening: an ember at the bottom center, then two heads paint the frame and meet at the top
    const open01 = clamp((now - 0.35) / 2.5, 0, 1);
    state.reveal = now < 0.35 ? 0.0 : lerp(0.0, 0.56, easeOut(open01)) + (open01 >= 1 ? 1 : 0);
    const k = 1 - Math.exp(-dt * 2.2);
    state.hero = lerp(state.hero, target.hero * clamp((now - 0.2) / 2.2, 0, 1), k);
    state.amb = lerp(state.amb, target.amb * clamp((now - 0.1) / 0.8, 0, 1), k);
    const kt = 1 - Math.exp(-dt * 3);
    state.tint = state.tint.map((v, i) => lerp(v, target.tint[i], kt));
    state.tintAmt = lerp(state.tintAmt, target.tintAmt, kt);
    for (let i = thoughts.length - 1; i >= 0; i--) {
      const th = thoughts[i];
      if (now - th.t0 > th.dur) { thoughts.splice(i, 1); th.onEnd && th.onEnd(); }
    }
    buildTrail();
    const fe = now - flash.t0;
    const fa = fe < 0 ? 0 : fe < 0.2 ? fe / 0.2 : Math.exp(-(fe - 0.2) * 3.5);
    state.flash[0] = flash.x; state.flash[1] = flash.y; state.flash[2] = fa * 0.5 * flash.amp; state.flash[3] = Math.min(edge.W, edge.H) * 0.085;
    // while reading (nothing running) the light barely moves: draw at half rate
    const calm = !thoughts.length && fa < 0.01 && Math.abs(state.tintAmt - target.tintAmt) < 0.01;
    if (visible && (!calm || (skip = !skip))) edge.draw(state);
    if (visible) requestDraw();
  }
  if (edge) {
    addEventListener('scroll', () => { scrollTargets(); if (STILL) requestDraw(); }, { passive: true });
    addEventListener('resize', () => { edge.resize(); scrollTargets(); requestDraw(); });
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; last = performance.now(); if (visible) requestDraw(); });
    scrollTargets();
    if (!STILL) {   // the spark: two heads from the bottom center, one each way, meeting at the top
      think({ from: 0, span: 0.5, dur: 2.5, color: HUE.pink, amp: 0.9, len: 0.22, delay: 0.35 });
      think({ from: 0, span: -0.5, dur: 2.5, color: HUE.blue, amp: 0.9, len: 0.22, delay: 0.35, onEnd: () => meet(0.5, 0.8) });
    }
    requestDraw();
  }
}
