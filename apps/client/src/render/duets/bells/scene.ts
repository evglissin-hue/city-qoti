// Ring them in, as it looks (docs/spec/23-two-at-the-table.md, 8): three bells in a frame at the height of a
// person's hat, a set of ropes at either end of it, and two people at the ropes with the bells between them. A
// bell that is struck swings, and goes on swinging; a rope goes down with the hand and comes up with the
// wheel. One's own stroke is heard and seen as it is made. The other's are rung here in the time they were
// rung in there, a moment later, so a phrase arrives as a phrase and not as the relay dealt it out.
import { BELL_PIVOT, BELL_ROPES, BELLS3, MOTION, TASK } from '@qoti/art';
import {
  AgentAnim,
  BELL_NOW,
  BELLS_AT,
  footprintSize,
  MAP_SIZE,
  phraseOf,
  STROKES,
  type Duet,
  type Rot4,
} from '@qoti/sim';
import type { StageShot } from '../../../input/camera';
import type { Mirror } from '../../../state/mirror';
import { drawDef } from '../../defs';
import type { StagedPose } from '../../poses';
import { groundY, type SurfaceReader } from '../../surface';
import { crowd, watcher } from '../crowd';
import { figureOf } from '../founders';
import { type Ground, openHeading, shotOn, toward, toWorld } from '../ground';
import { mine as hands } from '../mine';
import type { Player, Scene, StageNews } from '../scene';
import { inTheLight, type PlateSpot, seeOff, sidesOf } from '../seeOff';
import { LATE } from './turn';

/** Where a ringer stands: this far out along the frame, and this share of the way over to the rope they have. */
const STANDS = 1.53;
const OVER = 0.68;

/** Where the frame stands, with its tower behind it as one faces it, or whatever leaves room to look. */
export function bellsGround(m: Mirror, tile: number, tower: number): Ground {
  const x = (tile % MAP_SIZE) + 0.5;
  const z = Math.floor(tile / MAP_SIZE) + 0.5;
  const b = m.buildings.get(tower);
  const def = b && drawDef(b.def);
  let heading = 0;
  if (b && def) {
    const [w, d] = footprintSize(def, b.rot as Rot4);
    heading = Math.atan2(x - b.x - w / 2, z - b.z - d / 2);
  }
  return { x, z, y: groundY(m as unknown as SurfaceReader, x, z), heading: openHeading(m, x, z, heading) };
}

/** How far a clapper gets either way before it is on the bronze (radians). */
const LIPS = 0.32;

/** How far through the ringer's stroke a rope has them, `pull` of the way down: it hangs at the chin (0), and may be over that. */
export const ringing = (pull: number): number =>
  Math.max(0, Math.min(1, 0.42 + pull * (pull > 0 ? 0.58 : 0.9)));

/** Which end of the frame a hand has: the first the left one, by the big bell. */
export const endOf = (hand: 0 | 1): 1 | -1 => (hand === 0 ? -1 : 1);

/** Where a rope of a hand's own set hangs, in the frame's own ground: the big bell's to the left as they face it. */
export function ropeAt(hand: 0 | 1, bell: number): [x: number, z: number] {
  const end = endOf(hand);
  return [end * BELL_ROPES.x, -end * BELL_ROPES.z[bell]!];
}

/** A bell as it hangs: its turn about its headstock and how fast, its clapper's, and seconds since it was struck. */
export interface Hung {
  turn: number;
  speed: number;
  clapper: number;
  hit: number;
}

/** One of the two at their ropes: which they have hold of and where that has them stand, how far down it is, and how lately they pulled it. */
export interface Ringer {
  rope: number;
  z: number;
  pull: number;
  speed: number;
  since: number;
}

interface Due {
  at: number;
  hand: 0 | 1;
  bell: number;
}

export class BellsScene implements Scene {
  readonly bells: Hung[];
  readonly ringers: [Ringer, Ringer];
  /** Seconds since the last of it (-1 before). */
  up: number;
  private off: number;
  private strokes: number;
  private echoed: number;
  private due: Due[];
  private beat: number;
  private missed: number;

  constructor(
    readonly ground: Ground,
    d: Duet,
    readonly plate: PlateSpot | null = null,
    before: BellsScene | null = null,
  ) {
    this.bells = before?.bells ?? [0, 1, 2].map((i) => ({ turn: 0, speed: 0, clapper: 0, hit: 9 + i }));
    this.ringers = before?.ringers ?? [
      { rope: 1, z: 0, pull: 0, speed: 0, since: 9 },
      { rope: 1, z: 0, pull: 0, speed: 0, since: 9 },
    ];
    this.up = before?.up ?? (d.beats > 0 && d.beat >= d.beats ? 9 : -1);
    this.off = before?.off ?? 0;
    this.strokes = before?.strokes ?? d.data[BELLS_AT.strokes] ?? 0;
    this.echoed = before?.echoed ?? -1;
    this.due = before?.due ?? [];
    this.beat = before?.beat ?? d.beat;
    this.missed = before?.missed ?? d.missed;
  }

