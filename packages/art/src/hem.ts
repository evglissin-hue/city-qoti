// How cloth hangs from the waist and moves (a skirt, an apron, a coat's skirts, a cloak's fall). It is drawn with the
// body's own motion, so it knows where both legs are: the rig (materials.ts) works out the two legs' turns for every
// vertex of a hem, and the sums here lay the cloth round them.
//
// Standing and walking, a ring of cloth at a height is the tightest smooth line round three things: the ring as it
// hangs (swung, twisted and flared by the motion, a beat late) and the two legs where they are at that height, each
// with room for the cloth. So the thigh that comes forward carries its side of the front with it, the back goes with
// the leg behind, and no leg can come through whatever the stride. Seated, the cloth is laid along the thighs
// instead, over the knees and down, and on the ground its sides fall to the grass. Where the legs themselves lie along the
// grass (folded to one side, crossed) it is spread over them all round, like a cloth over things on a table.
//
// The sums are in the plain part of GLSL (`float` locals, one statement a line, no vector sums) so that the tests can
// read this very text back and run it: there is no second copy to keep in step.
import { FIGURE } from './rig';

/** The ring every garment that hangs from the waist is measured against: a skirt's own, before its folds. */
export const SKIRT_RING = {
  /** By the depth below the hip joints: half the breadth, and how far it reaches before and behind. */
  wide: [0.029, 0.095, 0.35],
  fore: [0.018, 0.145, 0.18],
  back: [0.0197, 0.135, 0.18],
} as const;

/** That ring at a height: [half width, front, back] (good from the hips down). */
export function skirtRing(y: number): [number, number, number] {
  const d = FIGURE.hipY - y;
  const at = (c: readonly [number, number, number]): number => c[0] + d * (c[1] + c[2] * d);
  return [at(SKIRT_RING.wide), at(SKIRT_RING.fore), at(SKIRT_RING.back)];
}

/**
 * What a garment is, written in the `rig` value of its cloth on the trunk or the hem (the group's id plus this): it says
 * how what hangs of it takes the legs, and to the tailor what to paint. A skirt, like the body itself (and everything of
 * the far make, whose values are whole), is 0; `other` is what is worn at the neck and over the shoulders.
 */
export const HEM_KIND = { skirt: 0, apron: 0.1, coat: 0.2, cloak: 0.3, other: 0.4 } as const;
/** And a skirt's foot has this more: some have a band there of another color, by the wearer's seed. */
export const SKIRT_BAND = 0.02;

export const HEM = {
  /** The hem's foot as it is built, and the depth below the hips at which the swing is whole. */
  foot: 0.037,
  full: 0.101,
  /** How long a skirt is, by what `FigureShape.skirt` says (1 to 3): shares of the depth below the hips. */
  long: [0.78, 0.95, 1.06],
  /** A leg's half thickness at the hip and what it loses by the depth along it, and stockings' share of it. */
  leg: [0.0138, 0.03],
  stocking: 0.84,
  /** The room between a leg and the cloth over it. */
  room: 0.0027,
  /** How much of its folds a skirt keeps where it lies on a leg. */
  keep: 0.7,
  /** The bones, as the cloth reads them. */
  thigh: FIGURE.hipY - FIGURE.knee,
  shin: 0.058,
  /** How round the cloth goes over a knee. */
  knee: 0.016,
  /** A coat's skirts are open before and behind below this (their depth under the hips). */
  vent: 0.006,
  /** How high the ground is in the frame of somebody sat on it (the client's `GROUND_LIFT`). */
  ground: 0.1125,
  /**
   * Spread on the grass: how far out it goes for each length of cloth (to the sides, before and behind), how far its middle
   * goes over to where the knees are, and how far past the ankle a foot under it holds it up.
   */
  spread: { wide: 0.43, deep: 0.43, over: 0.45, foot: 0.018 },
  /** How far over a spread skirt what is worn on it lies: the more, the coarser the two are made. */
  over: { near: 0.0062, full: 0.0105 },
} as const;

/**
 * The folds of hanging cloth: how many go round, how unevenly (their phase runs ahead and falls behind by two waves of
 * the angle), and how far they stand out at the hem. The wardrobe makes them and the tailor paints them.
 */
export const FOLD = { n: 8, two: 0.1, twoAt: 0.6, three: 0.07, threeAt: 2.2, deep: 0.003 } as const;

