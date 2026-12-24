// A bridge being opened, as it looks (docs/spec/23-two-at-the-table.md, 8): two people walking toward each
// other over the water, half a ribbon paying out behind each of them from a post on their own bank, and both
// banks counting their steps. Then the two of them on the crown of it with a loop each. Each screen looks from
// its own side of the river, so that one's own bank is on the left.
import { MOTION, TASK } from '@qoti/art';
import { BRIDGE } from '@qoti/content';
import { AgentAnim, bridgeAt, BRIDGE_AT, BRIDGE_NOW, bridgeLong, type BridgeRun, type Duet } from '@qoti/sim';
import type { StageShot } from '../../../input/camera';
import type { Mirror } from '../../../state/mirror';
import type { StagedPose } from '../../poses';
import { groundY, type SurfaceReader } from '../../surface';
import { crowd, watcher, type Watcher } from '../crowd';
import { nameAt } from '../fists';
import { figureOf } from '../founders';
import { type Ground, shotOn, toward, toWorld } from '../ground';
import { mine as hands } from '../mine';
import type { Player, Scene, StageNews } from '../scene';
import { inTheLight, PACE, type PlateSpot, seeOff, sidesOf, STRIDE } from '../seeOff';
import { loopOf, stepsOf } from './mine';

/** Where a walker stands to begin with, off the end of the deck, and how far short of the middle they stop. */
const OFF = 0.55;
export const MEETS = 0.25;
/** How far to one side of the deck a hand's own post stands, and how high the ribbon is on it and in the hand. */
export const POST = { aside: 0.62, back: 0.28, high: 0.46 } as const;
export const IN_HAND = 0.3;
/** Seconds a step takes to be taken. */
const STEP_S = 0.34;

export interface BridgeGround extends Ground {
  run: BridgeRun;
  /** Tiles from the middle of the deck to where each of them sets out. */
  half: number;
}

/** The bridge's own ground: x along it, from the first hand's bank to the other's; its middle at the crown. */
export function bridgeGround(m: Mirror, tile: number): BridgeGround | null {
  const run = bridgeAt(m.layers, tile);
  if (!run) return null;
  const mid = (run.from + run.to + 1) / 2;
  const [x, z] = run.axis === 0 ? [mid, run.row + 0.5] : [run.row + 0.5, mid];
  return {
    x,
    z,
    y: groundY(m as unknown as SurfaceReader, x, z),
    heading: run.axis === 0 ? 0 : -Math.PI / 2,
    run,
    half: bridgeLong(run) / 2 + OFF,
  };
}

/** Which end of it a hand has: the first the low one. */
export const endOf = (hand: 0 | 1): 1 | -1 => (hand === 0 ? -1 : 1);

/** How far along the deck somebody is who has taken `steps` of them, from the middle of it. */
export const alongOf = (g: BridgeGround, hand: 0 | 1, steps: number): number =>
  endOf(hand) * (g.half - ((g.half - MEETS) * Math.min(BRIDGE.steps, steps)) / BRIDGE.steps);

interface Spot {
  x: number;
  z: number;
  heading: number;
}

interface Walker {
  /** Steps as they are drawn: the last of them on its way down. */
  steps: number;
  /** Seconds one of them has stood a step ahead. */
  waits: number;
  loop: number;
}

/** How big a loop is drawn, in tiles, for how much of it is out (of a hundred). */
export const loopSize = (out: number): number => 0.03 + (out / 100) * 0.12;

export class BridgeScene implements Scene {
  readonly walkers: [Walker, Walker];
  /** Seconds since the ribbon was in both their hands (-1 before), and since the last of it. */
  tied = -1;
  up = -1;
  /** Seconds since a loop came undone, for the ribbon falling. */
  fell = 9;
  private off = 0;
  private counted: [number, number];
  private missed: number;
  private beat: number;
  private read: SurfaceReader;

