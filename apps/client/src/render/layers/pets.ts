// Dogs (docs/spec/17-presentation.md, A living village). About one household in three keeps a
// dog, its breed and coat seeded by the household, so both players see the same dogs. When one of
// the family is out (`agentsLayer().positionOf`), the dog trots at their side and sits when they
// stop; when the family is all indoors it is at home by the door: waiting there in the morning and
// at dusk, flopped in the sun on a fine day, asleep on the step at night, and indoors in the rain.
// Looks only: the sim never hears of the dogs. The parts of kits/dogs.ts `dogArt` on the shared
// gait's bones (dogMotion.ts): a walk, a trot and (catching up) a gallop, sitting, lying, curled up
// asleep, a stretch and a shake getting up from a long lie, a scratch, a sniff, the head on its owner.
import {
  blendQuadPose,
  catNear,
  DOG_VARIANTS,
  dogArt,
  dogGait,
  dogGaitFor,
  dogLookFor,
  dogRest,
  dogScale,
  dogShake,
  dogStretch,
  newDogLook,
  newDogMatrices,
  newQuadPose,
  poseDog,
  type DogArt,
  type DogGait,
  type DogRest,
} from '@qoti/art';
import { AGENT_STRIDE, TICKS_PER_DAY } from '@qoti/sim';
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { hash2 } from '../coords';
import { homeDoors, hourOfTick, standable, type HomeDoor } from '../doingPoses';
import { spotRange, wetDamp } from '../../audio/street';
import { FramePool } from '../pool';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { animalNear } from './animals';
import { groundY } from '../surface';
import { catWeather, sunnyCats, type SunnyCat } from '../sunnySpots';
import type { AgentsLayer } from './agents';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/** The share of households that keep a dog. */
export const DOG_SHARE = 0.32;
/** A dog's top speed (tiles a second), catching up; it ambles when close. */
const DOG_PACE = 3;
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

/** What a dog is doing, as its sound hears it. */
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

/** A dog barks at someone passing within this many tiles of it at its door. */
export const GATE_REACH = 2;
/** A greeting's bark is due for this long after the dog goes out to its family. */
export const GREET_WINDOW = 4;

/**
 * The dogs' sound spots (docs/build/cycle-p7a-world-sounds.md): a bark or two as a dog goes out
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
  /** Out with its family now, the clock it went out at, and how it keeps the step. */
  out: boolean;
  outAt: number;
  mode: DogMode | 'indoor';
  variant: number;
  members: number[];
  x: number;
  z: number;
  heading: number;
  /** The gait's phase (cycles), its speed (tiles a second, eased), the gait and the one it changed from. */
  phase: number;
  speed: number;
  gait: DogGait;
  was: DogGait;
  /** How far the change of gait has come (0 to 1), and how much it is moving at all (eased, 0 to 1). */
  shift: number;
  move: number;
  /** Sitting, lying (eased, 0 to 1 each) and the last owner's position (for their heading). */
  sit: number;
  lie: number;
  ox: number;
  oz: number;
  oh: number;
  /** The head's turn toward its owner and the ears' prick (eased); an act under way, its start, the next one due. */
  look: number;
  ears: number;
  act: DogAct | null;
  actAt: number;
  nextAct: number;
  /** When it lay down (the clock, or -1 when up), so a long lie ends in a stretch and a shake. */
  lay: number;
  seed: number;
  /** The way it faced when it began to turn round. */
  from: number;
  /** Placed yet (the first frame snaps it to where it should be). */
  placed: boolean;
}

/** The short acts a dog does: stretch and shake on getting up, scratch sitting, sniff on the move, round three times before it lies down. */
type DogAct = 'stretch' | 'shake' | 'scratch' | 'sniff' | 'turn';
const ACT_LEN: Record<DogAct, number> = { stretch: 1.6, shake: 1.1, scratch: 1.8, sniff: 2.6, turn: 4.2 };

/**
 * Round three times on the spot, `u` of the way through: how far it has turned (radians) and how far it stands off
 * the middle of its bed (tiles). It ends as it began, facing the way it did.
 */
