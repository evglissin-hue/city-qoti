// Every move the river, the wood and the hill can make, made on four saved towns: what it does to the ground,
// and that nobody is the worse for it (./safety.ts asks). The bench makes them on twenty more
// (tools/bench/src/turns.ts), and plays on.
import { wildTurnById, wildTurns } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WildMove, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { dueOn, groundFor, yearOf } from '../../src/systems/wilds/foretell';
import { readLand } from '../../src/systems/wilds/land';
import { makeMove } from '../../src/systems/wilds/night';
import { turnOf, turns } from '../../src/systems/wilds/turns';
import { dayIndex } from '../../src/systems/economy/time';
import { ctxOf, town, TOWN_NAMES } from './kit';
import { hurts, standing } from './safety';

/** A move of one kind on the best ground for it, or null where a town has none. */
export function foretold(s: WorldState, id: string): WildMove | null {
  const def = wildTurnById.get(id)!;
  const year = yearOf(dayIndex(s.tick));
  const g = groundFor(readLand(s), def, year, []);
  if (!g) return null;
  return {
    power: def.power,
    turn: id,
    tiles: g.tiles,
    parts: g.parts,
    tile: g.tile,
    told: dayIndex(s.tick),
    due: dueOn(year),
    standing: 'foretold',
    gift: def.gift,
    answered: false,
    count: [0, 0, def.want],
  };
}

describe('the moves', () => {
  it('has a file for every row and a row for every file', () => {
    expect(turns.map((t) => t.id).sort()).toEqual(wildTurns.map((t) => t.id).sort());
    expect(turns.map((t) => t.id)).toEqual(turns.map((t) => t.id).sort());
  });

  for (const { id } of wildTurns) {
    it(`${id}: is made somewhere, and nobody is the worse for it`, () => {
      let made = 0;
      for (const name of TOWN_NAMES) {
        const s = town(name);
        const move = foretold(s, id);
        if (!move) continue;
        made++;
        const before = standing(s);
        s.wilds.moves = [move];
        makeMove(s, ctxOf(s), move);
        expect(move.standing, `${name} ${id}`).toBe('made');
        expect(move.name, `${name} ${id}`).toBeTruthy();
        expect(move.was?.length).toBe(move.tiles.length);
        expect(hurts(before, s, [move], `${name} ${id}`)).toEqual([]);
      }
      expect(made, `towns with ground for ${id}`).toBeGreaterThan(1);
    });
  }

  it('is the same move on the same ground whoever looks', () => {
    for (const { id } of wildTurns) {
      const [a, b] = [town('village'), town('village', [0])];
      const [m, n] = [foretold(a, id), foretold(b, id)];
      expect(m?.tiles, id).toEqual(n?.tiles);
      if (!m) continue;
      const twin = town('village');
      const other = foretold(twin, id)!;
      a.wilds.moves = [m];
      twin.wilds.moves = [other];
      makeMove(a, ctxOf(a), m);
      makeMove(twin, ctxOf(twin), other);
      expect(hashState(a), id).toBe(hashState(twin));
    }
  });
});

describe('the river takes a bite', () => {
  it('moves over: water where the bank was, a beach across from it, and deep water down its middle', () => {
    const s = town('village');
    const move = foretold(s, 'bank')!;
    const water = s.map.water.slice();
    makeMove(s, ctxOf(s), move);
    const took = move.tiles.filter((t) => !water[t]);
    const left = move.tiles.filter((t) => water[t]);
    expect(took.length).toBeGreaterThan(left.length);
    expect(left.length).toBeGreaterThan(1);
    for (const t of took) expect(s.map.water[t]).toBeGreaterThan(0);
    for (const t of left) expect(s.map.water[t]).toBe(0);
    // What the river was is kept: the river's own shape goes on from it.
    expect(s.wilds.bed.map(([t]) => t)).toEqual(move.tiles);
    for (const [t, w] of s.wilds.bed) expect(w).toBe(water[t]);
  });

  it('is held by roots', () => {
    const s = town('village');
    const move = foretold(s, 'bank')!;
    const turn = turnOf('bank')!;
    const from = turn.count(s, move);
    const bank = move.tiles.find((t) => !s.map.water[t] && !s.map.tree[t])!;
    s.map.tree[bank] = 8;
    expect(turn.count(s, move)).toBe(from + 1);
  });
});
