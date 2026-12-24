// The life of a pen: who is kept in it, and what they do all day. Pure and seeded, on the Mirror's own
// clock in steps of a fifth of a second from four in the morning, so both laptops watch one ram back off and
// charge at the same moment in the same corner. Whoever looks in halfway through the day has the day played
// up to then in a few milliseconds. The layer (layers/animals.ts) draws it; only breath, jaws and
// tails run on its own clock.
//
// The habits (`habitsOf`) are for finding: a few seconds each, at an hour and a season of
// their own. Rams shove; lambs race of an evening and run to be fed; a cow rubs her neck on the rail; goats
// stand up to the hedge; hens bathe in the dust at noon; a pig lies down in the heat. The cows
// wait at the gate before milking, and the whole pen lies down when tomorrow is wet.
import type { AnimalGuise } from '@qoti/art';
import { hash2 } from './coords';

/** Everyone who is kept. */
export type Stock =
  | 'calf'
  | 'chick'
  | 'cock'
  | 'cow'
  | 'goat'
  | 'goose'
  | 'gosling'
  | 'hen'
  | 'kid'
  | 'lamb'
  | 'pig'
  | 'piglet'
  | 'sheep';

/** The birds go about on two legs, and the hens indoors at night. */
export const isBird = (s: Stock): boolean =>
  s === 'chick' || s === 'cock' || s === 'goose' || s === 'gosling' || s === 'hen';
const roosts = (s: Stock): boolean => s === 'chick' || s === 'cock' || s === 'hen';

/** One of a pen's beasts: what it is and wears, before it does anything. */
export interface Head {
  stock: Stock;
  /** Its breed (or a bird's plumage), which is the farm's, and which map a pied cow wears. */
  breed: number;
  coat: number;
  guise?: AnimalGuise;
  size: number;
  /** The one it keeps by (its mother, the goose before it in the file), by place in the list; -1 for nobody. */
  follows: number;
  ram: boolean;
}

/** The breed a farm keeps (0 to 2), and one of its beasts: about one in fourteen came from somewhere else. */
export function breedOf(building: number, pen: number, i: number, herd: number): number {
  const own = Math.floor(hash2(building, pen, 3) * 3);
  if (herd < 4 || i === 0 || hash2(building * 97 + i, pen, 19) >= 0.07) return own;
  return (own + 1 + Math.floor(hash2(building, i, 23) * 2)) % 3;
}

/**
 * What a sheep wears by the season and the day (1 to 6): its fleece from autumn round to spring's end, the
 * shears' work from summer's second day. A flock of four or more has a ram, of seven or more two.
 */
export function sheepGuise(i: number, flock: number, season: number, day: number): AnimalGuise {
  const ram = (flock >= 4 && i === 1) || (flock >= 7 && i === 4);
  const bare = season === 1 && day >= 2;
  return ram ? (bare ? 'ramShorn' : 'ram') : bare ? 'shorn' : 'fleece';
}

/** The young in a pen: two lambs to three ewes in spring, a calf to three cows in spring and summer (then they have grown). */
export function youngOf(kind: 'cow' | 'sheep', herd: number, season: number): number {
  if (kind === 'sheep') return season === 0 ? Math.round(herd * 0.67) : 0;
  return season <= 1 ? Math.round(herd / 3) : 0;
}

/** Who keeps the hens company in a farmyard, by the farm: nobody, three geese or a pig. */
export function yardGuest(building: number): 'geese' | 'none' | 'pig' {
  const r = hash2(building, 7, 31);
  return r < 0.34 ? 'geese' : r < 0.66 ? 'pig' : 'none';
}

