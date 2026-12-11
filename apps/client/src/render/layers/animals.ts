// C4E: sheep, cows and hens on the farms. Buildings say where their animals live through their kit's
// `anchors.animals` pens (the pasture, the dairy's paddock, a farmstead's pen); this layer keeps the
// animals in them, purely for looks: they graze with their heads down, wander a few steps at an
// unhurried pace with their legs in step with the ground covered, look up now and then, and lie
// down for the night. Placement is seeded by building, so both players see the same flock.
// P11H: on jointed legs in a true four-beat walk (packages/art/src/quadGait.ts), the feet planted;
// grazing with the jaw working and a step forward now and then, a head up to look about, a shake of
// the head, a flick of the tail, the weight on three legs at rest, and lying down and getting up
// through the knees (forelegs first going down, the hind first getting up, as a cow and a sheep do).
import {
  animalArt,
  artKitId,
  kitById,
  mixQuadPose,
  newQuadMatrices,
  newQuadPose,
  poseQuad,
  poseTail,
  quadGait,
  quadRest,
  quadStride,
  type AnimalArt,
  type AnimalKind,
  type AnimalLevel,
  type QuadMatrices,
  type QuadPose,
} from '@qoti/art';
import type { BuildingView } from '@qoti/sim';
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Scene } from 'three';
import { hash2 } from '../coords';
import { drawDef } from '../defs';
import { spotRange, wetDamp } from '../../audio/street';
import { buildingKitOptions, buildingMatrix, standLevel } from '../kitGeometry';
import { FramePool } from '../pool';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { groundY } from '../surface';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

interface Beast {
  kind: AnimalKind;
  variant: number;
  /** The pen in world units: corners of a rotated rect as origin and two edge vectors. */
  pen: { ox: number; oz: number; ux: number; uz: number; vx: number; vz: number };
  /** P11H: the pen's key (its building and index), to keep penmates from standing in one another. */
  herd: number;
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  /** 'graze' heads down, 'look' heads up, 'walk' to the target, 'rest' lying down by day. */
  mode: 'graze' | 'look' | 'walk' | 'rest';
  timer: number;
  /** P11H: the walk's phase (cycles), and how far it has taken over from standing (0 to 1). */
  phase: number;
  move: number;
  /** P11H: a walk that is a step or two while grazing (the head stays down). */
  nibble: boolean;
  seed: number;
  /** 0 standing, 1 lying down (night, or a rest by day): kneeling halfway. */
  rest: number;
  /** P11H: the weight on three legs (0 to 1), the head's pitch and turn as drawn, and the clocks of a head shake and a tail flick. */
  cock: number;
  pitch: number;
  yaw: number;
  shake: number;
  flick: number;
}

/** P11H: an animal's parts as instanced pools at one make: legs jointed near (and far, close in), one-piece further. */
export interface QuadPools {
  art: AnimalArt;
  body: FramePool;
  head: FramePool;
  upper: FramePool;
  lower: FramePool;
  /** The near make's tail, a part of its own. */
  tail: FramePool | null;
  /** The far make's one-piece legs, past the jointed distance. */
  whole: FramePool | null;
}

export function quadPools(scene: Scene, art: AnimalArt, material: Material, level: AnimalLevel): QuadPools {
  const limbs = art.quad!.limbs;
  const pool = (g: BufferGeometry): FramePool => new FramePool(scene, g.clone(), material);
  return {
    art,
    body: pool(art.body),
    head: pool(art.head),
    upper: pool(limbs.upperFore),
    lower: pool(limbs.lower),
    tail: art.tail ? pool(art.tail) : null,
    whole: level === 'far' ? pool(limbs.whole) : null,
  };
}

export function eachPool(pl: QuadPools, f: (p: FramePool) => void): void {
  for (const p of [pl.body, pl.head, pl.upper, pl.lower, pl.tail, pl.whole]) if (p) f(p);
}

const qm: QuadMatrices = newQuadMatrices();
const tailM = new Matrix4();

/**
 * P11H: pushes a posed animal into its pools: the body, the head about its neck (`headPitch` + down,
 * `headYaw`), the tail (near), and the legs jointed, whole (far away) or not at all.
 */
