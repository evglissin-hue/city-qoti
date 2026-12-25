// Every word of the evening walk, with its names in: what is noticed has to fit the card, what is said has to
// be said by somebody, and nothing is left with a brace or a blank in it.
import { sights, TABLE, walkLetter, walkPage, walkWords, type SightDef } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { fillAsk, type Fills } from '../../src/systems/table/words';

/** Names as long as the town has them, and counts from the least that is said. */
const FILLS: readonly Fills[] = [
  [
    ['name', 'Philippa'],
    ['other', 'Bartholomew'],
    ['family', 'Bumblethwaite'],
    ['street', 'Little Orchard Street'],
    ['place', 'the second Promenade by the Water'],
    ['shop', "the Bumblethwaite forester's lodge"],
    ['good', 'smoked fish'],
    ['store', 'storehouse'],
    ['water', 'river'],
    ['n', 14],
  ],
  [
    ['name', 'Ivo'],
    ['other', 'Una'],
    ['family', 'Moss'],
    ['street', 'Mill Lane'],
    ['place', 'the pond'],
    ['shop', 'the baker'],
    ['good', 'flour'],
    ['store', 'barn'],
    ['water', 'water'],
    ['n', 3],
  ],
];

const rows = (def: SightDef): [string, readonly string[], readonly string[]][] => [
  [def.id, def.words.text, def.words.closes],
  ...[...(def.other ?? [])].map(
    ([id, w]) => [`${def.id}.${id}`, w.text, w.closes] as [string, readonly string[], readonly string[]],
  ),
];

/** Nothing left over from the filling, no shouting, no dash, straight quotes, a whole sentence. */
function good(line: string): void {
  expect(line).not.toMatch(/[{}]|undefined| {2}|[!\u2013\u2014\u2018\u2019\u201c\u201d]/);
  expect(line).toMatch(/^["A-Z]/);
  expect(line).toMatch(/[.?]"?$/);
}

describe('a sight', () => {
  for (const def of sights)
    for (const [id, text, closes] of rows(def))
      it(`${id} is said in words that fit the card`, () => {
        expect(text.length).toBeGreaterThanOrEqual(2);
        expect(closes.length).toBeGreaterThanOrEqual(1);
        // Some of what is said counts, or names a street that may have no name: one line always can be said.
        for (const fills of FILLS) {
          for (const raw of text) good(fillAsk(raw, fills));
          for (const raw of closes) good(fillAsk(raw, fills));
          expect(Math.min(...text.map((raw) => fillAsk(raw, fills).length))).toBeLessThanOrEqual(TABLE.most);
          expect(Math.min(...closes.map((raw) => fillAsk(raw, fills).length))).toBeLessThanOrEqual(
            TABLE.mostCloses,
          );
        }
        // With ordinary names every one of them fits.
        for (const raw of text) expect(fillAsk(raw, FILLS[1]!).length).toBeLessThanOrEqual(TABLE.most);
        for (const raw of closes)
          expect(fillAsk(raw, FILLS[1]!).length).toBeLessThanOrEqual(TABLE.mostCloses);
      });

  it('has a line that needs no name and no count wherever a street may have neither', () => {
    for (const id of ['dark', 'bare', 'empty', 'shortcut', 'view']) {
      const def = sights.find((s) => s.id === id)!;
      expect(def.words.text.some((t) => !/\{(street|n|N)\}/.test(t))).toBe(true);
    }
  });

  it('is thanked for by somebody, three ways at the least, and has a name once it is put right', () => {
    for (const def of sights) {
      expect(def.words.right.length).toBeGreaterThanOrEqual(3);
      for (const raw of def.words.right) {
        const line = fillAsk(raw, [['water', 'river']]);
        good(line);
        good(
          fillAsk(walkWords.right[0]!, [
            ['name', 'Philippa Willoughby'],
            ['line', line],
          ]).replace(/^Philippa Willoughby: /, ''),
        );
      }
      expect(def.mended).toMatch(/^[a-z][a-z ]+$/);
      expect(def.mended.length).toBeLessThanOrEqual(44);
    }
  });
});

it('everything else said of a walk is a whole sentence', () => {
  for (const line of [...walkWords.all, ...walkWords.letGo]) good(line);
  for (const text of [walkLetter.pair, walkLetter.solo]) {
    const [body, name] = fillAsk(text, [['name', 'Wilf Greenwold']]).split('\n');
    good(body!);
    expect(name).toBe('Wilf Greenwold');
  }
  // To somebody on their own, never a word about two.
  expect(walkLetter.solo).not.toMatch(/\b(pair|both|each of you|partner|two of you)\b/i);
  expect(walkLetter.pair).toMatch(/pair of you/);
  for (const line of [walkPage.saw, walkPage.nothing, walkPage.end]) expect(line).toMatch(/^, .+\.$/);
});
