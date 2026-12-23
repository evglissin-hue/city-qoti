// The town meeting's course (docs/spec/23-two-at-the-table.md, 5): posted, heard, dealt, sealed or put
// off; for a pair, for a pair with one away and for one, through the commands and the hourly pass.
import { customById, MEETING, petitionById, petitions } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '../../src/constants';
import type { Meeting, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { townEffect } from '../../src/systems/effects/api';
import { deals, isOpen } from '../../src/systems/meeting/rules';
import { modifierValue } from '../../src/systems/residents/api';
import { meetingView } from '../../src/view/meeting';
import { rejection } from '../helpers';
import { at, lay, meetingVillage, PAIR, pass, passTo, said, SOLO } from './kit';

const FIRST = DAYS_PER_SEASON;

/** A village with its petition up and the hall open. */
function openHall(seats = PAIR): WorldState {
  const state = meetingVillage(seats);
  pass(state);
  passTo(state, FIRST + 2, 14);
  return state;
}

describe('a petition goes up', () => {
  it('on the first morning of a season, once the meeting has opened in town, and not before', () => {
    const early = meetingVillage(PAIR, false);
    passTo(early, FIRST + 1, 6);
    expect(early.meeting.now).toBeNull();

    const state = meetingVillage();
    const ctx = pass(state);
    const m = state.meeting.now!;
    expect(m).toMatchObject({ season: 1, posted: FIRST, opens: FIRST + 2, closes: FIRST + 4, hands: [] });
    expect(petitionById.has(m.petition)).toBe(true);
    expect(m.sides.map((s) => s.custom)).toEqual(petitionById.get(m.petition)!.sides.map((s) => s.custom));
    for (const s of m.sides) {
      expect(findById(state.residents, s.by)).toMatchObject({ bond: 3 });
      expect(s.asks).not.toMatch(/[{}]/);
      expect(s.facts).toHaveLength(MEETING.facts);
    }
    expect(m.sides[0].by).not.toBe(m.sides[1].by);
    expect(ctx.events.some((e) => e.e === 'meeting.updated' && e.m.now?.petition === m.petition)).toBe(true);
  });

  it('with a letter the first time from somebody who lives here, and never again', () => {
    const state = meetingVillage();
    const [letter] = said(pass(state), 'letter');
    expect(letter).toContain('the pair of you');
    expect(letter).toContain('on the third day');
    expect(state.residents.some((r) => letter!.includes(`${r.given} ${r.family}`))).toBe(true);
    passTo(state, FIRST + 2, 14);
    lay(state, 0, 0);
    lay(state, 1, 0);
    expect(said(passTo(state, 2 * DAYS_PER_SEASON, 6), 'letter')).toEqual([]);
    expect(state.meeting.now).not.toBeNull();
  });

  it('later in the season when the meeting opens later: to be heard that day, but not at the very end', () => {
    const third = meetingVillage(PAIR, false);
    passTo(third, FIRST + 2, 5);
    third.table.opened = [['meeting', FIRST + 2]];
    const ctx = passTo(third, FIRST + 2, 6);
    expect(third.meeting.now).toMatchObject({ posted: FIRST + 2, opens: FIRST + 2, closes: FIRST + 4 });
    expect(said(ctx, 'letter')[0]).toContain('this afternoon');

    const fifth = meetingVillage(PAIR, false);
    passTo(fifth, FIRST + 4, 5);
    fifth.table.opened = [['meeting', FIRST + 4]];
    passTo(fifth, FIRST + 5, 22);
    expect(fifth.meeting.now).toBeNull();
    passTo(fifth, 2 * DAYS_PER_SEASON, 6);
    expect(fifth.meeting.now).toMatchObject({ posted: 2 * DAYS_PER_SEASON });
  });
});

describe('the hall', () => {
  it('is open from two on the third day to the end of the fifth, and no hand is laid outside it', () => {
    const state = meetingVillage();
    pass(state);
    passTo(state, FIRST + 2, 13);
    expect(isOpen(state)).toBe(false);
    expect(rejection(lay(state, 0, 0))).toBe('NOT_YET');
    const ctx = passTo(state, FIRST + 2, 14);
    expect(isOpen(state)).toBe(true);
    expect(said(ctx, 'meeting')).toHaveLength(1);
    expect(meetingView(state).open).toBe(true);
    expect(rejection(lay(state, 0, 2 as never))).toBe('INVALID');
    expect(rejection(lay(state, 0, 0))).toBeUndefined();
    passTo(state, FIRST + 4, 23);
    expect(isOpen(state)).toBe(true);
    passTo(state, FIRST + 5, 0);
    expect(state.meeting.now).toBeNull();
    expect(rejection(lay(state, 0, 0))).toBe('NOT_YET');
  });
});

describe('who argues what', () => {
  it('is dealt crosswise: the Ledger the side that warms the Hearth, and the Hearth the other', () => {
    const state = meetingVillage();
    pass(state);
    expect(state.meeting.now!.dealt).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('takes turns by the season with both seats in one lens', () => {
    const both = [
      { name: 'Ada', lens: 'hearth' as const },
      { name: 'Bo', lens: 'hearth' as const },
    ];
    const dealt = [0, 1].map((late) => {
      const state = meetingVillage(both);
      state.tick = at(FIRST + late * DAYS_PER_SEASON, 6);
      pass(state);
      return state.meeting.now!.dealt.map(([, side]) => side);
    });
    expect(dealt[0]).toEqual([1, 0]);
    expect(dealt[1]).toEqual([0, 1]);
  });

  it('stays as it was dealt when a seat changes its lens, and gives one who joins later the other side', () => {
    const state = meetingVillage(SOLO);
    pass(state);
    expect(state.meeting.now!.dealt).toEqual([]);
    state.seats.push({ seat: 1, name: 'Bo', color: 0, lens: 'hearth', lastSeenTick: 0 });
    // The view has it at once, for a partner who joins while the clock is stopped.
    expect(meetingView(state).now!.dealt).toHaveLength(2);
    passTo(state, FIRST, 7);
    const dealt = state.meeting.now!.dealt;
    expect(dealt.map(([, side]) => side).sort()).toEqual([0, 1]);
    state.seats[0]!.lens = 'ledger';
    expect(deals(state, state.meeting.now!)).toEqual(dealt);
  });
});

describe('two hands and a seal', () => {
  it('is settled the moment both hands lie on one side, with the clock stopped', () => {
    const state = openHall();
    const { tick } = state;
    const m = state.meeting.now!;
    lay(state, 0, 1);
    expect(state.meeting.now!.hands).toEqual([[0, 1]]);
    lay(state, 1, 0);
    expect(state.meeting.settled).toEqual([]);
    lay(state, 0, null);
    expect(state.meeting.now!.hands).toEqual([[1, 0]]);
    const ctx = lay(state, 0, 0);
    expect(state.tick).toBe(tick);
    expect(state.meeting.now).toBeNull();
    expect(state.meeting.heard).toEqual([m.petition]);
    expect(state.meeting.settled).toEqual([
      {
        id: m.sides[0].custom,
        petition: m.petition,
        day: FIRST + 2,
        by: m.sides[0].name,
        against: m.sides[1].name,
        people: [m.sides[0].by, m.sides[1].by],
        seats: [0, 1],
        words: m.words,
      },
    ]);
    const page = ctx.events.find((e) => e.e === 'chronicle.added');
    expect(page && page.e === 'chronicle.added' && page.c).toMatchObject({
      kind: 'custom-settled',
      seats: [0, 1],
    });
    expect(page && page.e === 'chronicle.added' && page.c.text).not.toMatch(/[{}]/);
  });

  it('stays on the table for whoever was away to see, both hands on it, until the next goes up', () => {
    const state = openHall();
    const m = JSON.parse(JSON.stringify(state.meeting.now!)) as Meeting;
    expect(meetingView(state).last).toBeUndefined();
    lay(state, 0, 1);
    lay(state, 1, 1);
    expect(meetingView(state).last).toEqual({
      ...m,
      hands: [
        [0, 1],
        [1, 1],
      ],
    });
    passTo(state, FIRST + 5, 20);
    expect(meetingView(state).last?.petition).toBe(m.petition);
    passTo(state, FIRST + DAYS_PER_SEASON, 7);
    expect(state.meeting.now).not.toBeNull();
    expect(meetingView(state).last).toBeUndefined();
  });

  it('puts the custom in force from that tick', () => {
    const state = openHall();
    expect(townEffect(state, 'friendship')).toBe(0);
    const { custom } = state.meeting.now!.sides[0];
    lay(state, 0, 0);
    lay(state, 1, 0);
    for (const e of customById.get(custom)!.def.effects)
      if (!e.where && e.day === undefined && e.season === undefined)
        expect(townEffect(state, e.key), `${custom} ${e.key}`).toBe(e.n);
  });

  it('puts the one who lost out for three days, and then they get on with it', () => {
    const state = openHall();
    const [won, lost] = state.meeting.now!.sides.map((s) => findById(state.residents, s.by)!) as [
      (typeof state.residents)[0],
      (typeof state.residents)[0],
    ];
    lay(state, 0, 0);
    lay(state, 1, 0);
    const value = (r: typeof won, kind: string, later: number): number => {
      const m = r.modifiers.find((x) => x.kind === kind);
      return m ? modifierValue(m, state.tick + later) : 0;
    };
    expect(value(lost, 'meeting-lost', 0)).toBe(MEETING.put);
    expect(value(lost, 'meeting-lost', 2 * TICKS_PER_DAY)).toBeLessThan(0);
    expect(value(lost, 'meeting-lost', 3 * TICKS_PER_DAY)).toBe(0);
    expect(value(won, 'meeting-won', 0)).toBe(MEETING.pleased);
  });

  it('never brings a petition back, and holds one meeting a season, until there is nothing left to settle', () => {
    const state = openHall();
    const seen: string[] = [];
    for (let season = 1; season < 40; season++) {
      passTo(state, season * DAYS_PER_SEASON + 2, 14);
      const m = state.meeting.now;
      if (!m) continue;
      expect(m.season).toBe(season);
      seen.push(m.petition);
      const side = (season % 2) as 0 | 1;
      lay(state, 0, side);
      lay(state, 1, side);
      passTo(state, season * DAYS_PER_SEASON + 5, 23);
      expect(state.meeting.now, 'a second petition in a season').toBeNull();
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect([...seen].sort()).toEqual(state.meeting.heard);
    // What a small and peaceful village can hear: it has no river near, no inn, no orchard, no gate and no
    // old tree in a lane.
    expect([...seen].sort()).toEqual(['bell', 'bread', 'carts', 'hens', 'late-tavern', 'sixth-day', 'snow']);
    expect(petitions.length).toBeGreaterThan(seen.length);
  });
});

describe('nobody settled it', () => {
  it('comes back the next season, first in line, from the same two people, and the hall says so', () => {
    const state = openHall();
    const m = state.meeting.now!;
    lay(state, 0, 0);
    lay(state, 1, 1);
    const ctx = passTo(state, FIRST + 5, 0);
    expect(state.meeting.now).toBeNull();
    expect(state.meeting.settled).toEqual([]);
    expect(state.meeting.back).toEqual({
      petition: m.petition,
      people: [m.sides[0].by, m.sides[1].by],
      times: 1,
      since: FIRST,
    });
    expect(said(ctx, 'meeting')[0]).toContain('autumn');
    expect(ctx.events.some((e) => e.e === 'chronicle.added' && e.c.kind === 'petition-put-off')).toBe(true);
    passTo(state, FIRST + 5, 23);
    expect(state.meeting.now).toBeNull();
    passTo(state, 2 * DAYS_PER_SEASON, 6);
    const again = state.meeting.now!;
    expect(again.petition).toBe(m.petition);
    expect(again.sides.map((s) => s.by)).toEqual(m.sides.map((s) => s.by));
    expect(again.hands).toEqual([]);
    expect(again.again).toEqual({ times: 1, since: FIRST });
    expect(state.meeting.back).toBeNull();
  });

  it('finds somebody else to bring it when one of them has moved away', () => {
    const state = openHall();
    const m = state.meeting.now!;
    passTo(state, FIRST + 5, 0);
    const gone = m.sides[0].by;
    state.residents = state.residents.filter((r) => r.id !== gone);
    for (const h of state.households) h.members = h.members.filter((id) => id !== gone);
    passTo(state, 2 * DAYS_PER_SEASON, 6);
    expect(state.meeting.now!.petition).toBe(m.petition);
    expect(state.meeting.now!.sides.map((s) => s.by)).not.toContain(gone);
  });
});

describe('a pair with one away', () => {
  it('leaves a hand on the table until the other comes back, as long as the petition is up', () => {
    const state = openHall();
    state.time.connected = [0];
    lay(state, 0, 1);
    expect(state.meeting.settled).toEqual([]);
    passTo(state, FIRST + 4, 20);
    expect(state.meeting.now!.hands).toEqual([[0, 1]]);
    expect(meetingView(state).lender).toBeUndefined();
    // They sit down on the last evening, find the hand, and lay theirs by it.
    state.time.connected = [1];
    lay(state, 1, 1);
    expect(state.meeting.settled[0]).toMatchObject({ seats: [0, 1] });
    expect(state.meeting.settled[0]!.lent).toBeUndefined();
  });

  it('is lent a hand the second time round by somebody in town, when the other has not been seen since it went up', () => {
    const state = openHall();
    state.time.connected = [0];
    state.seats[1]!.lastSeenTick = at(FIRST - 1, 20);
    passTo(state, 2 * DAYS_PER_SEASON + 2, 14);
    const { lender } = meetingView(state);
    expect(findById(state.residents, lender!.id)).toBeDefined();
    lay(state, 0, 0);
    expect(state.meeting.settled[0]).toMatchObject({ seats: [0], lent: lender!.name });

    // One who has been seen since then is waited for.
    const seen = openHall();
    seen.time.connected = [0];
    seen.seats[1]!.lastSeenTick = at(FIRST + 3, 20);
    passTo(seen, 2 * DAYS_PER_SEASON + 2, 14);
    expect(meetingView(seen).lender).toBeUndefined();
    lay(seen, 0, 0);
    expect(seen.meeting.settled).toEqual([]);
  });
});

describe('a valley of one', () => {
  it('is settled by one hand, dealt no side, and never told of a partner', () => {
    const state = meetingVillage(SOLO);
    const words = said(pass(state));
    words.push(...said(passTo(state, FIRST + 2, 14)));
    expect(state.meeting.now!.dealt).toEqual([]);
    expect(meetingView(state).lender).toBeUndefined();
    const ctx = lay(state, 0, 1);
    expect(state.meeting.settled[0]).toMatchObject({ seats: [0] });
    for (const e of ctx.events) if (e.e === 'chronicle.added') words.push(e.c.text);
    expect(words.length).toBeGreaterThanOrEqual(4);
    for (const w of words)
      expect(w).not.toMatch(/\b(both of you|the pair of you|partner|two of you|together)\b/i);
  });
});

describe('two screens, one truth', () => {
  it('saves and loads to the same hash and the same view, half way through', () => {
    const state = openHall();
    lay(state, 0, 1);
    const again = deserialize(serialize(state));
    expect(hashState(again)).toBe(hashState(state));
    expect(meetingView(again)).toEqual(meetingView(state));
    lay(state, 1, 1);
    lay(again, 1, 1);
    expect(hashState(again)).toBe(hashState(state));
    expect(townEffect(again, 'making')).toBe(townEffect(state, 'making'));
  });
});