  constructor(
    m: Mirror,
    readonly ground: BridgeGround,
    d: Duet,
    readonly plate: PlateSpot | null = null,
    before: BridgeScene | null = null,
  ) {
    const { data } = d;
    this.read = m as unknown as SurfaceReader;
    this.walkers =
      before?.walkers ??
      ([0, 1].map((i) => ({ steps: data[BRIDGE_AT.steps + i] ?? 0, waits: 0, loop: 0 })) as [Walker, Walker]);
    this.counted = before?.counted ?? [data[BRIDGE_AT.steps] ?? 0, data[BRIDGE_AT.steps + 1] ?? 0];
    this.missed = before?.missed ?? d.missed;
    this.beat = before?.beat ?? d.beat;
    this.up = before?.up ?? (d.beats > 0 && d.beat >= d.beats ? 9 : -1);
    this.tied = before?.tied ?? (data[BRIDGE_AT.now] === BRIDGE_NOW.tie ? 9 : -1);
    this.fell = before?.fell ?? 9;
    this.off = before?.off ?? 0;
  }

  step(d: Duet, count: number, dt: number): StageNews[] {
    const news: StageNews[] = [];
    const me = hands.hand;
    if (this.plate) this.off += dt;
    this.fell += dt;
    for (const i of [0, 1] as const) {
      const w = this.walkers[i];
      const to = stepsOf(d, i, me);
      // One foot after the other, however they came down the wire.
      if (w.steps < to) w.steps = Math.min(to, w.steps + dt / STEP_S);
      const n = d.data[BRIDGE_AT.steps + i]!;
      if (n > this.counted[i]) {
        this.counted[i] = n;
        if (i !== me) news.push({ what: 'step', hand: i, n });
      }
      w.waits = this.up < 0 && to > stepsOf(d, i === 0 ? 1 : 0, me) ? w.waits + dt : 0;
      const loop = count < 0 ? w.loop : loopOf(d, i, me, count);
      w.loop = toward(w.loop, loop, 0.05, dt);
    }
    if (d.data[BRIDGE_AT.now] === BRIDGE_NOW.tie) {
      if (this.tied < 0) {
        this.tied = 0;
        news.push({ what: 'crown' });
      } else this.tied += dt;
    }
    if (d.missed > this.missed) {
      this.missed = d.missed;
      this.fell = 0;
      news.push({ what: 'slip' });
    }
    if (d.beat > this.beat) {
      if (d.beat >= d.beats) {
        this.up = 0;
        news.push({ what: 'up' });
      }
      this.beat = d.beat;
    }
    if (this.up >= 0) this.up += dt;
    return news;
  }

  /** The height of the deck, or of the bank, at a point of the bridge's own ground. */
  deck(x: number, z = 0): number {
    const [wx, wz] = toWorld(this.ground, x, z);
    return groundY(this.read, wx, wz);
  }

  shot(_d: Duet, hand: 0 | 1 | null): StageShot {
    const g = this.ground;
    const i = hand ?? 0;
    const s = endOf(i);
    // From one's own side of the river: s for along, and the first hand's side is toward +z.
    const out = -s;
    if (this.up > 1.1) return shotOn(g, [s * 1.3, 1.5, out * (g.half + 2.1)], [0, 0.12, 0], 2);
    if (this.tied > 0.35) return shotOn(g, [s * 0.36, 0.6, out * 1.16], [0, 0.31, 0], 1);
    const at = alongOf(g, i, this.walkers[i].steps);
    return shotOn(g, [at + s * 1.55, 0.88, out * 0.58], [at - s * 1.9, 0.26, -out * 0.04], 0.6);
  }

