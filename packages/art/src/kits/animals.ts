// The farm's beasts as the renderer takes them: a body, a head that swings about the neck (grazing,
// looking up), jointed legs (kits/limbs.ts) and a tail, moved with instance matrices. Facing +z,
// standing on y 0, in tile units: a sheep is about 0.4 long, a cow 0.7, a pony 0.6. Each kind is painted in a
// file of its own (sheep.ts, cattle.ts, horses.ts) with the brushes of coat.ts, at two makes: `far`, and `near`
// for coming close, the same masses in the same paint. The `sheep`, `cow` and `pony` kits
// assemble them standing still for the gallery and the picker's portraits. The helpers at the top (a part from the
// rigged builder, a leg, an eye, a leaf of an ear) are the dogs' and the wild ones' too.
import { BufferGeometry, Float32BufferAttribute, Matrix4, Uint8BufferAttribute, Vector3 } from 'three';
import type { V3 } from '../geometry';
import { Makings, type Making, type Steps } from '../making';
import { PAINT, RigBuilder, type Channel, type LatheRow } from '../rig';
import { newQuadMatrices, poseQuad, type Poll, type QuadLimbs } from './limbs';
import { quadRest, type QuadLegs } from '../quadGait';
import { hideMap, piedAt, piedPaint } from '../coatPaint';
import { flexMatrix, flexPoint, newFlex, setNeck, type Flex } from '../flex';
import { WARM_SURFACE } from '../surface';
import { cowArt } from './cattle';
import { PIED } from './coat';
import { cobArt } from './horses';
import { sheepArt, type SheepGuise } from './sheep';
import type { AnimalKind, Kit } from './types';
import { goatArt, pigArt } from './yardBeasts';

export interface AnimalArt {
  body: BufferGeometry;
  head: BufferGeometry;
  leg: BufferGeometry;
  /** Hip (or shoulder) pivots, front left, front right, back left, back right. */
  hips: V3[];
  /** The neck pivot the head swings about. */
  neck: V3;
  /** Ground covered by one full walk cycle, in tiles. */
  stride: number;
  /** Walking pace in tiles per second. */
  pace: number;
  /** Radius for a soft ground shadow. */
  shadow: number;
  /** The jointed legs (kits/limbs.ts) on their bones (quadGait.ts), where the animal has them. */
  quad?: { legs: QuadLegs; limbs: QuadLimbs };
  /** The tail at the near make, a part of its own hanging from `tailRoot` (far, it is the body's). */
  tail?: BufferGeometry;
  tailRoot?: V3;
  /** The head's pitch about `neck` (+ down) that brings the muzzle to the grass, and what the poll gives back of it. */
  graze?: number;
  grazePoll?: number;
  /** The same with its chin on the ground as it lies. */
  chin?: NeckHold;
  /** The head's second joint, at the poll (kits/limbs.ts). */
  poll?: Poll;
  /** How far its jaw drops as it chews (tiles). */
  jaw?: number;
  /** How high its belly hangs over the ground as it stands (tiles): what it lies down on. */
  belly?: number;
  /** Which pied hide it wears (coatPaint.ts, `hideMap`), if it wears one; each beast carries the number of its own map. */
  pied?: { breed: number; young: boolean };
  /** The tail as a whip (flex.ts): its length from `tailRoot`, and the way it hangs (radians in the yz plane from +z up; -pi/2 straight down). */
  tailWhip?: { length: number; way: number };
}

/** An animal's two makes: `far` as the camera's opening view sees it, `near` the same forms finer, with a face. */
export type AnimalLevel = 'far' | 'near';

export interface Tints {
  fur: number;
  light: number;
}

export const FUR: Channel = { hex: 0xffffff, paint: PAINT.fur };
export const LIGHT: Channel = { hex: 0xffffff, paint: PAINT.furLight };
export const hexOf = (hex: number): Channel => ({ hex });
const EYE = 0x1e1815;
const GLINT = 0xfbf8f0;
export const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const unit = (v: V3): V3 => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * One part of an animal from the rigged builder's smooth skins, its coat baked into the vertex
 * colors for the plain kit material. The near make has twice the rings and slices of the builder's
 * own; the far one four fifths of its slices and none of the small things.
 */
