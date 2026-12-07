// P5E: dogs (docs/spec/17-presentation.md, A living village). About one household in three keeps a
// dog, its breed and coat seeded by the household, so both players see the same dogs. When one of
// the family is out (`agentsLayer().positionOf`), the dog trots at their side and sits when they
// stop; when the family is all indoors it is at home by the door: waiting there in the morning and
// at dusk, flopped in the sun on a fine day, asleep on the step at night, and indoors in the rain.
// Looks only: the sim never hears of the dogs. Parts as the farm animals' (kits/animals.ts `dogArt`):
// a body, a head about the neck, a leg four times about its hips, and a tail that wags.
import { DOG_VARIANTS, dogArt, type DogArt } from '@qoti/art';
import { AGENT_STRIDE } from '@qoti/sim';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Mirror } from '../../state/mirror';
import { hash2 } from '../coords';
import { homeDoors, hourOfTick, standable, type HomeDoor } from '../doingPoses';
import { spotRange, wetDamp } from '../../audio/street';
import { FramePool } from '../pool';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { animalNear } from './animals';
import { groundY } from '../surface';
import type { AgentsLayer } from './agents';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/** The share of households that keep a dog. */
export const DOG_SHARE = 0.32;
/** A dog's top trot (tiles a second); it ambles when close. */
const DOG_PACE = 2.4;
/** A dog goes out to one of its family who is out within this many tiles of it (else it stays home). */
const FOLLOW_REACH = 8;
/** At heel: beside the owner, a little behind (tiles, in the owner's frame: right, back). */
const HEEL: [number, number] = [0.2, 0.12];

/** How a dog is posed: trotting (or standing), sitting, flopped down, asleep. */
export type DogMode = 'trot' | 'sit' | 'flop' | 'sleep';

/** A household's dog, if it keeps one: its look (0 to DOG_VARIANTS - 1), seeded by the household. */
export function dogOf(household: number): number | null {
  if (hash2(household, 5, 77) >= DOG_SHARE) return null;
  return Math.floor(hash2(household, 9, 31) * DOG_VARIANTS);
}

/**
 * Where a dog keeps to at home, by its door: on the step beside it (the side by its household),
 * with how it lies there by the hour and the weather, or null when it is indoors (rain, a storm).
 */
export function dogAtHome(
  mirror: Mirror,
  home: HomeDoor,
  hour: number,
): { x: number; z: number; heading: number; mode: DogMode } | null {
  const w = mirror.weather.value?.today;
  if (w === 'rain' || w === 'storm') return null;
  const side = hash2(home.household, 11, 3) < 0.5 ? -1 : 1;
  const lx = -home.fz * side;
  const lz = home.fx * side;
  let x = home.x + home.fx * 0.3 + lx * 0.3;
  let z = home.z + home.fz * 0.3 + lz * 0.3;
  if (!standable(mirror, x, z)) {
    x = home.x + home.fx * 0.3;
    z = home.z + home.fz * 0.3;
    if (!standable(mirror, x, z)) return null;
  }
  const night = hour >= 21.5 || hour < 6;
  const sunny = (w === 'clear' || w === 'heat') && hour >= 9 && hour < 17;
  const mode: DogMode = night ? 'sleep' : sunny ? 'flop' : 'sit';
  // Facing the street, or (asleep) curled along the step.
  const heading = Math.atan2(home.fx, home.fz) + (mode === 'sleep' ? side * 1.3 : side * 0.4);
  return { x, z, heading, mode };
}

/** P7A: what a dog is doing, as its sound hears it. */
export interface DogSound {
  household: number;
  x: number;
  z: number;
  /** With one of its family out of doors. */
  out: boolean;
  /** Seconds since it went out to meet them (Infinity when at home). */
  sinceOut: number;
  /** At home: how it keeps the step ('indoor' when it is inside). */
  mode: DogMode | 'indoor';
}

