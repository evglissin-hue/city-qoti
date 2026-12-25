// The evening walk as it is drawn (docs/spec/23-two-at-the-table.md, 3): who is out, where each of them is
// this frame and how they stand there, from the Mirror's walk and the tick alone. The layer that draws the
// figures and the camera behind them both ask here, so they never disagree.
import { WALK } from '@qoti/content';
import {
  AGENT_STRIDE,
  DECOR_ROTATIONS,
  MAP_SIZE,
  TILE_FP,
  walkArrives,
  walkerSince,
  walkStep,
  type SeatId,
  type Sight,
  type Walk,
} from '@qoti/sim';
import { turnTo, type Tall } from '../input/stroll';
import type { Mirror } from '../state/mirror';
import { hourOfTick } from './doingPoses';
import {
  dogWith,
  NOBODY,
  outOfDoors,
  placeCompany,
  planCompany,
  without,
  type Company,
  type CompanyPlan,
} from './strollCompany';
import { SEAT_PIECES } from './sitting';
import { sideOf, StrollPath, type OnPath } from './strollPath';
import { standsBy } from './strollGround';
import { groundY } from './surface';
import { TickPlayback } from './tickPlayback';

/** One of the people out on the walk. */
export interface Stroller {
  /** A seat, or the resident who came along. */
  who: { seat: SeatId } | { resident: number };
  /** Which side of the way they walk (tiles, right is positive). */
  side: number;
  x: number;
  z: number;
  heading: number;
  /** On their feet and going; else standing or sitting. */
  walking: boolean;
  /** How far into sitting down (0 to 1), and the seat's top. */
  sit: number;
  seatY: number;
  /** How much of them is there: they come and go in a moment. */
  shown: number;
}

/** How high over the ground a thing to notice is looked at, and how far off the middle of a road. */
export const SIGHT_HEIGHT = 0.32;
const EDGE = 0.4;
/** A thing about a house is looked at by its door or its wall, at the height of a latch. */
const LATCH = 0.46;
const TO_DOOR = 0.32;
const OFF_WALL = 0.66;
/** And a thing about a place on the side of it that the street is, since its middle may be a tree. */
const OFF_PLACE = 0.7;
const STREET_NEAR = 6;
/** And how far off, by the way the crow flies (tiles). */
const SEES = 7;
const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** The middle of a tile, in the world. */
export function tileMiddle(tile: number): { x: number; z: number } {
  return { x: (tile % MAP_SIZE) + 0.5, z: Math.floor(tile / MAP_SIZE) + 0.5 };
}

/** Ticks it takes to sit down once they are there. */
const SIT_TICKS = 5;
/** Ticks somebody who joins half way takes to catch up, from this many steps behind. */
const CATCH_UP = 12;
const BEHIND = 3;

interface Seated {
  x: number;
  z: number;
  y: number;
  heading: number;
}

/** Where the two of you sit, as one thing to look at: its middle, and the way you look from it. */
export interface Bench {
  x: number;
  z: number;
  heading: number;
}

export class StrollScene {
  private readonly playback = new TickPlayback();
  /** Debug only: holds the walk at a step of its way, wherever the clock is, for pictures. */
  pin: number | null = null;
  /** The tick on the picture, with its fraction. */
  tick = Number.NaN;
  private path: StrollPath | null = null;
  private pathOf: readonly number[] | null = null;
  private wayKey = '';
  private decorAt = -1;
  private layersAt = -1;
  /** What stands by the way as tall as an eye (posts, trees), for the camera to look past. */
  talls: readonly Tall[] = [];
  readonly folk: Stroller[] = [];
  /** Who else is about: children who have fallen in, and a street that has come out for you. */
  readonly company: Company[] = [];
  private plan: CompanyPlan = NOBODY;
  private planOf = '';
  private looked = -1;
  private readonly spot: OnPath = { x: 0, z: 0, heading: 0 };

  constructor(private readonly mirror: Mirror) {}

  /** The walk that is out, or null (one still being laid is not out). */
  get walk(): Walk | null {
    const w = this.mirror.walk.value?.now ?? null;
    return w && w.stage !== 'way' ? w : null;
  }

  /** The step of the way it is at. */
  get step(): number {
    const w = this.walk;
    return w && Number.isFinite(this.tick) ? walkStep(w, this.tick) : 0;
  }

  get line(): StrollPath | null {
    return this.path;
  }

