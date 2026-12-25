// What the Ledger is asked for: offered when the town is short of it, never when nothing can be done about
// it, done when somebody has, gone when it no longer matters.
import { content, TABLE } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { BuildingStatus, PENNIES_PER_COIN, Zone } from '../../src/constants';
import type { Agreement, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { FOOD_GOODS } from '../../src/state/zones';
import { charterAsks } from '../../src/systems/table/asks/charter';
import { contractAsks } from '../../src/systems/table/asks/contract';
import { dealAsks } from '../../src/systems/table/asks/deal';
import { idleAsks } from '../../src/systems/table/asks/idle';
import { landAsks } from '../../src/systems/table/asks/land';
import { larderAsks } from '../../src/systems/table/asks/larder';
import { notebookAsks } from '../../src/systems/table/asks/notebook';
import { purseAsks } from '../../src/systems/table/asks/purse';
import { surplusAsks } from '../../src/systems/table/asks/surplus';
import { workAsks } from '../../src/systems/table/asks/work';
import { worksAsks } from '../../src/systems/table/asks/works';
import { familyCover } from '../../src/systems/market/balances';
import { S } from '../helpers';
import { villageFixture } from '../fixtures/village';
import { asked, clock, does, lie, only, words } from './harness';

const G = (id: string): number => content.goodIndex.get(id)!;

/** Days of food in town, set by what one storehouse holds. */
function feed(w: WorldState, days: number): void {
  for (const b of w.buildings) for (const g of FOOD_GOODS) if (b.rt) b.rt.store[g] = b.rt.output[g] = 0;
  for (const h of w.households) for (const g of FOOD_GOODS) h.pantry[g] = 0;
  const store = w.buildings.find((b) => b.def === 'granary')!;
  // The day's cover is asked for a tick at a time: move on, so that nothing remembered answers.
  w.tick += 1;
  while (familyCover(w, 0) < days * 100) {
    store.rt!.store[G('bread')]! += 1;
    w.tick += 1;
  }
}

describe('the larder', () => {
  it('says nothing while there is enough, and says so louder the less there is', () => {
    const { state: w } = villageFixture();
    feed(w, 5);
    expect(asked(w, larderAsks)).toEqual([]);
    feed(w, 3);
    expect(only(w, larderAsks)).toMatchObject({
      key: 'larder:food',
      lane: 'ledger',
      weight: TABLE.weight.food[2],
    });
    feed(w, 1.5);
    expect(only(w, larderAsks).weight).toBeGreaterThanOrEqual(TABLE.urgent);
    feed(w, 0.5);
    const a = only(w, larderAsks);
    expect(a.key).toBe('larder:hunger');
    expect(a.weight).toBe(TABLE.weight.food[0]);
  });

  it('is done when a fishery is marked out, by whoever marked it, or a field zoned, or a store by a full door', () => {
    const { state: w } = villageFixture();
    feed(w, 1.5);
    const a = only(w, larderAsks);
    expect(a.ref).toEqual({ kind: 'tool', tool: 'building', variant: 'fishery' });
    lie(w, a);
    expect(larderAsks.look(w, a.key).standing).toBe('open');
    does(w, { t: 'build.place', def: 'fishery', x: 98, z: 60, rot: 1 }, 1);
    expect(larderAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });

    const field = villageFixture().state;
    feed(field, 1.5);
    lie(field, only(field, larderAsks));
    const tiles: [number, number][] = [];
    for (let x = 40; x < 46; x++) tiles.push([x, 60], [x, 61]);
    does(field, { t: 'zone.paint', zone: 'farms', tiles });
    // Whose doing it was is the command's to say.
    expect(larderAsks.look(field, 'larder:food')).toEqual({ standing: 'done' });
  });

  it('is done by nobody when the boats come in', () => {
    const { state: w } = villageFixture();
    feed(w, 1.5);
    lie(w, only(w, larderAsks));
    feed(w, 6);
    expect(larderAsks.look(w, 'larder:food')).toEqual({ standing: 'done', by: [] });
  });

  it('sends for the carrier when the carrier was told to stay away', () => {
    const { state: w } = villageFixture();
    w.carrier.families[0]!.rule = 'never';
    feed(w, 1.5);
    const a = only(w, larderAsks);
    expect(a.ref).toEqual({ kind: 'panel', panel: 'balances', page: 'food' });
    lie(w, a);
    does(w, { t: 'carrier.setRule', family: 'food', rule: 'always', sell: true });
    expect(larderAsks.look(w, a.key).standing).toBe('done');
  });

  it("counts the winter's store against the plan from midsummer to the first snow", () => {
    const { state: w } = villageFixture();
    feed(w, 5);
    const reserve = (): string[] => asked(w, larderAsks).filter((k) => k === 'larder:reserve');
    w.tick = clock(1, 1, 3, 6);
    expect(reserve()).toEqual([]);
    w.tick = clock(1, 1, 4, 6);
    const a = only(w, larderAsks, 'reserve');
    expect(a).toMatchObject({ value: 5, target: 8, weight: TABLE.weight.reserve[0] });
    w.tick = clock(1, 2, 5, 6);
    expect(only(w, larderAsks, 'reserve').weight).toBe(TABLE.weight.reserve[2]);
    lie(w, a);
    w.tick = clock(1, 3, 1, 6);
    expect(reserve()).toEqual([]);
    expect(larderAsks.look(w, 'larder:reserve').standing).toBe('gone');
  });

  it('counts the woodpile from autumn, and wakes for a cold home', () => {
    const { state: w } = villageFixture();
    feed(w, 20);
    const wood = (): string[] => asked(w, larderAsks).filter((k) => k !== 'larder:reserve');
    w.tick = clock(1, 1, 5, 6);
    expect(wood()).toEqual([]);
    w.tick = clock(1, 2, 2, 6);
    // The flat world has no woods: with no lodge to raise and a carrier already told to bring it, no ask.
    expect(wood()).toEqual([]);
    w.carrier.families[1]!.rule = 'never';
    expect(wood()).toEqual(['larder:fuel']);
    w.tick = clock(1, 3, 2, 6);
    w.households[0]!.warmth = { day: 0, coldHours: 12, coldDays: 0 } as never;
    const a = only(w, larderAsks, 'cold');
    expect(a.weight).toBeGreaterThanOrEqual(TABLE.urgent);
    expect(words(a)).toMatch(/^One home woke up cold|^There was frost on the inside of one window/);
    lie(w, a);
    w.households[0]!.warmth = null as never;
    expect(larderAsks.look(w, a.key).standing).toBe('done');
  });

  it('has the cart bring in winter what a lodge raised now would come too late for', () => {
    const { state: w } = villageFixture();
    feed(w, 20);
    w.tick = clock(1, 3, 2, 6);
    w.carrier.families[1]!.rule = 'essentials';
    const a = only(w, larderAsks, 'fuel');
    expect(a.weight).toBeGreaterThanOrEqual(TABLE.overWalk);
    expect(a.closes).toMatch(/Always/);
    lie(w, a);
    expect(larderAsks.look(w, a.key).standing).toBe('open');
    does(w, { t: 'carrier.setRule', family: 'fuel', rule: 'always', sell: false });
    expect(larderAsks.look(w, a.key)).toEqual({ standing: 'done' });
    // And with the pass closed there is no cart to put it on.
    w.carrier.families[1]!.rule = 'essentials';
    w.weather.events.push({ event: 'pass-closed', start: 0, end: w.tick + 1000 } as never);
    expect(asked(w, larderAsks).filter((k) => k === 'larder:fuel')).toEqual([]);
  });
});