export function part(
  level: AnimalLevel,
  tints: Tints,
  make: (b: RigBuilder, near: boolean) => void,
): BufferGeometry {
  const b = new RigBuilder();
  if (level === 'near') b.fine = 2;
  else b.segScale = 0.8;
  make(b, level === 'near');
  return b.build(0.3, { cloth: 0xffffff, fur: tints.fur, furLight: tints.light });
}

/** A leg from the pivot at y 0 down to -len: a soft taper with a knee's hint, and a hoof or paw. */
export function legPart(
  level: AnimalLevel,
  tints: Tints,
  len: number,
  r: number,
  foot: number,
  paw = false,
): BufferGeometry {
  return part(level, tints, (b, near) => {
    // A round haunch up inside the body (so no open top shows as it swings), a slim shank, and a
    // hoof (or a soft paw) a touch wider than it. The far make keeps the haunch, the shank and the foot.
    const profile: [number, number][] = !near
      ? [
          [0.3, 0],
          [0, 1.3],
          [-0.55, 0.86],
          [-0.84, paw ? 0.84 : 0.8],
          [-1, 0.92],
        ]
      : paw
        ? [
            [0.34, 0],
            [0.2, 1.05],
            [0, 1.3],
            [-0.3, 1.06],
            [-0.6, 0.84],
            [-0.84, 0.8],
            [-0.93, 0.98],
            [-1, 0.86],
          ]
        : [
            [0.3, 0],
            [0.18, 1.05],
            [0, 1.3],
            [-0.28, 1.1],
            [-0.52, 0.88],
            [-0.78, 0.76],
            [-0.85, 0.86],
            [-1, 0.92],
          ];
    const rows: LatheRow[] = profile.map(([y, k]) => ({ y: y * len, rx: r * k, rz: r * k }));
    rows.push({ y: -len, rx: 0, rz: 0 });
    const footFrom = near ? 6 : 3;
    // Four to an animal: the near leg takes its roundness from more slices, not the doubled make.
    b.fine = 1;
    b.lathe({ rows, seg: near ? 10 : 6, face: (i) => (i >= footFrom ? hexOf(foot) : undefined) });
  });
}

/** An eye: up close a dark bead with a catchlight (on a paler ring where the face is dark); far off a dot. */
export function eye(b: RigBuilder, near: boolean, c: V3, normal: V3, r: number, ring?: number): void {
  const n = unit(normal);
  if (!near) {
    b.nub(c, [r, r, r], hexOf(ring ?? EYE));
    return;
  }
  const u = unit([n[2], 0, -n[0]]);
  if (ring !== undefined) b.dome(c, n, u, r * 1.45, r * 1.45, r * 0.35, 10, 2, hexOf(ring));
  b.dome(c, n, u, r, r * 1.08, r * 0.55, 10, 3, hexOf(EYE));
  const up: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const hi: V3 = [
    c[0] + (u[0] * 0.3 + up[0] * 0.4) * r + n[0] * r * 0.47,
    c[1] + (u[1] * 0.3 + up[1] * 0.4) * r + n[1] * r * 0.47,
    c[2] + (u[2] * 0.3 + up[2] * 0.4) * r + n[2] * r * 0.47,
  ];
  b.dome(hi, n, u, r * 0.34, r * 0.34, r * 0.1, 6, 1, hexOf(GLINT));
}

/** A leaf of an ear out to the side: from its root to its tip, flat, a pink inside up close. */
export function leafEar(
  b: RigBuilder,
  near: boolean,
  root: V3,
  mid: V3,
  tip: V3,
  w: number,
  t: number,
  ch: Channel,
  inner?: number,
): void {
  b.loft({
    rings: [
      { p: root, rx: w * 0.55, ry: t },
      { p: mid, rx: w, ry: t },
      { p: tip, rx: 0, ry: 0 },
    ],
    seg: 6,
    side: [0, 0, 1],
    face: () => ch,
  });
  if (near && inner !== undefined) {
    const f = (a: V3, k: number): V3 => [a[0], a[1] - t * 0.2, a[2] + w * k];
    b.loft({
      rings: [
        { p: f(root, 0.25), rx: w * 0.3, ry: t * 0.9 },
        { p: f(mid, 0.3), rx: w * 0.62, ry: t * 0.9 },
        {
          p: [tip[0] * 0.9 + mid[0] * 0.1, tip[1] * 0.9 + mid[1] * 0.1 - t * 0.2, tip[2] + w * 0.2],
          rx: 0,
          ry: 0,
        },
      ],
      seg: 6,
      side: [0, 0, 1],
      face: () => hexOf(inner),
    });
  }
}