  /** Once a frame, before the camera and the figures: moves the clock on and puts everybody where they are. */
  advance(dt: number): void {
    const m = this.mirror;
    this.playback.push(m.agents.t, m.tick.value);
    this.tick = this.playback.advance(dt);
    if (!Number.isFinite(this.tick)) this.tick = m.tick.value;
    const w = this.walk;
    if (w && this.pin !== null)
      this.tick = w.since + (this.pin * (walkArrives(w) - w.since)) / Math.max(1, w.way.length - 1);
    this.folk.length = 0;
    this.company.length = 0;
    if (!w) {
      this.path = null;
      this.pathOf = null;
      this.wayKey = this.planOf = '';
      this.plan = NOBODY;
      return;
    }
    if (w.way !== this.pathOf || m.decorRevision !== this.decorAt || m.layerRevision !== this.layersAt) {
      this.pathOf = w.way;
      this.decorAt = m.decorRevision;
      this.layersAt = m.layerRevision;
      const by = standsBy(m, w.way);
      const key = `${w.way.join(',')}|${by.key}`;
      if (key !== this.wayKey) {
        this.wayKey = key;
        this.path = new StrollPath(w.way, by.round);
        this.talls = by.talls;
      }
    }
    this.place(w);
    this.withYou(w);
  }

  /** The children and the open doors: planned once a way, less whoever the sim has sent out of doors since. */
  private withYou(w: Walk): void {
    const m = this.mirror;
    const path = this.path!;
    const key = `${this.wayKey}|${w.since}|${w.lap ?? ''}`;
    if (key !== this.planOf) {
      this.planOf = key;
      this.looked = m.agents.t;
      const out = outOfDoors(m.agents.latest, AGENT_STRIDE);
      if (w.companion !== undefined) out.add(w.companion);
      this.plan = planCompany(m, w, path, out, (step) => hourOfTick(w.since + step * WALK.pace));
    } else if (m.agents.t - this.looked >= 10) {
      this.looked = m.agents.t;
      this.plan = without(this.plan, outOfDoors(m.agents.latest, AGENT_STRIDE));
    }
    const step = walkStep(w, this.tick);
    placeCompany(this.plan, path, step, this.tick >= w.since && step < path.end, this.company);
  }

  /** Where a household's dog is to keep while it goes along with you, or null while it is about its own day. */
  dogWith(household: number): (OnPath & { walking: boolean }) | null {
    const w = this.walk;
    if (!w || !this.path || !this.plan.dog) return null;
    const at = dogWith(this.plan, this.path, this.step, household);
    return at && { ...at, walking: this.tick >= w.since && this.step < this.path.end };
  }

  private place(w: Walk): void {
    const path = this.path!;
    const step = walkStep(w, this.tick);
    const two = w.walkers.length + (w.companion !== undefined ? 1 : 0) > 1;
    const going = this.tick >= w.since && step < path.end;
    const places = this.seats(w);
    const add = (who: Stroller['who'], slot: 0 | 1, from: number): void => {
      const side = sideOf(slot, !two);
      // Whoever joins half way comes up from behind, a little quicker than the rest.
      const since = from > 0 ? walkerSince(w, from, this.tick) : CATCH_UP;
      const late = Math.max(0, 1 - since / CATCH_UP);
      const at = path.beside(step - late * BEHIND, side, this.spot);
      const s: Stroller = {
        who,
        side,
        x: at.x,
        z: at.z,
        heading: at.heading,
        walking: going || late > 0,
        sit: 0,
        seatY: 0,
        shown: Math.min(1, from > 0 ? since / 3 : 1),
      };
      const seat = places?.[two ? slot : 0];
      if (seat && w.sat >= 0) {
        const u = Math.min(1, Math.max(0, (this.tick - w.sat) / SIT_TICKS));
        const k = u * u * (3 - 2 * u);
        s.x += (seat.x - s.x) * k;
        s.z += (seat.z - s.z) * k;
        s.heading = turn(s.heading, seat.heading, k);
        s.sit = k;
        s.seatY = seat.y;
        s.walking = u < 0.4;
      }
      this.folk.push(s);
    };
    const first = w.walkers[0];
    for (const x of w.walkers) add({ seat: x.seat }, w.walkers.length > 1 && x !== first ? 1 : 0, x.from);
    if (w.companion !== undefined) add({ resident: w.companion }, 1, 0);
  }

  /**
   * The two places on the seat at the end of the way, in the world, the first of them for whoever walks on
   * the left, so that nobody crosses over. Null without a seat, or with one nobody has yet found out how to
   * sit on: then you stand by it.
   */
  seats(w: Walk): [Seated, Seated] | null {
    const d = w.seat === undefined ? undefined : this.mirror.decor.get(w.seat);
    const kit = d && SEAT_PIECES.get(d.def);
    if (!d || !kit || kit.places.length < 2) return null;
    const angle = (-d.rot * 2 * Math.PI) / DECOR_ROTATIONS;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = d.fx / TILE_FP;
    const z = d.fz / TILE_FP;
    const [a, b] = kit.places.slice(0, 2).map(([lx, lz, fx, fz]) => ({
      x: x + lx * c + lz * s,
      z: z - lx * s + lz * c,
      y: kit.top,
      heading: Math.atan2(fx * c + fz * s, -fx * s + fz * c),
    })) as [Seated, Seated];
    const path = this.path;
    if (!path) return [a, b];
    const left = path.beside(path.end, sideOf(0, false), { x: 0, z: 0, heading: 0 });
    return Math.hypot(a.x - left.x, a.z - left.z) <= Math.hypot(b.x - left.x, b.z - left.z) ? [a, b] : [b, a];
  }