  /** A bell is struck, here and now, by one of the two. `bell` from 1, the big one. */
  strike(hand: 0 | 1, bell: number): void {
    const b = this.bells[bell - 1];
    if (!b) return;
    // It is caught on the way it is going, and a big one takes more moving.
    const way = b.speed === 0 ? (hand === 0 ? 1 : -1) : Math.sign(b.speed);
    b.speed = way * Math.min(9, Math.abs(b.speed) * 0.5 + 5.2 - bell * -0.35);
    b.hit = 0;
    const r = this.ringers[hand];
    r.rope = bell - 1;
    r.since = 0;
  }

  /** A hand goes to a rope, and waits there with it. */
  reach(hand: 0 | 1, bell: number): void {
    this.ringers[hand].rope = bell - 1;
  }

  /** Where a bell hangs, in the world. */
  bellAt(bell: number): [x: number, z: number] {
    return toWorld(this.ground, BELLS3[bell - 1]!.x, 0);
  }

  /** What there is to take hold of for a hand: each rope at its wool, and each bell. */
  handles(hand: 0 | 1): [bell: number, at: [number, number, number]][] {
    const g = this.ground;
    return [1, 2, 3].flatMap((bell): [number, [number, number, number]][] => {
      const [rx, rz] = toWorld(g, ...ropeAt(hand, bell - 1));
      const [bx, bz] = this.bellAt(bell);
      return [
        [bell, [rx, g.y + 0.52, rz]],
        [bell, [bx, g.y + BELL_PIVOT - 0.2, bz]],
      ];
    });
  }

