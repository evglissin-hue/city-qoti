import { MAP_SIZE, Road } from '@qoti/sim';
import { hash2, levelY } from './coords';
import { WATER_Y, type RiverStone } from './river';

/**
 * The bridges, from the map alone: a straight run of road over water is one bridge from bank to bank,
 * with its own deck, sprung over the river between the two banks' levels. The roads layer builds it
 * (`bridgeGeometry.ts`), whoever crosses it walks on its deck (`surface.ts`, `groundY`), the water parts
 * round its piers and lies dark beneath it, and the standing map holds its reflection.
 */

/** What a bridge is read from. */
export interface BridgeReader {
  road(x: number, z: number): number;
  water(x: number, z: number): number;
  height(x: number, z: number): number;
  /** The way over a tile is stepping stones the river left, and no bridge (the sim's `Flags.ford`). */
  ford?(x: number, z: number): boolean;
}

export interface Bridge {
  /** It runs along x, else along z. */
  alongX: boolean;
  /** The line of tiles it runs on (their z, or their x), and its first and last tile over the water. */
  line: number;
  from: number;
  to: number;
  /** The road it carries. */
  kind: number;
  /** The ground it springs from and lands on (world y), and how far its deck climbs over the line between. */
  y0: number;
  y1: number;
  crown: number;
  /** Half its deck's width, parapets and rails and all. */
  half: number;
  /** Where its piers stand along it (world). */
  piers: readonly number[];
  /** Another bridge lies right beside it on the low side, the high side: no parapet between the two. */
  joined: readonly [boolean, boolean];
  /** No bridge at all: a line of stepping stones (`fordStones`), and whoever crosses goes from top to top. */
  ford?: true;
}

const N = MAP_SIZE;
/** The most tiles of water a road crosses (the sim's rule), with a tile to spare. */
const LONGEST = 7;
/** How far over the water a deck is held, whatever the banks. */
const CLEARANCE = 0.24;
/** By road kind (path, lane, street): half the width, and how far the deck bows. */
const HALF = [0, 0.29, 0.4, 0.46] as const;
const BOW = [0, 0.15, 0.09, 0.26] as const;
/** The span a stone arch makes, and the reach between a timber bridge's trestles (tiles). */
const ARCH = 1.75;
const TRESTLE = 1.35;
/** The longest a footbridge goes on its two logs alone. */
const LOGS = 3.4;

/** The tops of a crossing's stones over the water, and how many there are to a tile. */
const STONE_TOP = 0.075;
const STONES = 2;

const inMap = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < N && z < N;

/** A road over water, which is a bridge's tile. */
const over = (r: BridgeReader, x: number, z: number): boolean =>
  inMap(x, z) && r.road(x, z) > 0 && r.water(x, z) > 0;

/** The run of bridge tiles through a tile along one axis, and whether it lands on ground at both ends. */
function runAlong(
  r: BridgeReader,
  x: number,
  z: number,
  alongX: boolean,
): { from: number; to: number; lands: boolean } {
  const at = alongX ? x : z;
  const is = (a: number): boolean => (alongX ? over(r, a, z) : over(r, x, a));
  const dry = (a: number): boolean =>
    alongX
      ? inMap(a, z) && !r.water(a, z) && r.road(a, z) > 0
      : inMap(x, a) && !r.water(x, a) && r.road(x, a) > 0;
  let from = at;
  let to = at;
  while (at - from < LONGEST && is(from - 1)) from--;
  while (to - at < LONGEST && is(to + 1)) to++;
  return { from, to, lands: dry(from - 1) && dry(to + 1) };
}

/** Whether a bridge tile's road runs along x: the way that lands at both ends, else the way it joins. */
function runsAlongX(r: BridgeReader, x: number, z: number): boolean {
  const a = runAlong(r, x, z, true);
  const b = runAlong(r, x, z, false);
  if (a.lands !== b.lands) return a.lands;
  const la = a.to - a.from;
  const lb = b.to - b.from;
  // Neither lands (half built) or both do: a road beside it on that line, then the shorter way over.
  const road = (dx: number, dz: number): boolean => inMap(x + dx, z + dz) && r.road(x + dx, z + dz) > 0;
  const ew = road(1, 0) || road(-1, 0);
  const ns = road(0, 1) || road(0, -1);
  if (ew !== ns) return ew;
  return ew ? la <= lb : true;
}

/** The bridge a tile is part of, or null. Pure in the map; both players' laptops build the same one. */
export function bridgeAt(r: BridgeReader, x: number, z: number): Bridge | null {
  if (!over(r, x, z)) return null;
  const alongX = runsAlongX(r, x, z);
  const { from, to } = runAlong(r, x, z, alongX);
  const line = alongX ? z : x;
  const tile = (a: number, l: number): [number, number] => (alongX ? [a, l] : [l, a]);
  let kind = 0;
  for (let a = from; a <= to; a++) kind = Math.max(kind, r.road(...tile(a, line)));
  kind = Math.min(kind, Road.street);
  const bank = (a: number): number => {
    const [bx, bz] = tile(a, line);
    return inMap(bx, bz) && !r.water(bx, bz) ? levelY(r.height(bx, bz)) : levelY(0);
  };
  const long = to - from + 1;
  const piers: number[] = [];
  const spans =
    kind === Road.street
      ? Math.max(2, Math.round(long / ARCH))
      : kind === Road.path && long <= LOGS
        ? 1
        : Math.max(2, Math.round(long / TRESTLE));
  for (let k = 1; k < spans; k++) piers.push(from + (long * k) / spans);
  if (r.ford?.(x, z)) {
    const y = WATER_Y + STONE_TOP;
    return {
      alongX,
      line,
      from,
      to,
      kind,
      y0: y,
      y1: y,
      crown: 0,
      half: 0.24,
      piers: [],
      joined: [false, false],
      ford: true,
    };
  }
  const beside = (l: number): boolean => {
    const mid = tile((from + to) >> 1, l);
    return over(r, ...mid) && runsAlongX(r, ...mid) === alongX;
  };
  return {
    alongX,
    line,
    from,
    to,
    kind,
    y0: bank(from - 1),
    y1: bank(to + 1),
    crown: BOW[kind]! + (kind === Road.street ? 0.025 * (long - 3) : 0),
    half: HALF[kind]!,
    piers,
    joined: [beside(line - 1), beside(line + 1)],
  };
}

