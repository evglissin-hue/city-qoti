// Light the walk from either end, as it looks (docs/spec/23-two-at-the-table.md, 8). A dark road, lamps on
// either side of it, and two people coming along it from its two ends with a flame each. A flame is a live
// thing: it leans back from whoever hurries it, cowers in the wind, goes out, and burns up tall when there is
// a hand round it. This screen's own flame is where its pointer is; the other's is where the relay says.
import { artKitId, kitById, MOTION, TASK, type V3 } from '@qoti/art';
import { content, DUETS, LAMPS } from '@qoti/content';
import {
  AgentAnim,
  alongOf,
  asideOf,
  LAMP_DOES,
  lampWalk,
  LAMPS_AT,
  MAP_SIZE,
  ownLamps,
  type Duet,
} from '@qoti/sim';
import { Matrix4, Vector3 } from 'three';
import type { StageShot } from '../../../input/camera';
import type { Mirror } from '../../../state/mirror';
import { hash2 } from '../../coords';
import { decorMatrix } from '../../kitGeometry';
import type { StagedPose } from '../../poses';
import { groundY, type SurfaceReader } from '../../surface';
import { crowd } from '../crowd';
import { fistAt, onFigure } from '../fists';
import { figureOf } from '../founders';
import { type Ground, toward } from '../ground';
import { mine as hands } from '../mine';
import type { Player, Scene, StageNews } from '../scene';
import { inTheLight, type PlateSpot, seeOff, sidesOf } from '../seeOff';
import { holdLamps } from './hold';
import { mine, stepTaper, taperOf, type Taper } from './mine';

export interface LampSpot {
  id: number;
  along: number;
  aside: number;
  /** The middle of its glass, in the world. */
  glass: V3;
}

export interface LampsLayout extends Ground {
  axis: 0 | 1;
  row: number;
  /** In order from the first hand's end. */
  lamps: LampSpot[];
  /** Where a person stands at the k-th lamp from a hand's end; the road before the first is at -1. */
  stands: [{ along: number; aside: number }[], { along: number; aside: number }[]];
  /** The flame in the crock at either end, to take a light from. */
  crocks: [V3, V3];
  /** How long the tapers are (tiles): long enough for the highest glass there is. */
  taper: number;
}

const m4 = new Matrix4();
const v3 = new Vector3();

/** How far before its lamp somebody stands, how far out in the road from it, and where the jar is. */
const SHORT = 0.17;
const OUT = 0.27;
const JAR = [1.35, 1.1, 0.85, 0.6, 0.4] as const;
/** The crock stands a step before the first lamp, at the other side of the road, and its flame this high. */
const CROCK = { along: 0.55, aside: 0.45, flame: 0.41 } as const;

/** A point of the road: `along` it, and `aside` of its middle. */
export function onRoad(l: Pick<LampsLayout, 'axis' | 'row'>, along: number, aside: number): [number, number] {
  return l.axis === 0 ? [along, l.row + 0.5 + aside] : [l.row + 0.5 + aside, along];
}

/** Which way along the road a hand goes. */
const way = (hand: 0 | 1): 1 | -1 => (hand === 0 ? 1 : -1);

/** The glass of a lamp above its foot, by its kit. */
function glassOf(def: string): V3 {
  const d = content.decorById.get(def);
  const kit = d && kitById.get(artKitId(d.art));
  const a = kit?.anchors?.(d?.art.params ? { params: d.art.params } : {});
  return (a?.lights?.[0] as V3 | undefined) ?? [0, 0.55, 0];
}

