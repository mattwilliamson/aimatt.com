// 144 · The work cards' glass (from 110 quiet glass, Matt asked for it by name: "A voice on a call,
// drawn in light"). Same glass on the same floor in both cards, a different light inside:
// MODE 1, Pulse: a voice on a call as a bar waveform of light (a generic speech-like texture,
// not Pindrop data; nothing about detection). MODE 2, TelAPI: ~180 points on a sphere, one per
// service, with requests running through them.
// The shader is 110's, unchanged. What is new here: both cards share ONE WebGL2 context on an
// offscreen canvas; each card's own canvas is a plain 2D canvas that receives a copy of its frame.
// Only cards on screen are drawn, and nothing runs while the tab is hidden.

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }`;

const frag = (mode, q) => `#version 300 es
precision highp float;
#define MODE ${mode}
#define STEPS ${q.steps}
#define SS ${q.ss}
uniform vec2 R, M;
uniform float T, HZ, PX, DAWN, IN, ML, CH, SP, PIT, CORE, HOV, B, LANE, FL;
uniform vec3 W, C;
uniform mat3 OB;
out vec4 o;

const vec3 WARM  = vec3(1.0, 0.56, 0.23);
const vec3 CREAM = vec3(1.0, 0.92, 0.80);
const vec3 ICE   = vec3(0.86, 0.92, 1.0);
// 144: each card's own light, same cube, equal weight
const vec3 ROSE  = vec3(1.0, 0.40, 0.62);
const vec3 TEAL  = vec3(0.28, 0.92, 0.86);
const vec3 VIOL  = vec3(0.63, 0.48, 1.0);
const vec3 BLUE  = vec3(0.36, 0.58, 1.0);
#if MODE == 1
const vec3 HUEC = vec3(0.50, 0.53, 1.0);     // violet toward blue
#elif MODE == 2
const vec3 HUEC = TEAL;
#else
const vec3 HUEC = WARM;
#endif
const vec3 FLR = (WARM + HUEC) * 0.5;        // floor pool, glare and rim: a faint echo of the card's hue
const float ETA = 1.3;
#define RR (0.085*B)

float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float erf_(float x){
  float s = sign(x), a = abs(x);
  float t = 1.0/(1.0 + 0.3275911*a);
  return s*(1.0 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*exp(-a*a));
}
// integral of a gaussian (center c, width sig) along ro + rd*t, t in [0, L]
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

// light on the floor around the cube: the core's pool, and the warm thread that runs toward you
float pool(vec2 xz){ vec2 d = xz - C.xz; float r2 = dot(d, d)/(B*B); return exp(-r2*1.2) + 0.25*exp(-r2*0.15); }

// What the floor looks like seen through glass: points averaged out, plus the pool.
vec3 floorSoft(vec3 pf){
  float z = length(pf.xz);
  float fade = exp(-z*0.16);
  vec3 c = vec3(0.86, 0.84, 0.8)*0.012*fade;
  c += FLR*pool(pf.xz)*CORE*0.5;
  return c;
}
vec3 env(vec3 ro, vec3 rd, float lw){
  vec3 c = sky(rd, lw);
  if (rd.y < -1e-3 && ro.y > 0.0) c += floorSoft(ro + rd*(ro.y/-rd.y));
  return c;
}

