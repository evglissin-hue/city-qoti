// @vitest-environment happy-dom
// Village alerts, the rank pennant, plan words and shapes, and the minimap's paint,
// against the village mocks.
import { content } from '@qoti/content';
import { BuildingStatus, MAP_SIZE, Water, type Command, type TrialView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { computeAlerts, alertsForLens } from './alerts';
import { paintMinimap } from './Minimap';
import { mockWeather } from './mocks/seasons';
import { mockVillageSession } from './mocks/session';
import { mockCharter, villageIds } from './mocks/village';
import { editCommand, editSketch, planCovers, planSummary, shapesOf, sketchWith, withoutItem } from './plans';
import { mount, settle, type Mounted } from './test/dom';
import { goalLine, nextGoal } from './GoalPill';
import { TopBar } from './TopBar';
import { priceMood, priceText } from './village';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('village alerts', () => {
  it('tells the Ledger about steep prices and goods a tier cannot find', () => {
    const { session } = mockVillageSession();
    const m = session.mirror;
    m.market.value = {
      lines: m.market.value!.lines.map((l) => (l.good === 'bread' ? { ...l, price: l.base * 2 } : l)),
    };
    m.stocks.value = {
      // Wants are by family, so the town is out of every flavor of Wares.
      lines: m.stocks.value!.lines.map((l) =>
        content.goodById.get(l.good)?.family === 'wares' ? { ...l, stock: 0 } : l,
      ),
    };
    const ledger = alertsForLens(computeAlerts(m, [], { seat: 0 }), 'ledger', new Set());
    const price = ledger.find((a) => a.key === 'price-bread-dear');
    expect(price?.text).toContain('Bread is dear');
    expect(price?.action).toEqual({ kind: 'market', good: 'bread' });
    const wares = ledger.find((a) => a.key === 'tier-short-craftsfolk-wares');
    expect(wares?.text).toContain("Craftsfolk households can't find wares anywhere");
    // The Hearth hears none of it.
    const hearth = alertsForLens(computeAlerts(m, [], { seat: 0 }), 'hearth', new Set());
    expect(hearth.some((a) => a.key.startsWith('price-') || a.key.startsWith('tier-short'))).toBe(false);
    // Settlers want no Wares, so a town of Settlers hears nothing about them (day one said so).
    const town = m.town.value!;
    m.town.value = { ...town, tiers: (town.tiers ?? []).map((n, i) => (i === 0 ? n : 0)) };
    const settlers = alertsForLens(computeAlerts(m, [], { seat: 0 }), 'ledger', new Set());
    expect(settlers.some((a) => a.key === 'tier-short-settler-wares')).toBe(false);
  });

  // From the player's chair: three cider makers waiting read "the cider makers are waiting",
  // and a business resting till spring raises no alert at all.
  it('names makers waiting on a raw good in the plural, and lets resting businesses be', () => {
    const { session } = mockVillageSession();
    const m = session.mirror;
    m.stocks.value = {
      lines: m.stocks.value!.lines.map((l) => (l.good === 'fruit' ? { ...l, stock: 0 } : l)),
    };
    const makers = [...m.buildings.values()].filter((b) => b.stage === 'built').slice(0, 3);
    expect(makers).toHaveLength(3);
    for (const b of makers) {
      m.buildings.set(b.id, {
        ...b,
        def: 'workshop',
        trade: 'cider-maker',
        rt: { ...(b.rt ?? {}), status: BuildingStatus.missingInput } as typeof b.rt,
      });
    }
    const waiting = () =>
      alertsForLens(computeAlerts(m, [], { seat: 0 }), 'ledger', new Set()).find(
        (a) => a.key === 'trouble-input',
      );
    // Three waiting make one short town line; the sentence naming them is its tooltip.
    expect(waiting()?.text).toMatch(/^3 [a-z' ]+ wait on inputs$/);
    expect(waiting()?.title).toMatch(/No fruit in store\. The [a-z' ]+s are waiting\./);
    for (const b of makers) {
      const now = m.buildings.get(b.id)!;
      m.buildings.set(b.id, {
        ...now,
        rt: { ...now.rt!, status: BuildingStatus.missingInput | BuildingStatus.resting },
      });
    }
    expect(waiting()).toBeUndefined();
  });

  it('brings story letters, requests and plans from the partner, and an open Charter to both lanes', () => {
    const { session } = mockVillageSession(1, { charter: true });
    const m = session.mirror;
    m.charter.value = { ...mockCharter, ready: true };
    // Seat 1 reads: seat 0 asked for cheese; the plan is seat 1's own, so no plan alert.
    const all = computeAlerts(m, [], { seat: 1 });
    const letters = all.filter((a) => a.key.startsWith('story-pippa-quill'));
    expect(letters.map((a) => a.lens).sort()).toEqual(['hearth', 'ledger']);
    expect(letters[0]!.text).toBe('Two letters from Pippa Quill.');
    expect(all.find((a) => a.key === `request-${villageIds.request}`)).toMatchObject({ lens: 'ledger' });
    expect(all.some((a) => a.key.startsWith('plan-'))).toBe(false);
    expect(all.filter((a) => a.key.startsWith('charter-ready')).length).toBe(2);

    // Seat 0 has not seen seat 1's plan, and has read one letter.
    const mine = computeAlerts(m, [], { seat: 0, lettersRead: new Set(['pippa-quill:1']) });
    expect(mine.find((a) => a.key === `plan-${villageIds.plan}`)?.text).toContain('Bo sketched a plan');
    expect(mine.find((a) => a.key.startsWith('story-'))?.text).toBe('A letter from Pippa Quill.');
    expect(mine.some((a) => a.key.startsWith('request-'))).toBe(false);
  });
});

describe('the rank pennant', () => {
  it('shows the rank, with the next goal and its count in its hover, and opens the board', async () => {
    const { session } = mockVillageSession(0, { charter: true });
    view = await mount(h(TopBar, { session, onLeave: () => {} }));
    const chip = view.get('rank');
    expect(chip.textContent).toContain('Hamlet');
    const done = mockCharter.goals.filter((g) => g.done).length;
    expect(chip.title).toContain('Village Charter');
    expect(chip.title).toContain(`(${done} of ${mockCharter.goals.length} goals)`);
    for (const g of mockCharter.goals) expect(chip.title).toContain(g.text);
    await view.click('rank');
    expect(session.ui.panel.value).toBe('charter');
    await view.click('rank');
    expect(session.ui.panel.value).toBe(null);
  });

  it('puts the goal pill up only for a Charter ready to sign', async () => {
    const { session } = mockVillageSession(0, { charter: true });
    view = await mount(h(TopBar, { session, onLeave: () => {} }));
    expect(view.find('goal-pill')).toBeNull();
    session.mirror.charter.value = { ...mockCharter, ready: true };
    await settle();
    expect(view.get('goal-pill').textContent).toContain('Ready to sign');
    await view.click('goal-pill');
    expect(session.ui.panel.value).toBe('charter');
    await view.click('goal-pill');
    expect(session.ui.panel.value).toBe(null);
  });
});

describe('the goal pill', () => {
  const goal = (id: string, text: string, value: number, target: number) => ({
    id,
    text,
    lane: 'shared' as const,
    value,
    target,
    done: value >= target,
  });
  const charter = (goals: ReturnType<typeof goal>[], next: 'village' | null = 'village', ready = false) => ({
    ...mockCharter,
    next,
    ready,
    goals,
  });
  const trial = (status: TrialView['status']): TrialView => ({
    kind: 'winter',
    name: 'The First Winter',
    blurb: 'b',
    charter: 'village',
    season: 3,
    year: 0,
    status,
    measured: [],
  });

  it('picks the goal closest to done, ties in content order', () => {
    const c = charter([
      goal('a', '30 residents', 22, 30),
      goal('b', '5 wishes granted', 4, 5),
      goal('c', 'x', 4, 5),
    ]);
    expect(nextGoal(c)?.id).toBe('b');
    expect(goalLine(c, null, 0)?.text).toBe('Village Charter: 4 of 5 wishes granted');
    expect(goalLine(c, null, 0)).toMatchObject({
      name: 'Village Charter',
      words: '4 of 5 wishes granted',
      count: '0/3',
      tone: 'charter',
    });
  });

  it('says when the Charter is ready, then follows the trial, then rests', () => {
    const ready = goalLine(charter([goal('a', '1 thing', 1, 1)], 'village', true), null, 0);
    expect(ready?.text).toBe('The Charter is ready to sign');
    expect(ready).toMatchObject({
      name: 'Village Charter',
      words: 'Ready to sign',
      count: '1/1',
      ready: true,
    });
    const claimed = charter([], null);
    expect(goalLine(claimed, trial('upcoming'), 0)).toMatchObject({
      text: 'The First Winter: comes with the snow',
      name: 'The First Winter',
      words: 'comes with the snow',
      count: '',
      opens: 'trial',
      tone: 'trial',
    });
    expect(goalLine(claimed, trial('running'), 0)?.text).toContain('keep every home warm and fed');
    expect(goalLine(claimed, trial('running'), 0)?.words).toMatch(/^day \d+ of \d+, keep every home/);
    // Playtest item 13: once the winter is weathered the pill names the chapter and opens it.
    expect(goalLine(claimed, trial('passed'), 0)).toMatchObject({
      text: 'Village chapter complete',
      name: 'Read it again',
      words: 'Village chapter complete',
      opens: 'chapter',
      tone: 'rest',
    });
    expect(goalLine(claimed, trial('failed'), 0)).toMatchObject({
      opens: 'trial',
      words: 'not this time, it comes round again',
    });
    expect(goalLine(claimed, null, 0)?.text).toBe('The County has nothing more to ask, for now');
    expect(goalLine(claimed, null, 0)).toMatchObject({
      name: 'The County',
      words: 'Nothing more to ask, for now',
      tone: 'rest',
    });
  });
});

describe('plans', () => {
  it('reads a plan in words and knows where it lies', () => {
    const { session } = mockVillageSession();
    const items = [
      { cmd: { t: 'build.place', def: 'cottage', x: 50, z: 52, rot: 0 } as Command },
      { cmd: { t: 'build.place', def: 'cottage', x: 53, z: 52, rot: 0 } as Command },
      { cmd: { t: 'decor.place', def: 'bench', fx: 60 * 256, fz: 54 * 256, rot: 0 } as Command },
      {
        cmd: {
          t: 'road.paint',
          kind: 'lane',
          tiles: [
            [50, 51],
            [51, 51],
          ],
        } as Command,
      },
      { cmd: { t: 'build.remove', ids: [villageIds.buildings.wells[0]] } as Command },
    ];
    expect(planSummary(items)).toBe('2 cottages, a bench, 2 tiles of lane and 1 thing cleared away');
    expect(planCovers(items, session.mirror, 50, 52)).toBe(true);
    expect(planCovers(items, session.mirror, 70, 70)).toBe(false);
    const removal = shapesOf(items[4]!.cmd, session.mirror)[0]!;
    expect(removal).toMatchObject({ kind: 'rect', removal: true });
  });

  it('keeps building commands in the sketch while one is open, and lets the rest through', () => {
    const place: Command = { t: 'build.place', def: 'cottage', x: 50, z: 52, rot: 0 };
    const speed: Command = { t: 'time.setSpeed', speed: 2 };
    expect(sketchWith(null, place)).toBeNull();
    const sketch = sketchWith({ items: [], basedOn: null }, place);
    expect(sketch?.items).toEqual([{ cmd: place }]);
    expect(sketchWith(sketch, speed)).toBeNull();
  });

  it('edits a plan: items back as a sketch, one taken out, the command sent', () => {
    const a: Command = { t: 'build.place', def: 'cottage', x: 50, z: 52, rot: 0 };
    const b: Command = { t: 'tree.plant', species: 'oak', x: 4, z: 5 };
    const s = editSketch({ id: 9, items: [{ cmd: a }, { cmd: b }] });
    expect(s).toEqual({ basedOn: 9, items: [{ cmd: a }, { cmd: b }] });
    expect(withoutItem(s, 0).items).toEqual([{ cmd: b }]);
    expect(withoutItem(s, 5)).toBe(s);
    expect(editCommand(withoutItem(s, 0))).toEqual({ t: 'plan.edit', id: 9, items: [{ cmd: b }] });
    expect(editCommand({ items: [], basedOn: null })).toBeNull();
  });
});

describe('words and the minimap', () => {
  it('prices read as coins and moods', () => {
    expect(priceText(200)).toBe('2');
    expect(priceText(260)).toBe('2.6');
    expect(priceText(245)).toBe('2.45');
    expect(priceMood(400, 200)).toBe('steep');
    expect(priceMood(260, 200)).toBe('dear');
    expect(priceMood(200, 200)).toBe('fair');
    expect(priceMood(150, 200)).toBe('cheap');
    expect(priceMood(100, 200)).toBe('bargain');
  });

  it('paints roads, buildings and zones in their own inks', () => {
    const { session } = mockVillageSession();
    const data = new Uint8ClampedArray(MAP_SIZE * MAP_SIZE * 4);
    paintMinimap(session, data);
    const px = (x: number, z: number) => [...data.slice((z * MAP_SIZE + x) * 4, (z * MAP_SIZE + x) * 4 + 3)];
    const grass = px(10, 10);
    const lane = px(40, 50);
    const hall = px(35, 47);
    const shopLot = px(66, 52);
    expect(lane).not.toEqual(grass);
    expect(hall).not.toEqual(grass);
    expect(hall).not.toEqual(lane);
    expect(shopLot).not.toEqual(grass);
    expect(data[3]).toBe(255);
  });

  it('turns with the year: gold in autumn, white under snow, ice on a frozen river, the streets still plain', () => {
    const { session } = mockVillageSession();
    const m = session.mirror;
    const river = 3 * MAP_SIZE + 3;
    m.layers.water[river] = Water.riverDeep;
    const painted = (season: number, frozen = false) => {
      m.clock.value = { ...m.clock.value, season: season as 0 | 1 | 2 | 3 };
      m.weather.value = { ...(m.weather.value ?? mockWeather), frozen } as never;
      const data = new Uint8ClampedArray(MAP_SIZE * MAP_SIZE * 4);
      paintMinimap(session, data);
      const px = (i: number) => [...data.slice(i * 4, i * 4 + 3)] as [number, number, number];
      return { grass: px(10 * MAP_SIZE + 10), lane: px(50 * MAP_SIZE + 40), river: px(river) };
    };
    const summer = painted(1);
    const autumn = painted(2);
    const winter = painted(3);
    expect(autumn.grass[0]).toBeGreaterThan(summer.grass[0]);
    expect(Math.min(...winter.grass)).toBeGreaterThan(200);
    expect(winter.lane).toEqual(summer.lane);
    expect(winter.river).toEqual(summer.river);
    expect(painted(3, true).river[0]).toBeGreaterThan(winter.river[0] + 40);
  });
});