describe('the purse', () => {
  it('speaks up in the red, louder past the credit line, and a pulled lever is the deed', () => {
    const { state: w } = villageFixture();
    w.loans.loans = [];
    w.economy.treasury = -20 * PENNIES_PER_COIN;
    expect(asked(w, purseAsks)).toEqual([]);
    w.economy.treasury = -100 * PENNIES_PER_COIN;
    const red = only(w, purseAsks);
    expect(red.weight).toBeLessThan(TABLE.weight.purse);
    expect(red.text).toMatch(/100 coins/);
    w.economy.treasury = -260 * PENNIES_PER_COIN;
    expect(only(w, purseAsks).weight).toBe(TABLE.weight.purse);
    lie(w, only(w, purseAsks));
    expect(purseAsks.look(w, 'purse:red').standing).toBe('open');
    does(w, { t: 'ledger.setTaxRate', percent: w.levers.taxRate + 5 });
    expect(purseAsks.look(w, 'purse:red')).toEqual({ standing: 'done' });
  });

  it('with money to spare, thinks of the bank and then of the wages', () => {
    const { state: w } = villageFixture();
    w.economy.treasury = 500 * PENNIES_PER_COIN;
    expect(w.loans.loans.length).toBeGreaterThan(0);
    const a = only(w, purseAsks);
    expect(a.key).toBe('purse:loan');
    lie(w, a);
    does(w, { t: 'loan.repay', id: w.loans.loans[0]!.id, coins: 10 });
    expect(purseAsks.look(w, a.key).standing).toBe('done');
    w.loans.loans = [];
    expect(asked(w, purseAsks)).toEqual([]);
    does(w, { t: 'ledger.setWageLevel', percent: 90 });
    const wages = only(w, purseAsks);
    expect(wages.key).toBe('purse:wages');
    lie(w, wages);
    does(w, { t: 'ledger.setWageLevel', percent: 100 });
    expect(purseAsks.look(w, wages.key).standing).toBe('done');
  });
});

