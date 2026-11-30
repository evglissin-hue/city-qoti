// P4G: where a resident at a live festival stands and how they move
// while the band plays. Client only and deterministic from the resident's id, the festival's site and
// the clock, so both seats see the same dance; the sim never hears of it (as the C4P motions).
// The agents layer asks `festivalPose` for each resident while a festival is live and plays the motion
// it names; the audio side sets the band's beat with `setFestivalBeat` (a steady 116 without sound).
// CLOCK: `nowSec` and `FestivalBeat.t0` are both seconds on the page's `performance.now() / 1000` clock
// (the audio engine converts the audio context's time, with its output latency, before calling
// `setFestivalBeat`; it passes null when the band stops).
// The dance: folk in two rings round the middle of the site (the maypole, the bonfire), stepping and
// turning in time with the beat, a few couples swinging, children hopping, others at the edge
// clapping, and three in the band on the stage at the north edge.
import type { FestivalView } from '@qoti/sim';
import { festivalSite, type FestivalSite } from './festivalSite';

/** The band's pulse: beats a minute and a downbeat's time on the same clock as `nowSec`. */
export interface FestivalBeat {
  bpm: number;
  t0: number;
}

let beat: FestivalBeat | null = null;

/** Set by the audio side while the festival band plays; null when it stops (the dance keeps a steady 116). */
export function setFestivalBeat(next: FestivalBeat | null): void {
  beat = next;
}

let finale = false;

/** Set by the fireworks while a show is up: the folk look up at it. */
export function setFestivalFinale(on: boolean): void {
  finale = on;
}

/** Whether the festival's fireworks are on (folk tip their heads back). */
export function festivalFinale(): boolean {
  return finale;
}

/** The band's beat, or null when no band is playing. */
export function festivalBeat(): FestivalBeat | null {
  return beat;
}

/** What a resident does at the festival: dance in a ring, clap at the edge, or play in the band. */
export type FestivalMotion = 'dance' | 'clap' | 'play';

export interface FestivalPose {
  /** Where they stand, in tiles (world x and z). */
  x: number;
  z: number;
  /** Facing, radians, as the agents layer's heading. */
  heading: number;
  motion: FestivalMotion;
  /** Where in the motion's cycle they are, 0 to 1 (a step, a clap, a bow). */
  phase: number;
  /** A small hop or lift off the ground, in tiles. */
  lift: number;
  /** For `play`: which instrument (0 fiddle, 1 accordion, 2 drum). */
  instrument?: number;
}

const TAU = Math.PI * 2;
/** The beat when the band is not playing: a steady jig. */
const STEADY: FestivalBeat = { bpm: 116, t0: 0 };