  step(d: Duet, count: number, dt: number): StageNews[] {
    const news: StageNews[] = [];
    const { data } = d;
    if (this.plate) this.off += dt;
    const over = count < 0;
    // What the other end has rung since the last look, out of the log.
    const made = data[BELLS_AT.strokes]!;
    for (let k = Math.max(this.strokes, made - STROKES); k < made; k++) {
      const i = BELLS_AT.log + (k % STROKES) * 2;
      const hand = Math.floor(data[i]! / 10) as 0 | 1;
      if (hand === hands.hand && !over) continue;
      this.due.push({ at: data[i + 1]! + LATE, hand, bell: data[i]! % 10 });
    }
    this.strokes = made;
    // A phrase that has to be heard again is rung by whoever made it up, in their own time.
    const next = data[BELLS_AT.next]!;
    if (data[BELLS_AT.now] === BELL_NOW.again && this.echoed !== next && !over) {
      this.echoed = next;
      const notes = phraseOf(d);
      const lead = data[BELLS_AT.lead] as 0 | 1;
      for (const [bell, at] of notes) this.due.push({ at: next + at - notes[0]![1], hand: lead, bell });
    }
    const now = over ? Infinity : count;
    if (this.due.length) {
      for (const s of this.due)
        if (s.at <= now) {
          this.strike(s.hand, s.bell);
          news.push({ what: 'ring', hand: s.hand, n: s.bell });
        }
      this.due = this.due.filter((s) => s.at > now);
    }
    if (d.beat > this.beat) {
      this.beat = d.beat;
      if (d.beat >= d.beats) {
        this.up = 0;
        news.push({ what: 'up' });
      } else {
        this.right = 0;
        news.push({ what: 'right' });
      }
    }
    this.right += dt;
    if (d.missed > this.missed) {
      this.missed = d.missed;
      news.push({ what: 'wrong' });
    }
    if (this.up >= 0) this.up += dt;

    this.bells.forEach((b, i) => {
      b.hit += dt;
      // A pendulum, and the big one the slowest of the three; the clapper a little behind it, and stopped by it.
      const k = 21 + i * 7;
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.012) {
        const h = Math.min(0.012, left);
        b.speed += (-k * Math.sin(b.turn) - 0.62 * b.speed) * h;
        b.turn += b.speed * h;
      }
      b.clapper = toward(
        b.clapper,
        Math.max(-LIPS, Math.min(LIPS, -b.turn * 1.5 - b.speed * 0.05)),
        0.05,
        dt,
      );
    });
    this.ringers.forEach((r, i) => {
      r.since += dt;
      // Down in a tenth of a second; then the wheel takes it up again past where it hung, arms and all.
      if (r.since < 0.17) {
        r.pull = toward(r.pull, 1, 0.045, dt);
        r.speed = 0;
      } else {
        const h = Math.min(dt, 0.05);
        r.speed += (-46 * r.pull - 4.4 * r.speed) * h;
        r.pull += r.speed * h;
      }
      r.z = toward(r.z, ropeAt(i as 0 | 1, r.rope)[1] * OVER, 0.05, dt);
    });
    return news;
  }

  shot(_d: Duet, hand: 0 | 1 | null): StageShot {
    const g = this.ground;
    const s = endOf(hand ?? 0);
    if (this.up > 0.9) return shotOn(g, [s * 0.5, 1, 3.7], [0, 0.7, 0], 1.6);
    // Their own ropes to one side, the other end across from them, and the bells between.
    return shotOn(g, [s * 2.65, 1.08, 2.02], [s * 0.42, 0.64, -0.1], 0.95);
  }

  over(hand: 0 | 1 | null): { from: [number, number, number]; or: StageShot[] } {
    const g = this.ground;
    const s = endOf(hand ?? 0);
    const from: [number, number, number] = [g.x, g.y + 0.8, g.z];
    if (this.up > 0.9)
      return {
        from,
        or: [shotOn(g, [0, 1.35, 2.9], [0, 0.7, 0], 1.6), shotOn(g, [-s, 1.1, 2.7], [0, 0.7, 0], 1.6)],
      };
    return {
      from,
      or: [
        shotOn(g, [s * 2.1, 1.2, 2.3], [s * 0.3, 0.64, -0.1], 0.95),
        shotOn(g, [s * 3, 1.15, 1.5], [s * 0.3, 0.64, -0.1], 0.95),
      ],
    };
  }

  /** Where a ringer stands, and which way they face: the rope they have hold of. */
  stand(hand: 0 | 1): { x: number; z: number; heading: number } {
    const x = endOf(hand) * STANDS;
    const { rope, z } = this.ringers[hand];
    const [rx, rz] = ropeAt(hand, rope);
    return { x, z, heading: Math.atan2(rx - x, rz - z) };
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
    const stood = [world(this.stand(0)), world(this.stand(1))] as const;
    const sides = plate && sidesOf(plate, ...stood);
    for (const i of [0, 1] as const) {
      const id = figureOf(d, i);
      if (!id) continue;
      const pose = (now: number): StagedPose => {
        if (plate && sides) return seeOff(plate, stood[i], sides[i], this.off);
        const at = world(this.stand(i));
        if (this.up > 1.2)
          return {
            ...at,
            heading: g.heading,
            motion: this.up > 4.4 ? AgentAnim.idle : MOTION.waveStill,
            phase: 0,
          };
        const r = this.ringers[i];
        const breath = Math.abs(r.pull) < 0.1 ? Math.sin(now * 1.9 + i * 2) * 0.02 : 0;
        return { ...at, motion: MOTION.task, kind: TASK.ring, phase: ringing(r.pull) + breath };
      };
      out.push({ id, ...stood[i], pose: (f) => pose(f.now) });
    }
    // Whoever keeps the tower stands behind the bells, under them, with a hand to one ear.
    const keeper = d.things[0] ?? 0;
    if (keeper && !out.some((p) => p.id === keeper)) {
      const at = world({ x: 0.27, z: -0.82, heading: 0 });
      out.push({
        id: keeper,
        ...at,
        pose: () => ({
          ...at,
          motion: this.up > 0.5 && this.up < 8 ? MOTION.clap : AgentAnim.idle,
          phase: 0,
        }),
      });
    }
    const spots: [number, number][] = [
      [-0.7, -1.5],
      [0.95, -1.45],
      [-1.35, -1.35],
      [1.6, -1.3],
      [0.1, -1.75],
      [-0.25, -2.05],
      [0.62, -1.95],
      [-1.05, -1.95],
      [1.3, -1.85],
      [-1.85, -1.75],
      [2.05, -1.7],
      [-2.3, -0.9],
      [2.35, -0.85],
    ];
    // They clap a phrase that came back the same, and stand with their mouths open for the peal.
    const claps = (own: number): boolean =>
      (this.up > 0.2 + own * 0.4 && this.up < 7 + own * 3) || (this.right < 1.4 + own * 0.5 && own > 0.25);
    const busy = new Set(out.map((p) => p.id));
    for (const w of crowd(m, g, spots, [0, 0.4], busy))
      if (!inTheLight(plate, w)) out.push(watcher(w, claps));
    return out;
  }

  /** Seconds since a phrase came back the same, for whoever claps it. */
  private right = 9;

  spots(): Record<string, readonly [number, number, number]> {
    const g = this.ground;
    const me = hands.hand ?? 0;
    const at = (x: number, y: number, z: number): [number, number, number] => {
      const [wx, wz] = toWorld(g, x, z);
      return [wx, g.y + y, wz];
    };
    // Each number is over the block its rope comes down from.
    const own = (bell: number): [number, number, number] => {
      const [x, z] = ropeAt(me, bell);
      return at(x, BELL_ROPES.y + 0.1, z);
    };
    return {
      'rope-1': own(0),
      'rope-2': own(1),
      'rope-3': own(2),
      'hand-0': at(-STANDS - 0.1, 0.6, 0),
      'hand-1': at(STANDS + 0.1, 0.6, 0),
    };
  }
}