export function dogTurns(u: number): { turned: number; off: number } {
  const k = Math.min(1, Math.max(0, u));
  return { turned: 3 * Math.PI * 2 * k * k * (3 - 2 * k), off: 0.055 * Math.sin(k * Math.PI) };
}
/** The jointed legs within this share of the dogs' distance, the one-piece legs within the next. */
const JOINTED = 0.5;
const LEGGED = 0.75;
/** A dog lain down this long (seconds) stretches and shakes as it gets up. */
const LONG_LIE = 6;
/**
 * The top cadence of each gait (cycles a second). The folk walk a tile a second, a run for a
 * dog's legs; past this the stride lengthens on the ground rather than the legs going faster, so a
 * dog keeping up never scurries.
 */
const CADENCE: Record<DogGait, number> = { walk: 1.9, trot: 2.6, gallop: 2.9 };

function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Somebody a household's dog has fallen in with, and where it is to keep: null while it has not. */
export interface DogCompany {
  dogWith(household: number): { x: number; z: number; heading: number; walking: boolean } | null;
}

export interface PetsLayer extends RenderLayer {
  /** Where the folk are drawn: the agents layer, for whom a dog walks with. */
  setAgents(agents: AgentsLayer | null): void;
  /** Who is out on the evening walk: a dog may go along with them for a while (render/strollCompany.ts). */
  setWalkers(walkers: DogCompany | null): void;
  /** Dogs kept and dogs out with someone (debug and tests). */
  readonly counts: { dogs: number; out: number };
  /** Dogs within this many tiles are drawn in the near make; 0 turns it off. */
  setNear(distance: number): void;
  /** Where a dog is right now, [x, z, yaw] (debug shots). */
  spots(): Record<string, number[]>;
}