export function lampsLayout(m: Mirror, d: Pick<Duet, 'things' | 'tile'>): LampsLayout | null {
  const pieces = d.things.slice(1).map((id) => m.decor.get(id));
  if (pieces.length < 3 || pieces.some((p) => !p)) return null;
  const all = pieces as NonNullable<(typeof pieces)[number]>[];
  const [a, b] = [all[0]!, all[all.length - 1]!];
  const axis = Math.abs(a.fx - b.fx) >= Math.abs(a.fz - b.fz) ? 0 : 1;
  const row = axis === 0 ? Math.floor(d.tile / MAP_SIZE) : d.tile % MAP_SIZE;
  let high = 0;
  const lamps = all.map((p): LampSpot => {
    decorMatrix(m, p.fx, p.fz, p.rot, m4, p.def);
    v3.set(...glassOf(p.def)).applyMatrix4(m4);
    high = Math.max(high, v3.y - groundY(m as unknown as SurfaceReader, v3.x, v3.z));
    return { id: p.id, along: alongOf(p, axis), aside: asideOf(p, axis, row), glass: [v3.x, v3.y, v3.z] };
  });
  const mid = lamps[(lamps.length - 1) / 2]!;
  const [x, z] = onRoad({ axis, row }, mid.along, 0);
  const own = ownLamps(lamps.length);
  const stands = ([0, 1] as const).map((hand) => {
    const s = way(hand);
    const at = (k: number): LampSpot => lamps[hand === 0 ? k : lamps.length - 1 - k]!;
    // As far back down the road from the first of them as there is road, or anything else to stand on.
    const back = JAR.find((j) => {
      const [bx, bz] = onRoad({ axis, row }, at(0).along - s * j, 0);
      return m.occupant(Math.floor(bx), Math.floor(bz)) === 0;
    });
    const out = [
      { along: at(0).along - s * (back ?? JAR[JAR.length - 1]!), aside: at(0).aside < 0 ? 0.12 : -0.12 },
    ];
    for (let k = 0; k <= own; k++) {
      const p = at(k);
      const side = p.aside < 0 ? -1 : 1;
      // At the last one they stand to either side of it, face to face.
      const short = k === own ? 0.25 : SHORT;
      out.push({ along: p.along - s * short, aside: p.aside - side * (k === own ? 0.2 : OUT) });
    }
    return out;
  }) as LampsLayout['stands'];
  return {
    x,
    y: groundY(m as unknown as SurfaceReader, x, z),
    z,
    heading: axis === 0 ? Math.PI / 2 : 0,
    axis,
    row,
    lamps,
    stands,
    crocks: ([0, 1] as const).map((hand): V3 => {
      const [cx, , cz] = crockAt({ axis, row }, lamps[hand === 0 ? 0 : lamps.length - 1]!, hand);
      return [cx, groundY(m as unknown as SurfaceReader, cx, cz) + CROCK.flame, cz];
    }) as LampsLayout['crocks'],
    taper: Math.max(0.15, high - 0.5),
  };
}

/** Where the crock of tapers stands at a hand's end of the road, before the first lamp of it. */
export function crockAt(
  l: Pick<LampsLayout, 'axis' | 'row'>,
  first: Pick<LampSpot, 'along' | 'aside'>,
  hand: 0 | 1,
): [x: number, y: number, z: number] {
  const side = first.aside < 0 ? 1 : -1;
  const [x, z] = onRoad(l, first.along - way(hand) * CROCK.along, side * CROCK.aside);
  return [x, 0, z];
}

/** One of the two as they are drawn. */
export interface Holder {
  taper: Taper;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Tiles walked, for the legs, tiles a second now, and tiles still to go. */
  walked: number;
  pace: number;
  near: number;
  /** How far up the arm is, and how far round the flame the other hand. */
  raise: number;
  close: number;
  /** The fist the taper is in, and the flame at the end of it: where, how it leans, how big. */
  fist: V3;
  flame: V3;
  lean: V3;
  size: number;
  flare: number;
}

const newHolder = (t: Taper): Holder => ({
  taper: t,
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  walked: 0,
  pace: 0,
  near: 0,
  raise: 0,
  close: 0,
  fist: [0, 0, 0],
  flame: [0, 0, 0],
  lean: [0, 0, 0],
  size: 0,
  flare: 0,
});

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How hard it blows at a count (0 to 1), from the first stir of it to the last. */
export function windAt(gust: number, count: number): number {
  if (gust < 0 || count < 0) return 0;
  const t = count - gust;
  const { lasts } = LAMPS.gust;
  return smooth((t + 5) / 6) * (1 - smooth((t - lasts + 2) / 6));
}

export class LampsScene implements Scene {
  readonly holders: [Holder, Holder];
  /** How brightly each lamp burns (0 to 1), and how lately it caught (1 the instant it did). */
  readonly glow: number[];
  readonly flash: number[];
  private readonly burning: Set<number>;
  /** The wind now, and which way along the road it goes. */
  wind = 0;
  readonly blows: 1 | -1;
  /** Seconds since the last lamp took (-1 before), and since the plate went up. */
  up = -1;
  private off: number;
  private seen: [Taper, Taper] | null;
  private gust: number;
  private clock: number;

