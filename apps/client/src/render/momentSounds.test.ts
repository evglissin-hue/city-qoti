import { TICKS_PER_HOUR, type BuildingView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { BellRinger, type BellReads } from '../audio/bells';
import { LIVE_LINGER, SpotMixer, type SpotLook } from '../audio/spots';
import {
  momentSpots,
  tickAt,
  type BabyPlan,
  type MomentPlan,
  type SupperPlan,
  type WeddingPlan,
} from './moments';
import type { SoundSpot } from './soundSpots';

const DAY = 40;

const wedding: WeddingPlan = {
  kind: 'wedding',
  key: 'wedding:1',
  from: tickAt(DAY, 10),
  to: tickAt(DAY, 11),
  dressedTo: tickAt(DAY + 1, 10),
  couple: [1, 2],
  guests: [3],
  path: [
    [60.5, 60.5],
    [70.5, 60.5],
  ],
  cum: [0, 10],
  outTicks: 80,
  pauseTicks: 40,
  door: { x: 71, z: 60.5, dx: 1, dz: 0 },
  gather: [],
};
const supper: SupperPlan = {
  kind: 'supper',
  key: 'supper:1',
  from: tickAt(DAY, 16.5),
  to: tickAt(DAY, 24),
  seatFrom: tickAt(DAY, 18),
  seatTo: tickAt(DAY, 23),
  tables: [
    { x: 140, z: 140, len: 2.6 },
    { x: 140, z: 142, len: 2.6 },
  ],
  seats: [],
};
const baby: BabyPlan = {
  kind: 'baby',
  key: 'baby:1',
  from: tickAt(DAY, 6),
  to: tickAt(DAY + 3, 6),
  home: 9,
  run: [],
  door: { x: 30, z: 150, dx: 0, dz: 1 },
  cradle: null,
  pram: false,
  calls: [{ id: 5, from: tickAt(DAY, 15), to: tickAt(DAY, 16), at: { x: 30, z: 151, heading: 0 } }],
  cradleFrom: 0,
  cradleTo: 0,
};
const PLANS: MomentPlan[] = [wedding, supper, baby];

const sounds = (spots: readonly SoundSpot[]): string[] => spots.map((s) => s.sound).sort();
const mixer = (): SpotMixer =>
  new SpotMixer({ want: () => {}, ready: () => ({ seconds: 35 }), rand: () => 0.5 });
const look = (x: number, z: number): SpotLook => ({ x, z, yaw: 0, distance: 12 });

describe("the moments' music and sounds", () => {
  it('plays each piece only while its moment is on, from where it happens', () => {
    expect(momentSpots(PLANS, tickAt(DAY, 9.9))).toEqual([]);
    const air = momentSpots(PLANS, tickAt(DAY, 10.1));
    expect(air).toHaveLength(1);
    expect(air[0]).toMatchObject({ sound: 'moment-wedding', music: true, play: 'once', x: 71.8, z: 60.5 });
    // The couple walk out: the cheer at the arch, the hand bell with them.
    const out = momentSpots(PLANS, wedding.from + 125);
    expect(sounds(out)).toEqual(['moment-wedding', 'wedding-cheer', 'wedding-handbell']);
    expect(out.find((s) => s.sound === 'wedding-handbell')!.x).toBeLessThan(71);
    // A neighbor calls on the new baby: a knock and a murmur.
    expect(sounds(momentSpots(PLANS, tickAt(DAY, 15.05)))).toEqual(['baby-knock', 'baby-murmur']);
    expect(momentSpots(PLANS, tickAt(DAY, 15.5))).toEqual([]);
    // The supper's table song only while folk are seated, with the tables' sounds.
    expect(sounds(momentSpots(PLANS, tickAt(DAY, 17.5)))).toEqual([]);
    expect(sounds(momentSpots(PLANS, tickAt(DAY, 18.5)))).toEqual([
      'moment-supper',
      'supper-laugh',
      'supper-table',
      'supper-toast',
    ]);
    // The lullaby on the baby's first evening only, indoors.
    const lull = momentSpots(PLANS, tickAt(DAY, 19.5)).find((s) => s.sound === 'moment-lullaby');
    expect(lull).toMatchObject({ indoor: true, music: true });
    expect(momentSpots(PLANS, tickAt(DAY + 1, 19.5)).some((s) => s.sound === 'moment-lullaby')).toBe(false);
  });

  it('plays once per approach, at most once a minute, and gives the soundtrack back', () => {
    const m = mixer();
    const at = tickAt(DAY, 18.5);
    const spots = momentSpots(PLANS, at);
    const key = spots.find((s) => s.music)!.key;
    let p = m.step(spots, look(141, 141), 0, { band: false, loopCap: 6 });
    expect(p.live).toBe(key);
    expect(p.fire.filter((f) => f.music).map((f) => f.key)).toEqual([key]);
    // Staying: no second play; the piece ends and the soundtrack comes back (nothing live).
    p = m.step(spots, look(141, 141), 10, { band: false, loopCap: 6 });
    expect(p.fire.some((f) => f.music)).toBe(false);
    p = m.step(spots, look(141, 141), 40, { band: false, loopCap: 6 });
    expect(p.live).toBeNull();
    // Off and straight back inside the minute: nothing; off and back after it: once more.
    m.step(spots, look(60, 60), 45, { band: false, loopCap: 6 });
    expect(m.step(spots, look(141, 141), 50, { band: false, loopCap: 6 }).fire.some((f) => f.music)).toBe(
      false,
    );
    m.step(spots, look(60, 60), 55, { band: false, loopCap: 6 });
    p = m.step(spots, look(141, 141), 70, { band: false, loopCap: 6 });
    expect(p.fire.filter((f) => f.music).map((f) => f.key)).toEqual([key]);
    // Walking off mid-piece fades it out, and frees the soundtrack once it is clear nobody is coming back.
    p = m.step(spots, look(60, 60), 72, { band: false, loopCap: 6 });
    expect(p.live).toBe(key);
    expect(p.heard.some((h) => h.key === key)).toBe(false);
    p = m.step(spots, look(60, 60), 72 + LIVE_LINGER, { band: false, loopCap: 6 });
    expect(p.live).toBeNull();
    expect(p.drop).toContain(key);
  });

  it('never plays two tunes at once over a simulated day with the bell, at 1x and 3x', () => {
    const hall = { id: 1, def: 'town-hall', x: 70, z: 64, rot: 0, stage: 'built' } as BuildingView;
    for (const speed of [1, 3]) {
      const clock = { value: 0 };
      const reads: BellReads = {
        tick: clock,
        buildings: new Map([[1, hall]]),
        stories: new Map(),
        weather: { value: null },
        festival: { value: null },
        raid: { value: null },
      };
      const bell = new BellRinger(() => 777);
      const m = new SpotMixer({ want: () => {}, ready: () => ({ seconds: 14 }), rand: () => 0.37 });
      // The camera tours the moments and the hall through the day.
      const camAt = (h: number): [number, number] =>
        h < 9
          ? [72, 64]
          : h < 13
            ? [72, 61]
            : h < 17
              ? [31, 151]
              : h < 19
                ? [140, 141]
                : h < 20.5
                  ? [31, 150]
                  : [140, 141];
      const audible = new Map<string, number>();
      let lives = 0;
      let chimes = 0;
      const start = tickAt(DAY, 7);
      const end = tickAt(DAY, 23.5);
      let now = 0;
      for (let tick = start; tick < end; tick += 5 * speed) {
        now += 0.5;
        clock.value = tick;
        const h = 7 + (tick - start) / TICKS_PER_HOUR;
        const [x, z] = camAt(h);
        const spots = [...bell.spots(reads, { x, z, now }), ...momentSpots(PLANS, tick)];
        const plan = m.step(spots, look(x, z), now, { band: false, loopCap: 6 });
        for (const [k, until] of audible) if (until <= now || plan.drop.includes(k)) audible.delete(k);
        for (const f of plan.fire)
          if (f.music) {
            audible.set(f.key, now + 14);
            if (f.key.startsWith('bells:')) chimes++;
          }
        expect(audible.size).toBeLessThanOrEqual(1);
        if (plan.live) lives++;
        if (audible.size) expect(plan.live).toBe([...audible.keys()][0]);
      }
      // The bell rang at 08:00 and 17:00 (21:00 falls under the supper's song); the moments played.
      expect(chimes).toBeGreaterThanOrEqual(2);
      expect(lives).toBeGreaterThan(0);
    }
  });
});
