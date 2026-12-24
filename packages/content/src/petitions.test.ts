import { describe, expect, it } from 'vitest';
import {
  BETWEEN,
  content,
  customById,
  type CustomEffect,
  effectIsGift,
  effectLine,
  EFFECTS,
  meetingWords,
  PERCENT_EFFECTS,
  petitionById,
  petitions,
  PETITION_WORDS,
  type PetitionDef,
  READINGS,
  SPOT_WORDS,
  TEMPERS,
} from './index';

const SPOT = new Set(['facing-homes', 'lane-tree']);
const TEMPER_IDS = ['gruff', 'warm', 'quiet'] as const;

/** Every `{word}` of a sentence, with its first letter small. */
function wordsOf(text: string): string[] {
  return [...text.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]!.charAt(0).toLowerCase() + m[1]!.slice(1));
}

/** Everything a petition has to say, with where it says it. */
function* saidBy(p: PetitionDef): Generator<[where: string, text: string]> {
  yield [`${p.id} title`, p.title];
  yield [`${p.id} about`, p.about];
  for (const s of p.sides) {
    yield [`${s.custom} name`, s.name];
    for (const t of TEMPER_IDS) {
      yield [`${s.custom} asks ${t}`, s.asks[t]];
      yield [`${s.custom} lost ${t}`, s.lost[t]];
    }
    for (const k of ['gives', 'costs', 'seen', 'book', 'won'] as const) yield [`${s.custom} ${k}`, s[k]];
    for (const f of s.facts) for (const text of f.says) yield [`${s.custom} ${f.reads}`, text];
  }
}

describe('the petitions', () => {
  it('has the fourteen of the design and more, each a pair of customs with ids of their own', () => {
    expect(petitions.length).toBeGreaterThanOrEqual(14);
    expect(petitionById.size).toBe(petitions.length);
    expect(customById.size).toBe(2 * petitions.length);
    for (const p of petitions) {
      expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      for (const s of p.sides) expect(s.custom).toMatch(/^[a-z]+(-[a-z]+)*$/);
    }
  });

  it('is brought by people the town has: every trait, folk and trade in it exists', () => {
    const trades = new Set([...content.trades.map((t) => t.id), ...content.buildings.map((b) => b.id)]);
    for (const b of content.buildings) for (const t of b.tags ?? []) trades.add(t);
    for (const p of petitions) {
      for (const s of p.sides) {
        expect(s.by.length, s.custom).toBeGreaterThan(0);
        for (const b of s.by) {
          if (b.trait) expect(content.traitById.has(b.trait), `${s.custom}: ${b.trait}`).toBe(true);
          if (b.folk) expect(content.speciesById.has(b.folk), `${s.custom}: ${b.folk}`).toBe(true);
          if (b.works && b.works !== 'porter' && b.works !== 'builder' && b.works !== 'shop')
            expect(trades.has(b.works), `${s.custom}: ${b.works}`).toBe(true);
          if (b.near) expect(SPOT.has(p.needs[0]!) || ['night-call', 'bell'].includes(p.id), p.id).toBe(true);
        }
      }
    }
  });

  it('gives every trait a way of talking', () => {
    expect(TEMPERS.map(([t]) => t).sort()).toEqual(content.traits.map((t) => t.id).sort());
  });

  it('has six facts a side at the least, three wordings each, and only the words the reading hands over', () => {
    const words = new Map<string, readonly string[]>(READINGS.map(([id, w]) => [id, w]));
    for (const p of petitions) {
      const spot = SPOT.has(p.needs[0]!) ? SPOT_WORDS : [];
      for (const s of p.sides) {
        expect(s.facts.length, s.custom).toBeGreaterThanOrEqual(6);
        expect(new Set(s.facts.map((f) => f.reads)).size, s.custom).toBe(s.facts.length);
        for (const f of s.facts) {
          const known = new Set<string>([...PETITION_WORDS, ...spot, ...(words.get(f.reads) ?? [])]);
          expect(new Set(f.says).size, `${s.custom} ${f.reads}`).toBe(3);
          for (const text of f.says)
            for (const w of wordsOf(text))
              expect(known, `${s.custom} ${f.reads}: {${w}} in "${text}"`).toContain(w);
        }
        for (const k of ['title', 'about'] as const)
          for (const w of wordsOf(p[k])) expect(['town', ...spot]).toContain(w);
        for (const text of [
          s.name,
          s.book,
          s.seen,
          s.gives,
          s.costs,
          s.won,
          ...TEMPER_IDS.flatMap((t) => [s.asks[t], s.lost[t]]),
        ])
          for (const w of wordsOf(text)) expect(['town', ...spot], `${s.custom}: "${text}"`).toContain(w);
      }
    }
  });

  it('uses every reading somewhere, and a side never argues with the other in the same words', () => {
    const used = new Set(petitions.flatMap((p) => p.sides.flatMap((s) => s.facts.map((f) => f.reads))));
    expect(READINGS.map(([id]) => id).filter((id) => !used.has(id))).toEqual([]);
    const seen = new Map<string, string>();
    for (const p of petitions)
      for (const [where, text] of saidBy(p)) {
        if (where.endsWith('about')) continue;
        expect(seen.get(text), `"${text}" is said twice: ${where}`).toBeUndefined();
        seen.set(text, where);
      }
  });

  it('speaks in the house voice: plain, short enough to read across a table, and nobody shouting', () => {
    const lines: [string, string][] = petitions.flatMap((p) => [...saidBy(p)]);
    for (const list of [
      meetingWords.posted,
      meetingWords.postedAgain,
      meetingWords.open,
      meetingWords.putOff,
    ])
      for (const text of list) lines.push(['the hall', text]);
    for (const list of Object.values(BETWEEN)) for (const text of list) lines.push(['between', text]);
    for (const [where, text] of lines) {
      expect(text, where).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d!]/);
      // Nobody in town is ever called by the kind of folk their art was drawn from.
      expect(text, where).not.toMatch(/\b(badger|fox|hedgehog|mouse|mice|otter|rabbit|squirrel)e?s?\b/i);
      expect(text, where).not.toMatch(/\b(colour|neighbour|favour|grey|centre|queue)/i);
      expect(text, where).toMatch(/^[A-Z{]/.test(text) || where.endsWith('about') ? /./ : /never/);
      expect(text.length, `${where}: ${text}`).toBeLessThanOrEqual(
        where.includes(' name') || where.includes('title') ? 64 : 180,
      );
    }
  });
});