const frac = (v: number): number => v - Math.floor(v);
/** A stable pseudo-random number in [0, 1) from an id and a salt. */
function hash(id: number, salt: number): number {
  let h = Math.imul(id + 1, 374761393) ^ Math.imul(salt + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Beats since the band's downbeat (a bar is two beats). */
export function beatsAt(nowSec: number): number {
  const b = beat ?? STEADY;
  return ((nowSec - b.t0) * b.bpm) / 60;
}

let forceAll = false;

/** Debug only: every resident takes the dance's pose wherever they stand (for screenshots). */
export function setFestivalForce(on: boolean): void {
  forceAll = on;
}

let southSide = false;

/**
 * Which edge the band's stage is on: the north one, or the south one when a stage the players
 * placed already stands at the north (the layer decides; the dance reads it).
 */
export function setBandSouth(on: boolean): void {
  southSide = on;
}

/**
 * P4 (the master's chair): what the festival layer found on the site's open ground (`festivalGround.ts`):
 * where the stage stands (null: no room for one, the band stands at the ring's edge), the ring's
 * middle, how far the ground stays open round it, and a test for a tile a dancer may stand on.
 * Unset, the dance uses the site's own geometry (as before).
 */
export interface FestivalGround {
  stage: { x: number; z: number } | null;
  centre: { x: number; z: number };
  radius: number;
  open: (x: number, z: number) => boolean;
}

let ground: FestivalGround | null = null;

/** Set by the festival layer each time it dresses a site; null when no festival is up. */
export function setFestivalGround(next: FestivalGround | null): void {
  ground = next;
}

/** Whether the band has a stage (the layer found room for one, or the site's own geometry has it). */
export function hasStage(): boolean {
  return !ground || ground.stage !== null;
}

/** Where the band stands and faces: three spots along the stage, or at the ring's edge with none. */
export function bandSpots(site: FestivalSite): { x: number; z: number; heading: number }[] {
  const centre = ringCentre(site);
  if (ground && !ground.stage) {
    // No stage: the three stand together on the ring's north side, facing in.
    const r = Math.max(0.9, Math.min(1.4, ground.radius * 0.9));
    return [-0.5, 0, 0.5].map((a) => {
      const x = centre.x + Math.sin(Math.PI + a) * r;
      const z = centre.z + Math.cos(Math.PI + a) * r;
      return { x, z, heading: Math.atan2(centre.x - x, centre.z - z) };
    });
  }
  const at = stageAt(site);
  // Facing the middle: south (+z) from a stage north of it, north (heading pi) from one south of it.
  const heading = ground ? (at.z <= centre.z ? 0 : Math.PI) : southSide ? Math.PI : 0;
  return [-0.8, 0, 0.8].map((dx) => ({ x: at.x + dx, z: at.z, heading }));
}

/** Where the stage stands: the open spot the layer found, else the site's north (or south) edge. */
export function stageAt(site: FestivalSite): { x: number; z: number } {
  if (ground?.stage) return ground.stage;
  return { x: site.x, z: southSide ? site.rect[3] - 0.3 : site.rect[1] + 1.3 };
}

/** Whether the stage is on the south edge (the stage geometry turns about to face the ring). */
export function bandOnSouth(): boolean {
  if (ground?.stage) return ground.stage.z > ground.centre.z;
  return southSide;
}

/** The maypole, bonfire or whatever the ring dances round: the site's middle, or the open ground's. */
export function ringCentre(site: FestivalSite): { x: number; z: number } {
  return ground?.centre ?? { x: site.x, z: site.z + 0.6 };
}

// Who is at the site, as the last frame saw it, so the band (the three lowest by a hash of their id)
// and the couples (an id and its neighbor) are picked from those present, not from the whole town.
let frameNow = -1;
let present = new Set<number>();
let seen = new Set<number>();
let band: number[] = [];

function roster(id: number, nowSec: number): void {
  if (nowSec !== frameNow) {
    // A new frame: last frame's roster is the one to rank.
    if (nowSec - frameNow > 0.0005) {
      present = seen;
      seen = new Set();
      band = [...present].sort((a, b) => hash(a, 1) - hash(b, 1) || a - b).slice(0, 3);
    }
    frameNow = nowSec;
  }
  seen.add(id);
}

/** Forgets who was there (a new festival, or the tests). */
export function resetFestivalDance(): void {
  frameNow = -1;
  present = new Set();
  seen = new Set();
  band = [];
}

/**
 * The pose for resident `id` standing at (x, z) at `nowSec` (seconds on the page's clock, as the
 * band's beat is set), or null when they are not at a live festival's site (they then walk, sit and
 * talk as usual). Deterministic from the id and the clock; nothing in the sim moves.
 */
export function festivalPose(
  id: number,
  x: number,
  z: number,
  nowSec: number,
  festival: FestivalView | null,
): FestivalPose | null {
  const pose = rawPose(id, x, z, nowSec, festival);
  // P4: never into a building, the river or a tile the layer kept clear: a resident whose spot is not
  // open ground keeps to their own walk.
  if (pose && ground && !ground.open(pose.x, pose.z)) return null;
  return pose;
}

function rawPose(
  id: number,
  x: number,
  z: number,
  nowSec: number,
  festival: FestivalView | null,
): FestivalPose | null {
  if (!festival?.live) return null;
  const site = festivalSite(festival);
  if (!site) return null;
  const [x0, z0, x1, z1] = site.rect;
  if (!forceAll && (x < x0 - 0.5 || x > x1 + 1.5 || z < z0 - 0.5 || z > z1 + 1.5)) return null;
  roster(id, nowSec);
  const beats = beatsAt(nowSec);
  const step = frac(beats);
  const centre = ringCentre(site);
  // P4: the rings keep to the open ground round the middle (a built-up site leaves less room).
  const reach = Math.min(Math.max(2, site.radius - 1), ground ? Math.max(1, ground.radius) : Infinity);

  // The band.
  const slot = band.indexOf(id);
  if (slot >= 0) {
    const spot = bandSpots(site)[slot]!;
    return {
      x: spot.x,
      z: spot.z,
      heading: spot.heading,
      motion: 'play',
      phase: frac(beats / 2),
      lift: 0,
      instrument: slot,
    };
  }

  const role = hash(id, 2);
  // Folk at the edge clap: they stand where they are, turned to the ring, clapping each beat.
  if (role < 0.28) {
    const a = hash(id, 3) * TAU;
    const r = reach * 0.95;
    const ex = clampTo(centre.x + Math.sin(a) * r, site);
    const ez = Math.max(centre.z - r * 0.2, clampZ(centre.z + Math.cos(a) * r, site));
    return {
      x: ex,
      z: ez,
      heading: Math.atan2(centre.x - ex, centre.z - ez),
      motion: 'clap',
      phase: step,
      lift: 0,
    };
  }

  // A couple: an even id and the next one, both here, swing arm in arm about a point on the outer ring.
  const mate = id % 2 === 0 ? id + 1 : id - 1;
  if (hash(id & ~1, 4) < 0.3 && present.has(mate)) {
    const base = hash(id & ~1, 5) * TAU;
    const turn = base + (beats / 16) * TAU * 0.5;
    const cx = centre.x + Math.sin(turn) * reach * 0.62;
    const cz = centre.z + Math.cos(turn) * reach * 0.62;
    const spin = (beats / 2) * TAU + (id % 2 === 0 ? 0 : Math.PI);
    return {
      x: cx + Math.sin(spin) * 0.32,
      z: cz + Math.cos(spin) * 0.32,
      heading: spin + Math.PI / 2,
      motion: 'dance',
      phase: step,
      lift: 0.03 * Math.sin(Math.PI * step),
    };
  }

  // The rings: the outer one turns one way and the inner the other, a full circle in eight bars,
  // each dancer in a slot spread by their id, a hop and a skip on every beat.
  const outer = role < 0.64;
  const radius = outer ? reach * 0.78 : reach * 0.45;
  const dir = outer ? 1 : -1;
  const angle = frac(id * 0.6180339887) * TAU + dir * (beats / 16) * TAU;
  const px = centre.x + Math.sin(angle) * radius;
  const pz = centre.z + Math.cos(angle) * radius;
  // Facing along the way round (the tangent), turning on the off-beat as a dancer does.
  const heading = angle + (dir > 0 ? Math.PI / 2 : -Math.PI / 2) + 0.35 * Math.sin(beats * Math.PI);
  const kid = hash(id, 6) < 0.18;
  return {
    x: px,
    z: pz,
    heading,
    motion: 'dance',
    phase: step,
    lift: (kid ? 0.09 : 0.05) * Math.sin(Math.PI * step),
  };
}

const clampTo = (v: number, s: FestivalSite): number =>
  Math.min(s.rect[2] + 0.5, Math.max(s.rect[0] + 0.5, v));
const clampZ = (v: number, s: FestivalSite): number =>
  Math.min(s.rect[3] + 0.5, Math.max(s.rect[1] + 0.5, v));
