// The green's oak going in, as it looks (docs/spec/23-two-at-the-table.md, 8): a young tree in a hole, a chalk
// ring round it with the town standing on the line, one of the two with both hands on the stem and the other
// with a spade. Whoever holds it looks along the way it leans, and so cannot tell; whoever fills looks across
// it, with a white stake behind it that is dead upright. Halfway round they change places.
import { MOTION, OAK_HEAP, TASK } from '@qoti/art';
import { OAK } from '@qoti/content';
import {
  AgentAnim,
  footprintSize,
  MAP_SIZE,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  type Duet,
  type Rot4,
} from '@qoti/sim';
import type { StageShot } from '../../../input/camera';
import type { Mirror } from '../../../state/mirror';
import { drawDef } from '../../defs';
import type { StagedPose } from '../../poses';
import { groundY, type SurfaceReader } from '../../surface';
import { crowd, watcher } from '../crowd';
import { nameAt } from '../fists';
import { figureOf } from '../founders';
import { type Ground, openHeading, shotOn, toward, toWorld } from '../ground';
import { mine as hands } from '../mine';
import type { Player, Scene, StageNews } from '../scene';
import { inTheLight, type PlateSpot, seeOff, sidesOf } from '../seeOff';
import { holds, leanHere, mine } from './mine';

/** Radians it leans at a hundred. */
export const LEANS = 0.42;
/** How high up the stem the hands are, and how far from its foot whoever holds it stands. */
const HANDS_AT = 0.3;
const HOLDS = 0.15;
/** Where whoever fills it stands, and where the two of them tread. */
const FILLS: readonly [number, number] = [-0.24, 0.42];
const TREADS = 0.2;
/** Seconds from a throw to the earth landing, to the spade in the heap, and to the next one ready to throw. */
export const THROW = { lands: 0.34, digs: 0.72, ready: 1.25 } as const;

/** The hole's own ground: the hall is behind it as whoever fills it stands, or whatever leaves room to look. */
export function oakGround(m: Mirror, tile: number, hall: number): Ground {
  const x = (tile % MAP_SIZE) + 0.5;
  const z = Math.floor(tile / MAP_SIZE) + 0.5;
  const b = m.buildings.get(hall);
  const def = b && drawDef(b.def);
  let heading = 0;
  if (b && def) {
    const [w, d] = footprintSize(def, b.rot as Rot4);
    heading = Math.atan2(x - b.x - w / 2, z - b.z - d / 2);
  }
  return { x, z, y: groundY(m as unknown as SurfaceReader, x, z), heading: openHeading(m, x, z, heading) };
}

interface Spot {
  x: number;
  z: number;
  heading: number;
}

/** How somebody's arms are who has hold of a stem that is `far` tiles in front of them at the height of their hands. */
export const steadying = (far: number): number => Math.max(0, Math.min(1, (far - 0.105) / 0.082));

export class OakScene implements Scene {
  /** Which way it leans here (-100 to 100), and how its crown swings after a knock (radians). */
  lean = 0;
  sway = 0;
  private swing = 0;
  /** Spadefuls in the hole, on their way up or down. */
  level: number;
  /** Seconds since the last one was thrown, whether it stayed, and who by. */
  thrown = 9;
  stayed = true;
  /** How far round they are to each other's place (0 to 1), 0 as they began. */
  round: number;
  /** Seconds since each of them last trod, and since anybody called, and what. */
  readonly trod: [number, number];
  said = 9;
  word = 0;
  /** Seconds since the last of it (-1 before). */
  up: number;
  private off: number;
  private spades: number;
  private treads: [number, number];
  private called: number;
  private beat: number;
  private pushed: number;

  constructor(
    readonly ground: Ground,
    /** The act as it stands: who holds it changes, and the people in it are asked where they are every frame. */
    private d: Duet,
    readonly plate: PlateSpot | null = null,
    before: OakScene | null = null,
  ) {
    const { data } = d;
    const swapped = data[OAK_AT.holds] === 1;
    this.level = before?.level ?? d.beat;
    this.round = before?.round ?? (swapped ? 1 : 0);
    this.trod = before?.trod ?? [9, 9];
    this.up = before?.up ?? (d.beats > 0 && d.beat >= d.beats ? 9 : -1);
    this.off = before?.off ?? 0;
    this.spades = before?.spades ?? data[OAK_AT.thrown] ?? 0;
    this.treads = before?.treads ?? [data[OAK_AT.trod] ?? 0, data[OAK_AT.trod + 1] ?? 0];
    this.called = before?.called ?? data[OAK_AT.called] ?? 0;
    this.beat = before?.beat ?? d.beat;
    this.pushed = before?.pushed ?? data[OAK_AT.pushed] ?? 0;
    if (before) {
      this.lean = before.lean;
      this.sway = before.sway;
      this.swing = before.swing;
      this.thrown = before.thrown;
      this.stayed = before.stayed;
      this.said = before.said;
      this.word = before.word;
    }
  }

