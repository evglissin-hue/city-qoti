// Raise the frame, as it looks (docs/spec/23-two-at-the-table.md, 8). Where it is worked from (the frame on
// its bed, the sheer legs over it, the two haulers in front with the foreman between them), and how it moves:
// a rope goes tight the instant its hand pulls, the timber groans, and when both have pulled it comes up a
// notch as heavy things do, late, then all at once, past where it stops and back. A word missed and it slips
// one, with a thump. Pure sums over what the Mirror says and this screen's own hand; the layer draws it, the
// pose provider stands the people in it, the host hangs the camera and the sounds on it.
import {
  bentBed,
  bentGeometry,
  bentKind,
  bentOf,
  boughGeometry,
  mergeFlat,
  MOTION,
  shears,
  shearsGeometry,
  TASK,
  type Bent,
  type BentKind,
} from '@qoti/art';
import { FRAME, frameCalls } from '@qoti/content';
import { AgentAnim, type Duet, type Rot4 } from '@qoti/sim';
import { Matrix4, Vector3, type BufferGeometry } from 'three';
import type { StageShot } from '../../../input/camera';
import type { Mirror } from '../../../state/mirror';
import { levelY } from '../../coords';
import { drawDef } from '../../defs';
import { buildingMatrix, standLevel } from '../../kitGeometry';
import type { StagedPose } from '../../poses';
import { crowd, watcher } from '../crowd';
import { figureOf } from '../founders';
import { type Ground, shotOn, toward, toWorld } from '../ground';
import { mine } from '../mine';
import type { Player, Scene, StageNews } from '../scene';
import { type PlateSpot, seeOff, sidesOf } from '../seeOff';

/** What the sim keeps in the act's `data` (systems/duets/acts/frame.ts, FRAME_AT). */
export const FRAME_DATA = { call: 0, made: 1, next: 2, says: 3 } as const;

export interface FrameLayout extends Ground {
  kind: BentKind;
  bent: Bent;
  /** The haulers, left and right as they face the frame, and the foreman between. */
  haul: [[number, number], [number, number]];
  foreman: [number, number];
}

/** The ways a frame may go up on its site, in the building's own square: the feet's middle and the haulers' side. */
const WAYS: Record<BentKind, readonly (readonly [x: number, z: number, dx: number, dz: number])[]> = {
  posts: [
    [1, 0.5, 0, 1],
    [1, 0.5, 0, -1],
  ],
  mast: [
    [1, 1, 0, 1],
    [1, 1, 0, -1],
    [1, 1, 1, 0],
    [1, 1, -1, 0],
  ],
  truss: [
    [1.5, 2.62, 0, 1],
    [1.5, 0.38, 0, -1],
    [2.62, 1.5, 1, 0],
    [0.38, 1.5, -1, 0],
  ],
  barn: [
    [3.72, 1.35, 1, 0],
    [0.28, 1.35, -1, 0],
  ],
};

const p = new Vector3();
const q = new Vector3();

/** How much stands in the way of working from this side: walls on the ground people stand on, trees, water. */
function inTheWay(m: Mirror, id: number, x: number, z: number, dx: number, dz: number, w: number): number {
  let n = 0;
  for (let far = 0.6; far <= 4.4; far += 0.6)
    for (let side = -w; side <= w + 0.01; side += w / 2) {
      const tx = Math.floor(x + dx * far + dz * side);
      const tz = Math.floor(z + dz * far - dx * side);
      const who = m.occupant(tx, tz);
      if (who && who !== id) n += far < 2.6 ? 4 : 2;
      if (m.tree(tx, tz)) n += 1;
      if (m.water(tx, tz)) n += 2;
    }
  return n;
}

/** The layout for a site, or null while the Mirror has no such building. */
export function frameLayout(m: Mirror, subject: number): FrameLayout | null {
  const b = m.buildings.get(subject);
  const def = b && drawDef(b.def);
  if (!b || !def) return null;
  const kind = bentKind(b.def);
  const bent = bentOf(kind);
  const level = standLevel(m, b.def, b.x, b.z, b.rot);
  const place = buildingMatrix(b.def, b.x, b.z, b.rot as Rot4, level);
  let best: FrameLayout | null = null;
  let least = Infinity;
  for (const [x, z, dx, dz] of WAYS[kind]) {
    p.set(x, 0, z).applyMatrix4(place);
    q.set(dx, 0, dz).transformDirection(place);
    const blocked = inTheWay(m, b.id, p.x, p.z, q.x, q.z, 1.2);
    if (blocked >= least) continue;
    least = blocked;
    const out = kind === 'barn' ? 2.15 : 1.78;
    const wide = kind === 'barn' ? 0.72 : 0.6;
    best = {
      x: p.x,
      y: levelY(level),
      z: p.z,
      heading: Math.atan2(q.x, q.z),
      kind,
      bent,
      haul: [
        [-wide, out],
        [wide, out],
      ],
      foreman: [0, out - 0.62],
    };
  }
  return best;
}

