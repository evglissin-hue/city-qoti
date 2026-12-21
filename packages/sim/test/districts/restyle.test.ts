// Restyling a district (docs/build/i4-wave-notes.md, Ruling 29): a job a day opens at 06:10, paid for
// then (the style's materials from the town's stock, paint in coins), a builder works it while the
// building keeps housing, and done it takes the style, the style's era and `restyled`. With the stock
// short it waits. A paid job and its progress are saved on the district's row.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, PENNIES_PER_COIN, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, SimEvent, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { restylable, restyleCost, restyleWork } from '../../src/systems/districts/restyle';
import { applyTurn, createTickCtx } from '../../src/turn';
import { districtViews } from '../../src/view/districts';
import { type VillageFixture } from '../fixtures/village';
import { flatWorld, run } from '../helpers';
import { everyoneToWork, ticks, ticksUntil } from '../ledger/helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { place } from '../village/helpers';
import { paintDistrict, row, setPolicy, setStyle, townFixture, turnEra } from './helpers';

const H = TICKS_PER_HOUR;
const g = (id: string) => content.goodIndex.get(id)!;
/** Ticks from the fixture's 06:00 to just past the 06:10 pass. */
const MORNING = Math.floor(H / 6) + 5;

/** Ticks until `done`, returning every event on the way. */
function eventsUntil(s: WorldState, done: () => boolean, max: number): SimEvent[] {
  const out: SimEvent[] = [];
  for (let n = 0; n < max && !done(); n++) out.push(...ticks(s, 1));
  return out;
}
/** The seven cottages north of lane A (x 43 to 62, z 48 to 49). */
const COTTAGES: [number, number, number, number] = [43, 48, 63, 49];

function stockOf(state: WorldState, good: string): number {
  let n = 0;
  for (const b of state.buildings) if (b.rt) n += (b.rt.store[g(good)] ?? 0) + (b.rt.output[g(good)] ?? 0);
  return n;
}

/** Pennies booked as construction this season: the paint, in these tests. */
function paintBooked(state: WorldState): number {
  return state.economy.season.money[LEDGER_CATEGORIES.findIndex((c) => c.id === 'construction')]!;
}

/** A Town in the Age of Steam, brick and glass in store, the cottages a district set to restyle. */
function restyling(style = 'terrace'): VillageFixture {
  const f = townFixture();
  const s = f.state;
  turnEra(s);
  const store = findById(s.buildings, f.b.storehouses[0])!.rt!.store;
  store[g('brick')] = 200;
  store[g('glass')] = 60;
  paintDistrict(s, 1, COTTAGES);
  setStyle(s, 1, style, true);
  everyoneToWork(s);
  return f;
}

const cottagesOf = (f: VillageFixture): Building[] =>
  f.b.cottages.map((id) => findById(f.state.buildings, id)!);
const turned = (f: VillageFixture): Building[] => cottagesOf(f).filter((b) => b.restyled);
const jobs = (s: WorldState) => row(s, 1).restyle?.jobs ?? [];

