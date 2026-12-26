// How a beast's parts bend, said once: the sums as TypeScript (the CPU puts a neck, a tail and the legs' tops
// where the bent back has them) and as GLSL (the figures' material bends the mesh itself). Every part is still
// one instanced mesh and one matrix; a part that bends carries eight numbers more an instance, and one that does
// not carries zeros and is drawn as it was built.
//
// Five ways to bend, by `at[3]`:
//
// - 1, a back: a run along z through (y `at[0]`, z `at[1]`), `at[2]` either way from its middle to the shoulders and
//   to the hips. `f` is its arch (radians at the shoulders, as much the other way at the hips: + is the back up and
//   both ends down, a cat's; - is hollow), its bend to the side (+ both ends toward +x), its twist (+ the
//   shoulders' left side up and the hips' down) and its stretch (1 as built; a longer back is a thinner one).
// - 2, a joint: everything past the pivot (y `at[0]`, z `at[1]`) in the direction `f[3]` (radians in the yz plane
//   from +z toward +y) turns about it by pitch `f[0]`, yaw `f[1]` and roll `f[2]`, eased in over `at[2]` tiles either
//   side of it: a poll, a fetlock.
// - 3, a whip: from a root (y `at[0]`, z `at[1]`) out along the direction `f[3]`, a curve that turns evenly by pitch
//   `f[0]` and yaw `f[1]` (and rolls by `f[2]`) over `at[2]` tiles: a tail, a long ear.
// - 4, wings: a bird built with them out along x, body and all. What lies past `at[0]` to either side (at the height
//   `at[1]`, the wing's own line at z 0) lifts at the shoulder by `f[0]` (+ up) and turns evenly on from there over
//   `at[2]` tiles: up by `f[1]`, back by `f[2]`, its leading edge down by `f[3]`. What lies nearer in stays as it is.
// - 5, a neck: from a root (y `at[0]`, z `at[1]`) out along the direction `f[3]` for `at[2]` tiles, a curve that turns
//   by pitch `f[0]` and half of the yaw `f[1]`, and at its end the head, turned there by the pitch `f[2]` and the other
//   half of the yaw. The root does not move, so no seam opens where it meets the chest.
import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Matrix4,
  type BufferGeometry,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { V3 } from './geometry';

/** The four numbers of a bend and the four of where it is (see the file's head). */
export interface Flex {
  f: [number, number, number, number];
  at: [number, number, number, number];
}

export const FLEX = { none: 0, back: 1, joint: 2, whip: 3, wings: 4, neck: 5 } as const;
/** Floats an instance: `f` and `at`. */
export const FLEX_SIZE = 8;
export const FLEX_ATTRIBUTES = ['iFlex', 'iFlexAt'] as const;

/** No bend at all (what a part that never bends is pushed with). */
export const newFlex = (): Flex => ({ f: [0, 0, 0, 1], at: [0, 0, 0, 0] });

export function setBack(
  out: Flex,
  cy: number,
  cz: number,
  half: number,
  arch: number,
  side: number,
  twist: number,
  stretch: number,
): Flex {
  out.f[0] = arch;
  out.f[1] = side;
  out.f[2] = twist;
  out.f[3] = stretch;
  out.at[0] = cy;
  out.at[1] = cz;
  out.at[2] = half;
  out.at[3] = FLEX.back;
  return out;
}

export function setJoint(
  out: Flex,
  y: number,
  z: number,
  band: number,
  way: number,
  pitch: number,
  yaw = 0,
  roll = 0,
): Flex {
  out.f[0] = pitch;
  out.f[1] = yaw;
  out.f[2] = roll;
  out.f[3] = way;
  out.at[0] = y;
  out.at[1] = z;
  out.at[2] = band;
  out.at[3] = FLEX.joint;
  return out;
}

export function setWhip(
  out: Flex,
  y: number,
  z: number,
  length: number,
  way: number,
  pitch: number,
  yaw = 0,
  roll = 0,
): Flex {
  setJoint(out, y, z, length, way, pitch, yaw, roll);
  out.at[3] = FLEX.whip;
  return out;
}

