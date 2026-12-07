// 150 · Call trails (from 146 quiet glass). Hero: call-trails.js; cards and end: quiet glass.
// 110 · Quiet glass. No dependencies: one shader (glass.js) used four times,
// plus a handful of small interactions.
import { makeGlass } from './quiet-glass.js?v=146q';
import { makeTrails } from './call-trails.js?v=150b';

const STILL = document.documentElement.classList.contains('still');
const PHONE = matchMedia('(max-width: 860px)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const snap = (v, s) => Math.round(v / s) * s;

/* ------------------------------------------------------------------ */
/* Hero: the sentence, and the glass that answers it                   */
/* ------------------------------------------------------------------ */
const hero = document.querySelector('.hero');
const copy = document.querySelector('.hero__copy');
const fig = document.getElementById('fig');
const SP = 0.12;
let heroHzV = 0.66;
const heroHz = () => {
  const h = hero.getBoundingClientRect().height;
  const bottom = copy.offsetTop + copy.offsetHeight;
  return clamp((bottom + (PHONE ? 150 : 70)) / h, 0.6, 0.86);
};
// 150: the point every call passes through, on the horizon
const pointAt = (w, h) => ({ px: w * (w < 700 ? 0.7 : (w < 1100 ? 0.74 : 0.71)), py: heroHzV * h });
const heroPlace = ({ w, h }) => {
  const hr = hero.getBoundingClientRect(), cr = copy.getBoundingClientRect();
  return { ...pointAt(w, h), copy: { x: cr.left - hr.left, y: cr.top - hr.top, w: Math.min(cr.width, 900), h: cr.height } };
};

let H = null;
try { H = makeTrails(document.getElementById('scene'), { still: STILL, phone: PHONE, place: heroPlace }); } catch (e) { console.warn(e); }
if (!H) document.documentElement.classList.add('no-gl');

const sync = () => {
  heroHzV = heroHz();
  hero.style.setProperty('--hz', (heroHzV * 100).toFixed(2) + '%');
  const r = hero.getBoundingClientRect(), g = pointAt(r.width, r.height);
  hero.style.setProperty('--fx', g.px.toFixed(1) + 'px');
  hero.style.setProperty('--fy', (g.py + (r.height * 0.05)).toFixed(1) + 'px');
  hero.style.setProperty('--gx', g.px.toFixed(1) + 'px');
  // the label sits right of the point, or left of it when there is no room
  const lw = Math.max(...[...fig.querySelectorAll('.fig__t')].map((t) => t.scrollWidth)) + 80;
  fig.classList.toggle('fig--left', g.px + lw > hero.clientWidth - 16);
  H?.replace();
};
sync(); addEventListener('resize', sync);
document.fonts?.ready.then(sync);
setTimeout(() => fig.classList.add('is-in'), STILL ? 0 : 900);

const line = document.getElementById('line');
const phs = [...line.querySelectorAll('.ph')];
const caps = [...document.querySelectorAll('.cap__p')];
const figs = [...fig.querySelectorAll('.fig__t')];
let cur = -1, pinned = 0, closeT = 0;
const HOME = 2;   // 146: one phrase is always lit; the first one (AI) is the resting state, so no Back button
function open(k) {
  clearTimeout(closeT);
  if (k === cur) return; cur = k;
  // 146: no dimming; the lit phrase just gets a solid underline in its color
  phs.forEach((b) => { const on = +b.dataset.k === k; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
  caps.forEach((c) => c.classList.toggle('is-on', +c.dataset.k === k));
  figs.forEach((c) => c.classList.toggle('is-on', +c.dataset.k === k));
  H?.weights([k === 1 ? 1 : 0, k === 2 ? 1 : 0]);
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
const cardPlace = () => {
  const Z = 4.7, b = 0.5, FL = 2.05;
  const CH = b + Z * Math.tan(0.2);
  return { hz: 0.56, ch: CH, sp: 0.1, b, c: [0, b, Z], corner: false, yaw: 0.62, pitch: Math.atan((CH - b) / Z), fl: FL, lanes: 9, core: 1 };
};
document.querySelectorAll('canvas.viz').forEach((c) => {
  let G = null;
  try { G = makeGlass(c, { mode: +c.dataset.mode, still: STILL, phone: PHONE, t0: 30 + +c.dataset.mode * 7, place: cardPlace, dprCap: PHONE ? 1.5 : 1.75, ss: PHONE ? 1 : 4 }); } catch (e) { console.warn(e); }
  if (!G) return;
  G.st.spinV = 0.05;
  const card = c.closest('.card');
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = c.getBoundingClientRect();
    G.st.tiltT = [((e.clientX - r.left) / r.width - 0.5) * 0.6, 0];
    if (STILL) { G.st.tilt = [...G.st.tiltT]; G.draw(); }
  });
  card.addEventListener('pointerenter', () => G.hover(true));
  card.addEventListener('pointerleave', () => { G.st.tiltT = [0, 0]; G.hover(false); if (STILL) { G.st.tilt = [0, 0]; G.draw(); } });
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

// Timeline: the line of light walks along to "Today"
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

/* ------------------------------------------------------------------ */
/* The end: the same horizon. The glass comes closer, the light comes up */
/* ------------------------------------------------------------------ */
const end = document.querySelector('.end');
const dawn = () => clamp(1 - end.getBoundingClientRect().top / (innerHeight * 0.9), 0, 1);
const endPlace = ({ w, h, dawn: d }) => {
  const narrow = w < 700;
  const Z = snap(narrow ? 11 : 8.4, SP), b = 0.85;
  const X = snap((narrow ? 0 : 0.17 * w / h) * Z, SP);
  return { hz: narrow ? 0.76 : 0.7, ch: 0.5, sp: SP, b, c: [X, b * Math.sqrt(3), Z], corner: true, yaw: 1.1, lanes: 9, core: 1 + 0.6 * d };
};
let E = null;
try { E = makeGlass(document.getElementById('scene-end'), { mode: 0, still: STILL, phone: PHONE, t0: 61, dawn: STILL ? 1 : dawn(), dawnFn: dawn, place: endPlace }); } catch (e) { console.warn(e); }
if (E && STILL) { E.st.dawn = 1; E.draw(); }
if (E && !PHONE) {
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
