// Who stands where at a festival (docs/spec/12-hearth.md, Festivals): the band, the ring hand in hand and the one
// inside it, the children's own, whoever has a ribbon of the maypole, and everybody else round the outside in loose
// rows to watch. Plain sums from who is there, the ground and a hash of each id, so both players see the same
// company, and nobody changes place because somebody else came or went: a ring opens and closes where one steps in
// or out, and a place in the crowd is its owner's for the evening. How they move is festivalDance.ts.
import { hash2 } from './coords';

const TAU = Math.PI * 2;

/**
 * Tiles a figure unit of a grown-up: the folk's one scale (`FIGURE_SCALE` in layers/agents.ts; said again because that
 * layer asks this one's provider for its poses, and a test holds the two together).
 */
export const FOLK_SCALE = 1.7;
/** A grown-up from elbow to elbow with the arms down (tiles; measured off the figure): nobody is drawn nearer than this. */
export const BREADTH = 0.15;
/** Open grass between the dancers and the first row of those who watch, for the ring to swing out into. */
const LANE = 0.52;
/** Rows of the crowd, and places along a row (tiles); a place is up to `LOOSE` off its spot each way. */
const ROW = 0.38;
const GAP = 0.4;
const LOOSE = 0.055;
/** A row's radius is `ROW_0` and so many `ROW`s: fixed rings on the ground, so a crowd does not shift when a ring grows. */
const ROW_0 = 0.2;
/** Ways in and out are kept through the crowd: this wide either side of their middle. */
const WAY = 0.3;
/** A ring is this many at least: fewer hand in hand are not a ring but a family. */
export const RING_LEAST = 5;
/** Where a ring has to go round something wide, it is danced as a chain by this share of a full ring, or not at all. */
const CHAIN_LEAST = 0.45;
/** The first two or three of a ring with nothing in the middle stand this far from it (tiles). */
const ALONE = 0.12;
/** Past this many the dancers make two rings, one inside the other and this far from it (tiles). */
const ONE_RING = 46;
const INSIDE = 0.7;
/** A ring is no wider than this however wide the ground: past it nobody in it sees who is opposite. */
const WIDEST = 3.4;
/** How many ribbons a pole may have, and how far from it each lot is danced (tiles). */
const RIBBONS = [
  [16, 0.99],
  [12, 0.8],
  [8, 0.8],
  [6, 0.8],
] as const;
/** The arms of a ring have this much give: it closes with so much of what it would take. */
const GIVE = 0.93;
/** A ring that comes out this much wider than was looked for pushes nobody back (tiles). */
const SLACK = 0.14;
/** So much of the share looked for may stay away after all, or come over and above it. */
const FEWER = 0.06;
const MORE = 0.1;
/** Shares of folk who would rather watch: grown-ups, the old, children. */
const WATCHES = { grown: 0.42, old: 0.75, child: 0.14 } as const;

/** Somebody who has come: how far their hands reach in a ring, and what a place is chosen by. */
export interface Guest {
  id: number;
  /** From the middle of the body to the hand held out to a neighbor: to the side, and forward (tiles). */
  reach: number;
  fore: number;
  /** Tiles a figure unit of theirs up and down. */
  tall: number;
  child: boolean;
  old: boolean;
  /** Has a baby in a sling, so watches. */
  minds: boolean;
  /** Whom they stand with: a household, and in a ring the one they go hand in hand with (their own id for nobody). */
  house: number;
  pair: number;
}

/** A thing that stands on the ground, or room to be kept: nobody's place is on it. */
export interface Round {
  x: number;
  z: number;
  r: number;
}

/** The band's stage: its middle, and what is not so for the festival's own (`BAND_STAGE` in @qoti/art). */
export interface Stage {
  x: number;
  z: number;
  /** The way it faces (toward the dance, when left out), and half its width. */
  heading?: number;
  wide?: number;
  /** How far apart the players stand on it, and how far off the ground its boards have each of them. */
  apart?: number;
  lifts?: readonly number[];
}