// ---------------------------------------------------------------- inside the glass
vec3 inside(vec3 q, vec3 d, float L){
  float br = 1.0 + 0.05*sin(T*1.3) + 0.03*sin(T*3.1);
  float k = CORE*br*(1.0 + 0.4*HOV);
  vec3 c = vec3(0.0);
#if MODE == 0
  float open = 1.0 + 0.8*W.z;                      // "millions of people": the light opens up
  float coreK = k*(1.0 - 0.55*W.x - 0.35*W.y);
  c += CREAM*gseg(q, d, L, vec3(0.0), 0.075*B*(1.0 + 0.3*W.z))*coreK*12.0;
  c += WARM*gseg(q, d, L, vec3(0.0), 0.26*B*open)*coreK*(2.0 + 1.2*W.z);
  c += WARM*gseg(q, d, L, vec3(0.0), 0.55*B)*k*0.1;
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
#elif MODE == 1
  // Pulse: a call's voice, one waveform of light through the middle of the glass (144: one, not three)
  c += HUEC*gseg(q, d, L, vec3(0.0), 0.6*B)*k*0.35;
  for (int j = 1; j < 2; j++) {
    float zp = 0.0;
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
    vec3 wc = mix(VIOL, BLUE, 0.55);   // 144: one violet-blue, so the amber isn't everywhere
    c += mix(wc, CREAM, 0.03)*lit*front*0.85*(0.6 + 0.4*CORE);
  }
#else
  // TelAPI: ~180 services, one point each, on a sphere; requests light them in turn
  c += HUEC*gseg(q, d, L, vec3(0.0), 0.5*B)*k*0.3;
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
  c += mix(TEAL, CREAM, 0.2)*s*0.95 + WARM*sw*2.6;   // 144: teal services, amber sparks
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
  col += vec3(0.010, 0.012, 0.016)*(1.0 - ndv) + FLR*0.006*CORE;
  // the core lights the glass itself a little: face centers warm, corners dark
  col += FLR*CORE*0.085*exp(-(length(p) - B)*3.0/B);
  // a bevel catching the horizon
  float bev = 1.0 - smoothstep(0.90, 0.985, max(abs(n.x), max(abs(n.y), abs(n.z))));
  col += mix(CREAM, FLR, 0.5)*bev*0.09*(0.4 + 0.6*CORE);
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
  float yv = min(rd.y, -1e-5);
  float tf = CH/-yv;
  vec3 pf = ro + rd*tf;
  vec2 g = pf.xz/SP;
  vec2 id = floor(g + 0.5);
  vec2 qd = g - id;
  vec2 fw = fwidth(g);
  if (rd.y < 0.0) {
    float fwm = max(fw.x, fw.y);
    float r = 0.085;
    float aa = max(length(fw)*0.7, 1e-4);
    float dm = smoothstep(r + aa, r - aa, length(qd));
    dm = mix(dm, 3.14159*r*r, smoothstep(0.30, 0.85, fwm));
    float rise = clamp((IN*1.3 - (-rd.y)*1.8)*3.0, 0.0, 1.0);
    float rnd = h21(id);
    vec2 pc = id*SP;                       // this point's place on the floor
    float z = length(pc);
    float fade = exp(-z*0.16);
    float ay = -rd.y/max(length(rd.xz), 1e-4);
    float glow = exp(-ay*(11.0 - 3.5*DAWN));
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
    float pl = pool(pc);
    b += (pl*2.6 + thread*2.2)*CORE*(0.75 + 0.35*HOV);
    dc = mix(dc, mix(FLR, CREAM, 0.35), clamp(pl + thread, 0.0, 1.0));

    // the pointer is a small lamp held over the floor
    vec2 mp = (M - vec2(0.5*R.x, R.y*(1.0 - HZ)))/S;
    if (ML > 0.01 && mp.y < -0.004) {
      vec2 dl = vec2(p.x - mp.x, (p.y - mp.y)*2.4);
      float lamp = exp(-dot(dl, dl)*16.0/(0.25 + 1.5*(-mp.y)));
      b += 2.2*ML*lamp;
      dc = mix(dc, CREAM, 0.6*ML*lamp);
      col += WARM*ML*lamp*0.04;
    }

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
    col += WARM*exp(-ay*26.0)*0.04*(1.0 + DAWN);
    // the floor is dark and a little glossy: a warm pool on its surface, and the core's reflection
    vec2 fr = (pf.xz - C.xz)/B;
    col += FLR*exp(-dot(fr, fr)*0.45)*0.10*CORE*rise;
    // the floor is a little glossy: a soft, stretched reflection of the core under the glass
    vec2 mc = project(vec3(C.x, -C.y, C.z));
    vec2 mq = (p - mc)*C.z/B;
    col += mix(FLR, CREAM, 0.15)*exp(-mq.x*mq.x*9.0 - mq.y*mq.y*1.1)*0.09*CORE*(1.0 + 0.6*W.z)*rise;
  }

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
  col += FLR*CORE*(0.10*exp(-gl2*2.2) + 0.035*exp(-gl2*0.35))*(1.0 + 0.5*HOV + 0.6*W.z);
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


export function makeCardGlasses(items, { still: STILL, phone: PHONE }) {
  const off = document.createElement('canvas');
  let gl = null;
  try { gl = off.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl) return null;
  const DPR = Math.min(window.devicePixelRatio || 1, PHONE ? 1.5 : 1.75);
  const q = { steps: PHONE ? 40 : 64, ss: PHONE ? 1 : 4 };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const progs = {};
  const program = (mode) => {
    if (progs[mode]) return progs[mode];
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag(mode, q)));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {};
    for (const n of ['R', 'M', 'T', 'HZ', 'PX', 'DAWN', 'IN', 'ML', 'CH', 'SP', 'PIT', 'CORE', 'HOV', 'B', 'LANE', 'FL', 'W', 'C', 'OB']) U[n] = gl.getUniformLocation(p, n);
    return (progs[mode] = { p, U });
  };
  gl.bindVertexArray(gl.createVertexArray());

  // 110's card framing: the glass square-on, a little turned, on the floor of points
  const place = () => {
    const Z = 4.7, b = 0.5, FL = 2.05;
    const CH = b + Z * Math.tan(0.2);
    return { hz: 0.56, ch: CH, sp: 0.1, b, c: [0, b, Z], yaw: 0.62, pitch: Math.atan((CH - b) / Z), fl: FL, lanes: 9, core: 1 };
  };
  const P = place();

  const cards = items.map(({ canvas, mode, card }) => {
    const c = {
      canvas, mode, card, prog: program(mode),
      ctx: canvas.getContext('2d', { alpha: false }),
      st: { t: 30 + mode * 7, hov: 0, hovt: 0, tilt: 0, tiltT: 0, spin: 0, spinV: 0.05 },
      visible: false, w: 1, h: 1,
    };
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      c.w = canvas.width = Math.max(1, Math.round(r.width * DPR)); c.h = canvas.height = Math.max(1, Math.round(r.height * DPR));
      render(c);
    };
    c.resize = resize;
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([e]) => { c.visible = e.isIntersecting; wake(); }, { rootMargin: '80px' }).observe(canvas);
    // hovering a card turns its glass, toward the pointer
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      c.st.tiltT = ((e.clientX - r.left) / r.width - 0.5) * 0.6;
      if (STILL) { c.st.tilt = c.st.tiltT; render(c); }
    });
    card.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; c.st.hovt = 1; if (STILL) { c.st.hov = 1; render(c); } wake(); });
    card.addEventListener('pointerleave', () => { c.st.hovt = 0; c.st.tiltT = 0; if (STILL) { c.st.hov = 0; c.st.tilt = 0; render(c); } });
    return c;
  });

  function render(c) {
    if (off.width !== c.w || off.height !== c.h) { off.width = c.w; off.height = c.h; }
    gl.viewport(0, 0, c.w, c.h);
    const { p, U } = c.prog; gl.useProgram(p);
    const st = c.st;
    gl.uniform2f(U.R, c.w, c.h); gl.uniform2f(U.M, 0, 0);
    gl.uniform1f(U.T, st.t); gl.uniform1f(U.HZ, P.hz); gl.uniform1f(U.PX, DPR);
    gl.uniform1f(U.DAWN, 0); gl.uniform1f(U.IN, 1); gl.uniform1f(U.ML, 0);
    gl.uniform1f(U.CH, P.ch); gl.uniform1f(U.SP, P.sp); gl.uniform1f(U.PIT, P.pitch);
    gl.uniform1f(U.CORE, P.core); gl.uniform1f(U.HOV, st.hov); gl.uniform1f(U.B, P.b); gl.uniform1f(U.LANE, P.lanes); gl.uniform1f(U.FL, P.fl);
    gl.uniform3f(U.W, 0, 0, 0); gl.uniform3f(U.C, ...P.c);
    gl.uniformMatrix3fv(U.OB, true, m3.t(m3.ry(P.yaw + st.spin + st.tilt)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    c.ctx.drawImage(off, 0, 0);   // same task as the draw, so the frame is still there to copy
  }

  let raf = 0, last = 0;
  const live = () => !STILL && !document.hidden && cards.some((c) => c.visible);
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    const k = 1 - Math.pow(0.001, dt);
    for (const c of cards) {
      if (!c.visible) continue;
      const st = c.st;
      st.t += dt;
      st.hov += (st.hovt - st.hov) * k * 0.35;
      st.tilt += (st.tiltT - st.tilt) * k * 0.18;
      st.spin += dt * st.spinV * (1 + st.hov * 1.5);
      render(c);
    }
    if (live()) raf = requestAnimationFrame(frame);
  }
  function wake() { if (STILL) return; if (!raf && live()) { last = 0; raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', wake);
  off.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  cards.forEach((c) => c.resize());
  wake();
  return { cards };
}
