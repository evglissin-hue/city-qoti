// The riddle on the day's card (docs/spec/23-two-at-the-table.md, 1 and 4): what is new, whom to ask, what to
// choose, short enough for the card and never saying where a thing is.
import { riddles, riddleWords, TABLE } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { dayIndex } from '../../src/systems/economy/time';
import { riddleAsks } from '../../src/systems/table/asks/riddle';
import { act, morningOf, PAIR, riddleOn, SOLO, stock, town } from './kit';

describe('the card asks about the riddle', () => {
  it('says that there is something new, to the lens whose half it is, and nothing about where', () => {
    const s = town('village', PAIR);
    const r = riddleOn(s);
    const asks = riddleAsks.asks(s);
    const lanes = asks.map((a) => a.lane);
    for (const half of ['numbers', 'sights'] as const) {
      const n = r.clues.filter((c) => c.half === half && c.text && c.from <= dayIndex(s.tick)).length;
      expect(lanes.includes(half === 'numbers' ? 'ledger' : 'hearth')).toBe(n > 0);
    }
    for (const a of asks) {
      expect(a.ref).toEqual({ kind: 'panel', panel: 'riddle' });
      for (const c of r.clues) if (c.text) expect(a.text).not.toContain(c.text.slice(0, 24));
      expect(riddleAsks.look(s, a.key).standing).toBe('open');
    }
    // Found, and the line is stamped, by whoever found it.
    const first = asks[0]!;
    const half = first.lane === 'ledger' ? 'numbers' : 'sights';
    const seat = half === 'numbers' ? 1 : 0;
    for (const c of r.clues)
      if (c.half === half && c.text && c.from <= dayIndex(s.tick))
        act(s, seat, { t: 'riddle.find', clue: c.id });
    expect(riddleAsks.look(s, first.key)).toEqual({ standing: 'done', by: [seat] });
  });

  it('asks somebody to be asked once there is enough to go on, and is done when they have been', () => {
    const s = town('village', SOLO);
    const r = riddleOn(s);
    morningOf(s, r.opened + 3);
    for (const c of r.clues) if (c.text) act(s, 0, { t: 'riddle.find', clue: c.id });
    const name = riddleAsks.asks(s).find((a) => a.key.startsWith('riddle:name'))!;
    expect(name.lane).toBe('both');
    act(s, 0, { t: 'riddle.name', who: r.culprit });
    expect(riddleAsks.look(s, name.key)).toEqual({ standing: 'done', by: [0] });
    const choose = riddleAsks.asks(s);
    expect(choose.map((a) => a.key)).toEqual([`riddle:choose.${r.season}`]);
    act(s, 0, { t: 'riddle.settle', answer: 'tell' });
    expect(riddleAsks.look(s, choose[0]!.key)).toEqual({ standing: 'done', by: [0] });
    expect(riddleAsks.asks(s)).toEqual([]);
  });

  it('has room on the card for every wording of every riddle', () => {
    for (const seats of [PAIR, SOLO])
      for (const def of riddles) {
        const s = town('village', seats);
        stock(s);
        const r = riddleOn(s, def.id);
        for (const stage of ['open', 'named'] as const) {
          r.stage = stage;
          for (let n = 0; n < 3; n++) {
            for (const a of riddleAsks.asks(s)) {
              expect(a.text.length, a.text).toBeLessThanOrEqual(TABLE.most);
              expect(a.closes.length, a.closes).toBeLessThanOrEqual(TABLE.mostCloses);
              expect(a.text).not.toMatch(/[{}]/);
              if (seats === SOLO) expect(a.closes).not.toMatch(/\bboth\b/);
            }
            morningOf(s, dayIndex(s.tick) + 1);
          }
        }
      }
    const { find, name, choose } = riddleWords.ask;
    for (const row of [find, name, choose])
      for (const t of [...row.text, ...row.closes])
        expect(t.length, t).toBeLessThanOrEqual(TABLE.mostCloses + 20);
  });
});