describe('restyling a district', { timeout: 120_000 }, () => {
  it('opens one job at 06:10, nearest the middle, and pays for it then', () => {
    const f = restyling();
    const s = f.state;
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 0, left: 7 });
    const before = moneySnapshot(s);
    const treasury = s.economy.treasury;
    const brick = stockOf(s, 'brick');
    const glass = stockOf(s, 'glass');
    const events = ticks(s, MORNING);
    expect(jobs(s)).toHaveLength(1);
    // The middle cottage of seven.
    const job = findById(s.buildings, jobs(s)[0]!.building)!;
    expect(job.id).toBe(f.b.cottages[3]);
    const cost = restyleCost(job, 'steam');
    expect(cost.pennies).toBe(content.districts.paintCoins * 4 * PENNIES_PER_COIN);
    expect(s.economy.treasury).toBe(treasury - cost.pennies);
    expect(stockOf(s, 'brick')).toBe(brick - 12);
    expect(stockOf(s, 'glass')).toBe(glass - 4);
    expectMoneyInvariant(before, s);
    expect(events.some((e) => e.e === 'districts.updated')).toBe(true);
    // Paid, not yet done: the cottage is as it was, and still a home.
    expect(job.style).toBeUndefined();
    expect(job.stage).toBe('built');
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 0, left: 7 });
  });

  it('is a builder’s task: done, the building takes the style and its era, and only one turns a day', () => {
    const f = restyling();
    const s = f.state;
    const custom = { windowBoxes: true, door: 'green' };
    const middle = findById(s.buildings, f.b.cottages[3]!)!;
    middle.custom = { ...custom };
    const homes = s.households.filter((h) => h.homeId === middle.id).length;
    const events = eventsUntil(s, () => turned(f).length > 0, 12 * H);
    expect(turned(f).map((b) => b.id)).toEqual([middle.id]);
    expect(middle.style).toBe('terrace');
    expect(middle.era).toBe('steam');
    expect(middle.restyled).toBe(true);
    // Its own choices stand, it never was a site, and its household never left.
    expect(middle.custom).toEqual(custom);
    expect(middle.stage).toBe('built');
    expect(s.households.filter((h) => h.homeId === middle.id).length).toBe(homes);
    expect(events.some((e) => e.e === 'building.updated' && e.b.id === middle.id)).toBe(true);
    expect(jobs(s)).toEqual([]);
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 1, left: 6 });
    // The rest of the day turns no other.
    ticks(s, TICKS_PER_DAY - (s.tick % TICKS_PER_DAY) - 1);
    expect(turned(f)).toHaveLength(1);
    // The next morning opens the next job, a neighbor of the middle.
    ticks(s, MORNING + 1);
    expect(jobs(s)).toHaveLength(1);
    expect([f.b.cottages[2], f.b.cottages[4]]).toContain(jobs(s)[0]!.building);
  });

  it('waits while the stock or the coins are short, and says for what', () => {
    const f = restyling();
    const s = f.state;
    for (const b of s.buildings) if (b.rt) b.rt.store[g('brick')] = 0;
    const treasury = s.economy.treasury;
    ticks(s, MORNING);
    expect(jobs(s)).toEqual([]);
    expect(s.economy.treasury).toBe(treasury);
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 0, left: 7, short: 'brick' });
    // Brick back, coins gone.
    findById(s.buildings, f.b.storehouses[0])!.rt!.store[g('brick')] = 200;
    s.economy.treasury = -1_000_000;
    expect(districtViews(s)[0]!.restyle!.short).toBe('coins');
    // Both there: the next morning opens it.
    s.economy.treasury = treasury;
    ticks(s, TICKS_PER_DAY);
    expect(jobs(s)).toHaveLength(1);
    expect(districtViews(s)[0]!.restyle!.short).toBeUndefined();
  });

  it('opens nothing, and pays for nothing, while the town has no builder', () => {
    const f = restyling();
    const s = f.state;
    // The Town Hall's builders are let go.
    const hall = findById(s.buildings, f.b.townHall)!;
    for (const id of hall.rt!.workers) findById(s.residents, id)!.jobId = 0;
    hall.rt!.workers = [];
    const paint = paintBooked(s);
    const brick = stockOf(s, 'brick');
    ticks(s, 2 * TICKS_PER_DAY);
    expect(jobs(s)).toEqual([]);
    expect(paintBooked(s)).toBe(paint);
    expect(stockOf(s, 'brick')).toBe(brick);
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 0, left: 7, short: 'builders' });
  });

  it('passes over a building no builder can walk to, and never pays for it', () => {
    const f = townFixture();
    const s = f.state;
    turnEra(s);
    const store = findById(s.buildings, f.b.storehouses[0])!.rt!.store;
    store[g('brick')] = 200;
    store[g('glass')] = 60;
    // Two cottages in one district: one across the fixture's river (x 100, 101), which has no bridge.
    const across = place(s, 'cottage', 104, 44);
    const near = place(s, 'cottage', 90, 44);
    paintDistrict(s, 1, [104, 44, 105, 45]);
    paintDistrict(s, 1, [90, 44, 91, 45]);
    // More of the district lies across the river, so the cottage there is nearest its middle.
    paintDistrict(s, 1, [104, 40, 108, 43]);
    setStyle(s, 1, 'terrace', true);
    everyoneToWork(s);
    ticks(s, MORNING);
    expect(jobs(s).map((j) => j.building)).toEqual([near.id]);
    eventsUntil(s, () => near.restyled === true, 12 * H);
    expect(near.restyled).toBe(true);
    const paint = paintBooked(s);
    const brick = stockOf(s, 'brick');
    // The days go by: the far cottage stays on the list, and nothing is paid for it.
    ticks(s, 2 * TICKS_PER_DAY);
    expect(across.restyled).toBeUndefined();
    expect(jobs(s)).toEqual([]);
    expect(paintBooked(s)).toBe(paint);
    expect(stockOf(s, 'brick')).toBe(brick);
    expect(districtViews(s)[0]!.restyle).toEqual({ style: 'terrace', done: 1, left: 1, short: 'builders' });
  });

  it('leaves the Town Hall, landmarks and defenses as they are', () => {
    const f = townFixture();
    const s = f.state;
    const hall = findById(s.buildings, f.b.townHall)!;
    expect(restylable(hall)).toBe(false);
    for (const def of content.buildings) {
      if (def.category !== 'landmark' && def.category !== 'defense') continue;
      expect(restylable({ ...hall, def: def.id }), def.id).toBe(false);
    }
    expect(restylable(findById(s.buildings, f.b.cottages[0]!)!)).toBe(true);
    turnEra(s);
    paintDistrict(s, 1, [34, 46, 37, 49]);
    setStyle(s, 1, 'terrace', true);
    // Nothing in it to turn: the first morning ends the restyle, and the district keeps its style.
    const events = ticks(s, MORNING);
    expect(row(s, 1).restyle).toBeUndefined();
    expect(row(s, 1).style).toBe('terrace');
    expect(hall.style).toBeUndefined();
    expect(events.some((e) => e.e === 'notify' && e.kind === 'restyled')).toBe(true);
  });

  it('never touches an old town', () => {
    const f = restyling();
    const s = f.state;
    setPolicy(s, 1, 'old-town');
    const treasury = s.economy.treasury;
    ticks(s, MORNING);
    expect(row(s, 1).restyle).toBeUndefined();
    expect(s.economy.treasury).toBe(treasury);
    ticks(s, 12 * H);
    expect(turned(f)).toEqual([]);
  });

  it('revives an older look at the same kind of cost, and turns the era back', () => {
    const f = restyling('stone');
    const s = f.state;
    const middle = findById(s.buildings, f.b.cottages[3]!)!;
    middle.era = 'steam';
    const timber = stockOf(s, 'timber');
    const stone = stockOf(s, 'stone');
    const brick = stockOf(s, 'brick');
    ticks(s, MORNING);
    expect(jobs(s)[0]!.building).toBe(middle.id);
    expect(stockOf(s, 'timber')).toBe(timber - 8);
    expect(stockOf(s, 'stone')).toBe(stone - 4);
    expect(stockOf(s, 'brick')).toBe(brick);
    ticksUntil(s, () => turned(f).length > 0, 12 * H);
    expect(middle.style).toBe('stone');
    expect(middle.era).toBeUndefined();
    expect(middle.restyled).toBe(true);
  });

  it('ends when every building stands in the style, and says so', () => {
    const f = townFixture();
    const s = f.state;
    turnEra(s);
    const store = findById(s.buildings, f.b.storehouses[0])!.rt!.store;
    store[g('brick')] = 200;
    store[g('glass')] = 60;
    // One cottage alone.
    paintDistrict(s, 1, [43, 48, 44, 49]);
    setStyle(s, 1, 'terrace', true);
    everyoneToWork(s);
    const first = eventsUntil(s, () => turned(f).length > 0, 12 * H);
    expect(first.some((e) => e.e === 'notify' && e.kind === 'restyled')).toBe(false);
    expect(row(s, 1).restyle).toBeDefined();
    const next = ticks(s, TICKS_PER_DAY);
    expect(row(s, 1).restyle).toBeUndefined();
    expect(row(s, 1).style).toBe('terrace');
    const note = next.find((e) => e.e === 'notify' && e.kind === 'restyled');
    expect(note && 'text' in note ? note.text : '').toContain('Brick Terrace');
  });

  it('turns a sandbox district at once, for nothing', () => {
    const s = flatWorld();
    const a = place(s, 'cottage', 50, 50);
    const b = place(s, 'cottage', 60, 50);
    paintDistrict(s, 1, [50, 50, 51, 51]);
    setStyle(s, 1, 'stone', true);
    const ctx = createTickCtx(s);
    s.time.desired = [1, 1, 1, 1];
    for (let i = 0; i < MORNING; i++) applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, ctx);
    expect(a.style).toBe('stone');
    expect(a.restyled).toBe(true);
    expect(b.style).toBeUndefined();
    expect(row(s, 1).restyle).toBeUndefined();
  });
});