/** Wings built out along x: hinged at `x` either side (at height `y`), `length` long from there. See the file's head. */
export function setWings(
  out: Flex,
  x: number,
  y: number,
  length: number,
  lift: number,
  bend: number,
  sweep = 0,
  twist = 0,
): Flex {
  out.f[0] = lift;
  out.f[1] = bend;
  out.f[2] = sweep;
  out.f[3] = twist;
  out.at[0] = x;
  out.at[1] = y;
  out.at[2] = length;
  out.at[3] = FLEX.wings;
  return out;
}

/** A neck and the head on it: the curve's `pitch` and `yaw`, and the head's own pitch at the `poll`. See the file's head. */
export function setNeck(
  out: Flex,
  y: number,
  z: number,
  length: number,
  way: number,
  pitch: number,
  yaw = 0,
  poll = 0,
): Flex {
  setJoint(out, y, z, length, way, pitch, yaw, poll);
  out.at[3] = FLEX.neck;
  return out;
}

export function clearFlex(out: Flex): Flex {
  out.f[0] = out.f[1] = out.f[2] = 0;
  out.f[3] = 1;
  out.at.fill(0);
  return out;
}

/** One back's bend eased toward another's (`u` 0 to 1); a back with none takes the other's place and none of its bend. */
export function mixFlex(a: Readonly<Flex>, b: Readonly<Flex>, u: number, out: Flex): Flex {
  const where = a.at[3] === FLEX.none ? b.at : a.at;
  for (let k = 0; k < 4; k++) out.f[k] = a.f[k]! + (b.f[k]! - a.f[k]!) * u;
  const [y, z, len, mode] = where;
  out.at[0] = y;
  out.at[1] = z;
  out.at[2] = len;
  out.at[3] = mode;
  return out;
}

/** sin(k u) / k and (1 - cos(k u)) / k: how far a curve that turns by k over its length has gone on, and aside, at u. */
const onward = (k: number, u: number): number => (Math.abs(k) < 1e-3 ? u : Math.sin(k * u) / k);
const aside = (k: number, u: number): number =>
  Math.abs(k) < 1e-3 ? 0.5 * k * u * u : (1 - Math.cos(k * u)) / k;

const ease = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** The share of a wing over which its shoulder's hinge is eased, and of a neck, either side of the poll, over which the head's turn is. */
const SHOULDER = 0.16;
const POLL = 0.2;

/** The turn (pitch, yaw, roll) a rest point takes, where its own middle goes to, and how far off it the point is. */
interface Turn {
  pitch: number;
  yaw: number;
  roll: number;
  /** The rest point the turn is about, and where the bend puts that. */
  from: V3;
  to: V3;
  /** What is left of the point's distance from it, across. */
  thin: number;
  /** A neck's head turns first, about the poll: its pitch and its yaw there, and where that is. */
  head: { pitch: number; yaw: number; at: V3 } | null;
}
const turn: Turn = { pitch: 0, yaw: 0, roll: 0, from: [0, 0, 0], to: [0, 0, 0], thin: 1, head: null };
const pollTurn = { pitch: 0, yaw: 0, at: [0, 0, 0] as V3 };