/** What the festival layer found on the site's open ground (festivalGround.ts). */
export interface FestivalGround {
  /** Where the band's stage stands; null when there is no room for one. */
  stage: Stage | null;
  /** The middle of the dance, and how far round it the ground stays open and clear. */
  centre: { x: number; z: number };
  radius: number;
  /** Whether somebody may stand on the tile under a place. */
  open: (x: number, z: number) => boolean;
  /** Whether one can walk straight from the one place to the other: nobody goes to theirs through a house or a river. */
  between?: (ax: number, az: number, bx: number, bz: number) => boolean;
  /** What stands in the middle: how wide at the foot, and the height its ribbons come from (null when it has none). */
  heart?: { r: number; ribbons: number | null };
  /** What stands about: stalls, benches, posts, trees. */
  round?: readonly Round[];
  /** Where the festival's own fire burns (winter's), if it has one. */
  fire?: { x: number; z: number } | null;
}

/** A place in the crowd. */
export interface Spot {
  x: number;
  z: number;
  row: number;
  angle: number;
}

export type RingName = 'outer' | 'inner' | 'children';

export type Place =
  | { at: 'band'; slot: number }
  | { at: 'ring'; ring: RingName }
  | { at: 'ribbon'; k: number }
  /** `friend`: the neighbor they have a word with (0 for nobody). */
  | { at: 'crowd'; spot: Spot; friend: number };

/** A ring as planned: everybody in it when all have come, and what it may be. */
export interface RingPlan {
  members: readonly Guest[];
  x: number;
  z: number;
  /** It stands no narrower than this (what is inside it), and is this wide with everybody in it. */
  least: number;
  r: number;
  /** How near the middle its dancers may come. */
  in: number;
}

export interface Company {
  places: ReadonlyMap<number, Place>;
  rings: Partial<Record<RingName, RingPlan>>;
  /** Where the band stands when it has no stage: just outside the dance, facing in. */
  band: readonly { x: number; z: number }[];
  /** Ribbons on the pole, and how far from it their dancers go round. */
  ribbons: number;
  ribbonR: number;
  /** The dancers stay within this of the middle, and the crowd within this. */
  floor: number;
  edge: number;
}

/**
 * What is looked for of an evening from who may come to it, and holds however they come in, one after another for an
 * hour: how many ribbons the pole has, and how far out the dancers will be when they are all there. So those who watch
 * stand clear of the ring from the first, and need not step back for each one who joins it.
 */
export interface Evening {
  ribbons: number;
  floor: number;
}

/** A stable share of an id, for one purpose. */
const roll = (id: number, salt: number): number => hash2(id, salt, 1427);

/** The side the stage is on, as the direction its front faces along z. */
export const stageFront = (g: FestivalGround): 1 | -1 => (g.stage && g.stage.z > g.centre.z ? -1 : 1);

// --- Hand in hand -------------------------------------------------------------------------------

/** Where the dancers of a ring stand about its middle: each one's angle from the ring's own zero. */
export interface Hands {
  r: number;
  /** Hand in hand all the way round; else a chain, its ends open. */
  closed: boolean;
  ids: number[];
  at: number[];
}

/** Half the angle somebody takes up in a ring of radius `r`: from the middle of them to their hand. */
const half = (g: Guest, r: number): number => Math.atan2(g.reach, Math.max(1e-4, r - g.fore));

function round(dancers: readonly Guest[], r: number): number {
  let a = 0;
  for (const g of dancers) a += 2 * half(g, r);
  return a;
}

