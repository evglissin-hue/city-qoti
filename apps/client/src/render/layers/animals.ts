// The farms' beasts. Buildings say where their animals live through their kit's `anchors.animals` pens (the
// pasture, the dairy's paddock, a farmstead's pen and its yard); who lives there and what they do
// all day is `render/herd.ts`, played on the Mirror's clock, so both players see the same flock do the same
// things. This layer draws them: each kind in a walk of its own (packages/art/src/stockMotion.ts), the feet kept
// where they were put down; heads down with the jaw working, up to look about, a shake at the flies, a swish of the
// tail; down and up through the knees as a cow goes; the yard's birds on two legs (kits/fowl.ts). Only those small
// motions run on the local clock, so a paused valley's flock still breathes and chews.
import {
  animalMaking,
  artKitId,
  fowlMaking,
  kitById,
  mixQuadPose,
  newFooting,
  newFowlMatrices,
  newFowlPose,
  newQuadPose,
  newStockLook,
  newStockMatrices,
  newStockMood,
  poseFarmBeast,
  poseFowl,
  quadRest,
  quadSolve,
  quadStride,
  stockCycles,
  stockDown,
  stockLook,
  stockStep,
  type AnimalArt,
  type AnimalKind,
  type AnimalLevel,
  type Footing,
  type FowlArt,
  type FowlKind,
  type Making,
  type QuadGaitName,
  type StockKind,
  type StockMatrices,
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
import type { Coming } from '../ahead';
import { showerEndAt } from '../air';
import { dayNumber } from '../birdsPlan';
import { drawDef } from '../defs';
import {
  angleDelta,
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
  /** The hind legs' own tops, near (far, one piece does for all four). */
  upperHind: FramePool;
  lower: FramePool;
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
  shared: Map<BufferGeometry, FramePool> = new Map(),
): QuadPools {
  const limbs = art.quad!.limbs;
  const pool = (g: BufferGeometry): FramePool => {
    const had = shared.get(g);
    if (had) return had;
    const made = new FramePool(scene, g.clone(), material);
    shared.set(g, made);
    return made;
  };
  return {
    art,
    body: pool(art.body),
    head: pool(art.head),
    upper: pool(limbs.upperFore),
    upperHind: pool(limbs.upperHind),
    lower: pool(limbs.lower),
    tail: art.tail ? pool(art.tail) : null,
    whole: level === 'far' ? pool(limbs.whole) : null,
  };
}

export function eachPool(pl: QuadPools, f: (p: FramePool) => void): void {
  const { body, head, upper, upperHind, lower, tail, whole } = pl;
  for (const p of [body, head, upper, upperHind === upper ? null : upperHind, lower, tail, whole])
    if (p) f(p);
}

/** Pushes a posed beast (`poseFarmBeast`) into its pools, its legs jointed, whole (far away) or not at all. */
export function pushBeast(pl: QuadPools, m: StockMatrices, legs: 'jointed' | 'whole' | 'none'): void {
  pl.body.push(m.body, m.bend.body);
  pl.head.push(m.head, m.bend.head);
  pl.tail?.push(m.tail, m.whip);
  if (legs === 'none') return;
  for (let i = 0; i < 4; i++) {
    if (legs === 'whole' && pl.whole) {
      pl.whole.push(m.whole[i]!);
      continue;
    }
    (i < 2 ? pl.upper : pl.upperHind).push(m.upper[i]!, m.bend.upper[i]);
    pl.lower.push(m.lower[i]!, m.bend.lower[i]);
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
  heading: number;
  /** How a cycle of its step goes just now: tiles forward, and radians round. */
  ahead: number;
  turn: number;
  gait: QuadGaitName;
  /** The gait before this one, and how far this one has taken over (0 to 1). */
  was: QuadGaitName;
  fade: number;
  footing: Footing;
  /** What it is about, each on its way from 0 to 1 at a pace of its own. */
  graze: number;
  look: number;
  sleep: number;
  feed: number;
  brace: number;
  blow: number;
  rear: number;
  rub: number;
  run: number;
  cock: number;
  side: number;
  /** A bird's peck and the way it looks. */
  pitch: number;
  yaw: number;
}

const newMark = (seed: number): Mark => ({
  phase: (seed * 0.37) % 1,
  move: 0,
  way: NaN,
  turned: 0,
  heading: 0,
  ahead: 0,
  turn: 0,
  gait: 'walk',
  was: 'walk',
  fade: 1,
  footing: newFooting(),
  graze: 1,
  look: 0,
  sleep: 0,
  feed: 0,
  brace: 0,
  blow: 0,
  rear: 0,
  rub: 0,
  run: 0,
  cock: 0,
  side: 0,
  pitch: 0.6,
  yaw: 0,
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
  leg: FramePool;
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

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
  const reared = newQuadPose();
  const pose = newQuadPose();
  const mood = newStockMood();
  const look = newStockLook();
  const parts = newStockMatrices();
  const place = { x: 0, z: 0, heading: 0, size: 1 };
  const birdPose = newFowlPose();
  const bird = newFowlMatrices();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);
  const local = new Vector3();
  const camPos = new Vector3();

  const makingOf = (b: Beast, level: AnimalLevel): Making<AnimalArt> =>
    animalMaking(KIND[b.stock]!, b.breed, level, b.guise ?? GUISE[b.stock as keyof typeof GUISE]);
  const fowlOf = (b: Beast, level: AnimalLevel): Making<FowlArt> =>
    fowlMaking(b.stock as FowlKind, b.breed, level);
  /** Whether a make can be drawn (where nobody makes them ahead, it is made where it is wanted). */
  const has = (m: Making): boolean => ctx?.ahead?.has(m) ?? true;

  /** The pools of a beast's make, or of its far one while the near one is being made; null while there is neither. */
  function poolsFor(b: Beast, level: AnimalLevel): QuadPools | null {
    if (!ctx) return null;
    const making = makingOf(b, level);
    let pl = pools.get(making.name);
    if (!pl) {
      if (!has(making)) return level === 'near' ? poolsFor(b, 'far') : null;
      pl = quadPools(ctx.scene, making.get(), ctx.figures ?? ctx.material, level, shared);
      pools.set(making.name, pl);
    }
    return pl;
  }

  function fowlFor(b: Beast, level: AnimalLevel): FowlPools | null {
    if (!ctx) return null;
    const making = fowlOf(b, level);
    let pl = fowl.get(making.name);
    if (!pl) {
      if (!has(making)) return level === 'near' ? fowlFor(b, 'far') : null;
      const art = making.get();
      const make = (g: BufferGeometry): FramePool =>
        new FramePool(ctx!.scene, g.clone(), ctx!.figures ?? ctx!.material);
      pl = { art, body: make(art.body), leg: make(art.leg) };
      fowl.set(making.name, pl);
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
  /** On from `v` toward on or off, all the way in so many seconds (what is made of it is eased at both ends). */
  const toward = (v: number, on: boolean, dt: number, seconds: number): number =>
    on ? Math.min(1, v + dt / seconds) : Math.max(0, v - dt / seconds);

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
    for (const pl of fowl.values()) for (const x of [pl.body, pl.leg]) x.begin();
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
        x.mesh.visible = x.shown;
      });
    for (const pl of fowl.values())
      for (const x of [pl.body, pl.leg]) {
        x.finish();
        x.mesh.visible = x.shown;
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
    else drawQuad(b, k, seed, went, stepping, rest, close, dt, x, y, z, heading);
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
    pl.body.push(bird.body, bird.bend.body);
    pl.leg.push(bird.legs[0], bird.bend.legs[0]);
    pl.leg.push(bird.legs[1], bird.bend.legs[1]);
    blobs?.push(x, y, z, art.shadow * 0.8 * b.size, art.shadow * 1.1 * b.size, heading);
  }

  function drawQuad(
    b: Beast,
    k: Mark,
    seed: number,
    went: number,
    stepping: boolean,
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
    const kind = b.stock as StockKind;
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
    if (b.speed > 0 && gait !== k.gait) {
      k.was = k.gait;
      k.gait = gait;
      k.fade = 0;
    }
    k.fade = toward(k.fade, true, dt, 0.35);
    const stride =
      k.gait === 'walk' ? walkStride(art) : quadStride(legs, k.gait, b.speed / b.size || art.pace * 2.5);
    const round = angleDelta(k.heading, heading);
    k.heading = heading;
    const cycles = stockCycles(legs, stride, went / b.size, stepping ? round : 0);
    k.phase += cycles;
    if (Math.abs(cycles) > 1e-5) {
      const soon = 1 - Math.exp(-dt * 10);
      k.ahead += (clamp(went / b.size / cycles, 0, stride) - k.ahead) * soon;
      k.turn += (clamp(round / cycles, -2.4, 2.4) - k.turn) * soon;
    }

    // What it is about: one thing gives way to the next, the grown ones in no hurry.
    const slow = kind === 'cow' ? 1.35 : kind === 'pig' || kind === 'sheep' ? 1 : 0.7;
    const night = (ctx!.env?.night.value ?? 0) > 0.7;
    const resting = rest > 0.9;
    const show = b.show;
    k.graze = toward(
      k.graze,
      (b.mode === 'graze' || (b.mode === 'walk' && b.nibble)) && rest < 0.05 && !night,
      dt,
      1.1 * slow,
    );
    k.look = toward(k.look, b.mode === 'look', dt, 0.8 * slow);
    // Lying, most of them are only chewing it over; at night they sleep, and now and then one does by day.
    k.sleep = toward(k.sleep, resting && (night || Math.sin(clock * 0.021 + seed * 2.3) > 0.62), dt, 2.6);
    k.feed = toward(k.feed, show === 'feed', dt, 0.45);
    k.brace = toward(k.brace, show === 'brace', dt, 0.4);
    k.blow = toward(k.blow, show === 'blow', dt, 0.12);
    k.rear = toward(k.rear, show === 'rear', dt, 0.75);
    k.rub = toward(k.rub, show === 'rub', dt, 0.5);
    k.run = toward(k.run, k.gait !== 'walk' && b.speed > 0, dt, 0.4);
    // The weight on three legs now and then while it stands.
    const idle = k.move < 0.2 && rest < 0.01 && b.mode !== 'act';
    k.cock = toward(k.cock, idle && Math.sin(clock * 0.07 + seed * 1.7) > 0.35, dt, 1.4);
    k.side = toward(k.side, show === 'side' && resting, dt, 1.2);

    place.x = x;
    place.z = z;
    place.heading = heading;
    place.size = b.size;
    // (Up from the ground its feet are where its own legs put them.)
    if (rest > 0.95) k.footing.known = false;
    stockStep(
      legs,
      {
        kind,
        gait: k.gait,
        was: k.was,
        fade: k.fade,
        stride,
        phase: k.phase,
        move: k.move,
        clock,
        seed,
        graze: ease(k.graze),
        cock: ease(k.cock),
        footing: k.footing,
        place,
        ahead: k.ahead,
        turn: k.turn,
        dt,
        pace: dt > 0 ? cycles / dt : 0,
      },
      stand,
    );
    const breath = clock * 0.28 + (seed % 7) / 7;
    let cur = stand;
    if (k.rear > 0) cur = mixQuadPose(cur, quadRest(legs, 'rear', breath, reared), ease(k.rear), pose);
    if (k.rub > 0) {
      cur.roll += Math.sin(clock * 5.2 + seed) * 0.07 * ease(k.rub);
      quadSolve(legs, cur);
    }
    const down = show === 'side' ? Math.max(rest, k.side) : rest;
    if (down > 0.001) cur = stockDown(art, cur, down, breath, pose, show === 'side' ? 0 : seed % 2 ? 1 : -1);
    if (k.side > 0) {
      // Right over on its side, legs out, as only a pig is content to be.
      quadRest(legs, 'stand', breath, reared).rise = cur.rise;
      cur = mixQuadPose(cur, reared, ease(k.side), pose);
      e.set(0, heading, 1.2 * ease(k.side), 'YXZ');
      q.setFromEuler(e);
      p.set(x, y + 0.055 * ease(k.side) * b.size, z);
      base.compose(p, q, one.setScalar(b.size));
    }
    // A soft blob under each beast (they cast no sun shadow, render/layers/blobs.ts).
    blobs?.push(x, y, z, art.shadow * 0.52 * b.size, art.shadow * 0.86 * b.size, heading);

    mood.graze = ease(k.graze) * (1 - ease(k.look));
    mood.look = ease(k.look);
    mood.rest = ease(Math.min(1, down));
    mood.sleep = ease(k.sleep);
    mood.feed = ease(k.feed);
    mood.brace = ease(k.brace);
    mood.blow = ease(k.blow);
    mood.rear = ease(k.rear);
    mood.rub = ease(k.rub);
    mood.move = k.move;
    mood.run = ease(k.run) * k.move;
    mood.phase = k.phase;
    stockLook(art, kind, mood, clock, seed, look);
    // (Twelve maps: a dozen that come one after another in a pen are all different.)
    look.map = b.coat + 3 * (seed % 4);
    poseFarmBeast(art, cur, look, base, parts);
    p.set(x, y, z);
    const dist = p.distanceTo(camPos);
    // Legs jointed within the detail distance, one piece out to half as far again, none beyond.
    const detail = ctx!.env?.detailDistance ?? 80;
    pushBeast(pl, parts, dist < detail ? 'jointed' : dist < detail * 1.5 && rest < 0.3 ? 'whole' : 'none');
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
    coming() {
      const out = new Map<Making, Coming>();
      if (near > 0)
        for (const x of pens)
          for (const b of x.life?.beasts ?? []) {
            const making = isBird(b.stock) ? fowlOf(b, 'near') : makingOf(b, 'near');
            out.set(making, {
              making,
              ready: () => void (isBird(b.stock) ? fowlFor(b, 'near') : poolsFor(b, 'near')),
            });
          }
      return [...out.values()];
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
      for (const pl of fowl.values()) for (const x of [pl.body, pl.leg]) x.dispose();
      fowl.clear();
      shared.clear();
      pools.clear();
    },
  };
}
