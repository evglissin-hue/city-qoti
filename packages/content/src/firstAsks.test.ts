// What the two founding families ask for (./firstAsks.ts): something for each lens in every kind of valley, with one
// that can always be done behind it; said in words that fit over somebody's head; and standing in for a task the
// surveyor would otherwise have asked for himself.
import { describe, expect, it } from 'vitest';
import { content } from './index';

const kinds = ['ordinary', ...content.leans.map((l) => l.id)];
const rows = kinds.flatMap((kind) =>
  (['hearth', 'ledger'] as const).flatMap((lens) =>
    content.guide.asks![kind]![lens].map((d, i) => ({ kind, lens, d, i, name: `${kind}: ${d.wish}` })),
  ),
);

describe('the first asks', () => {
  it('has one of the Hearth and one of the Ledger for every kind of valley, and a bench if nothing else will do', () => {
    for (const kind of kinds) {
      const { hearth, ledger } = content.guide.asks![kind]!;
      expect(hearth.at(-1)!.wish, kind).toBe('somewhere-to-sit');
      expect(hearth.at(-1)!.most, kind).toBeUndefined();
      expect(ledger, kind).toHaveLength(1);
    }
  });

  it('is a wish of its own lens, with words for it in the Wishes book that are not the ones said aloud', () => {
    for (const { lens, d, name } of rows) {
      const w = content.wishById.get(d.wish)!;
      expect(w, name).toBeDefined();
      expect(w.lane, name).toBe(lens);
      expect(w.text[d.variant], name).toMatch(/\{name\}/);
      expect(w.text[d.variant], name).not.toBe(d.said);
    }
    // Nobody wakes up one morning years later and asks for a way to the lake.
    for (const w of content.foundingWishes) expect(content.wishes.includes(w), w.id).toBe(false);
  });

  it('stands at the head of the list, and in for a task of the surveyor’s on the same list', () => {
    for (const { kind, lens, d, name } of rows) {
      const list = content.guide.lists![kind]!;
      const step = content.guide.steps.find((s) => s.id === d.task)!;
      expect(list.slice(0, 2), name).toContain(d.task);
      expect(step.lens, name).toBe(lens);
      if (lens === 'hearth') expect(d.covers, name).toBeDefined();
      if (!d.covers || d.covers === 'first-seat') continue;
      expect(list, name).toContain(d.covers);
    }
  });

  it('is said in a breath: fits over a head, and under a tick', () => {
    for (const { d, name } of rows) {
      for (const line of [d.said, d.thanks]) {
        expect(line.length, name).toBeLessThanOrEqual(84);
        expect(line, name).toMatch(/[.?!]$/);
        expect(line, name).not.toMatch(/—|\{/);
      }
      expect(d.title, name).toMatch(/\{name\}/);
      expect(d.title.replace('{name}', 'Nasturtium').length, name).toBeLessThanOrEqual(38);
      // Theirs to want, and the card's to explain: no tools, no buttons.
      expect(d.said, name).not.toMatch(/\b(click|button|tool|Build|Decor|Nature|tile)\b/);
    }
  });
});
