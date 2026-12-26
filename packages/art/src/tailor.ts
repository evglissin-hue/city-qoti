// What a tailor, a hairdresser and a cobbler do to a figure close by (docs/spec/17-presentation.md, Doors,
// windows and faces). The near level's cloth is one color a garment on a smooth body, which is a doll's.
// Folds, seams, pockets, pleats, the comb's lines through hair and the laces of a shoe are painted here on
// the figure's own pixels, by where each lies on the figure at rest (its position attribute, before any joint
// moves it), so they ride every pose, need no vertex and no attribute, and exist only for the few figures
// near the eye.
//
// Shade is laid as a color (cool and a little violet, as the valley's shade is), and light as the cloth's own
// color with cream in it. A line is never finer than a pixel: as the eye draws off, the finest go first.
import { FACE_FRAGMENT } from './facePaint';
import { FIGURE, HEAD_CZ } from './rig';

const f = (v: number): string => v.toFixed(5);

/** The vertex side, inside the near level's program only. */
export const TAILOR_VERTEX_HEAD = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
varying vec2 vQYears;
#endif
`;
export const TAILOR_VERTEX = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
  vQRest = vec4(position, paint);
  vQYears = vec2(0.0);
  // (A face's own, facePaint.ts, are written where the head is moved.)
  vQWho = vec4(0.0); vQMood = vec4(0.0); vQLook = vec4(0.0); vQHair = vec4(0.0);
  if (position.y > 0.2215) {
    // Whose face it is, from the hair on it: gray has lines, red has freckles.
    vec3 qHead = qFur(qTintB);
    float qHi = max(qHead.r, max(qHead.g, qHead.b));
    float qLo = min(qHead.r, min(qHead.g, qHead.b));
    vQYears.x = smoothstep(0.12, 0.3, qHi) * (1.0 - smoothstep(0.12, 0.34, (qHi - qLo) / max(qHi, 0.001)));
    vQYears.y = smoothstep(0.1, 0.2, qHead.r) * smoothstep(3.0, 5.0, qHead.r / max(qHead.b, 0.001)) *
      (1.0 - smoothstep(0.42, 0.62, qHead.g / max(qHead.r, 0.001)));
  }
#endif
`;