  constructor(
    private readonly mirror: Mirror,
    readonly ground: LampsLayout,
    d: Duet,
    readonly plate: PlateSpot | null,
    before: LampsScene | null = null,
  ) {
    this.holders = before?.holders ?? [newHolder(taperOf(d, 0)), newHolder(taperOf(d, 1))];
    this.glow = before?.glow ?? ground.lamps.map(() => 0);
    this.flash = before?.flash ?? ground.lamps.map(() => 0);
    this.burning = before?.burning ?? new Set();
    this.up = before?.up ?? -1;
    this.off = before?.off ?? 0;
    this.seen = before?.seen ?? null;
    this.gust = before?.gust ?? -1;
    this.clock = before?.clock ?? 0;
    this.blows = hash2(d.tile, 3, 9) < 0.5 ? 1 : -1;
    if (!before) for (const i of [0, 1] as const) this.stand(i, Math.max(0, d.count), 0);
  }

  /** Whose shoulder this screen looks over. */
  get eyes(): 0 | 1 {
    return hands.hand ?? 0;
  }

  /** The index of a hand's k-th lamp in the row. */
  private index(hand: 0 | 1, k: number): number {
    return hand === 0 ? k : this.ground.lamps.length - 1 - k;
  }

  /** Counts a hand takes from its last lamp to its k-th (the sim's own reckoning). */
  walkOf(hand: 0 | 1, k: number): number {
    if (k === 0) return DUETS.settle;
    const { lamps } = this.ground;
    const [a, b] = [lamps[this.index(hand, k - 1)]!, lamps[this.index(hand, k)]!];
    return lampWalk(Math.abs(a.along - b.along));
  }

  /** The lamp a hand is at or on its way to. */
  lampFor(hand: 0 | 1): LampSpot {
    const own = ownLamps(this.ground.lamps.length);
    return this.ground.lamps[this.index(hand, Math.min(own, this.holders[hand].taper.lit))]!;
  }

  /** How many of them burn. */
  get lit(): number {
    return this.burning.size;
  }

  /**
   * What a hand's flame is wanted at: the glass of the lamp they have come to, or, with it out, the last
   * light behind them. Null while they are on their way to it.
   */
  wants(hand: 0 | 1): V3 | null {
    const h = this.holders[hand];
    const own = ownLamps(this.ground.lamps.length);
    const k = Math.min(own, h.taper.lit);
    if (h.taper.burns) return h.near < 0.09 ? this.lampFor(hand).glass : null;
    if (h.near > 0.3) return null;
    return k > 0 ? this.ground.lamps[this.index(hand, k - 1)]!.glass : this.ground.crocks[hand];
  }

