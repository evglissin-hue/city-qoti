// The first days guide (C5H, reworked in P8 as two task lists): each task's goal passes on one
// fixture and fails on another; the system ticks every open task whose goal holds, in any order,
// leaves the together task off the lists for a lone seat, closes on GUIDE_LAST_DAY, writes its
// Chronicle line without taking an id, and never moves money or goods. Hiding is per seat.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { GUIDE_LAST_DAY, LEDGER_CATEGORIES, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { Road, Water } from '../../src/map/layers';
import { createValley, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { startGuide } from '../../src/state/seasons';
import { emptyCounters } from '../../src/state/zones';
import { onFoundingPath } from '../../src/systems/economy/start';
import { advanceGuide, guide, guideFinished, stepDone } from '../../src/systems/guide';
import { runningBalance } from '../../src/systems/guide/goals';
import { createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import { guideView } from '../../src/view/seasons';
import { hamletFixture } from '../fixtures/hamlet';
import { addDecorAt, placeFree } from '../fixtures/seasonsPlace';
import { rejection, run, S } from '../helpers';

const steps = content.guide.steps;
const at = (id: string) => steps.findIndex((s) => s.id === id);
const cat = (id: string) => LEDGER_CATEGORIES.findIndex((c) => c.id === id);

/** R1: a market-garden farmstead (3x3), a farm on Farmland. */
function marketGarden(s: WorldState, x: number, z: number): Building {
  const b = placeFree(s, 'farmstead', x, z);
  b.trade = 'market-garden';
  b.keeperId = 0;
  b.counters = emptyCounters();
  return b;
}

/** R1D: a home grown on a lot (lot ids are only read as truthy by the guide). */
function homeOnLot(s: WorldState, x: number, z: number): Building {
  const b = placeFree(s, 'cottage', x, z);
  b.lot = 900 + x;
  return b;
}

/** R1D: Farmland zoned on rich soil, a 3x3 patch at (x, z). */
function richFarmland(s: WorldState, x: number, z: number): void {
  const farms = content.zoneById.get('farms')!.layerValue;
  for (let dz = 0; dz < 3; dz++)
    for (let dx = 0; dx < 3; dx++) {
      s.map.zone[(z + dz) * S + x + dx] = farms;
      s.map.fertility[(z + dz) * S + x + dx] = 80;
    }
}

/** P8: `n` tiles of footpath in a row from (x, z), going east. */
function footpath(s: WorldState, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) s.map.road[z * S + x + i] = Road.path;
}

/** P8: a pond of `n` tiles in a row from (x, z), going east. */
function pond(s: WorldState, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) s.map.water[z * S + x + i] = Water.pond;
}

/** P8: a decor piece at the middle of a tile. */
function piece(s: WorldState, def: string, x: number, z: number): void {
  addDecorAt(s, def, x * 256 + 128, z * 256 + 128);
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
 * Every goal met: the lane reaches the gate, two homes on lots, a lodge, rich Farmland, food; a
 * footpath, flowers, a bench, a pond, a wish; a plan.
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
  s.stats.wishesGranted = 1;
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
  it('has five tasks for the Ledger, five for the Hearth and one for both, each with a title, a note and a hint', () => {
    // P8: the two lists (docs/build/cycle-p8-first-hour.md, The lists).
    expect(steps.map((s) => `${s.lens}:${s.id}`)).toEqual([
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

  it('first-wish: a wish granted', () => {
    const { state } = town();
    expect(stepDone(state, at('first-wish'))).toBe(false);
    state.stats.wishesGranted = 1;
    expect(stepDone(state, at('first-wish'))).toBe(true);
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
    expect(g!.fresh).toEqual(steps.map((s) => s.id));
    expect(state.guide.over).toBe(true);
    expect(state.guide.step).toBe(steps.length);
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
    expect(view).toMatchObject({ id: 'farewell', over: true, step: steps.length, of: steps.length });
    expect(view.letter).toBe(content.guide.farewell);
    expect(view.tasks!.every((t) => t.done)).toBe(true);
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
    expect(view.of).toBe(steps.length);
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
    expect(open.of).toBe(steps.length - 1);
    expect(open.tasks!.find((t) => t.id === 'together')).toMatchObject({ done: false, skipped: true });
    everythingDone(state);
    state.village.plansApproved = 0;
    expect(advanceGuide(state, createTickCtx(state))).toBe(true);
    expect(state.guide.over).toBe(true);
    expect(guideFinished(state.guide)).toBe(true);
    expect(state.guide.step).toBe(steps.length - 1);
    expect(state.guide.doneTicks[at('together')]).toBe(-1);
    const view = guideView(state);
    expect(view).toMatchObject({ id: 'farewell', step: steps.length - 1, of: steps.length - 1 });
    expect(view.tasks!.find((t) => t.id === 'together')).toMatchObject({ done: false, skipped: true });
    // A partner who joins before the end gets the task back.
    const pair = bare(town().state);
    pair.seats = pair.seats.slice(0, 1);
    advanceGuide(pair, createTickCtx(pair));
    pair.seats = town().state.seats;
    expect(guideView(pair).tasks!.find((t) => t.id === 'together')!.skipped).toBeUndefined();
    expect(guideView(pair).of).toBe(steps.length);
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
    expect(rejection(run(state, { t: 'guide.setHidden', on: true }, 1))).toBeUndefined();
    expect(state.guide.hidden.slice(0, 2)).toEqual([false, true]);
    expect(state.guide.step).toBe(0);
    expect(rejection(run(state, { t: 'guide.setHidden', on: false }, 1))).toBeUndefined();
    expect(state.guide.hidden[1]).toBe(false);
  });
});

// R1: the v3 to v4 migration is gone with every migration before version 6 (an older valley is
// refused), so this checks the over flag it set, not the migration.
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
