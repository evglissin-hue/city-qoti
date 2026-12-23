import { describe, expect, it } from 'vitest';
import { NIGHT_HURRY, TICKS_PER_DAY, TICKS_PER_HOUR } from '../src/constants';
import { isHurriedNight } from '../src/speed';
import { systems } from '../src/systems';
import { calendar } from '../src/systems/clock/calendar';
import { advanceTo, applyTurn, applyTurns, createTickCtx, effectiveSpeed } from '../src/turn';
import { buildView } from '../src/view';
import { flatWorld, run } from './helpers';

describe('calendar', () => {
  it('starts at Year 1, Spring, day 1, 06:00', () => {
    expect(calendar(0)).toEqual({ year: 1, season: 0, day: 1, hour: 6, minute: 0 });
  });

  it('counts hours, days, seasons and years', () => {
    expect(calendar(TICKS_PER_HOUR)).toMatchObject({ hour: 7, minute: 0 });
    expect(calendar(TICKS_PER_HOUR / 2)).toMatchObject({ hour: 6, minute: 30 });
    expect(calendar(18 * TICKS_PER_HOUR)).toMatchObject({ day: 2, hour: 0 });
    expect(calendar(6 * TICKS_PER_DAY)).toMatchObject({ season: 1, day: 1, hour: 6 });
    expect(calendar(24 * TICKS_PER_DAY)).toMatchObject({ year: 2, season: 0, day: 1 });
  });
});

describe('effective speed', () => {
  it('is the minimum over connected seats and 0 when nobody is there', () => {
    const w = flatWorld();
    w.time.desired = [3, 2, 1, 1];
    expect(effectiveSpeed(w)).toBe(2);
    w.time.connected = [0];
    expect(effectiveSpeed(w)).toBe(3);
    w.time.connected = [];
    expect(effectiveSpeed(w)).toBe(0);
  });

  it('holds still in a together-only valley with one seat', () => {
    const w = flatWorld();
    w.settings.togetherOnly = true;
    w.time.connected = [1];
    expect(effectiveSpeed(w)).toBe(0);
  });
});

describe('applyTurn', () => {
  it('runs effectiveSpeed ticks per turn and emits clock each in-game hour', () => {
    const w = flatWorld();
    w.time.desired = [2, 2, 1, 1];
    const ctx = createTickCtx(w);
    for (let t = 1; t <= 100; t++) applyTurn(w, { t, cmds: [] }, ctx);
    expect(w.lastTurn).toBe(100);
    expect(w.tick).toBe(200);
    expect(ctx.events.filter((e) => e.e === 'clock')).toHaveLength(1);
  });

  it('hurries the night: from 22:00 to 06:00 each turn runs NIGHT_HURRY times the ticks', () => {
    expect(isHurriedNight(15 * TICKS_PER_HOUR)).toBe(false); // 21:00
    expect(isHurriedNight(16 * TICKS_PER_HOUR)).toBe(true); // 22:00
    expect(isHurriedNight(23 * TICKS_PER_HOUR)).toBe(true); // 05:00
    expect(isHurriedNight(24 * TICKS_PER_HOUR)).toBe(false); // 06:00
    const w = flatWorld();
    w.time.desired = [2, 2, 1, 1];
    w.tick = 16 * TICKS_PER_HOUR;
    applyTurn(w, { t: 1, cmds: [] }, createTickCtx(w));
    expect(w.tick).toBe(16 * TICKS_PER_HOUR + 2 * NIGHT_HURRY);
  });

  it('refuses turns out of order', () => {
    const w = flatWorld();
    expect(() => applyTurn(w, { t: 2, cmds: [] }, createTickCtx(w))).toThrow();
  });

  it('fills gaps left by empty turns and skips old ones', () => {
    const w = flatWorld();
    const ctx = createTickCtx(w);
    applyTurns(
      w,
      [{ t: 5, cmds: [{ seat: 0, seq: 1, cmd: { t: 'note.pin', x: 1, z: 1, text: 'gap' } }] }],
      ctx,
    );
    expect(w.lastTurn).toBe(5);
    expect(w.tick).toBe(5);
    expect(w.notes[0]!.tick).toBe(4);
    applyTurns(w, [{ t: 3, cmds: [] }], ctx);
    expect(w.lastTurn).toBe(5);
    advanceTo(w, 9, ctx);
    expect(w.lastTurn).toBe(9);
  });

  it('applies commands before ticking, in order', () => {
    const w = flatWorld();
    w.time.connected = [];
    const ctx = createTickCtx(w);
    applyTurn(
      w,
      {
        t: 1,
        cmds: [
          { seat: 0, seq: 0, cmd: { t: 'sys.seatJoined', seat: 0 } },
          { seat: 0, seq: 1, cmd: { t: 'time.setSpeed', speed: 3 } },
        ],
      },
      ctx,
    );
    expect(w.tick).toBe(3);
  });

  it('pauses when either seat pauses', () => {
    const w = flatWorld();
    run(w, { t: 'time.setSpeed', speed: 0 }, 1);
    const tick = w.tick;
    run(w, { t: 'note.pin', x: 2, z: 2, text: 'still' });
    expect(w.tick).toBe(tick);
  });
});

