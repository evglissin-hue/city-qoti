// A bridge, as two people walking out from its ends would tell it: a straight run of road over the water, with
// road on dry land to stand on at either end. Read from the map alone, by the sim that asks for one and the
// screens that draw it.
import { MAP_SIZE } from '../constants';

export interface BridgeRun {
  /** 0 runs along x, 1 along z. */
  axis: 0 | 1;
  /** The line of tiles it is on (their z, or their x), and its first and last tile over the water. */
  row: number;
  from: number;
  to: number;
}

/** What it is read from. */
export interface BridgeMap {
  readonly road: ArrayLike<number>;
  readonly water: ArrayLike<number>;
}

const tileOf = (axis: 0 | 1, row: number, along: number): number =>
  axis === 0 ? row * MAP_SIZE + along : along * MAP_SIZE + row;

/** The tile of a bridge's own middle, for whatever keeps one tile of it. */
export const bridgeTile = (b: BridgeRun): number => tileOf(b.axis, b.row, (b.from + b.to) >> 1);

/** How long it is over the water, in tiles. */
export const bridgeLong = (b: BridgeRun): number => b.to - b.from + 1;

/** The bridge a tile over the water is part of, along whichever way it lands on dry road at both ends, or null. */
export function bridgeAt({ road, water }: BridgeMap, tile: number): BridgeRun | null {
  if (!road[tile] || !water[tile]) return null;
  const x = tile % MAP_SIZE;
  const z = (tile - x) / MAP_SIZE;
  let best: BridgeRun | null = null;
  for (const axis of [0, 1] as const) {
    const [row, at] = axis === 0 ? [z, x] : [x, z];
    const over = (k: number): boolean => {
      const t = tileOf(axis, row, k);
      return k >= 0 && k < MAP_SIZE && !!road[t] && !!water[t];
    };
    const dry = (k: number): boolean => {
      const t = tileOf(axis, row, k);
      return k >= 0 && k < MAP_SIZE && !!road[t] && !water[t];
    };
    let from = at;
    let to = at;
    while (over(from - 1)) from--;
    while (over(to + 1)) to++;
    if (!dry(from - 1) || !dry(to + 1)) continue;
    const run: BridgeRun = { axis, row, from, to };
    if (!best || bridgeLong(run) < bridgeLong(best)) best = run;
  }
  return best;
}

/** The longest bridge of a valley, the first of them where two are as long; null with none `least` tiles long. */
export function longestBridge(map: BridgeMap, least: number): BridgeRun | null {
  let best: BridgeRun | null = null;
  for (let t = 0; t < map.road.length; t++) {
    if (!map.road[t] || !map.water[t]) continue;
    const b = bridgeAt(map, t);
    // Each is met once a tile: the first tile of it will do.
    if (!b || tileOf(b.axis, b.row, b.from) !== t || bridgeLong(b) < least) continue;
    if (!best || bridgeLong(b) > bridgeLong(best)) best = b;
  }
  return best;
}