  over(hand: 0 | 1 | null): { from: [number, number, number]; or: StageShot[] } {
    const g = this.ground;
    const i = hand ?? 0;
    const s = endOf(i);
    const out = -s;
    const at = this.tied > 0.35 || this.up >= 0 ? 0 : alongOf(g, i, this.walkers[i].steps);
    const [fx, fz] = toWorld(g, at, 0);
    const from: [number, number, number] = [fx, this.deck(at) + 0.45, fz];
    if (this.up > 1.1)
      return {
        from,
        or: [
          shotOn(g, [-s * 1.3, 1.5, out * (g.half + 1.8)], [0, 0.12, 0], 2),
          shotOn(g, [s * 1.3, 1.5, -out * (g.half + 2)], [0, 0.12, 0], 2),
        ],
      };
    if (this.tied > 0.35) return { from, or: [shotOn(g, [s * 0.36, 0.6, -out * 1.16], [0, 0.31, 0], 1)] };
    return {
      from,
      or: [
        shotOn(g, [at + s * 1.55, 0.88, -out * 0.58], [at - s * 1.9, 0.26, out * 0.04], 0.6),
        shotOn(g, [at + s * 1.1, 0.95, 0], [at - s * 1.4, 0.2, 0], 0.6),
      ],
    };
  }

  /** Where one of the two is on the bridge, and which way they face. */
  spot(hand: 0 | 1): Spot {
    const g = this.ground;
    const s = endOf(hand);
    return { x: alongOf(g, hand, this.walkers[hand].steps), z: 0, heading: (-s * Math.PI) / 2 };
  }

  /** How big a loop is drawn, in tiles. */
  size(hand: 0 | 1): number {
    return loopSize(this.walkers[hand].loop);
  }

  people(m: Mirror, d: Duet): Player[] {
    const g = this.ground;
    const { plate } = this;
    const out: Player[] = [];
    const world = (p: {
      x: number;
      z: number;
      heading: number;
    }): { x: number; z: number; heading: number } => {
      const [x, z] = toWorld(g, p.x, p.z);
      return { x, z, heading: g.heading + p.heading };
    };
    const stood = [world({ x: -MEETS, z: 0, heading: 0 }), world({ x: MEETS, z: 0, heading: 0 })] as const;
    const sides = plate && sidesOf(plate, ...stood);
    for (const i of [0, 1] as const) {
      const id = figureOf(d, i);
      if (!id) continue;
      const pose = (now: number): StagedPose => {
        if (plate && sides) return this.goesOff(plate, stood[i], sides[i], i);
        const p = this.spot(i);
        const at = world(p);
        const w = this.walkers[i];
        if (this.up > 0.7)
          return {
            ...at,
            heading: g.heading + (i === 0 ? 0.35 : -0.35),
            motion: this.up > 4.6 ? AgentAnim.idle : MOTION.waveStill,
            phase: 0,
          };
        if (this.tied > 0) {
          const breath = Math.sin(now * 1.8 + i * 2) * 0.02;
          return {
            ...at,
            motion: MOTION.task,
            kind: TASK.steady,
            phase: Math.max(0, 1 - w.loop / 100 + breath),
          };
        }
        // Between two steps they stand with their feet together, and wait for the other.
        const part = w.steps - Math.floor(w.steps);
        return part > 0.01 || w.steps < 0
          ? { ...at, motion: AgentAnim.walk, phase: w.steps * Math.PI }
          : { ...at, motion: AgentAnim.idle, phase: 0 };
      };
      out.push({ id, ...world(this.spot(i)), pose: (f) => pose(f.now) });
    }
    // Both banks of it, either side of the road; and when it is open they all come across at once.
    const busy = new Set(out.map((p) => p.id));
    const off = g.half + 0.15;
    const row: [number, number][] = [
      [0.1, 0.62],
      [0.12, -0.62],
      [0.5, 0.78],
      [0.52, -0.74],
      [0.92, 0.6],
      [0.95, -0.62],
      [1.3, 0.84],
      [1.34, -0.8],
      [0.8, 0.1],
      [1.2, -0.12],
    ];
    for (const i of [0, 1] as const) {
      const s = endOf(i);
      const spots = row.map(([a, b]): [number, number] => [s * (off + a), b]);
      const some = crowd(m, g, spots, [0, 0], busy, 8);
      some.forEach((w, k) => {
        busy.add(w.id);
        if (!inTheLight(plate, w)) out.push(this.crosses(w, s, k));
      });
    }
    return out;
  }

