// P12E: a mark's anniversary in the feed (its eve and its day, both lenses, pinned on the memorial)
// and the picker's word on a memorial piece held near its mark or too far from it.
import { MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP, type MarkView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { computeAlerts } from './alerts';
import { mockVillageSession } from './mocks/session';
import { markAlerts, memorialHint } from './scars';

const S = MAP_SIZE;

const MARK: MarkView = {
  kind: 'flood',
  tile: 60 * S + 40,
  buildingId: 7,
  lines: ['The water stood here, Spring 3 of year 1.'],
  piece: 'high-water-post',
  memorialId: 99,
  memorialTile: 61 * S + 42,
  placeId: 'seats:98',
  placeName: 'the Benches by the Well',
  first: 2,
  next: 26,
  kept: [],
  page: false,
};

/** The tick at `hour` on absolute day `day`. */
function at(day: number, hour: number): number {
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

function mirrorWith(marks: MarkView[], tick: number) {
  const { session } = mockVillageSession();
  const m = session.mirror;
  m.marks.value = { marks };
  m.tick.value = tick;
  return m;
}

describe('the anniversary in the feed', () => {
  it('says it on the eve from 17:00 and on the day until 21:00, in both lenses, pinned on the memorial', () => {
    const eve = markAlerts(mirrorWith([MARK], at(25, 18)));
    expect(eve.map((a) => a.lens)).toEqual(['hearth', 'ledger']);
    expect(eve[0]!.text).toBe(
      'Tomorrow it is a year since the water stood in the town. Folk will gather at the high-water post by the Benches by the Well.',
    );
    expect(eve[0]!.action).toEqual({ kind: 'place', x: 42, z: 61 });
    const day = markAlerts(mirrorWith([MARK], at(26, 9)));
    expect(day[0]!.text).toBe(
      'A year to the day since the water stood in the town. Folk gather at the high-water post by the Benches by the Well this evening.',
    );
    expect(markAlerts(mirrorWith([MARK], at(25, 12)))).toEqual([]);
    expect(markAlerts(mirrorWith([MARK], at(26, 22)))).toEqual([]);
    // And it reaches the feed itself.
    const feed = computeAlerts(mirrorWith([MARK], at(26, 9)));
    expect(feed.some((a) => a.key === 'anniversary-flood-26')).toBe(true);
  });

  it('is silent with no memorial or no place', () => {
    expect(markAlerts(mirrorWith([{ ...MARK, next: -1, memorialTile: -1 }], at(26, 9)))).toEqual([]);
    expect(markAlerts(mirrorWith([], at(26, 9)))).toEqual([]);
  });

  it('every line is free of em dashes and exclamation marks', () => {
    for (const kind of ['flood', 'raid', 'wolves'] as const)
      for (const a of markAlerts(mirrorWith([{ ...MARK, kind }], at(26, 9))))
        expect(a.text).not.toMatch(/[\u2014!]/);
  });
});

describe('a memorial piece held over the map', () => {
  it('says whether it would stand for its mark: within three tiles, not a fourth', () => {
    const m = mirrorWith([MARK], at(3, 9));
    const fx = (x: number) => x * TILE_FP + 128;
    expect(memorialHint(m, 'high-water-post', fx(43), fx(60))).toBe(
      'Close enough to the mark to stand for it.',
    );
    expect(memorialHint(m, 'high-water-post', fx(44), fx(60))).toMatch(/^Too far from the mark/);
    expect(memorialHint(m, 'bench', fx(43), fx(60))).toBeNull();
    expect(memorialHint(m, 'gate-plaque', fx(43), fx(60))).toBeNull();
  });
});