/** What tells one frame's timber from another's. */
export const frameSeed = (l: FrameLayout): number => Math.round(l.x * 7 + l.z * 13) % 97;

/**
 * The frame between the acts, in the world, for the projects' layer to stand on the site: on its trestles
 * with the sheer legs over it while it waits for two of you, or up, with a bough on it, once it has been.
 */
export function frameAtRest(m: Mirror, subject: number, how: 'lying' | 'up'): BufferGeometry | null {
  const l = frameLayout(m, subject);
  if (!l) return null;
  const seed = frameSeed(l);
  const timber = bentGeometry(l.kind, seed);
  const parts = [timber];
  if (how === 'up') parts.push(boughGeometry(seed).translate(...l.bent.peak));
  else {
    timber.rotateX(leanAt(0));
    parts.push(bentBed(l.kind, seed), shearsGeometry(l.kind, seed));
  }
  const out = mergeFlat(parts);
  for (const g of parts) g.dispose();
  return out.applyMatrix4(new Matrix4().makeRotationY(l.heading).setPosition(l.x, l.y, l.z));
}

// --- How it moves -----------------------------------------------------------------------------------------

/** How far back it lies on its trestles (radians from upright), and how far each heave brings it. */
const LYING = (83 * Math.PI) / 180;
export const leanAt = (beat: number): number => -LYING * (1 - Math.min(1, beat / FRAME.heaves));

/** Everything about the frame that moves, stepped once a drawn frame. */
export interface FrameMotion {
  /** The frame's lean now (radians, less than nothing is back), and how fast it is going. */
  lean: number;
  speed: number;
  /** Where it is going, and in how many seconds it sets off (the rope has to come tight first). */
  to: number;
  wait: number;
  /** Each hand's haul: 0 reaching up the rope to 1 with it at the belt; and seconds since it pulled. */
  pull: [number, number];
  since: [number, number];
  /** How far up the foreman's arm is. */
  arm: number;
  /** Seconds since the frame last moved, whether both were dead on it then, and since it stood up for good (-1 before). */
  moved: number;
  landed: boolean;
  up: number;
  /** The last stroke seen, by its count, and the beats it left. */
  stroke: number;
  beat: number;
  key: string;
}

export function newFrameMotion(): FrameMotion {
  return {
    lean: leanAt(0),
    speed: 0,
    to: leanAt(0),
    wait: 0,
    pull: [0, 0],
    since: [9, 9],
    arm: 0,
    moved: 9,
    landed: false,
    up: -1,
    stroke: -1,
    beat: 0,
    key: '',
  };
}

/** Seconds between a rope coming tight and the timber deciding to move. */
const TIGHT = 0.13;
/** How long a pull is held before the hands go up the rope again. */
const HELD = 0.5;

/** The count the present call's first word was said on. */
export function callFrom(d: Duet): number {
  const { say } = frameCalls[d.data[FRAME_DATA.call]!] ?? frameCalls[0]!;
  return d.call - say[say.length - 1]![1];
}

/**
 * A step of `dt` seconds with the act's clock at `count`; what happened in it, for the sounds and the dust.
 * `d` is the act as the Mirror has it: under way, or as its last beat left it (`over`).
 */