/** How wide the ring is that these make when every hand is in the next one's. */
export function ringRadius(dancers: readonly Guest[]): number {
  let lo = 0;
  for (const g of dancers) lo = Math.max(lo, g.fore + 1e-3);
  let hi = lo + dancers.length * 0.2 + 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (round(dancers, mid) > TAU) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Where on a ring somebody makes for: beside whoever they go hand in hand with. */
const homeAngle = (g: Guest): number => roll(g.pair, 11) * TAU + roll(g.id, 12) * 0.02;

/**
 * These dancers hand in hand, in an order that is theirs and not that of their coming: round a ring just wide enough,
 * or, when that would be narrower than `least`, in a chain along one that wide with its ends open. It is turned so
 * that everybody is as near as can be to where they would stand anyway, so one more or less moves nobody far.
 */
export function joinHands(dancers: readonly Guest[], least: number): Hands {
  const by = [...dancers].sort((a, b) => homeAngle(a) - homeAngle(b) || a.id - b.id);
  const own = by.length > 1 ? ringRadius(by) : 0;
  // (A ring a little too narrow is let out: the arms have that much in them.)
  const closed = by.length >= RING_LEAST && own >= least * GIVE;
  const r = Math.max(own, least);
  const at: number[] = [];
  let a = 0;
  let sin = 0;
  let cos = 0;
  for (const g of by) {
    const h = half(g, r);
    at.push(a + h);
    const off = homeAngle(g) - (a + h);
    sin += Math.sin(off);
    cos += Math.cos(off);
    a += 2 * h;
  }
  // The hair is shared out, or the last hand would be the one that does not reach.
  const share = closed ? TAU / a : 1;
  const turn = Math.atan2(sin, cos);
  return { r, closed, ids: by.map((g) => g.id), at: at.map((v) => v * share + turn) };
}

// --- The crowd ----------------------------------------------------------------------------------

/** Whether a place is clear: open ground in sight of the dance, off what stands about, off the stage and out of the band's view. */
function clear(g: FestivalGround, x: number, z: number, room: number): boolean {
  if (!g.open(x, z) || g.between?.(x, z, g.centre.x, g.centre.z) === false) return false;
  for (const o of g.round ?? []) {
    const need = o.r + room;
    if ((o.x - x) ** 2 + (o.z - z) ** 2 < need * need) return false;
  }
  if (g.stage) {
    const front = stageFront(g);
    const dx = Math.abs(x - g.stage.x);
    const dz = (z - g.stage.z) * front;
    // The boards and their steps.
    if (dx < (g.stage.wide ?? 1.05) + room && dz > -0.5 - room && dz < 0.7 + room) return false;
    // Nobody stands before the band with their back to it.
    if (dx < 0.7 && dz > 0 && (g.centre.z - z) * front > 0) return false;
  }
  return true;
}

/** The ways through the crowd, as directions from the middle. */
function ways(g: FestivalGround): number[] {
  const first = roll(Math.round(g.centre.x * 2) * 512 + Math.round(g.centre.z * 2), 21) * TAU;
  return [first, first + 2, first + 4.1];
}

/**
 * Places to stand and watch from, round the dance from `from` tiles out: rows on rings that are the ground's own, a
 * little off their marks, as many as `want` and some over, the nearer rows first.
 */
export function standingRoom(g: FestivalGround, from: number, want: number): Spot[] {
  const out: Spot[] = [];
  const through = ways(g);
  const first = Math.max(0, Math.ceil((from - ROW_0) / ROW));
  // (Past the last row there is nobody who can see: whoever finds no place by then has seen a festival before.)
  for (let k = first; k < first + 16 && out.length < want * 1.3 + 6; k++) {
    const r = ROW_0 + k * ROW;
    const n = Math.max(1, Math.floor((TAU * r) / GAP));
    const turn = roll(k, 22);
    for (let j = 0; j < n; j++) {
      const key = k * 1024 + j;
      const a = ((j + turn) / n) * TAU + ((roll(key, 23) - 0.5) * 2 * LOOSE) / r;
      const rr = r + (roll(key, 24) - 0.5) * 2 * LOOSE;
      const x = g.centre.x + Math.sin(a) * rr;
      const z = g.centre.z + Math.cos(a) * rr;
      if (through.some((w) => Math.cos(a - w) > 0 && Math.abs(Math.sin(a - w)) * rr < WAY)) continue;
      if (clear(g, x, z, 0.12)) out.push({ x, z, row: k - first, angle: a });
    }
  }
  return out;
}

/** So many knots of people a crowd stands about in, by how many it is. */
const knots = (n: number): number => (n < 10 ? 3 : n < 26 ? 5 : n < 90 ? 7 : 11);

/**
 * The households in a crowd each find ground together, where a knot of people is gathering: the front rows first, and
 * then behind them, so that it stands three deep in one place and nobody at all in another.
 */
function settle(
  crowd: readonly Guest[],
  spots: readonly Spot[],
  g: FestivalGround,
  from: number,
): Map<number, Spot> {
  const out = new Map<number, Spot>();
  const free = new Set(spots);
  const houses = new Map<number, Guest[]>();
  for (const p of crowd) {
    const list = houses.get(p.house);
    if (list) list.push(p);
    else houses.set(p.house, [p]);
  }
  const n = knots(crowd.length);
  const site = Math.round(g.centre.x * 2) * 512 + Math.round(g.centre.z * 2);
  const order = [...houses].sort((a, b) => roll(a[0], 31) - roll(b[0], 31) || a[0] - b[0]);
  for (const [house, folk] of order) {
    const k = Math.floor(roll(house, 32) * n);
    const a = ((k + 0.7 * roll(site + k, 34)) / n) * TAU + (roll(house, 35) + roll(house, 36) - 1) * 0.5;
    // Some like to be in front, some hang back.
    const back = from + roll(house, 33) ** 2 * 2.4 * ROW;
    let near = { x: g.centre.x + Math.sin(a) * back, z: g.centre.z + Math.cos(a) * back };
    // The children go in front, and the grown-ups find room behind them.
    folk.sort((p, q) => Number(q.child) - Number(p.child) || p.id - q.id);
    for (const p of folk) {
      let best: Spot | null = null;
      let cost = Infinity;
      for (const s of free) {
        const c = Math.hypot(s.x - near.x, s.z - near.z) + s.row * (p.child ? 0.4 : 0.12);
        if (c < cost) {
          cost = c;
          best = s;
        }
      }
      if (!best) return out;
      free.delete(best);
      out.set(p.id, best);
      near = best;
    }
  }
  return out;
}

/** Neighbors near enough for a word, two and two. */
function friends(at: ReadonlyMap<number, Spot>): Map<number, number> {
  const out = new Map<number, number>();
  const list = [...at].sort((a, b) => a[0] - b[0]);
  for (const [id, s] of list) {
    if (out.has(id)) continue;
    let best = 0;
    let near = 0.5;
    for (const [other, o] of list) {
      if (other === id || out.has(other)) continue;
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d < near) {
        near = d;
        best = other;
      }
    }
    if (!best) continue;
    out.set(id, best);
    out.set(best, id);
  }
  return out;
}

