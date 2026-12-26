// The farms' beasts. Buildings say where their animals live through their kit's `anchors.animals` pens (the
// pasture, the dairy's paddock, a farmstead's pen and its yard); who lives there and what they do
// all day is `render/herd.ts`, played on the Mirror's clock, so both players see the same flock do the same
// things. This layer draws them: jointed legs in a true four-beat walk (packages/art/src/quadGait.ts), the feet
// planted; heads down with the jaw working, up to look about, a shake at the flies, a flick of the tail; down
// and up through the knees as a cow goes; the yard's birds on two legs (kits/fowl.ts). Only those small
// motions run on the local clock, so a paused valley's flock still breathes and chews.
import {
  animalArt,
  artKitId,
  fowlArt,
  kitById,
  mixQuadPose,
  newFowlMatrices,
  newFowlPose,
  newQuadMatrices,
  newQuadPose,
  poseFowl,
  poseQuad,
  poseTail,
  quadGait,
  quadRest,
  quadStride,
  type AnimalArt,
  type AnimalKind,
  type AnimalLevel,
  type FowlArt,
  type FowlKind,
  type QuadGaitName,
  type QuadMatrices,
  type QuadPose,
} from '@qoti/art';
import {
  calendar,
  DAYS_PER_SEASON,
  SEASONS_PER_YEAR,
  TICKS_PER_HOUR,
  TICKS_PER_SECOND,
  type BuildingView,
} from '@qoti/sim';
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Scene } from 'three';
import { showerEndAt } from '../air';
import { dayNumber } from '../birdsPlan';
import { drawDef } from '../defs';
import {
  DAWN,
  HerdLife,
  isBird,
  STEP,
  HOUR_SECONDS,
  stockPen,
  type Beast,
  type HerdDay,
  type Pen,
  type Stock,
} from '../herd';
import { spotRange, wetDamp } from '../../audio/street';
import { buildingKitOptions, buildingMatrix, standLevel } from '../kitGeometry';
import { FramePool } from '../pool';
import { hourAt, shownTime } from '../shownTime';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { groundY } from '../surface';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/** An animal's parts as instanced pools at one make: legs jointed near (and far, close in), one-piece further. */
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

/** With `shared`, a part two beasts have in common (a ewe's body and a ram's) is one pool and one draw. */
export function quadPools(
  scene: Scene,
  art: AnimalArt,
  material: Material,
  level: AnimalLevel,
  shared?: Map<BufferGeometry, FramePool>,
): QuadPools {
  const limbs = art.quad!.limbs;
  const pool = (g: BufferGeometry): FramePool => {
    const had = shared?.get(g);
    if (had) return had;
    const made = new FramePool(scene, g.clone(), material);
    shared?.set(g, made);
    return made;
  };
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
 * Pushes a posed animal into its pools: the body, the head about its neck (`headPitch` + down,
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
  poseQuad(bones, limbs, pose, base, qm, pl.art.neck, headPitch, headYaw, pl.art.poll);
  pl.body.push(qm.body, qm.bend.body);
  pl.head.push(qm.head, qm.bend.head);
  if (pl.tail)
    pl.tail.push(poseTail(qm.body, pl.art.tailRoot ?? [0, 0, 0], tailSwing, tailLift, tailM, pose.flex));
  if (legs === 'jointed')
    for (let i = 0; i < 4; i++) {
      pl.upper.push(qm.upper[i]!);
      pl.lower.push(qm.lower[i]!, qm.bend.lower[i]);
    }
  else if (legs === 'whole' && pl.whole) for (let i = 0; i < 4; i++) pl.whole.push(qm.whole[i]!);
  else if (legs === 'whole')
    for (let i = 0; i < 4; i++) {
      pl.upper.push(qm.upper[i]!);
      pl.lower.push(qm.lower[i]!);
    }
}

/** The walk's stride for an animal: its own, within its legs' reach. */
export function walkStride(art: AnimalArt): number {
  const legs = art.quad!.legs;
  return Math.min(art.stride, quadStride(legs, 'walk', 1e3));
}

/** Kits that keep animals (building their anchors is not free, so only these are asked). */
const PEN_KITS = new Set(['dairy', 'farmstead', 'sheep-pasture']);

/**
 * Whether an animal `dx`, `dz` tiles from the camera (the camera `height` above the ground) is
 * within the near make's distance. Pure, for the animals, pets and carts layers and their tests.
 */
export function animalNear(dx: number, dz: number, height: number, near: number): boolean {
  return near > 0 && dx * dx + dz * dz + height * height < near * near;
}

/** One pen's animals as the sound hears them: its kind, its building and its middle. */
export interface Herd {
  kind: AnimalKind;
  building: number;
  pen: number;
  x: number;
  z: number;
}

/** The rooster crows at first light only, from 05:00 to 07:00. */
export const ROOSTER_HOURS: readonly [number, number] = [5, 7];
/** Farmstead yards whose hens are heard at once, most (the nearest). */
export const MAX_YARDS = 2;

/**
 * The farm animals' sound spots (docs/build/cycle-p7a-world-sounds.md), one per pen rather than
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
  /** Animals within this many tiles are drawn in the near make (kits/animals.ts); 0 turns it off. */
  setNear(distance: number): void;
  /** Animals drawn in the near make last frame (tests). */
  readonly nearCount: number;
  /** Where one animal of each kind stands, [x, z, yaw] (debug shots). */
  spots(): Record<string, number[]>;
  /** The pens as they are lived in (debug shots and tests). */
  lives(): readonly HerdLife[];
}

