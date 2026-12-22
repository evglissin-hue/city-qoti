import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  daysOfEra,
  dayOfTick,
  ERA_BEGAN,
  ERA_DUSK_HOUR,
  ERA_SHOW_HOUR,
  eraBefore,
  eraEveningAt,
  eraFelt,
  eraShowDue,
  tickAtHour,
} from './eraMoment';
import { ERA_EVENING_WARMTH, eraEveningWarmth } from './look';

const valley = (era: 'old' | 'steam' | 'bright', since: number, turned?: number) => ({
  era: { value: { era, since } },
  chronicle: { value: turned === undefined ? [] : [{ kind: ERA_BEGAN, tick: turned }] },
});

describe("the era's moment", () => {
  it('counts ticks by the hour of the day, days turning at midnight', () => {
    expect(tickAtHour(0, START_HOUR)).toBe(0);
    expect(tickAtHour(3, 0)).toBe(3 * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR);
    expect(dayOfTick(tickAtHour(3, 0))).toBe(3);
    expect(dayOfTick(tickAtHour(3, 0) - 1)).toBe(2);
    expect(eraBefore('steam')).toBe('old');
    expect(eraBefore('bright')).toBe('steam');
    expect(eraBefore('old')).toBe('old');
  });

  it('is the evening of the day the seal came in the small hours', () => {
    const v = valley('steam', 40, tickAtHour(40, 3) + 8);
    // The valley lives in the Old Age through that day, and in the new era from its dusk.
    expect(eraFelt(v, tickAtHour(40, 12))).toBe('old');
    expect(eraFelt(v, tickAtHour(40, ERA_DUSK_HOUR) - 1)).toBe('old');
    expect(eraFelt(v, tickAtHour(40, ERA_DUSK_HOUR))).toBe('steam');
    expect(eraFelt(v, tickAtHour(77, 9))).toBe('steam');
    expect(eraFelt(valley('old', 0), tickAtHour(77, 9))).toBe('old');
    expect(eraFelt({ era: { value: null } }, 5)).toBe('old');
    expect(daysOfEra(v, tickAtHour(39, 12))).toBe(-1);
    expect(daysOfEra(v, tickAtHour(40, 2))).toBe(0);
    expect(daysOfEra(v, tickAtHour(47, 2))).toBe(7);
    expect(daysOfEra(valley('old', 0), tickAtHour(47, 2))).toBe(-1);
  });

  it('is the next evening when the seal came after the lamps were lit', () => {
    const v = valley('steam', 40, tickAtHour(40, 22) + 8);
    expect(eraFelt(v, tickAtHour(40, 23))).toBe('old');
    expect(eraFelt(v, tickAtHour(41, 12))).toBe('old');
    expect(eraFelt(v, tickAtHour(41, ERA_DUSK_HOUR))).toBe('steam');
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR) + 100)).toBe(false);
    expect(eraShowDue(v, tickAtHour(41, ERA_SHOW_HOUR) + 100)).toBe(true);
    expect(daysOfEra(v, tickAtHour(41, 8))).toBe(0);
  });

  it('warms the grade through that one evening and no other', () => {
    const v = valley('steam', 40, tickAtHour(40, 3));
    const at = (day: number, hour: number): number => eraEveningAt(v, tickAtHour(day, hour), hour);
    expect(at(40, 12)).toBe(0);
    expect(at(40, 17)).toBe(0);
    expect(at(40, 17.75)).toBeCloseTo(0.5);
    expect(at(40, 18.5)).toBe(1);
    expect(at(40, 21)).toBe(1);
    expect(at(40, 23)).toBeLessThan(1);
    expect(at(40, 23.75)).toBe(0);
    expect(at(39, 21)).toBe(0);
    expect(at(41, 21)).toBe(0);
    // It never steps: a quarter hour (the light's own step) moves it by a quarter at most.
    for (let h = 16; h < 24; h += 0.25) expect(Math.abs(at(40, h + 0.25) - at(40, h))).toBeLessThan(0.25);
    expect(eraEveningAt(valley('old', 0), tickAtHour(40, 21), 21)).toBe(0);
    // The grade: the dusk's own warmth and a little more, the same by day.
    expect(eraEveningWarmth(0.8, 0)).toBe(0.8);
    expect(eraEveningWarmth(0, 1)).toBe(ERA_EVENING_WARMTH);
    expect(eraEveningWarmth(1, 1)).toBeGreaterThan(1);
  });

  it('sends the fireworks up once, in the hour from nine, a little after the hour', () => {
    const v = valley('steam', 40, tickAtHour(40, 3));
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR) - 1)).toBe(false);
    // The together moment's fireworks come on the hour: the era's wait a few minutes for them.
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR))).toBe(false);
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR) + TICKS_PER_HOUR / 6)).toBe(true);
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR + 1) - 1)).toBe(true);
    expect(eraShowDue(v, tickAtHour(40, ERA_SHOW_HOUR + 1))).toBe(false);
    expect(eraShowDue(v, tickAtHour(41, ERA_SHOW_HOUR) + TICKS_PER_HOUR / 6)).toBe(false);
    expect(eraShowDue(valley('old', 0), tickAtHour(40, ERA_SHOW_HOUR) + TICKS_PER_HOUR / 6)).toBe(false);
  });
});
