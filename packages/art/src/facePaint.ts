// The near figures' faces, drawn. The head's skin (kits/headForm.ts) has a face's form and no features painted on
// it; this moves that form (who somebody is, and what their face is doing: expressions.ts) in the vertex shader, and
// paints the eyes, the lids, the brows, the lips and the lines on the skin's own pixels in the fragment shader, by
// where each pixel lies on the face at rest. So a lid closes without a lid's mesh, a line is as fine as the screen
// is, and none of it costs an attribute, a triangle or a draw.
//
// Lengths in the shader's face code are thousandths of a figure unit, as in headForm.ts.
import { FEATURES, LIP_GAP, NECK_TOP, UNDER_HAT } from './kits/headForm';
import { HEAD_CZ, RIG, RIG_PIVOTS } from './rig';

const f = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(5))));
const F = FEATURES;

/** How far things go at the most: the jaw down, a mouth's corner out and up, a brow up. */
export const FACE_REACH = { jaw: 3.3, corner: 1.25, brow: 1.15 } as const;

/**
 * Hair under a hat lies flat, at every level that has a head of its own: a head's instance color says there is one
 * (`headTint` in kits/residents.ts, a crown worn at three quarters), and `underHat` in headForm.ts is this sum.
 */
export const HATTED = /* glsl */ `
  if (instanceColor.b > 0.5 && instanceColor.b < 0.9 && qHb > 0.5 && ((paint > 2.5 && paint < 3.5) || (paint > 5.5 && paint < 6.5))) {
    const vec3 qMid = vec3(${UNDER_HAT.mid.map(f).join(', ')});
    vec3 qOff = transformed - qMid;
    float qFar = length(qOff / vec3(${UNDER_HAT.half.map(f).join(', ')}));
    transformed = qMid + qOff * mix(1.0, min(1.0, ${f(UNDER_HAT.most)} / qFar), smoothstep(${f(UNDER_HAT.from)}, ${f(UNDER_HAT.full)}, transformed.y));
  }
`;

/** The lips' line and edges at a place across the mouth, as `lipEdges` in headForm.ts has them. */
const LIPS = /* glsl */ `
vec3 qLipEdges(float ax) {
  float c = min(1.0, ax / ${f(F.mouthW)});
  float line = ${f(F.mouthY)};
  float top = line + ${f(F.lipUp)} * pow(max(0.0, 1.0 - c * c), 0.85) - 0.3 * exp(-ax * ax / 0.5625) * (1.0 - c);
  float low = line - ${f(F.lipLow)} * pow(max(0.0, 1.0 - c * c), 0.75);
  return vec3(line, top, low);
}
`;

/**
 * The head's own functions, after the rig's and expressions.ts' (inside the near level's program only), and what they
 * tell its pixels. `vQWho`: a woman, a child, freckles, how squarely the head's round is seen (on hair: curls).
 * `vQMood`: the smile, the jaw, the purse, the lids (on hair, x: beside a bald crown). `vQLook`: the gaze across and
 * up, the frown, the seed. `vQHair`: the brows' color (on hair: the skin's) and how gray they are. `vQEdge`: how far
 * the hair's edge is, thousandths of a figure unit; -100 is no head of ours.
 */
