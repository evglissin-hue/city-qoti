// How the small ones move and what they are painted with (layers/critters.ts draws them; kits/smallOnes.ts of
// @qoti/art has their shapes). Everything about where one is at a moment is in its vertex shader: the
// anchor the layer gave it, its seed and the time, so a meadow of them costs the processor nothing.
const COMMON = /* glsl */ `
float h1(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
vec3 paint(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
`;

export const FLYER_VERT = /* glsl */ `
attribute vec3 anchor;
// What it is (smallOnes.ts, FLY), its seed, and two numbers of its kind: a butterfly's or a songbird's kind,
// or the way to the flowers from a hive.
attribute vec4 cseed;
attribute float who;
attribute vec3 hinge;
attribute vec3 color;
uniform float uTime;
uniform float uNight;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSky;
varying vec2 vUv;
varying vec3 vLight;
varying vec3 vCol;
varying vec4 vWhat;
varying float vGlow;
${COMMON}
void main() {
  float kind = cseed.x;
  float s = cseed.y;
  float shape = kind < 5.5 ? kind : kind < 6.5 ? 0.0 : kind < 7.5 ? 2.0 : 1.0;
  vUv = uv;
  vCol = color;
  vGlow = 0.0;
  vWhat = vec4(kind, cseed.z, hinge.x, hinge.y);
  vLight = vec3(1.0);
  if (abs(who - shape) > 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 p = anchor;
  vec2 way = vec2(sin(s * 60.0), cos(s * 60.0));
  float fold = 0.0;
  float size = 1.0;
  float pitch = 0.0;
  float bank = 0.0;
  float tuck = 1.0;
  if (kind < 0.5) {
    // Up from its flower, a wandering loop, and down on the flower again to sit and sun its wings.
    float T = 9.0 + 7.0 * h1(s);
    float u = uTime / T + s * 37.0;
    float k = floor(u);
    float f = clamp((u - k - 0.4) / 0.6, 0.0, 1.0);
    float away = smoothstep(0.0, 0.16, f) * (1.0 - smoothstep(0.8, 1.0, f));
    float a = f * (7.5 + 3.0 * h1(k + s)) + h1(k * 1.3 + s) * 6.283;
    float r = 0.35 + 0.75 * h1(k * 3.1 + s);
    vec2 o = vec2(sin(a) + 0.4 * sin(a * 2.7 + 1.0), cos(a * 0.9) + 0.35 * cos(a * 2.3)) * r;
    vec2 v = vec2(cos(a) + 1.08 * cos(a * 2.7 + 1.0), -0.9 * sin(a * 0.9) - 0.8 * sin(a * 2.3));
    p.xz += o * away;
    p.y += away * (0.16 + 0.22 * h1(k + 5.0) + 0.045 * sin(uTime * 6.1 + s * 60.0) + 0.03 * sin(uTime * 9.7 + s * 20.0));
    vec2 rest = vec2(sin(h1(k) * 6.283), cos(h1(k) * 6.283));
    vec2 before = vec2(sin(h1(k - 1.0) * 6.283), cos(h1(k - 1.0) * 6.283));
    way = mix(f < 0.5 ? before : rest, normalize(v), smoothstep(0.02, 0.2, away));
    float flap = smoothstep(0.0, 0.1, away);
    fold = mix(0.75 + 0.6 * sin(uTime * 1.3 + s * 40.0), 0.2 + 1.05 * sin(uTime * 19.0 + s * 50.0), flap);
    size = 0.066;
    pitch = -0.3 * flap;
  } else if (kind < 1.5) {
    // From bloom to bloom about its flower, a hover at each.
    float T = 3.2 + 2.0 * h1(s);
    float u = uTime / T + s * 51.0;
    float k = floor(u);
    float go = smoothstep(0.62, 1.0, u - k);
    vec2 a = (vec2(h1(k * 1.7 + s), h1(k * 2.3 + s + 4.0)) - 0.5) * 0.8;
    vec2 b = (vec2(h1(k * 1.7 + 1.7 + s), h1(k * 2.3 + 2.3 + s + 4.0)) - 0.5) * 0.8;
    p.xz += mix(a, b, go);
    p.y += 0.02 + 0.13 * sin(go * 3.1416) + 0.012 * sin(uTime * 7.0 + s * 20.0);
    way = b - a + vec2(0.001, 0.0);
    fold = 0.5 * sin(uTime * 74.0 + s * 9.0);
    size = 0.03;
  } else if (kind < 2.5) {
    float t = uTime * (0.8 + 0.4 * fract(s * 7.0)) + s * 50.0;
    float a = t * 0.18;
    p.x += sin(a) * 1.8 + sin(a * 2.3 + 1.0) * 0.63;
    p.z += cos(a * 0.8) * 1.8 + cos(a * 1.9 + 2.0) * 0.54;
    p.y += 0.45 + sin(t * 1.3) * 0.06;
  } else if (kind < 3.5) {
    // A small bird's bounding flight: a burst of beats up, the wings shut, down again.
    float a = (uTime * (0.8 + 0.4 * fract(s * 7.0)) + s * 50.0) * 0.6;
    p.x += sin(a) * 2.6 + sin(a * 2.3 + 1.0) * 0.91;
    p.z += cos(a * 0.8) * 2.6 + cos(a * 1.9 + 2.0) * 0.78;
    way = vec2(cos(a) * 2.6 + cos(a * 2.3 + 1.0) * 2.09, -sin(a * 0.8) * 2.08 - sin(a * 1.9 + 2.0) * 1.48);
    float b = uTime * 5.2 + s * 30.0;
    p.y += 0.62 + 0.3 * abs(sin(a * 1.5)) + 0.07 * sin(b);
    float beating = smoothstep(-0.25, 0.25, cos(b));
    fold = mix(-0.45, 0.15 + 0.95 * sin(uTime * 46.0 + s * 9.0), beating);
    tuck = mix(0.3, 1.0, beating);
    pitch = -0.32 * cos(b);
    bank = 0.35 * sin(a * 2.3 + 1.0);
    size = 1.35;
  } else if (kind < 4.5) {
    // Hang, dart, hang.
    float T = 1.5 + 0.9 * h1(s);
    float u = uTime / T + s * 23.0;
    float k = floor(u);
    float go = smoothstep(0.76, 1.0, u - k);
    vec3 a = vec3(h1(k * 1.3 + s * 7.0) - 0.5, h1(k * 0.7 + s), h1(k * 2.9 + s * 11.0) - 0.5) * vec3(2.2, 0.22, 2.2);
    vec3 b = vec3(h1(k * 1.3 + 1.3 + s * 7.0) - 0.5, h1(k * 0.7 + 0.7 + s), h1(k * 2.9 + 2.9 + s * 11.0) - 0.5) * vec3(2.2, 0.22, 2.2);
    p += mix(a, b, go);
    p.y += 0.12 + 0.008 * sin(uTime * 3.0 + s * 20.0);
    way = b.xz - a.xz + vec2(0.001, 0.0);
    fold = 0.05 + 0.24 * sin(uTime * 63.0 + hinge.y * 2.6 + s);
    size = 0.066;
  } else if (kind < 5.5) {
    // Round and about over the lamp or the water, never the same way twice, and quick.
    float a = uTime * (0.85 + 0.35 * h1(s)) + s * 40.0;
    float r = 1.5 + 1.3 * h1(s + 2.0);
    p.x += sin(a) * r + sin(a * 2.7 + 1.0) * r * 0.34;
    p.z += cos(a * 0.83) * r + cos(a * 3.1) * r * 0.24;
    p.y += 1.25 + 0.4 * sin(a * 1.9 + s * 6.0) + 0.09 * sin(uTime * 4.7 + s * 9.0);
    way = vec2(cos(a) + 0.92 * cos(a * 2.7 + 1.0), -0.83 * sin(a * 0.83) - 0.74 * sin(a * 3.1));
    fold = 0.15 + 0.95 * sin(uTime * 27.0 + s * 50.0);
    bank = 0.7 * sin(a * 2.7 + 1.0);
    size = 1.3;
  } else if (kind < 6.5) {
    // Round the lamp, in and out.
    float a = uTime * (2.6 + 1.6 * h1(s)) + s * 40.0;
    float r = 0.15 + 0.09 * sin(uTime * 1.9 + s * 31.0);
    p += vec3(sin(a) * r, 0.09 * sin(a * 1.7 + s * 12.0), cos(a * 1.13) * r);
    way = vec2(cos(a), -sin(a * 1.13));
    fold = 0.2 + 1.0 * sin(uTime * 33.0 + s * 9.0);
    size = 0.032;
  } else if (kind > 7.5) {
    // Out of the hive, along the line to the flowers, and home heavy.
    float u = fract(uTime / (6.0 + 3.0 * h1(s)) + s * 51.0);
    float w = u < 0.5 ? smoothstep(0.0, 0.5, u) : 1.0 - smoothstep(0.5, 1.0, u);
    vec2 side = vec2(-cseed.w, cseed.z) * 0.12;
    p.xz += cseed.zw * w * w + side * sin(w * 6.0 + s * 20.0) + 0.03 * vec2(sin(uTime * 6.0 + s * 9.0), cos(uTime * 5.0 + s * 31.0));
    p.y += 0.5 * w * (1.2 - w) + 0.02 * sin(uTime * 8.0 + s * 9.0);
    way = u < 0.5 ? cseed.zw : -cseed.zw;
    fold = 0.5 * sin(uTime * 74.0 + s * 9.0);
    size = 0.03;
  }
  if (shape > 1.5 && shape < 2.5) {
    // A light, turned to the eye. A firefly's comes and goes in slow pulses (each a couple of seconds, never a flash); a glow worm's stays.
    bool worm = kind > 5.0;
    vGlow = worm ? 0.8 + 0.2 * sin(uTime * 0.5 + s * 31.0) : 0.35 + 0.65 * smoothstep(0.2, 1.0, sin(uTime * 0.9 + s * 31.0));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    mv.xy += (uv - 0.5) * (worm ? 0.1 : 0.14);
    gl_Position = projectionMatrix * mv;
    return;
  }
  vec3 v = position;
  vec3 n = normal;
  if (abs(hinge.x) > 0.5) {
    float c = cos(fold);
    float q = sin(fold);
    v.x *= tuck;
    v = vec3(v.x * c, abs(v.x) * q + v.y, v.z);
    n = normalize(vec3(n.x * c - hinge.x * n.y * q, n.y * c + abs(n.x) * q, n.z));
  }
  v *= size;
  float cb = cos(bank);
  float sb = sin(bank);
  v.xy = vec2(v.x * cb - v.y * sb, v.x * sb + v.y * cb);
  float cp = cos(pitch);
  float sp = sin(pitch);
  v.yz = vec2(v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  way = normalize(way);
  v = vec3(v.x * way.y + v.z * way.x, v.y, -v.x * way.x + v.z * way.y);
  n = vec3(n.x * way.y + n.z * way.x, n.y, -n.x * way.x + n.z * way.y);
  // Thin wings are lit from either side.
  float lit = dot(n, normalize(uSunDir));
  lit = abs(hinge.x) > 0.5 ? 0.35 + 0.65 * abs(lit) : max(lit, 0.0);
  vLight = (uSunColor * lit * 0.85 + uSky * 0.55) * mix(1.0, 0.45, uNight);
  // By a lamp, a moth is lit by the lamp.
  if (kind > 5.5 && kind < 6.5) vLight = vec3(1.25, 1.0, 0.7);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + v, 1.0);
}
`;

