// 154 · Favorites by section. Small 2D canvases, one per section, each borrowing
// the idea (not the code) of one of Matt's favorites:
//   pulseViz  · 149 live voice  a voice on a call; now and then a stretch gets a quiet flag
//   relayViz  · 67 relay        a call routed hop to hop through ~180 services
//   trail     · 92 long exposure a single light trail drawn along the timeline
//   beam      · 34 prism stack  a faint beam refracting down through the layers
//   traces    · 38 circuit      faint copper traces behind the build tiles
// All of it is decoration: no numbers, no axes, no readouts. Every one pauses off-screen
// and when the tab is hidden, and draws one complete still for reduced motion / ?still.

const STEEL = [134, 166, 207], TEAL = [114, 181, 170], BRASS = [200, 164, 110], COPPER = [232, 149, 90], CREAM = [243, 232, 214];
// the flag color in the Pulse card: what marks a flagged stretch
const FLAG = [214, 98, 62];  // rust: a warm alert that belongs to the page
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// A canvas that tracks its CSS size, with DPR capped at 2.
function surface(canvas, cap = 2) {
  const ctx = canvas.getContext('2d');
  const s = { ctx, w: 1, h: 1, dpr: Math.min(devicePixelRatio || 1, cap) };
  s.fit = () => {
    const r = canvas.getBoundingClientRect();
    s.w = Math.max(1, r.width); s.h = Math.max(1, r.height);
    canvas.width = Math.round(s.w * s.dpr); canvas.height = Math.round(s.h * s.dpr);
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  };
  s.fit();
  return s;
}

