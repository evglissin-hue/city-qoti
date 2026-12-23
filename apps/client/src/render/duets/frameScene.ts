// Raise the frame, as it looks (docs/spec/23-two-at-the-table.md, 8). Where it is worked from (the frame on
// its bed, the sheer legs over it, the two haulers in front with the foreman between them), and how it moves:
// a rope goes tight the instant its hand pulls, the timber groans, and when both have pulled it comes up a
// notch as heavy things do, late, then all at once, past where it stops and back. A word missed and it slips
// one, with a thump. Pure sums over what the Mirror says and this screen's own hand; the layer draws it, the
// pose provider stands the people in it, the host hangs the camera and the sounds on it.
import { bentKind, bentOf, shears, type Bent, type BentKind } from '@qoti/art';
import type { Duet, Rot4 } from '@qoti/sim';
import { FRAME, frameCalls } from '@qoti/content';
import { Vector3 } from 'three';
import type { StageShot } from '../../input/camera';
import type { Mirror } from '../../state/mirror';
import { drawDef } from '../defs';
import { buildingMatrix, standLevel } from '../kitGeometry';
import { levelY } from '../coords';
import { mine } from './mine';

/** What the sim keeps in the act's `data` (systems/duets/acts/frame.ts, FRAME_AT). */
export const FRAME_DATA = { call: 0, made: 1, next: 2, says: 3 } as const;

/** Where the act is worked: its middle (the feet of the frame), the way the haulers' side lies, its height. */
export interface Ground {
  x: number;
  y: number;
  z: number;
  /** Radians about y: the haulers stand along (sin, cos) of it. */
  heading: number;
}

export interface FrameLayout extends Ground {
  kind: BentKind;
  bent: Bent;
  /** The haulers, left and right as they face the frame, and the foreman between. */
  haul: [[number, number], [number, number]];
  foreman: [number, number];
}

/** A point of the act's own ground (x right as the haulers face it, z toward them) in the world. */
export function toWorld(g: Ground, x: number, z: number): [number, number] {
  const c = Math.cos(g.heading);
  const s = Math.sin(g.heading);
  return [g.x + x * c + z * s, g.z - x * s + z * c];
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

// --- How it moves -----------------------------------------------------------------------------------------

/** How far back it lies on its trestles (radians from upright), and how far each heave brings it. */
const LYING = (83 * Math.PI) / 180;
export const leanAt = (beat: number): number => -LYING * (1 - Math.min(1, beat / FRAME.heaves));

export type FrameNews = 'pull' | 'rise' | 'true' | 'slip' | 'up';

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
  /** Seconds since the frame last moved, and since it stood up for good (-1 before). */
  moved: number;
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

const toward = (v: number, to: number, tau: number, dt: number): number =>
  to + (v - to) * Math.exp(-dt / Math.max(0.001, tau));

/** The count the present call's first word was said on. */
export function callFrom(d: Duet): number {
  const { say } = frameCalls[d.data[FRAME_DATA.call]!] ?? frameCalls[0]!;
  return d.call - say[say.length - 1]![1];
}

/**
 * A step of `dt` seconds with the act's clock at `count`; what happened in it, for the sounds and the dust.
 * `d` is the act as the Mirror has it: under way, or as its last beat left it (`over`).
 */
export function stepFrame(m: FrameMotion, d: Duet, count: number, dt: number): FrameNews[] {
  const news: FrameNews[] = [];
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
    news.push('pull');
  };
  if (mine.hand !== null && mine.did && mine.did.call === d.data[FRAME_DATA.made] && d.call >= 0)
    haul(mine.hand);
  for (const i of [0, 1] as const) if (d.said[i]) haul(i);
  if (s && s.count !== m.stroke) {
    m.stroke = s.count;
    for (const i of [0, 1] as const) if (s.off[i] !== null) haul(i);
    if (d.beat > m.beat) {
      news.push(s.why === 'true' ? 'true' : 'rise');
      m.wait = Math.max(TIGHT - Math.min(m.since[0], m.since[1]), 0.02);
      m.moved = 0;
      if (d.beat >= d.beats) {
        m.up = 0;
        news.push('up');
      }
    } else if (s.why !== 'none') {
      news.push('slip');
      m.wait = 0.1;
      m.moved = 0;
    }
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
      Math.min(m.pull[0], m.pull[1]) > 0.7 || m.moved < 1.5 ? 0 : Math.max(m.pull[0], m.pull[1]) * 0.02;
    const falling = m.to < m.lean - 0.01;
    const k = falling ? 95 : 70;
    const c = falling ? 7.5 : 9.5;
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

/** A shot in the act's own ground, as the rig takes it. */
export function shot(
  g: Ground,
  eye: readonly [number, number, number],
  look: readonly [number, number, number],
  ease: number,
): StageShot {
  const [ex, ez] = toWorld(g, eye[0], eye[2]);
  const [lx, lz] = toWorld(g, look[0], look[2]);
  return { eye: [ex, g.y + eye[1], ez], look: [lx, g.y + look[1], lz], ease };
}

/**
 * Behind one's own shoulder, the frame ahead and the other hauler across: close while it lies on the ground,
 * drawing back and up with it. `hand` is whose shoulder (0 the left rope); nobody's stands in the middle.
 */
export function frameShot(l: FrameLayout, hand: 0 | 1 | null, beat: number): StageShot {
  const side = hand === 0 ? -1 : hand === 1 ? 1 : 0;
  const u = Math.min(1, beat / FRAME.heaves);
  const far = l.haul[0][1] + 2.35;
  const out = far + (Math.max(0, l.bent.h - 1) * 1.55 + 0.35) * u;
  return shot(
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
  return shot(l, [side * 0.75, 0.5, out], [0, l.bent.h * 0.56, 0], 1.5);
}

export const shearsOf = shears;
