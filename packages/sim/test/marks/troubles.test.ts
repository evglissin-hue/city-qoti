// P12E: the troubles that leave a mark (docs/build/cycle-p12-one-valley.md, Scars and anniversaries).
// A flood that stood in a building, a raid that stole or did damage, a wolf night that scared a farm:
// one mark a kind, a later trouble adds a line, a later one turned away adds a line that says so, and
// a trouble that cost nothing in a valley with no mark makes none.
import { content, markPhrases, markWords } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, MARK_KINDS, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { emptyCounters } from '../../src/state/zones';
import { dayIndex } from '../../src/systems/economy/time';
import {
  ANNIVERSARY_PAGE_YEARS,
  ANNIVERSARY_VISITORS,
  MARK_REACH,
  markDateText,
  MEMORIAL_PLACE_REACH,
} from '../../src/systems/marks/api';
import { MARK_LINES_KEPT, markFlood, markTrouble } from '../../src/systems/marks/write';
import { endRaid } from '../../src/systems/raids/run';
import { packFor, wolvesTick } from '../../src/systems/raids/wolves';
import { frontOf, heldValue } from '../../src/systems/threats/api';
import { createTickCtx } from '../../src/turn';
import { buildingDetail } from '../../src/view/inspect';
import { markLines, marksEditionLines } from '../../src/view/marks';
import { placeFree, tickAt } from '../fixtures/seasonsPlace';
import { raidAtDusk } from '../fixtures/threat';
import { villageFixture } from '../fixtures/village';
import { clearFloodplain, floodTown } from '../projects/forecasts';
import { floodNow, S } from './helpers';

function marksEvents(events: SimEvent[]): number {
  return events.filter((e) => e.e === 'marks.updated').length;
}

describe('a flood', () => {
  it('that stands in a building makes one mark with one line, on the richest building it reached', () => {
    const { state, plain } = floodTown();
    expect(state.marks).toEqual([]);
    expect(state.hearth.unlocked).not.toContain('high-water-post');
    const events = floodNow(state);
    expect(state.marks).toHaveLength(1);
    const m = state.marks[0]!;
    // The richest after the water took its fifth: the store that held the most cloth.
    const richest = [...plain].sort((a, b) => heldValue(b) - heldValue(a) || a.id - b.id)[0]!;
    expect(m).toEqual({
      kind: 'flood',
      tile: frontOf(richest),
      buildingId: richest.id,
      lines: [{ day: dayIndex(state.tick) }],
      memorialId: 0,
      kept: [],
    });
    // The memorial is unlocked for the valley, and the feed says why, pinned on the spot.
    expect(state.hearth.unlocked).toContain('high-water-post');
    const letter = events.find((e) => e.e === 'notify' && e.kind === 'letter');
    expect(letter).toMatchObject({ at: [m.tile % S, Math.floor(m.tile / S)] });
    expect(marksEvents(events)).toBe(1);
    // The card says it.
    const detail = buildingDetail(state, richest.id)!;
    expect(detail.mark!.lines).toEqual([`The water stood here, ${markDateText(m.lines[0]!.day)}.`]);
    expect(detail.mark!.standing[0]).toBe(
      'A high-water post within three tiles would give the town somewhere to remember it.',
    );
    // The edition says it that evening.
    expect(marksEditionLines(state, dayIndex(state.tick)).map((l) => l.text)).toEqual([
      expect.stringContaining('The water stood at the'),
    ]);
  });

  it('a second flood adds a line, not a mark', () => {
    const { state } = floodTown();
    floodNow(state);
    state.tick += DAYS_PER_YEAR * TICKS_PER_DAY;
    floodNow(state);
    expect(state.marks).toHaveLength(1);
    expect(state.marks[0]!.lines).toHaveLength(2);
    expect(markLines(state.marks[0]!)[1]).toMatch(/^The water came again, Spring \d of year 2\.$/);
  });

  it('that reaches no building, in a valley with no mark, makes none and says nothing', () => {
    const { state } = floodTown();
    clearFloodplain(state);
    const unlocked = [...state.hearth.unlocked];
    const events = floodNow(state);
    expect(state.marks).toEqual([]);
    expect(state.hearth.unlocked).toEqual(unlocked);
    expect(marksEvents(events)).toBe(0);
  });

  it('kept off everything adds a spared line to a mark that stands, and none without one', () => {
    const { state } = floodTown();
    const ctx = createTickCtx(state);
    markFlood(state, ctx, { hit: [], spared: [[state.buildings[0]!.id, 'sandbags']] });
    expect(state.marks).toEqual([]);
    floodNow(state);
    markFlood(state, ctx, { hit: [], spared: [[state.buildings[0]!.id, 'sandbags']] });
    markFlood(state, ctx, { hit: [], spared: [[state.buildings[0]!.id, 'shelter']] });
    const lines = markLines(state.marks[0]!);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^The water came again on Spring \d of year 1, and the sandbags held\.$/);
    expect(lines[2]).toMatch(/, and the reeds kept it off\.$/);
  });
});

