// The first days guide (reworked in P8 as two task lists): each task's goal passes on one
// fixture and fails on another; the system ticks every open task whose goal holds, in any order,
// leaves the together task off the lists for a lone seat, closes on GUIDE_LAST_DAY, writes its
// Chronicle line without taking an id, and never moves money or goods. Hiding is per seat.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/conditions';
import {
  GUIDE_LAST_DAY,
  LEAN_IDS,
  LEDGER_CATEGORIES,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '../../src/constants';
import type { Building, LeanId, WorldState } from '../../src/contracts';
import { Road, Water } from '../../src/map/layers';
import { createValley, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { startGuide } from '../../src/state/seasons';
import { worldIndex } from '../../src/state/worldIndex';
import { emptyCounters } from '../../src/state/zones';
import { onFoundingPath } from '../../src/systems/economy/start';
import { advanceGuide, guide, GUIDE_EVERY, guideFinished, stepDone } from '../../src/systems/guide';
import { plantedDeed, takeBack } from '../../src/systems/wilds/deeds';
import { recount } from '../../src/systems/guide/counts';
import { runningBalance } from '../../src/systems/guide/goals';
import { applyTurn, createTickCtx } from '../../src/turn';
import { canPaintRoad } from '../../src/rules/road';
import { buildView } from '../../src/view';
import { guideView } from '../../src/view/seasons';
import { hamletFixture } from '../fixtures/hamlet';
import { addDecorAt, placeFree } from '../fixtures/seasonsPlace';
import { rejection, run, S } from '../helpers';

const steps = content.guide.steps;
const at = (id: string) => steps.findIndex((s) => s.id === id);
/** The tasks of an ordinary valley (the fixture is one), in the content's order. */
const lists = content.guide.lists!;
const mine = steps.filter((s) => lists.ordinary!.includes(s.id));
const cat = (id: string) => LEDGER_CATEGORIES.findIndex((c) => c.id === id);

/** A market-garden farmstead (3x3), a farm on Farmland. */
function marketGarden(s: WorldState, x: number, z: number): Building {
  const b = placeFree(s, 'farmstead', x, z);
  b.trade = 'market-garden';
  b.keeperId = 0;
  b.counters = emptyCounters();
  return b;
}

/** A home grown on a lot (lot ids are only read as truthy by the guide). */
function homeOnLot(s: WorldState, x: number, z: number): Building {
  const b = placeFree(s, 'cottage', x, z);
  b.lot = 900 + x;
  return b;
}

/** Farmland zoned on rich soil, a 3x3 patch at (x, z). */
function richFarmland(s: WorldState, x: number, z: number): void {
  const farms = content.zoneById.get('farms')!.layerValue;
  for (let dz = 0; dz < 3; dz++)
    for (let dx = 0; dx < 3; dx++) {
      s.map.zone[(z + dz) * S + x + dx] = farms;
      s.map.fertility[(z + dz) * S + x + dx] = 80;
    }
}

/** `n` tiles of footpath in a row from (x, z), going east. */
function footpath(s: WorldState, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) s.map.road[z * S + x + i] = Road.path;
}

/** A pond of `n` tiles in a row from (x, z), going east. */
function pond(s: WorldState, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) s.map.water[z * S + x + i] = Water.pond;
}

/** A decor piece at the middle of a tile. */
function piece(s: WorldState, def: string, x: number, z: number): void {
  addDecorAt(s, def, x + 0.5, z + 0.5);
}

/** Plenty of Food in the first store: three days and more for everyone. */
function stockFood(s: WorldState): void {
  const store = s.buildings.find(
    (b) => b.rt && content.buildingById.get(b.def)?.tags?.includes('storehouse'),
  )!;
  const fish = content.goodIndex.get('fish')!;
  store.rt!.store[fish] = (store.rt!.store[fish] ?? 0) + 10 * s.residents.length;
}

/** The hamlet fixture with the guide open (two seats, standard, at 06:00 on day 1). */
function town() {
  const f = hamletFixture();
  f.state.guide = startGuide(true);
  return f;
}

/**
 * The first family has asked for something, has had it, and has been out at it of an evening. (A tree, which stands in
 * for none of the surveyor's own tasks in an ordinary valley: first-asks.test.ts has what a bench does.)
 */
function askedAndHad(s: WorldState): void {
  const r = s.residents[0]!;
  s.guide.asks = [
    {
      lens: 'hearth',
      wish: 'tree-by-my-window',
      wishId: 0,
      residentId: r.id,
      householdId: r.householdId,
      had: 1,
      at: r.tile,
      evening: 2,
    },
  ];
}

/**
 * Every goal met: the lane reaches the gate, two homes on lots, a lodge, rich Farmland, food; a
 * footpath, flowers, a bench, a pond, what the first family asked for and an evening at it; a plan.
 */
function everythingDone(s: WorldState): void {
  for (let x = 0; x < 40; x++) s.map.road[50 * S + x] = Road.lane;
  homeOnLot(s, 78, 47);
  homeOnLot(s, 78, 40);
  richFarmland(s, 100, 70);
  marketGarden(s, 80, 52).rt!.workers.push(s.residents[0]!.id);
  stockFood(s);
  // The fixture's Forester's Lodge stands already.
  footpath(s, 60, 90, 6);
  for (let i = 0; i < 3; i++) piece(s, 'flower-bed', 60 + i, 92);
  piece(s, 'bench', 64, 92);
  pond(s, 60, 94, 4);
  askedAndHad(s);
  s.village.plansApproved = 1;
}

/** The fixture with nothing of the Hearth's list in it yet (no decor, no footpath, no pond). */
function bare(s: WorldState): WorldState {
  s.decor = [];
  for (let i = 0; i < s.map.road.length; i++) if (s.map.road[i] === Road.path) s.map.road[i] = Road.none;
  for (let i = 0; i < s.map.water.length; i++) if (s.map.water[i] === Water.pond) s.map.water[i] = Water.none;
  return s;
}