function turnAt(x: Flex, p: Readonly<V3>): Turn {
  const [a, b, c, d] = x.f;
  const [y0, z0, len, mode] = x.at;
  const t = turn;
  t.head = null;
  if (mode === FLEX.wings) {
    // (`at` is the shoulder's x and y here.)
    const s = p[0] < 0 ? -1 : 1;
    const u = Math.max(0, (Math.abs(p[0]) - y0) / len);
    const lift = a * ease(u / SHOULDER);
    const [on, up] = [len * onward(b, u), len * aside(b, u)];
    const out = on * Math.cos(lift) - up * Math.sin(lift);
    const k = u > 1e-6 ? onward(c, u) / u : 1;
    t.pitch = d * u;
    t.yaw = s * c * u;
    t.roll = s * (lift + b * u);
    t.thin = 1;
    t.from[0] = s * (y0 + u * len);
    t.from[1] = z0;
    t.from[2] = 0;
    t.to[0] = s * (y0 + out * k);
    t.to[1] = z0 + on * Math.sin(lift) + up * Math.cos(lift);
    t.to[2] = u > 1e-6 ? (-out * aside(c, u)) / u : 0;
    if (u === 0) {
      t.from[0] = t.to[0] = p[0];
      t.to[1] = z0;
    }
    return t;
  }
  if (mode === FLEX.back) {
    const u = (p[2] - z0) / len;
    t.pitch = a * u;
    t.yaw = b * u;
    t.roll = c * u;
    t.thin = 1 / Math.sqrt(d);
    t.from[0] = 0;
    t.from[1] = y0;
    t.from[2] = p[2];
    const s = len * d;
    t.to[0] = s * aside(b, u);
    t.to[1] = y0 - s * aside(a, u);
    t.to[2] = z0 + s * (onward(a, u) + onward(b, u) - u);
    return t;
  }
  const wy = Math.sin(d);
  const wz = Math.cos(d);
  const along = (p[1] - y0) * wy + (p[2] - z0) * wz;
  t.thin = 1;
  if (mode === FLEX.joint) {
    const k = ease(0.5 + (0.5 * along) / len);
    t.pitch = a * k;
    t.yaw = b * k;
    t.roll = c * k;
    t.from[0] = t.to[0] = 0;
    t.from[1] = t.to[1] = y0;
    t.from[2] = t.to[2] = z0;
    return t;
  }
  let u = Math.max(0, along / len);
  let [yaw, roll] = [b, c];
  if (mode === FLEX.neck) {
    // The head at the end of it turns by itself, and past the poll the curve goes straight on.
    const k = ease(0.5 + (0.5 * (along / len - 1)) / POLL);
    pollTurn.pitch = c * k;
    pollTurn.yaw = 0.5 * b * k;
    pollTurn.at[1] = y0 + wy * len;
    pollTurn.at[2] = z0 + wz * len;
    t.head = pollTurn;
    u = Math.min(1, u);
    [yaw, roll] = [0.5 * b, 0];
  }
  t.pitch = a * u;
  t.yaw = yaw * u;
  t.roll = roll * u;
  t.from[0] = 0;
  t.from[1] = y0 + wy * u * len;
  t.from[2] = z0 + wz * u * len;
  // Along the way it points, and off it as the pitch turns it (a pitch takes +z toward -y).
  const on = len * onward(a, u);
  const off = len * aside(a, u);
  t.to[0] = len * aside(yaw, u) * wz;
  t.to[1] = y0 + wy * on - wz * off;
  t.to[2] = z0 + wz * (on + len * (onward(yaw, u) - u)) + wy * off;
  return t;
}

const spun: V3 = [0, 0, 0];
/** A vector turned by roll, then pitch, then yaw. */
function spin(vx: number, vy: number, vz: number, pitch: number, yaw: number, roll: number): V3 {
  let c = Math.cos(roll);
  let s = Math.sin(roll);
  [vx, vy] = [vx * c - vy * s, vx * s + vy * c];
  c = Math.cos(pitch);
  s = Math.sin(pitch);
  [vy, vz] = [vy * c - vz * s, vy * s + vz * c];
  c = Math.cos(yaw);
  s = Math.sin(yaw);
  spun[0] = vx * c + vz * s;
  spun[1] = vy;
  spun[2] = -vx * s + vz * c;
  return spun;
}

