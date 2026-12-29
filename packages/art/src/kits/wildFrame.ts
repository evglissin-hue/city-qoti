// What the wild ones are drawn from each frame, and the small sums their poses share (rabbit.ts, deer.ts, fox.ts,
// heron.ts, smallWild.ts). A pose call writes its parts into a `WildFrame`: a list of (geometry, matrix, tint, bend)
// the caller draws, one instanced draw per geometry.
import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { clearFlex, newFlex, type Flex } from '../flex';

/** What to draw this frame: per entry a geometry, its matrix (world), a tint and how it bends (flex.ts). */
export interface WildFrame {
  n: number;
  geo: BufferGeometry[];
  m: Matrix4[];
  tint: Color[];
  bend: Flex[];
}

export function newWildFrame(): WildFrame {
  return { n: 0, geo: [], m: [], tint: [], bend: [] };
}

const nowhere = new Matrix4();

/** Adds an entry and returns its matrix to fill. */
export function emit(
  f: WildFrame,
  geo: BufferGeometry | undefined,
  tint: number | Readonly<Color> = 0xffffff,
): Matrix4 {
  const i = f.n;
  if (!geo) return nowhere;
  if (i >= f.m.length) {
    f.m.push(new Matrix4());
    f.tint.push(new Color());
    f.geo.push(geo);
    f.bend.push(newFlex());
  }
  f.geo[i] = geo;
  clearFlex(f.bend[i]!);
  if (typeof tint === 'number') f.tint[i]!.setHex(tint);
  else f.tint[i]!.copy(tint);
  f.n++;
  return f.m[i]!;
}

/** Bends the entry just added. */
export function bendLast(f: WildFrame, x: Readonly<Flex>): void {
  const b = f.bend[f.n - 1];
  if (!b) return;
  for (let k = 0; k < 4; k++) {
    b.f[k] = x.f[k]!;
    b.at[k] = x.at[k]!;
  }
}

/**
 * The coat's brush is as wide as suits a cow (coatPaint.ts paints by a part's own measures, tiles). A small beast's
 * parts are therefore built `grain` times their size and drawn that much smaller, so its hair is that much finer.
 */
export function fineCoat(g: BufferGeometry, grain: number): BufferGeometry {
  const at = g.getAttribute('position').array;
  for (let i = 0; i < at.length; i++) at[i]! *= grain;
  g.userData.grain = grain;
  // (Straight on the numbers: a turn of three's own for each of nine thousand corners is a dropped frame.)
  g.boundingBox!.min.multiplyScalar(grain);
  g.boundingBox!.max.multiplyScalar(grain);
  g.boundingSphere!.center.multiplyScalar(grain);
  g.boundingSphere!.radius *= grain;
  return g;
}

const mG = new Matrix4();

/** Draws the entries from `from` on at their true size again (`fineCoat`): the last thing a pose call does. */
export function trueSize(f: WildFrame, from: number): void {
  for (let i = from; i < f.n; i++) {
    const k = f.geo[i]!.userData.grain as number | undefined;
    if (!k) continue;
    f.m[i]!.multiply(mG.makeScale(1 / k, 1 / k, 1 / k));
    const { at } = f.bend[i]!;
    for (const j of [0, 1, 2]) at[j]! *= k;
  }
}

export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const frac = (x: number): number => x - Math.floor(x);
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 0 outside [a, b], rising to 1 at the middle and back: a soft hump. */
export const hump = (x: number, a: number, b: number): number => {
  if (x <= a || x >= b) return 0;
  const s = Math.sin((Math.PI * (x - a)) / (b - a));
  return s * s;
};

/** A seeded wobble: a smooth value in -1..1 that drifts over seconds (ears turning, a head looking about). */
export function drift(t: number, seed: number, speed = 0.35): number {
  const a = t * speed + seed * 1.37;
  return (Math.sin(a) * 0.6 + Math.sin(a * 2.31 + 1.7) * 0.4) * 0.9;
}

/** A value drawn through a cycle: what it is at each of a few phases (0 to 1, in order), smooth between and round. */
export type Keys = readonly (readonly [phase: number, value: number])[];

