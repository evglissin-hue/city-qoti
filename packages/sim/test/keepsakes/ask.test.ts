// The card's line for a spot with a story and nowhere to sit: asked while there is a night to do it in,
// done by a bench put down near enough, by whoever put it, and gone by itself at six.
import { describe, expect, it } from 'vitest';
import type { TableLine, WorldState } from '../../src/contracts';
import { keepsakeAsks } from '../../src/systems/table/asks/keepsakes';
import { run } from '../helpers';
import { bench, benchPlace, DAY, everywhere, happened, passTo, put, rememberingVillage } from './kit';

function bared(): { s: WorldState; key: string } {
  const s = rememberingVillage();
  const id = bench(s, 50, 58);
  happened(s, benchPlace(id));
  expect(keepsakeAsks.asks(s)).toEqual([]);
  run(s, { t: 'decor.remove', ids: [id] }, 0, s.lastTurn + 1);
  const [ask] = keepsakeAsks.asks(s);
  // As the card would hold it.
  s.table.lines = [{ ...ask!, from: s.nextId } as unknown as TableLine];
  return { s, key: ask!.key };
}

describe('the card’s line for what waits', () => {
  it('points at the spot with a bench in hand, and is done by one put down near enough', () => {
    const { s, key } = bared();
    const [ask] = keepsakeAsks.asks(s);
    expect(ask).toMatchObject({ lane: 'hearth', ref: { kind: 'tile', tile: 58 * 192 + 50 } });
    expect(ask!.take?.tool).toBe('decor');
    expect(ask!.text).not.toMatch(/[{}]/);
    expect(keepsakeAsks.look(s, key)).toEqual({ standing: 'open' });
    put(s, 'bench', 58, 58, 1);
    expect(keepsakeAsks.look(s, key).standing).toBe('open');
    put(s, 'bench', 51, 57, 1);
    expect(keepsakeAsks.look(s, key)).toEqual({ standing: 'done', by: [1] });
    expect(everywhere(s).kept.length).toBe(1);
  });

  it('is not asked on the morning it would be too late, and goes when that has gone', () => {
    const { s, key } = bared();
    passTo(s, DAY + 1, 5);
    s.tick += 20;
    expect(keepsakeAsks.asks(s)).toEqual([]);
    expect(keepsakeAsks.look(s, key).standing).toBe('open');
    passTo(s, DAY + 1, 6);
    expect(keepsakeAsks.look(s, key).standing).toBe('gone');
  });
});