describe('the first days guide: each goal', () => {
  it('has five tasks for the Ledger, five for the Hearth and two for both in an ordinary valley, each with a title, a note and a hint', () => {
    // The first tasks there were stay first: a valley keeps its ticks by their places. What came since is at the end.
    expect(steps.slice(0, mine.length - 1)).toEqual(mine.slice(0, -1));
    expect(steps.at(-1)).toEqual(mine.at(-1));
    // The two lists (docs/build/cycle-p8-first-hour.md, The lists).
    expect(mine.map((s) => `${s.lens}:${s.id}`)).toEqual([
      'ledger:lane-to-gate',
      'ledger:first-homes',
      'ledger:timber',
      'ledger:farmland',
      'ledger:food-in-store',
      'hearth:first-path',
      'hearth:first-flowers',
      'hearth:first-seat',
      'hearth:first-pond',
      'hearth:first-wish',
      'both:together',
      'both:first-evening',
    ]);
    for (const s of steps) {
      // A title is a few words, something to do; a note is a salutation, one or two lines, a name.
      expect(s.title, s.id).toBeTruthy();
      expect(s.title!.split(' ').length, s.id).toBeLessThanOrEqual(6);
      expect(s.title!.length, s.id).toBeLessThanOrEqual(32);
      const lines = s.letter.split('\n');
      expect(lines.length, s.id).toBe(4);
      expect(lines[0], s.id).toMatch(/^Dear /);
      expect(lines.at(-1), s.id).toMatch(/^Tobias Merriweather/);
      expect(s.letter.length, s.id).toBeLessThanOrEqual(420);
      expect(s.hint.length, s.id).toBeGreaterThan(0);
      for (const t of [s.title!, s.letter, s.hint]) expect(t, s.id).not.toMatch(/—/);
    }
    const welcome = content.guide.welcome!;
    expect(welcome.split('\n')[0]).toMatch(/^Dear /);
    expect(welcome).toMatch(/\{town\}/);
    expect(welcome).toMatch(/Ledger/);
    expect(welcome).toMatch(/Hearth/);
    expect(welcome).not.toMatch(/—/);
    expect(content.guide.farewell).toMatch(/Pippa Quill/);
    expect(content.guide.farewellAfterPippa).toMatch(/Pippa Quill/);
  });

  it('lane-to-gate: a workplace door on a road that runs to the gate, not the founding lane alone', () => {
    const { state } = town();
    // The fixture's lane stops at x 40; the gate is at x 0 on the same row.
    expect(stepDone(state, at('lane-to-gate'))).toBe(false);
    for (let x = 0; x < 40; x++) state.map.road[50 * S + x] = Road.lane;
    expect(stepDone(state, at('lane-to-gate'))).toBe(true);
    // The town hall and storehouse alone do not count.
    const solo = town().state;
    for (let x = 0; x < 40; x++) solo.map.road[50 * S + x] = Road.lane;
    solo.buildings = solo.buildings.filter((b) => b.def === 'town-hall' || b.def === 'storehouse');
    expect(stepDone(solo, at('lane-to-gate'))).toBe(false);
  });

  it('first-homes: two homes built on zoned lots; a cottage by hand does not count', () => {
    const { state } = town();
    expect(stepDone(state, at('first-homes'))).toBe(false);
    placeFree(state, 'cottage', 78, 40);
    homeOnLot(state, 78, 47);
    expect(stepDone(state, at('first-homes'))).toBe(false);
    const site = homeOnLot(state, 82, 40);
    site.stage = 'construction';
    expect(stepDone(state, at('first-homes'))).toBe(false);
    site.stage = 'built';
    expect(stepDone(state, at('first-homes'))).toBe(true);
  });

  it('farmland: nine tiles of Farmland on rich soil', () => {
    const { state } = town();
    expect(stepDone(state, at('farmland'))).toBe(false);
    richFarmland(state, 100, 70);
    expect(stepDone(state, at('farmland'))).toBe(true);
    for (let z = 70; z < 73; z++) state.map.fertility[z * S + 100] = 5;
    expect(stepDone(state, at('farmland'))).toBe(false);
  });

  it('first-wish: what the first family asked for, or anybody’s wish where nobody asked', () => {
    const { state } = town();
    expect(stepDone(state, at('first-wish'))).toBe(false);
    state.stats.wishesGranted = 1;
    expect(stepDone(state, at('first-wish'))).toBe(true);
    // They asked, and somebody else's wish is not it.
    askedAndHad(state);
    Object.assign(state.guide.asks[0]!, { had: -1, at: -1, evening: -1, wishId: 7 });
    expect(stepDone(state, at('first-wish'))).toBe(false);
    state.guide.asks[0]!.had = state.tick;
    expect(stepDone(state, at('first-wish'))).toBe(true);
  });

  it('first-evening: one of the first family out at it, or a night slept where nobody asked', () => {
    const { state } = town();
    expect(stepDone(state, at('first-evening'))).toBe(false);
    askedAndHad(state);
    state.guide.asks[0]!.evening = -1;
    state.tick += TICKS_PER_DAY;
    expect(stepDone(state, at('first-evening'))).toBe(false);
    state.guide.asks[0]!.evening = state.tick;
    expect(stepDone(state, at('first-evening'))).toBe(true);
    state.guide.asks = [];
    expect(stepDone(state, at('first-evening'))).toBe(true);
  });

  it('food-in-store: a farm or a fishery worked and three days of Food in store', () => {
    const { state } = town();
    stockFood(state);
    expect(stepDone(state, at('food-in-store'))).toBe(false);
    const plot = marketGarden(state, 80, 52);
    expect(stepDone(state, at('food-in-store'))).toBe(false);
    plot.rt!.workers.push(state.residents[0]!.id);
    expect(stepDone(state, at('food-in-store'))).toBe(true);
    plot.rt!.workers.length = 0;
    const fishery = placeFree(state, 'fishery', 97, 60);
    expect(stepDone(state, at('food-in-store'))).toBe(false);
    fishery.rt!.workers.push(state.residents[0]!.id);
    expect(stepDone(state, at('food-in-store'))).toBe(true);
    // Worked, but the stores are bare.
    for (const b of state.buildings) {
      b.rt?.store.fill(0);
      b.rt?.output.fill(0);
    }
    expect(stepDone(state, at('food-in-store'))).toBe(false);
  });

  it("timber: a Forester's Lodge built", () => {
    const f = town();
    const state = f.state;
    // Without the fixture's lodge.
    state.buildings = state.buildings.filter((b) => b.id !== f.b.sawpit);
    expect(stepDone(state, at('timber'))).toBe(false);
    const lodge = placeFree(state, 'foresters-lodge', 85, 52);
    lodge.stage = 'construction';
    expect(stepDone(state, at('timber'))).toBe(false);
    lodge.stage = 'built';
    expect(stepDone(state, at('timber'))).toBe(true);
  });

  it('first-path: six tiles of footpath; lanes do not count', () => {
    const state = bare(town().state);
    expect(stepDone(state, at('first-path'))).toBe(false);
    footpath(state, 60, 90, 5);
    expect(stepDone(state, at('first-path'))).toBe(false);
    footpath(state, 60, 90, 6);
    expect(stepDone(state, at('first-path'))).toBe(true);
    const lanes = bare(town().state);
    for (let x = 0; x < 40; x++) lanes.map.road[50 * S + x] = Road.lane;
    expect(stepDone(lanes, at('first-path'))).toBe(false);
  });

  it("first-path: the founding path is not the players' own, so a fresh valley starts with it open", () => {
    for (const seed of ['willow', 'hazel', 'p8-founding']) {
      const state = createValley(seed, { ...defaultSettings(), mode: 'standard' });
      let founded = 0;
      for (let i = 0; i < state.map.road.length; i++) {
        if (state.map.road[i] !== Road.path) continue;
        founded += 1;
        expect(onFoundingPath(state, i % S, Math.floor(i / S)), `${seed}: tile ${i}`).toBe(true);
      }
      expect(founded, seed).toBeGreaterThanOrEqual(6);
      expect(stepDone(state, at('first-path')), seed).toBe(false);
      // Six tiles laid anywhere else are the players' own.
      const [ax0, az0] = state.meta.startArea;
      let laid = 0;
      for (let x = ax0; laid < 6; x++) {
        const i = (az0 + 1) * S + x;
        if (onFoundingPath(state, x, az0 + 1)) continue;
        state.map.road[i] = Road.path;
        laid += 1;
      }
      expect(stepDone(state, at('first-path')), seed).toBe(true);
    }
  });

  it('first-flowers: three plantings of flowers; a fence is not one', () => {
    const state = bare(town().state);
    expect(stepDone(state, at('first-flowers'))).toBe(false);
    piece(state, 'flower-bed', 60, 92);
    piece(state, 'planter', 61, 92);
    piece(state, 'fence', 63, 92);
    expect(stepDone(state, at('first-flowers'))).toBe(false);
    piece(state, 'flower-bed', 62, 92);
    expect(stepDone(state, at('first-flowers'))).toBe(true);
  });

  it('first-flowers: three drifts of wildflowers count (P8G)', () => {
    const state = bare(town().state);
    piece(state, 'wildflowers', 60, 92);
    piece(state, 'wildflowers', 61, 92);
    expect(stepDone(state, at('first-flowers'))).toBe(false);
    piece(state, 'wildflowers', 62, 92);
    expect(stepDone(state, at('first-flowers'))).toBe(true);
  });

  it('first-seat: one bench', () => {
    const state = bare(town().state);
    expect(stepDone(state, at('first-seat'))).toBe(false);
    piece(state, 'flower-bed', 60, 92);
    expect(stepDone(state, at('first-seat'))).toBe(false);
    piece(state, 'bench', 64, 92);
    expect(stepDone(state, at('first-seat'))).toBe(true);
  });

  it('first-pond: four tiles of pond; the river does not count', () => {
    const state = bare(town().state);
    expect(stepDone(state, at('first-pond'))).toBe(false);
    pond(state, 60, 94, 3);
    for (let i = 0; i < 8; i++) state.map.water[96 * S + 60 + i] = Water.river;
    expect(stepDone(state, at('first-pond'))).toBe(false);
    pond(state, 60, 94, 4);
    expect(stepDone(state, at('first-pond'))).toBe(true);
  });

  it('the in-the-black measure is kept for the Purse: running costs count, building does not', () => {
    const { state } = town();
    const m = state.economy.yesterday.money;
    m[cat('taxes')] = 500;
    m[cat('upkeep')] = 100;
    m[cat('construction')] = 5000;
    expect(runningBalance(m)).toBe(400);
    m[cat('wages')] = 450;
    expect(runningBalance(m)).toBe(-50);
  });

  it('together: a plan approved or a request filled, skipped when only one seat ever came', () => {
    const { state } = town();
    expect(stepDone(state, at('together'))).toBe(false);
    state.village.requestsFulfilled = 1;
    expect(stepDone(state, at('together'))).toBe(true);
    state.village.requestsFulfilled = 0;
    state.village.plansApproved = 1;
    expect(stepDone(state, at('together'))).toBe(true);
    const solo = town().state;
    solo.seats = solo.seats.slice(0, 1);
    expect(stepDone(solo, at('together'))).toBe(true);
  });
});

