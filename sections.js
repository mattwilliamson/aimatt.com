// 154 · Favorites by section. Small 2D canvases, one per section, each borrowing
// the idea (not the code) of one of Matt's favorites:
//   pulseViz  · 20 signal       a voice on a call, as a spectrum line over a waterfall
//   relayViz  · 67 relay        a call routed hop to hop through ~180 services
//   trail     · 92 long exposure a single light trail drawn along the timeline
//   beam      · 34 prism stack  a faint beam refracting down through the layers
//   traces    · 38 circuit      faint copper traces behind the build tiles
// All of it is decoration: no numbers, no axes, no readouts. Every one pauses off-screen
// and when the tab is hidden, and draws one complete still for reduced motion / ?still.

const STEEL = [134, 166, 207], TEAL = [114, 181, 170], BRASS = [200, 164, 110], COPPER = [232, 149, 90], CREAM = [243, 232, 214];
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
/* Pulse · after 20 signal: a voice, drawn as a spectrum over a waterfall */
/* ------------------------------------------------------------------ */
export function pulseViz(canvas, { still, phone }) {
  const S = surface(canvas, phone ? 1.5 : 2);
  const BINS = 160;
  const wf = document.createElement('canvas');
  const wctx = wf.getContext('2d');
  const row = wctx.createImageData(BINS, 1);
  const spec = new Float32Array(BINS), smooth = new Float32Array(BINS);
  let t = 11.3, acc = 0;
  const TOP = 0.30, MID = 0.52; // spectrum band from TOP to MID, waterfall below

  const rows = () => Math.max(40, Math.round(S.h * (1 - MID) / 2.2));
  const sizeWf = () => { const n = rows(); if (wf.height !== n) { wf.width = BINS; wf.height = n; } };
  sizeWf();

  // a made-up voice: a harmonic comb under three moving formants, gated into syllables
  const voice = (t) => {
    const syl = Math.max(0, Math.sin(t * 3.1 + Math.sin(t * 0.9) * 1.6));
    const phrase = 0.5 + 0.5 * Math.sin(t * 0.37 + 1.2);
    const amp = Math.pow(syl, 0.7) * (phrase > 0.18 ? 1 : phrase / 0.18);
    const f0 = 0.032 + 0.006 * Math.sin(t * 0.8) + 0.003 * Math.sin(t * 2.3);
    const F = [0.09 + 0.04 * Math.sin(t * 1.7), 0.24 + 0.08 * Math.sin(t * 1.1 + 2), 0.46 + 0.05 * Math.sin(t * 0.7 + 4)];
    for (let i = 0; i < BINS; i++) {
      const x = Math.pow((i + 0.5) / BINS, 1.6) * 0.9;
      let env = 0;
      for (let k = 0; k < 3; k++) env += Math.exp(-Math.pow((x - F[k]) / (0.035 + k * 0.02), 2)) * (1 - k * 0.28);
      env *= Math.exp(-x * 1.6);
      const h = (x / f0) % 1;
      const comb = Math.pow(0.5 + 0.5 * Math.cos(h * Math.PI * 2), 6);
      const noise = 0.05 + 0.04 * Math.random();
      spec[i] = clamp(noise + amp * env * (0.25 + 0.75 * comb) * 1.25, 0, 1);
    }
  };
  // dark -> warm umber -> brass -> cream, muted, to sit with the warm cards around it
  const DARK = [8, 8, 7], UMBER = mixc(DARK, BRASS, 0.42);
  const cmap = (v) => {
    v = clamp(v, 0, 1);
    return v < 0.4 ? mixc(DARK, UMBER, v / 0.4) : v < 0.75 ? mixc(UMBER, BRASS, (v - 0.4) / 0.35) : mixc(BRASS, CREAM, (v - 0.75) / 0.25 * 0.6);
  };
  const pushRow = () => {
    voice(t);
    for (let i = 0; i < BINS; i++) {
      smooth[i] += (spec[i] - smooth[i]) * 0.35;
      const c = cmap(spec[i] * 0.95);
      const k = i * 4; row.data[k] = c[0]; row.data[k + 1] = c[1]; row.data[k + 2] = c[2]; row.data[k + 3] = 255;
    }
    wctx.drawImage(wf, 0, 1);
    wctx.putImageData(row, 0, 0);
  };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070706'; ctx.fillRect(0, 0, w, h);
    const x0 = w * 0.06, x1 = w * 0.94, sw = x1 - x0;
    // the waterfall, faded at its edges and toward the bottom
    const y0 = h * MID + 6;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(wf, x0, y0, sw, h - y0);
    ctx.restore();
    let g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, 'rgba(7,7,6,0)'); g.addColorStop(1, 'rgba(7,7,6,0.92)');
    ctx.fillStyle = g; ctx.fillRect(x0, y0, sw, h - y0);
    g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(7,7,6,1)'); g.addColorStop(0.12, 'rgba(7,7,6,0)'); g.addColorStop(0.88, 'rgba(7,7,6,0)'); g.addColorStop(1, 'rgba(7,7,6,1)');
    ctx.fillStyle = g; ctx.fillRect(x0 - 1, y0, sw + 2, h - y0);
    // the spectrum line above it
    const base = h * MID, top = h * TOP;
    const pts = [];
    for (let i = 0; i < BINS; i++) {
      const x = x0 + (i + 0.5) / BINS * sw;
      const edge = Math.min(1, Math.min(i, BINS - 1 - i) / 14);
      pts.push([x, base - smooth[i] * (base - top) * edge]);
    }
    ctx.beginPath(); ctx.moveTo(pts[0][0], base);
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.lineTo(pts[pts.length - 1][0], base); ctx.closePath();
    g = ctx.createLinearGradient(0, top, 0, base);
    g.addColorStop(0, rgba(BRASS, 0.12)); g.addColorStop(1, rgba(BRASS, 0.01));
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineJoin = 'round';
    ctx.shadowColor = rgba(BRASS, 0.35); ctx.shadowBlur = 6;
    ctx.strokeStyle = rgba(mixc(BRASS, CREAM, 0.5), 0.6); ctx.lineWidth = 1.1; ctx.stroke();
    ctx.shadowBlur = 0;
    // a hairline under the spectrum, like a quiet horizon
    g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, rgba(CREAM, 0)); g.addColorStop(0.5, rgba(CREAM, 0.16)); g.addColorStop(1, rgba(CREAM, 0));
    ctx.fillStyle = g; ctx.fillRect(x0, base + 2, sw, 1);
  };

  // fill the waterfall up front, so the first frame (and the still) is complete
  for (let i = 0; i < rows(); i++) { t += 1 / 24; pushRow(); }
  draw();
  new ResizeObserver(() => { S.fit(); sizeWf(); draw(); }).observe(canvas);
  loop(canvas, still, (dt) => {
    t += dt; acc += dt;
    let n = 0; while (acc > 1 / 24 && n < 3) { acc -= 1 / 24; pushRow(); n++; }
    if (acc > 1 / 24) acc = 0;
    draw();
  });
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
    const k = Math.min(w, h * 1.6) * 1.15;
    return [w / 2 + x * f * k, h * 0.56 + y2 * f * k, f * 3.4];
  };
  const step = (dt) => {
    t += dt; yaw += dt * 0.035;
    spawn -= dt;
    if (spawn <= 0 && routes.length < 3) { newRoute(); spawn = 1.6 + R() * 1.4; }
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
    for (const [k, v] of elit) { const nv = v - dt * 0.45; if (nv <= 0) elit.delete(k); else elit.set(k, nv); }
    for (const n of nodes) n.lit = Math.max(0, n.lit - dt * 0.5);
  };
  const diamond = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
  const draw = () => {
    const { ctx, w, h } = S;
    ctx.fillStyle = '#070706'; ctx.fillRect(0, 0, w, h);
    const P = nodes.map((n) => proj(n.p, w, h));
    // every link, very faint
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = rgba(CREAM, 0.07);
    ctx.beginPath();
    for (const [i, j] of edges) { ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); }
    ctx.stroke();
    // the links a call has just used
    ctx.globalCompositeOperation = 'lighter';
    for (const [k, v] of elit) {
      const [i, j] = k.split('-').map(Number);
      ctx.strokeStyle = rgba(BRASS, 0.5 * v); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke();
    }
    // services: one point each
    nodes.forEach((n, i) => {
      const [x, y, f] = P[i];
      const a = 0.22 + 0.3 * clamp(f - 0.8, 0, 1);
      ctx.fillStyle = rgba(n.g === 1 ? mixc(CREAM, STEEL, 0.4) : CREAM, a);
      ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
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
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
      g.addColorStop(0, rgba(mixc(r.hue, CREAM, 0.5), 0.9)); g.addColorStop(0.3, rgba(r.hue, 0.35)); g.addColorStop(1, rgba(r.hue, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 10, y - 10, 20, 20);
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
    c: R() < 0.16 ? COPPER : R() < 0.3 ? BRASS : R() < 0.4 ? STEEL : CREAM, a: 0.16 + R() * 0.22,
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
  const BANDS = [STEEL, TEAL, BRASS, COPPER];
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
