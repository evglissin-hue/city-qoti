// The memories' words: read as the town would read them, a hundred evenings on.
import { describe, expect, it } from 'vitest';
import {
  content,
  handMemories,
  KEEPSAKES,
  memorableWishes,
  memoryKindById,
  memoryKinds,
  memoryWords,
  tellingOf,
  temperOf,
} from './index';

const FILL: Record<string, string> = {
  who: 'Nasturtium Featherstonehaugh',
  other: 'Bartholomew Crumblethorpe',
  thing: 'the Midsummer Lantern Night',
  n: 'seven',
  when: 'the autumn of the second year',
  season: 'autumn',
  year: 'the second year',
};
const filled = (s: string) => s.replace(/\{(\w+)\}/g, (all, k: string) => FILL[k] ?? all);
const TEMPERS = ['gruff', 'warm', 'quiet'] as const;

describe('what a place can remember', () => {
  it('has a kind once, a weight from one to ten, and something it leaves', () => {
    expect(memoryKindById.size).toBe(memoryKinds.length);
    for (const k of memoryKinds) {
      expect(k.weight, k.kind).toBeGreaterThanOrEqual(1);
      expect(k.weight, k.kind).toBeLessThanOrEqual(10);
      expect(k.leaves, k.kind).toMatch(/^(an?|two) /);
      expect(k.leaves.length, k.kind).toBeLessThan(56);
    }
    // Every memory a season's undertaking leaves has its keepsake and its voices.
    for (const m of handMemories) expect(memoryKindById.has(m.kind), m.kind).toBe(true);
    expect(memoryKindById.get('meeting')!.keepsake).toBe('paper');
    expect(KEEPSAKES.regularsShown).toBeLessThan(KEEPSAKES.regularsKept);
  });

  it('is written so it reads on a card, in the house style, with nothing left to fill in', () => {
    for (const k of memoryKinds) {
      const all = [...k.says, k.leaves, ...TEMPERS.map((t) => k.tells[t])];
      if (k.mine) all.push(...TEMPERS.map((t) => k.mine![t]));
      for (const line of all) {
        const s = filled(line);
        expect(s, k.kind).not.toMatch(/[{}\u2014!’“”]/);
        expect(s, k.kind).toMatch(line === k.leaves ? /[a-z]$/ : /[.?"]$/);
      }
      for (const s of k.says) expect(filled(s).length, s).toBeLessThanOrEqual(230);
      for (const s of all.slice(k.says.length)) expect(s.length, s).toBeLessThanOrEqual(120);
      // Told over a table a line has nobody to fill it in (ui/memories/telling.ts).
      for (const s of all.slice(k.says.length)) expect(s, k.kind).not.toContain('{');
    }
  });

  it('says the season and the year, and says a common thing several ways', () => {
    // The rows of the hand, the meeting and the riddle are their own, and date themselves by what they name.
    const borrowed = new Set([...handMemories.map((m) => m.kind), 'meeting', 'riddle']);
    for (const k of memoryKinds) {
      if (borrowed.has(k.kind)) continue;
      for (const s of k.says) expect(s, k.kind).toContain('{when}');
      expect(k.says.length, k.kind).toBeGreaterThanOrEqual(k.rest === undefined ? 2 : 3);
    }
  });

  it('is told three ways by whoever tells it, as theirs, as they saw it or as they heard it', () => {
    expect(tellingOf('proposal', 'mine', 'warm', 0)).toBe(memoryKindById.get('proposal')!.mine!.warm);
    expect(tellingOf('picnic', 'mine', 'gruff', 0)).toBe('Wasps.');
    expect(tellingOf('picnic', 'saw', 'gruff', 5)).toBe('Wasps.');
    const heard = new Set([0, 1, 2, 3].map((n) => tellingOf('picnic', 'heard', 'quiet', n)));
    expect(heard.size).toBe(memoryWords.heard.length);
    expect(temperOf(['sporty', 'grumpy'])).toBe('gruff');
    expect(temperOf([])).toBe('warm');
  });

  it('knows its wishes', () => {
    for (const w of memorableWishes) expect(content.wishById.has(w.wish), w.wish).toBe(true);
  });
});
