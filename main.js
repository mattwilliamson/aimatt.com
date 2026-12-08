// 167 · 165 (154 + 159 hero) with the hero planet, seen from below, as the closing scene.
// 110 · Quiet glass. No dependencies: one shader (glass.js) used four times,
// plus a handful of small interactions.
import { makeGlass as makeHero } from './hero-glass.js?v=167a';   // 165: 159's quiet-embedding hero
import { pulseViz, relayViz, trail, beam, traces } from './sections.js?v=167a';

const STILL = document.documentElement.classList.contains('still');
const PHONE = matchMedia('(max-width: 860px)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const snap = (v, s) => Math.round(v / s) * s;

/* ------------------------------------------------------------------ */
/* Hero (165): 159's quiet embedding. Its own shader, hero-glass.js     */
/* ------------------------------------------------------------------ */
const hero = document.querySelector('.hero');
const copy = document.querySelector('.hero__copy');
const SP = 0.085;   // 156: tighter grid; the camera looks a little down onto the planet
const END_SP = 0.12;   // 164: the closing horizon keeps 154's own grid
const RP = +(new URLSearchParams(location.search).get('rp') || 14);   // 156: planet radius (try ?rp=8 or ?rp=30)
let heroHzV = 0.7;
const heroHz = () => {
  const h = hero.getBoundingClientRect().height;
  const bottom = copy.offsetTop + copy.offsetHeight;
  return clamp((bottom + (PHONE ? 110 : 64)) / h, 0.62, 0.86);
};
// The light rests a little right of center, under the open part of the screen, away from the words.
const glowX = (w) => (w < 700 ? 0.6 : 0.64);
const heroPlace = ({ w, h }) => {
  const Z = 10;
  const X = ((glowX(w) - 0.5) * w / h) * Z;
  const ch = PHONE ? 0.62 : 0.5;
  // 156: tip the camera down by the planet's dip, so the top of its limb sits where the flat horizon was
  // 165b: the canvas runs past the bottom of the first screen, so place the horizon in hero pixels
  return { hz: heroHzV * hero.clientHeight / h, ch, sp: SP, b: 0.85, c: [X, 0, Z], corner: false, yaw: 0, lanes: 7, core: 1, pitch: Math.acos(RP / (RP + ch)) };
};

let H = null;
try { H = makeHero(document.getElementById('scene'), { mode: 3, planet: 'embed', rp: RP, still: STILL, phone: PHONE, dprCap: PHONE ? 1.25 : 2, intro: true, t0: 24, place: heroPlace }); } catch (e) { console.warn(e); }
if (!H) document.documentElement.classList.add('no-gl');

const sync = () => {
  heroHzV = heroHz();
  hero.style.setProperty('--hz', (heroHzV * 100).toFixed(2) + '%');
  hero.style.setProperty('--gx', (glowX(hero.clientWidth) * 100).toFixed(1) + '%');
  H?.draw();
};
sync(); addEventListener('resize', sync);
document.fonts?.ready.then(sync);

// the pointer is still a small lamp held over the floor (desktop)
if (H && !PHONE) {
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') H.pointer(e.clientX, e.clientY, true); });
  hero.addEventListener('pointerleave', (e) => H.pointer(e.clientX, e.clientY, false));
}

const line = document.getElementById('line');
const phs = [...line.querySelectorAll('.ph')];
const caps = [...document.querySelectorAll('.cap__p')];
let cur = -1, pinned = 0, closeT = 0;
const HOME = 2;   // 146: one phrase is always lit; the first one (AI) is the resting state, so no Back button
function open(k) {
  clearTimeout(closeT);
  if (k === cur) return; cur = k;
  // 146: no dimming; the lit phrase just gets a solid underline in its color
  phs.forEach((b) => { const on = +b.dataset.k === k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
  caps.forEach((c) => c.classList.toggle('is-on', +c.dataset.k === k));
  // 154: the horizon light leans toward the lit phrase's own color
  H?.weights([k === 1 ? 1 : 0, k === 2 ? 1 : 0, 0]);
}
pinned = HOME; open(HOME);
const settle = () => { closeT = setTimeout(() => open(pinned), 260); };
phs.forEach((b) => {
  const k = +b.dataset.k;
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { stopTour(); open(k); } });
  b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') settle(); });
  b.addEventListener('focus', () => { stopTour(); open(k); });
  b.addEventListener('blur', settle);
  b.addEventListener('click', () => { stopTour(); pinned = k; open(k); });
});

// One slow, unattended pass through the three phrases, so phones and the
// incurious still see the glass answer. Any interaction ends it for good.
let tourT = 0, touring = !STILL && !/[?&]notour/.test(location.search);
function stopTour() { if (!touring) return; touring = false; clearTimeout(tourT); }
if (touring) {
  const steps = [1, HOME]; let i = 0;
  const next = () => { if (!touring) return; open(steps[i]); i++; if (i < steps.length) tourT = setTimeout(next, 4400); else touring = false; };
  tourT = setTimeout(next, 5600);
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, () => { if (touring) { stopTour(); open(pinned); } }, { once: true, passive: true }));
}
// dev: ?k=1..3 opens a phrase (for screenshots)
const kq = /[?&]k=(\d)/.exec(location.search); if (kq) { stopTour(); pinned = +kq[1]; open(pinned); }

/* ------------------------------------------------------------------ */
/* Work cards: the same glass, a different light inside                */
/* ------------------------------------------------------------------ */
// 154: Pulse gets 20 signal's look (a voice, as a spectrum over a waterfall);
// TelAPI gets 67 relay's (a call routed hop to hop through ~180 services).
document.querySelectorAll('canvas.viz').forEach((c) => {
  try { (+c.dataset.mode === 1 ? pulseViz : relayViz)(c, { still: STILL, phone: PHONE }); } catch (e) { console.warn(e); }
});