/** Reads a cycle's curve at a phase. */
export function keyed(keys: Keys, phase: number): number {
  const n = keys.length;
  const p = frac(phase);
  let i = n - 1;
  while (i > 0 && keys[i]![0] > p) i--;
  if (keys[i]![0] > p) i = n - 1;
  const at = (k: number): [number, number] => {
    const q = keys[((k % n) + n) % n]!;
    return [q[0] + Math.floor(k / n), q[1]];
  };
  // (Before the first key it is the last one's stretch, a cycle ago.)
  const off = keys[0]![0] > p ? -1 : 0;
  const base = i + off * n;
  const [t0, v0] = at(base - 1);
  const [t1, v1] = at(base);
  const [t2, v2] = at(base + 1);
  const [t3, v3] = at(base + 2);
  const d = t2 - t1 || 1;
  const u = (p - t1) / d;
  // Through each key as fast as its two neighbors ask, and still at a key that is the top or the bottom of a turn.
  const slope = (a: number, va: number, b: number, vb: number, c: number, vc: number): number => {
    const [l, r] = [(vb - va) / (b - a || 1), (vc - vb) / (c - b || 1)];
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  };
  const m1 = slope(t0, v0, t1, v1, t2, v2) * d;
  const m2 = slope(t1, v1, t2, v2, t3, v3) * d;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * v2 + (u3 - u2) * m2;
}

// Scratch for the matrices below.
const vX = new Vector3();
const vY = new Vector3();
const vZ = new Vector3();
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();

/**
 * A stick's matrix: from `a` (its top) to `b` (its foot), radius `r` (and `rz` front to back), its side along
 * `side`: the stick's local -y runs from a to b, its whole length.
 */
export function stickM(out: Matrix4, a: Vector3, b: Vector3, r: number, side: Vector3, rz = r): Matrix4 {
  vY.subVectors(a, b);
  const len = vY.length() || 1e-6;
  boneAxes(vY, side);
  return out.makeBasis(vX.multiplyScalar(r), vY.multiplyScalar(len), vZ.multiplyScalar(rz)).setPosition(a);
}

/** A bone's matrix at its own size: its local -y runs from `a` toward `b`, +x along `side`, +z its front. */
export function boneM(out: Matrix4, a: Vector3, b: Vector3, side: Vector3, k = 1): Matrix4 {
  vY.subVectors(a, b);
  boneAxes(vY, side);
  return out.makeBasis(vX.multiplyScalar(k), vY.multiplyScalar(k), vZ.multiplyScalar(k)).setPosition(a);
}

/** The matrix of a part that lies along its own +z, from `a` toward `b`: +x along `side`, +y its front (up, for one that runs back). */
export function alongM(out: Matrix4, a: Vector3, b: Vector3, side: Vector3): Matrix4 {
  vZ.subVectors(b, a).normalize();
  vX.copy(side).addScaledVector(vZ, -side.dot(vZ));
  if (vX.lengthSq() < 1e-10) vX.set(1, 0, 0);
  vX.normalize();
  vY.crossVectors(vZ, vX);
  return out.makeBasis(vX, vY, vZ).setPosition(a);
}

/** vY made a unit, vX as near `side` as it can be square to it, vZ square to both. */
function boneAxes(y: Vector3, side: Vector3): void {
  y.normalize();
  vX.copy(side).addScaledVector(y, -side.dot(y));
  if (vX.lengthSq() < 1e-10) vX.set(1, 0, 0);
  vX.normalize();
  vZ.crossVectors(vX, y);
}

/** How far a bone's front turns down (rad) for what is jointed at its end to point along `way` (a foot at a hock). */
export function turnAtEnd(a: Vector3, b: Vector3, side: Vector3, way: Vector3): number {
  vY.subVectors(a, b);
  boneAxes(vY, side);
  return Math.atan2(-way.dot(vY), way.dot(vZ));
}

/**
 * Two bones from `p` (pivot) to reach `t`, hinged about `side` (+x, the animal's left): the joint goes behind the line
 * between them (`back`, as an elbow or a hock) or before it, as they stand with the leg straight down; as the leg swings
 * the joint swings with it, so it never snaps over when the leg lies along the ground. Writes the joint; returns how far
 * `t` lies past reach (0 when reached).
 */
export function twoBone(
  p: Vector3,
  t: Vector3,
  l1: number,
  l2: number,
  side: Vector3,
  back: boolean,
  joint: Vector3,
): number {
  vA.subVectors(t, p);
  const d = vA.length();
  const reach = l1 + l2;
  if (d >= reach * 0.9999) {
    joint.copy(p).addScaledVector(vA, l1 / (d || 1));
    return d - reach;
  }
  const dd = Math.max(d, Math.abs(l1 - l2) + 1e-6);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const u = vB.copy(vA).divideScalar(d || 1);
  // Square to the line and to the hinge: before a leg that hangs, above one held out before, below one trailed behind.
  const perp = vC.crossVectors(u, side).normalize();
  joint
    .copy(p)
    .addScaledVector(u, a)
    .addScaledVector(perp, back ? -h : h);
  return 0;
}
