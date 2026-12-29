// What a body is like under its clothes, person by person: shoulders, a waist, hips, a bust, a belly, thick or thin
// limbs. One mesh serves everybody, so a build is not a mesh: it is one packed number an instance carries
// (`iFur.z` of everything that does not ride the head), and the vertex shader moves each vertex by it where it lies at
// rest, before any joint turns. What is worn on the trunk goes through the same sums as the trunk, so it still fits.
//
// The sums are said twice, as TypeScript (`shapePoint`: tests, and whatever is built to a body's measure) and as GLSL
// (`shapeGlsl`), from one table of numbers.
import type { V3 } from './geometry';
import { FIGURE, RIG, rigGroup, type Rig } from './rig';

export interface FigureShape {
  /** -1 narrow to 1 broad: the shoulders and the chest, and where the arms hang. */
  shoulders: number;
  /** -1 drawn in to 1 thick. */
  waist: number;
  /** -1 narrow to 1 broad: the hips, the seat, and how far apart the legs stand. */
  hips: number;
  /** -1 thin to 1 thick: arms, hands, legs and shoes. */
  limbs: number;
  /** 0 none to 1. */
  bust: number;
  belly: number;
  /**
   * What is worn below the waist: nothing said, trousers; 1 to 3 a skirt over stockings, short to long. The legs are
   * the body's own mesh, made as trousers, so under a skirt the shader draws them in to the leg itself (`stocking`).
   */
  skirt?: number;
}

/** Nobody in particular: the body as it is built. */
export const PLAIN_SHAPE: Readonly<FigureShape> = Object.freeze({
  shoulders: 0,
  waist: 0,
  hips: 0,
  limbs: 0,
  bust: 0,
  belly: 0,
});

const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
const four = (v: number): number => Math.round((clamp(v, -1, 1) + 1) * 7);
const three = (v: number): number => Math.round(clamp(v, 0, 1) * 7);

/**
 * A shape as one exact float, below 0 (a head's scale, which has the same place on what rides a head, is above it): two
 * sixteenths-and-a-bit an axis from -1 to 1 in sevenths, the bust and the belly in sevenths, and in the two bits a
 * float has left over them the skirt. 0 is no shape at all.
 */
export function packShape(s: Readonly<FigureShape>): number {
  return -(
    1 +
    four(s.shoulders) +
    16 * four(s.waist) +
    256 * four(s.hips) +
    4096 * four(s.limbs) +
    65536 * three(s.bust) +
    524288 * three(s.belly) +
    4194304 * clamp(Math.round(s.skirt ?? 0), 0, 3)
  );
}

export function unpackShape(v: number): FigureShape {
  if (v > -0.5) return { ...PLAIN_SHAPE };
  let n = -v - 1;
  const take = (by: number): number => {
    const k = n % by;
    n = Math.floor(n / by);
    return k;
  };
  const side = (): number => take(16) / 7 - 1;
  const [shoulders, waist, hips, limbs] = [side(), side(), side(), side()];
  const [bust, belly] = [take(8) / 7, take(8) / 7];
  return { shoulders, waist, hips, limbs, bust, belly, ...(n > 0 ? { skirt: n } : {}) };
}