describe('a paid restyle job', { timeout: 120_000 }, () => {
  /** A job opened and half worked. */
  function halfDone(): VillageFixture {
    const f = restyling();
    ticksUntil(f.state, () => (jobs(f.state)[0]?.work ?? 0) >= restyleWork() / 2, 8 * H);
    expect(jobs(f.state)).toHaveLength(1);
    return f;
  }

  it('saves and loads mid-job to the same hash, and a second seat reads the same job', () => {
    const f = halfDone();
    const a = f.state;
    const b = deserialize(serialize(a));
    expect(hashState(b)).toBe(hashState(a));
    expect(row(b, 1).restyle).toEqual(row(a, 1).restyle);
    expect(districtViews(b)).toEqual(districtViews(a));
    // Both play on: the job finishes on the same tick, on the same building.
    ticks(a, 6 * H);
    ticks(b, 6 * H);
    expect(hashState(b)).toBe(hashState(a));
    expect(turned(f)).toHaveLength(1);
    expect(b.buildings.filter((x) => x.restyled).map((x) => x.id)).toEqual(turned(f).map((x) => x.id));
  });

  it('keeps its progress when its builder is called away', () => {
    const f = halfDone();
    const s = f.state;
    const job = jobs(s)[0]!;
    const work = job.work;
    for (const r of s.residents) {
      if (r.activity.kind === 'task' && r.activity.taskId === -job.building) r.activity = { kind: 'home' };
    }
    expect(jobs(s)[0]!.work).toBe(work);
    // Another builder, or the same one, takes it up where it stood.
    everyoneToWork(s);
    ticksUntil(s, () => turned(f).length > 0, 8 * H);
    expect(turned(f)).toHaveLength(1);
  });

  it('waits, with what was done, while its building is a site again (moved by hand)', () => {
    const f = halfDone();
    const s = f.state;
    const job = { ...jobs(s)[0]! };
    const b = findById(s.buildings, job.building)!;
    // As build.move leaves it: standing where it is, to be raised again.
    b.stage = 'construction';
    ticks(s, TICKS_PER_DAY);
    expect(jobs(s).find((j) => j.building === job.building)?.work).toBe(job.work);
    b.stage = 'built';
    everyoneToWork(s);
    ticksUntil(s, () => b.restyled === true, 12 * H);
    expect(b.restyled).toBe(true);
  });

  it('goes on in the new style when the district is given another', () => {
    const f = halfDone();
    const s = f.state;
    const job = { ...jobs(s)[0]! };
    setStyle(s, 1, 'crescent', true);
    expect(row(s, 1).restyle!.style).toBe('crescent');
    // The command's own tick may add a builder's tick of work: the job and what was done stand.
    expect(jobs(s)).toHaveLength(1);
    expect(jobs(s)[0]!.building).toBe(job.building);
    expect(jobs(s)[0]!.work).toBeGreaterThanOrEqual(job.work);
    ticksUntil(s, () => turned(f).length > 0, 8 * H);
    expect(turned(f)[0]!.id).toBe(job.building);
    expect(turned(f)[0]!.style).toBe('crescent');
  });

  it('is dropped with what was paid when its building goes, the restyle is called off or the district is removed', () => {
    const gone = halfDone();
    const treasury = gone.state.economy.treasury;
    run(gone.state, { t: 'build.remove', ids: [jobs(gone.state)[0]!.building] });
    ticks(gone.state, TICKS_PER_DAY);
    // The job on the removed cottage is gone; the next building has its own, paid for itself.
    expect(jobs(gone.state).every((j) => !!findById(gone.state.buildings, j.building))).toBe(true);
    expect(gone.state.economy.treasury).toBeLessThanOrEqual(treasury);

    const off = halfDone();
    const before = off.state.economy.treasury;
    const brick = stockOf(off.state, 'brick');
    setStyle(off.state, 1, 'terrace');
    expect(row(off.state, 1).restyle).toBeUndefined();
    expect(off.state.economy.treasury).toBe(before);
    expect(stockOf(off.state, 'brick')).toBe(brick);
    ticks(off.state, 8 * H);
    expect(turned(off)).toEqual([]);

    const removed = halfDone();
    const money = removed.state.economy.treasury;
    run(removed.state, { t: 'district.remove', id: 1 });
    expect(removed.state.districts.list).toEqual([]);
    expect(removed.state.economy.treasury).toBe(money);
    ticks(removed.state, 8 * H);
    expect(turned(removed)).toEqual([]);
  });
});