/** P7A: a dog barks at someone passing within this many tiles of it at its door. */
export const GATE_REACH = 2;
/** P7A: a greeting's bark is due for this long after the dog goes out to its family. */
export const GREET_WINDOW = 4;

/**
 * P7A: the dogs' sound spots (docs/build/cycle-p7a-world-sounds.md): a bark or two as a dog goes out
 * to meet its family (once per meeting, at most once in a couple of minutes), a bark now and then at
 * someone passing its door while it sits or lies on the step (never asleep, never indoors), and a
 * yip now and then at heel. Rarer at night; drowned a little by the rain. `passer` says whether
 * someone is within GATE_REACH of a point. Only dogs within their sound's range are looked at.
 */
export function dogSoundSpots(
  dogs: readonly DogSound[],
  hour: number,
  damp: number,
  q: SpotQuery,
  passer: (x: number, z: number) => boolean,
): SoundSpot[] {
  const out: SoundSpot[] = [];
  const late = hour >= 21.5 || hour < 6 ? 2 : 1;
  const range = spotRange(16, q.distance);
  const r2 = range * range;
  for (const d of dogs) {
    if ((d.x - q.x) ** 2 + (d.z - q.z) ** 2 > r2) continue;
    const at = { x: d.x, z: d.z, range };
    if (d.out) {
      if (d.sinceOut < GREET_WINDOW)
        out.push({
          key: `pets:greet:${d.household}`,
          sound: 'dog-bark',
          ...at,
          play: 'once',
          every: [90 * late, 180 * late],
          gain: 0.55 * damp,
          priority: 2,
        });
      else
        out.push({
          key: `pets:yip:${d.household}`,
          sound: 'dog-yip',
          ...at,
          play: 'every',
          every: [60 * late, 180 * late],
          gain: 0.35 * damp,
          priority: 1,
        });
    } else if ((d.mode === 'sit' || d.mode === 'flop') && passer(d.x, d.z))
      out.push({
        key: `pets:gate:${d.household}`,
        sound: 'dog-bark',
        ...at,
        play: 'every',
        every: [45 * late, 120 * late],
        gain: 0.5 * damp,
        priority: 2,
      });
  }
  return out;
}

interface Dog {
  home: HomeDoor;
  /** P7A: out with its family now, the clock it went out at, and how it keeps the step. */
  out: boolean;
  outAt: number;
  mode: DogMode | 'indoor';
  variant: number;
  members: number[];
  x: number;
  z: number;
  heading: number;
  gait: number;
  /** Sitting, lying (eased, 0 to 1 each) and the last owner's position (for their heading). */
  sit: number;
  lie: number;
  ox: number;
  oz: number;
  oh: number;
  seed: number;
  /** Placed yet (the first frame snaps it to where it should be). */
  placed: boolean;
}

function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface PetsLayer extends RenderLayer {
  /** Where the folk are drawn: the agents layer, for whom a dog walks with. */
  setAgents(agents: AgentsLayer | null): void;
  /** Dogs kept and dogs out with someone (debug and tests). */
  readonly counts: { dogs: number; out: number };
  /** P6G: dogs within this many tiles are drawn in the near make; 0 turns it off. */
  setNear(distance: number): void;
  /** P6G: where a dog is right now, [x, z, yaw] (debug shots). */
  spots(): Record<string, number[]>;
}