// rAF loop that runs only while the element is on screen and the tab is visible.
function loop(el, still, tick) {
  let raf = 0, vis = false, last = 0;
  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    tick(dt);
    if (vis && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const go = () => { if (still) return; if (vis && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; go(); }, { rootMargin: '60px' }).observe(el);
  document.addEventListener('visibilitychange', go);
}

/* ------------------------------------------------------------------ */
/* Pulse · after 149 live voice: a voice on a call, and now and then a */
/* short stretch of it gets a quiet steel-blue flag. No label, no score. */
/* ------------------------------------------------------------------ */
function makeSpeech(seed, t0) {
  const R = rng(seed);
  const syl = [];
  let end = t0;
  const phrase = () => {
    const words = 2 + Math.floor(R() * 6);
    for (let w = 0; w < words; w++) {
      const n = 1 + Math.floor(Math.pow(R(), 1.6) * 3.2);
      const stress = Math.floor(R() * n);
      for (let i = 0; i < n; i++) {
        const d = 0.11 + R() * 0.17 + (i === stress ? 0.06 : 0);
        const a = (i === stress ? 0.75 + R() * 0.25 : 0.32 + R() * 0.38) * (w === words - 1 ? 0.8 : 1);
        syl.push({ s: end, e: end + d, a, f: 21 + R() * 9, f2: 47 + R() * 14, ph: R() * 6.28, sk: 0.45 + R() * 0.4 });
        end += d + 0.012 + R() * 0.04;
      }
      end += 0.05 + R() * 0.16;
    }
    end += 0.45 + R() * 1.3;
  };
  return {
    ensure(t) { while (end < t) phrase(); },
    prune(t) { while (syl.length > 1 && syl[0].e < t) syl.shift(); },
    at(t, hint) {
      let i = hint.i;
      while (i < syl.length - 1 && syl[i].e < t) i++;
      while (i > 0 && syl[i].s > t) i--;
      hint.i = i;
      const y = syl[i];
      if (!y || t < y.s || t > y.e) return 0;
      const u = (t - y.s) / (y.e - y.s);
      const uu = u < y.sk ? 0.5 * u / y.sk : 0.5 + 0.5 * (u - y.sk) / (1 - y.sk);
      const env = Math.pow(Math.sin(Math.PI * uu), 1.4) * y.a * (0.86 + 0.14 * Math.sin(u * 9 + y.ph));
      const k = t - y.s;
      return env * (0.72 * Math.sin(6.2832 * y.f * k + y.ph) + 0.28 * Math.sin(6.2832 * y.f2 * k + y.ph * 2));
    },
    // the word that holds time t, widened to a short stretch
    stretch(t) {
      const i = syl.findIndex((y) => y.e >= t);
      if (i < 0) return null;
      let a = i, b = i;
      while (a > 0 && syl[a].s - syl[a - 1].e < 0.09) a--;
      while (b < syl.length - 1 && syl[b + 1].s - syl[b].e < 0.09) b++;
      if (b - a < 2 && b < syl.length - 1 && syl[b + 1].s - syl[b].e < 0.3) { b++; while (b < syl.length - 1 && syl[b + 1].s - syl[b].e < 0.09) b++; }
      return [syl[a].s - 0.03, syl[b].e + 0.03];
    },
  };
}

export function pulseViz(canvas, { still, phone }) {
  const S = surface(canvas, phone ? 1.5 : 2);
  const TS = 0.34;                       // speech time runs slower than the clock, so syllables read as shapes
  let t = 40;
  const sp = makeSpeech(7, t - 60);
  const flags = [];                      // synthetic stretches: [t0, t1] in speech time
  let nextFlag = t;
  const MIDY = 0.5, SCAN = 0.56;         // the scan line, as a fraction of the width
  const v = () => S.w / (phone ? 3.4 : 4.2);   // px per speech-second: ~4 s of speech across the card
  const amp = () => Math.min(S.h * 0.22, phone ? 30 : 42);
  const LAB = 'SYNTHETIC';

  const draw = () => {
    const { ctx, w, h } = S;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070706'; ctx.fillRect(0, 0, w, h);
    const y0 = h * MIDY, V = v(), A = amp(), sx = Math.round(w * SCAN) + 0.5;

    // the scan line: sound left of it hasn't been heard yet, sound right of it has
    let g = ctx.createLinearGradient(0, h * 0.12, 0, h * 0.88);
    g.addColorStop(0, rgba(FLAG, 0)); g.addColorStop(0.5, rgba(FLAG, 0.38)); g.addColorStop(1, rgba(FLAG, 0));
    ctx.fillStyle = g; ctx.fillRect(sx - 0.5, h * 0.12, 1, h * 0.76);
    g = ctx.createRadialGradient(sx, y0, 0, sx, y0, 34);
    g.addColorStop(0, rgba(FLAG, 0.22)); g.addColorStop(1, rgba(FLAG, 0));
    ctx.fillStyle = g; ctx.fillRect(sx - 34, y0 - 34, 68, 68);
    // a hairline the voice rides on
    g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, rgba(CREAM, 0)); g.addColorStop(0.5, rgba(CREAM, 0.1)); g.addColorStop(1, rgba(CREAM, 0));
    ctx.fillStyle = g; ctx.fillRect(0, Math.round(y0), w, 1);

    sp.ensure(t + 1); sp.prune(t - w / V - 2);
    const hint = { i: 0 };
    const path = new Path2D();
    const step = phone ? 1 : 0.75;
    let first = true;
    for (let x = w + 2; x >= -2; x -= step) {   // newest sound enters on the left and travels right
      const y = y0 - A * sp.at(t - x / V, hint);
      if (first) { path.moveTo(x, y); first = false; } else path.lineTo(x, y);
    }
    // the parts of each flagged stretch that have crossed the scan line
    const lit = [];
    for (const f of flags) {
      const x0 = (t - f[1]) * V, x1 = (t - f[0]) * V;
      if (x1 > sx) lit.push({ x0, x1, a: Math.max(0, sx > x0 ? sx : x0), full: x0 >= sx });
    }
    const warm = mixc(BRASS, CREAM, 0.45);
    const stroke = (col, edgeFade, k) => {
      const gg = ctx.createLinearGradient(0, 0, w, 0);
      gg.addColorStop(0, rgba(col, 0)); gg.addColorStop(0.08, rgba(col, 1)); gg.addColorStop(0.93, rgba(col, 1)); gg.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = edgeFade ? gg : rgba(col, 1);
      ctx.globalAlpha = 0.1 * k; ctx.lineWidth = 8; ctx.stroke(path);
      ctx.globalAlpha = 0.24 * k; ctx.lineWidth = 2.8; ctx.stroke(path);
      ctx.globalAlpha = 0.92 * k; ctx.lineWidth = 1.15; ctx.stroke(path);
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    // not yet heard: dimmer
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, sx, h); ctx.clip(); stroke(warm, true, 0.5); ctx.restore();
    // heard and real: full brass
    ctx.save(); ctx.beginPath(); ctx.rect(sx, 0, w - sx, h);
    for (const L of lit) ctx.rect(L.x1, 0, -(L.x1 - L.a), h);
    ctx.clip('evenodd'); stroke(BRASS, true, 1); ctx.restore();
    // heard and flagged: steel blue, brighter
    for (const L of lit) {
      const fade = clamp((w - L.x0) / (w * 0.12), 0, 1);
      ctx.save(); ctx.beginPath(); ctx.rect(L.a, 0, L.x1 - L.a, h); ctx.clip();
      stroke(mixc(FLAG, CREAM, 0.15), false, 1.15 * fade); ctx.restore();
      // bracket under the stretch, drawn as it crosses the line
      const yb = y0 + A + (phone ? 8 : 12), tk = phone ? 4 : 6;
      ctx.strokeStyle = rgba(FLAG, 1);
      ctx.beginPath();
      if (L.full) ctx.moveTo(L.x0, yb - tk), ctx.lineTo(L.x0, yb); else ctx.moveTo(L.a, yb);
      ctx.lineTo(L.x1, yb); ctx.lineTo(L.x1, yb - tk);
      ctx.globalAlpha = 0.9 * fade; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.globalAlpha = 0.25 * fade; ctx.lineWidth = 4; ctx.stroke();
      // the tag, once the whole stretch is through
      const ta = clamp(((L.a === L.x0 ? L.x0 - sx : 0)) / 24, 0, 1) * fade;
      if (ta > 0.01) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = ta;
        ctx.font = `500 ${phone ? 9 : 10}px "Geist Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillStyle = rgba(mixc(FLAG, CREAM, 0.25), 1);
        ctx.fillText(LAB.split('').join(String.fromCharCode(8202)), (L.x0 + L.x1) / 2, yb + 6);
        ctx.globalCompositeOperation = 'lighter';
      }
    }
    ctx.restore();
  };

  const maybeFlag = (force) => {
    for (let i = flags.length - 1; i >= 0; i--) if ((t - flags[i][1]) * v() > S.w + 20) flags.splice(i, 1);
    if (!force && t < nextFlag) return;
    // pick a word still on its way to the scan line
    const s = sp.stretch(t - (S.w * (force ? 0.72 : 0.06)) / v());
    if (s && !flags.some((f) => f[1] > s[0] - 0.4 && f[0] < s[1] + 0.4)) flags.push(s);
    nextFlag = t + (6 + Math.random() * 3) * TS;
  };

  if (still) { sp.ensure(t + 1); maybeFlag(true); }
  draw();
  new ResizeObserver(() => { S.fit(); draw(); }).observe(canvas);
  loop(canvas, still, (dt) => { t += dt * TS; maybeFlag(false); draw(); });
}

/* ------------------------------------------------------------------ */
/* TelAPI · after 67 relay: a call routed hop to hop through ~180 services */
/* ------------------------------------------------------------------ */
export function relayViz(canvas, { still, phone }) {
  const S = surface(canvas, phone ? 1.5 : 2);
  const R = rng(180);
  const N = 180;
  // three regions (geo-redundant), each a loose cloud of services
  const centers = [[-1.05, 0.05, 0.1], [0.05, -0.08, -0.15], [1.05, 0.06, 0.12]];
  const nodes = [];
  for (let i = 0; i < N; i++) {
    const c = centers[i % 3];
    const u = R() * 2 - 1, a = R() * Math.PI * 2, r = 0.42 * Math.cbrt(R());
    const s = Math.sqrt(1 - u * u);
    nodes.push({ p: [c[0] + Math.cos(a) * s * r * 1.1, c[1] + u * r * 0.8, c[2] + Math.sin(a) * s * r], g: i % 3, nb: [], lit: 0 });
  }
  const d2 = (a, b) => (a.p[0] - b.p[0]) ** 2 + (a.p[1] - b.p[1]) ** 2 + (a.p[2] - b.p[2]) ** 2;
  const edges = [], has = new Set();
  const link = (i, j) => { const k = i < j ? `${i}-${j}` : `${j}-${i}`; if (has.has(k) || i === j) return; has.add(k); edges.push([i, j]); nodes[i].nb.push(j); nodes[j].nb.push(i); };
  nodes.forEach((n, i) => {
    const near = nodes.map((m, j) => [j, m.g === n.g ? d2(n, m) : 9]).sort((a, b) => a[1] - b[1]).slice(1, 3);
    near.forEach(([j]) => link(i, j));
  });
  // a few links between regions
  for (let k = 0; k < 10; k++) {
    const a = Math.floor(R() * N), g2 = (nodes[a].g + 1 + (R() < 0.5 ? 1 : 0)) % 3;
    let best = -1, bd = 9;
    nodes.forEach((m, j) => { if (m.g === g2) { const d = d2(nodes[a], m); if (d < bd) { bd = d; best = j; } } });
    if (best >= 0) link(a, best);
  }
  const elit = new Map(); // edge key -> glow
  const ekey = (i, j) => (i < j ? `${i}-${j}` : `${j}-${i}`);

  // a route: a short walk from region to region, 4 to 7 hops
  const routes = [];
  const newRoute = () => {
    let cur = Math.floor(R() * N); const path = [cur]; const seen = new Set(path);
    const hops = 4 + Math.floor(R() * 4);
    for (let h = 0; h < hops; h++) {
      const opts = nodes[cur].nb.filter((j) => !seen.has(j));
      if (!opts.length) break;
      // prefer links that cross regions, so the call visibly travels
      opts.sort((a, b) => (nodes[b].g !== nodes[cur].g) - (nodes[a].g !== nodes[cur].g) || R() - 0.5);
      cur = R() < 0.55 ? opts[0] : opts[Math.floor(R() * opts.length)];
      path.push(cur); seen.add(cur);
    }
    routes.push({ path, s: 0, hue: R() < 0.5 ? BRASS : COPPER });
  };

  let yaw = 0.4, t = 0, spawn = 0.4;
  const proj = (p, w, h) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const x = p[0] * c + p[2] * s, z = -p[0] * s + p[2] * c, y = p[1];
    const tilt = 0.32, cy = Math.cos(tilt), sy = Math.sin(tilt);
    const y2 = y * cy - z * sy, z2 = y * sy + z * cy;
    const f = 1 / (3.4 + z2);
    const k = Math.min(w, h * 1.6) * 1.5;
    return [w / 2 + x * f * k, h * 0.5 + y2 * f * k, f * 3.4];
  };
  const step = (dt) => {
    t += dt; yaw += dt * 0.035;
    spawn -= dt;
    if (spawn <= 0 && routes.length < 6) { newRoute(); spawn = 0.45 + R() * 0.5; }
    for (const r of routes) {
      r.s += dt * 1.9; // hops per second
      const k = Math.floor(r.s);
      if (k < r.path.length - 1) {
        const key = ekey(r.path[k], r.path[k + 1]);
        elit.set(key, Math.max(elit.get(key) || 0, 1));
        nodes[r.path[k]].lit = 1;
      } else nodes[r.path[r.path.length - 1]].lit = 1;
    }
    for (let i = routes.length - 1; i >= 0; i--) if (routes[i].s > routes[i].path.length + 0.5) routes.splice(i, 1);
    for (const [k, v] of elit) { const nv = v - dt * 0.3; if (nv <= 0) elit.delete(k); else elit.set(k, nv); }
    for (const n of nodes) n.lit = Math.max(0, n.lit - dt * 0.5);
  };
  const diamond = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.fillStyle = '#070706'; ctx.fillRect(0, 0, w, h);
    const P = nodes.map((n) => proj(n.p, w, h));
    // three regions, each a faint pool of light
    ctx.globalCompositeOperation = 'lighter';
    for (const c of centers) {
      const [cx, cy, cf] = proj(c, w, h), rr = Math.min(w, h) * 0.36 * cf;
      const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      gg.addColorStop(0, rgba(BRASS, 0.07)); gg.addColorStop(1, rgba(BRASS, 0));
      ctx.fillStyle = gg; ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // every link, very faint
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = rgba(CREAM, 0.12);
    ctx.beginPath();
    for (const [i, j] of edges) { ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); }
    ctx.stroke();
    // the links a call has just used
    ctx.globalCompositeOperation = 'lighter';
    for (const [k, v] of elit) {
      const [i, j] = k.split('-').map(Number);
      ctx.strokeStyle = rgba(mixc(BRASS, CREAM, 0.25), 0.8 * v); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke();
    }
    // services: one point each
    nodes.forEach((n, i) => {
      const [x, y, f] = P[i];
      const a = 0.38 + 0.4 * clamp(f - 0.8, 0, 1);
      ctx.fillStyle = rgba(n.g === 1 ? mixc(CREAM, BRASS, 0.4) : CREAM, a);
      ctx.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
      if (n.lit > 0.02) {
        ctx.strokeStyle = rgba(mixc(BRASS, CREAM, 0.3), 0.7 * n.lit); ctx.lineWidth = 0.9;
        diamond(ctx, x, y, 3 + 2 * f); ctx.stroke();
      }
    });
    // the calls themselves
    for (const r of routes) {
      const k = Math.floor(r.s), f = r.s - k;
      if (k >= r.path.length - 1) continue;
      const a = P[r.path[k]], b = P[r.path[k + 1]];
      const e = f * f * (3 - 2 * f);
      const x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 14);
      g.addColorStop(0, rgba(mixc(r.hue, CREAM, 0.5), 0.9)); g.addColorStop(0.3, rgba(r.hue, 0.35)); g.addColorStop(1, rgba(r.hue, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 14, y - 14, 28, 28);
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  if (still) {
    // a still with two calls mid-route
    newRoute(); newRoute(); routes[1].s = -1.4;
    for (let i = 0; i < 160; i++) step(1 / 60);
  } else for (let i = 0; i < 90; i++) step(1 / 60);
  draw();
  new ResizeObserver(() => { S.fit(); draw(); }).observe(canvas);
  loop(canvas, still, (dt) => { step(dt); draw(); });
}

/* ------------------------------------------------------------------ */
/* Early · after 92 long exposure: one light trail along the timeline   */
/* ------------------------------------------------------------------ */
export function trail(tl, { still }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'tl__trail'; canvas.setAttribute('aria-hidden', 'true');
  tl.prepend(canvas);
  const S = surface(canvas);
  const lis = [...tl.children].filter((el) => el.tagName === 'LI');
  const R = rng(92);
  const STR = 34;
  const strands = Array.from({ length: STR }, () => ({
    o: (R() * 2 - 1), f: 0.006 + R() * 0.012, ph: R() * 6.28, w: 0.35 + R() * 0.5,
    c: R() < 0.16 ? COPPER : R() < 0.3 ? BRASS : R() < 0.4 ? CREAM : CREAM, a: 0.16 + R() * 0.22,
  }));
  let vertical = false, len = 1, marks = [], prog = still ? 1 : 0, shown = -1;
  const measure = () => {
    vertical = getComputedStyle(tl).gridTemplateColumns.split(' ').length < 2;
    S.fit();
    const tr = tl.getBoundingClientRect();
    len = vertical ? S.h : S.w;
    marks = lis.map((li) => { const r = li.getBoundingClientRect(); return vertical ? r.top - tr.top + 9.5 : r.left - tr.left + 3.5; });
  };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const mid = vertical ? w / 2 : h / 2;
    if (vertical) { ctx.translate(mid, 0); ctx.rotate(Math.PI / 2); } else ctx.translate(0, mid);
    const end = marks[marks.length - 1];
    const head = prog * end;
    if (head < 1) return;
    // the spread pinches to nothing at each milestone and opens between them
    const spread = (x) => {
      let k = 0; while (k < marks.length - 1 && marks[k + 1] < x) k++;
      if (x < marks[0]) return 0;
      const a = marks[k], b = marks[Math.min(k + 1, marks.length - 1)];
      const u = b > a ? (x - a) / (b - a) : 0;
      return Math.sin(Math.PI * clamp(u, 0, 1)) * Math.min(13, (b - a) * 0.08);
    };
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const s of strands) {
      const g = ctx.createLinearGradient(0, 0, head, 0);
      g.addColorStop(0, rgba(s.c, 0)); g.addColorStop(Math.min(0.25, 60 / head), rgba(s.c, s.a * 0.55)); g.addColorStop(1, rgba(s.c, s.a));
      ctx.strokeStyle = g; ctx.lineWidth = s.w;
      ctx.beginPath();
      for (let x = 0; x <= head; x += 4) {
        const y = spread(x) * (s.o * 0.75 + 0.4 * Math.sin(x * s.f + s.ph));
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // a soft glow where the trail has got to
    const gr = ctx.createRadialGradient(head, 0, 0, head, 0, 26);
    gr.addColorStop(0, rgba(mixc(BRASS, CREAM, 0.5), 0.5)); gr.addColorStop(1, rgba(BRASS, 0));
    ctx.fillStyle = gr; ctx.fillRect(head - 26, -26, 52, 52);
    ctx.globalCompositeOperation = 'source-over';
  };
  const update = () => {
    if (!still) {
      const r = tl.getBoundingClientRect();
      prog = clamp((innerHeight * 0.9 - r.top) / (innerHeight * (vertical ? 0.95 : 0.55)), 0, 1);
    }
    const head = prog * marks[marks.length - 1];
    const n = marks.filter((m) => m <= head + 1).length;
    if (n !== shown) { shown = n; lis.forEach((li, i) => li.classList.toggle('is-lit', i < n)); }
    draw();
  };
  measure(); update();
  new ResizeObserver(() => { measure(); update(); }).observe(tl);
  if (!still) addEventListener('scroll', update, { passive: true });
}

/* ------------------------------------------------------------------ */
/* Range · after 34 prism stack: a beam refracting down through layers  */
/* ------------------------------------------------------------------ */
export function beam(stack, { still }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stack__beam'; canvas.setAttribute('aria-hidden', 'true');
  stack.prepend(canvas);
  const S = surface(canvas);
  const rows = [...stack.children].filter((el) => el.tagName === 'LI');
  const BANDS = [BRASS, COPPER, CREAM, BRASS];
  let B = [], prog = still ? 1 : 0;
  // the beam passes through the gap between each row's label and its note
  const measure = () => {
    S.fit();
    const sr = stack.getBoundingClientRect();
    const mids = rows.map((li) => {
      const l = li.children[0].getBoundingClientRect(), d = li.children[1].getBoundingClientRect();
      return { x: (l.right + d.left) / 2 - sr.left, top: li.getBoundingClientRect().top - sr.top, bot: li.getBoundingClientRect().bottom - sr.top };
    });
    B = [{ x: mids[0].x, y: 0 }];
    for (let k = 0; k < mids.length - 1; k++) B.push({ x: (mids[k].x + mids[k + 1].x) / 2, y: mids[k].bot });
    B.push({ x: mids[mids.length - 1].x, y: mids[mids.length - 1].bot });
  };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.clearRect(0, 0, w, h);
    const headY = prog * h;
    if (headY < 2) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const n = B.length - 1;
    // white at the top, splitting into the four accents as it goes deeper
    for (let j = 0; j < BANDS.length; j++) {
      const off = j - (BANDS.length - 1) / 2;
      ctx.beginPath();
      let started = false;
      for (let k = 0; k <= n; k++) {
        const p = B[k];
        const spread = (k / n) * 5.5;
        const x = p.x + off * spread * (1 + 0.15 * (k % 2));
        let y = p.y;
        if (y > headY) {
          const q = B[k - 1];
          const u = (headY - q.y) / Math.max(1, p.y - q.y);
          const qx = q.x + off * ((k - 1) / n) * 5.5 * (1 + 0.15 * ((k - 1) % 2));
          if (started) ctx.lineTo(qx + (x - qx) * u, headY);
          break;
        }
        started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
      }
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, rgba(CREAM, 0.0)); g.addColorStop(0.08, rgba(CREAM, 0.16)); g.addColorStop(0.45, rgba(mixc(CREAM, BANDS[j], 0.7), 0.22)); g.addColorStop(1, rgba(BANDS[j], 0.26));
      ctx.strokeStyle = g; ctx.lineWidth = 1;
      ctx.stroke();
    }
    // a faint point where the beam bends at each layer
    for (let k = 1; k < n; k++) {
      const p = B[k]; if (p.y > headY) break;
      const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 7);
      gr.addColorStop(0, rgba(CREAM, 0.18)); gr.addColorStop(1, rgba(CREAM, 0));
      ctx.fillStyle = gr; ctx.fillRect(p.x - 7, p.y - 7, 14, 14);
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  const update = () => {
    if (!still) {
      const r = stack.getBoundingClientRect();
      prog = clamp((innerHeight * 0.62 - r.top) / r.height, 0, 1);
    }
    draw();
  };
  measure(); update();
  new ResizeObserver(() => { measure(); update(); }).observe(stack);
  document.fonts?.ready.then(() => { measure(); update(); });
  if (!still) addEventListener('scroll', update, { passive: true });
}

/* ------------------------------------------------------------------ */
/* Builds · after 38 circuit components: faint traces behind the tiles  */
/* ------------------------------------------------------------------ */
export function traces(section, list, { still }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hw__traces'; canvas.setAttribute('aria-hidden', 'true');
  section.prepend(canvas);
  const place = () => {
    canvas.style.top = `${list.offsetTop - 22}px`;
    canvas.style.height = `${list.offsetHeight + 90}px`;
  };
  place();
  const S = surface(canvas);
  let paths = [], pulses = [];
  const build = () => {
    const R = rng(38);
    const { w, h } = S;
    paths = [];
    const U = 8;
    const bus = (x, y, dir, width) => {
      // a centerline of straight runs joined by 45° bends
      const pts = [[x, y]];
      let a = dir;
      const runs = 2 + Math.floor(R() * 3);
      for (let r = 0; r < runs; r++) {
        const L = (6 + Math.floor(R() * 16)) * U * (r === 0 ? 1.4 : 1);
        x += Math.cos(a) * L; y += Math.sin(a) * L; pts.push([x, y]);
        if (r < runs - 1) {
          const turn = (R() < 0.5 ? 1 : -1) * Math.PI / 4;
          a += turn;
          const D = (2 + Math.floor(R() * 5)) * U;
          x += Math.cos(a) * D; y += Math.sin(a) * D; pts.push([x, y]);
          a += turn * (R() < 0.7 ? -1 : 1);
        }
      }
      for (let k = 0; k < width; k++) {
        const off = (k - (width - 1) / 2) * 7;
        const out = pts.map((p, i) => {
          const pa = pts[Math.max(0, i - 1)], pb = pts[Math.min(pts.length - 1, i + 1)];
          const n1 = i > 0 ? norm(pts[i - 1], p) : norm(p, pb), n2 = i < pts.length - 1 ? norm(p, pb) : n1;
          let mx = n1[0] + n2[0], my = n1[1] + n2[1]; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
          const s = off / Math.max(0.5, mx * n1[0] + my * n1[1]);
          return [p[0] + mx * s, p[1] + my * s];
        });
        let L = 0; for (let i = 1; i < out.length; i++) L += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
        paths.push({ pts: out, L, via: R() < 0.7, c: R() < 0.6 ? BRASS : COPPER });
      }
    };
    const norm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
    const count = Math.round(clamp(w / 90, 7, 16));
    for (let i = 0; i < count; i++) {
      const side = i % 4;
      const width = 1 + Math.floor(R() * 4);
      if (side === 0) bus(-10, (0.08 + R() * 0.84) * h, 0, width);
      else if (side === 1) bus(w + 10, (0.08 + R() * 0.84) * h, Math.PI, width);
      else if (side === 2) bus((0.05 + R() * 0.9) * w, -10, Math.PI / 2, width);
      else bus((0.05 + R() * 0.9) * w, h + 10, -Math.PI / 2, width);
    }
  };
  const at = (p, d) => {
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1], b = p.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l];
      d -= l;
    }
    return p.pts[p.pts.length - 1];
  };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    for (const p of paths) {
      ctx.strokeStyle = rgba(p.c, 0.075); ctx.lineWidth = 1.5;
      ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke();
      const e = p.pts[p.pts.length - 1];
      if (p.via) { ctx.strokeStyle = rgba(p.c, 0.16); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(e[0], e[1], 3.4, 0, Math.PI * 2); ctx.stroke(); }
      else { ctx.fillStyle = rgba(p.c, 0.12); ctx.fillRect(e[0] - 3, e[1] - 3, 6, 6); }
    }
    // now and then, a little current runs one trace
    ctx.globalCompositeOperation = 'lighter';
    for (const u of pulses) {
      const p = paths[u.i];
      for (let k = 0; k < 10; k++) {
        const d = u.d - k * 5; if (d < 0 || d > p.L) continue;
        const [x, y] = at(p, d);
        ctx.fillStyle = rgba(mixc(p.c, CREAM, 0.3), 0.32 * (1 - k / 10) * u.a);
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  let next = 0.8;
  const step = (dt) => {
    next -= dt;
    if (next < 0 && paths.length) { pulses.push({ i: Math.floor(Math.random() * paths.length), d: 0, a: 1 }); next = 2.6 + Math.random() * 2; }
    for (const u of pulses) u.d += dt * 110;
    pulses = pulses.filter((u) => u.d - 50 < paths[u.i].L);
  };
  build(); draw();
  new ResizeObserver(() => { place(); S.fit(); build(); draw(); }).observe(list);
  loop(canvas, still, (dt) => { step(dt); draw(); });
}