  step(d: Duet, count: number, dt: number): StageNews[] {
    const news: StageNews[] = [];
    this.clock += dt;
    if (this.plate) this.off += dt;
    const over = count < 0;
    const own = ownLamps(d.beats);
    const seen = this.seen;
    const now = ([0, 1] as const).map((i) => {
      if (i !== hands.hand || over) return taperOf(d, i);
      const what = stepTaper(d, i, count, (k) => this.walkOf(i, k));
      if (what) news.push({ what, hand: i });
      return { ...mine.taper! };
    }) as [Taper, Taper];
    // The other hand's news is the relay's.
    for (const i of [0, 1] as const) {
      if (!seen || (i === hands.hand && !over)) continue;
      if (now[i].lit > seen[i].lit) news.push({ what: 'lit', hand: i });
      if (!now[i].burns && seen[i].burns) news.push({ what: 'out', hand: i });
      if (now[i].burns && !seen[i].burns) news.push({ what: 'again', hand: i });
    }
    this.seen = now;
    const done = d.beat >= d.beats;
    if (done && this.up < 0) {
      this.up = 0;
      news.push({ what: 'last' });
    } else if (this.up >= 0) this.up += dt;

    const gust = d.data[LAMPS_AT.gust]!;
    this.wind = over ? toward(this.wind, 0, 0.3, dt) : windAt(gust, count);
    if (gust >= 0 && gust !== this.gust && count >= gust - LAMPS.gust.warned && count < gust + 6) {
      this.gust = gust;
      news.push({ what: 'wind' });
    }

    for (const i of [0, 1] as const) {
      this.holders[i].taper = now[i];
      this.stand(i, over ? d.count : count, dt);
    }
    // The glass: a spark while a flame is at the wick, and then all of it, with a leap as it takes.
    const count0 = over ? d.count : count;
    const first = seen === null;
    let held = first;
    this.ground.lamps.forEach((_, j) => {
      const lit = done || j < now[0].lit || j > this.ground.lamps.length - 1 - now[1].lit;
      const middle = j === own;
      let spark = 0;
      for (const i of [0, 1] as const)
        if (this.index(i, now[i].lit) === j && now[i].does === LAMP_DOES.wick)
          spark += clamp01((count0 - now[i].since) / (middle ? LAMPS.together * 2 : LAMPS.takes)) * 0.3;
      if (lit && !this.burning.has(j)) {
        this.burning.add(j);
        this.flash[j] = first ? 0 : 1;
        if (first) this.glow[j] = 1;
        held = true;
      }
      this.glow[j] = toward(this.glow[j]!, lit ? 1 : spark, lit ? 0.12 : 0.05, dt);
      this.flash[j] = this.flash[j]! * Math.exp(-dt / 0.28);
    });
    if (held) {
      const { lamps } = this.ground;
      holdLamps(
        lamps.map((p) => p.id),
        [...this.burning].map((j) => lamps[j]!.id),
      );
    }
    return news;
  }

  /**
   * Which way somebody turns with a flame to keep: their back to the wind, and so round to whoever is
   * following them, or as far round as shows what they have in their hands.
   */
  private lee(i: 0 | 1, lamp: LampSpot): number {
    const s = way(i);
    const turned = this.blows === -s ? 2.55 : 1.95;
    const [a, b] = [Math.cos(turned) * s, Math.sin(turned) * (lamp.aside < 0 ? 1 : -1)];
    return this.ground.axis === 0 ? Math.atan2(a, b) : Math.atan2(b, a);
  }