// --- The company --------------------------------------------------------------------------------

/** Numbered places taken by whoever would have each one first, so one who leaves gives up only their own. */
function take(folk: readonly Guest[], n: number, salt: number): Map<number, number> {
  const out = new Map<number, number>();
  const taken = new Set<number>();
  for (const p of folk) {
    if (out.size >= n) break;
    let k = Math.floor(roll(p.id, salt) * n);
    while (taken.has(k)) k = (k + 1) % n;
    taken.add(k);
    out.set(p.id, k);
  }
  return out;
}

/** How far out the dancers may go: the clear ground, short of the stage's steps. */
function reachOf(g: FestivalGround): number {
  const stage = g.stage ? Math.abs(g.stage.z - g.centre.z) - 0.7 - 0.25 : Infinity;
  return Math.max(0.6, Math.min(WIDEST, g.radius - 0.2, stage));
}

/** Three places side by side at the edge of the dance for a band with no stage: north of it, or where there is room. */
function roadside(g: FestivalGround, r: number): { x: number; z: number }[] {
  const apart = 0.42 / r;
  const at = (a: number): { x: number; z: number } => ({
    x: g.centre.x + Math.sin(a) * r,
    z: g.centre.z + Math.cos(a) * r,
  });
  const three = (a: number): { x: number; z: number }[] => [at(a - apart), at(a), at(a + apart)];
  for (let k = 0; k < 16; k++) {
    const spots = three(Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4);
    if (spots.every((p) => clear(g, p.x, p.z, 0.12))) return spots;
  }
  return three(Math.PI);
}

/** What the dancers with ribbons take up past their own circle, and a ring what it leaves to what is inside it (tiles). */
const PASSING = 0.24;
const STEP_IN = 0.24;

/** How many of these it takes to go hand in hand all round a ring of radius `r`. */
const full = (of: readonly Guest[], r: number): number => {
  if (!of.length) return Infinity;
  let a = 0;
  for (const p of of) a += 2 * half(p, r);
  return (TAU * of.length) / a;
};

/** The first of these who fit hand in hand round a ring of radius `r`. */
function fit(of: readonly Guest[], r: number): number {
  let a = 0;
  let n = 0;
  while (n < of.length && a + 2 * half(of[n]!, r) <= TAU * 1.0001) a += 2 * half(of[n++]!, r);
  return n;
}

/**
 * Who dances in the ring, and who in the one inside it, round a middle that wide and no further out than `room`: one
 * ring as long as it is not too wide a one, else two, each with room for its own. Nobody, when they are too few.
 */