/**
 * The head's pitch (+ down) about the neck that brings the muzzle to the grass, within reason
 * (a beast that cannot reach stops at 1.25 radians and is drawn with its head as low as it goes).
 */
export function grazeAngle(neck: V3, muzzle: V3): number {
  const y = muzzle[1] - neck[1];
  const z = muzzle[2] - neck[2];
  const r = Math.hypot(y, z);
  const want = 0.014 - neck[1];
  // Turned by t about x the muzzle's height is r cos(t + f) with f = atan2(z, y).
  const t = Math.acos(Math.max(-1, Math.min(1, want / r))) - Math.atan2(z, y);
  return Math.min(1.25, Math.max(0.3, t));
}

/** How a neck with two joints is held: the pitch at its root and what the poll gives to it (rad, + down). */
export type NeckHold = readonly [root: number, poll: number];

/**
 * The same for a neck with two joints, which come nearly into one line at the grass (the poll opens all but `bow` of the
 * angle between them): the root's pitch that puts the muzzle there, never past straight down.
 */
export function grazePose(neck: V3, run: number, way: number, muzzle: V3, poll: V3, bow: number): NeckHold {
  const x = newFlex();
  const open = -(way + Math.atan2(poll[1] - muzzle[1], muzzle[2] - poll[2]) - bow);
  let a = 0.3;
  while (a < way + 1.42 && flexPoint(setNeck(x, neck[1], neck[2], run, a, open), muzzle)[1] > 0.012)
    a += 0.01;
  return [a, open];
}

/** How it lies with its chin on the ground, which is `ground` up when it stands: the head level, or nearly. */
export function chinPose(neck: V3, run: number, muzzle: V3, ground: number): NeckHold {
  const x = newFlex();
  let a = 0.2;
  while (a < 2 && flexPoint(setNeck(x, neck[1], neck[2], run, a, -a - 0.16), muzzle)[1] > ground) a += 0.01;
  return [a, -a - 0.16];
}

/** What a beast is wearing or how old it is, beyond its breed (sheep.ts, cattle.ts, yardBeasts.ts): plain when absent. */
export type AnimalGuise = SheepGuise | 'calf' | 'kid' | 'piglet';

const turn = new Matrix4();

const ANIMALS = new Makings(
  (kind: AnimalKind, v: number, level: AnimalLevel, guise?: AnimalGuise) =>
    `${kind}:${v}:${level}:${guise ?? (kind === 'sheep' ? 'fleece' : '')}`,
  (kind, v, level, guise): Steps<AnimalArt> =>
    kind === 'cow'
      ? cowArt(v, level, guise === 'calf')
      : kind === 'goat'
        ? goatArt(v, level, guise === 'kid')
        : kind === 'pig'
          ? pigArt(v, level, guise === 'piglet')
          : kind === 'pony'
            ? cobArt(v, level)
            : sheepArt(v, level, guise as SheepGuise | undefined),
);

/** The making of what `animalArt` gives, for whoever has a moment to spare for it. */
export const animalMaking = (
  kind: AnimalKind,
  variant = 0,
  level: AnimalLevel = 'far',
  guise?: AnimalGuise,
): Making<AnimalArt> => ANIMALS.of(kind, variant % 3, level, guise);

/**
 * The parts of an animal of one of its breeds (variant 0 to 2) at a level, in a guise it has, cached. (A pied cow's
 * map is not in the parts: the shader lays it, by the number each beast carries: kits/limbs.ts, `wearMap`.)
 */
export function animalArt(
  kind: AnimalKind,
  variant = 0,
  level: AnimalLevel = 'far',
  guise?: AnimalGuise,
): AnimalArt {
  return animalMaking(kind, variant, level, guise).get();
}

/**
 * Parts joined in one geometry with the kit attributes (the rig's own are left behind), for a material that knows no
 * coats: every face is plain and warm.
 */
