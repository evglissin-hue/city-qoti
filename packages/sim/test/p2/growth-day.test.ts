// P9C (the owner's playtest of 2026-12-09): growth starts sites by day. The night's pass at 01:00
// retools, grows fields and starts sites as before; day passes on each hour from 09:00 to 16:00 only
// start sites, and every one they start is borrowed from the coming night's allowance, so a day and
// the night after it never start more than the night alone would. P2 (the R1 playtest): a kind the
// town wants that does not start says why (docs/spec/13-ledger.md, Zoning and growth).
import { content } from '@qoti/content';
import { describe, expect, it, vi } from 'vitest';
import {
  DEMAND_KINDS,
  GROWTH_DAY_HOURS,
  GROWTH_NIGHT_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  Zone,
} from '../../src/constants';
import type { Building, DemandKind, DemandReason, DemandReasonCode, WorldState } from '../../src/contracts';
import { remove } from '../../src/commands/build';
import { clear } from '../../src/commands/zone';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { insertBuilding } from '../../src/state/place';
import { familyIndex } from '../../src/state/zones';
import { dailyOffset, dayIndex, hourOf } from '../../src/systems/economy/time';
import {
  allowanceNight,
  buildersIdle,
  growth,
  GROWTH_MAX_SITES,
  GROWTH_PER_DAY,
  growthDemand,
  growthPass,
  nextGrowthHour,
  refreshDemand,
} from '../../src/systems/growth';
import { HOME_ZONES } from '../../src/systems/growth/bars';
import { defsOf } from '../../src/systems/growth/defs';
import { SiteCache, siteMeets, unmetWant } from '../../src/systems/growth/site';
import { createTickCtx, runTick } from '../../src/turn';
import { demandView, demandWhy } from '../../src/view/demand';
import { villageFixture } from '../fixtures/village';
import { lotsIn, paintZone, zoneNow } from '../growth/helpers';
import { S } from '../helpers';

// The day passes ship switched off (GROWTH_BY_DAY in constants.ts says why). These tests run them
// switched on, as a tuning round would; growth-nightly.test.ts covers the game as it ships.
vi.mock('../../src/constants', (original) =>
  original<Record<string, unknown>>().then((actual) => ({ ...actual, GROWTH_BY_DAY: true })),
);

// A pass reads the town (readNight) by looking up the buildings' defs first: counting those calls
// tells a day pass that returned early from one that read the town.
vi.mock('../../src/systems/growth/defs', async (original) => {
  const actual = await original<typeof import('../../src/systems/growth/defs')>();
  return { ...actual, defsOf: vi.fn(actual.defsOf) };
});
const reads = (): number => vi.mocked(defsOf).mock.calls.length;

const good = (id: string) => content.goodIndex.get(id)!;

/** The tick of `hour`:00 on calendar day `day` (day 1 or later). */
function at(day: number, hour: number): number {
  return day * TICKS_PER_DAY + dailyOffset(hour) - (hour < 6 ? TICKS_PER_DAY : 0);
}

function grown(state: WorldState): Building[] {
  return state.buildings.filter((b) => b.lot && b.stage === 'construction');
}

function bar(state: WorldState, kind: DemandKind) {
  return demandView(state).bars[DEMAND_KINDS.indexOf(kind)]!;
}

function last(state: WorldState, kind: DemandKind): DemandReason | undefined {
  return bar(state, kind).reasons.at(-1);
}

/** A built Forester's Lodge nobody works at yet: two open jobs, so homes are wanted. */
function openWork(state: WorldState, x: number, z: number): void {
  insertBuilding(state, null, content.buildingById.get('foresters-lodge')!, x, z, 0, 0, { site: false });
}

/** Homes zoned along street B in reach of the east storehouse: seven lots porters can supply. */
function homesInReach(state: WorldState): void {
  paintZone(state, 'homes-low', [66, 71, 80, 72]);
  zoneNow(state);
  expect(lotsIn(state, [66, 71, 80, 72]).length).toBeGreaterThanOrEqual(3);
}

