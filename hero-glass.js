// 110 · Quiet glass — one fragment shader, three uses.
// A calm floor of points runs to a warm horizon; one small glass cube sits on it,
// balanced on a corner, with a light inside. Everything is ray-traced per pixel:
// the floor and horizon are analytic, the cube is a ray-marched rounded box whose
// inside is traced with refraction (slightly different per colour), one internal
// bounce, and whatever the cube holds (a core, a lattice, a call, ~180 services).
//
// MODE 0: the horizon (end). MODE 1: Pulse card. MODE 2: TelAPI card.
// MODE 3 (148): the hero. No glass at all: the floor, and the horizon line as the only light.

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;

const frag = (mode, q) => `#version 300 es
precision highp float;
#define MODE ${mode}
#define STEPS ${q.steps}
#define SS ${q.ss}
#define NET ${q.net}
#define PLANET ${q.planet}
const float RP = ${q.rp.toFixed(3)};
uniform vec2 R, M;
uniform float T, HZ, PX, DAWN, IN, ML, CH, SP, PIT, CORE, HOV, B, LANE, FL;
uniform vec3 W, C;
uniform mat3 OB;
out vec4 o;

const vec3 WARM  = vec3(1.0, 0.56, 0.23);
const vec3 CREAM = vec3(1.0, 0.92, 0.80);
const vec3 ICE   = vec3(0.86, 0.92, 1.0);
const float ETA = 1.3;
#define RR (0.085*B)

float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
#if PLANET >= 2
// 157: smooth noise for land, clouds and where people live
// 2026-12-07: a hash with no sin(). sin() of large numbers is imprecise on many phone GPUs
// (Adreno, Mali), which broke this hash there: Matt's Galaxy showed the planet with no points at all.
float hn(vec2 i){ vec3 p3 = fract(vec3(i.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hn(i), hn(i + vec2(1.0, 0.0)), f.x), mix(hn(i + vec2(0.0, 1.0)), hn(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm2(vec2 x){ float v = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a*n2(x); x = m*x + vec2(1.7, 9.2); a *= 0.5; } return v; }
#endif
#if PLANET == 3
// 158: an embedding space. Points gather in clusters, the way similar things sit close together
// in a model's embedding space. q: a place on the surface (world units). Returns the distance to the
// nearest cluster's center (in cluster units) and that cluster's id.
const float CS = 1.05;
vec2 clusterAt(vec2 q){
  vec2 u = q/CS; vec2 iu = floor(u);
  float bd = 9.0, bid = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = iu + vec2(float(i), float(j));
    vec2 ctr = c + 0.5 + (vec2(hn(c + 31.0), hn(c + 47.0)) - 0.5)*0.8;
    float d = length(u - ctr);
    if (d < bd) { bd = d; bid = hn(c + 53.0); }
  }
  return vec2(bd, bid);
}
vec3 clusterColor(float id){
  const vec3 BRASS = vec3(0.86, 0.70, 0.44), COPPER = vec3(0.86, 0.54, 0.36);
  const vec3 STEELC = vec3(0.60, 0.72, 0.92), TEALC = vec3(0.52, 0.80, 0.74);
  vec3 k = id < 0.25 ? STEELC : id < 0.5 ? TEALC : id < 0.75 ? BRASS : COPPER;
  return mix(k, CREAM, 0.35);
}
float segD(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0.0, 1.0); return length(pa - ba*h); }
#endif
float erf_(float x){
  float s = sign(x), a = abs(x);
  float t = 1.0/(1.0 + 0.3275911*a);
  return s*(1.0 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*exp(-a*a));
}
// integral of a gaussian (centre c, width sig) along ro + rd*t, t in [0, L]
float gseg(vec3 ro, vec3 rd, float L, vec3 c, float sig){
  vec3 d = ro - c; float tc = -dot(d, rd);
  float d2 = max(dot(d, d) - tc*tc, 0.0);
  return sig*0.8862*exp(-d2/(sig*sig))*(erf_((L - tc)/sig) - erf_(-tc/sig));
}
// a tiny point of light seen along a segment (cheap: no erf)
float gpt(vec3 ro, vec3 rd, float L, vec3 c, float sig){
  vec3 d = c - ro; float tc = dot(d, rd);
  float d2 = dot(d, d) - tc*tc;
  return exp(-d2/(sig*sig))*step(0.0, tc)*step(tc, L);
}

float sdb(vec3 p){ vec3 q = abs(p) - vec3(B - RR); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - RR; }
vec3 nrm(vec3 p){
  const vec2 k = vec2(1.0, -1.0); float e = 0.002*B;
  return normalize(k.xyy*sdb(p + k.xyy*e) + k.yyx*sdb(p + k.yyx*e) + k.yxy*sdb(p + k.yxy*e) + k.xxx*sdb(p + k.xxx*e));
}

vec3 camDir(vec2 p){
  vec3 d = normalize(vec3(p, FL));
  float c = cos(PIT), s = sin(PIT);
  return vec3(d.x, c*d.y - s*d.z, s*d.y + c*d.z);
}

vec2 project(vec3 w){
  vec3 v = w - vec3(0.0, CH, 0.0);
  float c = cos(PIT), s = sin(PIT);
  vec3 k = vec3(v.x, c*v.y + s*v.z, -s*v.y + c*v.z);
  return k.xy/max(k.z, 1e-3)*FL;
}

#if MODE == 3
const vec3 STEEL = vec3(0.60, 0.72, 0.92);
const vec3 TEAL  = vec3(0.52, 0.80, 0.74);
// 148: where the light on the line is, along it (daz: azimuth from its resting centre).
// A broad, slow glow that drifts a little, and one soft head that travels the line and back,
// like 138's edge light, but slow enough that you only notice it has moved.
float headAt(){ return 0.95*sin(T*0.2 - 0.6); }
float hzLight(float daz){
  float d = daz - 0.12*sin(T*0.037);
  float base = 0.26 + 0.74*exp(-d*d*1.5);
  float hd = daz - headAt();
  float head = exp(-hd*hd*3.2);
  return base*(0.92 + 0.08*sin(T*0.29)) + 0.55*head;   // 155c: softer head
}
// "real-time systems": small packets of light run along the line, both ways
float packets(float daz){
  float s = 0.0;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float v = 0.16 + 0.12*h11(fi + 3.1);
    float x = mod(T*v + h11(fi + 7.7)*4.0, 4.0) - 2.0;
    float pd = (daz - dir*x)*34.0;
    s += exp(-pd*pd)*(0.6 + 0.4*h11(fi + 1.3));
  }
  return s;
}
// "AI on live phone calls": a voice moves out along the line from its centre, as soft swells
float voice(float daz){
  float a = abs(daz - 0.12*sin(T*0.037));
  float x = a*7.0 - T*0.9;
  float syl = pow(max(0.0, sin(x*2.1 + sin(x*0.7)*1.8)), 1.6)*(0.45 + 0.55*abs(sin(x*0.43 + 1.0)));
  return syl*exp(-a*a*1.1);
}
vec3 sky(vec3 rd, float lw){
  #if PLANET
  // 156: the horizon is the limb of a planet; measure elevation from it (an arc on screen)
  float el = atan(rd.y, length(rd.xz)) + acos(RP/(RP + CH));
#else
  float el = rd.y/max(length(rd.xz), 1e-4);
#endif
  float daz = atan(rd.x, rd.z) - atan(C.x, C.z);
  float ay = abs(el);
  float hl = hzLight(daz);
  float reach = smoothstep(IN*1.8, IN*1.8 - 0.4, abs(daz - 0.12*sin(T*0.037)));
  float line = exp(-ay/lw);
  float soft = exp(-ay/(lw*7.0));
  float glow = exp(-ay*12.0);
  float haze = exp(-max(el, 0.0)*7.0);
  float pk = packets(daz)*(0.25 + 0.75*W.x);
  float vo = voice(daz)*W.y;
  vec3 lc = mix(CREAM, mix(STEEL, TEAL, W.y/max(W.x + W.y, 1e-3)), 0.35*clamp(W.x + W.y, 0.0, 1.0));
  vec3 c = vec3(0.0);
  c += lc*line*(0.20 + 0.85*hl + 1.6*pk + 1.5*vo)*reach;
  c += mix(lc, WARM, 0.45)*soft*(0.05 + 0.20*hl + 0.35*pk + 0.45*vo)*reach;
  c += WARM*glow*(0.05 + 0.20*hl + 0.06*vo)*IN;
  c += WARM*haze*0.022*hl;
  c += ICE*0.016*smoothstep(0.15, 0.9, rd.y);
#if PLANET >= 2
  // 157: seen from orbit: a thin blue layer of air over the limb, and faint stars above it
  c += mix(STEEL, ICE, 0.25)*exp(-max(el, 0.0)*60.0)*step(0.0, el)*0.07*IN*(0.5 + 0.5*hl);
  {
    vec2 sv = vec2(atan(rd.x, rd.z), el)*260.0;
    vec2 si = floor(sv);
    float sh = hn(si + 13.0);
    vec2 sj = vec2(hn(si + 2.0), hn(si + 5.0)) - 0.5;
    float sd = length(fract(sv) - 0.5 - sj*0.6);
    float star = step(0.993, sh)*smoothstep(0.16, 0.0, sd)*(0.25 + 0.75*hn(si + 8.0));
    c += mix(ICE, CREAM, hn(si + 4.0))*star*0.55*smoothstep(0.03, 0.14, el)*IN;
  }
#endif
#if PLANET
  // 156: a thin atmosphere along the limb, a little cooler than the light on it
  c += mix(WARM, STEEL, 0.55)*exp(-max(el, 0.0)*38.0)*step(0.0, el)*0.045*IN*(0.6 + 0.4*hl);
#endif
  return c*smoothstep(-0.6, 0.2, rd.z);
}
#else
// The horizon, seen in any direction. lw: half-width of the thin line, in elevation units.
vec3 sky(vec3 rd, float lw){
  float el = rd.y/max(length(rd.xz), 1e-4);
  float daz = atan(rd.x, rd.z) - atan(C.x, C.z);
  float ay = abs(el);
  float hx = exp(-pow(daz*(1.05 - 0.4*DAWN), 2.0));
  float glow = exp(-ay*(11.0 - 3.5*DAWN));
  float haze = exp(-max(el, 0.0)*(6.5 - 2.0*DAWN));
  float line = exp(-ay/lw);
  float bloom = exp(-daz*daz*10.0 - ay*ay*900.0);
  float reach = smoothstep(IN*1.8, IN*1.8 - 0.4, abs(daz));
  float front = smoothstep(-0.6, 0.2, rd.z);
  vec3 c = WARM*glow*(0.08 + 0.16*DAWN)*(0.3 + 0.7*hx)*IN;
  c += WARM*haze*(0.016 + 0.05*DAWN)*hx;
  c += CREAM*line*(0.22 + 0.78*hx)*(0.7 + 0.45*DAWN)*reach;
  c += CREAM*bloom*(0.16 + 0.14*DAWN)*IN;
  // a faint high sky, and one soft overhead light only the glass can see (it is above the frame)
  c += ICE*0.022*smoothstep(0.15, 0.9, rd.y);
  float sb = smoothstep(0.62, 0.86, rd.y)*(0.6 + 0.4*smoothstep(-0.3, 0.6, rd.z));
  c += vec3(0.97, 0.96, 0.95)*sb*0.5;
  return c*front;
}
#endif

// light on the floor around the cube: the core's pool, and the warm thread that runs toward you
float pool(vec2 xz){ vec2 d = xz - C.xz; float r2 = dot(d, d)/(B*B); return exp(-r2*1.2) + 0.25*exp(-r2*0.15); }

// What the floor looks like seen through glass: points averaged out, plus the pool.
vec3 floorSoft(vec3 pf){
  float z = length(pf.xz);
  float fade = exp(-z*0.16);
  vec3 c = vec3(0.86, 0.84, 0.8)*0.012*fade;
  c += WARM*pool(pf.xz)*CORE*0.5;
  return c;
}
vec3 env(vec3 ro, vec3 rd, float lw){
  vec3 c = sky(rd, lw);
  if (rd.y < -1e-3 && ro.y > 0.0) c += floorSoft(ro + rd*(ro.y/-rd.y));
  return c;
}

// ---------------------------------------------------------------- inside the glass
// 155: a ray's glow from a line segment a-b (tc: where along it, 0..1)
float gline(vec3 q, vec3 d, float L, vec3 a, vec3 b, float r, out float tc){
  vec3 v = b - a, w0 = q - a;
  float bv = dot(d, v), cv = dot(v, v), dv = dot(d, w0), ev = dot(v, w0);
  float den = max(cv - bv*bv, 1e-6);
  float sc = clamp((bv*ev - cv*dv)/den, 0.0, L);
  tc = clamp((ev + bv*sc)/cv, 0.0, 1.0);
  vec3 dd = w0 + d*sc - v*tc;
  return exp(-dot(dd, dd)/(r*r));
}
// 155: the end cube holds a small neural network: 4 inputs, two layers of 6, 3 outputs
int netN(int l){ return l == 0 ? 4 : (l == 3 ? 3 : 6); }
vec3 netP(int l, int i){
  float n = float(netN(l)), fi = float(i), fl = float(l);
  // faces the viewer whatever way the glass has turned (world axes, taken into the glass)
  return OB*(vec3((fl - 1.5)*0.40, (fi - (n - 1.0)*0.5)*0.21, 0.08*sin(fi*1.9 + fl*2.3))*B);
}
vec3 inside(vec3 q, vec3 d, float L){
  float br = 1.0 + 0.05*sin(T*1.3) + 0.03*sin(T*3.1);
  float k = CORE*br*(1.0 + 0.4*HOV);
  vec3 c = vec3(0.0);
#if MODE == 0
  float open = 1.0 + 0.8*W.z;                      // "millions of people": the light opens up
  float coreK = k*(1.0 - 0.55*W.x - 0.35*W.y)*(NET == 1 ? 0.3 : 1.0);
  c += CREAM*gseg(q, d, L, vec3(0.0), 0.075*B*(1.0 + 0.3*W.z))*coreK*12.0;
  c += WARM*gseg(q, d, L, vec3(0.0), 0.26*B*open)*coreK*(2.0 + 1.2*W.z);
  c += WARM*gseg(q, d, L, vec3(0.0), 0.55*B)*k*0.1;
#if NET
  // 155: the AI inside the system. Signals enter on the left and flow through the layers to an answer.
  {
    const vec3 TEALN = vec3(0.52, 0.80, 0.74);
    float wave = fract(T*0.22);
    float nodes = 0.0, hotN = 0.0, edges = 0.0, hotE = 0.0;
    for (int l = 0; l < 4; l++) {
      float act = exp(-pow((wave*3.6 - float(l))*2.2, 2.0));
      for (int i = 0; i < 6; i++) {
        if (i >= netN(l)) break;
        float g = gpt(q, d, L, netP(l, i), 0.042*B);
        float on = 0.5 + 0.5*h11(float(l*7 + i) + floor(T*0.22)*3.1);
        nodes += g; hotN += g*act*on;
        if (l == 3) continue;
        for (int j = 0; j < 6; j++) {
          if (j >= netN(l + 1)) break;
          float id = float(l*40 + i*6 + j);
          float wgt = h11(id + 0.37);
          if (wgt < 0.3) continue;
          float tc;
          float e = gline(q, d, L, netP(l, i), netP(l + 1, j), 0.012*B, tc);
          float p = wave*3.6 - float(l);
          float pulse = exp(-pow((tc - p)*6.0, 2.0))*step(-0.1, p)*step(p, 1.1)*on;
          edges += e*wgt; hotE += e*pulse*wgt;
        }
      }
    }
    c += CREAM*nodes*0.55*CORE + mix(CREAM, TEALN, 0.55)*hotN*1.6*CORE;
    c += mix(WARM, CREAM, 0.4)*edges*0.09*CORE + TEALN*hotE*0.9*CORE;
  }
#else
  // "large, real-time systems": a lattice of points, with traffic running through it
  if (W.x > 0.01) {
    float s = 0.0, e = 0.0;
    for (int i = 0; i < 27; i++) {
      vec3 g = vec3(float(i - (i/3)*3), float((i/3) - (i/9)*3), float(i/9)) - 1.0;
      vec3 pa = g*0.46*B;
      s += gpt(q, d, L, pa, 0.03*B);
      for (int k2 = 0; k2 < 3; k2++) {
        vec3 dir = k2 == 0 ? vec3(1, 0, 0) : (k2 == 1 ? vec3(0, 1, 0) : vec3(0, 0, 1));
        if (dot(g, dir) > 0.5) continue;
        vec3 v = dir*0.46*B, w0 = q - pa;
        float bv = dot(d, v), cv = dot(v, v), dv = dot(d, w0), ev = dot(v, w0);
        float den = max(cv - bv*bv, 1e-6);
        float sc = clamp((bv*ev - cv*dv)/den, 0.0, L);
        float tc = clamp((ev + bv*sc)/cv, 0.0, 1.0);
        vec3 dd = w0 + d*sc - v*tc;
        float near = exp(-dot(dd, dd)/(0.0001*B*B));
        float ph = fract(T*0.7 + h11(float(i*3 + k2))*7.0);
        float pulse = exp(-pow((tc - ph)*7.0, 2.0))*step(0.55, h11(float(i*3 + k2) + 4.0));
        e += near*(0.12 + 1.6*pulse);
      }
    }
    c += mix(CREAM, WARM, 0.3)*(s*1.3 + e*0.55)*W.x*CORE;
  }
  // "the AI inside them": two slow sources interfere inside the glass
  if (W.y > 0.01) {
    vec3 a = 0.32*B*vec3(cos(T*0.41), sin(T*0.53), sin(T*0.37 + 1.0));
    float acc = 0.0;
    for (int i = 0; i < 14; i++) {
      vec3 s = q + d*(L*(float(i) + 0.5)/14.0);
      float v = sin(length(s - a)*26.0/B - T*2.2) + sin(length(s + a)*26.0/B - T*2.2);
      acc += pow(max(v*0.5, 0.0), 6.0)*exp(-dot(s, s)*2.2/(B*B));
    }
    c += mix(WARM, CREAM, 0.3)*acc*(L/14.0)*W.y*6.0*CORE/B;
  }
#endif
#elif MODE == 1
  // Pulse: a call's voice, as a filament of light in three planes
  c += WARM*gseg(q, d, L, vec3(0.0), 0.6*B)*k*0.35;
  for (int j = 0; j < 3; j++) {
    float zp = (float(j) - 1.0)*0.38*B;
    float tp = (zp - q.z)/d.z;
    if (tp < 0.0 || tp > L) continue;
    vec2 u = (q + d*tp).xy/B;
    if (abs(u.x) > 0.86 || abs(u.y) > 0.86) continue;
    // speech: bursts of syllables, drawn as a bar waveform scrolling through the glass
    float cols = 46.0;
    float cx = (floor(u.x*cols*0.5) + 0.5)/(cols*0.5);
    float x = cx*3.2 - T*0.55 + float(j)*2.3;
    float syl = pow(max(0.0, sin(x*2.1 + sin(x*0.7)*1.8)), 0.8)*(0.35 + 0.65*abs(sin(x*0.43 + 1.0)));
    float edge = smoothstep(0.86, 0.55, abs(u.x));
    float hh = (0.05 + 0.62*syl*(0.55 + 0.45*h11(floor(u.x*cols*0.5) + floor(T*7.0 + float(j)*3.0))))*edge;
    float bw = abs(fract(u.x*cols*0.5) - 0.5)*2.0;
    float bar = smoothstep(0.62, 0.38, bw)*smoothstep(hh + 0.02, hh - 0.01, abs(u.y));
    float mid = exp(-u.y*u.y/0.00006)*edge*0.5;
    float lit = bar + mid;
    float front = (j == 1) ? 1.0 : 0.45;
    c += mix(WARM, CREAM, 0.35*front)*lit*front*0.9*(0.6 + 0.4*CORE);
  }
#else
  // TelAPI: ~180 services, one point each, on a sphere; requests light them in turn
  c += WARM*gseg(q, d, L, vec3(0.0), 0.5*B)*k*0.3;
  float s = 0.0, sw = 0.0;
  const float N = 180.0;
  const float GA = 2.39996323;
  for (int i = 0; i < 180; i++) {
    float fi = float(i);
    float y = 1.0 - (fi + 0.5)*2.0/N;
    float r = sqrt(1.0 - y*y);
    float a = fi*GA + T*0.06;
    vec3 pc = vec3(cos(a)*r, y, sin(a)*r)*0.66*B;
    float hit = gpt(q, d, L, pc, 0.026*B);
    float head = fract(T*0.11 + h11(floor(fi/13.0))*0.7);
    float run = exp(-pow((fract(fi/13.0) - head)*9.0, 2.0));
    s += hit*0.55; sw += hit*run;
  }
  c += CREAM*s*0.9 + WARM*sw*2.6;
#endif
  return c;
}

vec3 glass(vec3 roO, vec3 rdO, float t){
  vec3 p = roO + rdO*t;
  vec3 n = nrm(p);
  mat3 WO = transpose(OB);
  vec3 pw = C + WO*p;
  float ndv = clamp(-dot(n, rdO), 0.0, 1.0);
  float F = 0.04 + 0.96*pow(1.0 - ndv, 5.0);
  vec3 col = F*env(pw, WO*reflect(rdO, n), 0.004);
  vec3 tr = vec3(0.0), inner = vec3(0.0);
#if MODE == 0
  // the light inside is seen straight on: one light, not two images of it
  {
    vec3 dd = rdO + sign(rdO)*1e-5 + 1e-7;
    vec3 tv = (sign(dd)*B - p)/dd;
    float Ls = max(min(tv.x, min(tv.y, tv.z)), 0.0);
    inner += (1.0 - F)*inside(p, rdO, Ls);
  }
#endif
  for (int ch = 0; ch < 3; ch++) {
    float eta = ETA + (float(ch) - 1.0)*0.006;
    vec3 d = refract(rdO, n, 1.0/eta);
    vec3 q = p; float thr = 1.0 - F; float path = 0.0;
    for (int b = 0; b < 2; b++) {
      vec3 dd = d + sign(d)*1e-5 + 1e-7;
      vec3 tv = (sign(dd)*B - q)/dd;
      float L = max(min(tv.x, min(tv.y, tv.z)), 0.0);
      vec3 pe = q + d*L;
#if MODE != 0
      if (ch == 1) inner += thr*inside(q, d, L)*exp(-path*0.25/B);
#endif
      path += L;
      vec3 ne = nrm(pe);
      vec3 dout = refract(d, -ne, eta);
      float c2 = clamp(dot(d, ne), 0.0, 1.0);
      float Fe = 0.04 + 0.96*pow(1.0 - c2, 5.0);
      if (dot(dout, dout) > 0.0) {
        vec3 e = env(C + WO*pe, WO*dout, 0.006);
        tr[ch] += thr*(1.0 - Fe)*e[ch]*exp(-path*0.42/B);
        thr *= Fe;
      }
      d = reflect(d, ne);
      q = pe;
    }
  }
  col += tr*vec3(0.93, 0.97, 1.0) + inner;
  // the body of the glass, so it never reads as a hole
  col += vec3(0.010, 0.012, 0.016)*(1.0 - ndv) + WARM*0.006*CORE;
  // the core lights the glass itself a little: face centres warm, corners dark
  col += WARM*CORE*0.085*exp(-(length(p) - B)*3.0/B);
  // a bevel catching the horizon
  float bev = 1.0 - smoothstep(0.90, 0.985, max(abs(n.x), max(abs(n.y), abs(n.z))));
  col += mix(CREAM, WARM, 0.4)*bev*0.09*(0.4 + 0.6*CORE);
  return col;
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  float S = R.y;
  vec2 p = (fc - vec2(0.5*R.x, R.y*(1.0 - HZ)))/S;
  vec3 ro = vec3(0.0, CH, 0.0);
  vec3 rd = camDir(p);
  float lw = 1.1*PX/(S*FL);

  vec3 col = sky(rd, lw);

  // ---------------------------------------------------------------- the floor of points
#if PLANET
  // 156: the floor is the surface of a planet of radius RP, centered RP below the ground under you
  vec3 oc = ro + vec3(0.0, RP, 0.0);
  float pbq = dot(oc, rd);
  float disc = pbq*pbq - (dot(oc, oc) - RP*RP);
  bool onF = disc > 0.0 && pbq < 0.0;
  float tf = onF ? -pbq - sqrt(max(disc, 0.0)) : 1e4;
  vec3 pf = ro + rd*tf;
  float dn = max(-(atan(rd.y, length(rd.xz)) + acos(RP/(RP + CH))), 0.0);   // angle below the limb
#else
  float yv = min(rd.y, -1e-5);
  float tf = CH/-yv;
  vec3 pf = ro + rd*tf;
  bool onF = rd.y < 0.0;
  float dn = -rd.y/max(length(rd.xz), 1e-4);
#endif
#if PLANET == 3
  {
    // 158: the planet's surface is an embedding space. Points gather in clusters of related things,
    // each cluster softly colored and its near neighbors joined by fine lines, a nearest-neighbor graph.
    // Now and then a query lands: a ripple spreads from it, and the points it passes light up as found.
    vec2 s = pf.xz + vec2(0.0, T*0.03);
    float rise = clamp((IN*1.3 - dn*1.8)*3.0, 0.0, 1.0);
    vec3 sc = vec3(0.005, 0.006, 0.008);
    const float SPE = 0.06;
    vec2 ge = s/SPE;
    vec2 ie = floor(ge);
    // derivatives are taken here, before any branch, so they stay defined
    float fwc = max(fwidth(ge).x, fwidth(ge).y);
    float aa = max(length(fwidth(ge))*0.7, 1e-4);
    float far = smoothstep(0.22, 0.75, fwc);
    // 158b: the sky above the limb skips all of this (most of the screen)
    if (onF) {
    // 158d: the two cluster centers nearest this pixel, found once (a 3x3 search). The points
    // around a pixel sit within a few hundredths of it, far less than a cluster, so each one only
    // has to choose between these two. Light enough for phone GPUs (the 16-center version was not).
    vec2 u0 = s/CS, iu = floor(u0);
    vec2 c1 = vec2(0.0), c2 = vec2(0.0); float d1 = 9.0, d2 = 9.0, i1 = 0.0, i2 = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = iu + vec2(float(i), float(j));
      vec2 ctr = c + 0.5 + (vec2(hn(c + 31.0), hn(c + 47.0)) - 0.5)*0.8;
      float d = length(u0 - ctr);
      if (d < d1) { d2 = d1; c2 = c1; i2 = i1; d1 = d; c1 = ctr; i1 = hn(c + 53.0); }
      else if (d < d2) { d2 = d; c2 = ctr; i2 = hn(c + 53.0); }
    }
    // queries: a ripple every few seconds somewhere in view
    vec2 qc[2]; float qa[2];
    for (int k = 0; k < 2; k++) {
      float tk = T/7.0 + float(k)*0.5;
      float slot = floor(tk) + float(k)*17.0;
      qa[k] = fract(tk)*7.0;
      qc[k] = vec2((hn(vec2(slot, 1.0)) - 0.5)*3.4, 0.9 + hn(vec2(slot, 2.0))*2.2);
    }
    vec2 P[16]; float K[16]; float CI[16]; float RG[16];
    vec3 acc = vec3(0.0);
    if (far < 0.999) {   // near the limb the points have become haze: skip them
    for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
      vec2 c = ie + vec2(float(i - 1), float(j - 1));
      vec2 pos = c + 0.5 + (vec2(hn(c + 3.7), hn(c + 9.1)) - 0.5)*0.75;
      vec2 up = pos*SPE/CS; float e1 = length(up - c1), e2 = length(up - c2);
      vec2 cl = e1 < e2 ? vec2(e1, i1) : vec2(e2, i2);
      int n = j*4 + i;
      P[n] = pos;
      K[n] = step(hn(c + 1.3), exp(-cl.x*cl.x*3.2)*0.92);
      CI[n] = cl.y;
      vec2 wp = pos*SPE - vec2(0.0, T*0.03);
      float rg = 0.0;
      for (int k = 0; k < 2; k++) {
        float r = qa[k]*0.5;
        float dq = length(wp - qc[k]);
        // 159: the ring, and behind it a reveal that lingers, then fades back
        rg += (exp(-pow((dq - r)/0.09, 2.0)) + 0.8*step(dq, r)*exp(-(r - dq)*1.6))*(1.0 - qa[k]/7.0);
      }
      RG[n] = rg;
    }
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
      int n = j*4 + i;
      if (K[n] < 0.5) continue;
      // 159: at rest the points are quiet and nearly colorless; a query reveals their cluster
      float rv = clamp(RG[n]*(1.0 + 0.5*W.x), 0.0, 1.2);
      vec3 cc = mix(vec3(0.78, 0.75, 0.70), clusterColor(CI[n]), clamp(rv, 0.0, 1.0));
      float dot1 = 1.0 - smoothstep(0.02, 0.13 + aa, length(ge - P[n]));
      acc += cc*dot1*(0.2 + 0.8*rv);
      // edges to the right, up, and diagonal neighbors in the same cluster
      for (int e = 0; e < 3; e++) {
        int m = e == 0 ? n + 1 : e == 1 ? n + 4 : n + 5;
        if (K[m] < 0.5 || abs(CI[m] - CI[n]) > 1e-4) continue;
        float sd = segD(ge, P[n], P[m]);
        float ln = 1.0 - smoothstep(0.008, 0.02 + aa, sd);
        acc += cc*ln*(0.015 + 0.03*W.y + 0.3*clamp(max(RG[n], RG[m]), 0.0, 1.2));
      }
    }
    }
    // far away, the clusters read as soft colored haze
    vec2 clp = vec2(d1, i1);
    vec3 hazeC = mix(vec3(0.78, 0.75, 0.70), clusterColor(clp.y), 0.4)*exp(-clp.x*clp.x*3.2)*0.05;
    sc += mix(acc, hazeC, far);
    // the ripples themselves, faint on the surface
    vec2 wq = pf.xz;
    for (int k = 0; k < 2; k++) {
      float r = qa[k]*0.5;
      sc += mix(TEAL, CREAM, 0.4)*exp(-pow((length(wq - qc[k]) - r)/0.03, 2.0))*(1.0 - qa[k]/7.0)*0.03*(1.0 - far);
    }
    // dawn on the limb, as in 157
    float fdaz = atan(rd.x, rd.z) - atan(C.x, C.z);
    float fl = hzLight(fdaz);
    sc += WARM*exp(-dn*8.0)*(0.3 + 0.7*fl)*0.045;
    sc = mix(sc, mix(STEEL*0.05, WARM*0.07, 0.5*fl), 0.7*exp(-dn*14.0));
    col = col*0.55 + sc*rise;
    }
  }
#endif
#if PLANET == 2
  {
    // 157: a real planet at night. Dark seas and land, cities as warm points of light, thin clouds,
    // and the sun about to rise on the limb, where the light on the line is. We orbit slowly forward.
    vec2 s = pf.xz + vec2(0.0, T*0.035);
    float fws = max(length(fwidth(s)), 1e-4);
    float lf = fbm2(s*0.32 + vec2(3.1, 7.7));
    float cw = 0.01 + fws*0.6;
    float land = smoothstep(0.52 - cw, 0.52 + cw, lf);
    float rise = clamp((IN*1.3 - dn*1.8)*3.0, 0.0, 1.0);
    vec3 sc = mix(vec3(0.003, 0.006, 0.012), vec3(0.034, 0.029, 0.023), land);
    sc *= 0.75 + 0.6*fbm2(s*2.3 + 5.0)*land;
    float cl = smoothstep(0.56, 0.86, fbm2(s*0.55 + vec2(T*0.006, 40.0)));
    // cities: one light per cell of a jittered grid, bright where people live, along coasts most of all
    const float SPC = 0.03;
    vec2 gc = s/SPC;
    vec2 ic = floor(gc);
    vec2 jt = (vec2(hn(ic + 3.7), hn(ic + 9.1)) - 0.5)*0.7;
    vec2 cp = (ic + 0.5 + jt)*SPC;
    float lfc = fbm2(cp*0.32 + vec2(3.1, 7.7));
    float popc = smoothstep(0.46, 0.74, fbm2(cp*0.9 + 21.0));
    float coast = exp(-pow((lfc - 0.555)/0.03, 2.0));
    float lum = smoothstep(0.525, 0.55, lfc)*(popc*popc*popc + 0.6*coast*popc + 0.008)*(0.2 + 0.8*pow(hn(ic + 1.3), 2.0));
    float rr = 0.07 + 0.09*hn(ic + 5.5);
    float fwc = max(fwidth(gc).x, fwidth(gc).y);
    float aa = max(length(fwidth(gc))*0.7, 1e-4);
    float dmc = 1.0 - smoothstep(rr*0.3, rr + aa, length(fract(gc) - 0.5 - jt));
    dmc = mix(dmc, 3.14159*rr*rr*0.6, smoothstep(0.3, 0.85, fwc));
    float popP = smoothstep(0.46, 0.74, fbm2(s*0.9 + 21.0));
    float urban = land*popP*popP*popP*0.09;
    // 155c's forward pass, now through the cities: slow fronts of activity roll out to the horizon
    float zf = length(pf.xz);
    float act = exp(-pow((fract(zf*0.28 - T*0.075) - 0.5)*4.2, 2.0))*(0.8 + 0.4*W.x);
    float lights = (dmc*lum*3.0 + urban)*(1.0 - 0.7*cl)*(0.78 + 0.5*act);
    sc += mix(mix(WARM, CREAM, 0.45), TEAL, 0.14*act + 0.2*W.y*act)*lights;
    // dawn: the light on the limb warms the air, the cloud tops and a glint on the sea
    float fdaz = atan(rd.x, rd.z) - atan(C.x, C.z);
    float fl = hzLight(fdaz);
    float rh = fdaz - headAt();
    sc += WARM*exp(-dn*8.0)*(0.3 + 0.7*fl)*0.045;
    sc += mix(WARM, CREAM, 0.4)*cl*exp(-dn*6.0)*(0.25 + 0.75*fl)*0.09;
    sc += mix(WARM, CREAM, 0.5)*(1.0 - land)*exp(-rh*rh*6.0)*exp(-dn*16.0)*0.12;
    // the air thickens toward the limb
    sc = mix(sc, mix(STEEL*0.05, WARM*0.07, 0.5*fl), 0.7*exp(-dn*14.0));
    if (onF) col = col*0.55 + sc*rise;
  }
#endif
  vec2 g = pf.xz/SP;
  vec2 id = floor(g + 0.5);
  vec2 qd = g - id;
  vec2 fw = fwidth(g);
  if (onF && PLANET < 2) {
    float fwm = max(fw.x, fw.y);
    float r = 0.085;
    float aa = max(length(fw)*0.7, 1e-4);
#if MODE == 3
    float dm = 1.0 - smoothstep(r*0.25, r*1.45 + aa, length(qd));   // 155c: soft points
#else
    float dm = smoothstep(r + aa, r - aa, length(qd));
#endif
    dm = mix(dm, 3.14159*r*r, smoothstep(0.30, 0.85, fwm));
    float rise = clamp((IN*1.3 - dn*1.8)*3.0, 0.0, 1.0);
    float rnd = h21(id);
    vec2 pc = id*SP;                       // this point's place on the floor
    float z = length(pc);
    float fade = exp(-z*0.16);
    float ay = dn;
    float glow = exp(-ay*(11.0 - 3.5*DAWN));
#if MODE == 3
    float fdaz = atan(rd.x, rd.z) - atan(C.x, C.z);
    float fl = hzLight(fdaz);
    glow *= 0.4 + 0.55*fl;
#endif
    float b = (0.28 + 0.16*rnd)*fade + glow*0.6;
    vec3 dc = mix(vec3(0.86, 0.85, 0.83), WARM, clamp(0.2 + 0.9*glow, 0.0, 1.0));

    // the light the glass throws: a pool at its foot, and a thread running toward you
    vec2 rel = pc - C.xz;
    vec2 toCam = normalize(-C.xz);
    float along = dot(rel, toCam);
    float side = abs(rel.x*toCam.y - rel.y*toCam.x);
    // a glitter path: the points between you and the glass catch its light
    float sw = side/max(length(C.xz) - along, 0.3);
    float path = step(0.0, along)*exp(-pow(sw/0.03, 2.0))*exp(-along*0.06);
    float glint = pow(0.5 + 0.5*sin(T*(1.1 + 2.3*rnd) + rnd*40.0), 6.0);
    float thread = path*(0.25 + 0.75*step(0.55, rnd)*(0.35 + 0.65*glint));
#if MODE != 3
    float pl = pool(pc);
    b += (pl*2.6 + thread*2.2)*CORE*(0.75 + 0.35*HOV);
    dc = mix(dc, mix(WARM, CREAM, 0.35), clamp(pl + thread, 0.0, 1.0));
#endif

    // the pointer is a small lamp held over the floor
    vec2 mp = (M - vec2(0.5*R.x, R.y*(1.0 - HZ)))/S;
    if (ML > 0.01 && mp.y < -0.004) {
      vec2 dl = vec2(p.x - mp.x, (p.y - mp.y)*2.4);
      float lamp = exp(-dot(dl, dl)*16.0/(0.25 + 1.5*(-mp.y)));
      b += 2.2*ML*lamp;
      dc = mix(dc, CREAM, 0.6*ML*lamp);
      col += WARM*ML*lamp*0.04;
    }

#if MODE == 3
    // 155c: a forward pass. Slow, soft fronts of activation roll out from you to the horizon, row after
    // row like layers. Each point carries its own weight, so a front lights the floor unevenly and never
    // all at once, and it takes on a trace of the teal the "AI" link uses. More while "systems" is lit.
    float wz = z + 0.9*sin(pc.x*0.22 + T*0.13);
    float ph = fract(wz*0.11 - T*0.075);
    float front = exp(-pow((ph - 0.5)*4.2, 2.0));
    float wgt = 0.3 + 0.7*smoothstep(0.15, 0.95, h21(id + 17.0));
    float act = front*wgt*(0.8 + 0.4*W.x);
    b *= 0.76 + 0.7*act;
    dc = mix(dc, TEAL, 0.22*act);
#endif

#if MODE == 0
    // "large, real-time systems": traffic runs along lanes into the glass
    float ang = atan(rel.x, rel.y);
    float lane = floor(ang*LANE);
    float lh = h11(lane*1.731 + 3.0);
    float act = step(lh, 0.08 + 0.5*W.x);
    act *= step(abs(fract(ang*LANE) - 0.5)/LANE*length(rel), 0.8*SP);
    float rr = length(rel);
    float per = 13.0 + 6.0*h11(lane + 2.2);
    float head = per - mod(T*(1.4 + 1.6*h11(lane + 9.1))*(0.6 + W.x) + lh*91.0, per);
    float seg = rr - head;
    float trail = act*step(0.0, seg)*(1.0 - smoothstep(0.0, 3.5, seg));
    float hot = act*exp(-abs(seg)*6.0);
    float tr = (trail*1.8 + hot*4.5)*(0.2 + 0.8*W.x)*step(0.3*B, rr);
    // "the AI inside them": rings leave the glass and cross the floor
    float ring = sin(rr*5.0 - T*1.9);
    b += W.y*1.1*smoothstep(0.55, 1.0, ring)*(0.3 + fade)*exp(-rr*0.06);
    // "millions of people": every point lights on its own
    float tw = pow(0.5 + 0.5*sin(T*(0.7 + rnd*1.9) + rnd*61.0), 5.0);
    b += W.z*tw*(0.45 + 0.9*fade);
    dc = mix(dc, WARM, 0.5*W.z*tw);
    col += WARM*dm*tr*(0.5 + fade)*rise;
#endif

    col += dc*dm*b*rise;
#if MODE == 3
    // the floor is a little glossy: under the light, a soft, long reflection of the line
    col += WARM*exp(-ay*26.0)*0.05*fl;
    float rh = fdaz - headAt();
    col += mix(WARM, CREAM, 0.3)*exp(-rh*rh*10.0)*exp(-ay*7.0)*0.022*rise;
  }
#else
    col += WARM*exp(-ay*26.0)*0.04*(1.0 + DAWN);
    // the floor is dark and a little glossy: a warm pool on its surface, and the core's reflection
    vec2 fr = (pf.xz - C.xz)/B;
    col += WARM*exp(-dot(fr, fr)*0.45)*0.10*CORE*rise;
    // the floor is a little glossy: a soft, stretched reflection of the core under the glass
    vec2 mc = project(vec3(C.x, -C.y, C.z));
    vec2 mq = (p - mc)*C.z/B;
    col += mix(WARM, CREAM, 0.15)*exp(-mq.x*mq.x*9.0 - mq.y*mq.y*1.1)*0.09*CORE*(1.0 + 0.6*W.z)*rise;
  }
#endif

#if MODE != 3
  // ---------------------------------------------------------------- the glass
  vec3 roO = OB*(ro - C);
  vec3 rdO = OB*rd;
  float bR = B*1.74 + 0.02;
  float bb = dot(roO, rdO), cc = dot(roO, roO) - bR*bR;
  float disc = bb*bb - cc;
  if (disc > 0.0) {
    vec3 acc = vec3(0.0);
    for (int s = 0; s < SS; s++) {
      vec2 off = SS == 1 ? vec2(0.0) : (vec2(float(s & 1), float(s >> 1)) - 0.5)*0.5;
      if (SS == 2) off = vec2(float(s) - 0.5, 0.25 - 0.5*float(s))*0.5;
      vec3 rdS = camDir(p + off/S);
      vec3 rO = OB*rdS;
      float b2 = dot(roO, rO), c2 = dot(roO, roO) - bR*bR, d2 = b2*b2 - c2;
      float t = max(-b2 - sqrt(max(d2, 0.0)), 0.0), t1 = -b2 + sqrt(max(d2, 0.0));
      bool hit = false;
      if (d2 > 0.0) for (int i = 0; i < STEPS; i++) {
        float dist = sdb(roO + rO*t);
        if (dist < 0.0004*t) { hit = true; break; }
        t += dist;
        if (t > t1) break;
      }
      acc += hit ? glass(roO, rO, t) : col;
    }
    col = acc/float(SS);
  }

  // a soft glare around the core, as a lens would see it
  vec2 cp = project(C);
  vec2 dq = (p - cp)*C.z/B;
  float gl2 = dot(dq, dq);
  col += WARM*CORE*(0.10*exp(-gl2*2.2) + 0.035*exp(-gl2*0.35))*(1.0 + 0.5*HOV + 0.6*W.z);
#endif
  vec2 uv = fc/R;
  float vig = smoothstep(1.35, 0.3, length((uv - vec2(0.5, 1.0 - HZ))*vec2(1.0, 1.25)));
  col *= mix(0.55, 1.0, vig);
  col = 1.0 - exp(-col*1.3);
  col += vec3(0.027, 0.027, 0.024);
  col += (h21(fc + fract(T*7.0)*91.0) - 0.5)*0.014;
  o = vec4(col, 1.0);
}`;

