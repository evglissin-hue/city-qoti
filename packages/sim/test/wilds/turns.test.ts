// Every move the river, the wood and the hill can make, made on four saved towns: what it does to the ground,
// and that nobody is the worse for it (./safety.ts asks). The bench makes them on twenty more
// (tools/bench/src/turns.ts), and plays on.
import { wildTurns } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { Water } from '../../src/map/layers';
import { hashState } from '../../src/state/hash';
import { reachOf } from '../../src/state/reach';
import { makeMove } from '../../src/systems/wilds/night';
import { turnOf, turns } from '../../src/systems/wilds/turns';
import { at, ctxOf, foretold, S, town, TOWN_NAMES } from './kit';
import { IDLE, idlePath } from './path';
import { hurts, standing } from './safety';

/** Two of the moves are about a walk nobody takes, and none of these towns has one until somebody lays it. */
function walks(s: WorldState, id: string): void {
  const where = IDLE[id];
  if (where) idlePath(s, ctxOf(s), where);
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
        walks(s, id);
        const move = foretold(s, id);
        if (!move) continue;
        made++;
        const before = standing(s);
        const dice = s.rng.slice();
        s.wilds.moves = [move];
        // (An answer is a welcome to a gift, and would talk any of the others out of it.)
        move.answered = move.gift;
        makeMove(s, ctxOf(s), move);
        expect(move.standing, `${name} ${id}`).toBe('made');
        expect(s.rng, `${name} ${id}: the town's own dice`).toEqual(dice);
        expect(move.name, `${name} ${id}`).toBeTruthy();
        expect(move.was?.length).toBe(move.tiles.length);
        expect(hurts(before, s, [move], `${name} ${id}`)).toEqual([]);
      }
      expect(made, `towns with ground for ${id}`).toBeGreaterThan(1);
    });
  }

  it('is the same move on the same ground whoever looks', () => {
    for (const id of ['island', 'saplings', 'spring']) {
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

describe('the wood gives up a giant', () => {
  it('where somebody can walk to it and sit down', () => {
    for (const name of TOWN_NAMES) {
      const s = town(name);
      const first = foretold(s, 'giant');
      if (!first) continue;
      expect(reachOf(s)[first.tile], name).toBe(1);
      // With water all round it, it can still be seen from the nearest window, and is no use to anybody.
      const [x, z] = at(first.tile);
      for (let dz = -5; dz <= 5; dz++)
        for (let dx = -5; dx <= 5; dx++)
          if (Math.max(Math.abs(dx), Math.abs(dz)) === 5) s.map.water[(z + dz) * S + x + dx] = Water.pond;
      s.networkVersion += 1;
      expect(reachOf(s)[first.tile], name).toBe(0);
      const next = foretold(s, 'giant');
      expect(next?.tile, name).not.toBe(first.tile);
      if (next) expect(reachOf(s)[next.tile], name).toBe(1);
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