describe('land', () => {
  function light(w: WorldState, i: number, code: string, want?: string): void {
    w.demand.bars = [0, 0, 0, 0];
    w.demand.lit = [false, false, false, false];
    w.demand.reasons = [[], [], [], []];
    w.demand.bars[i] = 60;
    w.demand.lit[i] = true;
    w.demand.reasons[i] = [{ code: code as never, ...(want !== undefined && { want }) }];
  }

  it('asks for what the longest lit bar wants, and only where a brush, a road or a store would mend it', () => {
    const { state: w } = villageFixture();
    expect(asked(w, landAsks)).toEqual([]);
    light(w, 0, 'needsLand');
    const a = only(w, landAsks);
    expect(a).toMatchObject({ key: 'land:homes', ref: { kind: 'tool', tool: 'zone', variant: 'homes-low' } });
    light(w, 0, 'quietEvenings');
    expect(asked(w, landAsks)).toEqual([]);
    light(w, 3, 'noRoad');
    expect(only(w, landAsks).text).toMatch(/Farmland/);
    light(w, 2, 'unsuitable', 'reach:windmill');
    expect(only(w, landAsks)).toMatchObject({
      ref: { variant: 'windmill' },
      closes: expect.stringMatching(/windmill/),
    });
    light(w, 2, 'unsuitable', 'pollinators');
    expect(asked(w, landAsks)).toEqual([]);
  });

  it('is done when a plot or two is zoned, or the bar goes quiet', () => {
    const { state: w } = villageFixture();
    light(w, 0, 'needsLand');
    lie(w, only(w, landAsks));
    expect(landAsks.look(w, 'land:homes').standing).toBe('open');
    for (let x = 40; x < 44; x++) w.map.zone[60 * S + x] = Zone.homesLow;
    expect(landAsks.look(w, 'land:homes').standing).toBe('done');
    w.table.lines = [];
    lie(w, only(w, landAsks));
    w.demand.lit[0] = false;
    expect(landAsks.look(w, 'land:homes').standing).toBe('done');
  });
});