export const FLYER_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vLight;
varying vec3 vCol;
varying vec4 vWhat;
varying float vGlow;
${COMMON}
// A butterfly's wing: w.x from the body out, w.y from its back edge to its front; a few flat colors with clean edges.
vec3 wing(float kind, float hind, vec2 w) {
  float rim = max(smoothstep(0.86, 0.87, w.x), hind * smoothstep(0.13, 0.12, w.y));
  if (kind < 0.5) return length(w - vec2(0.52, 0.52)) < 0.075 ? paint(0.93, 0.55, 0.2) : paint(0.95, 0.89, 0.4);
  if (kind < 1.5) {
    if (hind > 0.5) return fract(w.x * 3.3 + w.y * 2.1) > 0.7 ? paint(0.68, 0.74, 0.5) : paint(0.97, 0.96, 0.92);
    return w.x > 0.92 ? paint(0.3, 0.27, 0.26) : w.x > 0.6 - 0.12 * w.y ? paint(0.96, 0.56, 0.17) : paint(0.97, 0.96, 0.92);
  }
  if (kind < 2.5) {
    if (hind < 0.5 && (w.x + w.y > 1.72 || length(w - vec2(0.56, 0.42)) < 0.085)) return paint(0.28, 0.27, 0.28);
    return paint(0.97, 0.96, 0.9);
  }
  if (kind < 3.5) {
    float d = length((w - (hind > 0.5 ? vec2(0.72, 0.56) : vec2(0.78, 0.76))) * vec2(1.0, 1.15));
    if (d < 0.1) return paint(0.35, 0.5, 0.82);
    if (d < 0.15) return paint(0.16, 0.12, 0.14);
    if (d < 0.2) return paint(0.95, 0.85, 0.6);
    return rim > 0.5 ? paint(0.33, 0.25, 0.22) : paint(0.7, 0.22, 0.13);
  }
  if (kind < 4.5) {
    if (rim > 0.5) return fract(w.y * 7.0) > 0.55 ? paint(0.4, 0.6, 0.9) : paint(0.2, 0.15, 0.14);
    if (hind > 0.5) return w.x < 0.45 ? paint(0.3, 0.2, 0.16) : paint(0.92, 0.5, 0.18);
    if (w.y > 0.62 && w.x > 0.2) return fract(w.x * 3.4) > 0.5 ? paint(0.18, 0.13, 0.12) : paint(0.96, 0.84, 0.48);
    return paint(0.92, 0.5, 0.18);
  }
  if (kind < 5.5) return w.x > 0.95 ? paint(0.97, 0.97, 0.98) : rim > 0.5 ? paint(0.22, 0.24, 0.36) : paint(0.47, 0.6, 0.93);
  if (kind < 6.5) {
    if (hind < 0.5) {
      float d = length(w - vec2(0.72, 0.72));
      if (d < 0.05) return paint(0.96, 0.94, 0.88);
      if (d < 0.11) return paint(0.16, 0.12, 0.1);
      if (d < 0.24) return paint(0.87, 0.56, 0.25);
    }
    return rim > 0.5 ? paint(0.36, 0.25, 0.17) : paint(0.5, 0.36, 0.24);
  }
  if (hind > 0.5) return w.y < 0.2 ? paint(0.88, 0.28, 0.15) : paint(0.2, 0.16, 0.16);
  if (abs(w.x * 0.9 + w.y - 1.02) < 0.1) return paint(0.88, 0.28, 0.15);
  return w.x > 0.7 && w.y > 0.5 && fract(w.x * 6.0) > 0.55 ? paint(0.95, 0.94, 0.9) : paint(0.2, 0.16, 0.16);
}
// A songbird's back, breast and dark, by its kind.
vec3 plumage(float kind, vec3 at) {
  vec3 back = kind < 0.5 ? paint(0.62, 0.45, 0.3) : kind < 1.5 ? paint(0.5, 0.62, 0.4) : kind < 2.5 ? paint(0.72, 0.55, 0.37) : kind < 3.5 ? paint(0.56, 0.47, 0.33) : paint(0.58, 0.62, 0.68);
  vec3 breast = kind < 0.5 ? paint(0.87, 0.8, 0.68) : kind < 1.5 ? paint(0.97, 0.86, 0.4) : kind < 2.5 ? paint(0.95, 0.9, 0.8) : kind < 3.5 ? paint(0.88, 0.4, 0.2) : paint(0.88, 0.45, 0.4);
  vec3 dark = kind < 0.5 ? paint(0.36, 0.26, 0.2) : kind < 1.5 ? paint(0.3, 0.48, 0.78) : kind < 2.5 ? paint(0.24, 0.2, 0.18) : kind < 3.5 ? paint(0.42, 0.34, 0.24) : paint(0.17, 0.17, 0.2);
  vec3 c = back * step(0.5, at.r) + breast * step(0.5, at.g) + dark * step(0.5, at.b);
  return c;
}
void main() {
  float kind = vWhat.x;
  if (vGlow > 0.0) {
    float d = length(vUv - 0.5);
    float a = (1.0 - smoothstep(0.0, 0.5, d)) * vGlow;
    if (a < 0.02) discard;
    // Bright enough for the night's bloom to halo them.
    vec3 c = kind > 5.0 ? vec3(0.62, 1.0, 0.4) : vec3(1.0, 0.92, 0.45);
    gl_FragColor = vec4(c * (1.2 + 2.6 * (1.0 - smoothstep(0.0, 0.18, d))), a);
    return;
  }
  vec3 col = vCol;
  bool onWing = abs(vWhat.z) > 0.5;
  if (kind < 0.5 && onWing) col = wing(vWhat.y, vWhat.w, vUv);
  else if (kind > 2.5 && kind < 3.5) col = plumage(vWhat.y, vCol);
  else if (kind > 3.5 && kind < 4.5 && !onWing)
    col *= vWhat.y < 0.5 ? paint(0.3, 0.62, 0.78) : vWhat.y < 1.5 ? paint(0.42, 0.66, 0.36) : paint(0.8, 0.32, 0.2);
  else if (kind > 5.5 && kind < 6.5 && onWing)
    col = abs(fract(vUv.x * 2.4 + vUv.y * 0.5) - 0.5) < 0.12 ? paint(0.62, 0.52, 0.4) : paint(0.9, 0.83, 0.68);
  gl_FragColor = vec4(col * vLight, 1.0);
}
`;

export const SWIM_VERT = /* glsl */ `
attribute vec3 anchor;
// Which of the swimmers (smallOnes.ts, SWIM), its seed, and how far it has room along x and z.
attribute vec4 cseed;
attribute float who;
attribute vec3 hinge;
attribute vec3 color;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSky;
uniform float uNight;
varying vec3 vCol;
${COMMON}
const vec4 GONE = vec4(2.0, 2.0, 2.0, 1.0);
// Turned about the x axis: + puts the nose down.
vec2 turned(vec2 v, float a) {
  float c = cos(a);
  float q = sin(a);
  return vec2(v.x * c - v.y * q, v.x * q + v.y * c);
}
void main() {
  float kind = cseed.x;
  float s = cseed.y;
  vCol = color;
  gl_Position = GONE;
  if (abs(who - kind) > 0.5) return;
  vec3 v = position;
  vec3 n = normal;
  vec3 p = anchor;
  float yaw = 0.0;
  if (kind > 4.5) {
    // A fish rises: now and then all of it, more often only the ring it leaves.
    float T = 7.0 + 12.0 * h1(s);
    float t = uTime + s * 200.0;
    float k = floor(t / T);
    float age = t - k * T;
    p.x += (h1(k * 1.3 + s) - 0.5) * 2.0 * cseed.z;
    p.z += (h1(k * 1.7 + s + 3.0) - 0.5) * 2.0 * cseed.w;
    if (hinge.z > 2.5) {
      float f = age / 0.6;
      if (f > 1.0 || h1(k * 5.1 + s) > 0.45) return;
      v.yz = turned(v.yz, 2.1 * f - 0.95) * 1.25;
      n.yz = turned(n.yz, 2.1 * f - 0.95);
      v.z += (f - 0.5) * 0.13;
      p.y += sin(f * 3.1416) * 0.075 - 0.022;
      yaw = h1(k * 2.3 + s) * 6.283;
    } else {
      float a = age - 0.12 - hinge.x * 0.5;
      if (a < 0.0 || a > 2.6) return;
      float R = 0.03 + 0.24 * (1.0 - exp(-a * 0.9));
      v = vec3(v.x * (R + v.y * 0.012 * (1.0 - a / 2.6)), 0.004, v.z * (R + v.y * 0.012 * (1.0 - a / 2.6)));
    }
  } else {
    float swan = step(2.5, kind);
    float young = kind > 3.5 ? 1.0 : kind > 1.5 && kind < 2.5 ? 1.0 : 0.0;
    float t = uTime * 0.07 + s * 40.0;
    // Round and round in its own water.
    p += vec3(sin(t) * cseed.z, 0.0, cos(t * 0.8) * cseed.w);
    yaw = atan(cos(t) * cseed.z, -sin(t * 0.8) * 0.8 * cseed.w);
    // Now and then the head goes under; every third time or so a duck stands on it, tail in the air.
    float T = (swan > 0.5 ? 24.0 : young > 0.5 ? 8.0 : 15.0) + 8.0 * h1(s * 3.0);
    float u = uTime / T + s * 77.0;
    float k = floor(u);
    float f = (u - k) * T;
    float hold = swan > 0.5 ? 4.5 : young > 0.5 ? 1.0 : 3.2;
    float under = smoothstep(0.0, 0.45, f) * (1.0 - smoothstep(hold, hold + 0.5, f));
    float upend = swan < 0.5 && young < 0.5 && h1(k * 1.9 + s) < 0.45 ? under : 0.0;
    if (hinge.z > 3.5) {
      // The wake lies on the water, and goes when the bird stops to feed.
      v.x *= 1.0 - under;
      v.y = 0.011;
      if (young > 0.5) return;
    } else {
      if (hinge.z > 0.5) {
        vec2 j = hinge.xy;
        float down = (swan > 0.5 ? 1.95 : 1.5) * under + 0.1 * sin(uTime * 0.9 + s * 60.0) * (1.0 - under);
        v.yz = turned(v.yz - j, down) + j;
        n.yz = turned(n.yz, down);
      }
      v.yz = turned(v.yz, 1.2 * upend);
      n.yz = turned(n.yz, 1.2 * upend);
      // A shake of the tail as it comes up.
      float shake = smoothstep(hold + 0.5, hold + 0.7, f) * (1.0 - smoothstep(hold + 1.3, hold + 1.5, f));
      v.x += shake * (1.0 - young) * 0.006 * sin(uTime * 34.0) * step(v.z, -0.03);
      p.y += sin(uTime * 1.3 + s * 9.0) * 0.004 - upend * 0.006;
    }
    v *= kind < 1.5 ? 1.25 : kind < 2.5 ? 0.52 : kind < 3.5 ? 1.25 : 0.62;
  }
  float cy = cos(yaw);
  float sy = sin(yaw);
  v = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
  n = vec3(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy);
  float lit = max(dot(normalize(n), normalize(uSunDir)), 0.0);
  vCol = color * (uSunColor * lit * 0.85 + uSky * 0.55) * mix(1.0, 0.45, uNight);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + v, 1.0);
}
`;

export const SWIM_FRAG = /* glsl */ `
varying vec3 vCol;
void main() {
  gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
}
`;
