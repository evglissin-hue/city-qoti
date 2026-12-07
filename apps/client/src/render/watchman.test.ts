import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type BuildingView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { SpotMixer } from '../audio/spots';
import { callSound, ticksOut, watchAt, watchOut, watchRound, watchSpots, type WatchReads } from './watchman';

const tickAt = (day: number, hour: number): number =>
  Math.round(day * TICKS_PER_DAY + hour * TICKS_PER_HOUR - START_HOUR * TICKS_PER_HOUR);

/** A town hall at (100, 100) with a ring road 10 tiles out and four streets in. */
function valley(over: Partial<{ tick: number; rank: string; weather: string }> = {}): WatchReads {
  const hall = { id: 3, def: 'town-hall', x: 100, z: 100, rot: 0, stage: 'built' } as BuildingView;
  const road = (x: number, z: number): number => {
    const dx = x - 102;
    const dz = z - 102;
    if (Math.max(Math.abs(dx), Math.abs(dz)) === 12) return 1;
    return (dx === 0 || dz === 0) &&
      Math.max(Math.abs(dx), Math.abs(dz)) <= 12 &&
      Math.max(Math.abs(dx), Math.abs(dz)) > 2
      ? 1
      : 0;
  };
  return {
    tick: { value: over.tick ?? tickAt(5, 22.5) },
    town: { value: { rank: over.rank ?? 'village' } },
    settings: { value: { valleyName: 'Ashdown', townName: 'Little Wem' } },
    weather: { value: { today: over.weather ?? 'clear' } },
    buildings: new Map([[hall.id, hall]]),
    residents: new Map(),
    chronicle: { value: [] },
    patterns: new Map(),
    layers: {},
    occupant: (x, z) => (x >= 100 && x < 104 && z >= 100 && z < 104 ? 3 : 0),
    road,
    water: () => 0,
    height: () => 0,
  };
}

describe('the watchman', () => {
  it('is out only in a Village or bigger, from 22:00 to 04:00, never in a storm', () => {
    expect(watchOut(valley())).toBe(true);
    expect(watchOut(valley({ rank: 'town' }))).toBe(true);
    expect(watchOut(valley({ rank: 'hamlet' }))).toBe(false);
    expect(watchOut(valley({ weather: 'storm' }))).toBe(false);
    expect(watchOut(valley({ weather: 'rain' }))).toBe(true);
    for (const h of [4, 8, 12, 17, 21.9]) expect(watchOut(valley({ tick: tickAt(5, h) }))).toBe(false);
    for (const h of [22, 23.5, 24.5, 27.9]) expect(watchOut(valley({ tick: tickAt(5, h) }))).toBe(true);
    // After midnight he is still on last night's round.
    expect(ticksOut(tickAt(5, 26))).toBe(4 * TICKS_PER_HOUR);
  });

  it('walks a round of the roads near the hall, the same on both seats', () => {
    const a = watchRound(valley(), 5)!;
    const b = watchRound(valley(), 5)!;
    expect(a.path.length).toBeGreaterThan(10);
    expect(a).toEqual(b);
    const r = valley();
    for (const [x, z] of a.path) expect(r.road(Math.floor(x), Math.floor(z))).toBe(1);
    // A closed loop: it ends where it began.
    expect(a.path[0]).toEqual(a.path[a.path.length - 1]);
    // His place is the tick's: two seats at the same tick agree; a later tick has moved him on.
    expect(watchAt(a, 300)).toEqual(watchAt(b, 300));
    expect(watchAt(a, 300)).not.toEqual(watchAt(a, 320));
  });

  it('calls each hour once, where he stands, heard only near him; the wet lines on a wet night', () => {
    expect(callSound(22, 'clear')).toBe('watch-22');
    expect(callSound(0, 'rain')).toBe('watch-00-wet');
    expect(callSound(3, 'snow')).toBe('watch-03-wet');
    const at = { x: 110, z: 102, heading: 0 };
    const [s] = watchSpots(valley({ tick: tickAt(5, 23.1) }), at);
    expect(s).toMatchObject({ sound: 'watch-23', play: 'once', x: 110, z: 102 });
    expect(s!.music).toBeUndefined();
    expect(watchSpots(valley({ tick: tickAt(5, 23.5) }), at)).toEqual([]);
    expect(watchSpots(valley({ tick: tickAt(5, 23.1), weather: 'storm' }), at)).toEqual([]);
    expect(watchSpots(valley({ tick: tickAt(5, 23.1), rank: 'hamlet' }), at)).toEqual([]);
    // Near the camera it plays once; from across the valley it is not heard.
    const mixer = new SpotMixer({ want: () => {}, ready: () => ({ seconds: 3 }), rand: () => 0.5 });
    const near = mixer.step([s!], { x: 112, z: 104, yaw: 0, distance: 12 }, 0, { band: false, loopCap: 4 });
    expect(near.fire.map((f) => f.key)).toEqual([s!.key]);
    expect(
      mixer.step([s!], { x: 112, z: 104, yaw: 0, distance: 12 }, 1, { band: false, loopCap: 4 }).fire,
    ).toEqual([]);
    const far = new SpotMixer({ want: () => {}, ready: () => ({ seconds: 3 }), rand: () => 0.5 });
    expect(
      far.step([s!], { x: 140, z: 140, yaw: 0, distance: 30 }, 0, { band: false, loopCap: 4 }).heard,
    ).toEqual([]);
  });
});