describe('a building idle for want of something', () => {
  it('that has no road to its door is asked a path, and the path is the deed', () => {
    const { state: w, b } = villageFixture();
    expect(asked(w, idleAsks)).toEqual([]);
    const store = findById(w.buildings, b.storehouses[0])!;
    for (let x = 32; x <= 96; x++) w.map.road[50 * S + x] = 0;
    store.rt!.status |= BuildingStatus.noRoad;
    const a = only(w, idleAsks);
    expect(a).toMatchObject({ key: `idle:road.${store.id}`, about: 'roads' });
    lie(w, a);
    expect(idleAsks.look(w, a.key).standing).toBe('open');
    for (let x = 32; x <= 96; x++) w.map.road[50 * S + x] = 1;
    expect(idleAsks.look(w, a.key).standing).toBe('done');
  });

  it('that waits for goods nobody makes is asked the carrier, unless he was sent for already', () => {
    const { state: w, b } = villageFixture();
    const bakery = findById(w.buildings, b.bakery)!;
    bakery.rt!.input.fill(0);
    bakery.rt!.status |= BuildingStatus.missingInput;
    expect(asked(w, idleAsks)).toEqual([]);
    w.carrier.families[0]!.rule = 'never';
    const a = only(w, idleAsks);
    expect(a.ref).toEqual({ kind: 'panel', panel: 'balances', page: 'food' });
    expect(words(a)).toMatch(/grain/);
    lie(w, a);
    does(w, { t: 'carrier.setRule', family: 'food', rule: 'essentials', sell: true });
    expect(idleAsks.look(w, a.key).standing).toBe('done');
  });

  it('that somebody has paused is left alone, and one taken down is gone', () => {
    const { state: w, b } = villageFixture();
    const store = findById(w.buildings, b.storehouses[0])!;
    for (let x = 32; x <= 96; x++) w.map.road[50 * S + x] = 0;
    store.rt!.status |= BuildingStatus.noRoad;
    const a = only(w, idleAsks);
    store.rt!.paused = true;
    expect(asked(w, idleAsks)).toEqual([]);
    expect(idleAsks.look(w, a.key).standing).toBe('gone');
    expect(idleAsks.look(w, 'idle:road.99999').standing).toBe('gone');
  });
});

describe('trade contracts', () => {
  const contract = (over: Partial<Agreement>): Agreement => ({
    id: 1,
    neighbor: 'millhaven',
    good: G('timber'),
    amount: 24,
    price: 120,
    fee: 60,
    offeredDay: 0,
    deadline: 8,
    status: 'offered',
    delivered: 0,
    ...over,
  });

  it('on the table is a thing to answer, when the town could ever fill it', () => {
    const { state: w } = villageFixture();
    w.charter.rank = 'town';
    w.agreements.list = [contract({})];
    const a = only(w, contractAsks);
    expect(a.key).toBe('contract:offer.1');
    expect(a.text).toMatch(/Millhaven/);
    lie(w, a);
    does(w, { t: 'agreement.decline', id: 1 });
    expect(contractAsks.look(w, a.key).standing).toBe('done');
    w.agreements.list = [contract({ amount: 2000 })];
    expect(asked(w, contractAsks)).toEqual([]);
    w.agreements.list = [contract({ status: 'lapsed' })];
    expect(contractAsks.look(w, a.key).standing).toBe('gone');
  });

  it('that will fall short is a thing to load first, and is counted', () => {
    const { state: w } = villageFixture();
    const cloth = G('cloth');
    w.agreements.list = [
      contract({ status: 'accepted', good: cloth, amount: 20, delivered: 4, deadline: 2 }),
    ];
    const a = only(w, contractAsks);
    expect(a).toMatchObject({ key: 'contract:due.1', value: 4, target: 20 });
    lie(w, a);
    expect(contractAsks.look(w, a.key).standing).toBe('open');
    does(w, { t: 'carrier.setFirst', good: 'cloth', on: true });
    expect(contractAsks.look(w, a.key).standing).toBe('done');
    // A week off yet: nobody is hurried.
    w.agreements.list = [contract({ status: 'accepted', good: cloth, amount: 20, deadline: 9 })];
    expect(asked(w, contractAsks)).toEqual([]);
  });
});