describe('the first days guide: the system', () => {
  it('ticks every task whose goal holds in one check, and ends with a farewell and a Chronicle line', () => {
    const state = bare(town().state);
    everythingDone(state);
    // Past the valley's first hour, where the Chronicle's founding line is long written.
    state.tick += 3 * TICKS_PER_HOUR;
    const money = state.economy.treasury;
    const stock = state.buildings.map((b) => [...(b.rt?.store ?? [])]);
    const nextId = state.nextId;
    const ctx = createTickCtx(state);
    expect(advanceGuide(state, ctx)).toBe(true);
    const sent = ctx.events.filter((e) => e.e === 'guide.step');
    expect(sent).toHaveLength(1);
    const g = sent[0]!.e === 'guide.step' ? sent[0]!.g : null;
    expect(g!.fresh).toEqual(mine.map((s) => s.id));
    expect(state.guide.over).toBe(true);
    expect(state.guide.step).toBe(mine.length);
    expect(state.guide.doneTicks).toHaveLength(steps.length);
    expect(guideFinished(state.guide)).toBe(true);
    // Nothing paid, nothing given, no id taken.
    expect(state.economy.treasury).toBe(money);
    expect(state.buildings.map((b) => [...(b.rt?.store ?? [])])).toEqual(stock);
    expect(state.nextId).toBe(nextId);
    const line = state.chronicle.at(-1)!;
    expect(line.kind).toBe('guide-done');
    expect(line.text).toMatch(/Tobias Merriweather/);
    expect(line.id).toBe(nextId - 0.5);
    const view = guideView(state);
    expect(view).toMatchObject({ id: 'farewell', over: true, step: mine.length, of: mine.length });
    expect(view.letter).toBe(content.guide.farewell);
    expect(view.tasks!.every((t) => t.done || t.skipped)).toBe(true);
    expect(view.tasks!.filter((t) => t.done)).toHaveLength(mine.length);
    // Quiet after.
    const later = createTickCtx(state);
    expect(advanceGuide(state, later)).toBe(false);
    expect(later.events).toHaveLength(0);
  });

  it('finishing in the first hour, the founding line comes first and the guide still takes no id of its own', () => {
    const state = bare(town().state);
    everythingDone(state);
    expect(state.chronicle).toHaveLength(0);
    expect(state.tick).toBeLessThanOrEqual(TICKS_PER_HOUR);
    const nextId = state.nextId;
    const ctx = createTickCtx(state);
    advanceGuide(state, ctx);
    expect(state.chronicle.map((c) => c.kind)).toEqual(['founding', 'guide-done']);
    // The founding line takes the id it would have taken at the next entry; the guide's none.
    expect(state.chronicle.map((c) => c.id)).toEqual([nextId, nextId + 0.5]);
    expect(state.nextId).toBe(nextId + 1);
    const sent = ctx.events.flatMap((e) => (e.e === 'chronicle.added' ? [e.c.id] : []));
    expect(sent).toEqual([nextId, nextId + 0.5]);
  });

  it('ticks tasks in any order, each at its own index, and waits for the rest', () => {
    const state = bare(town().state);
    state.buildings = state.buildings.filter((b) => b.def !== 'foresters-lodge');
    const quiet = createTickCtx(state);
    expect(advanceGuide(state, quiet)).toBe(false);
    expect(quiet.events).toHaveLength(0);
    // A wish first, though it is the Hearth's last: it ticks at once, at its own place.
    state.stats.wishesGranted = 1;
    const ctx = createTickCtx(state);
    expect(advanceGuide(state, ctx)).toBe(true);
    const wish = at('first-wish');
    expect(state.guide.step).toBe(1);
    expect(state.guide.doneTicks).toHaveLength(wish + 1);
    expect(state.guide.doneTicks.slice(0, wish)).toEqual(new Array(wish).fill(0));
    expect(state.guide.doneTicks[wish]).toBeGreaterThan(0);
    const view = guideView(state);
    expect(view.step).toBe(1);
    expect(view.of).toBe(mine.length);
    expect(view.done.map((d, i) => (d ? steps[i]!.id : '')).filter(Boolean)).toEqual(['first-wish']);
    // The first open task in list order leads the view, for readers of the one-step guide.
    expect(view.id).toBe('lane-to-gate');
    expect(view.tasks!.map((t) => t.id)).toEqual(steps.map((s) => s.id));
    expect(view.tasks!.find((t) => t.id === 'lane-to-gate')!.point).toMatchObject({ tool: 'lane' });
    expect(view.tasks!.find((t) => t.id === 'lane-to-gate')!.point!.tile).toEqual([...state.meta.valleyGate]);
    // Two more in one hour, one from each list.
    homeOnLot(state, 78, 47);
    homeOnLot(state, 78, 40);
    piece(state, 'bench', 64, 92);
    state.tick += TICKS_PER_HOUR;
    const two = createTickCtx(state);
    expect(advanceGuide(state, two)).toBe(true);
    const ev = two.events.find((e) => e.e === 'guide.step');
    expect(ev?.e === 'guide.step' && ev.g.fresh).toEqual(['first-homes', 'first-seat']);
    expect(state.guide.step).toBe(3);
    expect(state.guide.over).toBe(false);
    // Nothing new: quiet.
    state.tick += TICKS_PER_HOUR;
    expect(advanceGuide(state, createTickCtx(state))).toBe(false);
  });

  it('a task ticked stays ticked when its goal stops holding', () => {
    const state = bare(town().state);
    piece(state, 'bench', 64, 92);
    advanceGuide(state, createTickCtx(state));
    expect(guideView(state).tasks!.find((t) => t.id === 'first-seat')!.done).toBe(true);
    const done = state.guide.step;
    state.decor = [];
    state.tick += TICKS_PER_HOUR;
    advanceGuide(state, createTickCtx(state));
    expect(guideView(state).tasks!.find((t) => t.id === 'first-seat')!.done).toBe(true);
    expect(state.guide.step).toBe(done);
  });

  it('a lone seat never sees the together task, and finishes without it', () => {
    const state = bare(town().state);
    state.seats = state.seats.slice(0, 1);
    const open = guideView(state);
    expect(open.of).toBe(mine.length - 1);
    expect(open.tasks!.find((t) => t.id === 'together')).toMatchObject({ done: false, skipped: true });
    everythingDone(state);
    state.village.plansApproved = 0;
    expect(advanceGuide(state, createTickCtx(state))).toBe(true);
    expect(state.guide.over).toBe(true);
    expect(guideFinished(state.guide)).toBe(true);
    expect(state.guide.step).toBe(mine.length - 1);
    expect(state.guide.doneTicks[at('together')]).toBe(-1);
    const view = guideView(state);
    expect(view).toMatchObject({ id: 'farewell', step: mine.length - 1, of: mine.length - 1 });
    expect(view.tasks!.find((t) => t.id === 'together')).toMatchObject({ done: false, skipped: true });
    // A partner who joins before the end gets the task back.
    const pair = bare(town().state);
    pair.seats = pair.seats.slice(0, 1);
    advanceGuide(pair, createTickCtx(pair));
    pair.seats = town().state.seats;
    expect(guideView(pair).tasks!.find((t) => t.id === 'together')!.skipped).toBeUndefined();
    expect(guideView(pair).of).toBe(mine.length);
  });

  it('writes guide-done-solo in a one-seat valley and guide-done in a pair, in every variant', () => {
    for (let day = 0; day < 3; day++) {
      for (const lone of [true, false]) {
        const state = bare(town().state);
        if (lone) state.seats = state.seats.slice(0, 1);
        everythingDone(state);
        if (lone) state.village.plansApproved = 0;
        state.tick += day * TICKS_PER_DAY + 3 * TICKS_PER_HOUR;
        advanceGuide(state, createTickCtx(state));
        const line = state.chronicle.at(-1)!;
        expect(line.kind).toBe(lone ? 'guide-done-solo' : 'guide-done');
        if (lone) expect(line.text).not.toMatch(/partnership|founders/);
      }
    }
  });

  it('the farewell says so when Pippa Quill is already in the valley', () => {
    const { state } = town();
    everythingDone(state);
    const inventor = state.stories.find((s) => s.arc === 'inventor');
    if (inventor) inventor.residentId = state.residents[0]!.id;
    else
      state.stories.push({
        arc: 'inventor',
        residentId: state.residents[0]!.id,
        step: 0,
        stepTick: 0,
      } as never);
    advanceGuide(state, createTickCtx(state));
    expect(guideView(state).letter).toBe(content.guide.farewellAfterPippa);
  });

  it('closes on its last day wherever it stands, and is quiet after', () => {
    const { state } = town();
    state.tick = GUIDE_LAST_DAY * TICKS_PER_DAY;
    const ctx = createTickCtx(state);
    expect(advanceGuide(state, ctx)).toBe(true);
    expect(state.guide.over).toBe(true);
    expect(ctx.events).toContainEqual(expect.objectContaining({ e: 'guide.step' }));
    expect(state.chronicle.some((c) => c.kind === 'guide-done')).toBe(false);
    // Timed out, not finished: the view is the lists as they stood, never the farewell.
    expect(guideFinished(state.guide)).toBe(false);
    expect(guideView(state).id).not.toBe('farewell');
    // The first summer is the guide's, whole: it was still open the day before.
    expect(GUIDE_LAST_DAY).toBe(12);
    const eve = town().state;
    eve.tick = GUIDE_LAST_DAY * TICKS_PER_DAY - TICKS_PER_DAY;
    advanceGuide(eve, createTickCtx(eve));
    expect(eve.guide.over).toBe(false);
    everythingDone(state);
    const later = createTickCtx(state);
    expect(advanceGuide(state, later)).toBe(false);
    expect(later.events).toHaveLength(0);
    expect(buildView(state).town?.guide).toBeUndefined();
  });

  it('does nothing in sandbox valleys or with the box unticked', () => {
    const sandbox = createValley('meadow', defaultSettings());
    const ctx = createTickCtx(sandbox);
    guide.tick(sandbox, ctx);
    expect(ctx.events).toHaveLength(0);
    const off = createValley('meadow', { ...defaultSettings(), mode: 'standard', guide: false });
    expect(off.guide.over).toBe(true);
    expect(advanceGuide(off, createTickCtx(off))).toBe(false);
    expect(buildView(off).town?.guide).toBeUndefined();
  });

  it('saves and loads with the half-step Chronicle id in place, hashing the same', () => {
    const { state } = town();
    everythingDone(state);
    advanceGuide(state, createTickCtx(state));
    state.tick += TICKS_PER_HOUR;
    // Something written after the guide's line keeps its place after a load.
    state.chronicle.push({
      id: state.nextId++,
      tick: state.tick,
      kind: 'founding',
      text: 'later',
      refs: [],
      seats: [],
    });
    const loaded = deserialize(serialize(state));
    expect(loaded.chronicle.map((c) => c.kind)).toEqual(state.chronicle.map((c) => c.kind));
    expect(hashState(loaded)).toBe(hashState(state));
    // Half done: the ticks keep their places (zeros for the open tasks) through a save.
    const half = bare(town().state);
    half.stats.wishesGranted = 1;
    advanceGuide(half, createTickCtx(half));
    const back = deserialize(serialize(half));
    expect(back.guide.doneTicks).toEqual(half.guide.doneTicks);
    expect(hashState(back)).toBe(hashState(half));
  });

  it('hides per seat; progress is shared', () => {
    const { state } = town();
    advanceGuide(state, createTickCtx(state));
    const done = state.guide.step;
    expect(rejection(run(state, { t: 'guide.setHidden', on: true }, 1))).toBeUndefined();
    expect(state.guide.hidden.slice(0, 2)).toEqual([false, true]);
    expect(state.guide.step).toBe(done);
    expect(rejection(run(state, { t: 'guide.setHidden', on: false }, 1))).toBeUndefined();
    expect(state.guide.hidden[1]).toBe(false);
  });
});