/**
 * Those folds in GLSL: at an angle round the skirt (radians from the front) and a share `u` of the way down from the hips,
 * x the turn of the fold there (its crest at a whole turn, its hollow halfway) and y how deep it has grown.
 */
export const FOLD_GLSL = /* glsl */ `
vec2 qFoldAt(float a, float u) {
  float v = (a + ${FOLD.two.toFixed(3)} * sin(2.0 * a + ${FOLD.twoAt.toFixed(3)}) + ${FOLD.three.toFixed(3)} * sin(3.0 * a + ${FOLD.threeAt.toFixed(3)})) * ${FOLD.n.toFixed(1)};
  float from = 0.12 + 0.3 * (0.5 + 0.5 * sin(floor(v / 6.28318 + 0.5) * 2.4 + 0.7));
  return vec2(v, smoothstep(from, from + 0.62, u));
}
// How much of its pen line a place on a skirt keeps: a fold's far flank turns from the eye, but it is no edge of hers.
float qFoldPen(float crest, float much) {
  return 1.0 - smoothstep(0.02, 0.3, much) * smoothstep(0.9, 0.35, crest);
}
`;

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(6))));

const ring = (c: readonly [number, number, number]): string =>
  `${f(c[0])} + d * (${f(c[1])} + ${f(c[2])} * d)`;

/**
 * `qHemSet...` is the rig's to fill for a hem's vertex; `qHem(px, py, pz, x, y, z, wide, kind)` is where the cloth has
 * a point: `p` as the wearer's build has it, `x, y, z` as it is built, `wide` how far the build carries the legs out.
 */