export const FACE_MOVE = /* glsl */ `
#ifdef Q_RESIDENT_NEAR
varying vec4 vQWho;
varying vec4 vQMood;
varying vec4 vQLook;
varying vec4 vQHair;
varying float vQEdge;
${LIPS}
float qHill(float x, float y) { return exp(-x * x - y * y); }
/** Which way the camera is from the head, as the head has turned and nodded. */
vec3 qSeen;
/** Where the eyes are turned (across to the figure's left, and up), each -1 to 1. */
vec2 qGaze() {
  mat4 at = modelMatrix * instanceMatrix;
  vec3 to = cameraPosition - (at * vec4(0.0, ${f(F.eyeY / 1000)}, 0.0, 1.0)).xyz;
  float far = length(to);
  to = normalize(transpose(mat3(at)) * to);
  // As the head has turned and nodded.
  float c = cos(qHy), s = sin(qHy);
  to = vec3(to.x * c - to.z * s, to.y, to.x * s + to.z * c);
  c = cos(qHx); s = sin(qHx);
  to = vec3(to.x, to.y * c + to.z * s, to.z * c - to.y * s);
  qSeen = to;
  // For a few seconds at a time at whoever stands before them, the player on the evening walk included, and between
  // times at the lane, a hand, the sky.
  float slot = floor(uTime * 0.31 + iMotion.z * 1.7);
  float mood = qDice(slot + iMotion.z);
  vec2 idle = vec2(fract(mood * 7.31) - 0.5, (fract(mood * 13.7) - 0.62) * 0.6) * 1.5;
  float free = 1.0 - min(1.0, abs(qLook) * 1.6);
  float met = step(mood, 0.68) * step(0.35, to.z) * step(far, 9.0) * step(0.5, free);
  vec2 gaze = mix(idle * vec2(1.0, mix(0.4, 1.0, free)), clamp(to.xy / max(to.z, 0.35), vec2(-1.0), vec2(1.0)), met);
  gaze.y = clamp(gaze.y * free + qLook, -1.0, 1.0);
  return gaze;
}
/**
 * A point of the head (figure units, at rest) as this face has it and as it is now. Who it is comes with the
 * instance: a child by the head's scale, a woman by the mustache's switch (below a half: none, headSwitches), the
 * old by the gray of their hair, and the rest, a nose, a jaw, the eyes' distance, by the figure's seed.
 */
vec3 qFace(vec3 rest) {
  vec3 q = rest * 1000.0;
  float side = q.x < 0.0 ? -1.0 : 1.0;
  float ax = abs(q.x);
  float y = q.y;
  float seed = iMotion.z;
  float woman = 0.0;
#ifdef USE_INSTANCING_COLOR
  woman = step(0.1, instanceColor.g) * step(instanceColor.g, 0.5);
#endif
  float kid = smoothstep(1.22, 1.29, qUnpackScale(iFur.z).y);
  woman *= 1.0 - kid;
  float man = (1.0 - woman) * (1.0 - kid);
  vec4 own = fract(seed * vec4(1.37, 2.93, 5.11, 8.71) + vec4(0.13, 0.41, 0.77, 0.29)) * 2.0 - 1.0;
  own *= mix(1.0, 0.45, kid);
  vQWho = vec4(woman, kid, 0.0, 0.0);
  vec3 d = vec3(0.0);
  float front = smoothstep(5.0, 11.0, q.z);
  // --- Who it is. The jaw and the chin.
  float jaw = 1.0 - smoothstep(231.0, 242.0, y);
  float across = 0.035 * man - 0.075 * woman - 0.1 * kid + 0.045 * own.x;
  d.x += ax * across * jaw * smoothstep(-6.0, 2.0, q.z) * smoothstep(${f(NECK_TOP - 0.2)}, ${f(NECK_TOP + 0.1)}, y + q.z * 0.4);
  float low_ = 1.0 - smoothstep(228.5, 234.0, y);
  float chin = low_ * smoothstep(-2.0, 8.0, q.z);
  d.y -= chin * (0.55 * man - 0.25 * woman + 0.4 * own.y);
  // A child's is short, and what closes the head under it, inside the neck, comes up with it: seen from in front the
  // jaw's underside stays behind the chin.
  d.y += 1.2 * kid * low_ * smoothstep(3.0, 12.0, q.z);
  float under = kid * step(0.0, q.z) * step(ax, 1.0) * step(y, 227.1);
  d.y = mix(d.y, 1.5, under);
  d.z += chin * front * (0.5 * man - 0.35 * woman - 0.7 * kid) * exp(-ax * ax / 36.0);
  // A child's head draws in behind to its thin neck.
  float nape = kid * smoothstep(${f(NECK_TOP - 0.2)}, ${f(NECK_TOP + 0.1)}, y) * (1.0 - smoothstep(230.0, 237.0, y)) * (1.0 - smoothstep(-7.0, 3.0, q.z));
  d.z += nape * 1.6;
  // The brow's ridge.
  d.z += front * (0.35 * man - 0.35 * woman - 0.5 * kid) * qHill((y - 250.8) / 2.0, ax / 11.0);
  // The nose: how far it stands out, how long and how broad it is.
  float nose = smoothstep(237.8, 239.6, y) * (1.0 - smoothstep(241.5, 248.5, y));
  float ridge = nose / (1.0 + ax * ax * 0.28);
  d.z += ridge * (0.35 * man - 0.45 * woman - 1.25 * kid + 0.55 * own.z);
  float tip = qHill(ax / 4.2, (y - 240.4) / 2.2);
  d.y += tip * (0.3 * woman + 0.3 * kid - 0.25 * man - 0.4 * own.w);
  d.x += ax * tip * (0.06 * man - 0.09 * woman - 0.14 * kid + 0.1 * own.y);
  // The eyes: how large, and how far apart; a child's larger and a little lower on the face.
  vec2 e = vec2(ax - ${f(F.eyeX)}, y - ${f(F.eyeY)});
  float round_ = 1.0 - smoothstep(0.55, 1.0, length(e / vec2(5.6, 4.6)));
  e *= 0.05 + 0.045 * woman + 0.18 * kid + 0.045 * own.y;
  d.xy += e * round_;
  d.x += round_ * 0.22 * own.z;
  float brow = smoothstep(243.0, 247.0, y) * (1.0 - smoothstep(252.5, 257.0, y)) * front;
  d.y -= 1.15 * kid * brow;
  // Rounder cheeks for a child, a woman's a little; the old have hollows under the bone and a fold at the jaw.
  float gray = 0.0;
  {
    vec3 hair = qFur(iFur.y < 0.0 ? -iFur.y - 1.0 : iFur.y);
    float hi = max(hair.r, max(hair.g, hair.b));
    float lo = min(hair.r, min(hair.g, hair.b));
    gray = smoothstep(0.12, 0.3, hi) * (1.0 - smoothstep(0.12, 0.34, (hi - lo) / max(hi, 0.001)));
    // What the brows are painted in: the hair's color, a dark one on fair hair and a gray one on white.
    // Red hair has freckles.
    vQWho.z = smoothstep(0.1, 0.2, hair.r) * smoothstep(3.0, 5.0, hair.r / max(hair.b, 0.001)) * (1.0 - smoothstep(0.42, 0.62, hair.g / max(hair.r, 0.001)));
    float light = dot(hair, vec3(0.3, 0.55, 0.15));
    vQHair.rgb = mix(hair * 0.62, hair * vec3(0.4, 0.34, 0.3), smoothstep(0.12, 0.42, light) * (1.0 - gray));
  }
  d.z += front * (0.9 * kid + 0.25 * woman) * qHill((ax - 8.0) / 3.6, (y - 239.6) / 3.4);
  d.z -= front * 0.45 * gray * qHill((ax - 9.0) / 2.4, (y - 237.2) / 2.8);
  d.x += 0.4 * gray * qHill((ax - 9.0) / 3.0, (y - 232.0) / 2.2);
  // The mouth's breadth.
  float mouth = qHill(ax / 7.0, (y - ${f(F.mouthY)}) / 3.6);
  d.x += ax * mouth * (0.03 * man - 0.03 * woman - 0.12 * kid + 0.07 * own.w);
  // --- What it is doing.
  float smile = qSmile;
  float open = max(0.0, qOpen);
  float press = max(0.0, -qOpen);
  float purse = qPurse;
  vec3 lips = qLipEdges(ax);
  float c = min(1.0, ax / ${f(F.mouthW)});
  // The jaw goes down as one from the line between the lips; out past the corners the cheek stretches.
  float band = 0.03 + max(0.0, ax - ${f(F.mouthW - 0.1)}) * 0.8;
  float low = 1.0 - smoothstep(lips.x - band, lips.x + band, y);
  float hinge = clamp((q.z - 1.0) / 14.0, 0.0, 1.0);
  float shape = mix(1.0 - c * c, 1.0, smoothstep(0.0, 5.0, lips.x - y));
  float drop = open * ${f(FACE_REACH.jaw)} * low * hinge * shape;
  d.y -= drop;
  d.z -= drop * 0.3;
  // The line between them has a bow: down in the middle, up a little at its ends.
  d.y += (0.2 * c * c - 0.22 * qHill(ax / 1.2, 0.0)) * (1.0 - smoothstep(0.6, 2.6, abs(y - lips.x))) * (1.0 - smoothstep(${f(F.mouthW)}, ${f(F.mouthW + 2.5)}, ax)) * front;
  // The upper lip lifts off the teeth a little with it.
  d.y += open * (0.35 + 0.45 * max(0.0, smile)) * (1.0 - low) * (1.0 - c * c) * smoothstep(238.5, 235.2, y) * front;
  // The corners go out, up and back into the cheek, the cheek rounds over them.
  float corner = qHill((ax - ${f(F.mouthW + 0.4)}) / 3.3, (y - ${f(F.mouthY - 0.1)}) / 2.7) * front;
  d += vec3(1.2, 0.8, -0.45) * corner * smile * ${f(FACE_REACH.corner)};
  float apple = qHill((ax - 7.6) / 3.2, (y - 240.4) / 2.7) * front;
  d += vec3(0.1, 0.55, 0.6) * apple * max(0.0, smile);
  // Drawn in to a round, or pressed.
  float ring = qHill(ax / 5.4, (y - ${f(F.mouthY)}) / 3.4) * front;
  d.x -= ax * ring * purse * 0.42;
  d.z += ring * max(0.0, purse) * 0.9;
  float lip = qHill(ax / 5.0, 0.0) * (1.0 - smoothstep(1.4, 2.8, abs(y - lips.x))) * front;
  d.y -= (y - lips.x) * lip * 0.42 * press;
  d.z -= lip * 0.35 * press;
  // The brows: up, and together.
  float arch = smoothstep(248.4, 250.4, y) * (1.0 - smoothstep(252.6, 256.5, y)) * front * (1.0 - smoothstep(11.0, 14.0, ax));
  d.y += arch * qBrow * ${f(FACE_REACH.brow)} * mix(1.0, 0.75, smoothstep(6.0, 11.0, ax));
  float inner = arch * qHill((ax - 3.6) / 2.6, 0.0);
  d.x -= inner * qFrown * 0.75;
  d.y -= (inner * 0.22 + arch * 0.2) * qFrown;
  d.z += inner * qFrown * 0.3;
  // --- What the paint needs to know.
  if (paint < 2.5) vQMood = vec4(smile, qOpen, purse, qLids);
  vQLook = vec4(qGaze(), qFrown, seed);
  // How squarely the head's own round, without its features, is seen here: 0 at its outline.
  if (paint < 2.5) vQWho.w = dot(normalize(vec3(q.x / 237.0, (y - 247.8) / 433.0, (q.z - ${f(HEAD_CZ * 1000)}) / 331.0)), qSeen);
  vQHair.a = gray;
  // How far it is to the hair's edge; and a hair's own pixels there need the skin's color, to thin down onto it. With
  // the crown gone bald the rest of the hair has an edge up there too, and lies down to it.
  vQEdge = grow.w > 3.5 ? grow.x * 1000.0 : paint < 2.5 ? -100.0 : 60.0;
#ifdef USE_INSTANCING_COLOR
  if (paint < 2.5 && vQEdge > -90.0 && vQEdge < 2.5 && instanceColor.b < 0.5) vQEdge = 60.0;
#endif
  if (paint > 2.5) {
    vQHair.rgb = qFur(iFur.x < 0.0 ? -iFur.x - 1.0 : iFur.x);
    vQWho.w = grow.w > 4.5 ? 1.0 : 0.0;
    vQMood = vec4(0.0);
#ifdef USE_INSTANCING_COLOR
    if (paint < 3.5 && grow.w > 3.5 && instanceColor.b < 0.5) {
      float worn = grow.y * 450.0 - 0.4;
      vQMood.x = step(worn, vQEdge);
      vQEdge = min(vQEdge, worn);
      float flat_ = grow.z * 1000.0 * (1.0 - smoothstep(0.0, 7.0, grow.y * 1000.0));
      vec2 way = normalize(vec2(q.x, q.z - 1.0));
      d.x -= way.x * side * flat_;
      d.z -= way.y * flat_;
    }
#endif
  }
  vec3 p = rest + vec3(d.x * side, d.y, d.z) * 0.001;
  // What of the head's skin lies on the neck stays on it, however the head turns, nods or is scaled about it: the
  // turn and the scale it is about to be given are taken from it first.
  float onNeck = (1.0 - smoothstep(${f(NECK_TOP - 0.2)}, ${f(NECK_TOP + 0.1)}, y)) * (1.0 - smoothstep(2.0, 4.5, q.z)) * step(paint, 2.5) * (1.0 - under);
  if (onNeck > 0.0) {
    const vec3 hub = vec3(${RIG_PIVOTS[RIG.head].map(f).join(', ')});
    vec3 v = (rest - hub) / qUnpackScale(iFur.z);
    float c1 = cos(qHy), s1 = sin(qHy);
    v = vec3(v.x * c1 - v.z * s1, v.y, v.x * s1 + v.z * c1);
    c1 = cos(qHx); s1 = sin(qHx);
    v = vec3(v.x, v.y * c1 + v.z * s1, v.z * c1 - v.y * s1);
    p = mix(p, v + hub, onNeck);
  }
  return p;
}
#endif
`;