/** Empties every store and buffer of a good. */
function drain(state: WorldState, id: string): void {
  for (const b of state.buildings) {
    if (!b.rt) continue;
    b.rt.store[good(id)] = 0;
    b.rt.output[good(id)] = 0;
  }
}

/** Every site under construction finished on the spot: the builders are idle again. */
function finish(state: WorldState): void {
  for (const b of state.buildings) {
    if (b.stage !== 'construction') continue;
    b.stage = 'built';
    b.rt!.construction = null;
  }
}

/** Every grown site taken away, as build.remove does it: its lot and tiles are free again. */
function takeAway(state: WorldState): void {
  const ids = grown(state).map((b) => b.id);
  if (ids.length > 0) remove.apply(state, 0, { t: 'build.remove', ids }, createTickCtx(state));
}

/** The fixture with its one grown cottage taken away (it would count as a home waiting). */
function withoutCottage(): WorldState {
  const { state: s } = villageFixture();
  const cottage = s.buildings.find((b) => b.lot)!;
  findById(s.lots, cottage.lot!)!.buildingId = 0;
  s.buildings.splice(s.buildings.indexOf(cottage), 1);
  return s;
}

/** Runs the growth system on its schedule from the state's tick to `end`, one hour at a time. */
function runGrowth(state: WorldState, end: number, each?: (hour: number) => void): void {
  for (state.tick = Math.ceil(state.tick / TICKS_PER_HOUR) * TICKS_PER_HOUR; state.tick < end;) {
    if (state.tick % growth.every! === growth.offset) growth.tick(state, createTickCtx(state));
    each?.(hourOf(state.tick));
    state.tick += TICKS_PER_HOUR;
  }
}

