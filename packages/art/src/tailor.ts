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
import { FOLD, HEM } from './hem';
import { FIGURE, HEAD_CZ } from './rig';

const f = (v: number): string => v.toFixed(5);

/** The vertex side, inside the near level's program only. */
export const TAILOR_VERTEX_HEAD = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
#endif
`;
export const TAILOR_VERTEX = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
  vQRest = vec4(position, paint);
  // What this is of and how it is patterned rides in the paint's fraction, all of it less than a fifth: a garment's kind
  // (hem.ts) by the wearer's patterns, a blouse's and a skirt's; or, on a leg, that it is in a stocking.
  if (paint > 0.5 && paint < 1.5 || paint > 6.5 && paint < 7.5 && iFur.x < 0.0) {
    float qLoose = rig < 0.5 || (rig > 5.5 && rig < 6.5) ? floor((rig - floor(rig + 0.5)) * 10.0 + 0.3) : 0.0;
    float qAbove = floor(fract(iMotion.z * 0.7313) * 9.0);
    float qBelow = floor(fract(iMotion.z * 0.3171 + 0.4) * 8.0);
    vQRest.w += (qLoose * 25.0 + (qAbove < 5.0 ? qAbove : 0.0) * 5.0 + (qBelow < 5.0 ? qBelow : 0.0)) * 0.0015;
  } else if (qStockinged(qLeggy)) vQRest.w += 0.1;
  // (What a face's pixels need, facePaint.ts, is written where the head is moved.)
  vQWho = vec4(0.0); vQMood = vec4(0.0); vQLook = vec4(0.0); vQHair = vec4(0.0); vQEdge = -100.0;
#endif
`;

