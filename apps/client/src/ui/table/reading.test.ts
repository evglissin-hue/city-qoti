// What the card says around its asks: the pictograms, the counts, the stamp's words, the foot, and what
// the pins and the shelf read off it.
import { clearTable } from '@qoti/content';
import type { TableLane, TableLine } from '@qoti/sim';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { iconIds } from '../icons';
import { mockLine, mockTable } from '../mocks/table';
import {
  askGlyph,
  behindWords,
  bookOf,
  clearWords,
  countMark,
  countWords,
  doorsOnCard,
  gapsOnCard,
  laneWords,
  lineId,
  openLines,
  sourceOf,
  stampHour,
  stampWords,
  waitingWords,
} from './reading';

const SEATS = [
  { seat: 0 as const, name: 'Ada', color: 0xd9a441 },
  { seat: 1 as const, name: 'Kat', color: 0x3f7f7a },
];

/** Every source the sim deals from: a file each beside its registry. */
const SOURCES = readdirSync(
  fileURLToPath(new URL('../../../../../packages/sim/src/systems/table/asks/', import.meta.url)),
)
  .map((f) => f.replace(/\.ts$/, ''))
  .filter((f) => f !== 'index')
  // The one whose id is not its file's name.
  .map((f) => (f === 'names' ? 'name' : f));

const line = (key: string, lane: TableLane = 'hearth', over: Partial<TableLine> = {}) =>
  mockLine({ key, lane, ...over });

describe('the pictogram beside a line', () => {
  it('is one we have, and more than its lane, for every source the sim deals from', () => {
    expect(SOURCES.length).toBeGreaterThan(25);
    for (const id of SOURCES) {
      const glyph = askGlyph(line(`${id}:x`));
      expect(iconIds, id).toContain(glyph);
      expect(glyph, `${id} has a pictogram of its own`).not.toBe('hearth');
    }
  });

  it('falls back on the lane for a source nobody has drawn yet', () => {
    expect(askGlyph(line('newcomer:1', 'ledger'))).toBe('ledger');
    expect(askGlyph(line('newcomer:1', 'both'))).toBe('heart');
  });

  it('says what the line is about where that says more: the zone, the trouble, the gap', () => {
    const zone = (variant: string) =>
      askGlyph(line('land:homes', 'ledger', { ref: { kind: 'tool', tool: 'zone', variant } }));
    expect(zone('homes-low')).toBe('zone-homes');
    expect(zone('crafts')).toBe('zone-workshops');
    expect(zone('farms')).toBe('zone-farmland');
    expect(askGlyph(line('street:dark.60', 'hearth', { about: 'light' }))).toBe('lantern');
    expect(askGlyph(line('larder:fuel', 'ledger', { about: 'fuel' }))).toBe('warmth');
    expect(askGlyph(line('danger:raid.4'))).toBe('threat');
    expect(askGlyph(line('danger:flood.4'))).toBe('floodplain');
    const gap = { id: 7, kind: 'nothingToSell' } as never;
    expect(askGlyph(line('gap:7'), [gap])).toBe('market');
  });
});

describe('words', () => {
  it('counts what there is to count, and nothing that is one of one', () => {
    expect(countWords({ value: 2, target: 5 })).toBe('2 of 5');
    expect(countWords({ value: 9, target: 5 })).toBe('5 of 5');
    expect(countWords({ value: 0, target: 1 })).toBeNull();
    expect(countWords({})).toBeNull();
  });

  it('prints a count only as wide as the picture over it', () => {
    expect(countMark({ value: 2, target: 5 })).toBe('2 of 5');
    expect(countMark({ value: 22, target: 30 })).toBe('22/30');
    expect(countMark({ value: 97, target: 120 })).toBe('97/120');
    expect(countMark({ value: 350, target: 1200 })).toBeNull();
    expect(countMark({ value: 0, target: 1 })).toBeNull();
  });

  it("puts the hour of the town's own clock on a stamp", () => {
    // Tick 0 is six in the morning; 200 ticks are an hour.
    expect(stampHour(0)).toBe('06:00');
    expect(stampHour(8 * 200 + 70)).toBe('14:21');
    expect(stampHour(4800 * 9 + 18 * 200)).toBe('00:00');
  });

  it('says whose doing it was, in the colors of the seats', () => {
    const tick = 8 * 200;
    expect(stampWords({ done: tick, by: [1] }, SEATS, false)).toEqual({
      hour: '14:00',
      who: 'Kat',
      inks: ['#3f7f7a'],
      label: 'Done at 14:00, by Kat',
    });
    expect(stampWords({ done: tick, by: [1, 0, 1] }, SEATS, false)).toMatchObject({
      who: 'both of you',
      inks: ['#d9a441', '#3f7f7a'],
    });
    expect(stampWords({ done: tick }, SEATS, false)).toMatchObject({
      who: 'by itself',
      inks: [],
      label: 'Done at 14:00, by itself',
    });
  });

  it('never speaks of a partner in a solo valley', () => {
    expect(stampWords({ done: 0, by: [0] }, SEATS.slice(0, 1), true)).toMatchObject({
      who: '',
      label: 'Done at 06:00',
    });
    expect(laneWords('both', true)).not.toMatch(/two|both|partner/);
    expect(waitingWords(false)).not.toMatch(/partner/);
    for (const [d] of clearTable.entries()) expect(clearWords(d)).not.toMatch(/partner|both of you|the two/i);
  });

  it('says how much more lies behind the card', () => {
    expect(behindWords(9, 3, false)).toBe('and nine more behind it');
    expect(behindWords(14, 0, false)).toBe('and 14 more behind it');
    expect(behindWords(9, 0, true)).toBe('nine more behind it, and they will keep');
    expect(behindWords(1, 0, true)).toBe('one more behind it, and it will keep');
    expect(behindWords(0, 2, false)).toBe('only news behind it');
    expect(behindWords(0, 0, false)).toBe('nothing more behind it');
  });

  it('has one line for a cleared evening, the same all day and another the next', () => {
    expect(clearWords(4)).toBe(clearWords(4));
    expect(clearWords(4)).not.toBe(clearWords(5));
    expect(clearTable).toContain(clearWords(-1));
  });
});

describe('what the rest of the screen reads off the card', () => {
  const view = mockTable([
    { key: 'gap:12', lane: 'hearth' },
    { key: 'wish:4', lane: 'both', ref: { kind: 'wish', id: 4 } },
    { key: 'purse:red', lane: 'ledger', ref: { kind: 'panel', panel: 'purse' } },
  ]);

  it('knows its lines apart, by source and by the morning they were dealt', () => {
    expect(sourceOf(view.lines[0]!)).toBe('gap');
    expect(lineId(view.lines[0]!)).not.toBe(lineId({ ...view.lines[0]!, since: 1 }));
  });

  it('names the gaps that keep their pins, and the doors that stand out of the row', () => {
    expect([...gapsOnCard(view)]).toEqual([12]);
    // The purse opens from the door of the Balances.
    expect([...doorsOnCard(view)].sort()).toEqual(['balances', 'wishes']);
    expect(bookOf(line('street:dark.1'))).toBeNull();
  });

  it('lets go of both as soon as a line is stamped', () => {
    const done = { ...view, lines: view.lines.map((l) => ({ ...l, done: 1 })) };
    expect(openLines(done)).toEqual([]);
    expect(gapsOnCard(done).size).toBe(0);
    expect(doorsOnCard(done).size).toBe(0);
    expect(gapsOnCard(null).size).toBe(0);
  });
});