  /** This hand has thrown one: it is in the air before anybody has judged it. */
  throws(): void {
    this.thrown = 0;
  }

  /** This hand has given it a push. */
  pushes(way: 1 | -1): void {
    this.swing += way * 1.1;
  }

  /** This hand has trodden. */
  steps(hand: 0 | 1): void {
    this.trod[hand] = 0;
  }

  step(d: Duet, count: number, dt: number): StageNews[] {
    const news: StageNews[] = [];
    const { data } = d;
    this.d = d;
    const over = count < 0;
    if (this.plate) this.off += dt;
    this.thrown += dt;
    this.said += dt;
    this.trod[0] += dt;
    this.trod[1] += dt;
    const me = hands.hand;

    // A spadeful: one's own was in the air already.
    const spades = data[OAK_AT.thrown]!;
    if (spades > this.spades) {
      this.spades = spades;
      this.stayed = data[OAK_AT.stayed] === 1;
      const own = me !== null && mine.threw?.nth === spades - 1;
      if (!own) {
        this.thrown = 0;
        news.push({ what: 'spade' });
      }
      news.push({ what: this.stayed ? 'stays' : 'crooked' });
      // It lands on the roots, and the whole tree knows.
      this.swing += (data[OAK_AT.bends]! % 2 ? 1 : -1) * 2.2;
    }
    const pushed = data[OAK_AT.pushed]!;
    if (pushed > this.pushed) {
      if (me === null || !holds(d, me)) {
        news.push({ what: 'push' });
        this.swing += 0.9;
      }
      this.pushed = pushed;
    }
    const called = data[OAK_AT.called]!;
    if (called !== this.called) {
      this.called = called;
      if (data[OAK_AT.call]) {
        this.word = data[OAK_AT.call]!;
        this.said = 0;
        news.push({ what: 'call' });
      }
    }
    for (const i of [0, 1] as const) {
      const n = data[OAK_AT.trod + i]!;
      if (n <= this.treads[i]) continue;
      this.treads[i] = n;
      if (i === me) continue;
      this.trod[i] = 0;
      news.push({ what: 'tread', hand: i });
    }
    if (d.beat > this.beat && d.beat >= d.beats) {
      this.up = 0;
      news.push({ what: 'up' });
    }
    this.beat = d.beat;
    if (this.up >= 0) this.up += dt;

    // Nearer than the eye can see it is the sim's lean; a push of one's own takes a breath to go through it.
    const lean = over ? 0 : leanHere(d, me, count);
    this.lean = toward(this.lean, lean, 0.09, dt);
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.016) {
      const h = Math.min(0.016, left);
      this.swing += (-70 * this.sway - 5 * this.swing) * h;
      this.sway += this.swing * h;
    }
    const full = Math.min(OAK.spades, d.beat);
    if (this.thrown > THROW.lands || !this.stayed) this.level = toward(this.level, full, 0.16, dt);