describe('what a custom bends', () => {
  const all = petitions.flatMap((p) => p.sides);

  it('gives something and costs something, on every side, and says both in plain words', () => {
    for (const s of all) {
      expect(s.effects.some(effectIsGift), `${s.custom} gives nothing`).toBe(true);
      expect(
        s.effects.some((e) => !effectIsGift(e)),
        `${s.custom} costs nothing`,
      ).toBe(true);
      for (const e of s.effects) {
        expect(e.n, s.custom).not.toBe(0);
        expect(Number.isInteger(e.n)).toBe(true);
        expect(effectLine(e), s.custom).toMatch(/^[A-Z\d][^{}]*$/);
        expect(effectLine(e), s.custom).toContain(String(Math.abs(e.n)));
      }
    }
    expect(effectLine({ key: 'crops', n: 8 })).toBe('Every crop comes on 8% faster');
    expect(effectLine({ key: 'draw', n: -8, where: { host: 'tavern' } })).toBe('Taverns draw 8 less');
    expect(effectLine({ key: 'making', n: -50, day: 6 })).toBe(
      'On the sixth day of a season workshops make 50% less',
    );
    expect(effectLine({ key: 'mood', n: 3, season: 1 })).toBe("In summer everybody's mood is 3 higher");
  });

  it('never pushes a rule past its limit, whichever way every petition goes: no custom is settled for nothing', () => {
    const percent = new Set<string>(PERCENT_EFFECTS);
    const lane = (e: CustomEffect): string => `${e.key}|${e.where ? JSON.stringify(e.where) : ''}`;
    const most = new Map<string, number>();
    const least = new Map<string, number>();
    for (const p of petitions) {
      // The most a petition can add to a rule, and the most it can take away: one side or the other.
      const sums = p.sides.map((s) => {
        const sum = new Map<string, number>();
        // A day in six or a season in four may run into the limit; every day may not.
        for (const e of s.effects)
          if (e.day === undefined && e.season === undefined) sum.set(lane(e), (sum.get(lane(e)) ?? 0) + e.n);
        return sum;
      });
      for (const k of new Set(sums.flatMap((sum) => [...sum.keys()]))) {
        const [a, b] = [sums[0]!.get(k) ?? 0, sums[1]!.get(k) ?? 0];
        most.set(k, (most.get(k) ?? 0) + Math.max(0, a, b));
        least.set(k, (least.get(k) ?? 0) + Math.min(0, a, b));
      }
    }
    for (const [k, n] of [...most, ...least])
      expect(Math.abs(n), k).toBeLessThanOrEqual(
        percent.has(k.split('|')[0]!) ? EFFECTS.percentMost : EFFECTS.pointsMost,
      );
  });
});
