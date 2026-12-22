// A run that plays on from a save (TUNE_LOAD): the days carry on, the advisors read the town back and
// do not start it over, and the same save plays to the same end twice.
import { deserialize, hashState, serialize } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { autoplay, daysPlayed } from './autoplay';

describe('autoplay from a save', () => {
  it('carries on the count, keeps the high street and plays the same twice', () => {
    const first = autoplay('hazel', 16, { village: true, threat: 'standard' });
    const save = serialize(first.hamlet.world);
    expect(daysPlayed(first.hamlet.world)).toBe(16);
    const play = () => autoplay('hazel', 3, { village: true, threat: 'standard', from: deserialize(save) });
    const a = play();
    expect(a.days.map((d) => d.day)).toEqual([17, 18, 19]);
    expect(a.street).not.toBeNull();
    expect(a.actions.filter((x) => /lay the (high|village) street/.test(x))).toEqual([]);
    expect(a.days[2]!.residents).toBeGreaterThan(first.days[15]!.residents / 2);
    expect(hashState(play().hamlet.world)).toBe(hashState(a.hamlet.world));
  }, 300_000);
});