    // Changing places: each a way round of their own, so that they pass and do not meet.
    const swapping = data[OAK_AT.now] === OAK_NOW.swap;
    const to = data[OAK_AT.holds] === 1 ? 1 : 0;
    if (swapping && !over) {
      const u = 1 - (data[OAK_AT.next]! - count) / OAK.walk;
      this.round = Math.max(this.round, Math.min(1, Math.max(0, u)));
    } else if (this.round !== to) this.round = toward(this.round, to, 0.1, dt);
    return news;
  }

  /** How far out over the hole the stem is, at a height. */
  stemAt(y: number): number {
    return Math.sin((this.lean / 100) * LEANS) * y;
  }

  /** Whether the two are at their work, walking round, or treading it in. */
  private treading(d: Duet): boolean {
    return d.data[OAK_AT.now] === OAK_NOW.tread;
  }

  /** Where a hand's own person stands, and which way they face. */
  spot(d: Duet, hand: 0 | 1): Spot & { walks: number } {
    const holdsIt = d.data[OAK_AT.holds] === hand;
    const first = hand === 0;
    const hold: Spot = { x: HOLDS + this.stemAt(HANDS_AT) * 0.8, z: 0, heading: -Math.PI / 2 };
    const fill: Spot = { x: FILLS[0], z: FILLS[1], heading: this.filling() };
    const u = this.round;
    if (u > 0.02 && u < 0.98 && d.data[OAK_AT.now] === OAK_NOW.swap) {
      // The one from the stem comes round the front, the other round the back, on a circle of its own.
      const a0 = first ? 0 : Math.atan2(FILLS[1], FILLS[0]);
      const a1 = first ? Math.atan2(FILLS[1], FILLS[0]) : Math.PI * 2;
      const a = a0 + (a1 - a0) * (u * u * (3 - 2 * u));
      const r = first ? 0.42 + 0.12 * Math.sin(u * Math.PI) : 0.44;
      const way = first ? 1 : 1;
      return {
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        heading: Math.atan2(-Math.sin(a) * way, Math.cos(a) * way),
        walks: Math.abs(a - a0) * r,
      };
    }
    if (this.treading(d)) {
      const side = holdsIt ? 1 : -1;
      return { x: side * TREADS, z: 0.02 * side, heading: (-side * Math.PI) / 2, walks: 0 };
    }
    return { ...(holdsIt ? hold : fill), walks: 0 };
  }

  /** Which way whoever fills it faces: to the hole with a spadeful, round to the heap for the next. */
  private filling(): number {
    const hole = Math.atan2(-FILLS[0], -FILLS[1]);
    const heap = Math.atan2(OAK_HEAP[0] - FILLS[0], OAK_HEAP[2] - FILLS[1]);
    const t = this.thrown;
    if (t < THROW.lands || t >= THROW.ready) return hole;
    const back =
      t < THROW.digs
        ? (t - THROW.lands) / (THROW.digs - THROW.lands)
        : (THROW.ready - t) / (THROW.ready - THROW.digs);
    const u = Math.max(0, Math.min(1, back));
    return hole + (heap - hole) * (u * u * (3 - 2 * u));
  }

  /** How far through the spade's stroke they are: 0 in the heap, 1 thrown, and held level between. */
  dig(): number {
    const t = this.thrown;
    if (t < 0.12) return 0.55 + (t / 0.12) * 0.45;
    if (t < THROW.lands) return 1;
    if (t < THROW.digs) return Math.max(0, 1 - (t - THROW.lands) / (THROW.digs - THROW.lands));
    if (t < THROW.ready) return ((t - THROW.digs) / (THROW.ready - THROW.digs)) * 0.55;
    return 0.55;
  }

  /** Whether there is earth on the spade. */
  get loaded(): boolean {
    return this.thrown < 0.1 || this.thrown > THROW.digs + 0.05;
  }

  shot(d: Duet, hand: 0 | 1 | null): StageShot {
    const g = this.ground;
    if (this.up > 0.9) return shotOn(g, [0.9, 1.35, 3.3], [0, 0.46, 0], 1.7);
    if (this.treading(d)) return shotOn(g, [0.5, 0.92, 2.1], [0, 0.4, 0], 1.1);
    const at = hand ?? 1;
    if (holds(d, at))
      // Over the shoulder of whoever has hold of it, along the way it leans.
      return shotOn(g, [1.95, 0.98, 0.5], [-0.3, 0.44, 0.13], 1);
    return shotOn(g, [0.34, 0.86, 2.35], [-0.02, 0.46, 0], 1);
  }

  over(hand: 0 | 1 | null): { from: [number, number, number]; or: StageShot[] } {
    const g = this.ground;
    const from: [number, number, number] = [g.x, g.y + 0.6, g.z];
    if (this.up > 0.9)
      return {
        from,
        or: [shotOn(g, [-0.9, 1.35, 3.1], [0, 0.46, 0], 1.7), shotOn(g, [0.3, 1.5, 2.6], [0, 0.46, 0], 1.7)],
      };
    if (hand !== null && hands.hand === hand && this.round === hand)
      return { from, or: [shotOn(g, [1.7, 1.1, 0.75], [-0.3, 0.44, 0.13], 1)] };
    return { from, or: [shotOn(g, [0, 1, 2.1], [-0.02, 0.46, 0], 1)] };
  }

  people(m: Mirror, d: Duet): Player[] {
    const g = this.ground;
    const { plate } = this;
    const out: Player[] = [];
    const world = (p: Spot): Spot => {
      const [x, z] = toWorld(g, p.x, p.z);
      return { x, z, heading: g.heading + p.heading };
    };
    const last = [world(this.spot(d, 0)), world(this.spot(d, 1))] as const;
    const sides = plate && sidesOf(plate, ...last);
    for (const i of [0, 1] as const) {
      const id = figureOf(d, i);
      if (!id) continue;
      const pose = (now: number): StagedPose => {
        if (plate && sides) return seeOff(plate, last[i], sides[i], this.off);
        const { d } = this;
        const p = this.spot(d, i);
        const at = world(p);
        const { data } = d;
        if (this.up > 1.1)
          return {
            ...at,
            heading: g.heading,
            motion: this.up > 4.2 ? AgentAnim.idle : MOTION.waveStill,
            phase: 0,
          };
        if (p.walks > 0) return { ...at, motion: AgentAnim.walk, phase: (p.walks / 0.36) * Math.PI * 2 };
        if (this.treading(d)) {
          // Half a stride on the spot, the foot coming down.
          const t = Math.min(1, this.trod[i] / 0.3);
          return t < 1
            ? {
                ...at,
                motion: AgentAnim.walk,
                phase: (t + this.treads[i] + (i === hands.hand ? mine.trod : 0)) * Math.PI,
              }
            : { ...at, motion: AgentAnim.idle, phase: 0 };
        }
        if (data[OAK_AT.holds] === i) {
          const far = p.x - this.stemAt(HANDS_AT);
          const breath = Math.sin(now * 1.7) * 0.02;
          return {
            ...at,
            motion: MOTION.task,
            kind: TASK.steady,
            phase: Math.max(0, Math.min(1, steadying(far) + breath)),
          };
        }
        return { ...at, motion: MOTION.task, kind: TASK.spade, phase: this.dig() };
      };
      out.push({ id, ...last[i], pose: (f) => pose(f.now) });
    }
    const busy = new Set(out.map((p) => p.id));
    // With their toes on the chalk, all the way round but for where the two of them are looked at from.
    const spots: [number, number][] = [96, 72, 122, 48, 146, 170, 30, 109, 84, 60, 134, 158, 190].map(
      (deg, i) => {
        const a = (deg * Math.PI) / 180;
        const r = OAK.ring + 0.14 + (i > 6 ? 0.3 : 0);
        return [Math.cos(a) * r, -Math.sin(a) * r];
      },
    );
    const claps = (own: number): boolean =>
      (this.up > 0.1 + own * 0.4 && this.up < 7 + own * 3) ||
      (this.stayed && this.thrown > THROW.lands && this.thrown < 1.3 + own * 0.6 && own > 0.45);
    for (const w of crowd(m, g, spots, [0, 0], busy)) if (!inTheLight(plate, w)) out.push(watcher(w, claps));
    return out;
  }

  /** What was last called, while it hangs in the air: `OAK_WORD.off` or `on`, or 0. */
  get calling(): number {
    return this.said < 1.3 && this.up < 0 ? this.word : 0;
  }

  spots(): Record<string, readonly [number, number, number]> {
    const g = this.ground;
    const at = (x: number, y: number, z: number): [number, number, number] => {
      const [wx, wz] = toWorld(g, x, z);
      return [wx, g.y + y, wz];
    };
    const holder = this.round < 0.5 ? 0 : 1;
    const held = at(HOLDS + 0.06, nameAt(), 0);
    const filler = at(FILLS[0], nameAt(), FILLS[1]);
    return {
      'hand-0': holder === 0 ? held : filler,
      'hand-1': holder === 1 ? held : filler,
      off: at(-0.66, 0.3, 0.3),
      on: at(0.56, 0.3, 0.1),
      spade: at(FILLS[0] + 0.02, 0.2, FILLS[1] + 0.06),
      away: at(-0.34, 0.8, 0),
      toward: at(0.16, 0.36, 0.2),
      stem: at(0, 0.3, 0),
      feet: at(0, 0.02, 0.24),
    };
  }
}

/** The words a call is, for the screens that show it. */
export const isCall = (word: number): boolean => word === OAK_WORD.off || word === OAK_WORD.on;