  /** Puts one of the two where they are at a count, and their flame where it is. */
  private stand(i: 0 | 1, count: number, dt: number): void {
    const h = this.holders[i];
    const t = h.taper;
    const l = this.ground;
    const own = ownLamps(l.lamps.length);
    const k = Math.min(own, t.lit);
    const from = l.stands[i][k]!;
    const to = l.stands[i][k + 1]!;
    // Along the road at an even pace and across it in a curve; back the same way to fetch a light.
    // Nobody walks with both hands round a flame.
    const now = t.does === LAMP_DOES.shelter ? Math.min(count, Math.max(t.since, 0)) : count;
    const u = t.burns ? clamp01(1 - (t.there - now) / this.walkOf(i, k)) : 0;
    const across = smooth(u);
    const [gx, gz] = onRoad(
      l,
      from.along + (to.along - from.along) * u,
      from.aside + (to.aside - from.aside) * across,
    );
    const first = dt === 0;
    const far = Math.hypot(gx - h.x, gz - h.z);
    // Never faster than somebody could go with a lit taper, or run back with one that is out.
    const most = first ? 1e9 : (t.burns ? 2.4 : 2.1) * dt;
    const step = Math.min(far, most);
    const nx = far > 1e-5 ? h.x + ((gx - h.x) * step) / far : h.x;
    const nz = far > 1e-5 ? h.z + ((gz - h.z) * step) / far : h.z;
    const moved = first ? 0 : Math.hypot(nx - h.x, nz - h.z);
    h.pace = first ? 0 : toward(h.pace, moved / Math.max(dt, 1e-3), 0.08, dt);
    h.walked += moved;
    const lamp = this.lampFor(i);
    const behind = k > 0 ? l.lamps[this.index(i, k - 1)]!.glass : l.crocks[i];
    const shut = t.does === LAMP_DOES.shelter;
    const mineToo = i === hands.hand && mine.aim !== null;
    const face = shut
      ? this.lee(i, lamp)
      : h.pace > 0.25 && far > 0.02
        ? Math.atan2(gx - h.x, gz - h.z)
        : mineToo && t.burns
          ? Math.atan2(mine.aim![0] - nx, mine.aim![2] - nz)
          : Math.atan2((t.burns ? lamp.glass : behind)[0] - nx, (t.burns ? lamp.glass : behind)[2] - nz);
    h.x = nx;
    h.z = nz;
    const [ex, ez] = onRoad(l, (t.burns ? to : from).along, (t.burns ? to : from).aside);
    h.near = Math.hypot(ex - nx, ez - nz);
    h.y = groundY(this.mirror as unknown as SurfaceReader, nx, nz);
    h.heading += first ? turn(h.heading, face) : turn(h.heading, face) * (1 - Math.exp(-dt / 0.11));

    const wick = t.does === LAMP_DOES.wick;
    const back = t.does === LAMP_DOES.back;
    const aim = mineToo && !shut ? mine.aim! : null;
    const reach = (p: V3): number =>
      clamp01(1.25 - Math.hypot(p[0] - lamp.glass[0], p[1] - lamp.glass[1], p[2] - lamp.glass[2]) / 0.42);
    const up = wick || back ? 1 : aim ? reach(aim) : 0;
    h.raise = toward(h.raise, up, 0.1, dt || 1);
    h.close = toward(h.close, shut ? 1 : 0, 0.075, dt || 1);

    // The flame: at the end of the taper, which points where it is wanted.
    const fist = onFigure(
      h,
      h.y,
      h.close > 0.02
        ? mix(fistAt(TASK.taper, -1, h.raise), fistAt(TASK.shelter, -1, h.close), h.close)
        : fistAt(TASK.taper, -1, h.raise),
    );
    h.fist = fist;
    const goal = wick ? lamp.glass : back ? behind : aim;
    const sway = Math.sin(h.walked * 17) * 0.012 * Math.min(1, h.pace);
    const rest: V3 = [
      fist[0] + Math.sin(h.heading) * l.taper * 0.3 + sway,
      fist[1] + l.taper * (0.94 - 0.2 * h.close),
      fist[2] + Math.cos(h.heading) * l.taper * 0.3,
    ];
    let want = rest;
    if (goal) {
      const dx = goal[0] - fist[0];
      const dy = Math.max(0.02, goal[1] - fist[1]);
      const dz = goal[2] - fist[2];
      const g = Math.hypot(dx, dy, dz);
      const r = wick || back ? g : Math.min(g, l.taper);
      want = [fist[0] + (dx * r) / g, fist[1] + (dy * r) / g, fist[2] + (dz * r) / g];
    }
    const tau = first ? 0.0001 : wick || back ? 0.045 : 0.035;
    const was = h.flame;
    const flame: V3 = [
      toward(was[0], want[0], tau, dt || 1),
      toward(was[1], want[1], tau, dt || 1),
      toward(was[2], want[2], tau, dt || 1),
    ];
    const speed = first ? 0 : Math.hypot(flame[0] - was[0], flame[2] - was[2]) / Math.max(dt, 1e-3);
    const [wx, wz] = l.axis === 0 ? [this.blows, 0] : [0, this.blows];
    const open = this.wind * (1 - 0.85 * h.close);
    if (!first) {
      h.lean = [
        toward(h.lean[0], (was[0] - flame[0]) / dt / 3.2 + wx * open * 1.25, 0.07, dt),
        0,
        toward(h.lean[2], (was[2] - flame[2]) / dt / 3.2 + wz * open * 1.25, 0.07, dt),
      ];
    }
    h.flame = flame;
    h.flare *= Math.exp(-dt / 0.3);
    const burn = !t.burns ? 0 : 1 + h.close * 0.18 - Math.min(0.42, speed * 0.12) - open * 0.5;
    h.size = toward(h.size, burn, t.burns ? 0.07 : 0.03, dt || 1);
  }