// ------------------------------------------------------------------ JS side
const m3 = {
  mul: (a, b) => { const r = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]; return r; },
  ry: (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; },
  rx: (t) => { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; },
  rz: (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
  t: (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]],
};
// world-from-object for a cube standing on one corner: its long diagonal (1,1,1) points up
const s2 = Math.SQRT1_2, s3 = 1 / Math.sqrt(3), s6 = 1 / Math.sqrt(6);
const CORNER = [s2, -s2, 0, s3, s3, s3, s6, s6, -2 * s6]; // rows: a, u, c (orthonormal)
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function makeGlass(canvas, opts) {
  const STILL = opts.still;
  const PHONE = opts.phone;
  const DPR = Math.min(window.devicePixelRatio || 1, opts.dprCap || (PHONE ? 1.5 : 2));
  let gl;
  try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.keep }); } catch (e) { gl = null; }
  if (!gl) return null;
  const q = { steps: PHONE ? 40 : 64, ss: opts.ss ?? (PHONE ? 2 : 4), net: opts.net ? 1 : 0, planet: opts.planet === 'embed' ? 3 : opts.planet === 'real' ? 2 : opts.planet ? 1 : 0, rp: opts.rp ?? 14 };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag(opts.mode || 0, q)));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const U = {};
  for (const n of ['R', 'M', 'T', 'HZ', 'PX', 'DAWN', 'IN', 'ML', 'CH', 'SP', 'PIT', 'CORE', 'HOV', 'B', 'LANE', 'FL', 'W', 'C', 'OB']) U[n] = gl.getUniformLocation(prog, n);

  const st = {
    t: opts.t0 ?? 20, intro: (STILL || !opts.intro) ? 1 : 0, core: (STILL || !opts.intro) ? 1 : 0,
    hz: opts.hz ?? 0.66, dawn: opts.dawn ?? 0, w: [0, 0, 0], wt: [0, 0, 0],
    m: [0, 0], mt: [0, 0], ml: 0, mlt: 0, hov: 0, hovt: 0, tilt: [0, 0], tiltT: [0, 0], spin: 0, spinV: 0.035,
    visible: true, raf: 0, last: 0, extraSpin: 0,
  };
  const place = () => opts.place({ w: canvas.width / DPR, h: canvas.height / DPR, dawn: st.dawn });
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * DPR)); canvas.height = Math.max(1, Math.round(r.height * DPR));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const orient = (P) => {
    const base = P.corner ? CORNER : IDENT;
    const yaw = P.yaw + st.spin + st.extraSpin + st.tilt[0];
    const wo = m3.mul(m3.rx(st.tilt[1]), m3.mul(m3.ry(yaw), m3.mul(m3.rz(P.roll || 0), base)));
    return m3.t(wo); // object-from-world
  };
  let P = null;
  const draw = () => {
    P = place();
    gl.uniform2f(U.R, canvas.width, canvas.height);
    gl.uniform1f(U.T, st.t); gl.uniform1f(U.HZ, P.hz ?? st.hz); gl.uniform1f(U.PX, DPR);
    gl.uniform1f(U.DAWN, st.dawn); gl.uniform1f(U.IN, 1 - Math.pow(1 - st.intro, 3)); gl.uniform1f(U.ML, st.ml);
    gl.uniform1f(U.CH, P.ch); gl.uniform1f(U.SP, P.sp); gl.uniform1f(U.PIT, P.pitch || 0);
    gl.uniform1f(U.CORE, st.core * (P.core ?? 1)); gl.uniform1f(U.HOV, st.hov); gl.uniform1f(U.B, P.b); gl.uniform1f(U.LANE, P.lanes ?? 9); gl.uniform1f(U.FL, P.fl ?? 1);
    gl.uniform2f(U.M, st.m[0], st.m[1]); gl.uniform3f(U.W, ...st.w);
    gl.uniform3f(U.C, ...P.c);
    gl.uniformMatrix3fv(U.OB, true, orient(P));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const frame = (now) => {
    st.raf = 0;
    const dt = Math.min(0.05, st.last ? (now - st.last) / 1000 : 0.016); st.last = now;
    st.t += dt;
    if (st.intro < 1) st.intro = Math.min(1, st.intro + dt / 2.6);
    if (st.core < 1) st.core = Math.min(1, st.core + dt / 3.2);
    const k = 1 - Math.pow(0.001, dt);
    st.m[0] += (st.mt[0] - st.m[0]) * k * 0.9; st.m[1] += (st.mt[1] - st.m[1]) * k * 0.9;
    st.ml += (st.mlt - st.ml) * k * 0.5;
    st.hov += (st.hovt - st.hov) * k * 0.35;
    for (let i = 0; i < 2; i++) st.tilt[i] += (st.tiltT[i] - st.tilt[i]) * k * 0.18;
    for (let i = 0; i < 3; i++) st.w[i] += (st.wt[i] - st.w[i]) * k * 0.45;
    st.spin += dt * st.spinV * (1 + st.hov * 1.5);
    if (opts.dawnFn) st.dawn = opts.dawnFn();
    if (opts.spinFn) st.extraSpin = opts.spinFn();
    draw();
    if (st.visible && !document.hidden) st.raf = requestAnimationFrame(frame);
  };
  const play = () => { if (STILL) { draw(); return; } if (!st.raf && st.visible && !document.hidden) { st.last = 0; st.raf = requestAnimationFrame(frame); } };
  resize();
  new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; play(); }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', play);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); canvas.classList.add('lost'); });
  draw(); play();
  return {
    st, draw, play, dpr: DPR,
    get placed() { return P; },
    pointer(x, y, on) {
      const r = canvas.getBoundingClientRect();
      st.mt = [(x - r.left) * DPR, (r.bottom - y) * DPR];
      if (!st.ml && on) st.m = [...st.mt];
      st.mlt = on ? 1 : 0;
      st.tiltT = on ? [((x - r.left) / r.width - 0.5) * 0.5, ((y - r.top) / r.height - 0.5) * -0.12] : [0, 0];
      if (STILL) { st.m = [...st.mt]; st.ml = st.mlt; draw(); }
    },
    hover(on) { st.hovt = on ? 1 : 0; if (STILL) { st.hov = st.hovt; draw(); } },
    weights(w) { st.wt = w; if (STILL) { st.w = [...w]; draw(); } },
  };
}