export function petsLayer(): PetsLayer {
  let ctx: LayerContext | null = null;
  let agents: AgentsLayer | null = null;
  let blobs: BlobChannel | null = null;
  let dogs: Dog[] = [];
  let dirty = true;
  let revision = -1;
  let clock = 0;
  const counts = { dogs: 0, out: 0 };
  let near = 0;
  let offSpots: (() => void) | null = null;
  const pools = new Map<
    number,
    { body: FramePool; head: FramePool; leg: FramePool; tail: FramePool; art: DogArt }
  >();
  const base = new Matrix4();
  const part = new Matrix4();
  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);
  const camPos = new Vector3();

  function poolsFor(variant: number, close = false) {
    const key = variant + (close ? 1000 : 0);
    let pl = pools.get(key);
    if (!pl && ctx) {
      const art = dogArt(variant, close ? 'near' : 'far');
      pl = {
        art,
        body: new FramePool(ctx.scene, art.body.clone(), ctx.material),
        head: new FramePool(ctx.scene, art.head.clone(), ctx.material),
        leg: new FramePool(ctx.scene, art.leg.clone(), ctx.material),
        tail: new FramePool(ctx.scene, art.tail.clone(), ctx.material),
      };
      pools.set(key, pl);
    }
    return pl ?? null;
  }

  function collect(mirror: Mirror): void {
    const old = new Map<number, Dog>();
    for (const d of dogs) old.set(d.home.household, d);
    const next: Dog[] = [];
    for (const home of homeDoors(mirror)) {
      const variant = dogOf(home.household);
      if (variant === null) continue;
      const members = [...(mirror.households.get(home.household)?.members ?? [])].sort((a, b) => a - b);
      const prev = old.get(home.household);
      if (prev) {
        prev.home = home;
        prev.members = members;
        next.push(prev);
        continue;
      }
      next.push({
        home,
        out: false,
        outAt: 0,
        mode: 'sit',
        variant,
        members,
        x: home.x,
        z: home.z,
        heading: 0,
        gait: 0,
        sit: 0,
        lie: 0,
        ox: 0,
        oz: 0,
        oh: 0,
        seed: hash2(home.household, 13, 7) * 40,
        placed: false,
      });
    }
    dogs = next;
    counts.dogs = dogs.length;
  }

  /** The first of the family out of doors near the dog (by id), and where. */
  function ownerOut(d: Dog): Vector3 | null {
    if (!agents) return null;
    for (const id of d.members) {
      const at = agents.positionOf(id);
      if (at && (at.x - d.x) ** 2 + (at.z - d.z) ** 2 < FOLLOW_REACH * FOLLOW_REACH) return at;
    }
    return null;
  }

  function draw(dt: number): boolean {
    if (!ctx) return false;
    const mirror = ctx.mirror;
    if (dirty || mirror.hamletRevision.value !== revision) {
      dirty = false;
      revision = mirror.hamletRevision.value;
      collect(mirror);
    }
    clock += dt;
    for (const pl of pools.values()) {
      pl.body.begin();
      pl.head.begin();
      pl.leg.begin();
      pl.tail.begin();
    }
    blobs?.begin();
    const tick = mirror.tick.value;
    const hour = ctx.env ? ctx.env.shown.hour : hourOfTick(tick);
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    // Dogs are small: drawn out to 30 tiles (or the detail distance, if nearer), legs and tail nearer still.
    const far = Math.min(30, (ctx.env?.detailDistance ?? 80) * 1.2);
    counts.out = 0;
    let busy = false;
    for (const d of dogs) {
      const owner = ownerOut(d);
      let tx: number;
      let tz: number;
      let want: DogMode = 'trot';
      let face: number | null = null;
      if (owner && !d.out) d.outAt = clock;
      d.out = owner !== null;
      if (owner) {
        counts.out++;
        // The owner's heading from how they moved; the dog keeps to their right, a little behind.
        const mv = Math.hypot(owner.x - d.ox, owner.z - d.oz);
        if (mv > 0.004) d.oh = Math.atan2(owner.x - d.ox, owner.z - d.oz);
        const walking = mv > 0.004 && mv < 1;
        d.ox = owner.x;
        d.oz = owner.z;
        const rx = Math.cos(d.oh);
        const rz = -Math.sin(d.oh);
        tx = owner.x - rx * HEEL[0] - Math.sin(d.oh) * HEEL[1];
        tz = owner.z - rz * HEEL[0] - Math.cos(d.oh) * HEEL[1];
        if (!walking) {
          want = 'sit';
          face = d.oh;
        }
      } else {
        const at = dogAtHome(mirror, d.home, hour);
        d.mode = at ? at.mode : 'indoor';
        if (!at) {
          // Indoors: it walks in at the door, then is gone.
          tx = d.home.x - d.home.fx * 0.2;
          tz = d.home.z - d.home.fz * 0.2;
          if (!d.placed || Math.hypot(tx - d.x, tz - d.z) < 0.08) {
            d.placed = true;
            d.x = tx;
            d.z = tz;
            continue;
          }
        } else {
          tx = at.x;
          tz = at.z;
          want = at.mode;
          face = at.heading;
        }
      }
      if (!d.placed) {
        d.placed = true;
        d.x = tx;
        d.z = tz;
        d.heading = face ?? d.heading;
      }
      // P6G: the near make inside its distance.
      const pl = poolsFor(d.variant, animalNear(d.x - camPos.x, d.z - camPos.z, camPos.y, near));
      const art = pl?.art;
      if (!pl || !art) continue;
      // Trot toward the spot (faster when far behind), then settle into the pose.
      let moved = 0;
      const gap = Math.hypot(tx - d.x, tz - d.z);
      if (gap > 0.05) {
        const pace = Math.min(DOG_PACE, 0.6 + gap * 2.2);
        const s = Math.min(gap, pace * dt);
        d.x += ((tx - d.x) / gap) * s;
        d.z += ((tz - d.z) / gap) * s;
        moved = s;
        d.heading += angleDelta(d.heading, Math.atan2(tx - d.x, tz - d.z)) * Math.min(1, dt * 8);
      } else if (face !== null) d.heading += angleDelta(d.heading, face) * Math.min(1, dt * 3);
      const settled = gap <= 0.12;
      const sitting = settled && want === 'sit';
      const lying = settled && (want === 'flop' || want === 'sleep');
      d.sit += ((sitting ? 1 : 0) - d.sit) * Math.min(1, dt * 5);
      d.lie += ((lying ? 1 : 0) - d.lie) * Math.min(1, dt * 3);
      d.gait += (moved / art.stride) * Math.PI * 2;
      if (moved > 0) busy = true;
      const y = groundY(mirror, d.x, d.z);
      p.set(d.x, y, d.z);
      if (p.distanceTo(camPos) > far) continue;
      // The body: a trot's bob, the rump down to sit (a pitch back about the hind hips), low to lie.
      const legLen = art.hips[0]![1];
      const bob = moved > 0 ? Math.abs(Math.sin(d.gait)) * 0.012 : 0;
      const sink = d.lie * legLen * 0.8;
      const pitch = -0.55 * d.sit;
      const roll = d.lie * (want === 'sleep' ? 0.35 : 0.18);
      e.set(0, d.heading, roll);
      q.setFromEuler(e);
      p.set(d.x, y + bob - sink, d.z);
      base.compose(p, q, one);
      const hind = art.hips[2]!;
      if (d.sit > 0.01) {
        e.set(pitch, 0, 0);
        q.setFromEuler(e);
        part.compose(p.set(0, hind[1], hind[2]), q, one);
        base.multiply(part).multiply(part.makeTranslation(0, -hind[1], -hind[2]));
      }
      pl.body.push(base);
      blobs?.push(d.x, y, d.z, art.shadow * 0.55, art.shadow, d.heading);
      // The head: level (raised against the sit), down asleep, a look about now and then.
      const [nx, ny, nz] = art.neck;
      const look = Math.sin(clock * 0.5 + d.seed) * (moved > 0 ? 0.15 : 0.45);
      const headPitch = -pitch * 0.8 + (want === 'sleep' ? 0.55 * d.lie : want === 'flop' ? 0.2 * d.lie : 0);
      e.set(headPitch, want === 'sleep' ? 0 : look, 0);
      q.setFromEuler(e);
      part.compose(p.set(nx, ny, nz), q, one);
      m.multiplyMatrices(base, part).multiply(part.makeTranslation(-nx, -ny, -nz));
      pl.head.push(m);
      // The tail: a quick wag on the move or sitting up, slow at rest, still asleep.
      const [tx0, ty0, tz0] = art.tailRoot;
      const wagRate = want === 'sleep' ? 0 : moved > 0 || d.sit > 0.5 ? 13 : 4;
      const wag = Math.sin(clock * wagRate + d.seed) * (want === 'sleep' ? 0 : 0.55);
      e.set(-0.5 + d.sit * 0.9 + d.lie * 0.4, wag, 0);
      q.setFromEuler(e);
      pl.tail.push(m.multiplyMatrices(base, part.compose(p.set(tx0, ty0, tz0), q, one)));
      // Legs: the diagonal pairs swing at a trot; front legs stay planted to sit; tucked away to lie.
      if (d.lie < 0.7 && p.setFromMatrixPosition(base).distanceTo(camPos) < far * 0.7) {
        art.hips.forEach(([hx, hy, hz], i) => {
          const diag = i === 0 || i === 3 ? 0 : Math.PI;
          const front = i < 2;
          let swing = moved > 0 ? Math.sin(d.gait + diag) * 0.6 : 0;
          if (front) swing += -pitch * d.sit;
          else swing += -1.1 * d.sit;
          e.set(swing, 0, 0);
          q.setFromEuler(e);
          part.compose(p.set(hx, hy, hz), q, one);
          pl.leg.push(m.multiplyMatrices(base, part));
        });
      }
    }
    for (const pl of pools.values()) {
      pl.body.finish();
      pl.head.finish();
      pl.leg.finish();
      pl.tail.finish();
    }
    blobs?.end();
    return busy || dogs.length > 0;
  }

  return {
    id: 'pets',
    motion: 'moving',
    counts,
    setNear(distance) {
      near = distance;
      ctx?.invalidate();
    },
    spots() {
      const out: Record<string, number[]> = {};
      const d = dogs.find((k) => k.placed);
      if (d) out.dog = [d.x, d.z, 0.5];
      return out;
    },
    init(c) {
      ctx = c;
      blobs = blobChannel(c, 'pets');
      dirty = true;
      const sounds: DogSound[] = [];
      const folk: number[] = [];
      offSpots = registerSoundSpots('pets', (q) => {
        sounds.length = 0;
        for (const d of dogs)
          if (d.placed)
            sounds.push({
              household: d.home.household,
              x: d.x,
              z: d.z,
              out: d.out,
              sinceOut: d.out ? clock - d.outAt : Infinity,
              mode: d.mode,
            });
        // The folk near the focus, once, so each dog looks over a short list.
        const frame = c.mirror.agents.latest;
        const reach = spotRange(16, q.distance) + GATE_REACH;
        folk.length = 0;
        for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
          const x = frame[o + 1]!;
          const z = frame[o + 2]!;
          if (Math.abs(x - q.x) <= reach && Math.abs(z - q.z) <= reach) folk.push(x, z);
        }
        return dogSoundSpots(
          sounds,
          c.env?.shown.hour ?? hourOfTick(c.mirror.tick.value),
          wetDamp(c.mirror.weather.value?.today),
          q,
          (x, z) => {
            for (let i = 0; i < folk.length; i += 2)
              if ((folk[i]! - x) ** 2 + (folk[i + 1]! - z) ** 2 < GATE_REACH * GATE_REACH) return true;
            return false;
          },
        );
      });
    },
    update(change) {
      if (change.full || change.buildings || change.residents) dirty = true;
    },
    frame(dt) {
      return draw(dt);
    },
    setAgents(a) {
      agents = a;
    },
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) {
        pl.body.dispose();
        pl.head.dispose();
        pl.leg.dispose();
        pl.tail.dispose();
      }
      pools.clear();
    },
  };
}