function join(parts: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry();
  let count = 0;
  for (const p of parts) count += p.getAttribute('position').count;
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['color', 3],
    ['glow', 1],
  ] as const) {
    const data = new Float32Array(count * size);
    let o = 0;
    for (const p of parts) {
      const from = p.getAttribute(name).array;
      data.set(from, o);
      o += from.length;
    }
    g.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  g.setAttribute('surface', new Uint8BufferAttribute(new Uint8Array(count).fill(WARM_SURFACE), 1));
  return g;
}

/** Paints a pied hide's islands into a part's own colors (coatPaint.ts lays them on the figures' material), a limb's by its place to the side. */
function dye(g: BufferGeometry, number: number, side = 0): BufferGeometry {
  const [p, c, s] = [g.getAttribute('position'), g.getAttribute('color'), g.getAttribute('surface')];
  const [ground, patch] = piedPaint(number);
  for (let i = 0; i < p.count; i++) {
    if (Math.floor(s.getX(i) / PIED) !== 1) continue;
    const k = ss(-0.12, 0.12, piedAt(number, [p.getX(i) + side, p.getY(i), p.getZ(i)]));
    if (k > 0)
      c.setXYZ(
        i,
        c.getX(i) * (1 + (patch.r / ground.r - 1) * k),
        c.getY(i) * (1 + (patch.g / ground.g - 1) * k),
        c.getZ(i) * (1 + (patch.b / ground.b - 1) * k),
      );
  }
  return g;
}

/** A head bent on its neck, each of its points by itself, as the figures' material bends it. */
function bent(g: BufferGeometry, x: Flex): BufferGeometry {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const [at, way] = [new Vector3(), new Vector3()];
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    flexMatrix(x, [at.x, at.y, at.z], turn);
    at.applyMatrix4(turn);
    way.fromBufferAttribute(n, i).transformDirection(turn);
    p.setXYZ(i, at.x, at.y, at.z);
    n.setXYZ(i, way.x, way.y, way.z);
  }
  return g;
}

/** All parts merged standing still, with the neck pitched by `graze` radians (down when positive); `map` is a pied one's. */
export function standingAnimal(
  kind: AnimalKind,
  variant: number,
  graze = 0,
  level: AnimalLevel = 'far',
  guise?: AnimalGuise,
  map = 4,
): BufferGeometry {
  const a = animalArt(kind, variant, level, guise);
  const number = a.pied ? hideMap(map, a.pied.breed, a.pied.young) : -1;
  const worn = (g: BufferGeometry, side = 0): BufferGeometry =>
    number < 0 ? g.clone() : dye(g.clone(), number, side);
  const [nx, ny, nz] = a.neck;
  const parts: BufferGeometry[] = [worn(a.body)];
  const head = a.head.clone();
  if (graze && a.poll?.run) bent(head, setNeck(newFlex(), ny, nz, a.poll.run, graze, 0));
  else if (graze)
    head.applyMatrix4(
      turn
        .makeTranslation(nx, ny, nz)
        .multiply(new Matrix4().makeRotationX(graze))
        .multiply(new Matrix4().makeTranslation(-nx, -ny, -nz)),
    );
  parts.push(head);
  if (a.tail) parts.push(a.tail.clone());
  if (a.quad) {
    // Standing square on the jointed legs near, on the one-piece legs far.
    const { legs, limbs } = a.quad;
    const m = poseQuad(legs, limbs, quadRest(legs, 'stand'), new Matrix4(), newQuadMatrices());
    for (let i = 0; i < 4; i++)
      if (level === 'near')
        parts.push(
          worn(i < 2 ? limbs.upperFore : limbs.upperHind, legs[i]!.pivot[0]).applyMatrix4(m.upper[i]!),
          limbs.lower.clone().applyMatrix4(m.lower[i]!),
        );
      else parts.push(limbs.whole.clone().applyMatrix4(m.whole[i]!));
  } else for (const [hx, hy, hz] of a.hips) parts.push(a.leg.clone().translate(hx, hy, hz));
  const g = join(parts);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function animalKit(id: AnimalKind): Kit {
  return {
    id,
    kind: 'animal',
    // `lod: 'high'` gives the near make; portraits and far views the far one.
    build: (opts) =>
      standingAnimal(
        id,
        Math.floor(opts?.seed ?? 0),
        id === 'sheep' ? 0.5 : 0,
        opts?.lod === 'high' ? 'near' : 'far',
      ),
  };
}

export const cowKit = animalKit('cow');
export const ponyKit = animalKit('pony');
export const sheepKit = animalKit('sheep');