  shot(_d: Duet, hand: 0 | 1 | null): StageShot {
    const l = this.ground;
    const i = hand ?? 0;
    const s = way(i);
    const h = this.holders[i];
    const at = (along: number, aside: number, y: number): V3 => {
      const [x, z] = onRoad(l, along, aside);
      return [x, y, z];
    };
    const mid = l.lamps[(l.lamps.length - 1) / 2]!;
    if (this.up > 0.9)
      // From over one's own end of it, the whole road alight.
      return {
        eye: at(mid.along - s * 4.6, 0.35, l.y + 2.05),
        look: at(mid.along + s * 1.4, 0, l.y + 0.3),
        ease: 2.1,
      };
    const along = l.axis === 0 ? h.x : h.z;
    const aside = (l.axis === 0 ? h.z : h.x) - l.row - 0.5;
    const lamp = this.lampFor(i);
    const side = lamp.aside < 0 ? -1 : 1;
    const last = h.taper.lit >= ownLamps(l.lamps.length);
    if (last) return this.across(i, -side * 0.72, 1.35);
    // On down the road; and at whoever has their back to the wind, for as long as they do.
    const c = h.close;
    return {
      eye: at(along - s * 1.5, aside * 0.45 - side * 0.34, h.y + 0.68),
      look: at(along + s * (1.5 - 0.9 * c), aside * (0.35 + 0.5 * c) + side * 0.1 * (1 - c), h.y + 0.43),
      ease: 0.5,
    };
  }

  over(hand: 0 | 1 | null): { from: V3; or: StageShot[] } {
    const l = this.ground;
    const i = hand ?? 0;
    if (this.up > 0.9) return { from: [l.x, l.y + 0.6, l.z], or: [this.behind(i, 0, 3.4, 2.4)] };
    const h = this.holders[i];
    const side = this.lampFor(i).aside < 0 ? -1 : 1;
    const from: V3 = [h.x, h.y + 0.45, h.z];
    if (h.taper.lit >= ownLamps(l.lamps.length))
      // The last of them from either side, and nearer or farther off, whichever has no lamp in the lens.
      return {
        from,
        or: [
          [0.72, 1.35],
          [-0.3, 1.2],
          [1, 1],
          [-0.72, 1.1],
          [0.5, 0.95],
          [-0.5, 0.8],
        ].map(([a, b]) => this.across(i, a! * side, b!)),
      };
    return {
      from,
      or: [
        this.behind(i, 0, 1.5, 0.72),
        this.behind(i, -side * 0.5, 1.2, 0.8),
        this.behind(i, side * 0.3, 1.45, 0.7),
        this.behind(i, -side * 0.1, 1, 0.95),
        this.behind(i, side * 0.6, 1.9, 1),
      ],
    };
  }

  /** Over one's shoulder at the lamp in the middle and the other face behind it. */
  private across(i: 0 | 1, aside: number, back: number): StageShot {
    const l = this.ground;
    const h = this.holders[i];
    const s = way(i);
    const mid = l.lamps[(l.lamps.length - 1) / 2]!;
    const along = l.axis === 0 ? h.x : h.z;
    const own = (l.axis === 0 ? h.z : h.x) - l.row - 0.5;
    const [ex, ez] = onRoad(l, along - s * back, own + aside);
    const [lx, lz] = onRoad(l, mid.along + s * 0.16, mid.aside * 0.55);
    return { eye: [ex, h.y + 0.62, ez], look: [lx, h.y + 0.44, lz], ease: 0.8 };
  }

  /** From `back` tiles behind one of them and `aside` of the road's middle, looking on down the road. */
  private behind(i: 0 | 1, aside: number, back: number, high: number): StageShot {
    const l = this.ground;
    const h = this.holders[i];
    const s = way(i);
    const along = this.up > 0.9 ? l.lamps[(l.lamps.length - 1) / 2]!.along : l.axis === 0 ? h.x : h.z;
    const y = this.up > 0.9 ? l.y : h.y;
    const [ex, ez] = onRoad(l, along - s * back, aside);
    const [lx, lz] = onRoad(l, along + s * 1.5, aside * 0.3);
    return { eye: [ex, y + high, ez], look: [lx, y + 0.42, lz], ease: this.up > 0.9 ? 2.1 : 0.5 };
  }