/** One pen as this layer keeps it: its place, who it was laid out for, and its life today. */
interface PenLife {
  building: number;
  index: number;
  kind: 'cow' | 'hen' | 'sheep';
  count: number;
  pen: Pen;
  life: HerdLife;
  sig: string;
  marks: Mark[];
}

/** What this layer remembers of a beast from frame to frame: only how it is drawn. */
interface Mark {
  phase: number;
  move: number;
  way: number;
  turned: number;
  pitch: number;
  yaw: number;
  cock: number;
  up: number;
  side: number;
  gait: QuadGaitName;
}

const newMark = (seed: number): Mark => ({
  phase: (seed * 0.37) % 1,
  move: 0,
  way: NaN,
  turned: 0,
  pitch: 0.6,
  yaw: 0,
  cock: 0,
  up: 0,
  side: 0,
  gait: 'walk',
});

/** The art's name for each of the four-legged stock. */
const KIND: Partial<Record<Stock, AnimalKind>> = {
  calf: 'cow',
  cow: 'cow',
  goat: 'goat',
  kid: 'goat',
  lamb: 'sheep',
  pig: 'pig',
  piglet: 'pig',
  sheep: 'sheep',
};
const GUISE = { calf: 'calf', kid: 'kid', piglet: 'piglet' } as const;

/** Steps of herd life played in one frame at most, over all pens: a first look at noon is some thirty frames' work, not one's. */
const CATCH_UP = 2400;

interface FowlPools {
  art: FowlArt;
  body: FramePool;
  head: FramePool;
  leg: FramePool;
}

/** 1 for a moment every `every` seconds or so, `len` long: a fly on an ear. Seeded, on the local clock. */
function now(clock: number, seed: number, every: number, len: number): number {
  const t = (clock + seed * 3.71) % every;
  return t < len ? t / len : -1;
}