export function stepFrame(m: FrameMotion, d: Duet, count: number, dt: number): StageNews[] {
  const news: StageNews[] = [];
  const key = `${d.tile}:${d.things.join()}`;
  if (m.key !== key) {
    // Just opened, or come back to in the middle: it stands where it stands.
    Object.assign(m, newFrameMotion(), { key, beat: d.beat, stroke: d.struck?.count ?? -1 });
    m.lean = m.to = leanAt(d.beat);
    if (d.beat >= d.beats && d.beats > 0) m.up = 9;
  }
  const s = d.struck;
  for (const i of [0, 1] as const) m.since[i] += dt;
  const haul = (i: 0 | 1): void => {
    // The same pull seen twice (one's own first here, then in the sim's word for it) is one pull.
    if (m.since[i] < 1.2) return;
    m.since[i] = 0;
    news.push({ what: 'pull', hand: i });
  };
  if (mine.hand !== null && mine.did && mine.did.call === d.data[FRAME_DATA.made] && d.call >= 0)
    haul(mine.hand);
  for (const i of [0, 1] as const) if (d.said[i]) haul(i);
  if (s && s.count !== m.stroke) {
    m.stroke = s.count;
    for (const i of [0, 1] as const) if (s.off[i] !== null) haul(i);
    if (d.beat > m.beat) {
      news.push({ what: s.why === 'true' ? 'true' : 'rise' });
      m.wait = Math.max(TIGHT - Math.min(m.since[0], m.since[1]), 0.02);
      m.moved = 0;
      if (d.beat >= d.beats) {
        m.up = 0;
        news.push({ what: 'up' });
      }
    } else if (s.why !== 'none') {
      news.push({ what: 'slip' });
      m.wait = 0.1;
      m.moved = 0;
    }
    m.landed = s.why === 'true' && d.beat > m.beat;
    m.beat = d.beat;
    m.to = leanAt(d.beat);
  }
  if (m.up >= 0) m.up += dt;
  m.moved += dt;

  // The hands: quick down the rope, slow up it again; a little slack taken up while a call is on.
  const calling = d.call >= 0 && count >= callFrom(d);
  for (const i of [0, 1] as const) {
    const held = m.since[i] < HELD || (d.call >= 0 && m.since[i] < 2 && d.said[i] !== null);
    const to = m.up > 0.6 ? 0.55 : held ? 1 : calling ? 0.16 : 0.03;
    m.pull[i] = toward(m.pull[i], to, held ? 0.055 : 0.2, dt);
  }
  // The foreman's arm goes up through the call and comes down with the word.
  const u = calling ? Math.min(1, (count - callFrom(d)) / Math.max(1, d.call - callFrom(d) - 2)) : 0;
  const down = d.call < 0 || count >= d.call - 0.6;
  m.arm = toward(m.arm, down ? 0 : 0.25 + 0.75 * u, down ? 0.05 : 0.14, dt);

  // The frame: a stiff spring with a good deal of weight on it; while one rope alone is tight it only leans.
  m.wait -= dt;
  if (m.wait <= 0) {
    const strain =
      m.up >= 0 || Math.min(m.pull[0], m.pull[1]) > 0.7 || m.moved < 1.5
        ? 0
        : Math.max(m.pull[0], m.pull[1]) * 0.02;
    const falling = m.to < m.lean - 0.01;
    const k = falling ? 95 : 62;
    const c = falling ? 7.5 : 7;
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.012) {
      const h = Math.min(0.012, left);
      m.speed += (k * (m.to + strain - m.lean) - c * m.speed) * h;
      m.lean += m.speed * h;
    }
    // It cannot go past upright: the sill and the stakes have it.
    if (m.lean > 0.035) {
      m.lean = 0.035;
      m.speed = -Math.abs(m.speed) * 0.3;
    }
  }
  return news;
}

// --- The camera --------------------------------------------------------------------------------------------

/**
 * Behind one's own shoulder, the frame ahead and the other hauler across: close while it lies on the ground,
 * drawing back and up with it. `hand` is whose shoulder (0 the left rope); nobody's stands in the middle.
 */
export function frameShot(l: FrameLayout, hand: 0 | 1 | null, beat: number): StageShot {
  const side = hand === 0 ? -1 : hand === 1 ? 1 : 0;
  const u = Math.min(1, beat / FRAME.heaves);
  const far = l.haul[0][1] + 2.35;
  const out = far + (Math.max(0, l.bent.h - 1) * 1.55 + 0.35) * u;
  return shotOn(
    l,
    [side * (1.28 + 0.1 * u), 0.98 + 0.16 * u, out],
    [-side * 0.12, 0.42 + (l.bent.h * 0.42 - 0.02) * u, 0.7],
    0.85,
  );
}

/** Everybody standing back to look at it. */
export function frameUpShot(l: FrameLayout, hand: 0 | 1 | null): StageShot {
  const side = hand === 1 ? 1 : -1;
  const out = l.haul[0][1] + 1.5 + l.bent.h * 1.55;
  return shotOn(l, [side * 0.75, 0.5, out], [0, l.bent.h * 0.56, 0], 1.5);
}

// --- The people ---------------------------------------------------------------------------------------------