/** Where a bend puts a rest point of its part. */
export function flexPoint(x: Flex, p: Readonly<V3>, out: V3 = [0, 0, 0]): V3 {
  if (x.at[3] === FLEX.none || x.at[2] <= 0) {
    out[0] = p[0];
    out[1] = p[1];
    out[2] = p[2];
    return out;
  }
  const t = turnAt(x, p);
  let [px, py, pz] = p;
  if (t.head) {
    const { at, pitch, yaw } = t.head;
    const v = spin(px - at[0], py - at[1], pz - at[2], pitch, yaw, 0);
    [px, py, pz] = [at[0] + v[0], at[1] + v[1], at[2] + v[2]];
  }
  const v = spin(
    (px - t.from[0]) * t.thin,
    (py - t.from[1]) * t.thin,
    pz - t.from[2],
    t.pitch,
    t.yaw,
    t.roll,
  );
  out[0] = t.to[0] + v[0];
  out[1] = t.to[1] + v[1];
  out[2] = t.to[2] + v[2];
  return out;
}

const mR = new Matrix4();
const moved: V3 = [0, 0, 0];

/** The rigid turn a bend gives whatever is fixed to its part at a rest point (a neck on a back, a tail on a rump). */
export function flexMatrix(x: Flex, p: Readonly<V3>, out: Matrix4): Matrix4 {
  if (x.at[3] === FLEX.none || x.at[2] <= 0) return out.identity();
  flexPoint(x, p, moved);
  const t = turnAt(x, p);
  out.makeTranslation(moved[0], moved[1], moved[2]);
  out.multiply(mR.makeRotationY(t.yaw));
  out.multiply(mR.makeRotationX(t.pitch));
  out.multiply(mR.makeRotationZ(t.roll));
  if (t.head) out.multiply(mR.makeRotationY(t.head.yaw)).multiply(mR.makeRotationX(t.head.pitch));
  return out.multiply(mR.makeTranslation(-p[0], -p[1], -p[2]));
}

/** Writes a bend's eight numbers into the two attributes' arrays at instance `i`; none when left out. */
export function writeFlex(f: Float32Array, at: Float32Array, i: number, x?: Readonly<Flex>): void {
  const o = i * 4;
  for (let k = 0; k < 4; k++) {
    f[o + k] = x ? x.f[k]! : k === 3 ? 1 : 0;
    at[o + k] = x ? x.at[k]! : 0;
  }
}