/** The fragment side: qTailor(c) over the tinted cloth, skin or hair. */
export const TAILOR_FRAGMENT = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
varying vec2 vQYears;
float qSeam(float d, float w, float px) { return 1.0 - smoothstep(w, w + px, abs(d)); }
float qFold(float d, float w) { d /= w; return exp(-d * d); }
${FACE_FRAGMENT}
float qTHash(float a) { return fract(sin(a * 91.17) * 43758.5453); }
float qTNoise(float x) { float i = floor(x); float t = x - i; return mix(qTHash(i), qTHash(i + 1.0), t * t * (3.0 - 2.0 * t)); }
vec3 qTailor(vec3 c) {
  vec3 p = vQRest.xyz;
  float paint = floor(vQRest.w + 0.5);
  float px = max(length(fwidth(p)), 0.00004);
  float close = 1.0 - smoothstep(0.0015, 0.0042, px);
  if (close <= 0.0 || abs(vQRest.w - paint) > 0.2) return c;
  float ax = abs(p.x);
  float s = 0.0;
  float h = 0.0;
  float line = 0.0;
  float w = 0.00035;
  bool back = p.z < 0.0;
  if (p.y > 0.2215 && paint > 2.5 && paint < 6.5) {
    // Hair: combed from the crown, each lock its own tone, with the light lying across it in a broken band.
    float a = atan(p.x, p.z - ${f(HEAD_CZ)});
    float fall = (0.2685 - p.y) * 60.0;
    float lock = qTNoise(a * 9.0 + 0.7 * sin(fall * 1.3 + a * 2.0) + 20.0);
    float strand = qTNoise(a * 34.0 + 1.1 * sin(fall * 2.1 + a * 3.0) + 60.0);
    s = 0.34 * (1.0 - lock) + 0.26 * (1.0 - strand);
    float ring = 0.2572 + 0.0014 * sin(a * 7.0) + 0.0022 * (strand - 0.5);
    h = qFold(p.y - ring, 0.0026) * (0.35 + 0.65 * step(0.45, lock)) * 0.55;
  } else if (p.y > 0.2262 && paint == 2.0 && p.z > 0.003) {
    c = qFacePaint(c, p);
    // A face: what it has laughed at, beside the eyes, round the mouth and across the brow; or freckles.
    float years = vQYears.x;
    if (years > 0.0) {
      vec2 e = vec2(ax - 0.0106, p.y - 0.2464);
      float ray = min(abs(e.y - e.x * 0.75), min(abs(e.y + e.x * 0.1), abs(e.y + e.x * 0.95)));
      line = max(line, qSeam(ray, 0.00012, px) * step(0.0, e.x) * step(e.x, 0.0026) * 0.75 * years);
      float t = clamp((0.2398 - p.y) / 0.0068, 0.0, 1.0);
      float cheek = ax - 0.0037 - 0.0031 * sin(t * 1.9);
      s += qFold(cheek, 0.00055) * step(0.002, t) * step(t, 0.998) * 0.55 * years;
      float brow = min(abs(p.y - 0.2546 - 0.0007 * cos(p.x * 420.0)), abs(p.y - 0.2567 - 0.0006 * cos(p.x * 380.0)));
      line = max(line, qSeam(brow, 0.0001, px) * step(ax, 0.0078) * 0.5 * years);
      s += qFold(length(vec2(ax - 0.0066, (p.y - 0.2437) * 2.4)), 0.0024) * 0.3 * years;
    }
    if (vQYears.y > 0.0) {
      vec2 g = p.xy * 900.0;
      vec2 cell = floor(g);
      float r = qTHash(cell.x * 1.7 + cell.y * 31.3);
      vec2 at = vec2(qTHash(r * 17.0), qTHash(r * 29.0)) * 0.6 + 0.2;
      float dot_ = 1.0 - smoothstep(0.16, 0.16 + px * 900.0, length(fract(g) - at));
      float where = qFold((p.y - 0.2408) / 0.0042, 1.0) * smoothstep(0.0135, 0.009, ax);
      s += dot_ * step(0.42, r) * where * 0.62 * vQYears.y * smoothstep(0.2, 0.42, c.g);
    }
  } else if (p.y > ${f(FIGURE.waist)} && (paint == 1.0 || paint == 7.0 || paint == 8.0) && p.y < 0.2222) {
    bool sleeve = ax > 0.0275 && p.y < 0.2125;
    if (!sleeve) {
      if (back) {
        // The yoke across the shoulder blades, and the pleat that hangs from the middle of it.
        float yoke = 0.2046 - 3.2 * ax * ax;
        line = max(line, qSeam(p.y - yoke, w, px) * step(ax, 0.0275));
        float under = clamp((yoke - p.y) / 0.03, 0.0, 1.0);
        float pleat = 0.0034 + under * 0.0016;
        s += step(p.y, yoke) * qFold(ax - pleat, 0.0011) * 0.75 * (1.0 - under * 0.85);
        s += step(p.y, yoke) * step(ax, pleat) * 0.12 * (1.0 - under);
      } else {
        // Down the front: the placket's edge, stitched.
        float bare = step(p.y, 0.2072);
        line = max(line, qSeam(p.x - 0.0031, w * 0.8, px) * 0.8 * bare);
        line = max(line, qSeam(p.x + 0.0031, w * 0.8, px) * 0.45 * bare);
      }
      // From under the arm to the small of the back (or the buttons) the cloth pulls, twice, not alike.
      float t = clamp((0.198 - p.y) / 0.031, 0.0, 1.0);
      float side = p.x < 0.0 ? 1.0 : 0.72;
      float d1 = ax - mix(0.0265, 0.0075 * side, t);
      float d2 = ax - mix(0.0275, 0.0165 * side, t * t);
      float run = smoothstep(0.0, 0.18, t) * (1.0 - smoothstep(0.85, 1.0, t));
      s += (qFold(d1, 0.0016) * 0.5 + qFold(d2, 0.0013) * 0.42) * run;
      h += (qFold(d1 + 0.0026, 0.0015) + qFold(d2 + 0.0022, 0.0013)) * 0.3 * run;
      // It blouses over the belt.
      float over = 1.0 - smoothstep(0.0, 0.0065, p.y - ${f(FIGURE.waist)});
      float a = atan(p.x, p.z);
      s += over * (0.3 + 0.4 * qTNoise(a * 9.0 + 4.0));
      h += qFold(p.y - 0.1732, 0.0018) * 0.25 * qTNoise(a * 6.0 + 9.0);
    } else {
      // A sleeve: set in at the shoulder, creased inside the elbow, twisting a little as it hangs.
      float a = atan(p.z, ax - 0.0335);
      line = max(line, qSeam(ax - 0.0281 - (0.2125 - p.y) * 0.05, w, px) * step(0.196, p.y) * 0.8);
      float tw = p.y * 210.0 + a * 1.1 * (p.x < 0.0 ? -1.0 : 1.0);
      s += (0.5 + 0.5 * sin(tw)) * 0.22 * smoothstep(0.214, 0.2, p.y);
      float bend = 1.0 - smoothstep(0.0, 0.007, abs(p.y - ${f(FIGURE.elbow)}));
      float wave = p.y + 0.0012 * sin(a * 2.0) - ${f(FIGURE.elbow)};
      s += bend * (qFold(wave, 0.0007) + qFold(wave - 0.0031, 0.0006) * 0.7 + qFold(wave + 0.0029, 0.0006) * 0.6) * 0.8;
      h += bend * qFold(wave - 0.0016, 0.0008) * 0.35;
    }
  } else if (paint == 1.0 && p.y <= ${f(FIGURE.waist + 0.004)} && p.y > 0.0355) {
    // A skirt, an apron, a coat's tails: gathered at the band, falling in folds that open to the hem.
    float a = atan(p.x, p.z);
    float down = clamp((0.164 - p.y) / 0.127, 0.0, 1.0);
    float fan = a * 5.5 + 0.55 * sin(a * 2.0 + 1.0) + 0.35 * sin(p.y * 46.0 + a * 3.0);
    float deep = 0.5 + 0.5 * cos(fan * 2.0);
    s += pow(deep, 3.0) * mix(0.15, 0.62, down);
    h += pow(1.0 - deep, 4.0) * mix(0.05, 0.36, down);
    s += (1.0 - smoothstep(0.0, 0.02, 0.1585 - p.y)) * step(p.y, 0.1585) * 0.4 * qTNoise(a * 13.0 + 3.0);
    line = max(line, qSeam(p.y - 0.0425, w, px) * 0.75);
    line = max(line, qSeam(p.y - 0.159, w, px) * 0.6);
  } else if (paint == 3.0 && p.y < 0.1608 && p.y > 0.0185) {
    // Trousers: the seat's seam and its two pockets, a fly, the pockets one's hands go in, a crease behind the
    // knee, a paler knee, and a hem turned up over the shoe.
    line = max(line, qSeam(p.x, w, px) * step(0.129, p.y));
    if (back) {
      vec2 q = abs(vec2(ax - 0.0142, p.y - 0.1462)) - vec2(0.0062 - (0.1512 - p.y) * 0.12, 0.0056);
      float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      line = max(line, qSeam(box, w, px));
      s += (1.0 - smoothstep(0.0, 0.0016, abs(box))) * 0.25 * step(0.0, box);
      float knee = p.y + 0.0009 * cos((ax - 0.017) * 260.0) - ${f(FIGURE.knee)};
      s += (qFold(knee, 0.0011) + qFold(knee - 0.0044, 0.001) * 0.6 + qFold(knee + 0.004, 0.001) * 0.5) * 0.5 * qFold(ax - 0.0165, 0.0075);
      s += qFold(ax - 0.0012 - (0.13 - p.y) * 0.24, 0.0018) * step(p.y, 0.131) * smoothstep(0.108, 0.126, p.y) * 0.6;
    } else {
      line = max(line, qSeam(p.x - 0.0033 + max(0.0, 0.1445 - p.y) * 0.7, w * 0.8, px) * step(0.1415, p.y) * 0.8);
      line = max(line, qSeam((p.y - 0.1595) + (ax - 0.0125) * 0.72, w, px) * step(0.0125, ax) * step(ax, 0.0265));
      h += qFold(length(vec2(ax - 0.017, (p.y - 0.077) * 0.7)), 0.0062) * 0.3;
      float lap = (0.13 - p.y) * 0.5;
      s += qFold(ax - 0.0055 - lap, 0.0016) * step(p.y, 0.133) * smoothstep(0.112, 0.128, p.y) * 0.5;
    }
    // Between the legs it is dim, and over the shoe the cloth has nowhere to go.
    s += (1.0 - smoothstep(0.002, 0.0105, ax)) * smoothstep(0.128, 0.12, p.y) * 0.34;
    float rest = 1.0 - smoothstep(0.024, 0.042, p.y);
    s += rest * (0.5 + 0.5 * sin(p.y * 1150.0 + sin(p.x * 330.0 + p.z * 260.0) * 1.6)) * 0.34;
    line = max(line, qSeam(p.y - 0.0236, w, px) * 0.8);
    line = max(line, qSeam(p.z - 0.0002, w * 0.8, px) * step(0.0232, ax) * 0.6);
  } else if (paint == 2.0 && p.y < 0.1185 && ax > 0.029) {
    // A hand: four fingers, parted from the knuckles down and a little apart at their tips.
    float z = p.z - 0.0016 + (0.1185 - p.y) * 0.06;
    float part = smoothstep(0.1172, 0.1135, p.y);
    line = max(line, max(qSeam(z, w * 0.8, px), max(qSeam(z - 0.003, w * 0.8, px), qSeam(z + 0.0029, w * 0.8, px))) * part);
    s += part * 0.12;
  } else if (paint < 0.5 && p.y < 0.0205) {
    // A shoe: laced, with a cap over the toes and light along the instep.
    float x = ax - ${f(FIGURE.hipX)};
    if (p.y > 0.0045) {
      line = max(line, qSeam(p.z - 0.0162 - x * x * 60.0, w, px) * 0.9);
      float lace = step(abs(x), 0.0034) * step(0.0055, p.z) * step(p.z, 0.0148);
      h += lace * step(0.52, fract(p.z * 460.0)) * 0.9;
      line = max(line, lace * (1.0 - step(0.52, fract(p.z * 460.0))) * 0.5);
      h += qFold(x - 0.0022, 0.0018) * qFold(p.z - 0.02, 0.0034) * 0.5;
    }
  }
  vec3 dim = c * vec3(0.56, 0.52, 0.64);
  vec3 lit = min(c * vec3(1.42, 1.36, 1.26) + 0.012, 1.0);
  c = mix(c, lit, clamp(h, 0.0, 1.0) * close);
  c = mix(c, dim, clamp(s, 0.0, 1.0) * close);
  return mix(c, dim * 0.8, clamp(line, 0.0, 1.0) * close * (1.0 - smoothstep(0.0009, 0.0026, px)) * 0.85);
}
#endif
`;