export function pushQuad(
  pl: QuadPools,
  pose: QuadPose,
  base: Matrix4,
  headPitch: number,
  headYaw: number,
  tailSwing: number,
  tailLift: number,
  legs: 'jointed' | 'whole' | 'none',
): void {
  const { legs: bones, limbs } = pl.art.quad!;
  poseQuad(bones, limbs, pose, base, qm, pl.art.neck, headPitch, headYaw);
  pl.body.push(qm.body);
  pl.head.push(qm.head);
  if (pl.tail) pl.tail.push(poseTail(qm.body, pl.art.tailRoot ?? [0, 0, 0], tailSwing, tailLift, tailM));
  if (legs === 'jointed')
    for (let i = 0; i < 4; i++) {
      pl.upper.push(qm.upper[i]!);
      pl.lower.push(qm.lower[i]!);
    }
  else if (legs === 'whole' && pl.whole) for (let i = 0; i < 4; i++) pl.whole.push(qm.whole[i]!);
  else if (legs === 'whole')
    for (let i = 0; i < 4; i++) {
      pl.upper.push(qm.upper[i]!);
      pl.lower.push(qm.lower[i]!);
    }
}

/** P11H: the walk's stride for an animal: its own, within its legs' reach. */
export function walkStride(art: AnimalArt): number {
  const legs = art.quad!.legs;
  return Math.min(art.stride, quadStride(legs, 'walk', 1e3));
}

/** Kits that keep animals (building their anchors is not free, so only these are asked). */
const PEN_KITS = new Set(['dairy', 'farmstead', 'sheep-pasture']);

function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * P6G: whether an animal `dx`, `dz` tiles from the camera (the camera `height` above the ground) is
 * within the near make's distance. Pure, for the animals, pets and carts layers and their tests.
 */
export function animalNear(dx: number, dz: number, height: number, near: number): boolean {
  return near > 0 && dx * dx + dz * dz + height * height < near * near;
}

/** P7A: one pen's animals as the sound hears them: its kind, its building and its middle. */
export interface Herd {
  kind: AnimalKind;
  building: number;
  pen: number;
  x: number;
  z: number;
}

/** P7A: the rooster crows at first light only, from 05:00 to 07:00. */
export const ROOSTER_HOURS: readonly [number, number] = [5, 7];
/** P7A: farmstead yards whose hens are heard at once, most (the nearest). */
export const MAX_YARDS = 2;

/**
 * P7A: the farm animals' sound spots (docs/build/cycle-p7a-world-sounds.md), one per pen rather than
 * per beast: a sheep in the flock and a cow in the herd now and then by day (quiet at night, lying
 * down), the hens' fuss in the nearest yards by day, and the nearest farmstead's rooster once as the
 * camera comes by at first light. The rain drowns them a little; at the street the range closes in.
 */
export function animalSoundSpots(
  herds: readonly Herd[],
  hour: number,
  night: boolean,
  damp: number,
  q: SpotQuery,
): SoundSpot[] {
  const out: SoundSpot[] = [];
  if (night) return out;
  const dawn = hour >= ROOSTER_HOURS[0] && hour < ROOSTER_HOURS[1];
  // Farmsteads stand in clusters: only the nearest yards' hens are heard, and only the nearest
  // rooster crows (one crow as the camera comes by, not a chorus).
  const yards: [number, Herd][] = [];
  for (const h of herds) {
    const id = `${h.building}:${h.pen}`;
    if (h.kind === 'sheep')
      out.push({
        key: `animals:sheep:${id}`,
        sound: 'sheep-bleat',
        x: h.x,
        z: h.z,
        play: 'every',
        every: [25, 70],
        gain: 0.45 * damp,
        range: spotRange(16, q.distance),
      });
    else if (h.kind === 'cow')
      out.push({
        key: `animals:cow:${id}`,
        sound: 'cow-low',
        x: h.x,
        z: h.z,
        play: 'every',
        every: [35, 90],
        gain: 0.5 * damp,
        range: spotRange(18, q.distance),
      });
    else if (h.kind === 'hen') yards.push([(h.x - q.x) ** 2 + (h.z - q.z) ** 2, h]);
  }
  yards.sort((a, b) => a[0] - b[0] || a[1].building - b[1].building);
  yards.slice(0, MAX_YARDS).forEach(([, h], i) => {
    out.push({
      key: `animals:hens:${h.building}`,
      sound: 'hens-fuss',
      x: h.x,
      z: h.z,
      play: 'loop',
      gain: 0.35 * damp,
      range: spotRange(10, q.distance),
    });
    if (dawn && i === 0)
      out.push({
        key: `animals:rooster:${h.building}`,
        sound: 'rooster-crow',
        x: h.x,
        z: h.z,
        play: 'once',
        every: [600, 900],
        gain: 0.6 * damp,
        range: spotRange(22, q.distance),
        priority: 1,
      });
  });
  return out;
}

