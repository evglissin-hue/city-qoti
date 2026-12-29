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
import { FINGERS, fingerJoints, HAND } from './hands';
import { FOLD_GLSL, HEM } from './hem';
import { FIGURE, HEAD_CZ } from './rig';

const f = (v: number): string => v.toFixed(5);

/** A long sleeve's cuff, the end of a rolled one, and the belt, as the body has them (kits/figureBody.ts). */
const CUFF = [0.1356, 0.1392] as const;
const ROLL = [FIGURE.elbow - 0.005, FIGURE.elbow - 0.0008] as const;
const BELT = [0.1604, 0.1667] as const;
/** The trouser hem, and how much higher it rides on the instep than over the heel (half of it either way). */
const TROUSER_HEM = [0.0168, 0.0016] as const;
/** How much thicker a shoe's sole is under the heel, and along where it comes to that (kits/figureForm.ts). */
const HEEL = { lift: 0.0013, from: 0.005, to: -0.003 } as const;
/** The armhole's front edge across the trunk, and its heights. */
const HOLE = { x: 0.0231, low: 0.2005, top: 0.2162 } as const;

/** The vertex side, inside the near level's program only. */
export const TAILOR_VERTEX_HEAD = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
#endif
`;
export const TAILOR_VERTEX = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
  vQRest = vec4(position, paint);
  // (What a face's pixels need, facePaint.ts, is written where the head is moved.) On a body the same slots say what
  // its own cloth is: its seed, whether it is of an arm, and its bust (figureShape.ts: a blouse is not a shirt); its
  // trousers' cloth; its shirt, and a waistcoat over it; its skin, and long sleeves.
  {
    float qLimb = floor(rig + 0.5);
    float qArmOf = (qLimb > 0.5 && qLimb < 2.5) || (qLimb > 8.5 && qLimb < 10.5) || (qLimb > 12.5 && qLimb < 14.5) ? 1.0 : 0.0;
    float qBust = iFur.z < -0.5 ? mod(floor((-iFur.z - 1.0) / 65536.0), 8.0) / 7.0 : 0.0;
    vQWho = vec4(fract(iMotion.z * 0.31 + 0.07), qArmOf, qBust, 0.0);
    vQMood = vec4(qFur(qTintB), 0.0);
    vQLook = vec4(qCloth, iFur.y < 0.0 ? 1.0 : 0.0);
    vQHair = vec4(qFur(qTintA), iFur.x < 0.0 ? 1.0 : 0.0);
    vQEdge = -100.0;
  }
  // What this is of and how it is patterned rides in the paint's fraction, all of it less than a fifth: a garment's kind
  // (hem.ts) by the wearer's patterns, a blouse's and a skirt's; or, on a leg, that it is in a stocking.
  if (paint > 0.5 && paint < 1.5 || paint > 6.5 && paint < 7.5 && iFur.x < 0.0 || paint > 7.5 && paint < 8.5 && iFur.y >= 0.0) {
    float qLoose = rig < 0.5 || (rig > 5.5 && rig < 6.5) ? floor((rig - floor(rig + 0.5)) * 10.0 + 0.3) : 0.0;
    float qAbove = floor(fract(iMotion.z * 0.7313) * 9.0);
    float qBelow = floor(fract(iMotion.z * 0.3171 + 0.4) * 8.0);
    vQRest.w += (qLoose * 25.0 + (qAbove < 5.0 ? qAbove : 0.0) * 5.0 + (qBelow < 5.0 ? qBelow : 0.0)) * 0.0015;
  } else if (qStockinged(qLeggy)) vQRest.w += 0.1;
#endif
`;