// The v3 to v4 migration is gone with every migration before version 6 (an older valley is
// refused), so this checks the over flag it set, not the migration.
describe('the first days guide: how far along', () => {
  const said = (state: WorldState, id: string) => guideView(state).tasks!.find((t) => t.id === id)!.count;
  const count = (state: WorldState, id: string) => {
    recount(state);
    return said(state, id);
  };

  it('is what he counted when he last looked round: a view of the town does not count again', () => {
    const s = bare(town().state);
    expect(said(s, 'first-path')).toEqual([0, 6]);
    footpath(s, 60, 90, 4);
    expect(said(s, 'first-path')).toEqual([0, 6]);
    expect(recount(s)).toBe(true);
    expect(said(s, 'first-path')).toEqual([4, 6]);
    expect(recount(s)).toBe(false);
    // A valley opened from its save has him look round before anything is said.
    expect(said(deserialize(serialize(s)), 'first-path')).toEqual([4, 6]);
  });

  it('counts the tasks that are a number of something, up to what they want, and no others', () => {
    const s = bare(town().state);
    expect(count(s, 'first-path')).toEqual([0, 6]);
    footpath(s, 60, 90, 4);
    expect(count(s, 'first-path')).toEqual([4, 6]);
    footpath(s, 60, 90, 9);
    expect(count(s, 'first-path')).toEqual([6, 6]);
    piece(s, 'flower-bed', 60, 92);
    expect(count(s, 'first-flowers')).toEqual([1, 3]);
    homeOnLot(s, 78, 47);
    expect(count(s, 'first-homes')).toEqual([1, 2]);
    pond(s, 60, 94, 3);
    expect(count(s, 'first-pond')).toEqual([3, 4]);
    stockFood(s);
    expect(count(s, 'food-in-store')).toEqual([3, 3]);
    // One of a thing is done or it is not; and what another kind of valley is asked is nobody's business here.
    for (const id of ['timber', 'first-seat', 'first-wish', 'plain-trees'])
      expect(count(s, id), id).toBeUndefined();
    // Once ticked there is nothing left to count.
    advanceGuide(s, createTickCtx(s));
    expect(count(s, 'first-path')).toBeUndefined();
  });

  it('says so when a count moves, and only then', () => {
    const s = bare(town().state);
    s.buildings = s.buildings.filter((b) => b.def !== 'foresters-lodge');
    const check = () => {
      const ctx = createTickCtx(s);
      guide.tick(s, ctx);
      s.tick += GUIDE_EVERY;
      return ctx.events.filter((e) => e.e === 'guide.step');
    };
    check();
    expect(check()).toHaveLength(0);
    footpath(s, 60, 90, 2);
    const said = check();
    expect(said).toHaveLength(1);
    expect(said[0]!.e === 'guide.step' && said[0]!.g.fresh).toBeUndefined();
    expect(check()).toHaveLength(0);
    // The last of it ticks the task, in one event.
    footpath(s, 60, 90, 6);
    const last = check();
    expect(last).toHaveLength(1);
    expect(last[0]!.e === 'guide.step' && last[0]!.g.fresh).toEqual(['first-path']);
    expect(check()).toHaveLength(0);
  });

  it('ticks what was asked for in the turn it is done, with the clock stopped too', () => {
    const s = createValley('meadow', { ...defaultSettings(), mode: 'standard', guide: true });
    s.time.desired = [0, 0];
    const ctx = createTickCtx(s);
    const before = s.tick;
    // Six paces out over open ground beside the founding path's far end.
    const [x0, z0, x1, z1] = s.meta.startArea;
    const free = (x: number, z: number) => {
      const i = z * S + x;
      return !s.map.road[i] && !s.map.water[i] && !s.map.occupant[i] && !onFoundingPath(s, x, z);
    };
    let run: [number, number][] = [];
    for (let z = z0 - 8; run.length < 6 && z < z1 + 8; z++)
      for (let x = x0 - 8; run.length < 6 && x < x1; x++) {
        const row = [0, 1, 2, 3, 4, 5].map((k): [number, number] => [x + k, z]);
        if (row.every(([rx, rz]) => free(rx, rz)) && canPaintRoad(worldIndex(s).reader, 'path', row).ok)
          run = row;
      }
    expect(run).toHaveLength(6);
    const paint = (tiles: [number, number][], seq: number) =>
      applyTurn(
        s,
        { t: s.lastTurn + 1, cmds: [{ seat: 0, seq, cmd: { t: 'road.paint', kind: 'path', tiles } }] },
        ctx,
      );
    paint(run.slice(0, 3), 1);
    expect(guideView(s).tasks!.find((t) => t.id === 'first-path')!.count).toEqual([3, 6]);
    expect(ctx.events.filter((e) => e.e === 'guide.step')).toHaveLength(1);
    paint(run, 2);
    const last = ctx.events.filter((e) => e.e === 'guide.step').at(-1)!;
    expect(last.e === 'guide.step' && last.g.fresh).toEqual(['first-path']);
    expect(s.tick).toBe(before);
  });

  it('looks every couple of seconds, not every hour', () => {
    expect(guide.every).toBe(GUIDE_EVERY);
    expect(GUIDE_EVERY).toBeLessThanOrEqual(TICKS_PER_HOUR / 5);
  });
});