/** How much each part of a shape is, at its full. Lengths in figure units, the rest shares of what is there. */
export const FIGURE_SHAPE = {
  /** The chest and the shoulders: how much wider and deeper, from `chest[0]` up to the full of it at `chest[1]`. */
  chest: [0.178, 0.206],
  wide: 0.105,
  deep: 0.075,
  /** How far out the shoulder joints go. */
  arm: 0.0029,
  /**
   * A shoulder goes up with a raised arm: how far the skin between the trunk and the arm does, and between which heights
   * of the elbow over the shoulder (-1 hanging, 1 straight up) it comes to that.
   */
  rise: 0.008,
  riseFrom: -0.35,
  riseTo: 0.95,
  /** The waist: its height, how far up and down it is felt, wider and deeper. */
  waistY: 0.1685,
  waistBand: 0.0175,
  waistWide: 0.145,
  waistDeep: 0.14,
  /** The hips: from `hip[0]` down to the full of it at `hip[1]`; wider, and the seat deeper; a skirt keeps `hem` of it at its foot. */
  hip: [0.161, 0.143],
  hipWide: 0.115,
  seat: 0.17,
  hem: 0.45,
  leg: 0.0014,
  /** Sat on, the hips spread: from `sat[1]` down to the full of it at `sat[0]`, wider and deeper. */
  sat: [0.13, 0.158],
  satWide: 0.17,
  satDeep: 0.06,
  /** Limbs: how much thicker an arm, a leg, a hand and a shoe. */
  armThick: 0.17,
  legThick: 0.13,
  handThick: 0.1,
  /**
   * A long sleeve over the forearm (whoever's skin tint is flagged for one: packFur): from the rolled sleeve's end down
   * to the cuff, how much thicker than the bare arm it is at its top, what it gains to the wrist, and what the cuff
   * takes in.
   */
  sleeveFrom: 0.1662,
  sleeveTo: 0.1353,
  sleeve: [0.14, 0.13, 0.08],
  sleeveGains: [0.16, 0.142],
  sleeveCuff: [0.1393, 0.1372],
  /** A bust: its height, its reach up and down, its two middles and their breadth, how far it stands out. */
  bustY: 0.1968,
  bustUp: 0.0074,
  bustDown: 0.0118,
  bustX: 0.0098,
  bustBand: 0.0082,
  bustOut: 0.0062,
  /** A belly: its height (it hangs a little over the belt), its reach up and down and to the sides, how far it stands out. */
  bellyY: 0.1718,
  bellyUp: 0.0205,
  bellyDown: 0.0115,
  bellyX: 0.0205,
  bellyOut: 0.0105,
} as const;

/** The middle of an arm by height: a straight line, as near as makes no odds, from the shoulder to the fingertips. */
const ARM_SLOPE = (FIGURE.palmX - FIGURE.shoulderX) / (FIGURE.shoulderY - FIGURE.palm);
export const armMiddle = (y: number): number => FIGURE.shoulderX + (FIGURE.shoulderY - y) * ARM_SLOPE;

const smooth = (a: number, b: number, x: number): number => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const bell = (d: number): number => Math.exp(-d * d);

/**
 * A leg in a stocking, by height: half its breadth, how far it reaches before its middle and behind it. A slim thigh, a
 * knee, a calf behind the shin's line and an ankle that goes into the shoe.
 */
export function stockingRing(y: number): [number, number, number] {
  const thigh = smooth(0.08, 0.122, y);
  const calf = smooth(0.022, 0.05, y);
  // (Below the shoe's collar it is well inside it.)
  const ankle = 0.74 + 0.26 * smooth(0.021, 0.0285, y);
  return [
    (0.0048 + 0.003 * calf + 0.003 * thigh) * ankle,
    (0.005 + 0.0028 * smooth(0.022, 0.06, y) + 0.0009 * bell((y - 0.075) / 0.01) + 0.0028 * thigh) * ankle,
    (0.006 + 0.0044 * calf - 0.0024 * smooth(0.056, 0.076, y) + 0.0038 * thigh) *
      (ankle * 0.94 + 0.06 * thigh),
  ];
}

/** A point of a trouser leg drawn in to the stockinged leg inside it (what is inside that already stays). */
export function stocking(p: Readonly<V3>): V3 {
  const mid = p[0] < 0 ? -FIGURE.hipX : FIGURE.hipX;
  const [x, z] = [p[0] - mid, p[2]];
  const l = Math.sqrt(x * x + z * z);
  if (l < 1e-6) return [p[0], p[1], p[2]];
  const [rx, zf, zb] = stockingRing(p[1]);
  const rz = z >= 0 ? zf : zb;
  const k = Math.min(1, 1 / (l * Math.sqrt((x / l / rx) ** 2 + (z / l / rz) ** 2)));
  // (It ends just inside the shoe's collar, which goes with the shin as it does; below that a shoe goes its own way.)
  return [mid + x * k, Math.max(p[1], 0.0188), z * k];
}