/** The fragment side: qTailor(c) over the tinted cloth, skin or hair. */
export const TAILOR_FRAGMENT = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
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
  // (See the vertex side: what garment this is, and its two patterns.)
  float code = floor((vQRest.w - paint) / 0.0015 + 0.5);
  float made = floor(code / 25.0);
  float above = floor(mod(code, 25.0) / 5.0);
  float below = mod(code, 5.0);
  if (p.y > 0.2215 && paint > 2.5 && paint < 6.5) {
    // Hair: combed from the crown, each lock its own tone, with the light lying across it in a broken band.
    float a = atan(p.x, p.z - ${f(HEAD_CZ)});
    float fall = (0.2685 - p.y) * 60.0;
    float lock = qTNoise(a * 9.0 + 0.7 * sin(fall * 1.3 + a * 2.0) + 20.0);
    float strand = qTNoise(a * 34.0 + 1.1 * sin(fall * 2.1 + a * 3.0) + 60.0);
    s = 0.34 * (1.0 - lock) + 0.26 * (1.0 - strand);
    float ring = 0.2572 + 0.0014 * sin(a * 7.0) + 0.0022 * (strand - 0.5);
    h = qFold(p.y - ring, 0.0026) * (0.35 + 0.65 * step(0.45, lock)) * 0.55;
    if (vQWho.w > 0.5) {
      // Curls instead of locks: small rings, dark between them, a little light on each.
      vec2 k = vec2(a * 15.0, p.y * 1000.0 + p.z * 200.0);
      float ringlet = sin(k.x * 2.6 + 1.9 * sin(k.y * 1.7)) * sin(k.y * 2.9 + 1.9 * sin(k.x * 1.5 + 2.0));
      s = 0.42 * smoothstep(0.1, -0.7, ringlet) + 0.12 * (1.0 - lock);
      h = 0.3 * smoothstep(0.35, 0.95, ringlet) * smoothstep(0.24, 0.262, p.y);
    }
    // At its edge it thins down onto the skin, hair by hair, and the skin there is in its shade.
    if (vQEdge > -90.0 && vQEdge < 5.0) {
      float at = vQEdge + 0.8 * (qTNoise(a * 9.0 + 3.0) - 0.5) + 0.55 * (qTNoise(a * 130.0 + p.y * 900.0) - 0.5);
      vec3 scalp = vQHair.rgb * mix(vec3(1.0), vec3(0.52, 0.4, 0.4), paint == 3.0 || paint == 6.0 ? (0.3 + 0.1 * clamp(vQEdge, 0.0, 2.0)) * (1.0 - vQMood.x) : 0.05);
      float cover = smoothstep(0.0, 1.6, at);
      // (Round a bald crown the scalp has no such shade, and it goes on under what hair is left: let it show.)
      if (cover < 0.01 && vQMood.x > 0.5) discard;
      c = mix(scalp, c, cover);
    }
  } else if (vQEdge > -90.0 && paint == 2.0) {
    // The head's skin: a face before, and behind only the shade under its hair.
    if (p.z > 0.003) return qFacePaint(c, p);
    s = 0.3 * exp(-max(0.0, vQEdge) * 0.75);
  } else if (made == 4.0 && paint == 1.0) {
    // What goes round a neck and over the shoulders: soft creases round it, and a knit in the light.
    float a = atan(p.x, p.z);
    s += 0.3 * qTNoise(a * 5.0 + p.y * 420.0 + 7.0) * smoothstep(0.35, 0.8, qTNoise(p.y * 900.0 + a * 2.2));
    h += 0.16 * (0.5 + 0.5 * sin(p.y * 2300.0 + sin(a * 60.0) * 0.8)) * (1.0 - smoothstep(0.0005, 0.0011, px));
  } else if (made == 1.0 && paint == 1.0 && p.y > 0.166) {
    // An apron's bib and band: hemmed along its top, stitched round, and nothing of the blouse under it.
    line = max(line, qSeam(p.y - 0.2022, w * 0.7, px) * 0.45);
    line = max(line, qSeam(p.y - 0.1704, w * 0.7, px) * 0.6);
    s += (1.0 - smoothstep(0.0, 0.006, p.y - 0.1704)) * step(0.1704, p.y) * 0.3 * qTNoise(p.x * 900.0 + 5.0);
  } else if (made == 2.0 && paint == 1.0 && p.y > 0.1495) {
    // A coat above its skirts: a seam down the middle of the back and two that come in from under the arms to the waist,
    // the seam of the waist itself, stitching along the front's edge, and its cloth pressed: the light lies broad on it.
    if (back) {
      line = max(line, qSeam(p.x, w * 0.8, px) * step(p.y, 0.2168) * step(0.0022, abs(p.y - 0.1682)) * 0.75);
      float in1 = mix(0.0098, 0.0218, smoothstep(0.172, 0.21, p.y));
      line = max(line, qSeam(ax - in1, w * 0.8, px) * step(p.y, 0.2125) * step(0.1718, p.y) * 0.62);
      s += qFold(ax - in1 + 0.0012, 0.0016) * 0.22 * step(p.y, 0.2125) * step(0.1718, p.y);
      h += qFold(ax - in1 * 0.55, 0.0035) * 0.14 * smoothstep(0.176, 0.19, p.y);
      line = max(line, qSeam(abs(p.y - 0.1682) - 0.0025, w * 0.6, px) * step(ax, 0.0198) * 0.35);
      s += (1.0 - smoothstep(0.0, 0.0016, 0.1648 - p.y)) * step(p.y, 0.1648) * step(ax, 0.0205) * 0.5;
    } else {
      line = max(line, qSeam(p.x + 0.0008, w * 0.7, px) * step(p.y, 0.1885) * 0.6);
      s += qFold(p.x + 0.0026, 0.0011) * 0.35 * step(p.y, 0.1885);
    }
    float a = atan(p.x, p.z);
    s += qFold(p.y - 0.1722 - 0.0012 * sin(a * 7.0), 0.0016) * 0.3 * step(back ? 0.02 : 0.004, ax);
    line = max(line, qSeam(p.y - 0.1664, w, px) * step(back ? 0.0205 : 0.0, ax) * 0.7);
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
  } else if (paint == 1.0 && p.y <= ${f(FIGURE.waist + 0.0045)} && p.y > 0.0355) {
    // What hangs from the waist: gathered at its band, falling in folds that open to the hem, where it is stitched. The
    // folds are the wardrobe's own (FOLD in hem.ts), so the shade lies where the cloth goes in.
    float a = atan(p.x, p.z);
    float u = (${f(FIGURE.hipY + 0.012)} - p.y) / ${f(FIGURE.hipY + 0.012 - HEM.foot)};
    if (made < 0.5) {
      float v = (a + ${f(FOLD.two)} * sin(2.0 * a + ${f(FOLD.twoAt)}) + ${f(FOLD.three)} * sin(3.0 * a + ${f(FOLD.threeAt)})) * ${f(FOLD.n)};
      float from = 0.12 + 0.3 * (0.5 + 0.5 * sin(floor(v / 6.28318 + 0.5) * 2.4 + 0.7));
      float much = smoothstep(from, from + 0.62, u);
      float c1 = cos(v + 0.25 * sin(p.y * 90.0 + a * 3.0));
      s += much * smoothstep(0.1, -1.0, c1) * 0.5;
      h += much * smoothstep(0.35, 1.0, c1) * 0.34;
      // (A fold's far flank turns from the eye, but it is no edge of hers: the pen is lifted there.)
      qFaceInk *= 1.0 - smoothstep(0.02, 0.3, much) * smoothstep(0.9, 0.35, c1);
      // The gathers under the band, and small folds that die before the knee.
      float g = qTNoise(a * 17.0 + 5.0 + p.y * 30.0);
      float drop = 0.012 + 0.03 * qTNoise(a * 9.0 + 2.0);
      float in1 = (1.0 - smoothstep(0.0, drop, 0.1602 - p.y)) * step(p.y, 0.1602);
      s += in1 * smoothstep(0.55, 0.15, g) * 0.55;
      h += in1 * smoothstep(0.6, 0.95, g) * 0.3;
      line = max(line, qSeam(p.y - 0.1602, w, px) * 0.8);
      line = max(line, qSeam(p.y - 0.0405, w * 0.8, px) * 0.6);
    } else if (made == 1.0) {
      float c1 = cos(7.4 * a + 0.5);
      s += smoothstep(0.0, -1.0, c1) * 0.34 * u;
      h += smoothstep(0.3, 1.0, c1) * 0.2 * u;
      s += (1.0 - smoothstep(0.0, 0.016, 0.1655 - p.y)) * smoothstep(0.6, 0.2, qTNoise(a * 15.0 + 3.0)) * 0.45;
      // Two pockets, and the hem's stitches.
      vec2 q = abs(vec2(ax - 0.0112, p.y - 0.1335)) - vec2(0.0062, 0.0068);
      float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      line = max(line, qSeam(box, w * 0.6, px) * step(p.y, 0.1396) * 0.26);
      s += qFold(p.y - 0.1398, 0.0007) * step(abs(ax - 0.0112), 0.0062) * 0.55;
    } else {
      // A coat's skirts and a cloak: heavy cloth, its folds few and long.
      float turn = made == 2.0 ? 6.0 * (3.14159 - abs(a)) - 1.2 : 9.0 * (a - 3.14159) + 0.6 * sin(2.0 * a);
      float where = smoothstep(1.4, 2.4, abs(a)) * smoothstep(0.0, 0.6, u);
      s += where * smoothstep(0.1, -1.0, cos(turn)) * 0.42;
      h += where * smoothstep(0.4, 1.0, cos(turn)) * 0.22;
      if (made == 2.0) {
        // Stitched along the vent, the fronts' edges and the hem.
        line = max(line, qSeam(ax - 0.0021, w * 0.6, px) * step(p.z, 0.0) * step(p.y, 0.133) * 0.28);
        line = max(line, qSeam(p.x, w * 0.8, px) * step(p.z, 0.0) * 0.75);
        line = max(line, qSeam(p.y - 0.0828, w * 0.7, px) * 0.5);
        float flap = step(0.0, p.z) * step(0.0168, ax) * step(ax, 0.0288);
        s += flap * qFold(p.y - 0.1443, 0.0012) * 0.8;
      }
    }
    if (made < 0.5) {
      // A quiet pattern in some: stripes down it, a check, rows of sprigs, or two lines round over the hem.
      float fade = 1.0 - smoothstep(0.0007, 0.0018, px);
      float turns = a * 15.0;
      if (below == 1.0) h += fade * smoothstep(0.62, 0.8, cos(turns * 2.0)) * 0.34;
      else if (below == 2.0) s += fade * (smoothstep(0.1, 0.4, cos(turns * 1.6)) + smoothstep(0.1, 0.4, cos(p.y * 700.0))) * 0.16;
      else if (below == 3.0) h += fade * (qFold(p.y - 0.0585, 0.0011) + qFold(p.y - 0.0632, 0.0007)) * 0.55;
      else if (below == 4.0) {
        float row = floor(p.y * 118.0);
        vec2 q = vec2(fract(turns * 0.9 + 0.5 * mod(row, 2.0)) - 0.5, fract(p.y * 118.0) - 0.5) * vec2(0.0026, 0.0085);
        h += fade * (1.0 - smoothstep(0.0007, 0.0012, length(q))) * 0.75;
      }
    }
  } else if (paint == 3.0 && p.y < 0.1608 && vQRest.w > 3.05) {
    // A stocking: knitted, a seam up the back of the calf, its shade round the leg.
    s += 0.16 * (0.5 + 0.5 * sin(p.y * 2600.0)) * (1.0 - smoothstep(0.0004, 0.0009, px));
    line = max(line, qSeam(ax - ${f(FIGURE.hipX)}, w * 0.8, px) * step(p.z, 0.0) * 0.4);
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
  if (above > 0.5 && ((made < 0.5 && p.y > 0.1695 && p.y < 0.2212) || made == 2.0) && (paint == 1.0 || paint == 7.0)) {
    // And in some shirts, and coats: a stripe down them, a small check, a fine line round, or a fleck in the wool.
    bool arm = paint == 7.0 || (made < 0.5 && ax > 0.0275 && p.y < 0.2135);
    float turns = arm ? atan(p.z, ax - 0.0338) * 8.0 : atan(p.x, p.z) * 30.0;
    float fade = 1.0 - smoothstep(0.0006, 0.0015, px);
    if (above == 1.0) h += fade * smoothstep(0.55, 0.8, cos(turns)) * 0.3;
    else if (above == 2.0) s += fade * (smoothstep(0.0, 0.4, cos(turns * 0.8)) + smoothstep(0.0, 0.4, cos(p.y * 1000.0))) * 0.13;
    else if (above == 3.0) s += fade * smoothstep(0.7, 0.9, cos(p.y * 1500.0)) * 0.24;
    else h += fade * smoothstep(0.72, 0.9, qTNoise(turns * 2.3 + 40.0) * qTNoise(p.y * 1900.0 + 9.0) * 1.7) * 0.4;
  }
  vec3 dim = c * vec3(0.56, 0.52, 0.64);
  vec3 lit = min(c * vec3(1.42, 1.36, 1.26) + 0.012, 1.0);
  c = mix(c, lit, clamp(h, 0.0, 1.0) * close);
  c = mix(c, dim, clamp(s, 0.0, 1.0) * close);
  return mix(c, dim * 0.8, clamp(line, 0.0, 1.0) * close * (1.0 - smoothstep(0.0009, 0.0026, px)) * 0.85);
}
#endif
`;
