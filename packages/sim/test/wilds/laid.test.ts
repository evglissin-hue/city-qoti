// What stands on ground the valley takes is carried off it and laid by, and goes down again free; and ground
// where something has happened since it was marked out is let alone.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TILE_FP } from '../../src/constants';
import type { WildMove, WorldState } from '../../src/contracts';
import { placeIndex } from '../../src/systems/places/index';
import { stands } from '../../src/systems/wilds/foretell';
import { isFree, readLand } from '../../src/systems/wilds/land';
import { makeMove } from '../../src/systems/wilds/night';
import { run } from '../helpers';
import { at, ctxOf, foretold, town } from './kit';

const mid = (v: number): number => v * TILE_FP + (TILE_FP >> 1);
/** A piece that costs coins and is open from the start. */
const PIECE = content.decor.find((d) => !d.locked && !d.linear && !d.onWater && !d.seats && d.cost?.coins)!;

function put(s: WorldState, tile: number, def = PIECE.id): boolean {
  const [x, z] = at(tile);
  const n = s.decor.length;
  run(s, { t: 'decor.place', def, fx: mid(x), fz: mid(z), rot: 0 });
  return s.decor.length > n;
}

/** A dry tile the river means to take, in the middle of its bite. */
const bank = (s: WorldState, move: WildMove): number =>
  move.tiles.find((t) => !s.map.water[t] && move.tiles.includes(t + 1) && !s.map.water[t + 1])!;

describe('what stood there', () => {
  it('is laid by, and goes down again free', () => {
    const s = town('village');
    s.economy.treasury = 10_000_000;
    const move = foretold(s, 'bank')!;
    s.wilds.moves = [move];
    expect(put(s, bank(s, move))).toBe(true);
    const pieces = s.decor.length;
    makeMove(s, ctxOf(s), move);
    expect(move.standing).toBe('made');
    expect(s.decor.length).toBe(pieces - 1 + s.decor.filter((d) => d.def === 'gravel-heap').length);
    expect(s.wilds.laidBy).toEqual([[PIECE.id, 1]]);

    // It goes down again for nothing: once.
    const had = s.economy.treasury;
    const land = readLand(s);
    const free = [...s.map.terrain.keys()].filter((t) => isFree(land, t) && !s.map.tree[t]);
    expect(put(s, free[0]!)).toBe(true);
    expect(s.economy.treasury).toBe(had);
    expect(s.wilds.laidBy).toEqual([]);
    expect(put(s, free[200]!)).toBe(true);
    expect(s.economy.treasury).toBeLessThan(had);
  });

  it('is let alone where something has happened since', () => {
    const s = town('village');
    s.economy.treasury = 10_000_000;
    const move = foretold(s, 'bank')!;
    const seat = content.decor.find((d) => !d.locked && !d.linear && !d.onWater && d.seats)!;
    expect(put(s, bank(s, move), seat.id)).toBe(true);
    // A bench on the bank is only a bench. A bench where somebody was asked to marry is a place.
    expect(stands(s, move)).toBe(true);
    const { id } = placeIndex(s).places.find((p) => p.tiles.includes(bank(s, move)))!;
    const memories = [{ kind: 'proposal', day: 60, who: [], text: 'Somebody was asked, and said yes.' }];
    const row = s.places.find((p) => p.id === id);
    if (row) row.memories = memories;
    else s.places.push({ id, memories } as unknown as WorldState['places'][number]);
    expect(stands(s, move)).toBe(false);
  });
});