describe('systems and views', () => {
  it("registers every system at its order, the Town's four among them", () => {
    const orders = new Map(systems.map((s) => [s.id, s.order]));
    expect([...orders]).toEqual([
      ['achievements', 90],
      ['agreements', 47],
      ['baskets', 67],
      ['callings', 88],
      ['carrier', 65],
      ['charm', 70],
      ['charter', 94],
      ['chronicle', 100],
      ['clock', 10],
      ['commissions', 93],
      ['construction', 20],
      ['defenses', 86],
      ['districts', 25],
      ['dock', 68],
      ['dressing', 71],
      ['duets', 55],
      ['economy', 60],
      ['festivalEvening', 77],
      ['festivals', 75],
      ['gaps', 79],
      ['gatherings', 49],
      ['growth', 26],
      ['guide', 99],
      ['habitats', 76],
      ['hand', 105],
      ['innovations', 92],
      ['keepsakes', 102],
      ['levels', 69],
      ['loans', 66],
      ['logistics', 40],
      ['market', 62],
      ['marks', 61],
      ['masters', 87],
      ['meeting', 104],
      ['movement', 52],
      ['patterns', 72],
      ['places', 73],
      ['plans', 97],
      ['production', 30],
      ['projects', 48],
      ['raids', 84],
      ['renown', 91],
      ['requests', 98],
      ['residents', 50],
      ['riddle', 51],
      ['scout', 83],
      ['seasons', 12],
      ['services', 56],
      ['shelter', 15],
      ['show', 89],
      ['steam', 31],
      ['stories', 96],
      ['supplies', 57],
      ['table', 103],
      ['threads', 41],
      ['threats', 80],
      ['tiers', 58],
      ['tourism', 101],
      ['townbook', 81],
      ['trade', 64],
      ['traffic', 54],
      ['trees', 30],
      ['trials', 95],
      ['wages', 63],
      ['walk', 53],
      ['warmth', 59],
      ['watch', 82],
      ['watched', 85],
      ['weather', 14],
      ['wildlife', 78],
      ['wilds', 13],
      ['wishes', 74],
      ['zoning', 24],
    ]);
  });

  it('builds a complete view snapshot with copied layers', () => {
    const w = flatWorld();
    run(w, { t: 'build.place', def: 'cottage', x: 50, z: 50, rot: 0 });
    const view = buildView(w);
    expect(view.buildings).toHaveLength(1);
    expect(view.seats.map((s) => s.connected)).toEqual([true, true]);
    expect(view.layers.occupant).not.toBe(w.map.occupant);
    expect(view.layers.occupant).toEqual(w.map.occupant);
    expect(view.clock.speed).toBe(1);
    expect(view.simVersion).toMatch(/^[0-9a-f]{12}$/);
  });
});
