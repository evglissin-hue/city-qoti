// What a street itself has to show (docs/spec/23-two-at-the-table.md, 3): a stretch people walk in the
// dark, a stretch with nothing kind on it, and a line the town has trodden across the grass by itself.
import { WALK } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Decor, WorldState } from '../../../contracts';
import { canPaintRoad } from '../../../rules/road';
import { findById } from '../../../state/entities';
import { shownName } from '../../../state/evenings';
import { worldIndex } from '../../../state/worldIndex';
import {
  laidSince,
  pieceNear,
  piecesOpen,
  pieceToTake,
  roomFor,
  tileRect,
  tilesFor,
} from '../../table/credit';
import { canSpend, PIECE_COINS } from '../../table/means';
import { litTiles } from '../../threats/api';
import { DESIRE_PATH_WEAR } from '../../traffic/wear';
import { middleStep, neighborOf, runs, type Along, type Found, type SightRule } from './along';
import { content } from '@qoti/content';

const S = MAP_SIZE;

function streetName(state: WorldState, a: Along, tile: number): string | null {
  const id = a.streets.get(tile);
  const street = id === undefined ? undefined : findById(state.streets, id);
  return street ? shownName(street) : null;
}

function isLantern(d: Decor): boolean {
  return content.decorById.get(d.def)?.tags.includes('lantern') ?? false;
}

function mean(layer: { readonly [i: number]: number }, tiles: readonly number[]): number {
  let sum = 0;
  for (const t of tiles) sum += layer[t]!;
  return sum / Math.max(1, tiles.length);
}

/** The fills of a street sight: its name when it has one, and a count when it is a count at all. */
function said(street: string | null, n: number): [string, string | number][] {
  return [...(street ? ([['street', street]] as [string, string][]) : []), ['n', n]];
}

export const dark: SightRule = {
  id: 'dark',
  find(state, a) {
    if (!canSpend(state, PIECE_COINS) || piecesOpen(state, 'lantern').length === 0) return [];
    const eve = state.map.footfallEve;
    const lit = litTiles(state);
    const lamps = state.decor.filter(isLantern);
    const out: Found[] = [];
    // The layer holds about two evenings of walking.
    for (const run of runs(a, WALK.darkTiles, (t) => !lit.has(t) && eve[t]! >= WALK.darkFolk)) {
      const at = middleStep(run, (i) => {
        const here = tileRect(a.way[i]!);
        return !lamps.some((d) => pieceNear(d, here, 2)) && roomFor(state, 'lantern', here, 1);
      });
      if (at < 0) continue;
      const tile = a.way[at]!;
      const n = Math.round(mean(eve, a.way.slice(run[0], run[1] + 1)) / 2);
      out.push({
        kind: 'dark',
        tile,
        at,
        subject: a.streets.has(tile) ? `street:${a.streets.get(tile)!}` : `tile:${tile}`,
        more: Math.min(24, n * 2 + (run[1] - run[0])),
        fills: said(streetName(state, a, tile), n),
        who: neighborOf(state, tile),
        n,
        ref: { kind: 'tile', tile, radius: 3 },
        take: () => pieceToTake(state, 'lantern'),
      });
    }
    return out;
  },
  right(state, s) {
    const at = tileRect(s.tile);
    const laid = laidSince(state, s.from, (d) => isLantern(d) && pieceNear(d, at, WALK.by));
    return laid.n > 0 ? { by: laid.by } : null;
  },
};

export const bare: SightRule = {
  id: 'bare',
  find(state, a) {
    if (!canSpend(state, PIECE_COINS) || piecesOpen(state, 'flower').length === 0) return [];
    const { charm, footfallDay, road } = state.map;
    const out: Found[] = [];
    for (const run of runs(a, WALK.bareTiles, (t) => charm[t]! < WALK.bareCharm && road[t] !== 0)) {
      // Room for as many as are asked for, where somebody would put them.
      const at = middleStep(
        run,
        (i) => tilesFor(state, 'flower', tileRect(a.way[i]!), 2, WALK.barePieces) >= WALK.barePieces,
      );
      if (at < 0) continue;
      const tile = a.way[at]!;
      const n = Math.round(mean(footfallDay, a.way.slice(run[0], run[1] + 1)) / 2);
      out.push({
        kind: 'bare',
        tile,
        at,
        subject: a.streets.has(tile) ? `street:${a.streets.get(tile)!}` : `tile:${tile}`,
        more: Math.min(20, n + (run[1] - run[0])),
        fills: said(streetName(state, a, tile), n),
        who: neighborOf(state, tile),
        n,
        ref: { kind: 'tile', tile, radius: 3 },
        take: () => pieceToTake(state, 'flower'),
      });
    }
    return out;
  },
  right(state, s) {
    const laid = kindPieces(state, s.tile, s.from);
    return laid.n >= WALK.barePieces ? { by: laid.by } : null;
  },
  count(state, s) {
    return [Math.min(WALK.barePieces, kindPieces(state, s.tile, s.from).n), WALK.barePieces];
  },
};

/** Pieces with some charm to them, put down near a tile since. */
function kindPieces(state: WorldState, tile: number, from: number): ReturnType<typeof laidSince> {
  const at = tileRect(tile);
  return laidSince(
    state,
    from,
    (d, def) => (def.charm ?? []).some((c) => c.value > 0) && pieceNear(d, at, WALK.by + 1),
  );
}

export const shortcut: SightRule = {
  id: 'shortcut',
  find(state, a) {
    const { wear, road, occupant } = state.map;
    const reader = worldIndex(state).reader;
    const trodden = (t: number): boolean =>
      a.step[t]! >= 0 && wear[t]! >= DESIRE_PATH_WEAR && road[t] === 0 && occupant[t] === 0;
    const seen = new Set<number>();
    const out: Found[] = [];
    for (const t0 of a.tiles) {
      if (!trodden(t0) || seen.has(t0)) continue;
      const line = [t0];
      seen.add(t0);
      for (let q = 0; q < line.length; q++) {
        const t = line[q]!;
        for (const n of [t - 1, t + 1, t - S, t + S, t - S - 1, t - S + 1, t + S - 1, t + S + 1])
          if (n >= 0 && n < wear.length && !seen.has(n) && trodden(n)) {
            seen.add(n);
            line.push(n);
          }
      }
      if (line.length < WALK.shortcutTiles) continue;
      // The trodden tile nearest the middle of it that would take a path.
      const cx = mean(
        line.map((t) => t % S),
        line.map((_, i) => i),
      );
      const cz = mean(
        line.map((t) => Math.floor(t / S)),
        line.map((_, i) => i),
      );
      const off = (t: number): number => {
        const x = t % S;
        const z = (t - x) / S;
        return (x - cx) * (x - cx) + (z - cz) * (z - cz);
      };
      line.sort((p, q) => off(p) - off(q) || p - q);
      const tile = line.find((t) => canPaintRoad(reader, 'path', [[t % S, Math.floor(t / S)]]).ok) ?? -1;
      if (tile < 0) continue;
      out.push({
        kind: 'shortcut',
        tile,
        at: a.step[tile]!,
        subject: `tile:${tile}`,
        more: Math.min(20, line.length),
        fills: [['n', line.length]],
        who: neighborOf(state, tile),
        n: line.length,
        ref: { kind: 'tile', tile, radius: 2 },
        take: () => ({ tool: 'path' }),
      });
    }
    return out;
  },
  right: (state, s) => (state.map.road[s.tile] ? {} : null),
  gone: (state, s) => state.map.occupant[s.tile] !== 0,
};
