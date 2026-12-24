// The night itself with the whole town running, not only its own system: every rule asked at the very tick of
// each move, nobody's evening the worse for it, and a town saved in the middle of it that wakes to the same
// morning.
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { tickOfTurn } from '../../src/systems/wilds/hours';
import { finderOf } from '../../src/systems/wilds/where';
import { runTick } from '../../src/turn';
import { comingDay, ctxOf, foretold, playTo, tickOf, town, type Town } from './kit';
import { hurtsNow } from './safety';

/** Ten in the evening before it, three moves told and the winter as winter begins it. */
function eve(name: Town, ids: readonly string[]): { s: WorldState; due: number } {
  const s = town(name);
  const due = comingDay(s, 3, 4);
  s.tick = tickOf(due - 1, 21);
  s.wilds.past = [
    { year: -9, power: 'wood', turn: 'none', tile: 40 * 192 + 40, standing: 'made', name: 'Long Ago' },
  ];
  s.wilds.moves = ids.map((id) => ({ ...foretold(s, id)!, due }));
  const ctx = ctxOf(s);
  playTo(s, ctx, due - 1, 22);
  return { s, due };
}

describe('the night, with the whole town running', () => {
  for (const [name, ids] of [
    ['village', ['bank', 'saplings', 'ledge']],
    ['willow', ['island', 'giant', 'spring']],
    ['ember', ['backwater', 'deer', 'menhir']],
  ] as const)
    it(`${name}: ${ids.join(', ')}, and nobody the worse for any of it`, () => {
      const { s, due } = eve(name, ids);
      const ctx = ctxOf(s);
      const folk = s.residents.length;
      let made = 0;
      while (s.tick < tickOf(due, 8)) {
        const k = s.wilds.moves.findIndex((_, j) => tickOfTurn(s.wilds.moves, j) === s.tick);
        if (k >= 0) expect(hurtsNow(s, k, name)).toEqual([]);
        runTick(s, ctx);
        ctx.events.length = 0;
        if (k < 0) continue;
        const move = s.wilds.moves[k]!;
        expect(move.standing).toBe('made');
        expect(finderOf(s, move.tile)?.stage).not.toBe('child');
        made++;
      }
      expect(made).toBe(3);
      expect(s.residents.length).toBeGreaterThanOrEqual(folk);
      expect(s.chronicle.filter((c) => c.kind === 'valley-turn')).toHaveLength(3);
    }, 60_000);

  it('is the same morning for a town that was saved in the middle of it', () => {
    const { s, due } = eve('village', ['stones', 'corner', 'drift']);
    playTo(s, ctxOf(s), due, 2);
    const twin = deserialize(serialize(s));
    expect(s.wilds.moves.filter((m) => m.standing === 'made').length).toBeLessThan(3);
    playTo(s, ctxOf(s), due, 9);
    playTo(twin, ctxOf(twin), due, 9);
    expect(hashState(twin)).toBe(hashState(s));
  }, 60_000);
});
