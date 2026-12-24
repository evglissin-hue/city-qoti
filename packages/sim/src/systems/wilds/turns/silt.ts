// The river lays its silt on a field. It comes up in the night over the low end of somebody's plowland and goes
// home again before breakfast, and what it leaves behind is a hand deep and black: the soil is the better for it
// for good.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import { Terrain } from '../../../map/layers';
import { FERTILITY_TOP } from '../../weather/silt';
import { isRiver, type Land } from '../land';
import { piecesRound } from './round';
import { best, ground, type Ground, type WildTurn } from './turn';

const S = MAP_SIZE;
/** Tiles from the river it will go for a field, how much it lays down, and how much more where it is caught. */
const REACH = 12;
const LAYS = 14;
const CAUGHT = 24;
const LEAST = 6;
const MOST = 12;
/** Soil already this good has no use for it. */
const RICH = 92;

/** Tiles to the river from each of the map's, up to `REACH` (0 past it). */
function riverSteps(land: Land): Uint8Array {
  const water = land.state.map.water;
  const d = new Uint8Array(S * S);
  let edge: number[] = [];
  for (let i = 0; i < S * S; i++) if (isRiver(water[i]!)) edge.push(i);
  const seen = new Uint8Array(S * S);
  for (const i of edge) seen[i] = 1;
  for (let k = 1; k <= REACH; k++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % S;
      for (const n of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) {
        if (n < 0 || n >= S * S || seen[n]) continue;
        seen[n] = 1;
        d[n] = k;
        next.push(n);
      }
    }
    edge = next;
  }
  return d;
}

export const silt: WildTurn = {
  id: 'silt',

  grounds(land) {
    const m = land.state.map;
    const steps = riverSteps(land);
    /** Plowland first; in a valley with none by the river, the low grass where some could be. */
    const takes = (i: number, field: boolean): boolean =>
      steps[i]! > 0 &&
      !m.water[i] &&
      !m.occupant[i] &&
      !m.road[i] &&
      m.fertility[i]! < RICH &&
      m.height[i]! <= 2 &&
      (field
        ? m.fieldOwner[i]! > 0
        : !m.fieldOwner[i] &&
          !land.kept[i] &&
          (m.terrain[i] === Terrain.grass || m.terrain[i] === Terrain.meadow));
    const out: Ground[] = [];
    for (const field of [true, false]) {
      if (!field && out.length > 0) break;
      for (let i = S * 12; i < S * (S - 12); i++) {
        if (!takes(i, field) || (!field && (i % 3 !== 0 || land.home[i]! > 18))) continue;
        // It spreads from where it comes in, the nearest to the river first.
        const parts: number[] = [i];
        const seen = new Set(parts);
        for (let h = 0; h < parts.length && parts.length < MOST; h++) {
          const near = [parts[h]! - 1, parts[h]! + 1, parts[h]! - S, parts[h]! + S];
          for (const n of near.sort((a, b) => steps[a]! - steps[b]! || a - b)) {
            if (parts.length >= MOST || seen.has(n) || !takes(n, field)) continue;
            seen.add(n);
            parts.push(n);
          }
        }
        if (parts.length < LEAST) continue;
        const thin = parts.reduce((n, t) => n + (100 - m.fertility[t]!), 0);
        out.push(
          ground(
            parts.map((t) => [t, WILD_PARTS.silt]),
            i,
            Math.floor(thin / parts.length) +
              parts.length * 3 -
              steps[i]! * 4 -
              Math.floor(land.home[i]! / 4),
          ),
        );
      }
    }
    return best(out);
  },

  edits: (state, move) =>
    move.tiles.map((tile) => ({
      tile,
      fertility: Math.min(FERTILITY_TOP, state.map.fertility[tile]! + (move.answered ? CAUGHT : LAYS)),
    })),

  /** Hedge, fence or wall round it, to catch what the water brings. */
  count: (state, move) => piecesRound(state, move.tiles, 2, ['hedge', 'fence', 'wall', 'low-wall']),
};