export function animalsLayer(): AnimalsLayer {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  let pens: PenLife[] = [];
  let herds: Herd[] = [];
  let offSpots: (() => void) | null = null;
  const pools = new Map<string, QuadPools>();
  const shared = new Map<BufferGeometry, FramePool>();
  const fowl = new Map<string, FowlPools>();
  let dirty = true;
  let clock = 0;
  /** Seconds on the Mirror's clock, eased between its turns. */
  let valley = -1;
  let today = '';
  let near = 0;
  let nearCount = 0;
  let count = 0;
  const m = new Matrix4();
  const base = new Matrix4();
  const q = new Quaternion();
  const stand = newQuadPose();
  const walkPose = newQuadPose();
  const kneel = newQuadPose();
  const lie = newQuadPose();
  const pose = newQuadPose();
  const birdPose = newFowlPose();
  const bird = newFowlMatrices();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);
  const local = new Vector3();
  const camPos = new Vector3();

  function poolsFor(b: Beast, level: AnimalLevel): QuadPools | null {
    if (!ctx) return null;
    const kind = KIND[b.stock]!;
    const guise = b.guise ?? GUISE[b.stock as keyof typeof GUISE];
    const key = `${kind}:${b.breed}:${level}:${guise ?? ''}:${b.coat}`;
    let pl = pools.get(key);
    if (!pl) {
      const art = animalArt(kind, b.breed, level, guise, b.coat);
      pl = quadPools(ctx.scene, art, ctx.figures ?? ctx.material, level, shared);
      pools.set(key, pl);
    }
    return pl;
  }

  function fowlFor(b: Beast, level: AnimalLevel): FowlPools | null {
    if (!ctx) return null;
    const key = `${b.stock}:${b.breed}:${level}`;
    let pl = fowl.get(key);
    if (!pl) {
      const art = fowlArt(b.stock as FowlKind, b.breed, level);
      const make = (g: BufferGeometry): FramePool =>
        new FramePool(ctx!.scene, g.clone(), ctx!.figures ?? ctx!.material);
      pl = { art, body: make(art.body), head: make(art.head), leg: make(art.leg) };
      fowl.set(key, pl);
    }
    return pl;
  }

  /** The herds' day: the one that began at DAWN, with the hour since midnight of the day it began (up to 28). */
  function dayNow(): { hour: number; d: HerdDay } | null {
    if (!ctx) return null;
    const { mirror, env } = ctx;
    const tick = mirror.tick.value;
    // (Without a sky over it, the calendar's own hour.)
    const t = shownTime(tick, env?.shown ?? { ...calendar(tick), hour: hourAt(tick) });
    let hour = t.hour;
    if (!t.pinned) hour += (valley - tick / TICKS_PER_SECOND) / (TICKS_PER_HOUR / TICKS_PER_SECOND);
    let day = dayNumber(t.year, t.season, t.day);
    if (hour < DAWN) {
      hour += 24;
      day--;
    }
    const w = mirror.weather.value;
    const kind = w?.today;
    const next = w?.forecast?.[0]?.[1];
    const season =
      ((Math.floor(day / DAYS_PER_SEASON) % SEASONS_PER_YEAR) + SEASONS_PER_YEAR) % SEASONS_PER_YEAR;
    const wet = kind === 'storm' || kind === 'snow' ? 24 : (showerEndAt(kind, t.day) ?? 0);
    return {
      hour,
      d: {
        day,
        season,
        of: (((day % DAYS_PER_SEASON) + DAYS_PER_SEASON) % DAYS_PER_SEASON) + 1,
        dryFrom: wet,
        wetTomorrow: next === 'rain' || next === 'storm',
        hot: kind === 'heat' || (season === 1 && kind === 'clear'),
      },
    };
  }

  /** Finds the pens again (a farm built, moved or gone). */
  function collect(): void {
    if (!ctx) return;
    const old = new Map(pens.map((x) => [`${x.building}:${x.index}`, x]));
    const next: PenLife[] = [];
    herds = [];
    for (const b of ctx.mirror.buildings.values()) {
      if (b.stage !== 'built') continue;
      const def = drawDef(b.def);
      if (!def || !PEN_KITS.has(artKitId(def.art))) continue;
      const laid = kitById.get(artKitId(def.art))?.anchors?.(buildingKitOptions(b)).animals;
      if (laid) lay(b, laid, old, next);
    }
    pens = next;
    today = '';
  }

  function lay(
    b: BuildingView,
    laid: { kind: AnimalKind; pen: [number, number, number, number]; count: number }[],
    old: Map<string, PenLife>,
    next: PenLife[],
  ): void {
    if (!ctx) return;
    const level = standLevel(ctx.mirror, b.def, b.x, b.z, b.rot);
    buildingMatrix(b.def, b.x, b.z, b.rot, level, m);
    laid.forEach((spot, index) => {
      if (spot.kind !== 'cow' && spot.kind !== 'hen' && spot.kind !== 'sheep') return;
      const [x0, z0, x1, z1] = spot.pen;
      const o = local.set(x0, 0, z0).applyMatrix4(m).clone();
      const u = local.set(x1, 0, z0).applyMatrix4(m).clone().sub(o);
      const v = local.set(x0, 0, z1).applyMatrix4(m).clone().sub(o);
      if (spot.count <= 0) return;
      herds.push({
        kind: spot.kind,
        building: b.id,
        pen: index,
        x: o.x + (u.x + v.x) / 2,
        z: o.z + (u.z + v.z) / 2,
      });
      const pen: Pen = { ox: o.x, oz: o.z, ux: u.x, uz: u.z, vx: v.x, vz: v.z };
      const was = old.get(`${b.id}:${index}`);
      next.push({
        building: b.id,
        index,
        kind: spot.kind,
        count: spot.count,
        pen,
        life: was?.life ?? (null as unknown as HerdLife),
        sig: was?.sig ?? '',
        marks: was?.marks ?? [],
      });
    });
  }

  /** Gives every pen its day, when the day (or its weather, or the pen) is not the one it is living. */
  function dawn(d: HerdDay): void {
    const key = JSON.stringify(d);
    if (key === today) return;
    today = key;
    for (const x of pens) {
      const sig = `${key}|${x.kind}|${x.count}|${Object.values(x.pen)
        .map((v) => v.toFixed(3))
        .join(',')}`;
      if (sig === x.sig) continue;
      const seed = x.building * 97 + x.index * 13;
      const area = Math.hypot(x.pen.ux, x.pen.uz) * Math.hypot(x.pen.vx, x.pen.vz);
      const heads = stockPen(x.kind, x.count, x.building, x.index, d.season, d.of, area);
      x.life = new HerdLife(heads, x.pen, seed, d);
      x.sig = sig;
      x.marks = heads.map((_, i) => newMark(seed + i));
    }
  }

  const ease = (t: number): number => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

  function draw(dt: number): boolean {
    if (!ctx) return false;
    if (dirty) {
      dirty = false;
      collect();
    }
    clock += dt;
    const target = ctx.mirror.tick.value / TICKS_PER_SECOND;
    if (valley < 0 || Math.abs(target - valley) > 1.5) valley = target;
    else valley += dt * (ctx.mirror.clock.value.speed || 0) + (target - valley) * Math.min(1, dt * 2);
    for (const pl of pools.values()) eachPool(pl, (x) => x.begin());
    for (const pl of fowl.values()) for (const x of [pl.body, pl.head, pl.leg]) x.begin();
    blobs?.begin();
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    nearCount = 0;
    count = 0;
    const at = dayNow();
    if (at && pens.length) {
      dawn(at.d);
      const want = ((at.hour - DAWN) * HOUR_SECONDS) / STEP;
      let left = CATCH_UP;
      for (const x of pens) {
        // The clock put back (a debug pin): the day again from the start.
        if (x.life.steps > want + 1) x.life = new HerdLife(x.life.beasts, x.pen, x.life.seed, x.life.day);
        const due = Math.max(0, Math.floor(want) - x.life.steps);
        if (due > left && left < CATCH_UP) continue;
        const to = Math.min(due, Math.max(left, 0));
        left -= to;
        x.life.liveTo(DAWN + ((x.life.steps + to) * STEP) / HOUR_SECONDS + 1e-6);
        if (to < due) continue;
        const alpha = Math.min(1, Math.max(0, want - x.life.steps));
        for (const b of x.life.beasts) {
          if (b.mode === 'gone') continue;
          count++;
          drawBeast(b, x.marks[b.i]!, x.life.seed + b.i, alpha, dt);
        }
      }
    }
    for (const pl of pools.values())
      eachPool(pl, (x) => {
        x.finish();
        x.mesh.visible = x.n > 0;
      });
    for (const pl of fowl.values())
      for (const x of [pl.body, pl.head, pl.leg]) {
        x.finish();
        x.mesh.visible = x.n > 0;
      }
    blobs?.end();
    return count > 0;
  }

  function drawBeast(b: Beast, k: Mark, seed: number, alpha: number, dt: number): void {
    if (!ctx) return;
    // Between the last step and this one.
    const x = mix(b.px, b.x, alpha);
    const z = mix(b.pz, b.z, alpha);
    const heading = b.ph + (b.heading - b.ph) * alpha;
    const way = mix(b.pway, b.way, alpha);
    const turned = mix(b.pturned, b.turned, alpha);
    const rest = mix(b.prest, b.rest, alpha);
    const y = groundY(ctx.mirror, x, z);
    const close = near > 0 && animalNear(x - camPos.x, z - camPos.z, camPos.y, near);
    if (close) nearCount++;
    const went = Number.isNaN(k.way) ? 0 : way - k.way;
    const spun = Number.isNaN(k.way) ? 0 : turned - k.turned;
    k.way = way;
    k.turned = turned;
    const stepping = Math.abs(went) > 1e-6 || spun > 1e-6;
    k.move += ((stepping ? 1 : 0) - k.move) * Math.min(1, dt * (isBird(b.stock) ? 10 : 5));
    e.set(0, heading, 0);
    q.setFromEuler(e);
    p.set(x, y, z);
    base.compose(p, q, one.setScalar(b.size));
    if (isBird(b.stock)) drawBird(b, k, seed, went, spun, close, dt, x, y, z, heading);
    else drawQuad(b, k, seed, went, spun, rest, close, dt, x, y, z, heading);
  }

  function drawBird(
    b: Beast,
    k: Mark,
    seed: number,
    went: number,
    spun: number,
    close: boolean,
    dt: number,
    x: number,
    y: number,
    z: number,
    heading: number,
  ): void {
    const pl = fowlFor(b, close ? 'near' : 'far');
    if (!pl) return;
    const art = pl.art;
    k.phase += (went / b.size + spun * art.hip[0] * 2) / art.stride;
    const pecking = b.mode === 'graze' || (b.mode === 'walk' && b.nibble);
    // A hen pecks two or three times and has a look; a goose crops.
    const goose = b.stock === 'goose' || b.stock === 'gosling';
    const beat = (clock * (goose ? 0.45 : 0.62) + seed * 0.31) % 1;
    const peck = goose
      ? 0.86 + 0.14 * Math.sin(clock * 7 + seed)
      : beat < 0.62
        ? 0.55 + 0.45 * Math.cos((beat / 0.62) * Math.PI * 6 + Math.PI)
        : 0;
    const dust = b.show === 'dust';
    k.pitch += ((pecking && b.mode !== 'walk' ? peck : 0) - k.pitch) * Math.min(1, dt * (goose ? 4 : 16));
    // Looking about in jerks, as birds do.
    const glance = Math.floor(clock * 1.3 + seed * 0.7);
    const yaw = b.mode === 'look' ? (((glance * 7 + seed) % 5) / 4 - 0.5) * 1.7 : 0;
    k.yaw += (yaw - k.yaw) * Math.min(1, dt * 18);
    const down = b.rest > 0 || dust ? 1 : 0;
    k.side += (down - k.side) * Math.min(1, dt * 3);
    const crow =
      b.stock === 'cock' ? now(clock, seed, ctx!.env && ctx!.env.shown.hour < 7 ? 13 : 47, 2.6) : -1;
    birdPose.phase = k.phase;
    birdPose.move = k.move;
    birdPose.down = Math.min(1, k.pitch) * (1 - k.side);
    birdPose.yaw = k.yaw;
    birdPose.stretch = crow >= 0 && !pecking ? Math.sin(Math.PI * crow) : 0;
    birdPose.sit = ease(k.side);
    birdPose.roll = dust ? Math.sin(clock * 11 + seed) * 0.32 * k.side : 0;
    poseFowl(art, birdPose, base, bird);
    pl.body.push(bird.body);
    pl.head.push(bird.head);
    pl.leg.push(bird.legs[0]);
    pl.leg.push(bird.legs[1]);
    blobs?.push(x, y, z, art.shadow * 0.8 * b.size, art.shadow * 1.1 * b.size, heading);
  }

  function drawQuad(
    b: Beast,
    k: Mark,
    seed: number,
    went: number,
    spun: number,
    rest: number,
    close: boolean,
    dt: number,
    x: number,
    y: number,
    z: number,
    heading: number,
  ): void {
    const pl = poolsFor(b, close ? 'near' : 'far');
    if (!pl) return;
    const art = pl.art;
    const legs = art.quad!.legs;
    // The gait its pace asks for: a walk, a trot, and for the young a bound.
    const quick = b.speed / b.size / Math.max(0.05, art.pace);
    const gait: QuadGaitName =
      quick < 1.9
        ? 'walk'
        : quick < 2.7 || b.stock === 'cow' || b.stock === 'pig'
          ? 'trot'
          : b.stock === 'sheep'
            ? 'canter'
            : 'bound';
    if (b.speed > 0) k.gait = gait;
    const stride =
      k.gait === 'walk' ? walkStride(art) : quadStride(legs, k.gait, b.speed / b.size || art.pace * 2.5);
    // Turning on the spot, the feet step round the body's middle.
    const half = Math.abs(legs[0].pivot[2] - legs[2].pivot[2]) / 2;
    k.phase += (went / b.size + spun * half) / stride;
    // The weight on three legs now and then while it stands.
    const idle = k.move < 0.2 && rest < 0.01 && b.mode !== 'act';
    const cockWant = idle && Math.sin(clock * 0.07 + seed * 1.7) > 0.35 ? 1 : 0;
    k.cock += (cockWant - k.cock) * Math.min(1, dt * 1.2);
    k.up += ((b.show === 'rear' ? 1 : 0) - k.up) * Math.min(1, dt * 2.4);
    k.side += ((b.show === 'side' && rest > 0.9 ? 1 : 0) - k.side) * Math.min(1, dt * 1.4);
    const breath = clock * 0.28 + (seed % 7) / 7;
    quadRest(legs, 'stand', breath, stand);
    if (k.cock > 0.01) mixQuadPose(stand, quadRest(legs, 'cock', breath, walkPose), ease(k.cock), stand);
    let cur = stand;
    if (k.move > 0.01)
      cur = mixQuadPose(stand, quadGait(legs, k.gait, k.phase, stride, walkPose), k.move, pose);
    if (k.up > 0.01) cur = mixQuadPose(cur, quadRest(legs, 'rear', breath, kneel), ease(k.up), pose);
    const down = b.show === 'side' ? Math.max(rest, k.side) : rest;
    if (down > 0.001) {
      // Down on the knees first, then the hind; up the same way back, the hind first.
      quadRest(legs, 'kneel', breath, kneel);
      if (down < 0.5) cur = mixQuadPose(cur, kneel, ease(down * 2), pose);
      else cur = mixQuadPose(kneel, quadRest(legs, 'lie', breath, lie), ease((down - 0.5) * 2), pose);
    }
    if (k.side > 0.01) {
      // Right over on its side, legs out, as only a pig is content to be.
      e.set(0, heading, 1.2 * ease(k.side), 'YXZ');
      q.setFromEuler(e);
      p.set(x, y + 0.055 * ease(k.side) * b.size, z);
      base.compose(p, q, one.setScalar(b.size));
    }
    if (b.show === 'rub') cur.roll += Math.sin(clock * 5.2 + seed) * 0.07;
    // A soft blob under each beast (they cast no sun shadow, render/layers/blobs.ts).
    blobs?.push(x, y, z, art.shadow * 0.52 * b.size, art.shadow * 0.86 * b.size, heading);
    // Head: down to the grass with the jaw working, up to look about, low and turned lying down.
    const night = (ctx!.env?.night.value ?? 0) > 0.7;
    const grazing = (b.mode === 'graze' || (b.mode === 'walk' && b.nibble)) && rest < 0.05 && !night;
    const chew = grazing ? Math.sin(clock * 4.2 + seed) * 0.035 : 0;
    const feeding = b.show === 'feed';
    const braced = b.show === 'brace';
    const want = braced
      ? 0.72
      : b.show === 'blow'
        ? 0.5
        : feeding
          ? -0.3
          : b.show === 'rear'
            ? 0.35
            : grazing
              ? (art.graze ?? 0.8)
              : b.mode === 'look'
                ? -0.18 + Math.sin(clock * 0.8 + seed) * 0.06
                : rest > 0.5
                  ? 0.2 + (rest > 0.95 ? Math.sin(clock * 2.1 + seed) * 0.03 : 0)
                  : b.speed > art.pace * 2
                    ? -0.12
                    : 0.12;
    k.pitch += (want - k.pitch) * Math.min(1, dt * (braced || b.show === 'blow' ? 7 : 2.4));
    const yawWant =
      b.show === 'rub'
        ? 0.55 * Math.sin(clock * 2.6 + seed)
        : b.mode === 'look'
          ? Math.sin(clock * 0.6 + seed) * 0.45
          : rest > 0.9
            ? Math.sin(clock * 0.08 + seed) * 0.5
            : 0;
    k.yaw += (yawWant - k.yaw) * Math.min(1, dt * 2);
    // A shake of the head now and then, and the tail at the flies; a lamb's tail goes like a bell while it feeds.
    const s = now(clock, seed, 37 + (seed % 11), 0.8);
    const shake =
      s >= 0 || b.show === 'blow'
        ? Math.sin((s >= 0 ? s * 0.8 : clock) * 26) * 0.24 * (1 - Math.max(0, s))
        : 0;
    const f = now(clock, seed + 5, 11 + (seed % 5), 0.9);
    const flick = f >= 0 ? 1 - f : 0;
    const wag = feeding ? Math.sin(clock * 21 + seed) * 0.75 : 0;
    const tailSwing =
      Math.sin(clock * 1.1 + seed) * 0.05 +
      Math.sin((f >= 0 ? f * 0.9 : 0) * 15) * 0.5 * flick +
      cur.roll * 2 +
      wag;
    p.set(x, y, z);
    const dist = p.distanceTo(camPos);
    // Legs jointed within the detail distance, one piece out to half as far again, none beyond.
    const detail = ctx!.env?.detailDistance ?? 80;
    const legsDrawn = dist < detail ? 'jointed' : dist < detail * 1.5 && rest < 0.3 ? 'whole' : 'none';
    pushQuad(
      pl,
      cur,
      base,
      k.pitch +
        chew +
        (feeding ? Math.max(0, Math.sin(clock * 6 + seed)) * 0.12 : 0) -
        cur.pitch * 0.85 -
        Math.max(0, cur.pitch - 0.1) * 1.2,
      k.yaw + shake,
      tailSwing,
      0.03 + 0.3 * flick + (feeding ? 0.3 : 0),
      legsDrawn,
    );
  }

  return {
    id: 'animals',
    motion: 'moving',
    town: true,
    get count() {
      return count;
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
      for (const x of pens)
        for (const b of x.life?.beasts ?? [])
          if (b.mode !== 'gone') out[b.stock === 'cow' ? 'cows' : b.stock] ??= [b.x, b.z, 0.5];
      return out;
    },
    lives() {
      return pens.map((x) => x.life).filter(Boolean);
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
      for (const x of shared.values()) x.dispose();
      for (const pl of fowl.values()) for (const x of [pl.body, pl.head, pl.leg]) x.dispose();
      fowl.clear();
      shared.clear();
      pools.clear();
    },
  };
}
