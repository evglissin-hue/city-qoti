// P12G: the valley says it (docs/build/cycle-p12-one-valley.md, P12G, "Clear to the player" 3 and
// 4). A business that opens by a place that called its trade is written in the Chronicle, crediting
// the seats that laid the place, and the evening edition carries the line that evening. The card's
// "after" line is read from state (calledSiteOf), so it goes when the place does.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Building, SeatId, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { finish } from '../../src/systems/construction';
import { dayIndex } from '../../src/systems/economy/time';
import { aTrade, calledSiteOf, patternNoun } from '../../src/systems/growth/calls';
import { createTickCtx } from '../../src/turn';
import { eveningView } from '../../src/view/evening';
import { grown, orchardPath, town } from './helpers';

/** The town with a cider maker called to its first lot by an Orchard Path `seats` laid, and finished. */
function opened(seats: number[], names: string[]): { s: WorldState; b: Building } {
  const { s, lots } = town();
  s.seats = s.seats.slice(0, Math.max(1, names.length));
  names.forEach((n, i) => {
    if (s.seats[i]) s.seats[i]!.name = n;
  });
  orchardPath(s, lots[0]!, 2).seats = seats as SeatId[];
  expect(grown(s, lots)[0]).toBe('cider-maker');
  const b = findById(s.buildings, findById(s.lots, lots[0]!.id)!.buildingId)!;
  finish(s, createTickCtx(s), b);
  s.evenings.tonight = { ...s.evenings.tonight, day: dayIndex(s.tick) };
  return { s, b };
}

describe('a called trade opens', () => {
  it('says so in the words of the brief', () => {
    expect(aTrade('Cider maker')).toBe('a cider maker');
    expect(aTrade('Orchard')).toBe('an orchard');
    expect(aTrade('Hives')).toBe('a row of hives');
    expect(patternNoun('Orchard Path')).toBe('path');
    expect(patternNoun('Promenade by the Water')).toBe('promenade');
    // Every called trade and calling pattern reads as a sentence: no stray capitals or empty words.
    for (const t of content.trades) expect(aTrade(t.name)).toMatch(/^an? [a-z]/);
    for (const p of content.patterns) expect(patternNoun(p.name)).toMatch(/^[a-z]+$/);
  });

  it('writes the Chronicle and the evening edition, crediting the seat that laid the place', () => {
    const { s, b } = opened([0], ['Ada']);
    const entry = s.chronicle.filter((e) => e.kind === 'trade-called');
    expect(entry).toHaveLength(1);
    expect(entry[0]!.text).toBe("There is a cider maker by Ada's Orchard Path now. The path asked for one.");
    expect(entry[0]!.seats).toEqual([0]);
    expect(entry[0]!.refs).toEqual([b.id]);
    const line = eveningView(s)!.lines.find((l) => l.text.includes('cider maker'));
    expect(line).toEqual({
      text: "There is a cider maker by Ada's Orchard Path now. The path asked for one.",
      seats: [0],
      refs: [`building:${b.id}`],
    });
    // The next evening it is old news.
    s.evenings.tonight = { ...s.evenings.tonight, day: s.evenings.tonight.day + 1 };
    expect(eveningView(s)!.lines.some((l) => l.text.includes('cider maker'))).toBe(false);
  });

  it('names both seats when both laid it, and nobody when nobody named did; never a partner', () => {
    const both = opened([0, 1], ['Ada', 'Bo']).s;
    expect(both.chronicle.find((e) => e.kind === 'trade-called')!.text).toContain(
      "Ada and Bo's Orchard Path",
    );
    const nobody = opened([], ['Ada']).s;
    const text = nobody.chronicle.find((e) => e.kind === 'trade-called')!.text;
    expect(text).toBe('There is a cider maker by the Orchard Path now. The path asked for one.');
    for (const s of [both, nobody])
      for (const e of s.chronicle) if (e.kind === 'trade-called') expect(e.text).not.toMatch(/partner/i);
  });

  it('keeps the card’s "after" while the place stands, and drops it when the place goes', () => {
    const { s, b } = opened([0], ['Ada']);
    expect(calledSiteOf(s, b)?.pattern).toBe('orchard-path');
    s.hearth.sites = [];
    expect(calledSiteOf(s, b)).toBeUndefined();
  });

  it('is quiet for a business no place called', () => {
    const { s, lots } = town();
    grown(s, lots);
    const b = findById(s.buildings, findById(s.lots, lots[0]!.id)!.buildingId)!;
    expect(b.trade).toBe('chandler');
    finish(s, createTickCtx(s), b);
    expect(s.chronicle.some((e) => e.kind === 'trade-called')).toBe(false);
  });
});