/* ------------------------------------------------------------------ */
/* Small things                                                        */
/* ------------------------------------------------------------------ */
// Header: a glass bar once you leave the first screen; it steps aside while
// you read downward and comes back when you scroll up.
const top = document.getElementById('top-bar');
let lastY = scrollY;
const onScroll = () => {
  const y = scrollY;
  top.classList.toggle('is-scrolled', y > 40);
  if (Math.abs(y - lastY) > 6) { top.classList.toggle('is-away', y > innerHeight * 0.8 && y > lastY); lastY = y; }
};
addEventListener('scroll', onScroll, { passive: true }); onScroll();

document.querySelectorAll('.card').forEach((card) => card.addEventListener('pointermove', (e) => {
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

if (!STILL) {
  const groups = [...document.querySelectorAll('.sec__head, .layers__intro, .more__col, .end__copy')];
  const items = [['.cards > .card', 0.12], ['.record__list > li', 0.08], ['.tl > li', 0.07], ['.stack > li', 0.025], ['.repos > li', 0.04], ['.hw__list > li', 0.08]];
  groups.forEach((el) => el.classList.add('rv'));
  items.forEach(([sel, step]) => document.querySelectorAll(sel).forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--d', `${(i * step).toFixed(3)}s`); }));
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));
}

// Timeline: the line of light walks along to "Today" (154: drawn as a long-exposure trail, sections.js)
const tl = document.getElementById('tl');
const tlProgress = () => {
  if (STILL) { tl.style.setProperty('--tl', 1); return; }
  const r = tl.getBoundingClientRect();
  tl.style.setProperty('--tl', clamp((innerHeight * 0.9 - r.top) / (innerHeight * 0.55), 0, 1).toFixed(3));
};
addEventListener('scroll', tlProgress, { passive: true }); tlProgress();

// Layers: the row under the pointer (or at the middle of the screen) lights up
const stack = document.getElementById('stack');
const rowsEl = [...stack.children];
let hovering = false;
const light = (li) => { rowsEl.forEach((r) => r.classList.toggle('is-on', r === li)); stack.classList.toggle('is-hover', !!li); };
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

// 154: one favorite per section, each quieter than its source
try { trail(tl, { still: STILL, phone: PHONE }); } catch (e) { console.warn(e); }
try { beam(stack, { still: STILL }); } catch (e) { console.warn(e); }
try { traces(document.getElementById('hardware'), document.querySelector('.hw__list'), { still: STILL }); } catch (e) { console.warn(e); }

/* ------------------------------------------------------------------ */
/* The end: the same horizon. The glass comes closer, the light comes up */
/* ------------------------------------------------------------------ */
const end = document.querySelector('.end');
const dawn = () => clamp(1 - end.getBoundingClientRect().top / (innerHeight * 0.9), 0, 1);
// 167: the end is the hero's planet seen from below. The same shader draws it as at the top, and the
// canvas is flipped (CSS), so its underside hangs over the closing words and its lit edge arcs above them.
const endPlace = ({ w, h }) => {
  const ch = PHONE ? 0.62 : 0.5;
  return { hz: PHONE ? 0.8 : 0.72, ch, sp: SP, b: 0.85, c: [((0.5 - 0.5) * w / h) * 10, 0, 10], corner: false, yaw: 0, lanes: 7, core: 1, pitch: Math.acos(RP / (RP + ch)) };
};
let E = null;
try { E = makeHero(document.getElementById('scene-end'), { mode: 3, planet: 'embed', rp: RP, still: STILL, phone: PHONE, dprCap: PHONE ? 1.25 : 2, t0: 61, place: endPlace }); } catch (e) { console.warn(e); }
if (E && STILL) { E.st.dawn = 1; E.draw(); }
if (false) {
  end.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') E.pointer(e.clientX, e.clientY, true); });
  end.addEventListener('pointerleave', (e) => E.pointer(e.clientX, e.clientY, false));
}

// 146: 07 Play, the instrument (19, as in 144). Loaded only as its section comes near.
{
  const stageEl = document.querySelector('.play__stage');
  let ribbonP = null;
  const loadRibbon = () => ribbonP || (ribbonP = import('./instrument.min.js?v=146b').catch((e) => { console.warn(e); document.documentElement.classList.add('no-ribbon'); ribbonP = null; }));
  if (stageEl) {
    new IntersectionObserver(([e]) => { if (e.isIntersecting) loadRibbon(); }, { rootMargin: '150% 0px 150% 0px' }).observe(stageEl);
    stageEl.addEventListener('focusin', loadRibbon);
  }
}

// 165c: ?gl shows which graphics chip drew the hero (for checking phones)
if (new URLSearchParams(location.search).has('gl')) {
  const g = document.createElement('canvas').getContext('webgl2');
  const d = g?.getExtension('WEBGL_debug_renderer_info');
  const hp = g?.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT);
  const el = document.createElement('p');
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 8px;font:11px/1.4 monospace;background:#000c;color:#cfc8bc;border-radius:4px;max-width:90vw';
  el.textContent = `${g ? (d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) : 'no webgl2'} · highp ${hp ? hp.precision : '?'} · hero ${H ? 'ok' : 'failed'} · ${devicePixelRatio}x`;
  document.body.append(el);
}

// 167k: a note for whoever opens the console
console.log('%cHi, fellow engineer.%c\nThe planet is a hand-written WebGL2 shader, no libraries. The ribbon near the bottom plays notes: try the A–; keys.\nhumans.txt and llms.txt are here too. Say hi: https://aimatt.com/#next',
  'font: 600 15px Inter, system-ui, sans-serif; color: #e8a46a', 'font: 12px ui-monospace, monospace; color: #aba69d');