/** Who lives in a pen a kit laid out for `count` of a `kind`, at a season and a day (1 to 6). */
export function stockPen(
  kind: 'cow' | 'hen' | 'sheep',
  count: number,
  building: number,
  pen: number,
  season: number,
  day: number,
  /** The pen's ground in square tiles: the young and a goat come where there is room for them. */
  area = 6,
): Head[] {
  const out: Head[] = [];
  const size = (i: number, lo: number, hi: number): number =>
    lo + hash2(building * 97 + i, pen, 11) * (hi - lo);
  const add = (h: Partial<Head> & { stock: Stock }): number =>
    out.push({ breed: 0, coat: 0, size: 1, follows: -1, ram: false, ...h }) - 1;
  const grown = (rate: number): number => 0.86 + (day - 1 + season * 6) * rate;
  if (kind === 'sheep') {
    for (let i = 0; i < count; i++) {
      const guise = sheepGuise(i, count, season, day);
      add({
        stock: 'sheep',
        breed: breedOf(building, pen, i, count),
        guise,
        size: size(i, 0.94, 1.05),
        ram: guise === 'ram' || guise === 'ramShorn',
      });
    }
    // Lambs go to the ewes in turn; one ewe in the flock has twins.
    const ewes = out.map((h, i) => (h.ram ? -1 : i)).filter((i) => i >= 0);
    const lambs = Math.min(
      youngOf('sheep', count, season),
      Math.max(1, Math.floor((area - count * 0.32) / 0.14)),
    );
    for (let i = 0; i < (season === 0 ? lambs : 0); i++) {
      const mother = ewes[i % ewes.length]!;
      add({ stock: 'lamb', breed: out[mother]!.breed, guise: 'lamb', size: grown(0.05), follows: mother });
    }
    // One flock in four runs with a goat, who is not a sheep and lets it be known.
    if (count >= 3 && area > count * 0.55 && hash2(building, pen, 37) < 0.25)
      add({ stock: 'goat', breed: Math.floor(hash2(building, pen, 41) * 3), size: size(50, 0.95, 1.05) });
    return out;
  }
  if (kind === 'cow') {
    // A smallholding's one cow is a pair of goats at one farm in three.
    if (count === 1 && hash2(building, pen, 43) < 0.34) {
      const breed = Math.floor(hash2(building, pen, 41) * 3);
      add({ stock: 'goat', breed, size: size(0, 0.96, 1.04) });
      add({ stock: 'goat', breed: (breed + 1) % 3, size: size(1, 0.9, 1) });
      if (season === 0) add({ stock: 'kid', breed, size: grown(0.05), follows: 0 });
      return out;
    }
    const first = Math.floor(hash2(building, pen, 29) * 3);
    for (let i = 0; i < count; i++)
      add({
        stock: 'cow',
        breed: breedOf(building, pen, i, count),
        coat: (first + i) % 3,
        size: size(i, 0.95, 1.04),
      });
    for (let i = 0; i < youngOf('cow', count, season); i++)
      add({
        stock: 'calf',
        breed: out[i]!.breed,
        coat: (first + i + 1) % 3,
        guise: 'calf',
        size: grown(0.025),
        follows: i,
      });
    return out;
  }
  // The farmyard: hens of one plumage and a stranger, their cock, a brood in spring, and a guest.
  const plumage = Math.floor(hash2(building, pen, 3) * 4);
  for (let i = 0; i < count; i++)
    add({ stock: 'hen', breed: i === count - 1 ? (plumage + 2) % 4 : plumage, size: size(i, 0.94, 1.06) });
  add({ stock: 'cock', size: size(9, 0.97, 1.05) });
  if (season === 0)
    for (let i = 0; i < 5; i++)
      add({ stock: 'chick', size: grown(0.06) + 0.08 * hash2(building, i, 61), follows: 0 });
  const guest = yardGuest(building);
  if (guest === 'geese') {
    const white = hash2(building, 3, 47) < 0.6 ? 0 : 1;
    let last = -1;
    for (let i = 0; i < 3; i++)
      last = add({
        stock: 'goose',
        breed: white,
        size: i === 0 ? 1.06 : size(20 + i, 0.94, 1),
        follows: last,
      });
    if (season === 0)
      for (let i = 0; i < 3; i++) last = add({ stock: 'gosling', size: grown(0.09), follows: last });
  } else if (guest === 'pig') {
    const breed = Math.floor(hash2(building, 3, 53) * 3);
    const sow = add({ stock: 'pig', breed, size: size(30, 0.95, 1.06) });
    if (season === 0)
      for (let i = 0; i < 4; i++) add({ stock: 'piglet', breed, size: grown(0.04), follows: sow });
  }
  return out;
}

/** A pen in the world: a corner and its two sides. The far side (`v` whole) is the lane's, where the gate is. */
export interface Pen {
  ox: number;
  oz: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
}

/** What a herd knows of its day. */
export interface HerdDay {
  /** The day's number since the calendar began, its season and its day of six. */
  day: number;
  season: number;
  of: number;
  /** The hour the day's rain stops (0 when it is dry, 24 when it never does), and whether tomorrow is wet. */
  dryFrom: number;
  wetTomorrow: boolean;
  hot: boolean;
}

export type HabitKind = 'dust' | 'race' | 'rear' | 'rub' | 'shove' | 'suckle' | 'wallow';

/** A habit on its day: when it starts (the hour), how long it takes (seconds), and who is in it. */
export interface Habit {
  kind: HabitKind;
  at: number;
  seconds: number;
  who: number;
  other: number;
}

/** Seconds of the Mirror's clock to an hour of the valley's, and a step of a herd's life. */
export const HOUR_SECONDS = 20;
export const STEP = 0.2;
/** A herd's day is played from here. */
export const DAWN = 4;