function twoRings(of: readonly Guest[], middle: number, room: number): [readonly Guest[], readonly Guest[]] {
  const least = middle + STEP_IN;
  if (of.length < RING_LEAST || least > room) return [[], []];
  if (ringRadius(of) < least * GIVE && of.length < CHAIN_LEAST * full(of, least)) return [[], []];
  const one = fit(of, room);
  if (one <= ONE_RING && one === of.length) return [of, []];
  for (let n = Math.ceil(of.length / 2); n <= one; n++) {
    const inside = of.slice(n);
    if (inside.length < RING_LEAST) break;
    const r = ringRadius(of.slice(0, n));
    const within = ringRadius(inside);
    if (r - within >= INSIDE) return within >= least ? [of.slice(0, n), inside] : [of.slice(0, one), []];
  }
  // More than two rings hold: both as wide as they go.
  const inside = room - INSIDE;
  const over = of.slice(one);
  return [of.slice(0, one), inside >= least && over.length ? over.slice(0, fit(over, inside)) : []];
}

/** Ground for the children's ring beside the big one, `r` wide: opposite the band if it can be. */
function clearing(g: FestivalGround, from: number, r: number): { x: number; z: number } | null {
  const away = stageFront(g) > 0 ? 0 : Math.PI;
  const d = from + r + 0.25;
  for (const off of [0.5, -0.5, 1, -1, 0, 1.5, -1.5, 2, -2, 2.6, -2.6]) {
    const x = g.centre.x + Math.sin(away + off) * d;
    const z = g.centre.z + Math.cos(away + off) * d;
    let ok = clear(g, x, z, r + 0.15);
    for (let k = 0; k < 8 && ok; k++) {
      const a = (k / 8) * TAU;
      ok = g.open(x + Math.sin(a) * (r + 0.2), z + Math.cos(a) * (r + 0.2));
    }
    if (ok) return { x, z };
  }
  return null;
}

/**
 * The evening to look for when `may` live near enough to come and about `share` of them do. (Rather a ribbon too few than
 * a ring that does not close round them, and rather too much room than too little.)
 */
export function eveningOf(may: readonly Guest[], share: number, g: FestivalGround): Evening {
  const some = (k: number): Guest[] => may.filter((p) => roll(p.id, 51) < share + k);
  const { ribbons } = companyOf(some(-FEWER), g);
  return { ribbons, floor: companyOf(some(MORE), g, 0, { ribbons, floor: 0 }).floor };
}

/**
 * Everybody's place. Three grown-ups make the band (`musician` first, who was asked), whoever would rather watch
 * watches, and the rest dance: round a maypole some have a ribbon each, the children first; the grown-ups make a ring
 * of as many as the ground lets them, and a second inside it when there are more; the children make their own. Who
 * does not fit in a ring stands and watches too. `folk` in any order; `evening` is what was looked for (else they are
 * all there will be).
 */
