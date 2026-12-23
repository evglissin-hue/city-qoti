// Every riddle is written whole, in the town's voice, and read by one founder or by two: three reasons
// each with a page, a told and a kept; words that the sim knows how to fill; clue kinds that exist.
import { describe, expect, it } from 'vitest';
import {
  content,
  POSY_WORDS,
  RIDDLE,
  riddleClueById,
  riddleClues,
  type RiddleDef,
  type RiddleReason,
  riddles,
  riddleWords,
  SCARF_WORDS,
  TRAIT_TRACES,
} from './index';

/** Every string in a value, however deep. */
function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
}

const names = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!.toLowerCase());

/** What a riddle's own lines may be filled with (systems/riddle/course.ts, `pick`). */
const OWN = new Set([
  'who',
  'whole',
  'other',
  'otherwhole',
  'theirstreet',
  'spot',
  'step',
  'arrived',
  'street',
  'work',
  'size',
  'steps',
  'where',
  'flower',
  'town',
]);

const reasonText = (q: RiddleReason): string[] => [...q.page, q.told, q.kept];

const everyText = (): [string, string][] => [
  ...riddles.flatMap((d) => strings(d).map((t) => [d.id, t] as [string, string])),
  ...riddleClues.flatMap((c) => strings([c.says, c.aside]).map((t) => [c.id, t] as [string, string])),
  ...Object.entries(TRAIT_TRACES).flatMap(([t, list]) => list.map((x) => [t, x] as [string, string])),
  ...strings(riddleWords).map((t) => ['words', t] as [string, string]),
];

describe('the riddles', () => {
  it('are eight, each with three reasons and a piece that telling leaves', () => {
    expect(riddles).toHaveLength(8);
    expect(riddles.map((d) => d.id)).toEqual([...riddles.map((d) => d.id)].sort());
    for (const d of riddles) {
      expect(new Set(d.reasons.map((r) => r.id)).size, d.id).toBe(3);
      expect(content.decorById.get(d.told.piece), `${d.id}: ${d.told.piece}`).toBeDefined();
      expect(d.nights[0], d.id).toBe(0);
      expect(d.nights.length, d.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('use clue kinds that exist, on the half they belong to, and enough of them to be fair', () => {
    for (const d of riddles)
      for (const [half, list] of [
        ['numbers', d.numbers],
        ['sights', d.sights],
      ] as const) {
        const about = new Set<string>();
        for (const id of list) {
          const row = riddleClueById.get(id);
          expect(row, `${d.id}: ${id}`).toBeDefined();
          expect(row!.half, `${d.id}: ${id}`).toBe(half);
          about.add(row!.about);
        }
        expect(about.size, `${d.id} ${half}`).toBeGreaterThan(RIDDLE.clues[1]);
      }
  });

  it('say only what the sim can fill, and name whoever it was for only when it was for somebody', () => {
    const check = (d: RiddleDef, texts: readonly string[], has: (n: string) => boolean): void => {
      for (const t of texts)
        for (const n of names(t)) {
          expect(OWN.has(n), `${d.id}: {${n}} in "${t.slice(0, 60)}"`).toBe(true);
          expect(has(n), `${d.id}: {${n}} when there is none, in "${t.slice(0, 60)}"`).toBe(true);
        }
    };
    for (const d of riddles) {
      const always = (n: string): boolean => !['other', 'otherwhole', 'theirstreet', 'flower'].includes(n);
      const forSomebody = d.reasons.every((q) => q.other);
      check(d, [...d.question, d.stopped], (n) => always(n) || (forSomebody && n === 'theirstreet'));
      check(d, d.told.says, always);
      for (const q of d.reasons)
        check(
          d,
          reasonText(q),
          (n) => always(n) || (q.other !== undefined && ['other', 'otherwhole'].includes(n)),
        );
      // A page about somebody's work is about somebody who has some.
      for (const q of d.reasons)
        if (reasonText(q).some((t) => names(t).includes('work')))
          expect(q.who.works !== undefined || q.who.commute !== undefined, `${d.id}: ${q.id}`).toBe(true);
    }
  });

  it('have pages worth reading aloud: a page, not a line and not two', () => {
    for (const d of riddles)
      for (const q of d.reasons) {
        const words = q.page.join(' ').split(/\s+/).length;
        expect(words, `${d.id}: ${q.id}`).toBeGreaterThan(90);
        expect(words, `${d.id}: ${q.id}`).toBeLessThan(260);
        expect(q.told.length, `${d.id}: ${q.id} told`).toBeLessThan(460);
        expect(q.kept.length, `${d.id}: ${q.id} kept`).toBeLessThan(300);
      }
  });

  it('never speak of a second founder, and never raise their voice', () => {
    for (const [id, t] of everyText()) {
      expect(t, id).not.toMatch(/!|\u2014|\u2013/);
      expect(t, id).not.toMatch(
        /\byou both\b|\bboth of you\b|\bthe two of you\b|\byourselves\b|your partner/i,
      );
    }
  });

  it("know the color of every folk's scarf, and what every flower is called", () => {
    for (const s of content.species) expect(SCARF_WORDS[s.id], s.id).toMatch(/\w+/);
    for (const [def] of POSY_WORDS) expect(content.decorById.get(def), def).toBeDefined();
    for (const t of Object.keys(TRAIT_TRACES)) expect(content.traitById.get(t), t).toBeDefined();
  });
});