/** The face on its own pixels: `qFacePaint(c, p)` over the skin's color `c` at `p` on the figure at rest. */
export const FACE_FRAGMENT = /* glsl */ `
varying vec4 vQWho;
varying vec4 vQMood;
varying vec4 vQLook;
varying vec4 vQHair;
varying float vQEdge;
${LIPS}
float qIn(float d, float e) { return clamp(d / e + 0.5, 0.0, 1.0); }
// A line of width w at a distance d from it, never finer than a pixel (e), paler instead.
float qPen(float d, float w, float e) {
  float h = max(w, e);
  return clamp(0.5 + (0.5 * h - abs(d)) / e, 0.0, 1.0) * min(1.0, w / h);
}
float qSpot(vec2 d) { return exp(-dot(d, d)); }
/** How much of the figure's ink edge is drawn here (materials.ts): the tailor lifts the pen in a skirt's folds as well. */
float qFaceInk = 1.0;
vec3 qFacePaint(vec3 c, vec3 p) {
  vec3 fw = fwidth(p) * 1000.0;
  float side = p.x < 0.0 ? -1.0 : 1.0;
  vec2 q = vec2(abs(p.x), p.y) * 1000.0;
  float e = max(length(fw) * 0.72, 0.02);
  // From some steps off (a head under fifty pixels or so high) a face is not a small drawing of the close one: the
  // pen leaves out what lies within its outline, the eyes are two darks, and there is a little more color in it.
  float far = smoothstep(0.5, 1.3, e);
  qFaceInk = 1.0 - smoothstep(0.35, 0.9, e) * smoothstep(0.22, 0.5, vQWho.w);
  float woman = vQWho.x;
  float kid = vQWho.y;
  float man = (1.0 - woman) * (1.0 - kid);
  float years = vQHair.a;
  vec4 own = fract(vQLook.w * vec4(1.37, 2.93, 5.11, 8.71) + vec4(0.13, 0.41, 0.77, 0.29)) * 2.0 - 1.0;
  float smile = max(0.0, vQMood.x);
  float open = max(0.0, vQMood.y);
  vec3 skin = c;
  float tone = dot(skin, vec3(0.3, 0.55, 0.15));
  float fair = smoothstep(0.1, 0.45, tone);
  // The blood under it: the cheeks, the nose, the chin; and a man's beard where he shaved it.
  float flush = 0.75 * qSpot((q - vec2(8.6, 240.4 + smile * 0.4)) / vec2(3.7, 2.7)) + 0.4 * qSpot((q - vec2(0.0, 240.6)) / vec2(2.6, 1.7)) + 0.2 * qSpot((q - vec2(0.0, 229.6)) / vec2(3.4, 1.8));
  c *= mix(vec3(1.0), vec3(1.02, 0.77, 0.7), clamp(flush * (0.7 + 0.2 * kid + 0.15 * smile + 0.12 * own.x + 0.6 * far), 0.0, 1.0));
  float shaved = man * (1.0 - years * 0.6) * smoothstep(240.0, 236.5, q.y) * smoothstep(0.0, 0.5, 1.0 - dot(vQHair.rgb, vec3(3.0)));
  c *= mix(vec3(1.0), vec3(0.87, 0.89, 0.93), shaved * 0.75 * smoothstep(13.5, 9.0, q.x));
  // The form's own shade, as a painter lays it: beside the bridge, under the brow, under the lip, in the lip's groove.
  float shade = 0.12 * qSpot((q - vec2(3.0, 247.6)) / vec2(1.2, 1.7)) + 0.06 * qSpot((q - vec2(6.6, 249.4)) / vec2(4.2, 0.9)) + 0.13 * qSpot((q - vec2(0.0, 232.2)) / vec2(3.0, 0.8)) + 0.07 * qSpot((q - vec2(0.0, 237.4)) / vec2(0.7, 1.1));

  // In the shade of the hair, and the first fine hairs under its edge.
  shade += 0.3 * exp(-max(0.0, vQEdge) * 0.75);

  // (What lies low on the face, and what lies high.)
  float nostril = 0.0;
  if (q.y < 242.6) {
    // --- The nose: its openings, seen from below or straight on, and the crease round a wing.
    vec2 n = (q - vec2(1.35, 239.2)) / vec2(0.8, 0.4);
    float nd = length((q - vec2(2.1, 240.25)) / vec2(1.0, 1.05)) - 1.35;
    float wing = qPen(nd, 0.3, e) * smoothstep(2.6, 3.3, q.x) * smoothstep(238.6, 239.4, q.y) * smoothstep(242.0, 240.8, q.y);
    shade += 0.3 * wing;
    nostril = exp(-pow(dot(n, n), 1.5)) * mix(0.75, 0.3, smoothstep(0.2, 0.6, e)) * (1.0 - 0.7 * far);
    // The light that comes back up from below keeps the nose's underside from going black.
    c *= 1.0 + vec3(0.22, 0.24, 0.34) * smoothstep(3.6, 2.4, q.x) * smoothstep(238.2, 238.9, q.y) * smoothstep(240.6, 239.7, q.y);

    // --- The mouth: two lips a little redder than the skin, soft at their edges, and the line between them.
    vec3 lips = qLipEdges(q.x);
    float cc = min(1.0, q.x / ${f(F.mouthW)});
    float soft = max(e, 0.42);
    float upper = qIn(lips.y - q.y, soft) * qIn(q.y - lips.x, e);
    float under = qIn(lips.x - q.y, e) * qIn(q.y - lips.z, soft);
    float inLip = step(q.x, ${f(F.mouthW)}) * smoothstep(1.0, 0.86, cc);
    float rouge = min(1.0, (0.6 + 0.16 * woman - 0.28 * man) * (1.0 - 0.45 * years) * (1.0 + 0.45 * far));
    vec3 upTone = skin * mix(vec3(0.82, 0.62, 0.62), vec3(0.8, 0.46, 0.45), fair);
    vec3 lowTone = skin * mix(vec3(0.98, 0.7, 0.68), vec3(0.93, 0.56, 0.53), fair);
    c = mix(c, upTone, upper * inLip * rouge);
    c = mix(c, lowTone, under * inLip * rouge * 0.92);
    // A light along the lower lip.
    c += skin * vec3(0.16, 0.13, 0.12) * inLip * qSpot(vec2(q.x / 2.4, (q.y - mix(lips.x, lips.z, 0.45)) / 0.42)) * (0.5 + 0.5 * woman);
    float gap = lips.x + ${f(LIP_GAP * 1.02)} - q.y;
    float wide = open * ${f(FACE_REACH.jaw)} * (1.0 - cc * cc);
    if (wide > 0.1 && gap > 0.0 && gap < ${f(LIP_GAP * 2.04)} && q.x < ${f(F.mouthW)}) {
      // Between the lips: dark, the upper teeth in a smile, the tongue low down.
      float v = gap / ${f(LIP_GAP * 2.04)} * max(wide, 0.001);
      float ex = max(max(fw.x, fw.z), 0.02);
      vec3 in_ = mix(vec3(0.075, 0.018, 0.015), vec3(0.2, 0.052, 0.045), smoothstep(0.35, 1.0, v / max(wide, 0.6)) * smoothstep(0.9, 1.8, wide));
      float teeth = qIn(1.05 - v, ex) * smoothstep(0.35, 0.9, wide) * smoothstep(0.22, 0.6, smile);
      in_ = mix(in_, vec3(0.66, 0.6, 0.5) * mix(1.0, 0.6, cc), teeth * 0.9);
      c = mix(skin * vec3(0.3, 0.16, 0.14), in_, smoothstep(0.15, 0.6, wide));
    } else {
      float ink = qPen(q.y - lips.x, 0.26 + 0.1 * max(0.0, -vQMood.y) + 0.16 * far, e) * smoothstep(${f(F.mouthW + 0.35)}, ${f(F.mouthW - 0.6)}, q.x);
      c = mix(c, skin * vec3(0.34, 0.2, 0.18), ink * mix(0.9, 0.55, smoothstep(0.2, 1.0, wide)));
    }
    shade += 0.2 * qSpot((q - vec2(${f(F.mouthW + 0.35)}, ${f(F.mouthY)})) / vec2(0.7, 0.75));
    // The fold from the nose past the mouth's corner: a hint, more in a smile, and with the years.
    float ft = clamp((240.6 - q.y) / 7.0, 0.0, 1.0);
    float fold = q.x - 3.7 - 2.6 * sin(ft * 1.75) - 0.5 * smile;
    shade += exp(-fold * fold / mix(0.55, 0.3, years)) * smoothstep(0.0, 0.2, ft) * smoothstep(1.0, 0.72, ft) * (0.05 * (1.0 - kid) + 0.2 * smile * (1.0 - 0.5 * kid) + 0.3 * years);

  } else {
    // --- The eye. The lids' two curves, the upper one as far down as the mood has it.
    vec2 d = q - vec2(${f(F.eyeX)}, ${f(F.eyeY)});
    float t = d.x / ${f(F.eyeW)};
    float a = max(0.0, 1.0 - t * t);
    float ey = d.y - (0.12 + 0.1 * woman) * t;
    float wake = ${f(F.lidUp)} * a * (1.0 - 0.16 * t);
    float rise = 0.5 * smile * (1.0 - 0.3 * kid);
    float lo = -${f(F.lidLow)} * a * (1.0 + 0.2 * t) + rise * a;
    float shut = clamp(vQMood.w + 0.1 * years, 0.0, 1.0);
    float up = mix(wake, lo, shut);
    float seen = qIn(up - ey, e) * qIn(ey - lo, e) * step(abs(t), 1.0) * smoothstep(0.0, 0.12, 1.0 - shut);
    // The lid's own round, and the crease over it, which goes out as the lid comes down.
    float crease = wake * 0.7 + 1.0 * (0.3 + 0.7 * a);
    float lidded = qIn(crease - ey, max(e, 0.3)) * qIn(ey - up, e) * smoothstep(1.35, 0.9, abs(t));
    c = mix(c, c * vec3(0.93, 0.86, 0.84), lidded * 0.8);
    c = mix(c, skin * vec3(0.6, 0.48, 0.46), qPen(ey - crease, 0.24, max(e, 0.22)) * smoothstep(1.25, 0.7, abs(t + 0.05)) * (0.62 - 0.35 * shut) * (1.0 - 0.3 * kid));
    // Under it a softness, and with the years a bag.
    shade += (0.07 + 0.16 * years) * qSpot((d - vec2(-0.3, -2.25 + rise)) / vec2(2.8, 0.55)) + 0.06 * qSpot((d - vec2(0.0, -1.5)) / vec2(3.0, 0.8));
    if (seen > 0.0) {
      vec2 g = vec2(vQLook.x * side * 0.95, vQLook.y * 0.55 + 0.24 - 0.4 * shut);
      float r = length(vec2(d.x, ey) - g);
      float ri = 1.36 + 0.06 * woman + 0.14 * kid;
      float under_ = smoothstep(0.0, 0.95, up - ey);
      vec3 eye = mix(vec3(0.36, 0.32, 0.28), vec3(0.72, 0.68, 0.62), fair) * mix(0.5, 1.0, under_) * (1.0 - 0.28 * t * t);
      eye = mix(eye, vec3(0.5, 0.24, 0.2) * mix(0.6, 1.0, fair), smoothstep(-0.7, -0.96, t) * 0.8);
      eye = mix(eye, skin * 0.72, 0.6 * far);
      // The iris: brown to hazel, gray or blue on the fair, dark at its rim, lit from across below.
      float hue = fract(vQLook.w * 2.71 + 0.37);
      vec3 pale = hue < 0.36 ? vec3(0.085, 0.13, 0.17) : hue < 0.6 ? vec3(0.085, 0.105, 0.06) : vec3(0.12, 0.062, 0.025);
      vec3 iris = mix(vec3(0.075, 0.034, 0.015), pale, smoothstep(0.3, 0.55, tone) * (1.0 - smoothstep(0.0, 0.02, 0.028 - dot(vQHair.rgb, vec3(0.33)))) );
      iris *= mix(1.0, 0.3, smoothstep(ri * 0.6, ri, r)) * (1.0 + 0.9 * smoothstep(0.35, -0.9, (ey - g.y) / ri));
      iris = mix(iris, vec3(0.008), qIn(0.58 - r, e)) * mix(0.55, 1.0, under_);
      // (From a few steps off an eye is a dark in a face before it is a color.)
      iris *= mix(1.0, 0.45, smoothstep(0.18, 0.55, e));
      eye = mix(eye, iris, qIn(ri - r, e));
      // The light in it, on the same side of both.
      float spark = length(vec2(d.x - side * 0.38, ey) - g - vec2(0.0, 0.42));
      eye = mix(eye, vec3(0.82, 0.84, 0.86), qIn(0.27 - spark, e) * min(1.0, 0.24 / (e * e)) * 0.9 * smoothstep(0.0, 0.3, up - ey));
      c = mix(c, eye, seen);
      float dark = qIn(1.8 + 0.15 * kid - length(vec2(d.x, (ey - 0.05) * 1.05) - g * 0.6), max(e, 0.6));
      c = mix(c, mix(vec3(0.022, 0.013, 0.01), iris, 0.3), dark * far * 0.88 * smoothstep(0.0, 0.25, 1.0 - shut));
    }
    // The lashes: a soft dark line along the upper lid, heavier outward, and a hair of one below.
    vec3 lash = mix(vec3(0.03, 0.017, 0.012), skin * 0.32, years * 0.55);
    float outer = smoothstep(-1.0, 0.7, t);
    float lw = (0.3 + 0.09 * woman + 0.05 * kid) * (0.5 + 0.7 * outer);
    float reach = smoothstep(1.1 + 0.07 * woman, 0.98, abs(t));
    c = mix(c, lash, qPen(ey - up - lw * 0.35 - 0.16 * woman * (1.0 - shut) * smoothstep(0.8, 1.15, t), lw, e) * reach * (0.8 + 0.12 * woman));
    c = mix(c, lash, qPen(ey - lo + 0.06, 0.13, e) * smoothstep(1.02, 0.85, abs(t)) * (0.25 + 0.35 * outer) * (1.0 - shut));

    // --- The brow, in the hair's color: hairs that lie outward and up, thick by the nose and fine at the tail.
    float bt = (q.x - ${f(F.browX)}) / (${f(F.browLong)} - 0.5 * woman);
    float bow = mix(0.75, 1.15, woman) + 0.25 * own.w;
    float by = ${f(F.browY)} + 0.3 * woman + bow * sin(3.14159 * clamp(bt * 0.66 + 0.12, 0.0, 1.0)) - 1.0 * bt * bt;
    float thick = mix(1.25, 0.8, woman) * (1.0 - 0.22 * kid) * (0.92 + 0.12 * own.x) * (1.0 - 0.78 * smoothstep(0.35, 1.0, bt)) * smoothstep(-0.12, 0.14, bt);
    float bd = q.y - by;
    float hairs = 0.88 + 0.12 * sin(q.x * 17.0 - bd * 11.0 + sin(q.x * 3.7) * 2.4);
    hairs = mix(hairs, 0.88, smoothstep(0.08, 0.2, e));
    float be = max(e, 0.42);
    float brow = clamp(0.5 + (0.5 * thick - abs(bd)) / be, 0.0, 1.0) * min(1.0, thick * (1.0 + 0.3 * far) / be) * smoothstep(-0.1, 0.06, bt) * smoothstep(1.06, 0.92, bt);
    c = mix(c, vQHair.rgb, brow * hairs * (0.92 - 0.15 * years));
    // Drawn together, two short lines stand between them.
    shade += 0.4 * vQLook.z * qSpot(vec2((q.x - 0.95) / 0.32, 0.0)) * smoothstep(249.0, 250.0, q.y) * smoothstep(252.4, 251.2, q.y);

  }
  // --- What the years have drawn: rays at the eye's corner, more of them in a smile, and lines across the brow, each
  // a soft fold that comes and goes along its length.
  float old = max(years, 0.35 * smile * (1.0 - kid));
  if (old > 0.0) {
    vec2 r = q - vec2(${f(F.eyeX + F.eyeW + 0.5)}, ${f(F.eyeY + 0.1)});
    float fan = atan(r.y, max(r.x, 0.05));
    float out_ = length(r);
    float rays = abs(fract(fan * 1.55 + 0.5) - 0.5) / 1.55 * max(out_, 0.3);
    shade += old * 0.42 * qPen(rays, 0.17, max(e, 0.14)) * smoothstep(0.2, 0.8, out_) * smoothstep(2.9, 1.1, out_) * step(abs(fan), 0.95);
  }
  if (years > 0.0) {
    float w1 = q.y - 254.4 - 0.45 * cos(q.x * 0.42 + side * 0.3);
    float w2 = q.y - 256.6 - 0.4 * cos(q.x * 0.36 - side * 0.5);
    float lines_ = qPen(w1, 0.2, max(e, 0.2)) * smoothstep(7.6, 4.0, q.x) + qPen(w2, 0.18, max(e, 0.2)) * smoothstep(6.4, 3.0, q.x) * 0.8;
    shade += years * 0.3 * lines_ * (0.7 + 0.3 * sin(p.x * 1500.0 + 1.0)) + years * 0.22 * exp(-max(0.0, vQEdge) * 0.75);
  }
  c = mix(c, c * vec3(0.52, 0.4, 0.4), clamp(shade, 0.0, 0.85));
  // Freckles, over the nose and the cheeks of the red haired: no two alike, few of them dark.
  if (vQWho.z > 0.0) {
    float seen_ = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 at = q * vec2(side, 1.0) * (k == 0 ? 0.82 : 1.27) + float(k) * 17.3;
      vec2 cell = floor(at);
      float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      vec2 o = vec2(fract(h * 17.31), fract(h * 91.7)) * 0.6 + 0.2;
      float size = 0.09 + 0.13 * fract(h * 7.7);
      float mark = clamp(0.5 + (size - length(fract(at) - o)) / max(e, 0.12), 0.0, 1.0);
      seen_ = max(seen_, mark * step(0.45, fract(h * 3.3)) * (0.35 + 0.65 * fract(h * 5.9)));
    }
    float where = max(qSpot((q - vec2(7.6, 241.4)) / vec2(4.4, 2.7)), qSpot((q - vec2(0.0, 242.6)) / vec2(3.4, 2.4)));
    c = mix(c, c * vec3(0.74, 0.55, 0.42), seen_ * where * vQWho.z * smoothstep(0.7, 0.25, e));
  }
  return mix(c, skin * vec3(0.24, 0.15, 0.14), nostril);
}
`;