describe('a guide that is over', () => {
  it('never shows again, even when every goal holds', () => {
    const s = town().state;
    s.guide.over = true;
    everythingDone(s);
    for (let h = 0; h < 30; h++) {
      const ctx = createTickCtx(s);
      guide.tick(s, ctx);
      expect(ctx.events.filter((e) => e.e === 'guide.step')).toHaveLength(0);
      s.tick += TICKS_PER_HOUR;
    }
    expect(buildView(s).town).toBeDefined();
    expect(buildView(s).town?.guide).toBeUndefined();
  });
});

// --- By the kind of valley ----------------------------------------------------------------------

/** A straight river down the fixture's map, two tiles wide, its west bank at x = 99. */
function river(s: WorldState): void {
  for (let z = 0; z < S; z++) for (const x of [100, 101]) s.map.water[z * S + x] = Water.river;
}

/** The fixture as a valley of a kind, with what such a valley is founded with. */
function valleyOf(lean: LeanId): WorldState {
  const state = bare(town().state);
  state.settings.lean = lean;
  const mark = content.leanById.get(lean)?.landmark?.decor;
  if (mark) piece(state, mark, 90, 70);
  return state;
}

describe('the first days guide: by the kind of valley', () => {
  it('has a list and a word of welcome for each lean and for an ordinary valley, and every task on some list', () => {
    const kinds = ['ordinary', ...LEAN_IDS];
    const known = new Set(steps.map((s) => s.id));
    expect(known.size).toBe(steps.length);
    for (const kind of kinds) {
      expect(lists[kind], kind).toBeDefined();
      expect(content.guide.hello![kind], kind).toBeDefined();
      const list = lists[kind]!;
      expect(new Set(list).size, kind).toBe(list.length);
      for (const id of list) expect(known.has(id), `${kind}: ${id}`).toBe(true);
      // Short enough to be got through, what a family asks for first and then something for the other of you, the
      // first evening once there is something to spend it at, and the pair's own task last.
      const lens = list.map((id) => steps[at(id)]!.lens);
      expect(lens.filter((l) => l === 'ledger').length, kind).toBeGreaterThanOrEqual(4);
      expect(lens.filter((l) => l === 'hearth').length, kind).toBeGreaterThanOrEqual(4);
      expect(list.length, kind).toBeLessThanOrEqual(12);
      expect(list[0], kind).toBe('first-wish');
      expect(lens.slice(0, 2), kind).toEqual(['hearth', 'ledger']);
      expect(list.slice(-2), kind).toEqual(['first-evening', 'together']);
      const hello = content.guide.hello![kind]!;
      expect(hello.length, kind).toBeLessThanOrEqual(150);
      expect(hello, kind).not.toMatch(/—/);
    }
    for (const s of steps)
      expect(
        kinds.some((k) => lists[k]!.includes(s.id)),
        s.id,
      ).toBe(true);
    // No two kinds are asked for the same things.
    expect(new Set(kinds.map((k) => [...lists[k]!].sort().join())).size).toBe(kinds.length);
  });

  it('says what to do now in a sentence or two, for every turn a task has', () => {
    for (const s of steps) {
      expect(s.coach, s.id).toBeDefined();
      const { want, take, use, join, wait } = s.coach!;
      const said = [want, take, use, join, wait].filter((line) => line !== undefined);
      expect(said.length, s.id).toBeGreaterThan(1);
      // What is wanted comes first, and says nothing of how: no button, no tool, no count of tiles.
      expect(want!.length, s.id).toBeLessThanOrEqual(92);
      expect(want, s.id).not.toMatch(/\b(Open|Take the|Drag|Build|Books|Decor|Nature|brush|tiles?|button)\b/);
      for (const line of said) {
        expect(line.length, `${s.id}: ${line}`).toBeLessThanOrEqual(130);
        expect(line, s.id).toMatch(/[.]$/);
        expect(line, s.id).not.toMatch(/—|!/);
      }
    }
  });

  it('has something short to say at every tick', () => {
    expect(content.guide.ticked!.length).toBeGreaterThanOrEqual(5);
    for (const line of content.guide.ticked!) {
      expect(line.length, line).toBeLessThanOrEqual(64);
      expect(line, line).not.toMatch(/—|!/);
    }
  });

  it('puts only its own tasks on a valley, in its own order, and points at its own ground', () => {
    const state = valleyOf('shrine');
    const view = guideView(state);
    expect(view.id).toBe('first-wish');
    expect(view.of).toBe(lists.shrine!.length);
    const shown = view.tasks!.filter((t) => !t.skipped).sort((a, b) => a.place! - b.place!);
    expect(shown.map((t) => t.id)).toEqual(lists.shrine);
    expect(shown.find((t) => t.id === 'shrine-path')!.point).toEqual({ tool: 'path', tile: [90, 70] });
    expect(shown.find((t) => t.id === 'shrine-light')!.point).toEqual({
      tool: 'decor',
      variant: 'lantern',
      tile: [90, 70],
    });
    // Another kind's task is off its lists and points nowhere.
    expect(view.tasks!.find((t) => t.id === 'river-seat')).toMatchObject({ skipped: true, done: false });
    expect(view.tasks!.find((t) => t.id === 'river-seat')!.point).toBeUndefined();

    const wet = valleyOf('river');
    river(wet);
    const bank = guideView(wet).tasks!.find((t) => t.id === 'river-fishery')!.point!;
    expect(bank).toMatchObject({ tool: 'building', variant: 'fishery' });
    expect(bank.tile![0]).toBe(99);
  });

  it('does not tick another kind of task, whatever is standing', () => {
    const state = valleyOf('river');
    river(state);
    // Everything a shrine would want, in a valley of the river.
    piece(state, 'old-shrine', 90, 70);
    piece(state, 'lantern', 91, 70);
    piece(state, 'bench', 98, 70);
    const ctx = createTickCtx(state);
    advanceGuide(state, ctx);
    const e = ctx.events.find((x) => x.e === 'guide.step');
    const fresh = e?.e === 'guide.step' ? e.g.fresh! : [];
    expect(fresh).toContain('river-seat');
    expect(fresh).not.toContain('shrine-light');
    expect(fresh).not.toContain('first-seat');
  });

  it('is through when its own list is, and marks the rest as left out', () => {
    const state = valleyOf('garden');
    everythingDone(state);
    for (let i = 0; i < 6; i++) piece(state, 'flower-bed', 60 + i, 96);
    piece(state, 'bench', 88, 72);
    // A footpath from the end of the lane to the summerhouse.
    for (let z = 51; z <= 68; z++) state.map.road[z * S + 90] = Road.path;
    const ctx = createTickCtx(state);
    advanceGuide(state, ctx);
    const open = lists.garden!.filter((id) => !((state.guide.doneTicks[at(id)] ?? 0) > 0));
    expect(open).toEqual([]);
    expect(state.guide.over).toBe(true);
    expect(guideFinished(state.guide)).toBe(true);
    expect(state.guide.step).toBe(lists.garden!.length);
    expect(state.guide.doneTicks[at('river-path')]).toBe(-1);
    expect(guideView(state)).toMatchObject({ id: 'farewell', of: lists.garden!.length });
  });

  it('reads a guide that finished when there were fewer tasks as finished, and one that ran out as not', () => {
    const was = mine.length;
    expect(guideFinished({ ...town().state.guide, over: true, doneTicks: new Array(was).fill(5) })).toBe(
      true,
    );
    expect(guideFinished({ ...town().state.guide, over: false, doneTicks: new Array(was).fill(5) })).toBe(
      false,
    );
    expect(guideFinished({ ...town().state.guide, over: true, doneTicks: [5, 0, 5] })).toBe(false);
  });
});