function trunk(s: Readonly<FigureShape>, [x, y, z]: Readonly<V3>): V3 {
  const chest = smooth(FIGURE_SHAPE.chest[0], FIGURE_SHAPE.chest[1], y);
  const waist = bell((y - FIGURE_SHAPE.waistY) / FIGURE_SHAPE.waistBand);
  const low = clamp((FIGURE.fork - y) / 0.09, 0, 1);
  const hip = smooth(FIGURE_SHAPE.hip[0], FIGURE_SHAPE.hip[1], y) * (1 - (1 - FIGURE_SHAPE.hem) * low);
  const wide =
    1 +
    FIGURE_SHAPE.wide * s.shoulders * chest +
    FIGURE_SHAPE.waistWide * s.waist * waist +
    FIGURE_SHAPE.hipWide * s.hips * hip;
  const deep =
    1 +
    FIGURE_SHAPE.deep * s.shoulders * chest +
    FIGURE_SHAPE.waistDeep * s.waist * waist +
    (z < 0 ? FIGURE_SHAPE.seat : 0.02) * s.hips * hip;
  const front = smooth(0, 0.012, z);
  const ax = Math.abs(x);
  const db = y - FIGURE_SHAPE.bustY;
  const bust =
    s.bust *
    FIGURE_SHAPE.bustOut *
    bell(db / (db > 0 ? FIGURE_SHAPE.bustUp : FIGURE_SHAPE.bustDown)) *
    Math.max(
      bell((ax - FIGURE_SHAPE.bustX) / FIGURE_SHAPE.bustBand),
      0.62 * smooth(FIGURE_SHAPE.bustX, 0, ax),
    );
  const dv = y - FIGURE_SHAPE.bellyY;
  const belly =
    s.belly *
    FIGURE_SHAPE.bellyOut *
    bell(dv / (dv > 0 ? FIGURE_SHAPE.bellyUp : FIGURE_SHAPE.bellyDown)) *
    bell(ax / FIGURE_SHAPE.bellyX);
  return [x * wide, y, z * deep + (bust + belly) * front];
}

/** How much thicker a long sleeve makes the forearm at a height (1 off it). */
export function sleeveOver(y: number): number {
  if (y > FIGURE_SHAPE.sleeveFrom || y < FIGURE_SHAPE.sleeveTo) return 1;
  const [top, gain, cuff] = FIGURE_SHAPE.sleeve;
  return (
    1 +
    top +
    gain * (1 - smooth(FIGURE_SHAPE.sleeveGains[1], FIGURE_SHAPE.sleeveGains[0], y)) -
    cuff * (1 - smooth(FIGURE_SHAPE.sleeveCuff[1], FIGURE_SHAPE.sleeveCuff[0], y))
  );
}

/**
 * Where a shape puts a rest point of a rig group; `share` is how much of its limb's turn a vertex of the trunk takes
 * where an arm or a thigh grows out of it (`limbShare`), which is also how much of a limb it is here. What is `held` in a
 * hand goes where the hand goes and is no thicker for it. `cloth` says the point is of a leg's cloth and not of a shoe:
 * under a skirt it is a stocking's.
 */