export function petsLayer(): PetsLayer {
  let ctx: LayerContext | null = null;
  let agents: AgentsLayer | null = null;
  let walkers: DogCompany | null = null;
  let blobs: BlobChannel | null = null;
  let dogs: Dog[] = [];
  let dirty = true;
  let revision = -1;
  let clock = 0;
  const counts = { dogs: 0, out: 0 };
  let near = 0;
  let offSpots: (() => void) | null = null;
  /** A dog's pools at a make: one per part; the far make's uppers share one pool (one geometry), and only it has the one-piece legs. */
  interface DogPools {
    art: DogArt;
    body: FramePool;
    head: FramePool;
    ears: FramePool | null;
    tail: FramePool;
    upperFore: FramePool;
    upperHind: FramePool;
    lower: FramePool;
    whole: FramePool | null;
  }
  const pools = new Map<number, DogPools>();
  const catPools = new Map<number, FramePool>();
  let cats: SunnyCat[] = [];
  let catKey = '';
  const base = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const size = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);
  const camPos = new Vector3();
  const along = new Vector3();
  const pose = newQuadPose();
  const other = newQuadPose();
  const still = newQuadPose();
  const lain = newQuadPose();
  const look = newDogLook();
  const mats = newDogMatrices();

  function poolsFor(variant: number, close = false): DogPools | null {
    const key = variant + (close ? 1000 : 0);
    let pl = pools.get(key);
    if (!pl && ctx) {
      const c = ctx;
      const art = dogArt(variant, close ? 'near' : 'far');
      const made = (g: BufferGeometry): FramePool =>
        new FramePool(c.scene, g.clone(), c.figures ?? c.material);
      const limbs = art.quad.limbs;
      const upperFore = made(limbs.upperFore);
      pl = {
        art,
        body: made(art.body),
        head: made(art.head),
        ears: art.ears ? made(art.ears) : null,
        tail: made(art.tail),
        upperFore,
        upperHind: limbs.upperHind === limbs.upperFore ? upperFore : made(limbs.upperHind),
        lower: made(limbs.lower),
        whole: close ? null : made(limbs.whole),
      };
      pools.set(key, pl);
    }
    return pl ?? null;
  }

  function each(pl: DogPools, f: (p: FramePool) => void): void {
    f(pl.body);
    f(pl.head);
    if (pl.ears) f(pl.ears);
    f(pl.tail);
    f(pl.upperFore);
    if (pl.upperHind !== pl.upperFore) f(pl.upperHind);
    f(pl.lower);
    if (pl.whole) f(pl.whole);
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
        phase: 0,
        speed: 0,
        gait: 'walk',
        was: 'walk',
        shift: 1,
        move: 0,
        sit: 0,
        lie: 0,
        ox: 0,
        oz: 0,
        oh: 0,
        look: 0,
        ears: 0,
        act: null,
        actAt: 0,
        nextAct: 4 + hash2(home.household, 17, 5) * 12,
        lay: -1,
        from: 0,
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
    for (const pl of pools.values()) each(pl, (f) => f.begin());
    blobs?.begin();
    const tick = mirror.tick.value;
    const hour = ctx.env ? ctx.env.shown.hour : hourOfTick(tick);
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    // Dogs are small: drawn out to 30 tiles (or the detail distance, if nearer), legs nearer still.
    const far = Math.min(30, (ctx.env?.detailDistance ?? 80) * 1.2);
    counts.out = 0;
    let busy = false;
    for (const d of dogs) {
      const led = walkers?.dogWith(d.home.household) ?? null;
      const owner = led ? along.set(led.x, 0, led.z) : ownerOut(d);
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
        if (led) d.oh = led.heading;
        else if (mv > 0.004) d.oh = Math.atan2(owner.x - d.ox, owner.z - d.oz);
        const walking = led ? led.walking : mv > 0.004 && mv < 1;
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
            d.lay = -1;
            d.act = null;
            continue;
          }
        } else {
          tx = at.x;
          tz = at.z;
          want = at.mode;
          face = at.heading;
        }
      }
      const fresh = !d.placed;
      if (fresh) {
        d.placed = true;
        d.x = tx;
        d.z = tz;
        d.heading = face ?? d.heading;
      }
      // The near make inside its distance.
      const close = animalNear(d.x - camPos.x, d.z - camPos.z, camPos.y, near);
      const pl = poolsFor(d.variant, close);
      const art = pl?.art;
      if (!pl || !art) continue;
      const legs = art.quad.legs;
      const gap = Math.hypot(tx - d.x, tz - d.z);
      // Getting up from a long lie: a stretch, then a shake, before it goes anywhere.
      const lying = gap <= 0.12 && (want === 'flop' || want === 'sleep');
      if (lying && d.lay < 0) {
        d.lay = clock;
        // Round three times first, as dogs have done since there was long grass to press down.
        if (!fresh) {
          d.act = 'turn';
          d.actAt = clock;
          d.from = d.heading;
        }
      }
      if (!lying && d.act === 'turn') d.act = null;
      if (!lying && d.lay >= 0) {
        if (clock - d.lay >= LONG_LIE && d.lie > 0.5) {
          d.act = 'stretch';
          d.actAt = clock;
        }
        d.lay = -1;
      }
      if (d.act && clock - d.actAt >= ACT_LEN[d.act]) {
        if (d.act === 'stretch') {
          d.act = 'shake';
          d.actAt = clock;
        } else {
          d.act = null;
          d.nextAct = clock + 6 + hash2(d.home.household, Math.floor(clock), 3) * 14;
        }
      }
      const held = d.act === 'stretch' || d.act === 'shake';
      const turning = d.act === 'turn';
      // Toward the spot (faster when far behind), then settle into the pose.
      let moved = 0;
      if (turning) {
        const { turned, off } = dogTurns((clock - d.actAt) / ACT_LEN.turn);
        d.heading = d.from + turned;
        const [x, z] = [tx - Math.cos(d.heading) * off, tz + Math.sin(d.heading) * off];
        moved = Math.hypot(x - d.x, z - d.z);
        d.x = x;
        d.z = z;
      } else if (gap > 0.05 && !held) {
        const pace = Math.min(DOG_PACE, 0.5 + gap * 2.2);
        const s = Math.min(gap, pace * dt);
        d.x += ((tx - d.x) / gap) * s;
        d.z += ((tz - d.z) / gap) * s;
        moved = s;
        d.heading += angleDelta(d.heading, Math.atan2(tx - d.x, tz - d.z)) * Math.min(1, dt * 8);
      } else if (face !== null && !held) d.heading += angleDelta(d.heading, face) * Math.min(1, dt * 3);
      const settled = gap <= 0.12;
      const sitting = settled && want === 'sit';
      d.sit += ((sitting && !held ? 1 : 0) - d.sit) * Math.min(1, dt * 5);
      d.lie += ((lying && !turning ? 1 : 0) - d.lie) * Math.min(1, dt * 2.5);
      // The speed and the gait: eased, and a change of gait blended over a moment.
      d.speed += ((dt > 0 ? moved / dt : 0) - d.speed) * Math.min(1, dt * 6);
      d.move += ((moved > 0 ? 1 : 0) - d.move) * Math.min(1, dt * 6);
      // The gait in the dog's own size: a trot at heel, a gallop to catch up or when the trot's
      // cadence is spent, the stride outrunning the feet only past the gallop's.
      const k = dogScale(d.variant);
      const g = dogGaitFor(legs, d.speed / k, CADENCE, gap > 0.8 ? 'gallop' : 'trot');
      if (g.gait !== d.gait) {
        d.was = d.gait;
        d.gait = g.gait;
        d.shift = 0;
      }
      d.shift = Math.min(1, d.shift + dt * 3);
      d.phase = (d.phase + g.rate * dt) % 1;
      if (moved > 0) busy = true;
      // Acts now and then: a scratch sitting, a sniff along the ground at a walk.
      if (!d.act && clock >= d.nextAct) {
        if (d.sit > 0.9) d.act = 'scratch';
        else if (d.move > 0.5 && d.gait === 'walk') d.act = 'sniff';
        if (d.act) d.actAt = clock;
        else d.nextAct = clock + 2;
      }
      if (d.act === 'scratch' && d.sit < 0.5) d.act = null;
      if (d.act === 'sniff' && d.gait !== 'walk') d.act = null;
      const y = groundY(mirror, d.x, d.z);
      p.set(d.x, y, d.z);
      const dist = p.distanceTo(camPos);
      if (dist > far) continue;
      // The pose: the gait (and the one it is leaving), blended with the pose at rest.
      const t = clock - d.actAt;
      const actK = d.act ? Math.min(1, t / ACT_LEN[d.act]) : 0;
      dogGait(legs, d.gait, d.phase, g.stride, pose);
      if (d.shift < 1) blendQuadPose(dogGait(legs, d.was, d.phase, g.stride, other), pose, d.shift, pose);
      const lie: DogRest = want === 'sleep' ? 'curl' : hash2(d.home.household, 23, 1) < 0.5 ? 'flop' : 'down';
      const breath = clock * (want === 'sleep' ? 0.22 : 0.4);
      if (d.act === 'stretch') dogStretch(legs, actK, still);
      else if (d.act === 'shake') dogShake(legs, actK, still);
      else {
        dogRest(legs, 'stand', breath, still);
        if (d.sit > 0.01)
          blendQuadPose(
            still,
            dogRest(legs, d.act === 'scratch' ? 'scratch' : 'sit', t * 0.6, other),
            d.sit,
            still,
          );
        if (d.lie > 0.01) blendQuadPose(still, dogRest(legs, lie, breath, lain), d.lie, still);
      }
      blendQuadPose(still, pose, held ? 0 : d.move, pose);
      // The look: the motion's own, the head turned on its owner, the ears up when it is watching.
      const motion = held
        ? d.act!
        : d.move > 0.5
          ? d.act === 'sniff' || turning
            ? 'sniff'
            : d.gait
          : d.lie > 0.5
            ? lie
            : d.sit > 0.5
              ? d.act === 'scratch'
                ? 'scratch'
                : 'sit'
              : 'stand';
      dogLookFor(motion, held ? actK : d.move > 0.5 ? d.phase : clock * (d.sit > 0.5 ? 2.2 : 0.8), look);
      const watching = owner !== null && motion !== 'sniff' && motion !== 'scratch' && !held;
      const turn = watching ? angleDelta(d.heading, Math.atan2(owner.x - d.x, owner.z - d.z)) : 0;
      d.look += (Math.max(-0.9, Math.min(0.9, turn)) - d.look) * Math.min(1, dt * 4);
      const prick = watching && (clock - d.outAt < 3 || d.sit > 0.5) ? 1 : 0;
      d.ears += (prick - d.ears) * Math.min(1, dt * 5);
      look.headYaw += d.look * (1 - d.lie);
      look.ears += 0.6 * d.ears;
      q.setFromAxisAngle(up, d.heading);
      base.compose(p, q, size.setScalar(k));
      poseDog(art, pose, look, base, mats);
      pl.body.push(mats.body);
      pl.head.push(mats.head);
      pl.ears?.push(mats.ears);
      pl.tail.push(mats.tail);
      blobs?.push(d.x, y, d.z, art.shadow * 0.55 * k, art.shadow * k, d.heading);
      // The legs: on their bones near, one piece each a little further, none beyond.
      if (close || dist < far * JOINTED)
        for (let i = 0; i < 4; i++) {
          (i < 2 ? pl.upperFore : pl.upperHind).push(mats.upper[i]!);
          pl.lower.push(mats.lower[i]!);
        }
      else if (pl.whole && dist < far * LEGGED && d.lie < 0.5)
        for (let i = 0; i < 4; i++) pl.whole.push(mats.whole[i]!);
    }
    drawCats(tick);
    for (const pl of pools.values()) each(pl, (f) => f.finish());
    blobs?.end();
    return busy || dogs.length > 0 || cats.length > 0;
  }

  /** The cats on their walls and roofs: asleep but for a breath, and gone when the sun is. */
  function drawCats(tick: number): void {
    const env = ctx?.env;
    if (!ctx || !env) return;
    const { season, day, hour } = env.shown;
    const out =
      env.critters !== 'none' &&
      catWeather(season, day, hour, env.wet.value < 0.2 && env.overcast.value < 0.6);
    const key = out
      ? `${Math.floor(env.focus.x / 6)}|${Math.floor(env.focus.z / 6)}|${season}|${day}|${revision}`
      : '';
    if (key !== catKey) {
      catKey = key;
      cats = out
        ? sunnyCats(
            ctx.mirror,
            env.focus.x,
            env.focus.z,
            Math.floor(tick / TICKS_PER_DAY),
            env.critters === 'all' ? 3 : 2,
          )
        : [];
    }
    for (const pool of catPools.values()) pool.begin();
    for (const c of cats) {
      let pool = catPools.get(c.seed);
      if (!pool) {
        pool = new FramePool(ctx.scene, catNear(c.seed), ctx.figures ?? ctx.material, 2);
        catPools.set(c.seed, pool);
      }
      q.setFromAxisAngle(up, c.heading);
      p.set(c.x, c.y - 0.003, c.z);
      const breath = env.motion ? 1 + 0.014 * Math.sin(clock * 1.7 + c.seed) : 1;
      pool.push(base.compose(p, q, size.set(1.15 * breath, 1.15 * (2 - breath), 1.15)));
    }
    for (const pool of catPools.values()) pool.finish();
  }

  return {
    id: 'pets',
    motion: 'moving',
    town: true,
    counts,
    setNear(distance) {
      near = distance;
      ctx?.invalidate();
    },
    spots() {
      const out: Record<string, number[]> = {};
      const d = dogs.find((k) => k.placed);
      if (d) out.dog = [d.x, d.z, 0.5];
      // A dog out at heel with one of its family, and one keeping its step at home.
      const heel = dogs.find((k) => k.placed && k.out);
      if (heel) out.dogHeel = [heel.x, heel.z, heel.heading];
      const step = dogs.find((k) => k.placed && !k.out && k.mode !== 'indoor');
      if (step) out.dogHome = [step.x, step.z, step.heading];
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
        const frame = c.mirror.folk;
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
    setWalkers(w) {
      walkers = w;
    },
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) each(pl, (f) => f.dispose());
      for (const pool of catPools.values()) pool.dispose();
      pools.clear();
    },
  };
}
