// P12E: the memorial and the anniversary (docs/build/cycle-p12-one-valley.md, Scars and
// anniversaries). The piece is locked until its mark exists, then either seat may place it; within
// three tiles of the mark it stands for it, a fourth tile away it does not; taken up, the mark has
// none again. On the day the memorial's place draws 15 more; 12 visitors keep the year, 11 do not;
// two kept years make a page at the back of the Town Book and offer the twist.
import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { dayIndex } from '../../src/systems/economy/time';
import { twistOffered } from '../../src/systems/festivals/twists';
import { twistPart } from '../../src/systems/festivals/score';
import {
  ANNIVERSARY_DRAW,
  ANNIVERSARY_VISITORS,
  anniversaryFound,
  decorTile,
  MARK_REACH,
  memorialPlace,
} from '../../src/systems/marks/api';
import { anniversaryMorning, judgeAnniversaries } from '../../src/systems/marks/write';
import { placeById } from '../../src/systems/places/api';
import { createTickCtx } from '../../src/turn';
import { rejection, run } from '../helpers';
import { buildingDetail } from '../../src/view/inspect';
import { marksEditionLines, marksView } from '../../src/view/marks';
import { townBookView } from '../../src/view/townBook';
import { floodTown } from '../projects/forecasts';
import {
  anniversaryTick,
  benchBy,
  eveningWith,
  floodNow,
  markedTown,
  placeAt,
  placePiece,
  ring,
  S,
} from '../marks/helpers';

/** A flood-marked town with its memorial in reach and a bench beside it: the memorial's place. */
function readyTown(): { state: WorldState; place: string; memorial: number } {
  const { state, mark } = markedTown();
  const memorial = placeAt(state, 'high-water-post', mark.tile, 2);
  const d = findById(state.decor, memorial)!;
  const place = benchBy(state, decorTile(d));
  expect(memorialPlace(state, state.marks[0]!)?.id).toBe(place);
  return { state, place, memorial };
}

describe('the memorial piece', () => {
  it('is locked until its mark exists, then either seat can place it', () => {
    const { state } = floodTown();
    const spot = state.buildings[0]!;
    const near = ring(spot.z * S + spot.x, 3);
    expect(placePiece(state, 'high-water-post', near[0]!)).toBe('LOCKED');
    floodNow(state);
    const m = state.marks[0]!;
    expect(placeAt(state, 'high-water-post', m.tile, 2, 1)).toBeGreaterThan(0);
    expect(placeAt(state, 'high-water-post', m.tile, 3, 0)).toBeGreaterThan(0);
    // The other kinds stay locked: no raid or wolves mark.
    expect(placePiece(state, 'gate-plaque', near[1]!)).toBe('LOCKED');
    expect(placePiece(state, 'wolf-stone', near[1]!)).toBe('LOCKED');
  });

  it('stands for the mark within three tiles, not a fourth away; taken up, the mark has none again', () => {
    const { state, mark } = markedTown();
    const far = placeAt(state, 'high-water-post', mark.tile, MARK_REACH + 1);
    expect(state.marks[0]!.memorialId).toBe(0);
    const near = placeAt(state, 'high-water-post', mark.tile, MARK_REACH);
    expect(state.marks[0]!.memorialId).toBe(near);
    // A second piece in reach is just a piece: one memorial a mark.
    const second = placeAt(state, 'high-water-post', mark.tile, 1);
    expect(state.marks[0]!.memorialId).toBe(near);
    const ctx = run(state, { t: 'decor.remove', ids: [near] });
    expect(rejection(ctx)).toBeUndefined();
    // The next piece in reach takes its place at once; with none, the mark has none.
    expect(state.marks[0]!.memorialId).toBe(second);
    run(state, { t: 'decor.remove', ids: [second] });
    expect(state.marks[0]!.memorialId).toBe(0);
    expect(findById(state.decor, far)).toBeDefined();
  });

  it('moved out of reach stands for it no more', () => {
    const { state, mark } = markedTown();
    const id = placeAt(state, 'high-water-post', mark.tile, 2);
    const away = ring(mark.tile, 6).find((t) => {
      const ctx = run(state, {
        t: 'decor.move',
        id,
        fx: (t % S) * 256 + 128,
        fz: Math.floor(t / S) * 256 + 128,
        rot: 0,
      });
      return rejection(ctx) === undefined;
    });
    expect(away).toBeDefined();
    expect(state.marks[0]!.memorialId).toBe(0);
  });
});