describe("the rest of the Ledger's evening", () => {
  it('shakes on a deal in the first days of a season', () => {
    const { state: w } = villageFixture();
    expect(asked(w, dealAsks)).toEqual([]);
    w.carrier.offers = [
      { id: 'millhaven:food:buy', neighbor: 'millhaven', family: 'food', side: 'buy', percent: 110 },
    ];
    const a = only(w, dealAsks);
    lie(w, a);
    does(w, { t: 'season.setPlan', plan: { deal: 'millhaven:food:buy' } });
    expect(dealAsks.look(w, a.key).standing).toBe('done');
    w.seasonPlan.deal = null;
    w.tick = clock(0, 0, 5, 6);
    expect(asked(w, dealAsks)).toEqual([]);
  });

  it('sells what is over, when nobody has let the carrier', () => {
    const { state: w, b } = villageFixture();
    w.tick = clock(1, 0, 2, 6);
    for (const s of b.storehouses) findById(w.buildings, s)!.rt!.store[G('timber')] = 10;
    expect(asked(w, surplusAsks)).toEqual([]);
    findById(w.buildings, b.storehouses[0])!.rt!.store[G('timber')] = 400;
    const a = only(w, surplusAsks);
    expect(a.key).toBe('surplus:materials');
    lie(w, a);
    does(w, { t: 'carrier.setRule', family: 'materials', rule: 'essentials', sell: true });
    expect(surplusAsks.look(w, a.key).standing).toBe('done');
  });

  it('finds work for hands with none, over and above the jobs going begging', () => {
    const { state: w } = villageFixture();
    for (const r of w.residents) r.jobId = 0;
    const idle = w.residents.filter((r) => r.stage !== 'child' && r.stage !== 'elder').length;
    for (const b of w.buildings) if (b.rt) b.rt.workers = [];
    expect(idle).toBeGreaterThan(TABLE.idleHands);
    // Every one of them could have a job tomorrow: there are more jobs than people.
    const a = workAsks.asks(w);
    if (a.length > 0) expect(a[0]!.text).toMatch(/hands|nothing to do/);
    w.buildings = w.buildings.filter((b) => b.def === 'cottage' || b.def === 'house');
    const one = only(w, workAsks);
    lie(w, one);
    does(w, {
      t: 'zone.paint',
      zone: 'crafts',
      tiles: [
        [40, 60],
        [41, 60],
        [42, 60],
        [40, 61],
        [41, 61],
        [42, 61],
      ],
    });
    expect(workAsks.look(w, one.key).standing).toBe('done');
  });

  it('raises what the notebook wants, and what the notebook has worked out', () => {
    const { state: w } = villageFixture();
    // No stone in this valley, so no quarry is asked for; the woods are missing too.
    expect(asked(w, notebookAsks)).toEqual([]);
    for (let z = 60; z < 64; z++) for (let x = 70; x < 74; x++) w.map.deposit[z * S + x] = 1;
    const a = only(w, notebookAsks);
    expect(a.key).toBe('notebook:brick-kiln');
    lie(w, a);
    does(w, { t: 'build.place', def: 'quarry', x: 70, z: 60, rot: 0 });
    expect(notebookAsks.look(w, a.key).standing).toBe('done');

    w.economy.yesterday.produced[G('grain')] = 12;
    w.buildings = w.buildings.filter((b) => b.def !== 'windmill');
    // The mill is the Ledger's, one work at a time; the tower beside it is for the two of them.
    expect(worksAsks.asks(w).map((a) => [a.key, a.lane])).toEqual([
      ['works:windmill', 'ledger'],
      ['works:bell-tower', 'both'],
    ]);
    expect(worksAsks.look(w, 'works:sawmill').standing).toBe('open');
  });

  it('asks the two of them for a bell tower, and never twice', () => {
    const { state: w } = villageFixture();
    // A peaceful valley has no other reason to build one, and its bells are something two people ring in.
    const a = only(w, worksAsks);
    expect(a).toMatchObject({ key: 'works:bell-tower', lane: 'both' });
    lie(w, a);
    expect(worksAsks.look(w, a.key).standing).toBe('open');
    does(w, { t: 'build.place', def: 'bell-tower', x: 60, z: 60, rot: 0 });
    expect(worksAsks.look(w, a.key).standing).toBe('done');
    expect(asked(w, worksAsks)).toEqual([]);
  });

  it('takes the Charter a step on, and never by what only the calendar brings', () => {
    const { state: w } = villageFixture();
    w.charter.charter = 'town';
    const goals = content.charterById.get('town')!.goals;
    w.charter.progress = goals.map((g) => g.target);
    const at = goals.findIndex((g) => g.id === 'wares');
    w.charter.progress[at] = 1;
    const a = only(w, charterAsks);
    expect(a).toMatchObject({ key: 'charter:town.wares', lane: 'ledger', value: 1, target: 2 });
    lie(w, a);
    expect(charterAsks.look(w, a.key).standing).toBe('open');
    w.charter.progress[at] = 2;
    expect(charterAsks.look(w, a.key).standing).toBe('done');
    w.charter.progress[at] = 2;
    const master = goals.findIndex((g) => g.id === 'master');
    w.charter.progress[master] = 0;
    expect(asked(w, charterAsks)).toEqual([]);
  });
});
