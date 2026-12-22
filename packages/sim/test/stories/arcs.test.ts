// The clockmaker and the beekeeper (docs/build/cycle-p7h-stories.md, task 4). Every step of
// theirs has a part for the Hearth and a part for the Ledger: here each arc is walked through, and at
// every step neither part is met before it is done, the Hearth's alone does not close the step, and
// both together do. Their arrivals are staged behind the earlier arcs, the clockmaker's finished row
// is what the chime reads, and story state is the same for the same seed.
import { content, type Condition, type StoryArc } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/conditions';
import { codePredicates } from '../../src/conditions/code';
import type { Building, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { insertBuilding } from '../../src/state/place';
import { achievable } from '../../src/systems/hearth/wishes/achievable';
import { dayIndex } from '../../src/systems/residents/time';
import {
  announceParts,
  advanceStories,
  SETTLE_TICKS,
  STEP_GAP,
  storyBinding,
} from '../../src/systems/stories';
import { decorBy, fitted, storiesFinished, storySettled } from '../../src/systems/stories/predicates';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { storyView } from '../../src/view/village';
import { villageFixture, type VillageFixture } from '../fixtures/village';
import { eventsOf, placeDecorNear, resident, skip, skipToHour } from '../lives/helpers';

const NEW = ['beekeeper', 'clockmaker'] as const;
const arcOf = (id: string): StoryArc => content.storyById.get(id)!;
const G = (id: string) => content.goodIndex.get(id)!;

interface Scene {
  f: VillageFixture;
  s: WorldState;
  ctx: SimCtx;
  home: () => Building;
}

function put(s: WorldState, def: string, x: number, z: number, extra: { trade?: string; lot?: number } = {}) {
  return insertBuilding(s, null, content.buildingById.get(def)!, x, z, 0, 0, { site: false, ...extra });
}

const first = (s: WorldState, def: string) => s.buildings.find((b) => b.def === def)!;
const markets = (s: WorldState) =>
  s.buildings.filter((b) => content.buildingById.get(b.def)?.tags?.includes('market'));
const near = (s: WorldState, def: string, b: Building, r: number, n = 1) => {
  for (let i = 0; i < n; i++) expect(placeDecorNear(s, def, b.x, b.z, r), `${def} by ${b.def}`).toBe(true);
};

/** What each lane does for each step, in order: [the Hearth's part, the Ledger's part]. */
const PARTS: Record<string, [hearth: (t: Scene) => void, ledger: (t: Scene) => void][]> = {
  beekeeper: [
    [
      ({ s }) => near(s, 'flower-bed', first(s, 'apiary'), 2, 3),
      ({ s }) => put(s, 'farmstead', 116, 72, { trade: 'orchard', lot: 901 }),
    ],
    [
      ({ s }) => near(s, 'bench', first(s, 'apiary'), 2),
      ({ s }) => near(s, 'rain-barrel', first(s, 'apiary'), 2),
    ],
    [
      ({ s }) => put(s, 'apiary', 122, 66),
      ({ s, f }) => (findById(s.buildings, f.b.storehouses[0])!.rt!.store[G('honey')] = 12),
    ],
    [
      ({ s }) => {
        for (const m of markets(s)) near(s, 'skep-stand', m, 2);
      },
      ({ s }) => {
        for (const m of markets(s)) m.rt!.store[G('honey')] = 2;
      },
    ],
    [
      ({ s }) =>
        near(
          s,
          'bench',
          s.buildings.find((b) => b.trade === 'orchard')!,
          2,
        ),
      ({ s }) => {
        // On offer: a household saw both on a shelf in reach today (the market's sightings).
        for (const m of markets(s)) m.rt!.store[G('cider')] = 3;
        const h = s.households[0]!;
        h.seen = content.goods.map(() => -1);
        for (const g of ['honey', 'cider']) h.seen[G(g)] = dayIndex(s.tick);
        skip(s, 1);
      },
    ],
  ],
  clockmaker: [
    [
      ({ s }) => {
        for (const m of markets(s)) near(s, 'lantern', m, 2);
      },
      ({ s }) => {
        for (const m of markets(s))
          for (const g of ['bread', 'vegetables', 'fish', 'cheese', 'cider']) m.rt!.store[G(g)] = 4;
      },
    ],
    [
      ({ s }) => {
        near(s, 'bench', first(s, 'town-hall'), 3, 2);
        // The sundial is a shared piece: either seat may set it. Here the Hearth does.
        near(s, 'sundial', first(s, 'town-hall'), 3);
      },
      ({ s }) => near(s, 'weathervane', first(s, 'town-hall'), 3),
    ],
    [
      ({ s }) => (first(s, 'town-hall').rt!.modules = [['top', 'tower']]),
      ({ s }) => put(s, 'trading-post', 110, 70),
    ],
    [({ s }) => near(s, 'lantern', first(s, 'town-hall'), 4, 4), ({ s }) => put(s, 'cart-shed', 122, 72)],
  ],
};

/** Only `arc` is still to come: the others count as told already. */
function only(s: WorldState, arc: string): void {
  for (const st of s.stories) {
    if (st.arc === arc) continue;
    st.residentId = 999_999;
    st.step = arcOf(st.arc).steps.length;
  }
}

function scene(arc: string): Scene {
  const f = villageFixture();
  const s = f.state;
  only(s, arc);
  // A vacant home for the character, east of the river.
  put(s, 'cottage', 110, 80);
  if (arc === 'beekeeper') put(s, 'apiary', 116, 66);
  // The fixture's shelves are full: the clockmaker's first letter finds them bare.
  if (arc === 'clockmaker')
    for (const b of s.buildings)
      if (content.buildingById.get(b.def)?.tags?.includes('outlet')) b.rt?.store.fill(0);
  // Stone and timber for the pieces the letters ask for (two kinds: still short of the five).
  if (arc === 'clockmaker')
    for (const g of ['stone', 'timber']) findById(s.buildings, f.b.storehouses[0])!.rt!.store[G(g)] = 60;
  const st = s.stories.find((x) => x.arc === arc)!;
  const home = () =>
    findById(s.buildings, findById(s.households, resident(s, st.residentId).householdId)!.homeId)!;
  return { f, s, ctx: createTickCtx(s), home };
}

const flat = (c: Condition): Condition[] => ('all' in c ? c.all.flatMap(flat) : [c]);

describe('P7H: the two arcs are written for both lanes', () => {
  it('appends them to the stories list, four to six steps each, every goal an `all` of two parts or more', () => {
    // Arcs are appended, never moved: the captain came after these two.
    expect(content.stories.map((a) => a.id).slice(5, 7)).toEqual(['beekeeper', 'clockmaker']);
    for (const id of NEW) {
      const arc = arcOf(id);
      expect(arc.steps.length, id).toBeGreaterThanOrEqual(4);
      expect(arc.steps.length, id).toBeLessThanOrEqual(6);
      expect(PARTS[id]).toHaveLength(arc.steps.length);
      for (const step of arc.steps) {
        expect('all' in step.goal && step.goal.all.length >= 2, step.hint).toBe(true);
        expect(step.hint).toMatch(/The Hearth: .+ The Ledger: /);
        for (const p of flat(step.goal))
          if ('code' in p) expect(codePredicates.has(p.code), p.code).toBe(true);
      }
      for (const text of [
        arc.hello,
        arc.finale.letter,
        arc.character.bio,
        ...arc.steps.flatMap((x) => [x.letter, x.hint]),
      ])
        expect(text).not.toMatch(/—|–/);
    }
  });

  for (const id of NEW) {
    const arc = arcOf(id);
    const who = `${arc.character.given} ${arc.character.family}`;
    it(`${who}: each step waits for both lanes, and the arc reaches its finale`, () => {
      const t = scene(id);
      const { s, ctx } = t;
      const st = s.stories.find((x) => x.arc === id)!;
      skipToHour(s, 10);
      expect(advanceStories(s, ctx)).toBe(id);
      const r = resident(s, st.residentId);
      expect(r.species).toBe(arc.character.species);
      expect(r.story).toBe(id);
      skip(s, SETTLE_TICKS);
      expect(advanceStories(s, ctx)).toBe(id);
      expect(st.step).toBe(0);

      arc.steps.forEach((step, i) => {
        const bind = storyBinding(s, r);
        const [hearth, ledger] = PARTS[id]![i]!;
        // Nothing a goal names is out of reach when its letter comes (a locked piece is unlocked first).
        expect(achievable(s, step.goal), `${id} step ${i} can be met`).toBe(true);
        skip(s, STEP_GAP);
        expect(evaluate(s, step.goal, bind), `${id} step ${i} is not met on arrival`).toBe(false);
        hearth(t);
        // The Hearth's part alone: the step stays open, however long it waits.
        expect(evaluate(s, step.goal, bind), `${id} step ${i} with the Hearth's part only`).toBe(false);
        expect(advanceStories(s, ctx)).toBeNull();
        expect(st.step).toBe(i);
        const open = flat(step.goal).filter((p) => !evaluate(s, p, bind));
        expect(open.length, `${id} step ${i} leaves the Ledger a part`).toBeGreaterThanOrEqual(1);
        ledger(t);
        // And what was left was the Ledger's alone: it was not met by the Hearth's doing.
        for (const p of open) expect(evaluate(s, p, bind), JSON.stringify(p)).toBe(true);
        expect(advanceStories(s, ctx), `${id} step ${i}`).toBe(id);
        expect(st.step).toBe(i + 1);
        for (const u of step.reward.unlock ?? []) expect(s.hearth.unlocked).toContain(u);
      });
      for (const u of arc.finale.unlock ?? []) expect(s.hearth.unlocked).toContain(u);
      const letters = eventsOf(ctx.events, 'story.step').map((e) => e.letter);
      expect(letters).toHaveLength(arc.steps.length + 2);
      for (const l of letters) expect(l.text).not.toMatch(/\{\w+\}/);
      expect(s.chronicle.some((c) => c.kind === 'story-finale' && c.text.includes(who))).toBe(true);
      skip(s, STEP_GAP);
      expect(advanceStories(s, ctx)).toBeNull();
    });
  }

  it("the clockmaker's finished row is what the chime reads: step equal to steps on the view", () => {
    const t = scene('clockmaker');
    const { s, ctx } = t;
    const st = s.stories.find((x) => x.arc === 'clockmaker')!;
    const done = () => {
      const v = storyView(s, st);
      return v.residentId !== 0 && v.step >= v.steps;
    };
    expect(done()).toBe(false);
    skipToHour(s, 10);
    advanceStories(s, ctx);
    skip(s, SETTLE_TICKS);
    advanceStories(s, ctx);
    for (const [hearth, ledger] of PARTS.clockmaker!) {
      expect(done()).toBe(false);
      hearth(t);
      ledger(t);
      skip(s, STEP_GAP);
      expect(advanceStories(s, ctx)).toBe('clockmaker');
    }
    expect(done()).toBe(true);
    const last = eventsOf(ctx.events, 'story.step').at(-1)!;
    expect(last.s).toMatchObject({ arc: 'clockmaker', step: 4, steps: 4 });
    expect(s.hearth.unlocked).toContain('street-clock');
    // His third step gave the Carts innovation, so the Cart Shed his fourth asks for can be built.
    expect(s.innovations.find((x) => x.id === 'carts')!.unlockedTick).toBeGreaterThanOrEqual(0);
  });
});

describe('P7H: arrivals are staged', () => {
  it('the beekeeper comes to a Village that keeps bees, and lets the herbalist and the stonemason go first', () => {
    const f = villageFixture();
    const s = f.state;
    const arrival = arcOf('beekeeper').arrival;
    // The fixture is a Village with no bees and no autumn: nobody is ready.
    expect(evaluate(s, arrival, {})).toBe(false);
    put(s, 'apiary', 116, 66);
    expect(evaluate(s, arrival, {})).toBe(true);
    // Hives on Farmland count as bees kept, too.
    s.buildings = s.buildings.filter((b) => b.def !== 'apiary');
    expect(evaluate(s, arrival, {})).toBe(false);
    put(s, 'farmstead', 116, 72, { trade: 'hives', lot: 902 });
    expect(evaluate(s, arrival, {})).toBe(true);
    // The stonemason is ready and has no home yet: she waits her turn.
    put(s, 'quarry', 126, 60);
    s.threats.history.push({ tick: 0, band: 'small', side: 'n', stolen: 0, captured: 0, repelled: true });
    expect(evaluate(s, arcOf('stonemason').arrival, {})).toBe(true);
    expect(storySettled(s, {}, [], 'stonemason')).toBe(false);
    expect(evaluate(s, arrival, {})).toBe(false);
    // Once he has moved in she is free to come.
    s.stories.find((x) => x.arc === 'stonemason')!.residentId = 999_999;
    expect(storySettled(s, {}, [], 'stonemason')).toBe(true);
    expect(evaluate(s, arrival, {})).toBe(true);
  });

  it('the clockmaker comes once a story is finished, after the beekeeper if she is waiting', () => {
    const f = villageFixture();
    const s = f.state;
    const arrival = arcOf('clockmaker').arrival;
    expect(storiesFinished(s, {}, [])).toBe(false);
    expect(evaluate(s, arrival, {})).toBe(false);
    const inv = s.stories.find((x) => x.arc === 'inventor')!;
    inv.residentId = 999_999;
    inv.step = arcOf('inventor').steps.length - 1;
    expect(storiesFinished(s, {}, [])).toBe(false);
    inv.step = arcOf('inventor').steps.length;
    expect(storiesFinished(s, {}, [])).toBe(true);
    expect(storiesFinished(s, {}, [['atLeast', 2]])).toBe(false);
    expect(evaluate(s, arrival, {})).toBe(true);
    // Or once the Market Square stands, so a pair who finish no story still meet him.
    inv.step = 0;
    expect(evaluate(s, arrival, {})).toBe(false);
    put(s, 'market-square', 110, 74);
    expect(evaluate(s, arrival, {})).toBe(true);
    put(s, 'apiary', 116, 66);
    expect(evaluate(s, arcOf('beekeeper').arrival, {})).toBe(true);
    expect(evaluate(s, arrival, {})).toBe(false);
  });

  it('with one empty home and both ready, they move in one after the other, never two at once', () => {
    const f = villageFixture();
    const s = f.state;
    only(s, '');
    for (const id of NEW)
      Object.assign(
        s.stories.find((x) => x.arc === id)!,
        { residentId: 0, step: -1 },
      );
    put(s, 'apiary', 116, 66);
    put(s, 'cottage', 110, 80);
    const ctx = createTickCtx(s);
    skipToHour(s, 10);
    expect(advanceStories(s, ctx)).toBe('beekeeper');
    const arrived = () =>
      s.stories.filter((x) => NEW.includes(x.arc as never) && x.residentId).map((x) => x.arc);
    expect(arrived()).toEqual(['beekeeper']);
    // The clockmaker is ready now, and takes the next home that stands empty.
    expect(evaluate(s, arcOf('clockmaker').arrival, {})).toBe(true);
    put(s, 'cottage', 114, 80);
    skip(s, SETTLE_TICKS);
    const moved = [advanceStories(s, ctx), advanceStories(s, ctx)];
    expect(moved.sort()).toEqual(['beekeeper', 'clockmaker']);
    expect(arrived()).toEqual(['beekeeper', 'clockmaker']);
  });
});

describe('P7H: a step told in parts', () => {
  it('the view carries each part with its tick, and a change is announced once, with no letter', () => {
    const t = scene('beekeeper');
    const { s, ctx } = t;
    const st = s.stories.find((x) => x.arc === 'beekeeper')!;
    skipToHour(s, 10);
    advanceStories(s, ctx);
    skip(s, SETTLE_TICKS);
    advanceStories(s, ctx);
    const step = arcOf('beekeeper').steps[0]!;
    expect(storyView(s, st).parts).toEqual(
      step.parts!.map((p) => ({ lane: p.lane, text: p.text, done: false })),
    );
    const updates = () => eventsOf(ctx.events, 'story.updated');
    announceParts(s, ctx);
    expect(updates()).toHaveLength(0);
    PARTS.beekeeper![0]![0](t);
    expect(storyView(s, st).parts!.map((p) => [p.lane, p.done])).toEqual([
      ['hearth', true],
      ['ledger', false],
    ]);
    announceParts(s, ctx);
    announceParts(s, ctx);
    expect(updates()).toHaveLength(1);
    expect(updates()[0]!.s.parts!.map((p) => p.done)).toEqual([true, false]);
    // Undone again (the apiary is no longer standing): the tick comes off, and that is announced too.
    first(s, 'apiary').stage = 'construction';
    announceParts(s, ctx);
    expect(updates()).toHaveLength(2);
    expect(updates()[1]!.s.parts!.every((p) => !p.done)).toBe(true);
    // An arc with no parts never sends one, and a finished arc carries none.
    st.step = arcOf('beekeeper').steps.length;
    expect(storyView(s, st).parts).toBeUndefined();
    expect(
      storyView(
        s,
        s.stories.find((x) => x.arc === 'inventor')!,
      ).parts,
    ).toBeUndefined();
  });
});

describe('P7H: the goals’ predicates', () => {
  it('decorBy counts pieces by tag or id within reach of a building answering to a def, trade or tag', () => {
    const f = villageFixture();
    const s = f.state;
    const hall = first(s, 'town-hall');
    const two: [string, number][] = [
      ['within', 3],
      ['atLeast', 2],
    ];
    expect(decorBy(s, {}, two, 'seat:town-hall')).toBe(false);
    near(s, 'bench', hall, 2);
    expect(decorBy(s, {}, [['within', 3]], 'seat:town-hall')).toBe(true);
    expect(decorBy(s, {}, [['within', 3]], 'bench:town-hall')).toBe(true);
    expect(decorBy(s, {}, two, 'seat:town-hall')).toBe(false);
    near(s, 'bench', hall, 2);
    expect(decorBy(s, {}, two, 'seat:town-hall')).toBe(true);
    // No such host, a host still going up, and a ref that is not a pair.
    expect(decorBy(s, {}, [], 'seat:apiary')).toBe(false);
    hall.stage = 'construction';
    expect(decorBy(s, {}, two, 'seat:town-hall')).toBe(false);
    hall.stage = 'built';
    expect(decorBy(s, {}, [], 'seat')).toBe(false);
    expect(decorBy(s, {}, [], undefined)).toBe(false);
    // A business answers to its trade.
    const farm = put(s, 'farmstead', 116, 72, { trade: 'orchard', lot: 903 });
    expect(decorBy(s, {}, [], 'seat:orchard')).toBe(false);
    near(s, 'bench', farm, 2);
    expect(decorBy(s, {}, [], 'seat:orchard')).toBe(true);
  });

  it('fitted reads a module on a built host', () => {
    const s = villageFixture().state;
    expect(fitted(s, {}, [], 'tower:town-hall')).toBe(false);
    first(s, 'town-hall').rt!.modules = [['top', 'tower']];
    expect(fitted(s, {}, [], 'tower:town-hall')).toBe(true);
    expect(fitted(s, {}, [], 'arcade:town-hall')).toBe(false);
  });
});

describe('P7H: determinism', () => {
  it('the same fixture walked the same way ends in the same state', () => {
    const walk = () => {
      const t = scene('beekeeper');
      const { s, ctx } = t;
      skipToHour(s, 10);
      advanceStories(s, ctx);
      skip(s, SETTLE_TICKS);
      advanceStories(s, ctx);
      for (const [hearth, ledger] of PARTS.beekeeper!) {
        hearth(t);
        ledger(t);
        skip(s, STEP_GAP);
        advanceStories(s, ctx);
      }
      return { hash: hashState(s), stories: JSON.stringify(s.stories) };
    };
    const a = walk();
    const b = walk();
    expect(a.stories).toBe(b.stories);
    expect(a.hash).toBe(b.hash);
  });
});