describe('the anniversary', () => {
  it('the card says what would make one, then when it comes and where', () => {
    const { state, mark } = markedTown();
    expect(buildingDetail(state, mark.buildingId)!.mark!.standing[0]).toMatch(
      /^A high-water post within three tiles/,
    );
    const memorial = placeAt(state, 'high-water-post', mark.tile, 2);
    expect(buildingDetail(state, mark.buildingId)!.mark!.standing[0]).toMatch(
      /^The high-water post stands with nowhere to gather near it\./,
    );
    benchBy(state, decorTile(findById(state.decor, memorial)!));
    const standing = buildingDetail(state, mark.buildingId)!.mark!.standing;
    expect(standing[0]).toMatch(/^Remembered next on Spring \d of year 2, at .+\.$/);
    expect(standing[1]).toMatch(/^Not kept yet/);
  });

  it('on the day the memorial place draws 15 more, and not the day before or after', () => {
    const { state, place } = readyTown();
    const m = state.marks[0]!;
    const drawOn = (tick: number): number => {
      state.tick = tick;
      return placeById(state, place)!.parts.custom ?? 0;
    };
    const before = drawOn(anniversaryTick(m, 1, 12) - TICKS_PER_DAY);
    expect(drawOn(anniversaryTick(m, 1, 12))).toBe(before + ANNIVERSARY_DRAW);
    expect(drawOn(anniversaryTick(m, 1, 12) + TICKS_PER_DAY)).toBe(before);
    // The first day itself is the trouble, not an anniversary.
    expect(drawOn(anniversaryTick(m, 0, 12))).toBe(before);
    expect(drawOn(anniversaryTick(m, 2, 12))).toBe(before + ANNIVERSARY_DRAW);
  });

  it('the morning says it is the day, pinned on the memorial, in both lenses', () => {
    const { state, memorial } = readyTown();
    state.tick = anniversaryTick(state.marks[0]!, 1, 7);
    const ctx = createTickCtx(state);
    anniversaryMorning(state, ctx);
    const letter = ctx.events.find((e) => e.e === 'notify')!;
    const t = decorTile(findById(state.decor, memorial)!);
    expect(letter).toMatchObject({ kind: 'letter', at: [t % S, Math.floor(t / S)] });
    expect(letter.e === 'notify' && letter.seat).toBeFalsy();
    expect(letter.e === 'notify' && letter.text).toMatch(/^A year to the day since the water stood here\./);
    // The view tells the feed the day is today.
    expect(marksView(state).marks[0]!.next).toBe(dayIndex(state.tick));
  });

  it('12 visitors keep the year; 11 do not', () => {
    const { state, place } = readyTown();
    const m = state.marks[0]!;
    state.tick = anniversaryTick(m, 1, 21) + 20;
    eveningWith(state, place, ANNIVERSARY_VISITORS - 1);
    expect(marksEditionLines(state, dayIndex(state.tick)).map((l) => l.text)).toEqual([
      'Only eleven came to the high-water post tonight. The river, for its part, stayed away too.',
    ]);
    expect(judgeAnniversaries(state, createTickCtx(state))).toBe(false);
    expect(m.kept).toEqual([]);

    state.tick = anniversaryTick(m, 2, 21) + 20;
    eveningWith(state, place, ANNIVERSARY_VISITORS);
    expect(marksEditionLines(state, dayIndex(state.tick)).map((l) => l.text)).toEqual([
      'Twelve came to the high-water post tonight and stood about not mentioning the river.',
    ]);
    expect(judgeAnniversaries(state, createTickCtx(state))).toBe(true);
    expect(m.kept).toEqual([Math.floor(dayIndex(state.tick) / DAYS_PER_YEAR)]);
    // Judged twice the same evening, it keeps the year once.
    judgeAnniversaries(state, createTickCtx(state));
    expect(m.kept).toHaveLength(1);
  });

  it('two kept years make the page and offer the twist', () => {
    const { state, place, memorial } = readyTown();
    const m = state.marks[0]!;
    const twist = 'anniversary-high-water-day';
    for (const years of [1, 3]) {
      expect(anniversaryFound(state, 'high-water-day')).toBe(false);
      expect(twistOffered(state, twist)).toBe(false);
      state.tick = anniversaryTick(m, years, 21) + 20;
      eveningWith(state, place, 20);
      const ctx = createTickCtx(state);
      judgeAnniversaries(state, ctx);
      if (years === 3) {
        expect(ctx.events.some((e) => e.e === 'townBook.updated')).toBe(true);
        expect(ctx.events.some((e) => e.e === 'chronicle.added' && e.c.kind === 'anniversary-page')).toBe(
          true,
        );
      }
    }
    expect(anniversaryFound(state, 'high-water-day')).toBe(true);
    const book = townBookView(state);
    expect(book.pages).toEqual([]);
    expect(book.anniversaries).toEqual([
      expect.objectContaining({ def: 'high-water-day', name: 'High Water Day', kind: 'flood' }),
    ]);
    expect(book.anniversaries![0]!.text).toMatch(
      /^On Spring \d each year, the town gathers at the high-water post by /,
    );
    // The twist is offered in any season, and holds where the festival's ground covers the memorial.
    expect(twistOffered(state, twist)).toBe(true);
    const t = decorTile(findById(state.decor, memorial)!);
    const x = t % S;
    const z = Math.floor(t / S);
    const plan = { twist } as Parameters<typeof twistPart>[1];
    expect(twistPart(state, plan, [x - 1, z - 1, x + 1, z + 1])).toBeGreaterThan(0);
    expect(twistPart(state, plan, [x + 5, z + 5, x + 9, z + 9])).toBe(0);
    expect(buildingDetail(state, m.buildingId)!.mark!.standing[1]).toBe(
      'Kept 2 years. It has a page at the back of the Town Book.',
    );
  });

  it('demolishing the mark building leaves the mark; the card and the day still work', () => {
    const { state, place } = readyTown();
    const m = state.marks[0]!;
    const id = m.buildingId;
    expect(rejection(run(state, { t: 'build.remove', ids: [id] }))).toBeUndefined();
    expect(findById(state.buildings, id)).toBeUndefined();
    expect(state.marks).toHaveLength(1);
    expect(marksView(state).marks[0]!.buildingId).toBe(0);
    expect(buildingDetail(state, id)).toBeNull();
    state.tick = anniversaryTick(m, 1, 12);
    expect(placeById(state, place)!.parts.custom).toBeGreaterThanOrEqual(ANNIVERSARY_DRAW);
    state.tick = anniversaryTick(m, 1, 21) + 20;
    eveningWith(state, place, ANNIVERSARY_VISITORS);
    expect(() => marksEditionLines(state, dayIndex(state.tick))).not.toThrow();
    expect(judgeAnniversaries(state, createTickCtx(state))).toBe(true);
  });
});