export function hemGlsl(): string {
  return /* glsl */ `
// The two legs as the cloth is to go round them: the hip's turn, the knee's, and the turns about z and y; their lifts.
vec4 qHemL;
vec4 qHemR;
vec2 qHemUp;
// The hanging ring's swing at the hem: to the side, forward, round (radians) and out (a share).
vec4 qHemSway;
// x 0 hanging, 1 laid along the lap as far as there is one (a sitter's, coming down too), 2 along the legs however they
// lie, 3 spread over legs that lie on the grass; y the lean of the upright against the figure (radians); z the ground's height under a sitter (below 0: none);
// w how far the last stride still holds the cloth apart (radians).
vec4 qHemWay;
// How thick the legs are (1 as built), and whether they are in stockings under a skirt (0 trousers, 1 to 3 a skirt).
float qHemThick;
float qHemSkirt;
// How much fuller her skirt is than another's, at the hem (a share).
float qHemFull;
// How far over a skirt spread on the grass what is worn over it lies (the more, the coarser the two are made).
float qHemOver;
// One leg's place at a height, hanging: its middle (x, z), half its breadth and half its depth. Below a bent knee the
// cloth falls from the knee before and from the heel behind, so the two ends of it part there. \`arc\` is how far down
// the leg this cloth would lie along it: of a shin folded behind, the hem takes no more than that, and the rest is out.
vec4 qHemLeg(float y, float arc, float side, float wide, float ax, float k, float az, float ay, float up) {
  float deep = ${f(FIGURE.hipY)} + up - y;
  float c1 = max(cos(ax), 0.3);
  float t = clamp(deep / c1, -0.01, ${f(HEM.thigh)});
  float zt = -t * sin(ax);
  float yk = ${f(HEM.thigh)} * c1;
  float s2 = sin(ax + k);
  float c2 = max(cos(ax + k), 0.22);
  float u = clamp((deep - yk) / c2, 0.0, ${f(HEM.shin)});
  // (A shin that lies back has its calf uppermost: the cloth meets it that much higher.)
  // (And of one kicked up behind it, less: it slides off that, and hangs over the back of the knee.)
  float most = mix(${f(HEM.shin)}, mix(clamp(arc - ${f(HEM.thigh)}, 0.0, 0.05) + 0.008, 0.016, smoothstep(1.15, 1.6, ax + k)), smoothstep(0.55, 1.05, ax + k));
  float dz = -clamp((deep + 0.012 * abs(s2) - yk) / c2, 0.0, most) * s2;
  float apart = sqrt(dz * dz + 0.000004);
  float zf = zt + 0.5 * (dz + apart - 0.002);
  float zb = zt + 0.5 * (dz - apart + 0.002);
  float r = (${f(HEM.leg[0])} - ${f(HEM.leg[1])} * (max(t, 0.0) + u)) * qHemThick;
  float slope = min(2.5, mix(1.0 / c1, 1.0 / c2, smoothstep(yk - 0.01, yk + 0.01, deep)));
  zf = zf + r * (dz >= 0.0 ? slope : 1.0);
  zb = zb - r * (dz <= 0.0 ? slope : 1.0) - 0.004 * smoothstep(0.95, 1.35, ax + k);
  float along = t * c1 + u * c2;
  float x = side * (${f(FIGURE.hipX)} + wide) + along * sin(az);
  // (Where the leg is folded the cloth goes round the two ends of it blunt, not to a point over the heel.)
  float half1 = 0.5 * (zf - zb);
  return vec4(x + 0.5 * (zf + zb) * sin(ay), 0.5 * (zf + zb), r + 0.4 * max(0.0, half1 - 1.3 * r), half1);
}
// How far a leg folded behind lifts the cloth over it: it lies along the calf, so its hem rides up as the heel does.
float qHemRide(float y, float ax, float k, float up) {
  float deep = max(0.0, ${f(FIGURE.hipY)} - y);
  float past = max(0.0, deep - ${f(HEM.thigh)});
  float low = ${f(FIGURE.hipY)} + up - (deep - past) * cos(ax) - past * max(cos(ax + k), 0.12) + 0.016 * smoothstep(0.95, 1.35, ax + k) * smoothstep(0.0, 0.02, past);
  return max(0.0, low - y) * smoothstep(0.8, 1.6, ax + k) * smoothstep(0.02, 0.09, deep);
}
// The line the cloth takes along a sitter's leg: the point of it s from the hip, round the knee and on down.
vec3 qLapAt(float s, float side, float wide, float ax, float fall, float az, float ay) {
  float a = min(s, ${f(HEM.thigh - HEM.knee)});
  float v = clamp(s - ${f(HEM.thigh - HEM.knee)}, 0.0, ${f(2 * HEM.knee)});
  float w = v * v / ${f(4 * HEM.knee)};
  float one = a + v - w;
  float two = w + max(0.0, s - ${f(HEM.thigh + HEM.knee)});
  float y1 = -(one * cos(ax) + two * cos(fall));
  float z1 = -(one * sin(ax) + two * sin(fall));
  float x2 = -y1 * sin(az);
  return vec3(side * (${f(FIGURE.hipX)} + wide) + x2 * cos(ay) + z1 * sin(ay), y1 * cos(az), z1 * cos(ay) - x2 * sin(ay));
}
// Which way is off the leg there.
vec3 qLapOff(float s, float ax, float fall, float az, float ay) {
  float th = mix(ax, fall, smoothstep(${f(HEM.thigh - HEM.knee)}, ${f(HEM.thigh + HEM.knee)}, s));
  float x2 = sin(th) * sin(az);
  float z1 = cos(th);
  return vec3(x2 * cos(ay) + z1 * sin(ay), -sin(th) * cos(az), z1 * cos(ay) - x2 * sin(ay));
}
// Where a bone ends, from its joint: turned by \`th\` about x, then as its leg is about z and y.
vec3 qBoneTo(float span, float th, float az, float ay) {
  float y1 = -span * cos(th);
  float z1 = -span * sin(th);
  float x2 = -y1 * sin(az);
  return vec3(x2 * cos(ay) + z1 * sin(ay), y1 * cos(az), z1 * cos(ay) - x2 * sin(ay));
}
// How far over the grass a bone (from a to b, heights over the grass, \`r\` its half thickness) holds the cloth at a place:
// all of it over the bone, and none of it \`most\` half thicknesses off.
float qBoneUnder(float x, float z, float ax, float ay, float az, float bx, float by, float bz, float r, float most) {
  float ux = bx - ax;
  float uz = bz - az;
  float t = clamp(((x - ax) * ux + (z - az) * uz) / max(ux * ux + uz * uz, 0.000001), 0.0, 1.0);
  float dx = x - ax - ux * t;
  float dz = z - az - uz * t;
  float d = sqrt(dx * dx + dz * dz);
  return max(0.0, ay + (by - ay) * t + r) * (1.0 - smoothstep(0.75 * r, most * r, d));
}
// The cloth spread over legs that lie on the grass: out every way from where it leaves her (a ring \`rx0\` by \`rz0\`; the
// point of it \`s\` from there, toward \`dx, dz\`), further to where the knees are, as high at each place as what is under it.
// Its folds stood out from her as it hung; lying, they stand up.
vec3 qHemSpread(float dx, float dz, float rx0, float rz0, float s, float off, float wide, float skirt) {
  float up = ${f(FIGURE.hipY)} - qHemWay.z;
  float hx = ${f(FIGURE.hipX)} + wide;
  vec3 kL = qBoneTo(${f(HEM.thigh)}, qHemL.x, qHemL.z, qHemL.w);
  vec3 kR = qBoneTo(${f(HEM.thigh)}, qHemR.x, qHemR.z, qHemR.w);
  vec3 fL = qBoneTo(${f(HEM.shin + HEM.spread.foot)}, qHemL.x + qHemL.y, qHemL.z, qHemL.w);
  vec3 fR = qBoneTo(${f(HEM.shin + HEM.spread.foot)}, qHemR.x + qHemR.y, qHemR.z, qHemR.w);
  float mx = ${f(HEM.spread.over / 2)} * (kL.x + kR.x);
  float mz = ${f(HEM.spread.over / 2)} * (kL.z + kR.z);
  float to = clamp(s / 0.1, 0.0, 1.1);
  float need = max(abs(hx + kL.x - mx), abs(-hx + kR.x - mx)) + 0.016;
  float lies = smoothstep(0.0, 0.03, s);
  float out1 = off * (1.0 - 0.75 * lies);
  float rx = max(rx0 + ${f(HEM.spread.wide)} * s, mix(rx0, need, smoothstep(0.0, 0.075, s))) + out1;
  float rz = rz0 + ${f(HEM.spread.deep)} * s + out1;
  float x = mx * to + dx * rx;
  float z = mz * to + dz * rz;
  float r = ${f(HEM.leg[0])} * qHemThick;
  // (A shoe is as thick on a thin leg as on a stout one.)
  float low = max(0.86 * r, 0.0106);
  float a = qBoneUnder(x, z, hx, up, 0.0, hx + kL.x, up + kL.y, kL.z, r, 2.2);
  float b = qBoneUnder(x, z, -hx, up, 0.0, -hx + kR.x, up + kR.y, kR.z, r, 2.2);
  float c = qBoneUnder(x, z, hx + kL.x, up + kL.y, kL.z, hx + kL.x + fL.x, up + kL.y + fL.y, kL.z + fL.z, low, 2.4);
  float e = qBoneUnder(x, z, -hx + kR.x, up + kR.y, kR.z, -hx + kR.x + fR.x, up + kR.y + fR.y, kR.z + fR.z, low, 2.4);
  // (And her own lap, from hip to hip.)
  float h = qBoneUnder(x, z, hx, up, 0.0, -hx, up, 0.0, ${f(HEM.leg[0])}, z > 0.0 ? 3.0 : 1.6);
  float most = sqrt(sqrt(a * a * a * a + b * b * b * b + c * c * c * c + e * e * e * e + h * h * h * h));
  // (What lies over a skirt stands off all of it by its own layer, so it is raised by that and not by as much again.)
  float lift = skirt > 0.5 ? 0.0014 + 0.0031 * smoothstep(0.0, 0.01, most) + (1.2 * off + 0.0006) * lies : qHemOver + 0.5 * off * lies;
  return vec3(x, qHemWay.z + lift + most, z);
}
// The swing of a hem on a walk: \`a\` the walk's share (with its stride), \`run\` 0 to 1, \`damp\` how far it has died
// away, \`reach\` the legs' swing either way. The hips go over the standing foot and round with the leg that is ahead,
// and the hem comes after them, a beat late; it trails, the more at a run; and as the walk stops it swings on past its
// wearer and back, and as one sets off it is left behind.
vec4 qHemWalk(float ph, float a, float run, float damp) {
  float live = 1.0 - damp;
  float on = 0.011 * sin(damp * 6.28318) * live;
  return vec4(
    -(0.0046 + 0.004 * run) * a * cos(ph - 0.55),
    on - (0.0018 + 0.012 * run) * live + 0.0018 * sin(2.0 * ph - 0.8) * a,
    -(0.11 + 0.07 * run) * a * sin(ph - 0.9),
    (0.02 + 0.03 * run) * a);
}
vec3 qHem(float px, float py, float pz, float x, float y, float z, float wide, float kind) {
  float d = ${f(FIGURE.hipY)} - y;
  float rx = ${ring(SKIRT_RING.wide)};
  float rz = z >= 0.0 ? ${ring(SKIRT_RING.fore)} : ${ring(SKIRT_RING.back)};
  float ex = x / rx;
  float ez = z / rz;
  float out1 = max(sqrt(ex * ex + ez * ez), 0.2);
  // How far outside a skirt's own ring this is built: its layer and its folds.
  float off = sqrt(x * x + z * z) * (1.0 - 1.0 / out1);
  float nx = ex / rx;
  float nz = ez / rz;
  float nl = max(sqrt(nx * nx + nz * nz), 0.000001);
  nx = nx / nl;
  nz = nz / nl;
  float skirt = kind < 0.05 ? 1.0 : 0.0;
  float bare = qHemSkirt < 0.5 ? 1.0 : 0.0;
  // A skirt is as long as its wearer has it.
  float len = skirt < 0.5 || qHemSkirt < 0.5 ? 1.0 : qHemSkirt < 1.5 ? ${f(HEM.long[0])} : qHemSkirt < 2.5 ? ${f(HEM.long[1])} : ${f(HEM.long[2])};
  py = py - max(0.0, d) * (len - 1.0);
  float deep = ${f(FIGURE.hipY)} - py;
  float fuller = 1.0 + qHemFull * clamp(deep / 0.09, 0.0, 1.0);
  px = px * fuller;
  pz = pz * fuller;
  // What is made to go over a skirt is taken in where there is none.
  float below = clamp(deep / 0.05, -0.3, 1.4);
  float slim = (1.0 - skirt) * bare;
  px = px * (1.0 - slim * (0.075 + 0.045 * below) * smoothstep(-0.012, 0.004, deep));
  pz = pz * (1.0 - slim * (z >= 0.0 ? 0.14 + 0.2 * below : 0.08 + 0.12 * below) * smoothstep(-0.012, 0.004, deep));
  // (What is worn over a skirt keeps all it stands off, for the skirt's folds are drawn together where a leg takes them.)
  float room = 0.0004 + ${f(HEM.room)} * smoothstep(0.0, 0.035, deep) + (skirt > 0.5 ? ${f(HEM.keep)} * off : off + 0.0006);
  float lap = qHemWay.x < 0.5 ? 0.0 : qHemWay.x > 2.5 ? smoothstep(0.35, 0.75, max(-qHemL.x, -qHemR.x)) : qHemWay.x > 1.5 ? 1.0 : smoothstep(0.45, 1.25, max(-qHemL.x, -qHemR.x));
  vec3 lain = vec3(px, py, pz);
  if (lap > 0.0 && qHemWay.x > 2.5) {
    // (Before, it leaves the belly for the lap; at the back it goes down round the seat to the grass first; and wherever
    // a thigh is under it, it leaves her at the height of that.)
    float out2 = max(sqrt(ex * ex + ez * ez), 0.000001);
    vec3 near1 = qHemSpread(ex / out2, ez / out2, ${f(SKIRT_RING.wide[0])}, z >= 0.0 ? ${f(SKIRT_RING.fore[0])} : ${f(SKIRT_RING.back[0])}, 0.0, off, wide, skirt);
    float from1 = min(mix(${f(FIGURE.hipY - 0.1245)}, -0.012, smoothstep(-0.45, 0.35, nz)), max(${f(FIGURE.hipY)} - near1.y, -0.026)) - (skirt > 0.5 ? 0.0 : 0.002);
    float rx1 = ${ring(SKIRT_RING.wide).replace(/\bd\b/g, 'from1')};
    float rz1 = z >= 0.0 ? ${ring(SKIRT_RING.fore).replace(/\bd\b/g, 'from1')} : ${ring(SKIRT_RING.back).replace(/\bd\b/g, 'from1')};
    vec3 laid = qHemSpread(ex / out2, ez / out2, rx1, rz1, max(deep - from1, 0.0), off, wide, skirt);
    float g1 = smoothstep(from1, from1 + 0.012, deep);
    // (And no lower on the way than the lap it comes to.)
    float ly1 = max(mix(py, laid.y, g1), min(laid.y, ${f(FIGURE.hipY)} - from1));
    lain = vec3(mix(px, laid.x, g1), max(deep > from1 ? ly1 : py, qHemWay.z + 0.0004), mix(pz, laid.z, g1));
    if (lap >= 1.0) return lain;
  } else if (lap > 0.0) {
    // Laid along the lap.
    // (Before, the lap begins where the belly ends: there it creases, and no nearer.)
    float s = max(deep - 0.012 * smoothstep(0.35, -0.45, nz), mix(-0.012, 0.0165, smoothstep(-0.5, 0.5, nz)));
    float fallL = nz >= 0.0 ? min(qHemL.x + qHemL.y, 0.02) : min(qHemL.x + qHemL.y, 0.3);
    float fallR = nz >= 0.0 ? min(qHemR.x + qHemR.y, 0.02) : min(qHemR.x + qHemR.y, 0.3);
    vec3 aL = qLapAt(s, 1.0, wide, qHemL.x, fallL, qHemL.z, qHemL.w);
    vec3 aR = qLapAt(s, -1.0, wide, qHemR.x, fallR, qHemR.z, qHemR.w);
    vec3 oL = qLapOff(s, qHemL.x, fallL, qHemL.z, qHemL.w);
    vec3 oR = qLapOff(s, qHemR.x, fallR, qHemR.z, qHemR.w);
    float r = (${f(HEM.leg[0])} - ${f(HEM.leg[1])} * clamp(s, 0.0, 0.12)) * qHemThick;
    // The knee stands a little proud of a cloth that goes round it.
    float cap = (s - ${f(HEM.thigh)}) / 0.02;
    float high = r + room + (nz > 0.0 ? (bare < 0.5 ? 0.01 : 0.004) * exp(-cap * cap) * smoothstep(-0.2, 0.6, nz) : -0.6 * room);
    float fold1 = (deep - 0.011) / 0.011;
    float broad = r + room + (0.005 * smoothstep(0.0, 0.05, s) + 0.005 * exp(-fold1 * fold1)) * abs(nx);
    float t = smoothstep(-0.42, 0.42, nx);
    float sag = 0.0022 * (1.0 - (2.0 * t - 1.0) * (2.0 * t - 1.0)) * max(nz, 0.0);
    float lx = mix(aR.x + oR.x * high * nz, aL.x + oL.x * high * nz, t) + broad * nx;
    float ly = ${f(FIGURE.hipY)} + mix(aR.y + oR.y * (high * nz - sag), aL.y + oL.y * (high * nz - sag), t);
    float lz = mix(aR.z + oR.z * (high * nz - sag), aL.z + oL.z * (high * nz - sag), t);
    if (qHemWay.z > 0.0) {
      // On the ground: the sides fall to the grass and lie there.
      float ground = qHemWay.z + 0.0012 + 0.3 * max(off, 0.0);
      float fall = smoothstep(0.5, -0.45, nz) * smoothstep(-0.004, 0.02, s);
      float up = max(0.0, ly - ground);
      lx = lx + nx * fall * (0.004 + 0.42 * up);
      ly = mix(ly, ground, fall);
      float under = max(0.0, ground - ly);
      ly = ly + under;
      lz = lz + nz * under * 0.6;
      lx = lx + nx * under * 0.4;
    }
    // Before, it leaves the hips for the lap at once; behind, it goes down round the seat and under it first.
    float round1 = smoothstep(-0.45, 0.35, nz);
    float g = smoothstep(mix(0.011, -0.012, round1), mix(0.035, 0.012, round1), deep);
    lain = vec3(mix(px, lx, g), mix(py, ly, g), mix(pz, lz, g));
    if (lap >= 1.0) return lain;
  }
  // Hanging. The ring as it would hang by itself, swung and turned and flared, more toward the hem.
  float u = clamp(deep / ${f(HEM.full)}, 0.0, 1.2);
  float uu = u * sqrt(u);
  float nearL = (x - ${f(FIGURE.hipX)}) / 0.03;
  float nearR = (x + ${f(FIGURE.hipX)}) / 0.03;
  float ride = max(qHemRide(py, qHemL.x, qHemL.y, qHemUp.x) * exp(-nearL * nearL), qHemRide(py, qHemR.x, qHemR.y, qHemUp.y) * exp(-nearR * nearR));
  py = py + ride * smoothstep(0.1, -0.6, nz);
  vec4 legL = qHemLeg(py, deep, 1.0, wide, qHemL.x, qHemL.y, qHemL.z, qHemL.w, qHemUp.x);
  vec4 legR = qHemLeg(py, deep, -1.0, wide, qHemR.x, qHemR.y, qHemR.z, qHemR.w, qHemUp.y);
  // Cloth does not stretch: what the legs take before and behind comes in at the sides.
  float ahead = max(legL.y + legL.w, legR.y + legR.w);
  float behind = min(legL.y - legL.w, legR.y - legR.w);
  float taken = clamp((ahead - behind) / (2.0 * rz) - 1.0, 0.0, 1.0) * u;
  float open = 1.0 + qHemSway.w * uu;
  float hx = px * open * (1.0 - 0.3 * taken);
  float hz = pz * open;
  float turn = qHemSway.z * uu;
  float tx = hx * cos(turn) + hz * sin(turn);
  hz = hz * cos(turn) - hx * sin(turn);
  hx = tx + qHemSway.x * uu;
  hz = hz + qHemSway.y * uu - deep * sin(qHemWay.y) * smoothstep(-0.012, 0.02, deep);
  hz = hz + 0.32 * deep * qHemWay.w * nz * u;
  // Round the two legs. A coat is open before and behind: there each side of it knows its own leg alone.
  float gone = abs(legL.y - legR.y);
  float apart = kind > 0.15 && kind < 0.25 ? 0.05 * smoothstep(${f(HEM.vent)}, ${f(HEM.vent + 0.012)}, deep) * smoothstep(0.98, 0.82, abs(nx)) * smoothstep(0.002, 0.016, gone) : 0.0;
  float eL = sqrt(legL.z * legL.z * nx * nx + legL.w * legL.w * nz * nz) + 0.000001;
  float eR = sqrt(legR.z * legR.z * nx * nx + legR.w * legR.w * nz * nz) + 0.000001;
  float hH = hx * nx + hz * nz;
  float hL = legL.x * nx + legL.y * nz + eL + room - (x < 0.0 ? apart : 0.0);
  float hR = legR.x * nx + legR.y * nz + eR + room - (x > 0.0 ? apart : 0.0);
  float most = max(hH, max(hL, hR));
  // (Between two legs far apart it is a sail and no board: drawn tight, all of its cloth would lie on the legs.)
  float soft = min(mix(700.0, 260.0, smoothstep(0.0, 0.08, deep)), 9.0 / max(gone, 0.01));
  float wH = exp((hH - most) * soft);
  float wL = exp((hL - most) * soft);
  float wR = exp((hR - most) * soft);
  float sum = wH + wL + wR;
  float qx = (wH * hx + wL * (legL.x + legL.z * legL.z * nx / eL + room * nx) + wR * (legR.x + legR.z * legR.z * nx / eR + room * nx)) / sum;
  float qz = (wH * hz + wL * (legL.y + legL.w * legL.w * nz / eL + room * nz) + wR * (legR.y + legR.w * legR.w * nz / eR + room * nz)) / sum;
  float push = most + log(sum) / soft - (qx * nx + qz * nz);
  qx = qx + nx * push;
  qz = qz + nz * push;
  // (An open edge is not carried off to the middle of its leg: it goes out and in with it, and stays where it hangs.)
  float open1 = kind > 0.15 && kind < 0.25 ? smoothstep(0.75, 0.25, abs(nx)) * smoothstep(${f(HEM.vent - 0.012)}, ${f(HEM.vent - 0.002)}, deep) : 0.0;
  qx = mix(qx, hx, open1);
  // A coat's two sides part at the vent as the legs do.
  float part = apart * 20.0 * smoothstep(0.5, 0.0, abs(nx)) * u;
  qx = qx + (x < 0.0 ? -1.0 : 1.0) * part * 0.1 * gone;
  // And what goes out comes up.
  float g = smoothstep(-0.012, 0.004, deep);
  float gx = (qx - px) * g;
  float gz = (qz - pz) * g;
  float long1 = ${f(0.1675)} - py + 0.012;
  float gy = min(0.024, (gx * gx + gz * gz) / (2.0 * long1));
  return vec3(mix(px + gx, lain.x, lap), mix(py + gy, lain.y, lap), mix(pz + gz, lain.z, lap));
}
`;
}