describe('the first days guide: the goals of one kind of valley', () => {
  /** (Not `stepDone`: a task that is another kind of valley's counts as done.) */
  const goal = (state: WorldState, id: string) => evaluate(state, steps[at(id)]!.goal);

  it('river-fishery: a fishery, not another workplace, with its door on a lane to the gate', () => {
    const s = valleyOf('river');
    for (let x = 0; x < 40; x++) s.map.road[50 * S + x] = Road.lane;
    s.buildings = s.buildings.filter((b) => b.def !== 'foresters-lodge');
    placeFree(s, 'quarry', 78, 47);
    expect(goal(s, 'river-fishery')).toBe(false);
    placeFree(s, 'fishery', 82, 48);
    expect(goal(s, 'river-fishery')).toBe(true);
  });

  it('river-path, garden-path, shrine-path: a footpath that one can walk from the gate to the place', () => {
    const s = valleyOf('shrine');
    for (let x = 0; x < 40; x++) s.map.road[50 * S + x] = Road.lane;
    expect(goal(s, 'shrine-path')).toBe(false);
    // A stretch at the shrine that begins nowhere does not count.
    footpath(s, 80, 70, 9);
    expect(goal(s, 'shrine-path')).toBe(false);
    // Joined to the lane at (80, 50), it does.
    for (let z = 51; z < 70; z++) s.map.road[z * S + 80] = Road.path;
    expect(goal(s, 'shrine-path')).toBe(true);
    const wet = valleyOf('river');
    for (let x = 0; x < 40; x++) wet.map.road[50 * S + x] = Road.lane;
    river(wet);
    footpath(wet, 91, 50, 5);
    expect(goal(wet, 'river-path')).toBe(false);
    footpath(wet, 91, 50, 8);
    expect(goal(wet, 'river-path')).toBe(true);
  });

  it('river-seat, garden-seat, shrine-seat, shrine-light: the right piece, near the place', () => {
    const s = valleyOf('shrine');
    piece(s, 'bench', 60, 60);
    piece(s, 'lantern', 60, 61);
    expect(goal(s, 'shrine-seat')).toBe(false);
    expect(goal(s, 'shrine-light')).toBe(false);
    piece(s, 'bench', 92, 73);
    expect(goal(s, 'shrine-seat')).toBe(true);
    expect(goal(s, 'shrine-light')).toBe(false);
    piece(s, 'lantern', 88, 70);
    expect(goal(s, 'shrine-light')).toBe(true);
    // The summerhouse is a thing to sit in, but it was there already.
    const g = valleyOf('garden');
    expect(goal(g, 'garden-seat')).toBe(false);
    piece(g, 'bench', 94, 70);
    expect(goal(g, 'garden-seat')).toBe(true);
    const w = valleyOf('river');
    river(w);
    piece(w, 'bench', 95, 40);
    expect(goal(w, 'river-seat')).toBe(false);
    piece(w, 'bench', 98, 40);
    expect(goal(w, 'river-seat')).toBe(true);
  });

  it('plain-trees and works-trees: as many as were planted, and one pulled up again does not count', () => {
    const s = valleyOf('plain');
    for (let i = 0; i < 2; i++) plantedDeed(s, 64 * S + 60 + i);
    expect(goal(s, 'plain-trees')).toBe(false);
    plantedDeed(s, 64 * S + 62);
    expect(goal(s, 'plain-trees')).toBe(true);
    expect(goal(s, 'works-trees')).toBe(false);
    takeBack(s, 'planted');
    expect(goal(s, 'plain-trees')).toBe(false);
  });

  it('plain-farm and works-shop: a farmstead with a hand in it, a workshop with a trade', () => {
    const s = valleyOf('plain');
    const farm = marketGarden(s, 80, 52);
    expect(goal(s, 'plain-farm')).toBe(false);
    farm.rt!.workers.push(s.residents[0]!.id);
    expect(goal(s, 'plain-farm')).toBe(true);
    // The fixture's bakery is a workshop with a trade.
    expect(goal(s, 'works-shop')).toBe(true);
    for (const b of s.buildings) if (b.def === 'workshop') b.stage = 'construction';
    expect(goal(s, 'works-shop')).toBe(false);
  });
});