/** Where people stand to watch a frame go up, in its own ground: two loose groups, clear of the ropes. */
function watchSpots(l: FrameLayout): (readonly [number, number])[] {
  const w = l.bent.w / 2;
  const out: [number, number][] = [];
  for (const [x, z] of [
    [0.75, 0.55],
    [0.62, 1.2],
    [1.12, 0.95],
    [1.05, 0.05],
    [1.55, 0.6],
    [1.4, 1.45],
  ] as const)
    for (const side of [1, -1]) out.push([side * (w + x), z]);
  return out;
}

function hauler(i: 0 | 1, l: FrameLayout, m: FrameMotion, now: number): StagedPose {
  const [hx, hz] = l.haul[i];
  const block = shears(l.kind).blocks[i];
  const [x, z] = toWorld(l, hx, hz);
  const heading = l.heading + Math.atan2(block[0] - hx, block[2] - hz);
  if (m.up > 1.5) return { x, z, heading, motion: m.up > 4.6 ? AgentAnim.idle : MOTION.waveStill, phase: 0 };
  // A breath in the arms while they wait for the word.
  const idle = m.pull[i] < 0.2 ? Math.sin(now * 2.1 + i * 2) * 0.012 : 0;
  return { x, z, heading, motion: MOTION.task, kind: TASK.haul, phase: Math.max(0, m.pull[i] + idle) };
}

function caller(l: FrameLayout, m: FrameMotion): StagedPose {
  const [x, z] = toWorld(l, ...l.foreman);
  if (m.up > 0.8) return { x, z, heading: l.heading + Math.PI, motion: MOTION.clap, phase: 0 };
  return { x, z, heading: l.heading, motion: MOTION.task, kind: TASK.call, phase: m.arm };
}

// --- All of it ----------------------------------------------------------------------------------------------

export class FrameScene implements Scene {
  readonly motion: FrameMotion;
  /** Seconds since the plate went up, and they set off for it. */
  private off: number;

  constructor(
    readonly ground: FrameLayout,
    readonly plate: PlateSpot | null = null,
    before: FrameScene | null = null,
  ) {
    this.motion = before?.motion ?? newFrameMotion();
    this.off = before?.off ?? 0;
  }

  step(d: Duet, count: number, dt: number): StageNews[] {
    if (this.plate) this.off += dt;
    return stepFrame(this.motion, d, count, dt);
  }

  shot(_d: Duet, hand: 0 | 1 | null): StageShot {
    const { motion: m, ground: l } = this;
    return m.up > 0.9 ? frameUpShot(l, hand) : frameShot(l, hand, m.beat);
  }

  people(mirror: Mirror, d: Duet): Player[] {
    const { ground: l, motion: m } = this;
    const out: Player[] = [];
    const { plate } = this;
    const stood = [at(hauler(0, l, m, 0)), at(hauler(1, l, m, 0))] as const;
    const sides = plate && sidesOf(plate, ...stood);
    for (const i of [0, 1] as const) {
      const id = figureOf(d, i);
      if (!id) continue;
      const pose = (now: number): StagedPose =>
        plate && sides ? seeOff(plate, stood[i], sides[i], this.off) : hauler(i, l, m, now);
      out.push({ id, ...stood[i], pose: (f) => pose(f.now) });
    }
    const foreman = d.things[0] ?? 0;
    if (foreman) out.push({ id: foreman, ...at(caller(l, m)), pose: () => caller(l, m) });
    // They clap one that landed, for a moment, and the last one for a good while.
    const claps = (own: number): boolean =>
      (m.up > 0.3 + own * 0.4 && m.up < 7 + own * 3) ||
      (m.landed && m.moved > 0.3 + own * 0.3 && m.moved < 1.5);
    const busy = new Set(out.map((p) => p.id));
    for (const w of crowd(mirror, l, watchSpots(l), [0, 0.3], busy)) out.push(watcher(w, claps));
    return out;
  }

  spots(): Record<string, readonly [number, number, number]> {
    const l = this.ground;
    const at = (x: number, y: number, z: number): [number, number, number] => {
      const [wx, wz] = toWorld(l, x, z);
      return [wx, l.y + y, wz];
    };
    // One's own plate hangs by one's own hands, on the side away from everybody.
    const side = mine.hand === 1 ? 1 : -1;
    const [hx, hz] = l.haul[mine.hand ?? 0];
    return {
      own: at(hx + side * 0.36, 0.4, hz),
      'hand-0': at(l.haul[0][0], 0.6, l.haul[0][1]),
      'hand-1': at(l.haul[1][0], 0.6, l.haul[1][1]),
    };
  }
}

const at = ({ x, z, heading }: StagedPose): { x: number; z: number; heading: number } => ({ x, z, heading });