/** The deck's height at `a` along a bridge (world); past its ends it meets the banks. */
export function deckY(b: Bridge, a: number): number {
  if (b.ford) return b.y0;
  const long = b.to - b.from + 1;
  const t = Math.min(1, Math.max(0, (a - b.from) / long));
  const y = b.y0 + (b.y1 - b.y0) * t + b.crown * 4 * t * (1 - t);
  // From a low bank it climbs clear of the water first.
  const low = WATER_Y + CLEARANCE - y;
  if (low <= 0) return y;
  const in_ = Math.min(1, Math.min(t, 1 - t) * long * 2.6);
  return y + low * in_ * in_ * (3 - 2 * in_);
}

/** The height of the deck over a world point, or null where there is no bridge. */
export function deckAt(r: BridgeReader, px: number, pz: number): number | null {
  const x = Math.floor(px);
  const z = Math.floor(pz);
  if (!over(r, x, z)) return null;
  const b = bridgeAt(r, x, z)!;
  return deckY(b, b.alongX ? px : pz);
}

/** Every bridge with a tile in [x0, x1] x [z0, z1], once each. */
export function bridgesIn(r: BridgeReader, x0: number, z0: number, x1: number, z1: number): Bridge[] {
  const out: Bridge[] = [];
  const seen = new Set<number>();
  for (let z = Math.max(0, z0); z <= Math.min(N - 1, z1); z++)
    for (let x = Math.max(0, x0); x <= Math.min(N - 1, x1); x++) {
      if (seen.has(z * N + x) || !over(r, x, z)) continue;
      const b = bridgeAt(r, x, z)!;
      for (let a = b.from; a <= b.to; a++) seen.add(b.alongX ? b.line * N + a : a * N + b.line);
      out.push(b);
    }
  return out;
}

/** A pier's half thickness along the bridge, and how far a stone one's nose stands out past the arch. */
export const PIER_HALF = 0.15;
export const NOSE = 0.24;
/** A trestle's legs: how thick, and how far apart they stand at the water. */
export const LEG = 0.045;

/**
 * What of a bridge stands in the stream, as the stones that part the current (`waterGeometry`): a stone
 * pier's two cutwaters, a trestle's legs.
 */
export function pierStones(b: Bridge): RiverStone[] {
  if (b.ford) return fordStones(b);
  const mid = b.line + 0.5;
  const at = (a: number, c: number, r: number): RiverStone => ({
    ...(b.alongX ? { x: a, z: mid + c } : { x: mid + c, z: a }),
    r,
    up: 0.3,
    step: false,
  });
  const out: RiverStone[] = [];
  for (const a of b.piers) {
    if (b.kind === Road.street)
      out.push(at(a, -b.half - NOSE * 0.35, 0.16), at(a, b.half + NOSE * 0.35, 0.16));
    else out.push(at(a, -b.half - 0.02, LEG * 1.6), at(a, b.half + 0.02, LEG * 1.6));
  }
  return out;
}

/** The stones of a crossing the river left: two to a tile, a little ragged, flat on top (`step-stone`). */
export function fordStones(b: Bridge): RiverStone[] {
  const out: RiverStone[] = [];
  for (let k = 0; k < (b.to - b.from + 1) * STONES; k++) {
    const roll = (salt: number): number => hash2(b.line * 7 + (b.alongX ? 1 : 0), (b.from + k) * 3, salt);
    const a = b.from + (k + 0.5) / STONES + (roll(731) - 0.5) * 0.08;
    const c = b.line + 0.5 + (roll(732) - 0.5) * 0.2;
    out.push({
      ...(b.alongX ? { x: a, z: c } : { x: c, z: a }),
      r: 0.17 + roll(733) * 0.05,
      up: STONE_TOP,
      step: true,
    });
  }
  return out;
}

/** How dark the water lies under the bridges at a point: 1 beneath a deck, 0 clear of it. */
export function shadeUnder(bridges: readonly Bridge[], px: number, pz: number): number {
  let shade = 0;
  for (const b of bridges) {
    if (b.ford) continue;
    const [a, c] = b.alongX ? [px, pz - b.line - 0.5] : [pz, px - b.line - 0.5];
    if (a < b.from - 0.5 || a > b.to + 1.5) continue;
    const out = Math.abs(c) - b.half;
    const t = out <= -0.06 ? 1 : out >= 0.22 ? 0 : 1 - (out + 0.06) / 0.28;
    shade = Math.max(shade, t * t * (3 - 2 * t));
  }
  return shade;
}
