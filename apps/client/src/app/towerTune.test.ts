import { BELLS } from '@qoti/content';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setAudio, silentAudio } from '../audio/api';
import { Mirror } from '../state/mirror';
import { mindTower, strikes, towerNotes } from './towerTune';

afterEach(() => setAudio(silentAudio));

describe('the tune the tower keeps', () => {
  it('is played in the time it was rung in, big bell lowest', () => {
    expect(towerNotes([2, 0, 3, 5, 1, 12])).toEqual([
      { at: 0, up: 2 },
      { at: 0.5, up: 7 },
      { at: 1.2000000000000002, up: 0 },
    ]);
  });

  it('is rung as the hour comes round, and not on coming in at it or after a jump', () => {
    expect(strikes(BELLS.rings - 1, BELLS.rings)).toBe(true);
    expect(strikes(-1, BELLS.rings)).toBe(false);
    expect(strikes(BELLS.rings, BELLS.rings)).toBe(false);
    expect(strikes(7, BELLS.rings)).toBe(false);
  });

  it('comes from the tower, once an evening, and from nowhere once the tower is gone', () => {
    const cueAt = vi.fn();
    setAudio({ ...silentAudio, cueAt });
    const m = new Mirror();
    const clock = (hour: number, speed = 1) =>
      (m.clock.value = { ...m.clock.value, hour, speed: speed as 0 | 1 });
    m.buildings.set(7, { id: 7, def: 'bell-tower', x: 40, z: 50 } as never);
    m.duets.value = {
      now: null,
      over: null,
      ready: [],
      done: [{ act: 'bells', subject: 7, tune: [2, 0, 1, 6] } as never],
    } as never;
    clock(BELLS.rings - 1);
    const stop = mindTower(m);
    clock(BELLS.rings);
    clock(BELLS.rings);
    expect(cueAt.mock.calls.map((c) => c.slice(0, 3))).toEqual([
      ['duet-bell', 41, 51],
      ['duet-bell', 41, 51],
    ]);
    m.buildings.delete(7);
    clock(BELLS.rings - 1);
    clock(BELLS.rings);
    expect(cueAt).toHaveBeenCalledTimes(2);
    stop();
  });
});