describe('a raid', () => {
  it('that got away with goods makes the raid mark on the store it took the most from', () => {
    const f = raidAtDusk();
    const s = f.state;
    const store = findById(s.buildings, s.raid!.raiders[0]!.target)!;
    const cloth = content.goodIndex.get('cloth')!;
    s.raid!.raiders[0]!.load = [[cloth, 4]];
    s.raid!.raiders[0]!.state = 'flee';
    endRaid(s, createTickCtx(s));
    expect(s.marks).toHaveLength(1);
    expect(s.marks[0]).toMatchObject({ kind: 'raid', buildingId: store.id, tile: frontOf(store) });
    expect(s.hearth.unlocked).toContain('gate-plaque');
  });

  it('repelled with nothing lost makes none; with a mark standing it adds a line that says so', () => {
    const a = raidAtDusk().state;
    endRaid(a, createTickCtx(a));
    expect(a.marks).toEqual([]);
    expect(a.hearth.unlocked).not.toContain('gate-plaque');

    const b = raidAtDusk().state;
    markTrouble(b, createTickCtx(b), 'raid', { tile: 10, buildingId: 0 });
    endRaid(b, createTickCtx(b));
    expect(b.marks[0]!.lines).toHaveLength(2);
    expect(b.marks[0]!.lines[1]!.spared).toBe('repelled');
    expect(markLines(b.marks[0]!)[1]).toMatch(/and the town sent them off with nothing\.$/);
  });
});

/** A grain farm out on its own, far from the Town Hall (as threats/wolves.test.ts). */
function outlyingFarm(s: WorldState): number {
  for (let z = 150; z > 20; z -= 3)
    for (let x = 170; x > 20; x -= 3) {
      try {
        const b = placeFree(s, 'farmstead', x, z);
        b.trade = 'grain-farm';
        b.keeperId = 0;
        b.counters = emptyCounters();
        return b.id;
      } catch {
        // taken
      }
    }
  throw new Error('no room');
}

describe('a wolf night', () => {
  it('that came down to a farm makes the wolves mark on that farm, at 05:00', () => {
    const s = villageFixture().state;
    s.settings.threat = 'standard';
    const farm = outlyingFarm(s);
    const night = dayIndex(tickAt(0, 3, 2, 12));
    s.threats.wolves = [night];
    s.tick = tickAt(0, 3, 3, 6) - TICKS_PER_HOUR;
    expect(packFor(s).farm?.id).toBe(farm);
    wolvesTick(s, createTickCtx(s));
    expect(s.marks).toHaveLength(1);
    expect(s.marks[0]).toMatchObject({ kind: 'wolves', buildingId: farm });
    expect(s.hearth.unlocked).toContain('wolf-stone');
    expect(markLines(s.marks[0]!)[0]).toMatch(/^The wolves came down to this farm, Winter \d of year 1\.$/);
  });

  it('on Peaceful, never comes, so never marks', () => {
    const s = villageFixture().state;
    s.settings.threat = 'peaceful';
    outlyingFarm(s);
    s.threats.wolves = [dayIndex(tickAt(0, 3, 2, 12))];
    s.tick = tickAt(0, 3, 3, 6) - TICKS_PER_HOUR;
    wolvesTick(s, createTickCtx(s));
    expect(s.marks).toEqual([]);
  });
});

describe('every kind', () => {
  it('has its words, its memorial piece (locked) and its anniversary', () => {
    for (const kind of MARK_KINDS) {
      const a = content.anniversaries.find((x) => x.mark === kind);
      expect(a, kind).toBeDefined();
      expect(a!.kind).toBe('anniversary');
      expect(content.customById.has(a!.id), `${kind} stays out of the customs`).toBe(false);
      expect(
        content.twists.some((t) => t.anniversary === a!.id),
        kind,
      ).toBe(true);
    }
    for (const d of content.decor.filter((x) => x.tags.includes('memorial'))) expect(d.locked).toBe(true);
  });
});

describe('a mark in an old valley', () => {
  it('keeps its first line and the latest few, never every wolf night since', () => {
    const { state } = floodTown();
    floodNow(state);
    const m = state.marks[0]!;
    const first = m.lines[0]!.day;
    for (let i = 1; i <= MARK_LINES_KEPT + 4; i++) {
      state.tick += TICKS_PER_DAY;
      markTrouble(state, createTickCtx(state), 'flood', null, 'sandbags');
    }
    expect(m.lines).toHaveLength(MARK_LINES_KEPT);
    expect(m.lines[0]).toEqual({ day: first });
    expect(m.lines[MARK_LINES_KEPT - 1]!.day).toBe(dayIndex(state.tick));
    expect(markLines(m)[0]).toMatch(/^The water stood here/);
  });

  it('says its numbers in words: change the words with the dials', () => {
    // content/marks.ts spells these out ("within three tiles", "Seats within six tiles", "twelve at
    // the gathering", "two kept years"): a retune of a dial is a retune of the words.
    expect([MARK_REACH, MEMORIAL_PLACE_REACH, ANNIVERSARY_VISITORS, ANNIVERSARY_PAGE_YEARS]).toEqual([
      3, 6, 12, 2,
    ]);
    for (const k of MARK_KINDS) {
      expect(markWords[k].made).toContain('within three tiles');
      expect(markWords[k].noMemorial).toContain('within three tiles');
      expect(markWords[k].noPlace).toContain('within six tiles');
    }
    expect(markPhrases.keptNone).toContain('twelve at the gathering');
    expect(markPhrases.keptNone).toContain('two kept years');
    expect(markPhrases.farAway).toContain('within three tiles');
  });
});