  /** The seat as the camera looks at it: at the two of you, along the way you look (or across a table). */
  get bench(): Bench | null {
    const w = this.walk;
    const places = w && this.seats(w);
    if (!w || !places) return null;
    const [a, b] = places;
    if (w.walkers.length + (w.companion !== undefined ? 1 : 0) < 2) return a;
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const off = turnTo(a.heading, b.heading);
    return Math.abs(off) < Math.PI / 2
      ? { ...mid, heading: a.heading + off / 2 }
      : { ...mid, heading: Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2 };
  }

  /**
   * Where a thing to notice catches the light, and where its tag stands after: by the door when it is about a
   * house, else at the edge of the road when it is on one, on the side that is not road, a little over the
   * ground.
   */
  sightPoint(s: Pick<Sight, 'tile' | 'subject'>): { x: number; y: number; z: number } {
    const m = this.mirror;
    let { x, z } = tileMiddle(s.tile);
    const by = (dx: number, dz: number): number => m.occupant(Math.floor(x) + dx, Math.floor(z) + dz);
    if (s.subject.startsWith('building:')) {
      const id = Number.parseInt(s.subject.slice('building:'.length), 10);
      const inside = by(0, 0) === id;
      const side = SIDES.find(([dx, dz]) => (inside ? by(dx, dz) === 0 : by(dx, dz) === id));
      if (side) {
        x += side[0] * (inside ? OFF_WALL : TO_DOOR);
        z += side[1] * (inside ? OFF_WALL : TO_DOOR);
        return { x, y: groundY(m, x, z) + LATCH, z };
      }
    }
    if (/^(site|seats):/.test(s.subject)) {
      const way = this.toStreet(s.tile);
      if (way) {
        x += way.x * OFF_PLACE;
        z += way.z * OFF_PLACE;
        return { x, y: groundY(m, x, z) + SIGHT_HEIGHT, z };
      }
    }
    const road = (dx: number, dz: number): boolean =>
      (m.layers.road[s.tile + dz * MAP_SIZE + dx] ?? 0) !== 0 || by(dx, dz) !== 0;
    if (road(0, 0)) {
      const side = SIDES.find(([dx, dz]) => !road(dx, dz)) ?? SIDES[(s.tile * 7) % 4]!;
      x += side[0] * EDGE;
      z += side[1] * EDGE;
    }
    return { x, y: groundY(m, x, z) + SIGHT_HEIGHT, z };
  }

  /** The way from a tile to the nearest road, one long; null with none near. */
  private toStreet(tile: number): { x: number; z: number } | null {
    const road = this.mirror.layers.road;
    let best: { x: number; z: number } | null = null;
    let near = STREET_NEAR + 1;
    for (let dz = -STREET_NEAR; dz <= STREET_NEAR; dz++)
      for (let dx = -STREET_NEAR; dx <= STREET_NEAR; dx++) {
        const d = Math.hypot(dx, dz);
        if (d === 0 || d >= near || !road[tile + dz * MAP_SIZE + dx]) continue;
        near = d;
        best = { x: dx / d, z: dz / d };
      }
    return best;
  }

  /** Whether a thing can be seen from where the walk is: near enough, and with no house in between. */
  canSee(s: Pick<Sight, 'tile' | 'subject'>): boolean {
    if (!this.path) return false;
    const from = this.path.at(this.step, this.spot);
    const to = this.sightPoint(s);
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const n = Math.ceil(Math.hypot(dx, dz) * 4);
    if (n > SEES * 4) return false;
    const own = s.tile;
    for (let i = 1; i < n; i++) {
      const tx = Math.floor(from.x + (dx * i) / n);
      const tz = Math.floor(from.z + (dz * i) / n);
      if (tz * MAP_SIZE + tx !== own && this.mirror.occupant(tx, tz)) return false;
    }
    return true;
  }

  /** The places the two of you are about to sit down on, or sit on: nobody else takes them. */
  get kept(): readonly { x: number; z: number }[] {
    const w = this.walk;
    return w && this.path && this.step > this.path.end - 5 ? (this.seats(w) ?? []) : [];
  }

  /** Where a thing to notice is in the picture (pixels); null when it is behind. */
  sightOnScreen(
    s: Pick<Sight, 'tile' | 'subject'>,
    view: { project(x: number, y: number, z: number): { x: number; y: number; onScreen: boolean } | null },
  ): { x: number; y: number } | null {
    const at = this.sightPoint(s);
    const p = view.project(at.x, at.y, at.z);
    return p && p.onScreen ? { x: p.x, y: p.y } : null;
  }

  /** Where a seat is this frame, or undefined while it is not out. */
  of(seat: SeatId): Stroller | undefined {
    return this.folk.find((f) => 'seat' in f.who && f.who.seat === seat);
  }
}

function turn(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