/** A pen's habits on a day, each a few seconds long and few enough to be a find. */
export function habitsOf(heads: readonly Head[], seed: number, d: HerdDay): Habit[] {
  const out: Habit[] = [];
  const r = (k: number): number => hash2(seed * 7 + d.day, k, 67);
  const all = (f: (h: Head) => boolean): number[] =>
    heads.map((h, i) => (f(h) ? i : -1)).filter((i) => i >= 0);
  const pick = (from: number[], k: number): number => from[Math.floor(r(k) * from.length)]!;
  const dryAt = (h: number): boolean => h >= d.dryFrom + 0.25;
  const plan = (kind: HabitKind, at: number, seconds: number, who: number, other = -1): void => {
    // One thing at a time for each of them.
    const end = at + seconds / HOUR_SECONDS;
    const busy = out.some(
      (h) =>
        h.at < end + 0.1 &&
        at < h.at + h.seconds / HOUR_SECONDS + 0.1 &&
        [h.who, h.other].some((i) => i >= 0 && (i === who || i === other)),
    );
    if (!busy) out.push({ kind, at, seconds, who, other });
  };
  const rams = all((h) => h.ram);
  const ewes = all((h) => h.stock === 'sheep');
  // Autumn is when it matters to them; the rest of the year it is a matter of who stands where.
  if (rams.length && ewes.length > 1)
    for (let i = 0; i < (d.season === 2 ? 3 : 1); i++) {
      if (d.season !== 2 && r(1) > 0.66) break;
      const who = rams[0]!;
      const other =
        rams[1] ??
        pick(
          ewes.filter((k) => k !== who),
          2 + i,
        );
      plan('shove', 7 + ((r(5 + i) * 3.2 + i * 3.6) % 10.5), 20, who, other);
    }
  const lambs = all((h) => h.stock === 'lamb' || h.stock === 'kid');
  if (lambs.length > 1 && dryAt(17)) {
    plan('race', 16.9 + r(11) * 0.5, 9, -1);
    if (r(12) < 0.6) plan('race', 18.1 + r(13) * 0.5, 8, -1);
  }
  lambs.forEach((k, i) => {
    for (const [n, h] of [7.5, 11.5, 14.5].entries())
      plan('suckle', h + r(20 + i * 3 + n) * 2, 7, k, heads[k]!.follows);
  });
  for (const k of all((h) => h.stock === 'calf')) plan('suckle', 8 + r(40) * 6, 8, k, heads[k]!.follows);
  const cows = all((h) => h.stock === 'cow');
  if (cows.length && r(50) < 0.6) plan('rub', 9 + r(51) * 5, 8, pick(cows, 52));
  const pigs = all((h) => h.stock === 'pig');
  if (pigs.length) {
    if (d.hot || (d.season === 1 && dryAt(12))) plan('wallow', 12.2 + r(60) * 1.5, 34, pigs[0]!);
    if (r(61) < 0.6) plan('rub', 8 + r(62) * 2.5, 7, pigs[0]!);
  }
  for (const [i, k] of all((h) => h.stock === 'goat').entries())
    if (r(70 + i) < 0.7) plan('rear', 8 + r(73 + i) * 9, 9, k);
  const hens = all((h) => h.stock === 'hen');
  if (hens.length && dryAt(11.5) && d.season !== 3)
    for (let i = 0; i < 2; i++) plan('dust', 11.5 + i * 1.3 + r(80 + i), 12, pick(hens, 82 + i));
  return out.sort((a, b) => a.at - b.at || a.who - b.who);
}

export type Mode = 'act' | 'gone' | 'graze' | 'look' | 'rest' | 'walk';

/** A beast as it lives. */
export interface Beast extends Head {
  i: number;
  x: number;
  z: number;
  heading: number;
  /** Where it was a step ago, for the frames between. */
  px: number;
  pz: number;
  ph: number;
  mode: Mode;
  timer: number;
  tx: number;
  tz: number;
  /** A walk that is a step or two while grazing (the head stays down). */
  nibble: boolean;
  /** Ground covered (tiles; backward steps take off it) and turned on the spot (radians), for the feet. */
  way: number;
  pway: number;
  turned: number;
  pturned: number;
  /** How fast it is going (tiles a second), for the gait. */
  speed: number;
  /** 0 standing, 1 lying down. */
  rest: number;
  prest: number;
  /** The habit it is in, and how far into it (seconds). */
  habit: Habit | null;
  since: number;
  /** Which part of the habit is being shown (see the layer): a lowered head, a blow, on its feet's ends. */
  show: 'blow' | 'brace' | 'dust' | 'feed' | 'none' | 'rear' | 'rub' | 'side';
  rng: number;
}

interface Trait {
  /** Half its length: how much room it wants. */
  room: number;
  walk: number;
  run: number;
}

export const TRAITS: Record<Stock, Trait> = {
  calf: { room: 0.17, walk: 0.2, run: 0.7 },
  chick: { room: 0.018, walk: 0.13, run: 0.4 },
  cock: { room: 0.07, walk: 0.13, run: 0.5 },
  cow: { room: 0.34, walk: 0.15, run: 0.5 },
  goat: { room: 0.19, walk: 0.19, run: 0.8 },
  goose: { room: 0.1, walk: 0.13, run: 0.4 },
  gosling: { room: 0.028, walk: 0.14, run: 0.4 },
  hen: { room: 0.055, walk: 0.11, run: 0.45 },
  kid: { room: 0.1, walk: 0.22, run: 0.8 },
  lamb: { room: 0.1, walk: 0.24, run: 0.75 },
  pig: { room: 0.18, walk: 0.12, run: 0.4 },
  piglet: { room: 0.065, walk: 0.16, run: 0.5 },
  sheep: { room: 0.225, walk: 0.18, run: 0.6 },
};

export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Where a habit takes place: a spot and the way it faces; when both were in their places (seconds into it, -1 not yet); called off. */
interface Ground {
  x: number;
  z: number;
  dx: number;
  dz: number;
  ready: number;
  off: boolean;
}