describe('growth by night and by day', () => {
  it('runs the night pass at 01:00, day passes from 09:00 to 16:00, and reads the town at no other hour', () => {
    expect(GROWTH_NIGHT_HOUR).toBe(1);
    expect(GROWTH_DAY_HOURS).toEqual([9, 16]);
    expect(growth.every).toBe(TICKS_PER_HOUR);
    const s = withoutCottage();
    homesInReach(s);
    openWork(s, 88, 46);
    // From 02:00 on day 1 to 01:00 on day 2, the hours whose pass read the town. Builders finish at
    // once, so every pass has room and the allowance is the only limit.
    const counted: number[] = [];
    s.tick = at(1, 2);
    for (let h = 0; h < 24; h++) {
      const before = reads();
      if (s.tick % growth.every! === growth.offset) growth.tick(s, createTickCtx(s));
      if (reads() > before) counted.push(hourOf(s.tick));
      finish(s);
      s.tick += TICKS_PER_HOUR;
    }
    // The 09:00 pass spends the allowance; the day's other passes return unread; the night reads (it retools).
    expect(counted).toEqual([9, GROWTH_NIGHT_HOUR]);
  });

  it('starts by day what was zoned that morning, before the builders go home', () => {
    const s = withoutCottage();
    // The fixture's own free homes lots go, so the only land for homes is what the morning zones.
    const tiles: [number, number][] = [];
    for (let z = 71; z <= 73; z++) for (let x = 40; x <= 61; x++) tiles.push([x, z]);
    clear.apply(s, 0, { t: 'zone.clear', tiles }, createTickCtx(s));
    expect(s.lots.some((l) => !l.buildingId && l.kind !== 'garden' && HOME_ZONES.includes(l.zone))).toBe(
      false,
    );
    // 09:00: nothing under construction (the builders are idle), timber in the stores, work for the
    // folk who would come, and homes zoned in reach of a storehouse.
    finish(s);
    s.tick = at(1, 9);
    for (const b of s.buildings)
      if (b.def === 'storehouse' && b.rt) b.rt.store[good('timber')] = (b.rt.store[good('timber')] ?? 0) + 60;
    for (const [x, z] of [
      [88, 46],
      [92, 46],
      [88, 42],
      [92, 42],
      [84, 42],
      [84, 38],
      [88, 38],
      [92, 38],
    ] as const)
      openWork(s, x, z);
    expect(grown(s)).toHaveLength(0);
    expect(growthDemand(s).homes).toBeGreaterThan(0);
    // The zone command's turn runs the 09:00 ticks (the zoning pass cuts the lots), then the day goes on.
    paintZone(s, 'homes-low', [66, 71, 80, 72]);
    let startedAt = -1;
    while (s.tick < at(1, 18)) {
      runTick(s, createTickCtx(s));
      if (startedAt < 0 && lotsIn(s, [66, 71, 80, 72]).some((l) => l.buildingId)) startedAt = hourOf(s.tick);
    }
    // A home went up on the morning's land within the hour of its first lots, and the builders had
    // it standing (or well on its way) before they went home.
    expect(startedAt).toBeGreaterThanOrEqual(GROWTH_DAY_HOURS[0]);
    expect(startedAt).toBeLessThan(12);
    const homes = lotsIn(s, [66, 71, 80, 72])
      .filter((l) => l.buildingId)
      .map((l) => findById(s.buildings, l.buildingId)!);
    expect(homes.length).toBeGreaterThan(0);
    expect(homes.every((b) => content.buildingById.get(b.def)?.housing)).toBe(true);
    expect(homes.some((b) => b.stage === 'built' || (b.rt?.construction?.workDone ?? 0) > 0)).toBe(true);
  });

  it('borrows from the coming night: two starts by day leave none for the night', () => {
    const s = withoutCottage();
    homesInReach(s);
    openWork(s, 88, 46);
    openWork(s, 92, 46);
    expect(growthDemand(s).homes).toBeGreaterThanOrEqual(3);
    s.tick = at(1, 9);
    expect(growthPass(s, createTickCtx(s), true)).toBe(GROWTH_PER_DAY);
    expect(s.demand.starts).toEqual({ day: 2, n: GROWTH_PER_DAY });
    expect(allowanceNight(at(2, 1))).toBe(2);
    finish(s);
    // The next day passes and the night start nothing more, though homes are wanted and lots wait.
    s.tick = at(1, 10);
    expect(growthPass(s, createTickCtx(s), true)).toBe(0);
    s.tick = at(2, 1);
    expect(growthDemand(s).homes).toBeGreaterThan(0);
    expect(growthPass(s, createTickCtx(s))).toBe(0);
    expect(s.demand.starts).toEqual({ day: 2, n: GROWTH_PER_DAY });
    // The morning after borrows from the next night.
    s.tick = at(2, 9);
    expect(growthPass(s, createTickCtx(s), true)).toBeGreaterThan(0);
    expect(s.demand.starts.day).toBe(3);
  });

  it('never starts more over ten days than the night alone would have', () => {
    const s = withoutCottage();
    homesInReach(s);
    for (const [x, z] of [
      [88, 46],
      [92, 46],
      [88, 42],
    ] as const) {
      openWork(s, x, z);
    }
    for (const b of s.buildings)
      if (b.def === 'storehouse' && b.rt)
        b.rt.store[good('timber')] = (b.rt.store[good('timber')] ?? 0) + 500;
    const byNight = new Map<number, number>();
    const byHour = new Map<number, number>();
    let seen = new Set(s.buildings.map((b) => b.id));
    s.tick = at(1, 2);
    runGrowth(s, at(11, 2), (h) => {
      for (const b of s.buildings) {
        if (seen.has(b.id) || !b.lot) continue;
        const n = allowanceNight(s.tick);
        byNight.set(n, (byNight.get(n) ?? 0) + 1);
        byHour.set(h, (byHour.get(h) ?? 0) + 1);
      }
      seen = new Set(s.buildings.map((b) => b.id));
      // Every other hour the sites are done and taken away, so land and builders never run out and
      // only the allowance holds growth back.
      if (h % 2 === 0) takeAway(s);
    });
    expect(byNight.size).toBe(10);
    for (const [, n] of byNight) expect(n).toBeLessThanOrEqual(GROWTH_PER_DAY);
    const total = [...byNight.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(10 * GROWTH_PER_DAY);
    expect(total).toBeGreaterThanOrEqual(10);
    // Most of them started by day.
    const byDay = [...byHour].filter(([h]) => h !== GROWTH_NIGHT_HOUR).reduce((a, [, n]) => a + n, 0);
    expect(byDay).toBeGreaterThan(total / 2);
  });

  it('returns before it reads the town when the day pass could start nothing', () => {
    const s = withoutCottage();
    homesInReach(s);
    openWork(s, 88, 46);
    s.tick = at(1, 11);
    // The allowance is spent.
    s.demand.starts = { day: allowanceNight(s.tick), n: GROWTH_PER_DAY };
    let before = reads();
    expect(growthPass(s, createTickCtx(s), true)).toBe(0);
    expect(reads()).toBe(before);
    // The most grown sites at once are going up.
    s.demand.starts = { day: -1, n: 0 };
    const lots = lotsIn(s, [66, 71, 80, 72]);
    for (const l of lots.slice(0, GROWTH_MAX_SITES)) {
      const b = insertBuilding(s, null, content.buildingById.get('cottage')!, l.x, l.z, l.rot, 0, {
        site: true,
      });
      b.lot = l.id;
      l.buildingId = b.id;
    }
    expect(grown(s)).toHaveLength(GROWTH_MAX_SITES);
    before = reads();
    expect(growthPass(s, createTickCtx(s), true)).toBe(0);
    expect(reads()).toBe(before);
    // No free lot anywhere.
    takeAway(s);
    for (const l of s.lots) if (!l.buildingId) l.buildingId = 1;
    before = reads();
    expect(growthPass(s, createTickCtx(s), true)).toBe(0);
    expect(reads()).toBe(before);
    // The night's pass always reads: it retools and grows fields.
    s.tick = at(2, 1);
    s.demand.starts = { day: allowanceNight(s.tick), n: GROWTH_PER_DAY };
    before = reads();
    growthPass(s, createTickCtx(s));
    expect(reads()).toBeGreaterThan(before);
  });

  it('waits by day while every builder has a site, and says the night instead', () => {
    const s = withoutCottage();
    homesInReach(s);
    openWork(s, 88, 46);
    finish(s);
    expect(buildersIdle(s)).toBe(true);
    // Sites placed by hand, until the builders have their hands full.
    const placed: Building[] = [];
    for (let k = 0; buildersIdle(s); k++) {
      expect(k).toBeLessThan(20);
      placed.push(
        insertBuilding(s, null, content.buildingById.get('cottage')!, 60 + 3 * k, 30, 0, 0, { site: true }),
      );
    }
    s.tick = at(1, 10);
    const before = reads();
    expect(growthPass(s, createTickCtx(s), true)).toBe(0);
    expect(reads()).toBe(before);
    expect(nextGrowthHour(s)).toBe(GROWTH_NIGHT_HOUR);
    refreshDemand(s, null);
    expect(bar(s, 'homes').why.at(-1)).toBe('A lot is free and waiting. Building starts at 1:00.');
    // One finishes: a builder is free, and the next hour's pass starts on the waiting land.
    placed[0]!.stage = 'built';
    placed[0]!.rt!.construction = null;
    expect(buildersIdle(s)).toBe(true);
    expect(nextGrowthHour(s)).toBe(11);
    s.tick = at(1, 11);
    expect(growthPass(s, createTickCtx(s), true)).toBeGreaterThan(0);
  });

  it('says truly when a waiting lot may start', () => {
    const s = withoutCottage();
    homesInReach(s);
    openWork(s, 88, 46);
    s.tick = at(1, 8) + TICKS_PER_HOUR / 2;
    refreshDemand(s, null);
    expect(nextGrowthHour(s)).toBe(9);
    expect(last(s, 'homes')).toEqual({ code: 'lotWaiting', value: 9 });
    expect(bar(s, 'homes').why.at(-1)).toBe('A lot is free and waiting. Building starts at 9:00.');
    s.tick = at(1, 12) + 1;
    expect(nextGrowthHour(s)).toBe(13);
    s.tick = at(1, 16) + 1;
    expect(nextGrowthHour(s)).toBe(GROWTH_NIGHT_HOUR);
    s.tick = at(2, 0);
    expect(nextGrowthHour(s)).toBe(GROWTH_NIGHT_HOUR);
    // The day borrowed the night's whole allowance: the next start is the morning after.
    s.tick = at(1, 12) + 1;
    s.demand.starts = { day: allowanceNight(s.tick), n: GROWTH_PER_DAY };
    expect(nextGrowthHour(s)).toBe(GROWTH_DAY_HOURS[0]);
    s.tick = at(2, 0);
    expect(nextGrowthHour(s)).toBe(GROWTH_DAY_HOURS[0]);
    // After the night's own pass, the next is the morning's.
    s.tick = at(2, 1);
    s.demand.starts = { day: allowanceNight(s.tick), n: 1 };
    expect(nextGrowthHour(s)).toBe(GROWTH_DAY_HOURS[0]);
    expect(dayIndex(at(2, 1))).toBe(2);
  });

  it('leaves retooling to the night: a business counts its days once', () => {
    const { state: s } = villageFixture();
    const days = () => s.buildings.filter((b) => b.trade).map((b) => ({ ...b.counters }));
    const was = days();
    s.tick = at(1, 13);
    growthPass(s, createTickCtx(s), true);
    expect(days()).toEqual(was);
  });

  it('plays the same day twice: a seed and its commands give one hash', () => {
    const play = (): string => {
      const { state: s } = villageFixture();
      s.tick = at(1, 7);
      openWork(s, 88, 46);
      for (const b of s.buildings)
        if (b.def === 'storehouse' && b.rt)
          b.rt.store[good('timber')] = (b.rt.store[good('timber')] ?? 0) + 60;
      while (s.tick < at(1, 18)) {
        if (s.tick === at(1, 9)) paintZone(s, 'homes-low', [66, 71, 80, 72]);
        runTick(s, createTickCtx(s));
      }
      expect(grown(s).length).toBeGreaterThan(0);
      return hashState(s);
    };
    expect(play()).toBe(play());
  });
});

describe('a wanted kind that does not start says why', () => {
  it('materials: the stores are short and the carrier may not buy', () => {
    const { state: s } = villageFixture();
    homesInReach(s);
    openWork(s, 88, 46);
    drain(s, 'timber');
    s.carrier.families[familyIndex('materials')]!.rule = 'never';
    s.tick = at(1, 1);
    expect(growthPass(s, createTickCtx(s))).toBe(0);
    expect(bar(s, 'homes').lit).toBe(false);
    expect(last(s, 'homes')).toEqual({ code: 'materials', good: 'timber' });
    expect(bar(s, 'homes').why.at(-1)).toBe(
      'A lot is free, but the stores are too short of timber to start on it.',
    );
    // Zoning more in the morning reads the bars again: the hold the pass found still stands.
    s.tick = at(1, 9);
    refreshDemand(s, null);
    expect(last(s, 'homes')).toEqual({ code: 'materials', good: 'timber' });
    // Timber in, and the midday pass starts on it.
    for (const b of s.buildings) if (b.def === 'storehouse' && b.rt) b.rt.store[good('timber')] = 200;
    s.tick = at(1, 13);
    expect(growthPass(s, createTickCtx(s), true)).toBeGreaterThan(0);
    expect(last(s, 'homes')?.code).not.toBe('materials');
  });

  it('sitesBusy: the most grown sites at once are going up', () => {
    const f = villageFixture();
    const s = f.state;
    // The fixture's one grown cottage stands empty and would count as a home waiting: take it away.
    const cottage = s.buildings.find((b) => b.lot)!;
    findById(s.lots, cottage.lot!)!.buildingId = 0;
    s.buildings.splice(s.buildings.indexOf(cottage), 1);
    homesInReach(s);
    for (const [x, z] of [
      [88, 46],
      [92, 46],
      [88, 42],
    ] as const) {
      openWork(s, x, z);
    }
    s.tick = at(1, 1);
    growthPass(s, createTickCtx(s));
    s.tick = at(2, 1);
    growthPass(s, createTickCtx(s));
    expect(grown(s).length).toBe(GROWTH_MAX_SITES);
    expect(growthDemand(s).homes).toBeGreaterThan(0);
    s.tick = at(3, 1);
    expect(growthPass(s, createTickCtx(s))).toBe(0);
    expect(bar(s, 'homes').lit).toBe(false);
    expect(last(s, 'homes')).toEqual({ code: 'sitesBusy', value: GROWTH_MAX_SITES });
  });

  it('outOfReach: free lots lie beyond every storehouse, and the bar asks', () => {
    const { state: s } = villageFixture();
    // The fixture's shop lots by the stalls are past both storehouses' porters.
    s.tick = at(1, 1);
    growthPass(s, createTickCtx(s));
    expect(bar(s, 'shops').value).toBeGreaterThan(0);
    expect(bar(s, 'shops').lit).toBe(true);
    expect(last(s, 'shops')).toEqual({ code: 'outOfReach' });
  });

  it('noRoad: land zoned in the open, with no street to cut it into lots', () => {
    const { state: s } = villageFixture();
    const crafts = content.zoneById.get('crafts')!.layerValue;
    paintZone(s, 'crafts', [80, 40, 90, 45]);
    zoneNow(s);
    expect(s.lots.some((l) => l.zone === crafts)).toBe(false);
    s.tick = at(1, 1);
    growthPass(s, createTickCtx(s));
    expect(bar(s, 'workshops').value).toBeGreaterThan(0);
    expect(bar(s, 'workshops').lit).toBe(true);
    expect(last(s, 'workshops')).toEqual({ code: 'noRoad' });
  });

  it('needsLand: nothing is zoned for it at all', () => {
    const { state: s } = villageFixture();
    s.tick = at(1, 1);
    growthPass(s, createTickCtx(s));
    expect(bar(s, 'workshops').lit).toBe(true);
    expect(last(s, 'workshops')).toEqual({ code: 'needsLand' });
  });

  it('unsuitable: farm lots with no Farmland behind them for a grain farm that is wanted', () => {
    const f = villageFixture();
    const s = f.state;
    // A strip of Farmland one lot deep on lane A, in reach of the east storehouse, on soil a grain
    // farm can use (15) and the dairy, the orchard and the sheep run cannot (30 and 40).
    for (let z = 51; z <= 53; z++) for (let x = 83; x <= 95; x++) s.map.fertility[z * S + x] = 20;
    paintZone(s, 'farms', [83, 51, 95, 53]);
    zoneNow(s);
    const lots = s.lots.filter((l) => l.zone === Zone.farms);
    expect(lots.length).toBeGreaterThan(0);
    const grain = content.tradeById.get('grain-farm')!;
    const cache = new SiteCache(s);
    for (const l of lots) {
      expect(unmetWant(cache, l, grain)).toBe('fields');
      expect(siteMeets(cache, l, grain)).toBe(false);
    }
    // Larders full and nothing else asked of the market, but the carrier keeps bringing grain: only a
    // grain farm is wanted.
    s.market.demand.fill(0);
    s.economy.yesterday.consumed.fill(0);
    findById(s.buildings, f.b.storehouses[0])!.rt!.store[good('vegetables')] = 600;
    s.carrier.bought[s.carrier.bought.length - 1]![good('grain')] = s.residents.length;
    s.tick = at(1, 1);
    growthPass(s, createTickCtx(s));
    expect(grown(s).some((b) => findById(s.lots, b.lot!)!.zone === Zone.farms)).toBe(false);
    const why = last(s, 'farmland');
    expect(why).toEqual({ code: 'unsuitable', good: 'grain', want: 'fields' });
    expect(bar(s, 'farmland').lit).toBe(true);
    expect(bar(s, 'farmland').why.at(-1)).toBe(
      'Lots are free, but none has open Farmland behind it for fields. Zone Farmland deeper.',
    );
  });

  it('unmetWant agrees with siteMeets on every trade and lot', () => {
    const { state: s } = villageFixture();
    paintZone(s, 'crafts', [83, 51, 95, 53]);
    zoneNow(s);
    const cache = new SiteCache(s);
    for (const l of s.lots) {
      for (const t of content.trades) {
        expect(unmetWant(cache, l, t) === null, `${t.id} on lot ${l.id}`).toBe(siteMeets(cache, l, t));
      }
    }
  });
});

describe("the bars' words", () => {
  it('has a sentence for every reason code', () => {
    const all: Record<DemandReasonCode, DemandReason> = {
      newcomers: { code: 'newcomers', value: 2 },
      noOutlet: { code: 'noOutlet', value: 6 },
      crowded: { code: 'crowded' },
      short: { code: 'short', good: 'cloth', from: 'wool' },
      firstMaker: { code: 'firstMaker', good: 'bread', from: 'grain' },
      foodCover: { code: 'foodCover', value: 203 },
      imported: { code: 'imported', good: 'grain' },
      needsLand: { code: 'needsLand' },
      lotWaiting: { code: 'lotWaiting', value: 9 },
      marketStall: { code: 'marketStall' },
      hands: { code: 'hands' },
      noRoad: { code: 'noRoad' },
      outOfReach: { code: 'outOfReach' },
      unsuitable: { code: 'unsuitable', good: 'bread', want: 'reach:windmill' },
      materials: { code: 'materials', good: 'timber' },
      sitesBusy: { code: 'sitesBusy', value: 3 },
      unservedPlaces: { code: 'unservedPlaces', value: 2 },
      quietEvenings: { code: 'quietEvenings', value: 12 },
    };
    const codes: DemandReasonCode[] = [
      'newcomers',
      'noOutlet',
      'crowded',
      'short',
      'firstMaker',
      'foodCover',
      'imported',
      'needsLand',
      'lotWaiting',
      'marketStall',
      'hands',
      'noRoad',
      'outOfReach',
      'unsuitable',
      'materials',
      'sitesBusy',
      'unservedPlaces',
      'quietEvenings',
    ];
    for (const code of codes) {
      const r = all[code];
      const words = demandWhy(r);
      expect(words.length, r.code).toBeGreaterThan(12);
      expect(words.endsWith('.'), words).toBe(true);
      expect(words.includes('—'), words).toBe(false);
      expect(words.includes('undefined'), words).toBe(false);
    }
    expect(demandWhy(all.lotWaiting)).toBe('A lot is free and waiting. Building starts at 9:00.');
    expect(demandWhy(all.unsuitable)).toBe(
      'Lots are free, but none is in reach of a Windmill with room to spare.',
    );
    expect(demandWhy({ code: 'sitesBusy', value: 1 })).toBe(
      'One is going up already. The next starts when it is done.',
    );
    for (const want of ['households', 'fields', 'fertility', 'pollinators', 'reach:sawmill', undefined]) {
      const words = demandWhy({ code: 'unsuitable', good: 'honey', ...(want && { want }) });
      expect(words.startsWith('Lots are free, but'), words).toBe(true);
    }
  });
});