/** The fragment side: qTailor(c) over the tinted cloth, skin or hair. */
export const TAILOR_FRAGMENT = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQRest;
float qSeam(float d, float w, float px) { return 1.0 - smoothstep(w, w + px, abs(d)); }
float qFold(float d, float w) { d /= w; return exp(-d * d); }
${FOLD_GLSL}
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
  bool bare = false;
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
  } else if (paint == 8.0) {
    // --- The shirt on the trunk (or the waistcoat over it): ax across, a round it from the front.
    float a = atan(p.x, p.z);
    vec3 own = c;
    // The set of the sleeve: a seam that curves from under the arm over the shoulder, a waistcoat's edge.
    float set = (p.y - ${f((HOLE.top + HOLE.low) / 2)}) / 0.0085;
    float hole = ax - ${f(HOLE.x - 0.0004)} - 0.0012 * pow(abs(set), 6.0);
    float seam = smoothstep(${f(HOLE.low - 0.0005)}, ${f(HOLE.low + 0.0035)}, p.y);
    if (vQLook.w > 0.5) c = mix(c, vQLook.rgb * 0.96, smoothstep(-px, px, hole) * seam);
    line = max(line, qSeam(hole, w, px) * seam * (vQLook.w > 0.5 ? 0.95 : 0.55));
    s += (1.0 - smoothstep(0.0, 0.0016, hole)) * step(0.0, hole) * seam * 0.25;
    if (back) {
      // The yoke across the shoulder blades, and the pleat that hangs from the middle of it.
      float yoke = 0.2052 - 3.0 * ax * ax;
      float shirt = 1.0 - vQLook.w;
      line = max(line, qSeam(p.y - yoke, w, px) * step(ax, ${f(HOLE.x)}) * shirt * 0.8);
      float under = clamp((yoke - p.y) / 0.03, 0.0, 1.0);
      s += step(p.y, yoke) * qFold(ax - 0.0032 - under * 0.0016, 0.001) * 0.6 * (1.0 - under * 0.9) * shirt;
      // The collar's fall, behind.
      float fall = 0.2179 + 9.4 * ax * ax - p.y;
      if (fall < 0.0) c = min(mix(c, vQLook.rgb, vQLook.w) * 1.07 + 0.012, 1.0);
      line = max(line, qSeam(fall, w, px) * 0.95);
      s += (1.0 - smoothstep(0.0, 0.0016, fall)) * step(0.0, fall) * 0.35;
      // A waistcoat's strap and buckle in the small of the back.
      line = max(line, (qSeam(p.y - 0.1772, w, px) + qSeam(p.y - 0.1748, w, px)) * step(ax, 0.0098) * vQLook.w * 0.8);
    } else {
      // The open neck, a V down to the first button, and the leaves of the collar beside it.
      float down = clamp((0.2226 - p.y) / 0.0136, 0.0, 1.0);
      float open = ax - 0.0064 * pow(1.0 - down, 0.8);
      float vest = 1.0;
      if (vQLook.w > 0.5) {
        // Over the shirt a waistcoat, cut lower.
        float cut = ax - 0.0125 * pow(clamp((p.y - 0.1852) / 0.034, 0.0, 1.0), 0.75);
        float lift = smoothstep(-px, px, cut);
        c = mix(vQLook.rgb * 0.96, c, lift);
        line = max(line, qSeam(cut - 0.0002, w * 1.2, px));
        s += (1.0 - lift) * (1.0 - smoothstep(0.0, 0.0022, -cut)) * 0.42;
        // Its two points, over the belt.
        float hem = p.y - 0.1694 + 0.16 * max(0.0, 0.0072 - abs(ax - 0.0052)) - 0.1 * max(0.0, 0.002 - ax);
        line = max(line, qSeam(hem, w, px) * step(ax, 0.017) * 0.9);
        vest = 1.0 - lift;
      }
      float leaf = max(open - 0.0046 - 0.004 * smoothstep(0.01, 0.0005, p.z), 0.2126 + 0.6 * abs(open - 0.003) - p.y);
      if (vest > 0.5 && open > 0.0 && leaf < 0.0) c = min(c * 1.07 + 0.012, 1.0);
      line = max(line, qSeam(leaf, w, px) * step(0.0, open) * vest * step(p.y, 0.2225));
      s += (1.0 - smoothstep(0.0, 0.0016, leaf)) * step(0.0, leaf) * step(0.0, open) * vest * 0.35;
      if (open < 0.0) {
        bare = true;
        c = vQHair.rgb * 0.95;
        s = 0.3 * (1.0 - smoothstep(0.0, 0.0022, -open)) + 0.12 * down;
        line = qSeam(open, w, px) * 0.75;
      } else {
        // The placket, stitched down one side.
        float shut = step(p.y, 0.2088);
        line = max(line, qSeam(p.x - 0.0031, w * 0.8, px) * 0.6 * shut);
        line = max(line, qSeam(p.x + 0.0031, w * 0.7, px) * 0.3 * shut);
        if (vQWho.z > 0.1) {
          // A blouse, gathered under the shoulders.
          float at = smoothstep(0.196, 0.2075, p.y) * smoothstep(0.2135, 0.209, p.y) * smoothstep(0.005, 0.0085, ax) * smoothstep(0.0215, 0.018, ax);
          s += at * (0.5 + 0.5 * sin(ax * 2600.0 + 3.0 * qTNoise(ax * 700.0 + 5.0))) * 0.42;
        } else if (vest > 0.5 && vQLook.w < 0.5 && vQWho.x > 0.4) {
          // A pocket on the heart's side.
          vec2 q = abs(vec2(p.x - 0.0124, p.y - 0.1938)) - vec2(0.0038 - max(0.0, 0.1905 - p.y) * 0.5, 0.0042);
          float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
          line = max(line, qSeam(box, w * 0.7, px) * 0.5);
          line = max(line, qSeam(p.y - 0.197, w * 0.6, px) * step(box, 0.0) * 0.45);
        }
      }
    }
    // From under the arm the cloth pulls toward the waist, twice and not alike, and hangs a little loose between.
    float t = clamp((0.199 - p.y) / 0.03, 0.0, 1.0);
    float side = p.x * (back ? -1.0 : 1.0) < 0.0 ? 1.0 : 0.7;
    float d1 = ax - mix(0.0262, 0.009 * side, t) - 0.0008 * sin(t * 7.0 + side * 9.0);
    float d2 = ax - mix(0.027, 0.0172 * side, t * t);
    float run = smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.7, 1.0, t));
    s += (qFold(d1, 0.0017) * 0.34 + qFold(d2, 0.0014) * 0.3) * run;
    h += (qFold(d1 + 0.0027, 0.0016) + qFold(d2 + 0.0023, 0.0014)) * 0.2 * run;
    // It blouses over the belt, in small gathers.
    float over = 1.0 - smoothstep(0.0, 0.0075, p.y - ${f(BELT[1])});
    s += over * (0.12 + 0.42 * qTNoise(a * 13.0 + vQWho.x * 40.0));
    h += qFold(p.y - 0.1742, 0.0022) * 0.3 * qTNoise(a * 9.0 + 9.0 + vQWho.x * 30.0);
    line = max(line, qSeam(p.y - ${f(BELT[1])}, w * 1.4, px) * 0.8);
  } else if (paint == 7.0 || (paint == 1.0 && vQWho.y > 0.5)) {
    // --- An arm: a round it from the front by the outside, inner the elbow's hollow.
    float a = atan(ax - ${f(FIGURE.shoulderX)} - (${f(FIGURE.shoulderY)} - p.y) * 0.06, p.z);
    float inner = 0.5 + 0.5 * cos(a + 0.35);
    bool sleeve = paint == 1.0 || vQHair.w > 0.5;
    if (sleeve) {
      // Creases that wrap the elbow from its hollow, and a slow twist in the cloth above and below.
      float bend = 1.0 - smoothstep(0.004, 0.0125, abs(p.y - ${f(FIGURE.elbow)} - 0.0012));
      float wrap = p.y - ${f(FIGURE.elbow)} + 0.0024 * (1.0 - inner);
      float folds = qFold(wrap - 0.0006, 0.0006) + qFold(wrap - 0.0042, 0.0007) * 0.75 + qFold(wrap + 0.0034, 0.0007) * 0.8 + qFold(wrap - 0.0083, 0.0008) * 0.4;
      s += bend * inner * folds * 0.62;
      h += bend * inner * (qFold(wrap - 0.0023, 0.0009) + qFold(wrap + 0.0015, 0.0008)) * 0.3;
      float tw = p.y * 190.0 + a * 1.3 * (p.x < 0.0 ? -1.0 : 1.0) + vQWho.x * 20.0;
      s += smoothstep(0.35, 1.0, sin(tw)) * 0.2 * smoothstep(0.209, 0.196, p.y);
      if (vQHair.w > 0.5) {
        // A cuff, buttoned at the back of the wrist, the sleeve gathered into it.
        float cuff = p.y - ${f(CUFF[1])};
        line = max(line, qSeam(cuff, w, px) * 0.85);
        s += (1.0 - smoothstep(0.0, 0.005, cuff)) * step(0.0, cuff) * (0.1 + 0.45 * qTNoise(a * 6.0 + vQWho.x * 17.0));
        h += step(cuff, 0.0) * 0.1;
        s += qFold(p.y - ${f(CUFF[0])}, 0.0005) * 0.5;
        h += (1.0 - smoothstep(0.0006, 0.0006 + px, length(vec2((abs(a) - 2.5) * 0.0036, cuff + 0.0018)))) * 0.9;
      } else {
        // Rolled: two turns of it above the elbow's hollow.
        float roll = p.y - ${f(ROLL[1])};
        line = max(line, max(qSeam(roll, w, px), qSeam(roll + 0.0021, w * 0.8, px) * 0.7) * 0.85);
        h += step(roll, 0.0) * 0.16;
      }
    } else {
      // The bare forearm: in the sleeve's shade at the top, a little blood at the elbow, a tendon at the wrist.
      s += (1.0 - smoothstep(0.0, 0.0042, ${f(ROLL[0])} - p.y)) * 0.55;
      s += qFold(a - 0.2, 0.3) * 0.08 * smoothstep(0.15, 0.138, p.y);
    }
  } else if (paint == 1.0 && p.y > ${f(FIGURE.waist)} && p.y < 0.2222) {
    // --- What is worn over the chest hangs a little loose, and that is all that is known of it here.
    float t = clamp((0.199 - p.y) / 0.03, 0.0, 1.0);
    float d1 = ax - mix(0.0265, 0.009, t);
    float run = smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.7, 1.0, t));
    s += qFold(d1, 0.0017) * 0.24 * run;
    h += qFold(d1 + 0.0027, 0.0016) * 0.16 * run;
  } else if (paint == 1.0 && p.y <= ${f(FIGURE.waist + 0.0045)} && p.y > 0.0355) {
    // What hangs from the waist: gathered at its band, falling in folds that open to the hem, where it is stitched. The
    // folds are the wardrobe's own (FOLD in hem.ts), so the shade lies where the cloth goes in.
    float a = atan(p.x, p.z);
    float u = (${f(FIGURE.hipY + 0.012)} - p.y) / ${f(FIGURE.hipY + 0.012 - HEM.foot)};
    if (made < 0.5) {
      vec2 fold = qFoldAt(a, u);
      float much = fold.y;
      float c1 = cos(fold.x + 0.25 * sin(p.y * 90.0 + a * 3.0));
      s += much * smoothstep(0.1, -1.0, c1) * 0.5;
      h += much * smoothstep(0.35, 1.0, c1) * 0.34;
      qFaceInk *= qFoldPen(c1, much);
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
  } else if (paint == 3.0 && p.y < 0.1608 && p.y > 0.0145) {
    // --- Trousers: the seat's seam and its two pockets, a fly, the pockets one's hands go in, a crease behind the
    // knee, a paler knee, and a hem turned up over the shoe.
    line = max(line, qSeam(p.x, w, px) * step(0.129, p.y) * 0.8);
    if (back) {
      vec2 q = abs(vec2(ax - 0.0142, p.y - 0.1462)) - vec2(0.0058 - (0.1512 - p.y) * 0.12, 0.0052);
      float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      line = max(line, qSeam(box, w * 0.8, px) * 0.8);
      line = max(line, qSeam(p.y - 0.1493, w * 0.7, px) * step(box, 0.0) * 0.7);
      s += (1.0 - smoothstep(0.0, 0.0016, abs(box))) * 0.2 * step(0.0, box);
      float knee = p.y + 0.0009 * cos((ax - 0.0165) * 260.0) - ${f(FIGURE.knee)};
      s += (qFold(knee, 0.0011) + qFold(knee - 0.0044, 0.001) * 0.6 + qFold(knee + 0.004, 0.001) * 0.5) * 0.5 * qFold(ax - 0.0161, 0.0075);
      // Under the seat the cloth falls from its fullest, in two soft folds each side.
      s += qFold(p.y - 0.1262 - 9.0 * (ax - 0.013) * (ax - 0.013), 0.0021) * smoothstep(0.0265, 0.018, ax) * 0.38;
      s += qFold(ax - 0.0022 - (0.128 - p.y) * 0.3, 0.0016) * step(p.y, 0.128) * smoothstep(0.106, 0.122, p.y) * 0.45;
    } else {
      line = max(line, qSeam(p.x - 0.0033 + max(0.0, 0.1445 - p.y) * 0.7, w * 0.8, px) * step(0.1415, p.y) * 0.7);
      line = max(line, qSeam((p.y - 0.1595) + (ax - 0.0125) * 0.72, w, px) * step(0.0125, ax) * step(ax, 0.0265) * 0.9);
      // It bags a little at the knee: paler on it, a fold under it.
      vec2 q = vec2(ax - 0.0161, p.y - 0.0765);
      h += qFold(length(q * vec2(1.0, 0.7)), 0.0062) * 0.26;
      s += qFold(p.y - 0.0672 - 30.0 * q.x * q.x, 0.0014) * qFold(q.x, 0.0062) * 0.34;
      // From the fork two folds draw across each thigh.
      float lap = 0.1325 - p.y;
      s += qFold(ax - 0.0052 - lap * 0.62, 0.0015) * step(0.0, lap) * smoothstep(0.023, 0.008, lap) * 0.42;
      s += qFold(ax - 0.0035 - lap * 1.3, 0.0013) * step(0.0, lap) * smoothstep(0.014, 0.004, lap) * 0.3;
      // Pressed, on whoever dresses with care.
      if (vQLook.w > 0.5) h += qSeam(ax - mix(0.0166, 0.0142, smoothstep(0.03, 0.11, p.y)), w * 1.4, px) * step(p.y, 0.125) * 0.5;
    }
    // Between the legs it is dim, and over the shoe the cloth has nowhere to go.
    s += (1.0 - smoothstep(0.0015, 0.0095, ax)) * smoothstep(0.129, 0.12, p.y) * 0.34;
    float hem = p.y - ${f(TROUSER_HEM[0])} - ${f(TROUSER_HEM[1])} * clamp(p.z * 120.0, -1.0, 1.0);
    float rest = 1.0 - smoothstep(0.004, 0.021, hem);
    s += rest * smoothstep(0.1, 1.0, sin(p.y * 940.0 + sin(p.x * 330.0 + p.z * 260.0) * 1.9 + vQWho.x * 9.0)) * 0.36;
    line = max(line, qSeam(hem - 0.0034, w * 0.9, px) * 0.75);
    line = max(line, qSeam(p.z - 0.0002, w * 0.8, px) * step(0.021, ax) * 0.5);
  } else if (paint == 2.0 && vQWho.y > 0.5 && p.y < ${f(FIGURE.wrist)}) {
    // --- A hand, by where it lies across it from the little finger to the thumb (u) and out of its back (v).
    // (From some steps off the pen leaves out the fingers' own edges, which would be all there was of them.)
    qFaceInk = 1.0 - 0.75 * smoothstep(0.0005, 0.0013, px);
    float t = (${f(FIGURE.wrist)} - p.y) / ${f(FIGURE.wrist - FIGURE.palm)};
    vec2 q = vec2(ax - ${f(FIGURE.wristX)} - ${f(FIGURE.palmX - FIGURE.wristX)} * t, p.z - 0.0009 - 0.0006 * min(t, 1.5));
    float u = q.y * ${f(Math.cos(HAND.turn))} - q.x * ${f(Math.sin(HAND.turn))};
    float v = q.x * ${f(Math.cos(HAND.turn))} + q.y * ${f(Math.sin(HAND.turn))};
    // The shade of a cuff, the blood in the knuckles, the dark between the fingers.
    s += (1.0 - smoothstep(0.0, 0.0034, ${f(FIGURE.wrist)} + 0.0012 - p.y)) * 0.4 * vQHair.w;
    c *= mix(vec3(1.0), vec3(1.03, 0.86, 0.82), qFold(p.y - 0.119, 0.0022) * step(0.0, v) * 0.6 + smoothstep(0.112, 0.107, p.y) * 0.5);
    if (u < 0.0061 && p.y < 0.1195) {
${FINGERS.map((k, i) => {
  const { joints } = fingerJoints(k);
  const [near, far] = [joints[0]!, joints[1]!];
  const tip = [far[0] - k.bones[2] * Math.cos(k.curl[2]), far[1] - k.bones[2] * Math.sin(k.curl[2])];
  const slope = (tip[1]! - far[1]) / (tip[0]! - far[0]);
  return `      if (abs(u - ${f(k.at)}) < ${f(k.wide)}) {
        // (${['The first', 'The middle', 'The ring', 'The little'][i]} finger: a crease at its joint, a nail at its end.)
        s += (qFold(p.y - ${f(near[0])}, 0.0003) * 0.35 + qFold(p.y - ${f(far[0])}, 0.00025) * 0.25) * step(${f((near[1] + far[1]) / 2)}, v);
        float nail = max(abs(u - ${f(k.at)}) - ${f(k.wide * 0.6)}, abs(p.y - ${f(far[0] * 0.42 + tip[0]! * 0.58)}) - 0.0008);
        h += (1.0 - smoothstep(-px, px, nail)) * step(${f(far[1] + 0.0004)} + (p.y - ${f(far[0])}) * ${f(slope)}, v) * 0.42;
      }`;
}).join('\n')}
    }
  } else if (paint == 2.0 && p.y > 0.21) {
    // --- The neck: in the shade of the jaw.
    s += smoothstep(0.2245, 0.2285, p.y) * 0.3 + (1.0 - smoothstep(0.2238, 0.2252, p.y)) * 0.25;
  } else if (paint < 0.5 && p.y < 0.0235 && ax < 0.0275 && vQWho.y < 0.5) {
    // --- A shoe: laced, with a cap over the toes, a counter behind and light along the instep. It is turned out.
    vec2 q = vec2(ax - ${f(FIGURE.hipX)}, p.z - ${f(FIGURE.ankleZ)});
    q = vec2(q.x * 0.99 - q.y * 0.1395, q.x * 0.1395 + q.y * 0.99 + ${f(FIGURE.ankleZ)});
    float welt = p.y - 0.0028 - ${f(HEEL.lift)} * (1.0 - smoothstep(${f(HEEL.to)}, ${f(HEEL.from)}, q.y));
    if (welt > -0.0004) {
      float cap = q.y - 0.0176 - q.x * q.x * 70.0;
      line = max(line, qSeam(cap, w, px) * 0.85 * step(0.25, vQWho.x));
      line = max(line, qSeam(q.y + 0.0045 + (p.y - 0.004) * 0.25, w * 0.8, px) * 0.6 * step(p.y, 0.014));
      float lace = step(abs(q.x), 0.0031) * step(0.0062, q.y) * step(q.y, 0.0142);
      float thread = fract(q.y * 430.0 + abs(q.x) * 60.0);
      h += lace * step(0.55, thread) * 0.7;
      line = max(line, lace * (1.0 - step(0.55, thread)) * 0.5);
      line = max(line, qSeam(abs(q.x) - 0.0033, w * 0.8, px) * step(0.005, q.y) * step(q.y, 0.0146) * 0.8);
      h += qFold(q.x - 0.002, 0.002) * qFold(q.y - 0.0205, 0.003) * 0.6;
      s += qFold(welt, 0.0008) * 0.4;
    }
  } else if (paint < 0.5 && p.y > ${f(BELT[0] - 0.0004)} && p.y < ${f(BELT[1] + 0.0004)} && max(c.r, c.g) < 0.2 && pow(ax / 0.02275, 2.2) + pow(abs(p.z) / (back ? 0.01145 : 0.0149), 2.2) < 1.1) {
    // (Close on the waist: a strap or a satchel at that height stands further out.)
    // --- The belt, its edges stitched, held by loops of the trousers' cloth.
    float a = atan(p.x, p.z);
    float mid = abs(p.y - ${f((BELT[0] + BELT[1]) / 2)});
    float loop = min(abs(abs(a) - 0.62), min(abs(abs(a) - 1.75), abs(abs(a) - 2.75))) * 0.018;
    if (loop < 0.0009) c = vQMood.rgb * 0.8;
    line = max(line, qSeam(loop - 0.0009, w * 0.7, px) * 0.7);
    h += qFold(mid - 0.0021, 0.0003) * 0.4 * step(0.0011, loop);
    line = max(line, qSeam(mid - ${f((BELT[1] - BELT[0]) / 2)}, w * 1.2, px));
  }
  if (above > 0.5 && !bare && ((made < 0.5 && p.y > 0.1695 && p.y < 0.2212) || made == 2.0) && (paint == 1.0 || paint == 7.0 || paint == 8.0)) {
    // And in some shirts, and coats: a stripe down them, a small check, a fine line round, or a fleck in the wool.
    bool arm = paint == 7.0 || vQWho.y > 0.5;
    float turns = arm ? atan(p.z, ax - 0.0338) * 8.0 : atan(p.x, p.z) * 30.0;
    float fade = 1.0 - smoothstep(0.0006, 0.0015, px);
    if (above == 1.0) h += fade * smoothstep(0.55, 0.8, cos(turns)) * 0.3;
    else if (above == 2.0) s += fade * (smoothstep(0.0, 0.4, cos(turns * 0.8)) + smoothstep(0.0, 0.4, cos(p.y * 1000.0))) * 0.13;
    else if (above == 3.0) s += fade * smoothstep(0.7, 0.9, cos(p.y * 1500.0)) * 0.24;
    else h += fade * smoothstep(0.72, 0.9, qTNoise(turns * 2.3 + 40.0) * qTNoise(p.y * 1900.0 + 9.0) * 1.7) * 0.4;
  }
  if ((paint == 1.0 || paint == 7.0 || paint == 8.0) && abs(p.y - 0.205) < 0.0095 && abs(ax - 0.0276) < 0.0072) {
    // In the pit of an arm the shirt folds into itself as the arm turns: a soft shade, and no pen, which would ring
    // each little side of each fold.
    // (Up the front of the shoulder too, as far as the crease goes.)
    float up = clamp(p.y, 0.202, 0.2082);
    float pit = 1.0 - smoothstep(0.0018, 0.006, length(vec2(ax - 0.0268 - (up - 0.202) * 0.25, p.y - up)));
    qFaceInk *= 1.0 - pit;
    s += 0.3 * pit * smoothstep(0.2095, 0.203, p.y);
  }
  vec3 dim = c * vec3(0.56, 0.52, 0.64);
  vec3 lit = min(c * vec3(1.42, 1.36, 1.26) + 0.012, 1.0);
  c = mix(c, lit, clamp(h, 0.0, 1.0) * close);
  c = mix(c, dim, clamp(s, 0.0, 1.0) * close);
  return mix(c, dim * 0.8, clamp(line, 0.0, 1.0) * close * (1.0 - smoothstep(0.0009, 0.0026, px)) * 0.85);
}
#endif
`;