export function shapePoint(
  s: Readonly<FigureShape>,
  p: Readonly<V3>,
  rig: Rig,
  share = 1,
  sleeves = false,
  held = false,
  cloth = false,
): V3 {
  const g = rigGroup(rig);
  if (g === RIG.none || g === RIG.tail) return trunk(s, p);
  if (g === RIG.head || g === RIG.lid || g === RIG.ears) return [p[0], p[1], p[2]];
  // (The left's groups are odd, the right's even: what a hand holds may reach over to the other side.)
  const side = g % 2 === 1 ? 1 : -1;
  const arm =
    g === RIG.armL ||
    g === RIG.armR ||
    g === RIG.forearmL ||
    g === RIG.forearmR ||
    g === RIG.elbowL ||
    g === RIG.elbowR;
  let q: V3;
  if (arm) {
    const mid = side * armMiddle(p[1]);
    const thick = held
      ? 1
      : (1 + (p[1] < FIGURE.wrist ? FIGURE_SHAPE.handThick : FIGURE_SHAPE.armThick) * s.limbs) *
        (sleeves ? sleeveOver(p[1]) : 1);
    q = [mid + (p[0] - mid) * thick + side * FIGURE_SHAPE.arm * s.shoulders, p[1], p[2] * thick];
  } else {
    if (cloth && s.skirt) p = stocking(p);
    const mid = side * FIGURE.hipX;
    const thick =
      1 +
      (p[1] < 0.02 ? FIGURE_SHAPE.handThick : FIGURE_SHAPE.legThick) * s.limbs +
      0.06 * s.hips * smooth(FIGURE.knee, FIGURE.fork, p[1]);
    q = [mid + (p[0] - mid) * thick + side * FIGURE_SHAPE.leg * s.hips, p[1], p[2] * thick];
  }
  if (share >= 1) return q;
  const t = trunk(s, p);
  return [t[0] + (q[0] - t[0]) * share, t[1] + (q[1] - t[1]) * share, t[2] + (q[2] - t[2]) * share];
}

/**
 * How far a shoulder's skin rises with its arm (turned `ax` about x and `az` about z), where it takes `share` of the
 * arm's turn: most half way from the trunk to the arm, and nothing on either, so an arm and what it holds stay put.
 */
export function shoulderRise(ax: number, az: number, share: number): number {
  const up = smooth(FIGURE_SHAPE.riseFrom, FIGURE_SHAPE.riseTo, -Math.cos(ax) * Math.cos(az));
  return FIGURE_SHAPE.rise * up * 4 * share * (1 - share);
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(6))));

/**
 * The same as GLSL, for a program with the attributes `rig`, `paint` and `iFur`. `qShapeSet()` reads `iFur.z`;
 * `qShapeAt(p, arm, leg, share)` is `shapePoint` (its sleeves by the flag of `iFur.x`), `arm` and `leg` 1 for a vertex of
 * one; `qShapeN` turns a normal with it; `qShapeArm`, `qShapeLeg` say how far out a shoulder and a hip go, `qShapeRise`
 * how far up a shoulder goes with its arm.
 */