export interface AnimalsLayer extends RenderLayer {
  readonly count: number;
  /** P6G: animals within this many tiles are drawn in the near make (kits/animals.ts); 0 turns it off. */
  setNear(distance: number): void;
  /** P6G: animals drawn in the near make last frame (tests). */
  readonly nearCount: number;
  /** P6G: where one animal of each kind stands, [x, z, yaw] (debug shots). */
  spots(): Record<string, number[]>;
}

export function animalsLayer(): AnimalsLayer {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  let beasts: Beast[] = [];
  let herds: Herd[] = [];
  let offSpots: (() => void) | null = null;
  const pools = new Map<string, QuadPools>();
  let dirty = true;
  let clock = 0;
  let near = 0;
  let nearCount = 0;
  const m = new Matrix4();
  const base = new Matrix4();
  const q = new Quaternion();
  const stand = newQuadPose();
  const walkPose = newQuadPose();
  const kneel = newQuadPose();
  const lie = newQuadPose();
  const pose = newQuadPose();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);
  const local = new Vector3();
  const camPos = new Vector3();

  function poolsFor(kind: AnimalKind, variant: number, level: AnimalLevel): QuadPools | null {
    if (!ctx) return null;
    const key = `${kind}:${variant}:${level}`;
    let pl = pools.get(key);
    if (!pl) {
      pl = quadPools(ctx.scene, animalArt(kind, variant, level), ctx.material, level);
      pools.set(key, pl);
    }
    return pl;
  }

  /** A point in a pen from two 0..1 coordinates. */
  function inPen(b: Beast, a: number, c: number): [number, number] {
    const pn = b.pen;
    return [pn.ox + pn.ux * a + pn.vx * c, pn.oz + pn.uz * a + pn.vz * c];
  }

  function collect(): void {
    if (!ctx) return;
    const old = new Map<string, Beast>();
    for (const b of beasts) old.set(`${b.seed}`, b);
    const next: Beast[] = [];
    herds = [];
    for (const b of ctx.mirror.buildings.values()) {
      if (b.stage !== 'built') continue;
      const def = drawDef(b.def);
      if (!def || !PEN_KITS.has(artKitId(def.art))) continue;
      const kit = kitById.get(artKitId(def.art));
      // P7A: a farmstead's yard always has its hens (drawn in the kit, grown.ts `farmsteadOf`).
      if (artKitId(def.art) === 'farmstead')
        herds.push({ kind: 'hen', building: b.id, pen: -1, x: b.x + 1, z: b.z + 1 });
      const pens = kit?.anchors?.(buildingKitOptions(b)).animals;
      if (!pens) continue;
      penAnimals(b, pens, old, next);
    }
    beasts = next;
  }

  function penAnimals(
    b: BuildingView,
    pens: { kind: AnimalKind; pen: [number, number, number, number]; count: number }[],
    old: Map<string, Beast>,
    next: Beast[],
  ): void {
    if (!ctx) return;
    const level = standLevel(ctx.mirror, b.def, b.x, b.z, b.rot);
    buildingMatrix(b.def, b.x, b.z, b.rot, level, m);
    pens.forEach((pen, pi) => {
      const [x0, z0, x1, z1] = pen.pen;
      const o = local.set(x0, 0, z0).applyMatrix4(m).clone();
      const u = local.set(x1, 0, z0).applyMatrix4(m).clone().sub(o);
      const v = local.set(x0, 0, z1).applyMatrix4(m).clone().sub(o);
      if (pen.count > 0 && pen.kind !== 'hen')
        herds.push({
          kind: pen.kind,
          building: b.id,
          pen: pi,
          x: o.x + (u.x + v.x) / 2,
          z: o.z + (u.z + v.z) / 2,
        });
      for (let i = 0; i < pen.count; i++) {
        const seed = b.id * 97 + pi * 13 + i;
        const prev = old.get(`${seed}`);
        const shape = { ox: o.x, oz: o.z, ux: u.x, uz: u.z, vx: v.x, vz: v.z };
        if (prev) {
          prev.pen = shape;
          next.push(prev);
          continue;
        }
        const beast: Beast = {
          kind: pen.kind,
          variant: Math.floor(hash2(seed, 1, 3) * 3),
          pen: shape,
          herd: b.id * 97 + pi * 13,
          x: 0,
          z: 0,
          heading: hash2(seed, 2, 5) * Math.PI * 2,
          tx: 0,
          tz: 0,
          mode: 'graze',
          timer: 1 + hash2(seed, 3, 7) * 6,
          phase: hash2(seed, 5, 1),
          move: 0,
          nibble: false,
          seed,
          rest: 0,
          cock: 0,
          pitch: 0.6,
          yaw: 0,
          shake: 9,
          flick: 9,
        };
        [beast.x, beast.z] = inPen(beast, 0.15 + hash2(seed, 4, 9) * 0.7, 0.15 + hash2(seed, 6, 2) * 0.7);
        beast.tx = beast.x;
        beast.tz = beast.z;
        next.push(beast);
      }
    });
  }

  /** A point clamped inside a beast's pen (0.05 to 0.95 of each side). */
  function inside(b: Beast, x: number, z: number): [number, number] {
    const pn = b.pen;
    const lenU = Math.hypot(pn.ux, pn.uz) || 1;
    const lenV = Math.hypot(pn.vx, pn.vz) || 1;
    const rx = x - pn.ox;
    const rz = z - pn.oz;
    const a = Math.min(0.95, Math.max(0.05, (rx * pn.ux + rz * pn.uz) / (lenU * lenU)));
    const c = Math.min(0.95, Math.max(0.05, (rx * pn.vx + rz * pn.vz) / (lenV * lenV)));
    return inPen(b, a, c);
  }

  /** P11H: how near the nearest penmate is to a place (tiles), the beast itself aside. */
  function crowd(b: Beast, x: number, z: number): number {
    let best = Infinity;
    for (const o of beasts) {
      if (o === b || o.herd !== b.herd) continue;
      // A penmate on its way somewhere is reckoned where it is going.
      const ox = o.mode === 'walk' ? o.tx : o.x;
      const oz = o.mode === 'walk' ? o.tz : o.z;
      best = Math.min(best, Math.hypot(ox - x, oz - z));
    }
    return best;
  }

  /** How far the beast turned on the spot this frame (radians), for its feet to step round. */
  let turned = 0;

  function step(b: Beast, art: AnimalArt, dt: number, night: boolean): number {
    // P11H: down and up through the knees at a steady pace, a few seconds each way.
    const lying = night || b.mode === 'rest';
    b.rest += Math.max(-dt * 0.3, Math.min(dt * 0.3, (lying ? 1 : 0) - b.rest));
    b.shake += dt;
    b.flick += dt;
    turned = 0;
    if (night) {
      if (b.mode === 'walk') b.mode = 'graze';
      return 0;
    }
    b.timer -= dt;
    if (b.mode === 'rest') {
      if (b.timer <= 0) {
        b.mode = 'graze';
        b.timer = 4 + Math.random() * 6;
      }
      return 0;
    }
    // Still getting up: nothing else until it is on its feet.
    if (b.rest > 0.01) return 0;
    // A shake of the head now and then, and the tail at the flies.
    if (b.shake > 6 && Math.random() < dt * 0.025) b.shake = 0;
    if (b.flick > 2.5 && Math.random() < dt * 0.1) b.flick = 0;
    let moved = 0;
    if (b.mode === 'walk') {
      const dx = b.tx - b.x;
      const dz = b.tz - b.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const want = Math.atan2(dx, dz);
      const turn = angleDelta(b.heading, want);
      const t = Math.max(-1.2 * dt, Math.min(1.2 * dt, turn));
      b.heading += t;
      // Walk on once roughly facing the way (turning on the spot first steps round); arrive and graze.
      if (Math.abs(turn) < 0.9) {
        const pace = art.pace * (b.nibble ? 0.45 : 1);
        const s = Math.min(d, pace * dt * (Math.abs(turn) < 0.3 ? 1 : 0.5));
        b.x += Math.sin(b.heading) * s;
        b.z += Math.cos(b.heading) * s;
        moved = s;
      } else turned = Math.abs(t);
      if (d < 0.02 || b.timer < -8) {
        b.mode = 'graze';
        b.nibble = false;
        b.timer = 4 + Math.random() * 7;
      }
    } else if (b.timer <= 0) {
      // Too close to a penmate (a body length), it moves off rather than standing in it.
      const r = crowd(b, b.x, b.z) < art.shadow * 1.6 ? 0.99 : Math.random();
      if (b.mode === 'graze' && r < 0.3) {
        b.mode = 'look';
        b.timer = 1.5 + Math.random() * 3;
      } else if (r < 0.37) {
        // A lie down by day, to chew the cud.
        b.mode = 'rest';
        b.timer = 20 + Math.random() * 40;
      } else if (b.mode === 'graze' && r < 0.75) {
        // A step or two on to fresh grass, the head still down.
        b.mode = 'walk';
        b.nibble = true;
        b.timer = 0;
        const reach = 0.05 + Math.random() * 0.08;
        [b.tx, b.tz] = inside(b, b.x + Math.sin(b.heading) * reach, b.z + Math.cos(b.heading) * reach);
      } else {
        // A few steps to somewhere nearby in the pen, the roomiest of a few places tried.
        b.mode = 'walk';
        b.nibble = false;
        b.timer = 0;
        const pn = b.pen;
        const lenU = Math.hypot(pn.ux, pn.uz) || 1;
        const lenV = Math.hypot(pn.vx, pn.vz) || 1;
        let room = -1;
        for (let k = 0; k < 4; k++) {
          const [x, z] = inside(
            b,
            b.x + ((Math.random() - 0.5) * 1.4 * pn.ux) / lenU + ((Math.random() - 0.5) * 1.4 * pn.vx) / lenV,
            b.z + ((Math.random() - 0.5) * 1.4 * pn.uz) / lenU + ((Math.random() - 0.5) * 1.4 * pn.vz) / lenV,
          );
          const r = crowd(b, x, z);
          if (r > room) [room, b.tx, b.tz] = [r, x, z];
        }
      }
    }
    return moved;
  }

  const ease = (t: number): number => t * t * (3 - 2 * t);

  function draw(dt: number): boolean {
    if (!ctx) return false;
    if (dirty) {
      dirty = false;
      collect();
    }
    clock += dt;
    for (const pl of pools.values()) eachPool(pl, (p) => p.begin());
    blobs?.begin();
    const night = (ctx.env?.night.value ?? 0) > 0.7;
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    // P11H: legs jointed within the detail distance, one piece out to half as far again, none beyond.
    const detail = ctx.env?.detailDistance ?? 80;
    nearCount = 0;
    for (const b of beasts) {
      // P6G: the near make inside its distance (the same forms, finer, with a face).
      const close = near > 0 && animalNear(b.x - camPos.x, b.z - camPos.z, camPos.y, near);
      if (close) nearCount++;
      const pl = poolsFor(b.kind, b.variant, close ? 'near' : 'far');
      if (!pl) continue;
      const art = pl.art;
      const legs = art.quad!.legs;
      const stride = walkStride(art);
      const moved = step(b, art, dt, night);
      // Turning on the spot, the feet step round the body's middle.
      const half = Math.abs(legs[0].pivot[2] - legs[2].pivot[2]) / 2;
      const stepping = moved > 0 || turned > 0;
      b.phase += (moved + turned * half) / stride;
      b.move += ((stepping ? 1 : 0) - b.move) * Math.min(1, dt * 4);
      // The weight on three legs now and then while it stands.
      const idle = !stepping && b.rest < 0.01;
      const cockWant = idle && Math.sin(clock * 0.07 + b.seed * 1.7) > 0.35 ? 1 : 0;
      b.cock += (cockWant - b.cock) * Math.min(1, dt * 1.2);
      const breath = clock * 0.28 + (b.seed % 7) / 7;
      quadRest(legs, 'stand', breath, stand);
      if (b.cock > 0.01) mixQuadPose(stand, quadRest(legs, 'cock', breath, walkPose), ease(b.cock), stand);
      let cur = stand;
      if (b.move > 0.01)
        cur = mixQuadPose(stand, quadGait(legs, 'walk', b.phase, stride, walkPose), b.move, pose);
      if (b.rest > 0.001) {
        // Down on the knees first, then the hind; up the same way back, the hind first.
        quadRest(legs, 'kneel', breath, kneel);
        if (b.rest < 0.5) cur = mixQuadPose(cur, kneel, ease(b.rest * 2), pose);
        else cur = mixQuadPose(kneel, quadRest(legs, 'lie', breath, lie), ease((b.rest - 0.5) * 2), pose);
      }
      const y = groundY(ctx.mirror, b.x, b.z);
      e.set(0, b.heading, 0);
      q.setFromEuler(e);
      p.set(b.x, y, b.z);
      base.compose(p, q, one);
      // V1C: a soft blob under each beast (they cast no sun shadow, render/layers/blobs.ts).
      blobs?.push(b.x, y, b.z, art.stride * 0.55, art.stride * 0.85, b.heading);
      // Head: down to the grass with the jaw working, up to look about, low and turned lying down.
      const grazing = (b.mode === 'graze' || (b.mode === 'walk' && b.nibble)) && b.rest < 0.05 && !night;
      const chew = grazing ? Math.sin(clock * 4.2 + b.seed) * 0.035 : 0;
      const want = grazing
        ? (art.graze ?? 0.8)
        : b.mode === 'look'
          ? -0.18 + Math.sin(clock * 0.8 + b.seed) * 0.06
          : b.rest > 0.5
            ? 0.2
            : 0.12;
      b.pitch += (want - b.pitch) * Math.min(1, dt * 2.2);
      const yawWant =
        b.mode === 'look'
          ? Math.sin(clock * 0.6 + b.seed) * 0.45
          : b.rest > 0.9
            ? Math.sin(clock * 0.08 + b.seed) * 0.5
            : 0;
      b.yaw += (yawWant - b.yaw) * Math.min(1, dt * 2);
      const shake = b.shake < 0.8 ? Math.sin(b.shake * 26) * 0.24 * (1 - b.shake / 0.8) : 0;
      const flick = b.flick < 0.9 ? 1 - b.flick / 0.9 : 0;
      const tailSwing =
        Math.sin(clock * 1.1 + b.seed) * 0.05 + Math.sin(b.flick * 15) * 0.5 * flick + cur.roll * 2;
      p.setFromMatrixPosition(base);
      const dist = p.distanceTo(camPos);
      const legsDrawn = dist < detail ? 'jointed' : dist < detail * 1.5 && b.rest < 0.3 ? 'whole' : 'none';
      pushQuad(
        pl,
        cur,
        base,
        b.pitch + chew - cur.pitch * 0.85 - Math.max(0, cur.pitch - 0.1) * 1.2,
        b.yaw + shake,
        tailSwing,
        0.03 + 0.3 * flick,
        legsDrawn,
      );
    }
    for (const pl of pools.values()) eachPool(pl, (p) => p.finish());
    blobs?.end();
    return beasts.length > 0;
  }

  return {
    id: 'animals',
    motion: 'moving',
    get count() {
      return beasts.length;
    },
    get nearCount() {
      return nearCount;
    },
    setNear(distance) {
      near = distance;
      ctx?.invalidate();
    },
    spots() {
      const out: Record<string, number[]> = {};
      for (const b of beasts) out[b.kind === 'cow' ? 'cows' : b.kind] ??= [b.x, b.z, 0.5];
      return out;
    },
    init(c) {
      ctx = c;
      blobs = blobChannel(c, 'animals');
      dirty = true;
      offSpots = registerSoundSpots('animals', (q) =>
        animalSoundSpots(
          herds,
          c.env?.shown.hour ?? 12,
          (c.env?.night.value ?? 0) > 0.7,
          wetDamp(c.mirror.weather.value?.today),
          q,
        ),
      );
    },
    update(change) {
      if (change.full || change.buildings || change.rects.has('height')) dirty = true;
    },
    frame(dt) {
      return draw(dt);
    },
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) eachPool(pl, (p) => p.dispose());
      pools.clear();
    },
  };
}
