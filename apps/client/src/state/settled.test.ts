// What a custom does to something the town already had, asked for by the module that draws or sounds it:
// the bell, the watchman, the shutters and the lamps. With nothing settled each is as it always was.
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type MeetingView, type SettledCustom } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  bellHours,
  BellRinger,
  CHIME_HOURS,
  chimeSound,
  chimeSounds,
  chimeTiming,
  EVERY_HOUR,
} from '../audio/bells';
import { nineOClockShare, shutterShare } from '../render/homes';
import { DARK_SPREAD, litLamps, outAtMidnight, suppliesClock } from '../render/layers/lights';
import { ALOUD_RANGE, CALL_RANGE, watchManner, watchSpots, type WatchReads } from '../render/watchman';
import { customIn } from './settled';

const tickAt = (day: number, hour: number): number =>
  Math.round(day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR);

/** A town that has settled these. */
const having = (...ids: string[]) => ({
  meeting: {
    value: { now: null, open: false, settled: ids.map((id) => ({ id }) as SettledCustom) } as MeetingView,
  },
});

describe('a custom, as other modules ask of it', () => {
  it('is there once settled, and nothing is in a town that never met', () => {
    expect(customIn(having('one-price'), 'one-price')).toBeDefined();
    expect(customIn(having('one-price'), 'own-price')).toBeUndefined();
    expect(customIn({ meeting: { value: null } }, 'one-price')).toBeUndefined();
    expect(customIn({}, 'one-price')).toBeUndefined();
  });
});

describe('the hall bell', () => {
  const hall = { id: 7, def: 'town-hall', x: 100, z: 100, rot: 0, stage: 'built' };
  const rings = (hour: number, ...ids: string[]): string | undefined =>
    new BellRinger(() => 5).spots(
      {
        tick: { value: tickAt(3, hour) },
        buildings: new Map([[7, hall]]) as never,
        stories: new Map(),
        weather: { value: { today: 'clear' } as never },
        festival: { value: null },
        raid: { value: null },
        ...having(...ids),
      },
      { x: 101, z: 101, now: 0 },
    )[0]?.sound;

  it('keeps its three hours, or strikes every one from eight till nine, or only when it matters', () => {
    expect(bellHours({})).toBe(CHIME_HOURS);
    expect(bellHours(having('bell-on-the-hour'))).toBe(EVERY_HOUR);
    expect(bellHours(having('bell-when-it-matters'))).toEqual([]);
    expect(rings(11)).toBeUndefined();
    expect(rings(8)).toBe('bells:chime:open:8');
    // The hours between have no tune: they are only the hour.
    expect(rings(11, 'bell-on-the-hour')).toBe('bells:chime:bare:11');
    expect(rings(8, 'bell-on-the-hour')).toBe('bells:chime:open:8');
    expect(rings(8, 'bell-when-it-matters')).toBeUndefined();
  });

  it('still rings when it is asked to, whatever has been settled', () => {
    const ringer = new BellRinger(() => 5);
    ringer.ring();
    const reads = {
      tick: { value: tickAt(3, 11) },
      buildings: new Map([[7, hall]]) as never,
      stories: new Map(),
      weather: { value: null },
      festival: { value: null },
      raid: { value: null },
      ...having('bell-when-it-matters'),
    };
    expect(ringer.spots(reads, { x: 101, z: 101, now: 0 })).toHaveLength(1);
  });

  it('has a sound for every hour it can strike', () => {
    const known = new Set(chimeSounds().map(chimeSound));
    for (const h of EVERY_HOUR) expect(known.has(rings(h, 'bell-on-the-hour')!), `${h}:00`).toBe(true);
    const bare = chimeTiming(5, { full: false, strokes: 11, bare: true });
    expect(bare.notes).toEqual([]);
    expect(bare.strokes).toHaveLength(11);
    expect(bare.strokes[0]).toBe(0);
  });
});

describe('the watchman', () => {
  const night = (...ids: string[]): WatchReads =>
    ({
      tick: { value: tickAt(5, 23.1) },
      town: { value: { rank: 'village' } },
      settings: { value: { valleyName: 'A', townName: 'B' } },
      weather: { value: { today: 'clear' } },
      ...having(...ids),
    }) as unknown as WatchReads;
  const at = { x: 10, z: 10, heading: 0 };

  it('calls the hour as ever, for all to hear, or not at all', () => {
    expect(watchManner(night())).toBe('usual');
    expect(watchSpots(night(), at)[0]!.range).toBe(CALL_RANGE);
    expect(watchSpots(night('hour-called'), at)[0]!.range).toBe(ALOUD_RANGE);
    expect(watchManner(night('let-them-sleep'))).toBe('hushed');
    expect(watchSpots(night('let-them-sleep'), at)).toEqual([]);
  });
});

describe('the shutters at nine', () => {
  const share = (h: number) => nineOClockShare(h, shutterShare(h));

  it('stand open till the hour strikes, are all shut within half an hour, and open again in the morning', () => {
    for (const h of [9, 12, 17, 20.9]) expect(share(h), `${h}`).toBe(shutterShare(h));
    expect(share(21.15)).toBeGreaterThan(0);
    expect(share(21.15)).toBeLessThan(1);
    for (const h of [21.5, 22, 23.9, 0, 3, 5]) expect(share(h), `${h}`).toBe(1);
    expect(share(7.2)).toBeLessThan(0.3);
  });
});

describe('the lamps at midnight', () => {
  it('go out one after another from the edge of town in, and stay out until the next dusk', () => {
    const clock = outAtMidnight(suppliesClock(null, [1, 2, 3], 4), (id) =>
      id === 1 ? 0 : id === 2 ? 0.5 : 1,
    );
    expect(litLamps(clock, tickAt(4, 23.9))).toEqual([1, 2, 3]);
    expect(litLamps(clock, tickAt(5, 0) + 1)).toEqual([1, 2]);
    expect(litLamps(clock, tickAt(5, 0) + DARK_SPREAD * 0.75)).toEqual([1]);
    expect(litLamps(clock, tickAt(5, 0) + DARK_SPREAD)).toEqual([]);
    expect(litLamps(clock, tickAt(5, 4))).toEqual([]);
    expect(litLamps(clock, tickAt(5, 23))).toEqual([1, 2, 3]);
  });

  it('never burn longer than the oil they were given', () => {
    const night = suppliesClock(null, [1], 4);
    const short = { ...night, lamps: [{ ...night.lamps[0]!, out: tickAt(4, 22) }] };
    expect(outAtMidnight(short, () => 0).lamps[0]!.out).toBe(tickAt(4, 22));
  });
});