export function shapeGlsl(): string {
  return /* glsl */ `
// Whether this is a thing in a hand and not the hand (nothing of a body's own on a forearm is cloth or a fixed color).
bool qHeld() {
  float q = floor(rig + 0.5);
  return q > 8.5 && q < 10.5 && paint < 1.5;
}
// The side a limb's vertex is of, by its group: a broom in the right hand reaches over to the left.
float qSideOf() { return mod(floor(rig + 0.5), 2.0) > 0.5 ? 1.0 : -1.0; }
bool qShOn;
vec4 qSh;
vec2 qShB;
// What is worn below the waist: 0 trousers, 1 to 3 a skirt over stockings, short to long.
float qShSkirt;
// How far down on a seat they are (0 standing to 1): sat on, the hips spread.
float qShSeat;
void qShapeSet() {
  qShOn = iFur.z < -0.5;
  qSh = vec4(0.0);
  qShB = vec2(0.0);
  qShSkirt = 0.0;
  qShSeat = 0.0;
  if (!qShOn) return;
  float n = -iFur.z - 1.0;
  vec4 a;
  a.x = mod(n, 16.0); n = floor(n / 16.0);
  a.y = mod(n, 16.0); n = floor(n / 16.0);
  a.z = mod(n, 16.0); n = floor(n / 16.0);
  a.w = mod(n, 16.0); n = floor(n / 16.0);
  qSh = a / 7.0 - 1.0;
  qShB.x = mod(n, 8.0) / 7.0; n = floor(n / 8.0);
  qShB.y = mod(n, 8.0) / 7.0; qShSkirt = floor(n / 8.0);
}
// A leg's cloth (the far figure's too) under a skirt: a stocking (\`stocking\`).
bool qStockinged(float leg) { return leg > 0.5 && qShSkirt > 0.5 && ((paint > 2.5 && paint < 3.5) || paint > 9.5); }
vec3 qStocking(vec3 p) {
  float mid = p.x < 0.0 ? ${f(-FIGURE.hipX)} : ${f(FIGURE.hipX)};
  vec2 o = vec2(p.x - mid, p.z);
  float l = length(o);
  if (l < 0.000001) return p;
  float thigh = smoothstep(0.08, 0.122, p.y);
  float calf = smoothstep(0.022, 0.05, p.y);
  float knee = (p.y - 0.075) / 0.01;
  float rx = 0.0048 + 0.003 * calf + 0.003 * thigh;
  float rz = p.z >= 0.0
    ? 0.005 + 0.0028 * smoothstep(0.022, 0.06, p.y) + 0.0009 * exp(-knee * knee) + 0.0028 * thigh
    : 0.006 + 0.0044 * calf - 0.0024 * smoothstep(0.056, 0.076, p.y) + 0.0038 * thigh;
  float ankle = 0.74 + 0.26 * smoothstep(0.021, 0.0285, p.y);
  rx *= ankle;
  rz *= p.z >= 0.0 ? ankle : ankle * 0.94 + 0.06 * thigh;
  o *= min(1.0, 1.0 / length(o / vec2(rx, rz)));
  return vec3(mid + o.x, max(p.y, 0.0188), o.y);
}
float qShapeArm() { return ${f(FIGURE_SHAPE.arm)} * qSh.x; }
float qShapeLeg() { return ${f(FIGURE_SHAPE.leg)} * qSh.z; }
float qShapeRise(float ax, float az, float share) {
  return ${f(FIGURE_SHAPE.rise)} * smoothstep(${f(FIGURE_SHAPE.riseFrom)}, ${f(FIGURE_SHAPE.riseTo)}, -cos(ax) * cos(az)) * 4.0 * share * (1.0 - share);
}
float qBell(float d) { return exp(-d * d); }
vec3 qShapeTrunk(vec3 p) {
  float chest = smoothstep(${f(FIGURE_SHAPE.chest[0])}, ${f(FIGURE_SHAPE.chest[1])}, p.y);
  float waist = qBell((p.y - ${f(FIGURE_SHAPE.waistY)}) / ${f(FIGURE_SHAPE.waistBand)});
  float low = clamp((${f(FIGURE.fork)} - p.y) / 0.09, 0.0, 1.0);
  float hip = (1.0 - smoothstep(${f(FIGURE_SHAPE.hip[1])}, ${f(FIGURE_SHAPE.hip[0])}, p.y)) * (1.0 - ${f(1 - FIGURE_SHAPE.hem)} * low);
  float sat = qShSeat * (1.0 - smoothstep(${f(FIGURE_SHAPE.sat[0])}, ${f(FIGURE_SHAPE.sat[1])}, p.y));
  float wide = 1.0 + ${f(FIGURE_SHAPE.satWide)} * sat + ${f(FIGURE_SHAPE.wide)} * qSh.x * chest + ${f(FIGURE_SHAPE.waistWide)} * qSh.y * waist + ${f(FIGURE_SHAPE.hipWide)} * qSh.z * hip;
  float deep = 1.0 + ${f(FIGURE_SHAPE.satDeep)} * sat + ${f(FIGURE_SHAPE.deep)} * qSh.x * chest + ${f(FIGURE_SHAPE.waistDeep)} * qSh.y * waist + (p.z < 0.0 ? ${f(FIGURE_SHAPE.seat)} : 0.02) * qSh.z * hip;
  float front = smoothstep(0.0, 0.012, p.z);
  float ax = abs(p.x);
  float db = p.y - ${f(FIGURE_SHAPE.bustY)};
  float bust = qShB.x * ${f(FIGURE_SHAPE.bustOut)} * qBell(db / (db > 0.0 ? ${f(FIGURE_SHAPE.bustUp)} : ${f(FIGURE_SHAPE.bustDown)})) * max(qBell((ax - ${f(FIGURE_SHAPE.bustX)}) / ${f(FIGURE_SHAPE.bustBand)}), 0.62 * (1.0 - smoothstep(0.0, ${f(FIGURE_SHAPE.bustX)}, ax)));
  float dv = p.y - ${f(FIGURE_SHAPE.bellyY)};
  float belly = qShB.y * ${f(FIGURE_SHAPE.bellyOut)} * qBell(dv / (dv > 0.0 ? ${f(FIGURE_SHAPE.bellyUp)} : ${f(FIGURE_SHAPE.bellyDown)})) * qBell(ax / ${f(FIGURE_SHAPE.bellyX)});
  return vec3(p.x * wide, p.y, p.z * deep + (bust + belly) * front);
}
// A long sleeve's thickness over the forearm (the body's skin tint is flagged for one).
float qSleeveOver(float y) {
  if (iFur.x >= 0.0 || y > ${f(FIGURE_SHAPE.sleeveFrom)} || y < ${f(FIGURE_SHAPE.sleeveTo)}) return 1.0;
  return ${f(1 + FIGURE_SHAPE.sleeve[0])} + ${f(FIGURE_SHAPE.sleeve[1])} * (1.0 - smoothstep(${f(FIGURE_SHAPE.sleeveGains[1])}, ${f(FIGURE_SHAPE.sleeveGains[0])}, y)) - ${f(FIGURE_SHAPE.sleeve[2])} * (1.0 - smoothstep(${f(FIGURE_SHAPE.sleeveCuff[1])}, ${f(FIGURE_SHAPE.sleeveCuff[0])}, y));
}
vec3 qShapeAt(vec3 p, float arm, float leg, float share) {
  if (!qShOn && (arm < 0.5 || iFur.x >= 0.0)) return p;
  if (arm + leg < 0.5) return qShapeTrunk(p);
  if (qStockinged(leg)) p = qStocking(p);
  float side = qSideOf();
  float mid = side * (arm > 0.5 ? ${f(FIGURE.shoulderX)} + (${f(FIGURE.shoulderY)} - p.y) * ${f(ARM_SLOPE)} : ${f(FIGURE.hipX)});
  float thick = qHeld() ? 1.0 : arm > 0.5
    ? (1.0 + (p.y < ${f(FIGURE.wrist)} ? ${f(FIGURE_SHAPE.handThick)} : ${f(FIGURE_SHAPE.armThick)}) * qSh.w) * qSleeveOver(p.y)
    : 1.0 + (p.y < 0.02 ? ${f(FIGURE_SHAPE.handThick)} : ${f(FIGURE_SHAPE.legThick)}) * qSh.w + 0.06 * qSh.z * smoothstep(${f(FIGURE.knee)}, ${f(FIGURE.fork)}, p.y);
  vec3 q = vec3(mid + (p.x - mid) * thick + side * (arm > 0.5 ? qShapeArm() : qShapeLeg()), p.y, p.z * thick);
  return share < 1.0 ? mix(qShapeTrunk(p), q, share) : q;
}
vec3 qShapeN(vec3 p, vec3 n, float arm, float leg, float share) {
  if (!qShOn || (arm + leg > 0.5 && share >= 1.0 && !qStockinged(leg))) return n;
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  vec3 o = qShapeAt(p, arm, leg, share);
  vec3 u = qShapeAt(p + t * 0.0006, arm, leg, share) - o;
  vec3 v = qShapeAt(p + b * 0.0006, arm, leg, share) - o;
  vec3 m = cross(u, v);
  return dot(m, m) > 1e-20 ? normalize(m) : n;
}
`;
}
