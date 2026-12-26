// How a beast's parts bend, said once: the sums as TypeScript (the CPU puts a neck, a tail and the legs' tops
// where the bent back has them) and as GLSL (the figures' material bends the mesh itself). Every part is still
// one instanced mesh and one matrix; a part that bends carries eight numbers more an instance, and one that does
// not carries zeros and is drawn as it was built.
//
// Three ways to bend, by `at[3]`:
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

export const FLEX = { none: 0, back: 1, joint: 2, whip: 3 } as const;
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
}
const turn: Turn = { pitch: 0, yaw: 0, roll: 0, from: [0, 0, 0], to: [0, 0, 0], thin: 1 };

function turnAt(x: Flex, p: Readonly<V3>): Turn {
  const [a, b, c, d] = x.f;
  const [y0, z0, len, mode] = x.at;
  const t = turn;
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
  const u = Math.max(0, along / len);
  t.pitch = a * u;
  t.yaw = b * u;
  t.roll = c * u;
  t.from[0] = 0;
  t.from[1] = y0 + wy * u * len;
  t.from[2] = z0 + wz * u * len;
  // Along the way it points, and off it as the pitch turns it (a pitch takes +z toward -y).
  const on = len * onward(a, u);
  const off = len * aside(a, u);
  t.to[0] = len * aside(b, u) * wz;
  t.to[1] = y0 + wy * on - wz * off;
  t.to[2] = z0 + wz * (on + len * (onward(b, u) - u)) + wy * off;
  return t;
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
  let vx = (p[0] - t.from[0]) * t.thin;
  let vy = (p[1] - t.from[1]) * t.thin;
  let vz = p[2] - t.from[2];
  let c = Math.cos(t.roll);
  let s = Math.sin(t.roll);
  [vx, vy] = [vx * c - vy * s, vx * s + vy * c];
  c = Math.cos(t.pitch);
  s = Math.sin(t.pitch);
  [vy, vz] = [vy * c - vz * s, vy * s + vz * c];
  c = Math.cos(t.yaw);
  s = Math.sin(t.yaw);
  [vx, vz] = [vx * c + vz * s, -vx * s + vz * c];
  out[0] = t.to[0] + vx;
  out[1] = t.to[1] + vy;
  out[2] = t.to[2] + vz;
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
float qFxOnward(float k, float u) { return abs(k) < 1e-3 ? u : sin(k * u) / k; }
float qFxAside(float k, float u) { return abs(k) < 1e-3 ? 0.5 * k * u * u : (1.0 - cos(k * u)) / k; }
void qFlexSet(vec3 p) {
  qFxOn = iFlexAt.w > 0.5 && iFlexAt.z > 0.0;
  if (!qFxOn) return;
  float y0 = iFlexAt.x;
  float z0 = iFlexAt.y;
  float len = iFlexAt.z;
  qFxThin = 1.0;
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
  qFxTurn = iFlex.xyz * u;
  qFxFrom = vec3(0.0, y0 + wy * u * len, z0 + wz * u * len);
  float on = len * qFxOnward(iFlex.x, u);
  float off = len * qFxAside(iFlex.x, u);
  qFxTo = vec3(len * qFxAside(iFlex.y, u) * wz, y0 + wy * on - wz * off, z0 + wz * (on + len * (qFxOnward(iFlex.y, u) - u)) + wy * off);
}
vec3 qFlexTurn(vec3 v) {
  float c = cos(qFxTurn.z), s = sin(qFxTurn.z);
  v = vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
  c = cos(qFxTurn.x); s = sin(qFxTurn.x);
  v = vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
  c = cos(qFxTurn.y); s = sin(qFxTurn.y);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
vec3 qFlexPoint(vec3 p) {
  if (!qFxOn) return p;
  vec3 v = p - qFxFrom;
  v.xy *= qFxThin;
  return qFxTo + qFlexTurn(v);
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
