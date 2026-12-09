// P9I: gatherings on the Village fixture (docs/build/cycle-p9-people-and-plenty.md, P9I). A picnic set
// out in the morning takes six of the food family from the stores (most plentiful first, never below
// a day's eating for the town); at noon its neighbors are asked by a hash roll, walk to their seats
// and sit; at three they go home happier, the food is eaten (the day's consumption) and the first
// picnic is written down; an hour later the site is clear. Rain calls it off and gives the food back.
// The same seed and commands give the same hash through it, and a save in the middle loads the same.
import { content, GATHERING, gatheringById } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Command, SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { gatheringBlocked } from '../../src/commands/gathering';
import { seatTile, spareOf } from '../../src/systems/gatherings/api';
import { gatheringsStep } from '../../src/systems/gatherings';
import { GATHERING_PRIORITY } from '../../src/systems/gatherings/override';
import { FESTIVAL_PRIORITY } from '../../src/systems/festivals/override';
import { PROJECT_PRIORITY } from '../../src/systems/projects/override';
import { scheduleOverride } from '../../src/systems/residents/overrides';
import { createTickCtx, runTick } from '../../src/turn';
import { buildView } from '../../src/view';
import { residentDetail } from '../../src/view/residentDetail';
import { addDecorAt, tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { rejection, run } from '../helpers';
import { stocked } from '../village/helpers';

const good = (id: string): number => content.goodIndex.get(id)!;

/** Units of a good across town stores and output buffers. */
function inTown(state: WorldState, id: string): number {
  let n = 0;
  for (const b of state.buildings) if (b.rt) n += (b.rt.store[good(id)] ?? 0) + (b.rt.output[good(id)] ?? 0);
  return n;
}

/** The Village fixture on a fine summer morning (year 1, day 2, 10:00) with a full larder. */
function summerVillage(hour = 10): WorldState {
  const { state, b } = villageFixture();
  state.tick = tickAt(0, 1, 2, hour);
  state.weather = { ...state.weather, today: 'clear', events: [] };
  // Paused: a command alone moves no time (runTo sets the speed).
  state.time.desired = state.time.desired.map(() => 0);
  const store = findById(state.buildings, b.storehouses[0])!;
  stocked(store, 'store', [
    ['bread', 90],
    ['vegetables', 60],
    ['fish', 40],
    ['cider', 12],
    ['jam', 8],
  ]);
  return state;
}

const PICNIC = { t: 'gathering.host', kind: 'picnic', x: 54, z: 58 } as const satisfies Command;
const TEA = { t: 'gathering.host', kind: 'tea', x: 58, z: 62 } as const satisfies Command;

function runTo(state: WorldState, tick: number, events: SimEvent[] = []): SimEvent[] {
  state.time.connected = [0, 1];
  state.time.desired = state.time.desired.map(() => 1);
  while (state.tick < tick) {
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    events.push(...ctx.events);
  }
  return events;
}

/** The tick of `hour`:00 on the fixture's summer day. */
const at = (hour: number): number => tickAt(0, 1, 2, hour);

describe('hosting', () => {
  it('sets a picnic for today before noon, takes six of the food family, most plentiful first', () => {
    const state = summerVillage();
    const bread = inTown(state, 'bread');
    const events: SimEvent[] = [];
    const ctx = run(state, PICNIC, 1);
    events.push(...ctx.events);
    expect(rejection(ctx)).toBeUndefined();
    const g = state.gatherings.list[0]!;
    expect(g).toMatchObject({ kind: 'picnic', x: 54, z: 58, day: dayIndex(state.tick), by: 1, stage: 'set' });
    // Bread is the most plentiful food, so all six portions are bread.
    expect(g.food).toEqual([[good('bread'), 6]]);
    expect(inTown(state, 'bread')).toBe(bread - 6);
    const view = events.find((e) => e.e === 'gathering.updated');
    expect(view && view.e === 'gathering.updated' && view.g[0]).toMatchObject({
      kind: 'picnic',
      from: 12,
      to: 15,
      state: 'set',
      food: [['bread', 6]],
    });
    expect(events.some((e) => e.e === 'notify' && e.kind === 'gathering' && e.seat === 1)).toBe(true);
    expect(buildView(state).gatherings).toHaveLength(1);
  });

  it('is for tomorrow when set after its hour', () => {
    const state = summerVillage(13);
    expect(rejection(run(state, PICNIC))).toBeUndefined();
    expect(state.gatherings.list[0]!.day).toBe(dayIndex(state.tick) + 1);
  });

  it('refuses ground that is not open, a second of a kind, a kind held that day, winter and a bare larder', () => {
    const state = summerVillage();
    // Over the cottages north of lane A.
    expect(rejection(run(state, { ...PICNIC, x: 44, z: 48 }))).toBe('OCCUPIED');
    // Over the river.
    expect(rejection(run(state, { ...PICNIC, x: 100, z: 58 }))).toBe('WATER');
    expect(rejection(run(state, { ...PICNIC, x: 0, z: 58 }))).toBe('OUT_OF_BOUNDS');
    // A road through the corner, or a bench on the grass: not open ground (each checked alone).
    const S = MAP_SIZE;
    const road = summerVillage();
    road.map.road[59 * S + 55] = 1;
    expect(rejection(run(road, PICNIC))).toBe('OCCUPIED');
    const bench = summerVillage();
    addDecorAt(bench, 'bench', 53.5, 57.5);
    expect(rejection(run(bench, PICNIC))).toBe('OCCUPIED');
    expect(rejection(run(state, { ...PICNIC, kind: 'banquet' as 'picnic' }))).toBe('INVALID');
    expect(rejection(run(state, PICNIC))).toBeUndefined();
    expect(rejection(run(state, { ...PICNIC, x: 70, z: 60 }))).toBe('ALREADY_SET');
    // A tea party on the picnic's ground.
    expect(rejection(run(state, { ...TEA, x: 55, z: 59 }))).toBe('OCCUPIED');
    expect(rejection(run(state, TEA))).toBeUndefined();
    // Held today: a picnic already went ahead (or was called off) today.
    const other = summerVillage();
    other.gatherings.last = [['picnic', dayIndex(other.tick)]];
    expect(rejection(run(other, PICNIC))).toBe('HELD_TODAY');
    // Winter.
    const cold = summerVillage();
    cold.tick = tickAt(0, 3, 2, 10);
    expect(rejection(run(cold, PICNIC))).toBe('TOO_COLD');
    // The last autumn evening: tomorrow is winter.
    cold.tick = tickAt(0, 2, 6, 16);
    expect(rejection(run(cold, PICNIC))).toBe('TOO_COLD');
    // Food never below a day's eating for the town.
    const bare = summerVillage();
    const food = content.goods.flatMap((g, i) => (g.family === 'food' ? [i] : []));
    for (const b of bare.buildings)
      if (b.rt)
        for (const i of food) {
          b.rt.store[i] = 0;
          b.rt.output[i] = 0;
        }
    const floor = bare.residents.length;
    const sh = bare.buildings.find((b) => b.def === 'storehouse')!;
    sh.rt!.store[good('bread')] = floor + 5;
    expect(spareOf(bare, 'food')).toBeLessThan(6);
    expect(rejection(run(bare, PICNIC))).toBe('LARDER_SHORT');
    sh.rt!.store[good('bread')] = floor + 6;
    expect(gatheringBlocked(bare, 'picnic', 54, 58)).toBeNull();
    // Treats for tea: twenty of cider and jam between them, so four is fine; none is not.
    for (const b of bare.buildings) if (b.rt) for (const g of ['cider', 'jam']) b.rt.store[good(g)] = 0;
    expect(gatheringBlocked(bare, 'tea', 58, 62)).toBe('LARDER_SHORT');
  });

  it('is refused in a sandbox valley', () => {
    const state = summerVillage();
    state.settings.mode = 'sandbox';
    expect(rejection(run(state, PICNIC))).toBe('NOT_ALLOWED');
  });

  it('a festival evening and a work day win over it; it wins over the day table', () => {
    expect(GATHERING_PRIORITY).toBeLessThan(PROJECT_PRIORITY);
    expect(GATHERING_PRIORITY).toBeLessThan(FESTIVAL_PRIORITY);
  });
});

describe('a picnic, from noon to three', () => {
  it('asks the neighbors, seats them, and sends them home happier with the food eaten', () => {
    const state = summerVillage();
    run(state, PICNIC, 0);
    const g = state.gatherings.list[0]!;
    const def = gatheringById.get('picnic')!;
    const bread = state.economy.today.consumed[good('bread')]!;
    const events = runTo(state, at(12) + 1);
    expect(g.stage).toBe('on');
    expect(g.guests.length).toBeGreaterThanOrEqual(GATHERING.minGuests);
    expect(g.guests.length).toBeLessThanOrEqual(def.cap);
    expect([...g.guests].sort((a, b) => a - b)).toEqual(g.guests);
    expect(events.some((e) => e.e === 'notify' && e.kind === 'gathering' && /begun/.test(e.text))).toBe(true);
    // The guests are sent to their seats.
    const first = findById(state.residents, g.guests[0]!)!;
    expect(scheduleOverride(state, first, 12)).toEqual({ kind: 'leisure', tile: seatTile(state, g, def, 0) });
    // By two o'clock they sit in their seats, and the inspector says so.
    runTo(state, at(14));
    expect(g.came.length).toBeGreaterThanOrEqual(GATHERING.minGuests);
    const seated = g.guests.findIndex((id) => {
      const r = findById(state.residents, id)!;
      return !r.move && r.tile === seatTile(state, g, def, g.guests.indexOf(id));
    });
    expect(seated).toBeGreaterThanOrEqual(0);
    expect(residentDetail(state, g.guests[seated]!)?.doing).toBe('At the picnic');
    // The seats are on the site.
    for (let i = 0; i < g.guests.length; i++) {
      const t = seatTile(state, g, def, i);
      expect(Math.abs((t % MAP_SIZE) - g.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(Math.floor(t / MAP_SIZE) - g.z)).toBeLessThanOrEqual(1);
    }
    // A save in the middle of it loads the same.
    const again = deserialize(serialize(state));
    expect(hashState(again)).toBe(hashState(state));
    // At three it ends: the mood lift for those who came, the food eaten, the first picnic written.
    const end = runTo(state, at(15) + 1);
    expect(g.stage).toBe('over');
    for (const id of g.came) {
      const r = findById(state.residents, id)!;
      expect(r.modifiers.find((m) => m.kind === 'gathering')?.value).toBe(GATHERING.mood);
    }
    const stayed = state.residents.find((r) => !g.came.includes(r.id))!;
    expect(stayed.modifiers.some((m) => m.kind === 'gathering')).toBe(false);
    expect(state.economy.today.consumed[good('bread')]! - bread).toBeGreaterThanOrEqual(6);
    expect(g.food).toEqual([]);
    expect(state.gatherings.firsts).toEqual(['picnic']);
    expect(state.chronicle.some((c) => c.kind === 'first-picnic')).toBe(true);
    expect(end.some((e) => e.e === 'notify' && e.kind === 'gathering' && /packed up/.test(e.text))).toBe(
      true,
    );
    // The override lets them go.
    expect(scheduleOverride(state, first, 15)?.kind === 'leisure' && first.activity.kind === 'leisure').toBe(
      false,
    );
    // An hour on the site is clear, and another picnic may be set for tomorrow.
    runTo(state, at(16) + 1);
    expect(state.gatherings.list).toEqual([]);
    expect(state.gatherings.last).toEqual([['picnic', dayIndex(state.tick)]]);
    expect(rejection(run(state, PICNIC))).toBeUndefined();
    expect(state.gatherings.list[0]!.day).toBe(dayIndex(state.tick) + 1);
  });

  it('a second picnic writes no second first', () => {
    const state = summerVillage();
    state.gatherings.firsts = ['picnic'];
    run(state, PICNIC);
    runTo(state, at(15) + 1);
    expect(state.chronicle.some((c) => c.kind === 'first-picnic')).toBe(false);
  });

  it('is called off in the rain, and the food goes back', () => {
    const state = summerVillage();
    const bread = inTown(state, 'bread');
    run(state, PICNIC);
    expect(inTown(state, 'bread')).toBe(bread - 6);
    state.weather.today = 'rain';
    // Noon, the pass alone: the six loaves go back to the stores.
    state.tick = at(12);
    const ctx = createTickCtx(state);
    gatheringsStep(state, ctx);
    const events = [...ctx.events];
    const g = state.gatherings.list[0]!;
    expect(g).toMatchObject({ stage: 'over', off: 'rain', guests: [], food: [] });
    expect(inTown(state, 'bread')).toBe(bread);
    expect(events.some((e) => e.e === 'notify' && /Rain at noon/.test(e.text))).toBe(true);
    expect(state.residents.some((r) => r.modifiers.some((m) => m.kind === 'gathering'))).toBe(false);
    runTo(state, at(13) + 1);
    expect(state.gatherings.list).toEqual([]);
  });

  it('is called off when too few live near enough to come', () => {
    const state = summerVillage();
    // Far from every home (the homes are along x 34 to 81).
    run(state, { ...PICNIC, x: 20, z: 100 });
    const g = state.gatherings.list[0]!;
    expect(g).toBeDefined();
    const events = runTo(state, at(12) + 1);
    expect(g).toMatchObject({ stage: 'over', off: 'few' });
    expect(events.some((e) => e.e === 'notify' && e.kind === 'gathering')).toBe(true);
  });

  it('a tea party asks only grown-ups and elders, at most five', () => {
    const state = summerVillage();
    run(state, TEA);
    runTo(state, at(15) + 1);
    const g = state.gatherings.list[0]!;
    expect(g.stage).toBe('on');
    expect(g.guests.length).toBeLessThanOrEqual(5);
    for (const id of g.guests) expect(['adult', 'elder']).toContain(findById(state.residents, id)!.stage);
    expect(g.food.reduce((n, [, q]) => n + q, 0)).toBe(4);
    for (const [good] of g.food) expect(content.goods[good]!.family).toBe('treats');
  });

  it('is deterministic: the same seed and commands give the same hash through it', () => {
    const hashes = [0, 1].map(() => {
      const state = summerVillage();
      run(state, PICNIC);
      run(state, TEA);
      const out: string[] = [];
      for (const h of [12, 13, 15, 17, 19]) {
        runTo(state, at(h) + 1);
        out.push(hashState(state));
      }
      return out;
    });
    expect(hashes[0]).toEqual(hashes[1]);
  });

  it('changes the hash once set (the slice is hashed)', () => {
    const a = summerVillage();
    const b = summerVillage();
    run(a, PICNIC);
    // Same stores taken by hand, no gathering: the hash still differs.
    for (const bb of b.buildings)
      if (bb.rt)
        bb.rt.store[good('bread')] = a.buildings.find((x) => x.id === bb.id)!.rt!.store[good('bread')]!;
    b.nextId = a.nextId;
    expect(hashState(a)).not.toBe(hashState(b));
  });
});