  /** From the crown to the plate: along the deck first, for there is water on both sides of it. */
  private goesOff(plate: PlateSpot, from: Spot, side: 1 | -1, i: 0 | 1): StagedPose {
    const g = this.ground;
    const near = Math.sign(
      (plate.at[0] - g.x) * Math.cos(g.heading) - (plate.at[2] - g.z) * Math.sin(g.heading),
    );
    const [x, z] = toWorld(g, near * g.half, i === 0 ? 0.1 : -0.1);
    const far = Math.hypot(x - from.x, z - from.z);
    const t = this.off - 1.2 - i * 0.35;
    const heading = Math.atan2(x - from.x, z - from.z);
    if (t * PACE >= far) return seeOff(plate, { x, z, heading }, side, t - far / PACE);
    if (t <= 0) return { ...from, motion: MOTION.waveStill, phase: 0 };
    const u = (t * PACE) / far;
    return {
      x: from.x + (x - from.x) * u,
      z: from.z + (z - from.z) * u,
      heading,
      motion: AgentAnim.walk,
      phase: ((t * PACE) / STRIDE) * Math.PI * 2,
    };
  }

  /** Somebody on a bank: they count and clap, and once it is open they walk over to the other one. */
  private crosses(w: Watcher, s: 1 | -1, k: number): Player {
    const g = this.ground;
    const still = watcher(
      w,
      (own) =>
        (this.up > 0.1 + own * 0.3 && this.up < 9) ||
        (this.tied < 0 && own > 0.5 && this.walkers[0].steps > 1),
    );
    const lane = s * (0.17 + (k % 2) * 0.07);
    const from = s * (g.half + 0.1);
    const long = g.half * 2 + 0.2 + (k % 3) * 0.3;
    const sets = 2.4 + k * 0.62;
    return {
      ...still,
      pose: (f) => {
        const t = this.up - sets;
        if (this.up < 0 || t < 0) return still.pose(f);
        // Onto the road first, and then across.
        const [ax, az] = toWorld(g, from, lane);
        const near = Math.hypot(ax - w.x, az - w.z);
        const gone = t * 0.85;
        if (gone < near) {
          const u = gone / near;
          return {
            x: w.x + (ax - w.x) * u,
            z: w.z + (az - w.z) * u,
            heading: Math.atan2(ax - w.x, az - w.z),
            motion: AgentAnim.walk,
            phase: (gone / 0.36) * Math.PI * 2,
          };
        }
        const along = Math.min(long, gone - near);
        const [x, z] = toWorld(g, from - s * along, lane);
        return {
          x,
          z,
          heading: g.heading + (-s * Math.PI) / 2,
          motion: along < long ? AgentAnim.walk : MOTION.waveStill,
          phase: (gone / 0.36) * Math.PI * 2,
        };
      },
    };
  }

  spots(): Record<string, readonly [number, number, number]> {
    const g = this.ground;
    const me = hands.hand ?? 0;
    const at = (x: number, y: number, z: number): [number, number, number] => {
      const [wx, wz] = toWorld(g, x, z);
      return [wx, this.deck(x, 0) + y, wz];
    };
    const own = this.spot(me).x;
    return {
      'hand-0': at(this.spot(0).x, nameAt(), 0),
      'hand-1': at(this.spot(1).x, nameAt(), 0),
      feet: at(own - endOf(me) * 0.1, 0.02, 0),
      loop: at(endOf(me) * 0.2, 0.18, 0),
      bow: at(0, 0.42, 0),
    };
  }
}