  people(m: Mirror, d: Duet): Player[] {
    const l = this.ground;
    const out: Player[] = [];
    const { plate } = this;
    for (const i of [0, 1] as const) {
      const id = figureOf(d, i);
      if (!id) continue;
      const h = this.holders[i];
      const stood = { x: h.x, z: h.z, heading: h.heading };
      out.push({
        id,
        ...stood,
        pose: () => {
          if (plate) {
            const both = this.holders.map((p) => ({ x: p.x, z: p.z, heading: p.heading })) as [
              typeof stood,
              typeof stood,
            ];
            return seeOff(plate, both[i], sidesOf(plate, ...both)[i], this.off);
          }
          return holding(h);
        },
      });
    }
    // Whoever has the lamps to do as a rule has brought nothing to do tonight, and stands by the last of them.
    const mid = l.lamps[(l.lamps.length - 1) / 2]!;
    const side = mid.aside < 0 ? -1 : 1;
    const lighter = d.things[0] ?? 0;
    if (lighter && !out.some((p) => p.id === lighter)) {
      const [x, z] = onRoad(l, mid.along + 0.12, mid.aside + side * 0.42);
      const [tx, tz] = onRoad(l, mid.along, 0);
      const heading = Math.atan2(tx - x, tz - z);
      out.push({
        id: lighter,
        x,
        z,
        heading,
        pose: () => ({
          x,
          z,
          heading,
          motion: this.up > 0.6 && this.up < 9 ? MOTION.clap : AgentAnim.idle,
          phase: 0,
        }),
      });
    }
    const busy = new Set(out.map((p) => p.id));
    // At their doors, both sides of the road, looking across it.
    const spots: { at: [number, number]; j: number }[] = [];
    l.lamps.forEach((p, j) => {
      const s = p.aside < 0 ? -1 : 1;
      for (const [da, ds] of [
        [0.75, -s * 1.3],
        [-0.7, s * 1.42],
        [0.2, -s * 0.98],
        [1.1, s * 1.05],
        [-1.2, -s * 1.1],
      ] as const)
        spots.push({ at: [l.axis === 0 ? -ds : ds, p.along + da - mid.along], j });
    });
    spots.sort((a, b) => Math.abs(a.j - (l.lamps.length - 1) / 2) - Math.abs(b.j - (l.lamps.length - 1) / 2));
    const seen = crowd(
      m,
      l,
      spots.map((s) => s.at),
      [0, 0],
      busy,
      14,
    );
    for (const w of seen) {
      if (inTheLight(plate, w)) continue;
      // Each looks at the road in front of them, and claps when the lamp by them comes on.
      const along = l.axis === 0 ? w.x : w.z;
      let j = 0;
      l.lamps.forEach((p, q) => {
        if (Math.abs(p.along - along) < Math.abs(l.lamps[j]!.along - along)) j = q;
      });
      const [tx, tz] = onRoad(l, along + (hash2(w.id, 5, 11) - 0.5) * 1.6, 0);
      const heading = Math.atan2(tx - w.x, tz - w.z);
      out.push({
        id: w.id,
        x: w.x,
        z: w.z,
        heading,
        pose: () => ({
          x: w.x,
          z: w.z,
          heading,
          motion:
            (this.flash[j]! > 0.02 && w.own > 0.35) || (this.up > 0.3 + w.own && this.up < 7 + w.own * 3)
              ? MOTION.clap
              : AgentAnim.idle,
          phase: 0,
        }),
      });
    }
    return out;
  }

  spots(): Record<string, readonly [number, number, number]> {
    const i = hands.hand ?? 0;
    const h = this.holders[i];
    const s = way(i);
    const l = this.ground;
    const aside = (l.axis === 0 ? h.z : h.x) - l.row - 0.5;
    const lamp = this.lampFor(i);
    const side = lamp.aside < 0 ? -1 : 1;
    const [x, z] = onRoad(l, (l.axis === 0 ? h.x : h.z) - s * 0.1, aside - side * 0.42);
    const over = (p: Holder): [number, number, number] => [p.x, p.y + 0.64, p.z];
    return { own: [x, h.y + 0.3, z], 'hand-0': over(this.holders[0]), 'hand-1': over(this.holders[1]) };
  }
}

const mix = (a: V3, b: V3, u: number): V3 => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
  a[2] + (b[2] - a[2]) * u,
];

const STRIDE = 0.36;

function holding(h: Holder): StagedPose {
  const at = { x: h.x, z: h.z, heading: h.heading };
  if (h.pace > 0.3) return { ...at, motion: AgentAnim.walk, phase: (h.walked / STRIDE) * Math.PI * 2 };
  if (h.close > 0.03) return { ...at, motion: MOTION.task, kind: TASK.shelter, phase: h.close };
  return { ...at, motion: MOTION.task, kind: TASK.taper, phase: h.raise };
}