/** One pen's beasts, lived a step at a time. */
export class HerdLife {
  readonly beasts: Beast[];
  readonly habits: Habit[];
  /** Steps lived since DAWN. */
  steps = 0;
  private readonly lu: number;
  private readonly lv: number;
  /** A shove's ground: its middle and the way from the one to the other. */
  private readonly ring = new Map<Habit, Ground>();

  constructor(
    private readonly heads: readonly Head[],
    readonly pen: Pen,
    readonly seed: number,
    readonly day: HerdDay,
  ) {
    this.lu = Math.hypot(pen.ux, pen.uz) || 1;
    this.lv = Math.hypot(pen.vx, pen.vz) || 1;
    this.habits = habitsOf(heads, seed, day);
    this.beasts = heads.map((h, i) => {
      const [x, z] = this.bed(i, heads.length, day.day, h);
      const heading = hash2(seed + i, day.day, 71) * Math.PI * 2;
      const gone = roosts(h.stock);
      return {
        ...h,
        i,
        x,
        z,
        heading,
        px: x,
        pz: z,
        ph: heading,
        mode: gone ? 'gone' : 'rest',
        timer: 0,
        tx: x,
        tz: z,
        nibble: false,
        way: hash2(seed, i, 73),
        pway: 0,
        turned: 0,
        pturned: 0,
        speed: 0,
        rest: gone ? 0 : 1,
        prest: gone ? 0 : 1,
        habit: null,
        since: 0,
        show: 'none',
        rng: (Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(i * 7919 + day.day + 1, 0x85ebca6b)) >>> 0,
      };
    });
  }

  /** The hour the herd has lived to. */
  get hour(): number {
    return DAWN + (this.steps * STEP) / HOUR_SECONDS;
  }

  /** Lives on to an hour (DAWN to DAWN + 24). */
  liveTo(hour: number): void {
    const want = Math.floor(((hour - DAWN) * HOUR_SECONDS) / STEP);
    while (this.steps < want) this.step();
  }

