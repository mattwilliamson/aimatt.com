// 150 · Call trails. The hero as a long-exposure photograph of calls:
// thin light trails stream in from the dark, pass through one bright point on
// the horizon (the real-time system) and fan back out. Each trail carries a
// faint voice ripple. Canvas 2D, no dependencies.
//   weights([k1, k2]): k1 brightens the point and its lanes, k2 isolates one
//   trail and lets its voice ripple show.

const COLORS = [ // steel blue, sea teal, brass, copper
  [134, 166, 207], [114, 181, 170], [200, 164, 110], [232, 149, 90],
];
const PICK = [0.36, 0.30, 0.20, 0.14];

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r) => { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 0.577; };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(4)})`;

export function makeTrails(canvas, opts) {
  const STILL = opts.still, PHONE = opts.phone;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const st = { t: 0, dev: STILL ? 1 : 0, w: [0, 0], wt: [0, 0], visible: true, raf: 0, last: 0 };
  let W = 0, H = 0, P = null, trails = [], base = null, lanes = null, sparks = [], iso = null;

  // ---------- geometry ----------
  // A trail: y as a function of x. Left of the point it eases in (x^p), right
  // of it it fans out. Ripple: a small "voice" wave riding on the trail.
  function build() {
    const r = rng(150);
    const n = PHONE ? 84 : 150;
    const { px, py } = P;
    const x0 = -0.06 * W, x1 = W * 1.05;
    trails = [];
    for (let i = 0; i < n; i++) {
      const side = r() < 0.42 ? -1 : 1;                  // a few more from below: the foreground
      const reach = side < 0 ? py * 1.15 : (H - py) * 1.5;
      const y0 = py + side * reach * (0.04 + 0.96 * Math.pow(r(), 0.85));
      const y1 = py + gauss(r) * H * (PHONE ? 0.13 : 0.17);
      const c = (() => { let u = r(), k = 0; while (k < 3 && u > PICK[k]) { u -= PICK[k]; k++; } return k; })();
      const bursts = [];
      for (let b = 0, nb = 3 + Math.floor(r() * 5); b < nb; b++) bursts.push([r(), 0.02 + r() * 0.05, 0.4 + r() * 0.6]);
      trails.push({
        y0, y1, wy: (r() - 0.5) * (PHONE ? 4 : 7), p: 1.5 + r() * 1.1, q: 1.25 + r() * 0.8,
        c: COLORS[c], a: 0.10 + r() * 0.16, lam: (PHONE ? 7 : 9) + r() * 6, ph: r() * 6.283, bursts,
        x0, x1,
      });
    }
    // The one call k=2 isolates: comes up from the lower left (under the
    // sentence), through the point, out to the right.
    iso = {
      y0: py + (H - py) * 1.25, y1: py - H * 0.06, wy: 0, p: 1.9, q: 1.5, c: COLORS[1], a: 0.5,
      lam: PHONE ? 13 : 17, ph: 0, x0, x1, bursts: [[0.08, 0.018, 0.9], [0.13, 0.012, 0.55], [0.22, 0.022, 1], [0.36, 0.015, 0.7], [0.42, 0.02, 0.95], [0.55, 0.012, 0.5], [0.63, 0.025, 0.85], [0.78, 0.016, 0.75], [0.84, 0.012, 0.5], [0.93, 0.02, 0.8]],
    };
    // sparks: headlights moving slowly along trails
    const ns = PHONE ? 30 : 64;
    sparks = [];
    for (let i = 0; i < ns; i++) sparks.push({ tr: Math.floor(r() * n), s: r(), v: 0.05 + r() * 0.05, len: 0.05 + r() * 0.07 });
  }

  const env = (T, u, shift) => {
    let e = T === iso ? 0.06 : 0;
    for (const [m, w, a] of T.bursts) { const d = ((u - m - shift) % 1 + 1.5) % 1 - 0.5; e += a * Math.exp(-(d * d) / (2 * w * w)); }
    return Math.min(1, e);
  };
  // point on trail T at x (CSS px), with ripple amplitude A and travel phase
  function yAt(T, x, A, shift = 0, tph = 0) {
    const { px, py } = P;
    let y;
    if (x <= px) { const u = (px - x) / (px - T.x0); y = py + T.wy + (T.y0 - py - T.wy) * Math.pow(u, T.p); }
    else { const u = (x - px) / (T.x1 - px); y = py + T.wy + (T.y1 - py - T.wy) * Math.pow(u, T.q); }
    if (A) {
      const u = (x - T.x0) / (T.x1 - T.x0);
      // the ripple narrows as the call passes through the point, then opens again
      const pinch = 0.35 + 0.65 * Math.min(1, Math.abs(x - px) / (W * 0.12));
      const ph = (x / T.lam) * 6.283 - tph + T.ph;
      y += A * pinch * env(T, u, shift) * (0.72 * Math.sin(ph) + 0.28 * Math.sin(ph * 2.37 + 1.3 * Math.sin(u * 9 + T.ph)));
    }
    return y;
  }
  const STEP = 2;

  function strokeTrail(g, T, A, width, alpha, opt = {}) {
    const { shift = 0, tph = 0, from = T.x0, to = T.x1 } = opt;
    g.beginPath();
    for (let x = from, first = true; x <= to; x += STEP) { const y = yAt(T, x, A, shift, tph); if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); }
    g.lineWidth = width; g.strokeStyle = rgba(T.c, alpha); g.stroke();
  }

  function layer() { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; return [c, g]; }

  // edge falloff: trails come out of the dark and go back into it
  const edgeA = (x) => { const u = x / W; return Math.min(1, Math.max(0, (u + 0.04) / 0.3)) * Math.min(1, Math.max(0, (1.04 - u) / 0.22)); };

  // edge mask: the exposure comes out of the dark at both sides of the frame
  function maskEdges(g) {
    g.globalCompositeOperation = 'destination-in';
    const m = g.createLinearGradient(0, 0, W, 0);
    m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.26, 'rgba(0,0,0,1)'); m.addColorStop(0.82, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0.15)');
    g.fillStyle = m; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
  }
  function bake() {
    const t0 = performance.now();
    const rip = PHONE ? 0.8 : 1.1;
    // base exposure: every trail, a soft wide pass and a fine core
    let g; [base, g] = layer();
    for (const T of trails) { strokeTrail(g, T, rip, 3.2, T.a * 0.16); strokeTrail(g, T, rip, 0.85, T.a * 0.9); }
    maskEdges(g);
    // k=1: the same lanes, lit by their nearness to the point
    [lanes, g] = layer();
    for (const T of trails) { strokeTrail(g, T, rip, 2.6, T.a * 0.16); strokeTrail(g, T, rip, 0.9, T.a * 0.75); }
    g.globalCompositeOperation = 'destination-in';
    const R = W * (PHONE ? 0.42 : 0.34);
    const m = g.createRadialGradient(P.px, P.py, 0, P.px, P.py, R);
    m.addColorStop(0, 'rgba(0,0,0,0.55)'); m.addColorStop(0.12, 'rgba(0,0,0,0.8)'); m.addColorStop(0.4, 'rgba(0,0,0,0.4)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, W, H);
    if (/[?&]perf/.test(location.search)) console.log('bake ms', (performance.now() - t0).toFixed(1));
  }

  // ---------- frame ----------
  function draw() {
    if (!P) return;
    const dev = 1 - Math.pow(1 - st.dev, 3);
    const [k1, k2] = st.w;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#070706'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'lighter';
    const breathe = STILL ? 1 : 0.94 + 0.06 * Math.sin(st.t * 0.35);
    ctx.globalAlpha = dev * breathe * (1 - 0.5 * k2) * (0.9 + 0.1 * k1);
    ctx.drawImage(base, 0, 0);
    if (k1 > 0.005) { ctx.globalAlpha = dev * k1 * 0.7 * (1 - 0.6 * k2); ctx.drawImage(lanes, 0, 0); }
    ctx.globalAlpha = 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.lineCap = 'round';

    // headlights: short streaks crossing the frame slowly
    for (const S of sparks) {
      const T = trails[S.tr];
      const span = T.x1 - T.x0, head = T.x0 + S.s * span, tail = head - S.len * span;
      const e = edgeA(head); if (e < 0.02) continue;
      const seg = 6, a0 = 0.22 * dev * e * (1 - 0.55 * k2) * (1 + 0.6 * k1);
      for (let j = 0; j < seg; j++) {
        const xa = tail + (head - tail) * (j / seg), xb = tail + (head - tail) * ((j + 1) / seg);
        ctx.beginPath(); ctx.moveTo(xa, yAt(T, xa, 0)); for (let x = xa + STEP; x < xb; x += STEP) ctx.lineTo(x, yAt(T, x, 0)); ctx.lineTo(xb, yAt(T, xb, 0));
        ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(T.c, a0 * Math.pow((j + 1) / seg, 2)); ctx.stroke();
      }
    }

    // k=2: one call, and its voice
    if (k2 > 0.005) {
      const A = (PHONE ? 4.5 : 6.5) * k2, shift = st.t * 0.018, tph = st.t * 1.4;
      const a = dev * k2;
      const lg = ctx.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, rgba(iso.c, 0)); lg.addColorStop(0.3, rgba(iso.c, 0.5 * a)); lg.addColorStop(0.85, rgba(iso.c, 0.5 * a)); lg.addColorStop(1, rgba(iso.c, 0.1 * a));
      strokeTrail(ctx, iso, A, 5, 0.05 * a, { shift, tph });
      ctx.strokeStyle = lg; ctx.lineWidth = 1.1; ctx.stroke();
    }

    // the point: the real-time system every trail passes through
    const { px, py } = P;
    const pulse = STILL ? 1 : 0.9 + 0.1 * Math.sin(st.t * 0.9);
    const I = dev * (0.55 + 0.5 * k1 + 0.15 * k2) * pulse;
    const rad = (PHONE ? 44 : 70) * (1 + 0.5 * k1);
    let gr = ctx.createRadialGradient(px, py, 0, px, py, rad);
    gr.addColorStop(0, `rgba(255,236,206,${(0.5 * I).toFixed(3)})`);
    gr.addColorStop(0.12, `rgba(232,190,130,${(0.22 * I).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(200,164,110,0)');
    ctx.fillStyle = gr; ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    // a thin horizontal flare, like a bright light through a lens
    ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.035);
    const fr = W * (0.16 + 0.08 * k1);
    gr = ctx.createRadialGradient(0, 0, 0, 0, 0, fr);
    gr.addColorStop(0, `rgba(255,226,190,${(0.3 * I).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,226,190,0)');
    ctx.fillStyle = gr; ctx.fillRect(-fr, -fr, fr * 2, fr * 2); ctx.restore();

    // keep the sentence calm: a soft shade behind the copy
    const C = P.copy;
    if (C) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(C.x + C.w * 0.42, C.y + C.h * 0.5); ctx.scale(1, C.h / C.w * 1.15);
      const rr = C.w * 0.78;
      gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rr);
      gr.addColorStop(0, 'rgba(7,7,6,0.72)'); gr.addColorStop(0.55, 'rgba(7,7,6,0.5)'); gr.addColorStop(1, 'rgba(7,7,6,0)');
      ctx.fillStyle = gr; ctx.fillRect(-rr, -rr, rr * 2, rr * 2); ctx.restore();
    }
  }

  function frame(now) {
    st.raf = 0;
    const dt = Math.min(0.05, st.last ? (now - st.last) / 1000 : 0.016); st.last = now;
    st.t += dt;
    if (st.dev < 1) st.dev = Math.min(1, st.dev + dt / 2.8);
    const k = 1 - Math.pow(0.001, dt);
    for (let i = 0; i < 2; i++) st.w[i] += (st.wt[i] - st.w[i]) * k * 0.4;
    for (const S of sparks) { S.s += dt * S.v * 0.12; if (S.s > 1 + S.len) S.s -= 1 + S.len; }
    draw();
    if (st.visible && !document.hidden) st.raf = requestAnimationFrame(frame);
  }
  const play = () => { if (STILL) { draw(); return; } if (!st.raf && st.visible && !document.hidden) { st.last = 0; st.raf = requestAnimationFrame(frame); } };

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    const np = opts.place({ w: W, h: H });
    const key = [canvas.width, canvas.height, np.px, np.py, np.copy?.h].map((v) => Math.round(v || 0)).join();
    P = np;
    if (key !== lastKey) { lastKey = key; build(); bake(); }
    draw();
  }
  let rt = 0, lastKey = '';
  resize();
  new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(resize, 120); }).observe(canvas);
  new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; play(); }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', play);
  play();
  return {
    st, play,
    replace() { resize(); },
    weights(w) { st.wt = w; if (STILL) { st.w = [...w]; draw(); } },
  };
}