export function companyOf(
  folk: readonly Guest[],
  g: FestivalGround,
  musician = 0,
  evening: Evening | null = null,
): Company {
  const places = new Map<number, Place>();
  const rings: Company['rings'] = {};
  const by = [...folk].sort((a, b) => roll(a.id, 1) - roll(b.id, 1) || a.id - b.id);

  // The band.
  const able = by.filter((p) => !p.child && !p.minds);
  const players = by.length < 6 ? 1 : by.length < 12 ? 2 : 3;
  const asked = able.find((p) => p.id === musician);
  const band = [...(asked ? [asked] : []), ...able.filter((p) => p !== asked)].slice(0, players);
  band.forEach((p, slot) => places.set(p.id, { at: 'band', slot }));

  const dances = (p: Guest): boolean =>
    !places.has(p.id) &&
    !p.minds &&
    roll(p.id, 2) >= (p.child ? WATCHES.child : p.old ? WATCHES.old : WATCHES.grown);
  let children = by.filter((p) => p.child && dances(p));
  let grown = by.filter((p) => !p.child && dances(p));

  // The middle: ribbons round a maypole, else the children (but round a fire they are kept a step further off).
  const room = reachOf(g);
  const heart = g.heart?.r ?? 0.05;
  const all = children.length + grown.length;
  let middle = heart;
  let ribbons = 0;
  let ribbonR = 0;
  if (g.heart?.ribbons) {
    // As many as leave enough over to go hand in hand all the way round them. (When there are not enough for any: as many
    // as there are hands for, and who is over makes a chain, or watches.)
    const may = RIBBONS.filter(([n, r]) => n <= all && r + 0.3 < room);
    const over = (n: number): readonly Guest[] => grown.slice(Math.max(0, n - children.length));
    const rings = may.find(([n, r]) => over(n).length >= GIVE * full(over(n), r + PASSING + STEP_IN));
    const looked = evening && RIBBONS.find(([n, r]) => n === evening.ribbons && r + 0.3 < room);
    [ribbons, ribbonR] = looked ?? rings ?? may[0] ?? [0, 0];
  }
  if (ribbons) {
    const holders = [...children, ...grown].slice(0, ribbons);
    for (const [id, k] of take(holders, ribbons, 3)) places.set(id, { at: 'ribbon', k });
    children = children.filter((p) => !places.has(p.id));
    grown = grown.filter((p) => !places.has(p.id));
    middle = ribbonR + PASSING;
  }
  const { x, z } = g.centre;
  // `inside`: how wide what it goes round is (null for nothing at all). A few round a pole or a fire go right up to it,
  // when that is what it takes to close.
  const ring = (
    name: RingName,
    members: readonly Guest[],
    at: { x: number; z: number },
    inside: number | null,
  ): RingPlan => {
    const near = inside === null ? ALONE : inside + STEP_IN / 2;
    let least = inside === null ? ALONE : inside + STEP_IN;
    const own = ringRadius(members);
    if (inside === heart && own >= GIVE * near) least = Math.min(least, Math.max(near, own));
    const plan = { members, x: at.x, z: at.z, least, r: joinHands(members, least).r, in: near };
    rings[name] = plan;
    for (const p of members) places.set(p.id, { at: 'ring', ring: name });
    return plan;
  };
  const small = children.length ? ringRadius(children) : 0;
  // (Theirs is in the middle when it closes round what stands there, and the grown-ups' about it.)
  const within = small + 0.1;
  const about = grown.length < RING_LEAST || grown.length >= GIVE * full(grown, within + STEP_IN);
  const closes = children.length >= RING_LEAST && small >= GIVE * (heart + STEP_IN);
  if (!ribbons && closes && within < room && about)
    middle = ring('children', children, g.centre, heart).r + 0.1;

  // The grown-ups' ring: as many as fit with the ground they have; past so many, a second inside it.
  let floor = middle;
  const [outer, inner] = twoRings(grown, middle, room);
  if (outer.length) {
    const big = ring('outer', outer, g.centre, middle);
    floor = big.r;
    // (The big one keeps off the one inside it as it closes.)
    if (inner.length) big.in = ring('inner', inner, g.centre, middle).r + STEP_IN / 2;
  }

  // Round the outside, everybody else (and the band, when it has no stage to stand on).
  const looked = evening ? evening.floor + LANE : 0;
  const from = Math.max(floor + LANE - (evening ? SLACK : 0), looked);
  const keep: Round[] = [...(g.round ?? [])];
  const stood = g.stage ? [] : roadside(g, from);
  for (const p of stood) keep.push({ ...p, r: 0.12 });
  if (!rings.children && children.length >= RING_LEAST) {
    const at = clearing(g, from, small);
    if (at) {
      ring('children', children, at, null);
      keep.push({ ...at, r: small + 0.2 });
    }
  }
  const crowd = by.filter((p) => !places.has(p.id));
  const spots = standingRoom({ ...g, round: keep }, from, crowd.length);
  // (They look for ground where the dance was looked for: when it comes out wider, only whoever is in its way goes.)
  const stand = settle(crowd, spots, g, looked || from);
  const words = friends(stand);
  let edge = from;
  for (const [id, spot] of stand) {
    places.set(id, { at: 'crowd', spot, friend: words.get(id) ?? 0 });
    edge = Math.max(edge, ROW_0 + ROW + Math.hypot(spot.x - x, spot.z - z));
  }
  if (rings.children)
    edge = Math.max(edge, Math.hypot(rings.children.x - x, rings.children.z - z) + rings.children.r + 0.3);
  return { places, rings, band: stood, ribbons, ribbonR, floor, edge };
}