/** Gives a geometry the two attributes (`count` instances, none of them bent) and returns them to be written. */
export function flexAttributes(
  g: BufferGeometry,
  count = 1,
): [InstancedBufferAttribute, InstancedBufferAttribute] {
  const made = FLEX_ATTRIBUTES.map((name) => {
    const a = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    a.setUsage(DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  }) as [InstancedBufferAttribute, InstancedBufferAttribute];
  for (let i = 0; i < count; i++) writeFlex(made[0].array as Float32Array, made[1].array as Float32Array, i);
  return made;
}

/** The shader's copy of the sums above: `qFlexSet(position)` first, then the point and the normal through it. */
export const FLEX_VERTEX_HEAD = /* glsl */ `
attribute vec4 iFlex;
attribute vec4 iFlexAt;
vec3 qFxTurn;
vec3 qFxFrom;
vec3 qFxTo;
float qFxThin;
bool qFxOn;
// A neck's head: its own turn, and the poll it turns about.
bool qFxNeck;
vec3 qFxHead;
vec3 qFxPoll;
float qFxOnward(float k, float u) { return abs(k) < 1e-3 ? u : sin(k * u) / k; }
float qFxAside(float k, float u) { return abs(k) < 1e-3 ? 0.5 * k * u * u : (1.0 - cos(k * u)) / k; }
void qFlexSet(vec3 p) {
  qFxOn = iFlexAt.w > 0.5 && iFlexAt.z > 0.0;
  qFxNeck = iFlexAt.w > 4.5;
  if (!qFxOn) return;
  float y0 = iFlexAt.x;
  float z0 = iFlexAt.y;
  float len = iFlexAt.z;
  qFxThin = 1.0;
  if (iFlexAt.w > 3.5 && !qFxNeck) {
    float side = p.x < 0.0 ? -1.0 : 1.0;
    float u = (abs(p.x) - y0) / len;
    qFxOn = u > 0.0;
    if (!qFxOn) return;
    float lift = iFlex.x * smoothstep(0.0, ${SHOULDER.toFixed(2)}, u);
    float on = len * qFxOnward(iFlex.y, u);
    float up = len * qFxAside(iFlex.y, u);
    float far = on * cos(lift) - up * sin(lift);
    qFxTurn = vec3(iFlex.w * u, side * iFlex.z * u, side * (lift + iFlex.y * u));
    qFxFrom = vec3(side * (y0 + u * len), z0, 0.0);
    qFxTo = vec3(side * (y0 + far * qFxOnward(iFlex.z, u) / max(u, 1e-5)), z0 + on * sin(lift) + up * cos(lift), -far * qFxAside(iFlex.z, u) / max(u, 1e-5));
    return;
  }
  if (iFlexAt.w < 1.5) {
    float u = (p.z - z0) / len;
    float s = len * iFlex.w;
    qFxTurn = iFlex.xyz * u;
    qFxThin = inversesqrt(iFlex.w);
    qFxFrom = vec3(0.0, y0, p.z);
    qFxTo = vec3(s * qFxAside(iFlex.y, u), y0 - s * qFxAside(iFlex.x, u), z0 + s * (qFxOnward(iFlex.x, u) + qFxOnward(iFlex.y, u) - u));
    return;
  }
  float wy = sin(iFlex.w);
  float wz = cos(iFlex.w);
  float along = (p.y - y0) * wy + (p.z - z0) * wz;
  if (iFlexAt.w < 2.5) {
    qFxTurn = iFlex.xyz * smoothstep(-len, len, along);
    qFxFrom = vec3(0.0, y0, z0);
    qFxTo = qFxFrom;
    return;
  }
  float u = max(0.0, along / len);
  vec3 bend = iFlex.xyz;
  if (qFxNeck) {
    float k = smoothstep(1.0 - ${POLL.toFixed(2)}, 1.0 + ${POLL.toFixed(2)}, along / len);
    qFxHead = vec3(bend.z, 0.5 * bend.y, 0.0) * k;
    qFxPoll = vec3(0.0, y0 + wy * len, z0 + wz * len);
    u = min(1.0, u);
    bend = vec3(bend.x, 0.5 * bend.y, 0.0);
  }
  qFxTurn = bend * u;
  qFxFrom = vec3(0.0, y0 + wy * u * len, z0 + wz * u * len);
  float on = len * qFxOnward(bend.x, u);
  float off = len * qFxAside(bend.x, u);
  qFxTo = vec3(len * qFxAside(bend.y, u) * wz, y0 + wy * on - wz * off, z0 + wz * (on + len * (qFxOnward(bend.y, u) - u)) + wy * off);
}
vec3 qFxSpin(vec3 v, vec3 turn) {
  float c = cos(turn.z), s = sin(turn.z);
  v = vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
  c = cos(turn.x); s = sin(turn.x);
  v = vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
  c = cos(turn.y); s = sin(turn.y);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
vec3 qFlexTurn(vec3 v) {
  return qFxSpin(qFxNeck ? qFxSpin(v, qFxHead) : v, qFxTurn);
}
vec3 qFlexPoint(vec3 p) {
  if (!qFxOn) return p;
  if (qFxNeck) p = qFxPoll + qFxSpin(p - qFxPoll, qFxHead);
  vec3 v = p - qFxFrom;
  v.xy *= qFxThin;
  return qFxTo + qFxSpin(v, qFxTurn);
}
`;

/** Bends the figures' meshes by their instances' flex: every mesh drawn with the material must carry the attributes. */
export function patchFlex(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${FLEX_VERTEX_HEAD}`)
    .replace(
      '#include <beginnormal_vertex>',
      '#include <beginnormal_vertex>\nqFlexSet(position);\nif (qFxOn) objectNormal = qFlexTurn(objectNormal);',
    )
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = qFlexPoint(transformed);');
}