  private random(b: Beast): number {
    // mulberry32, a stream a beast
    b.rng = (b.rng + 0x6d2b79f5) >>> 0;
    let t = b.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** The point at two shares of the pen's sides. */
  at(a: number, c: number): [number, number] {
    const p = this.pen;
    return [p.ox + p.ux * a + p.vx * c, p.oz + p.uz * a + p.vz * c];
  }

  /** A point's shares of the pen's sides. */
  shares(x: number, z: number): [number, number] {
    const p = this.pen;
    const [rx, rz] = [x - p.ox, z - p.oz];
    return [(rx * p.ux + rz * p.uz) / (this.lu * this.lu), (rx * p.vx + rz * p.vz) / (this.lv * this.lv)];
  }

  /** The nearest point where a beast has room for itself. */
  private inside(b: Head, x: number, z: number): [number, number] {
    const room = TRAITS[b.stock].room * b.size * 0.72 + 0.02;
    const [a, c] = this.shares(x, z);
    const [ma, mc] = [Math.min(0.46, room / this.lu), Math.min(0.46, room / this.lv)];
    return this.at(Math.min(1 - ma, Math.max(ma, a)), Math.min(1 - mc, Math.max(mc, c)));
  }

  /** Where one of `n` lies on the night a day begins: a place of its own on a loose grid, another every night. */
  private bed(i: number, n: number, day: number, h: Head): [number, number] {
    // The hens go in at the barn door, at the back.
    if (roosts(h.stock)) return this.at(0.5, 0.02);
    const j = (k: number): number => hash2(this.seed + i, day, k) - 0.5;
    const to = h.follows >= 0 ? this.heads[h.follows] : undefined;
    if (to) {
      // The young lie against their mothers.
      const [x, z] = this.bed(h.follows, n, day, to);
      const a = j(83) * Math.PI * 2;
      const d = (TRAITS[to.stock].room * to.size + TRAITS[h.stock].room * h.size) * 0.8;
      return this.inside(h, x + Math.sin(a) * d, z + Math.cos(a) * d);
    }
    const beds = this.heads.filter((o) => o.follows < 0 && !roosts(o.stock));
    const m = Math.max(1, beds.length);
    const nx = Math.max(1, Math.min(m, Math.round(Math.sqrt((m * this.lu) / this.lv))));
    const nz = Math.ceil(m / nx);
    const k = (Math.max(0, beds.indexOf(this.heads[i]!)) + Math.floor(hash2(this.seed, day, 79) * m)) % m;
    return this.inside(
      h,
      ...this.at(((k % nx) + 0.5 + j(83) * 0.36) / nx, (Math.floor(k / nx) + 0.5 + j(89) * 0.36) / nz),
    );
  }

  private crowd(b: Beast, x: number, z: number): number {
    let best = Infinity;
    for (const o of this.beasts) {
      if (o === b || o.mode === 'gone') continue;
      // One on its way somewhere is reckoned where it is going.
      const w = o.mode === 'walk';
      best = Math.min(best, Math.hypot((w ? o.tx : o.x) - x, (w ? o.tz : o.z) - z) - TRAITS[o.stock].room);
    }
    return best;
  }

  /** A step toward a place at a pace, turning as it goes and giving the others room. True once there. */
  private go(b: Beast, x: number, z: number, pace: number, near = 0.02): boolean {
    const dx = x - b.x;
    const dz = z - b.z;
    const d = Math.hypot(dx, dz);
    if (d < near) return true;
    let [wx, wz] = [dx / d, dz / d];
    const mine = TRAITS[b.stock].room;
    for (const o of this.beasts) {
      if (o === b || o.mode === 'gone' || (b.follows === o.i && isBird(b.stock))) continue;
      const [ox, oz] = [b.x - o.x, b.z - o.z];
      const gap = Math.hypot(ox, oz) || 1e-3;
      const want = (mine + TRAITS[o.stock].room) * 0.95;
      if (gap >= want || d < want * 0.5) continue;
      // Round it, on the side it is already leaning to.
      const k = ((want - gap) / want) * 1.7;
      const side = Math.sign(ox * wz - oz * wx) || 1;
      wx += (ox / gap) * k + wz * side * k * 0.6;
      wz += (oz / gap) * k - wx * side * k * 0.6;
    }
    const want = Math.atan2(wx, wz);
    const turn = angleDelta(b.heading, want);
    const rate = (isBird(b.stock) ? 5 : pace > TRAITS[b.stock].walk * 1.5 ? 3.4 : 1.3) * STEP;
    const t = Math.max(-rate, Math.min(rate, turn));
    b.heading += t;
    if (Math.abs(turn) < 1) {
      const s = Math.min(d, pace * STEP * (Math.abs(turn) < 0.4 ? 1 : 0.5));
      const [nx, nz] = this.inside(b, b.x + Math.sin(b.heading) * s, b.z + Math.cos(b.heading) * s);
      b.way += Math.hypot(nx - b.x, nz - b.z);
      b.x = nx;
      b.z = nz;
      b.speed = s / STEP;
    } else b.turned += Math.abs(t);
    return false;
  }

  private face(b: Beast, x: number, z: number, rate = 2.4): void {
    const t = angleDelta(b.heading, Math.atan2(x - b.x, z - b.z));
    const s = Math.max(-rate * STEP, Math.min(rate * STEP, t));
    b.heading += s;
    if (Math.abs(s) > 0.02) b.turned += Math.abs(s);
  }

  /** Puts a beast somewhere outright (a scripted push), its feet counting the ground. */
  private set(b: Beast, x: number, z: number, back = false): void {
    [x, z] = this.inside(b, x, z);
    const d = Math.hypot(x - b.x, z - b.z);
    b.way += back ? -d : d;
    b.speed = d / STEP;
    b.x = x;
    b.z = z;
  }

  private step(): void {
    this.steps++;
    const hour = this.hour;
    const { beasts } = this;
    for (const b of beasts) {
      b.px = b.x;
      b.pz = b.z;
      b.ph = b.heading;
      b.pway = b.way;
      b.pturned = b.turned;
      b.prest = b.rest;
      b.speed = 0;
      b.show = 'none';
      b.habit = null;
    }
    const abed = this.abed(hour);
    // The habits first: whoever is in one is out of the day's round while it lasts.
    if (!abed)
      for (const h of this.habits) {
        const since = (hour - h.at) * HOUR_SECONDS;
        if (since < 0 || since >= h.seconds) continue;
        this.play(h, since);
      }
    for (const b of beasts) {
      if (b.habit) {
        b.rest = Math.max(0, b.rest - STEP * 0.5);
        continue;
      }
      if (b.mode === 'act') {
        b.mode = 'look';
        b.timer = 1 + this.random(b) * 2;
      }
      this.live(b, hour, abed);
      // Down and up through the knees at a steady pace, a few seconds each way.
      const down = b.mode === 'rest' ? 1 : 0;
      b.rest += Math.max(-STEP * 0.3, Math.min(STEP * 0.3, down - b.rest));
    }
  }

  private abed(hour: number): boolean {
    return hour >= 20.6 || hour < 5.1;
  }

  /** The day's round of one that is in no habit. */
  private live(b: Beast, hour: number, abed: boolean): void {
    const jitter = hash2(this.seed + b.i, this.day.day, 97);
    const early = b.stock === 'cock' ? 4.7 : 5.1 + jitter * 0.9;
    // A wet day tomorrow: they know it before anyone, and lie down on dry ground while there is some.
    const lead = b.follows >= 0 ? this.beasts[b.follows]!.stock : b.stock;
    const grazer = lead === 'sheep' || lead === 'cow' || lead === 'goat';
    const late = (this.day.wetTomorrow && grazer ? 17.2 : 19.7) + jitter * 0.7;
    const n = this.beasts.length;
    if (hour < early) return;
    if (abed || hour >= late) {
      // To bed: tomorrow's place, or in at the barn door.
      if (b.mode === 'gone' || (b.mode === 'rest' && b.timer > 1e8)) return;
      const [x, z] = this.bed(b.i, n, this.day.day + 1, b);
      if (b.rest > 0.05) {
        // (Up first, if it was lying somewhere else.)
        b.mode = 'look';
        return;
      }
      const pace = TRAITS[b.stock].walk * (roosts(b.stock) ? 1.6 : 1.1);
      if (this.go(b, x, z, pace, 0.05) || hour > late + 1.4) {
        [b.x, b.z] = [x, z];
        b.mode = roosts(b.stock) ? 'gone' : 'rest';
        b.timer = 1e9;
      } else {
        b.mode = 'walk';
        b.nibble = false;
      }
      return;
    }
    if (b.mode === 'gone') {
      b.mode = 'look';
      b.timer = 0.5 + jitter * 2;
    }
    if (b.mode === 'rest' && b.timer > 1e8) b.timer = 0;
    const wet = hour < this.day.dryFrom;
    // The cows at the gate before milking, night and morning.
    if (b.stock === 'cow' && ((hour >= 16.3 && hour < 17.3) || (hour >= 6 && hour < 6.7)) && b.rest < 0.01) {
      const herd = this.beasts.filter((o) => o.stock === 'cow');
      const k = herd.indexOf(b);
      const [x, z] = this.inside(b, ...this.at((k + 0.5) / herd.length, 1));
      const [gx, gz] = this.at((k + 0.5) / herd.length, 1.6);
      if (this.go(b, x, z, TRAITS.cow.walk, 0.05)) {
        this.face(b, gx, gz, 0.8);
        b.mode = 'look';
        b.timer = 1;
      } else {
        b.mode = 'walk';
        b.nibble = false;
      }
      return;
    }
    if (b.follows >= 0 && this.keepBy(b, this.beasts[b.follows]!)) return;
    b.timer -= STEP;
    if (b.mode === 'rest') {
      if (b.timer <= 0) {
        b.mode = 'graze';
        b.timer = 4 + this.random(b) * 6;
      }
      return;
    }
    // Still getting up: nothing else until it is on its feet.
    if (b.rest > 0.01) return;
    if (b.mode === 'walk') {
      const pace = TRAITS[b.stock].walk * (b.nibble ? 0.5 : 1);
      if (this.go(b, b.tx, b.tz, pace) || b.timer < -8) {
        b.mode = 'graze';
        b.nibble = false;
        b.timer = (isBird(b.stock) ? 1.4 : 4) + this.random(b) * (isBird(b.stock) ? 3 : 7);
      }
      return;
    }
    if (b.timer > 0) return;
    this.next(b, wet);
  }

  /** What it does next, by its own stream. */
  private next(b: Beast, wet: boolean): void {
    const bird = isBird(b.stock);
    const room = TRAITS[b.stock].room;
    const tight = this.crowd(b, b.x, b.z) < room * 0.9;
    const r = tight ? 0.99 : this.random(b);
    if (b.mode === 'graze' && r < 0.28) {
      b.mode = 'look';
      b.timer = (bird ? 0.6 : 1.5) + this.random(b) * (bird ? 1.4 : 3);
      return;
    }
    if (!bird && !wet && r >= 0.28 && r < 0.36) {
      // A lie down by day, to chew the cud.
      b.mode = 'rest';
      b.timer = 20 + this.random(b) * 40;
      return;
    }
    b.mode = 'walk';
    b.timer = 0;
    if (r < 0.74) {
      // A step or two on to fresh grass, the head still down.
      b.nibble = true;
      const reach = (bird ? 0.04 : 0.05) + this.random(b) * (bird ? 0.1 : 0.08);
      const a = b.heading + (this.random(b) - 0.5) * (bird ? 1.8 : 0.8);
      [b.tx, b.tz] = this.inside(b, b.x + Math.sin(a) * reach, b.z + Math.cos(a) * reach);
      return;
    }
    // Somewhere else in the pen: the roomiest of a few places tried. In the rain the birds keep under the eaves.
    b.nibble = false;
    let best = -Infinity;
    const [a, c] = this.shares(b.x, b.z);
    for (let k = 0; k < 7; k++) {
      // Half of the places are near by and half anywhere, so a herd spreads over its pen and does not drift into a corner.
      const near = k % 2 === 0;
      const spread = bird ? 1.1 : 1.4;
      const [x, z] = this.inside(
        b,
        ...this.at(
          near ? a + ((this.random(b) - 0.5) * spread) / this.lu : this.random(b),
          bird && wet
            ? this.random(b) * 0.2
            : near
              ? c + ((this.random(b) - 0.5) * spread) / this.lv
              : this.random(b),
        ),
      );
      const q = Math.min(this.crowd(b, x, z), 0.75) - 0.06 * Math.hypot(x - b.x, z - b.z);
      if (q > best) [best, b.tx, b.tz] = [q, x, z];
    }
  }

  /** The young by their mothers, a goose behind the goose before it. True while that is all it is doing. */
  private keepBy(b: Beast, to: Beast): boolean {
    if (to.mode === 'gone') return false;
    const file = b.stock === 'goose' || b.stock === 'gosling';
    const mine = TRAITS[b.stock];
    const gap = Math.hypot(to.x - b.x, to.z - b.z);
    const by = mine.room + TRAITS[to.stock].room;
    if (file) {
      // In file while the one ahead walks; spread out to graze when it stops.
      if (to.speed < 0.03 && gap < by * 2.2) return false;
      const x = to.x - Math.sin(to.heading) * by * 1.05;
      const z = to.z - Math.cos(to.heading) * by * 1.05;
      if (Math.hypot(x - b.x, z - b.z) < 0.03) return false;
      this.go(b, x, z, Math.min(mine.run, mine.walk * (1 + Math.max(0, gap - by) * 5)), 0.02);
      b.mode = 'walk';
      b.nibble = false;
      b.timer = 0;
      [b.tx, b.tz] = [b.x, b.z];
      return true;
    }
    const slack = b.stock === 'chick' ? 0.13 : by + 0.16;
    if (gap < slack) {
      // Down when she is down.
      if (to.mode === 'rest' && to.rest > 0.6 && b.mode !== 'rest' && !isBird(b.stock)) {
        b.mode = 'rest';
        b.timer = 6 + this.random(b) * 10;
      }
      return false;
    }
    if (b.rest > 0.01) {
      b.mode = 'look';
      b.timer = 1;
      return true;
    }
    const side = (hash2(this.seed + b.i, 5, 101) - 0.5) * 3.4 + Math.PI;
    const a = to.heading + side;
    const d = b.stock === 'chick' ? 0.075 : by * 0.95;
    const far = gap > slack * 1.8;
    this.go(b, to.x + Math.sin(a) * d, to.z + Math.cos(a) * d, far ? mine.run : mine.walk * 1.3, 0.02);
    b.mode = 'walk';
    b.nibble = false;
    b.timer = 0;
    [b.tx, b.tz] = [b.x, b.z];
    return true;
  }

  // -------------------------------------------------------------- the habits, a moment of each

  private enter(b: Beast, h: Habit, since: number): void {
    b.habit = h;
    b.since = since;
    b.mode = 'act';
  }

  private play(h: Habit, t: number): void {
    if (h.kind === 'race') {
      this.race(h, t);
      return;
    }
    const b = this.beasts[h.who]!;
    if (b.mode === 'gone') return;
    if (h.kind === 'shove') {
      this.shove(h, t, b, this.beasts[h.other]!);
      return;
    }
    if (h.kind === 'suckle') {
      const mother = this.beasts[h.other]!;
      if (mother.habit) return;
      this.enter(b, h, t);
      // She stands for it.
      this.enter(mother, h, t);
      if (mother.rest > 0.05) return;
      const side = h.who % 2 ? 1 : -1;
      const [s, c] = [Math.sin(mother.heading), Math.cos(mother.heading)];
      const out = TRAITS[b.stock].room * 0.95 + (mother.stock === 'cow' ? 0.12 : 0.085);
      const back = mother.stock === 'cow' ? -0.2 : -0.1;
      const [x, z] = [mother.x + c * side * out + s * back, mother.z - s * side * out + c * back];
      if (t < 5 && !this.near(b, x, z, 0.035)) this.go(b, x, z, TRAITS[b.stock].run * 0.8, 0.03);
      else {
        this.face(b, mother.x + s * back * 0.7, mother.z + c * back * 0.7, 3);
        if (t < h.seconds - 0.8) b.show = 'feed';
      }
      return;
    }
    this.enter(b, h, t);
    if (b.rest > 0.05 && h.kind !== 'wallow') return;
    if (h.kind === 'dust') {
      b.show = t > 0.6 && t < h.seconds - 1 ? 'dust' : 'none';
      return;
    }
    if (h.kind === 'wallow') {
      b.show = 'side';
      return;
    }
    // To the nearest rail: along it to rub, up to it to reach over.
    const [a, c] = this.shares(b.x, b.z);
    const sides: [number, number, number, number, number][] = [
      [a * this.lu, 0, c, -1, 0],
      [(1 - a) * this.lu, 1, c, 1, 0],
      [c * this.lv, a, 0, 0, -1],
      [(1 - c) * this.lv, a, 1, 0, 1],
    ];
    const seat = this.ring.get(h);
    if (!seat) {
      sides.sort((p, q) => p[0] - q[0]);
      const [, sa, sc, da, dc] = sides[0]!;
      const clear = (v: number): number => Math.min(0.75, Math.max(0.25, v));
      const [ex, ez] = this.at(da ? sa : clear(sa), dc ? sc : clear(sc));
      const [ix, iz] = [
        (this.pen.ux / this.lu) * da + (this.pen.vx / this.lv) * dc,
        (this.pen.uz / this.lu) * da + (this.pen.vz / this.lv) * dc,
      ];
      this.ring.set(h, { x: ex, z: ez, dx: ix, dz: iz, ready: 0, off: false });
      return;
    }
    const off = h.kind === 'rub' ? 0.13 * b.size : TRAITS[b.stock].room * 0.95;
    const [x, z] = [seat.x - seat.dx * off, seat.z - seat.dz * off];
    if (t < 3.2 && !this.near(b, x, z, 0.04)) {
      this.go(b, x, z, TRAITS[b.stock].walk * 1.7, 0.03);
      return;
    }
    if (h.kind === 'rub') this.face(b, b.x - seat.dz, b.z + seat.dx, 2.4);
    else this.face(b, b.x + seat.dx, b.z + seat.dz, 2.4);
    if (t > 3.6 && t < h.seconds - 0.7) b.show = h.kind === 'rub' ? 'rub' : 'rear';
  }

  private near(b: Beast, x: number, z: number, r: number): boolean {
    return Math.hypot(x - b.x, z - b.z) < r;
  }

  /** Two square up, heads down; back, and at each other; and again. The second time the other gives way. */
  private shove(h: Habit, since: number, a: Beast, o: Beast): void {
    if (a.habit || o.habit) return;
    let g = this.ring.get(h);
    // Called off (one of them would not come), or done with.
    if (g && (g.off || (g.ready >= 0 && since - g.ready > 7.6))) return;
    this.enter(a, h, since);
    this.enter(o, h, since);
    if (!g) {
      const d = Math.hypot(o.x - a.x, o.z - a.z) || 1;
      let [dx, dz] = [(o.x - a.x) / d, (o.z - a.z) / d];
      // Along the pen where it is long, so there is room for both ends of it.
      if (this.lu > this.lv * 1.3) {
        const way = dx * this.pen.ux + dz * this.pen.uz < 0 ? -1 : 1;
        [dx, dz] = [(this.pen.ux / this.lu) * way, (this.pen.uz / this.lu) * way];
      }
      const [sa, sc] = this.shares((a.x + o.x) / 2, (a.z + o.z) / 2);
      const [x, z] = this.at(Math.min(0.6, Math.max(0.4, sa)), Math.min(0.62, Math.max(0.38, sc)));
      g = { x, z, dx, dz, ready: -1, off: false };
      this.ring.set(h, g);
    }
    if (a.rest > 0.05 || o.rest > 0.05) return;
    const { x, z, dx, dz } = g;
    const STAND = 0.42;
    const MEET = 0.235;
    if (g.ready < 0) {
      // To their places first, and round to face each other.
      let set = 0;
      for (const [b, s] of [
        [a, -1],
        [o, 1],
      ] as const) {
        const [px, pz] = [x + dx * s * STAND, z + dz * s * STAND];
        if (!this.near(b, px, pz, 0.07)) this.go(b, px, pz, TRAITS[b.stock].walk * 1.8, 0.05);
        else {
          this.face(b, x, z, 5);
          if (Math.abs(angleDelta(b.heading, Math.atan2(-dx * s, -dz * s))) < 0.35) set++;
        }
      }
      if (set === 2) g.ready = since;
      else if (since > h.seconds - 7.8) g.off = true;
      return;
    }
    const t = since - g.ready;
    const post = (b: Beast, s: number, k: number, back = false): void =>
      this.set(b, x + dx * s * k, z + dz * s * k, back);
    // They come at each other gathering speed.
    const charge = (from: number, start: number): number =>
      start + (MEET - start) * Math.min(1, Math.max(0, (t - from) / 0.6)) ** 1.8;
    const slide = (from: number, len: number): number => ease((t - from) / len);
    if (t < 7.6 - 1.8) {
      a.heading = Math.atan2(dx, dz);
      o.heading = Math.atan2(-dx, -dz);
    }
    if (t < 1.6) {
      a.show = o.show = 'brace';
      post(a, -1, charge(1, STAND));
      post(o, 1, charge(1, STAND));
    } else if (t < 2.2) {
      a.show = o.show = 'blow';
      post(a, -1, MEET + 0.04 * slide(1.6, 0.3), true);
      post(o, 1, MEET + 0.08 * slide(1.6, 0.3), true);
    } else if (t < 4.3) {
      // Back off, eyes on each other, and again; the second time the other gives way.
      a.show = 'brace';
      if (t > 3.4) o.show = 'brace';
      const back = slide(2.2, 1.3);
      post(a, -1, t < 3.7 ? 0.275 + (STAND - 0.275) * back : charge(3.7, STAND), t < 3.7);
      post(o, 1, t < 3.7 ? 0.315 + (STAND - 0.315) * back : charge(3.7, STAND), t < 3.7);
    } else if (t < 5) {
      a.show = o.show = 'blow';
      post(a, -1, MEET - 0.05 * slide(4.3, 0.3));
      post(o, 1, MEET + 0.17 * slide(4.3, 0.35), true);
    } else if (t > 5.4)
      // The other has remembered something over there.
      this.go(o, x + dx * 0.8 + dz * 0.5, z + dz * 0.8 - dx * 0.5, TRAITS[o.stock].walk * 1.5, 0.05);
  }

  /** The lambs' evening race: once round the pen in a gang, weaving through their mothers, and round again. */
  private race(h: Habit, t: number): void {
    const gang = this.beasts.filter((b) => b.stock === 'lamb' || b.stock === 'kid');
    const n = gang.length;
    const turn = hash2(this.seed, this.day.day, 103) < 0.5 ? 1 : -1;
    gang.forEach((b, i) => {
      if (b.habit || b.rest > 0.3) return;
      this.enter(b, h, t);
      if (b.rest > 0.02) return;
      const around = (this.lu + this.lv) * 1.35;
      const u = turn * ((t * TRAITS.lamb.run) / around - (i / n) * 0.22) + hash2(this.seed, 3, 107);
      const a = (u + turn * 0.07) * Math.PI * 2;
      const [x, z] = this.at(0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.38);
      this.go(b, x, z, TRAITS[b.stock].run * (this.near(b, x, z, 0.12) ? 0.6 : 1.1), 0.02);
    });
  }
}
