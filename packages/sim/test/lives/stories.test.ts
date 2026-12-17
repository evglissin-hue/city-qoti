// Story arcs (C4D): each arc can be completed in the village fixture, from arrival to finale, with
// every letter rendered from content (deterministic text, {town} filled in), rewards paid and the
// money invariant kept. Goals are met by changing the fixture directly (a Forester's Lodge by the
// river, a request resolved, lanterns by the door), then advanceStories runs as the hourly pass would. The
// school and the Trading Post are stand-in defs until C4C's buildings land.
import { content, type StoryArc } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { ResidentFlags, TICKS_PER_DAY } from '../../src/constants';
import { ensureSeat } from '../../src/commands/seat';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { canPlaceBuilding } from '../../src/rules/building';
import { createStateReader } from '../../src/map/reader';
import { insertBuilding } from '../../src/state/place';
import { worldIndex } from '../../src/state/worldIndex';
import { unlockInnovation } from '../../src/systems/innovations/api';
import { morningPass } from '../../src/systems/residents/lifecycle';
import { advanceStories, announceParts, SETTLE_TICKS, STEP_GAP, stories } from '../../src/systems/stories';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { storyView } from '../../src/view/village';
import { tickAt } from '../fixtures/seasonsPlace';
import { villageFixture, type VillageFixture } from '../fixtures/village';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import {
  eventsOf,
  exec,
  placeDecorNear,
  placeTest,
  resident,
  skip,
  skipToHour,
  testDef,
  withTestBuilding,
} from './helpers';

interface Scene {
  f: VillageFixture;
  s: WorldState;
  ctx: SimCtx;
  /** The character's home. */
  home: () => { x: number; z: number };
}

const fill = (s: WorldState, text: string) => text.split('{town}').join(s.settings.townName);

/** What the town does to meet each step's goal, in order. */
const SATISFY: Record<string, ((t: Scene) => void)[]> = {
  inventor: [
    ({ s }) => {
      // R1D: a baker's business grown on a lot (in a windmill's reach by its trade).
      insertBuilding(s, null, content.buildingById.get('workshop')!, 106, 64, 0, 0, {
        site: false,
        trade: 'baker',
        lot: 801,
      });
    },
    ({ s, home }) => {
      expect(placeDecorNear(s, 'lantern', home().x, home().z, 2)).toBe(true);
    },
    ({ s }) => {
      // A Forester's Lodge within three tiles of the river (x 100).
      insertBuilding(s, null, content.buildingById.get('foresters-lodge')!, 97, 60, 0, 0, { site: false });
    },
    ({ s }) => {
      // R1D: three trades among the workshops the town grew: the baker, a weaver and a chandler.
      const workshop = content.buildingById.get('workshop')!;
      insertBuilding(s, null, workshop, 110, 64, 0, 0, { site: false, trade: 'weaver', lot: 802 });
      insertBuilding(s, null, workshop, 114, 64, 0, 0, { site: false, trade: 'chandler', lot: 803 });
    },
    ({ s, ctx }) => {
      unlockInnovation(s, ctx, 'wheelbarrows');
    },
  ],
  // C5A: Mother Thornbury's winter lessons.
  herbalist: [
    ({ s, home }) => {
      // R1D: a garden bed by her door.
      expect(placeBuildingNear(s, 'garden-bed', home().x, home().z, 3)).toBe(true);
    },
    ({ s, f }) => {
      findById(s.buildings, f.b.storehouses[0])!.rt!.store[content.goodIndex.get('firewood')!] = 60;
    },
    ({ s }) => {
      insertBuilding(s, null, content.buildingById.get('bath-house')!, 116, 66, 0, 0, { site: false });
    },
    ({ s, f }) => {
      insertBuilding(s, null, content.buildingById.get('foresters-lodge')!, 122, 60, 0, 0, { site: false });
      insertBuilding(s, null, content.buildingById.get('foresters-lodge')!, 122, 66, 0, 0, { site: false });
      findById(s.buildings, f.b.storehouses[0])!.rt!.store[content.goodIndex.get('firewood')!] = 100;
    },
    ({ s }) => {
      insertBuilding(s, null, content.buildingById.get('herbalist')!, 116, 72, 0, 0, { site: false });
    },
  ],
  stonemason: [
    ({ s }) => {
      for (let x = 116; x < 122; x++)
        insertBuilding(s, null, content.buildingById.get('palisade')!, x, 60, 0, 0, { site: false });
    },
    ({ s }) => {
      insertBuilding(s, null, content.buildingById.get('watch-house')!, 116, 66, 0, 0, { site: false });
    },
    ({ s, f }) => {
      s.watch.members = f.residents.slice(0, 2).sort((a, b) => a - b);
      s.watch.posture = [62 * 192 + 118];
    },
    ({ s }) => {
      const b = insertBuilding(s, null, content.buildingById.get('stone-wall')!, 116, 72, 0, 0, {
        site: false,
      });
      b.rt!.modules = [['wall', 'ivy']];
    },
    ({ s }) => {
      const i = s.map.water.findIndex((w) => w > 0);
      s.map.road[i] = 1;
    },
  ],
  merchant: [
    ({ s }) => {
      // R1D: three kinds of Food on every stall, so the one nearest her has them.
      for (const b of s.buildings)
        if (content.buildingById.get(b.def)?.tags?.includes('market'))
          for (const g of ['bread', 'vegetables', 'fish']) b.rt!.store[content.goodIndex.get(g)!] = 5;
    },
    ({ s }) => {
      // A pattern site both seats had a hand in.
      s.hearth.sites.push({
        pattern: 'reading-nook',
        anchor: 0,
        members: [],
        tiles: [],
        seats: [0, 1],
        tick: s.tick,
      });
    },
    ({ s }) => {
      expect(placeDecorNear(s, 'bench', 77, 51, 1)).toBe(true);
      expect(placeDecorNear(s, 'flower-bed', 77, 52, 1)).toBe(true);
      expect(placeDecorNear(s, 'flower-bed', 77, 52, 1)).toBe(true);
    },
    ({ s }) => {
      // The fixture is a village already; R1D: the square comes in the same letter.
      insertBuilding(s, null, content.buildingById.get('market-square')!, 110, 74, 0, 0, { site: false });
    },
    ({ s }) => {
      placeTest(s, content.buildingById.get('test-post')!, 110, 70);
    },
    ({ s }) => {
      // R1D: a neighbor's deal on the season plan.
      s.seasonPlan.deal = 'millhaven:materials:buy';
    },
  ],
  musician: [
    ({ s, home }) => {
      const { x, z } = home();
      for (let dz = -5; dz <= 6; dz++)
        for (let dx = -5; dx <= 6; dx++) s.map.charm[(z + dz) * 192 + x + dx] = 40;
    },
    ({ f, s }) => {
      expect(exec(s, { t: 'plan.approve', id: f.plan }, 1)).toBe(true);
    },
    ({ s }) => {
      s.village.weddings = 1;
    },
    ({ s }) => {
      discover(s, 4);
    },
    ({ s, home }) => {
      for (let i = 0; i < 4; i++) expect(placeDecorNear(s, 'lantern', home().x, home().z, 4)).toBe(true);
    },
  ],
};

/** R1D: puts a building on the first free spot within `r` tiles of (x, z). */
function placeBuildingNear(s: WorldState, def: string, x: number, z: number, r: number): boolean {
  const d = content.buildingById.get(def)!;
  const reader = createStateReader(s, worldIndex(s).decorGrid);
  const spots: [number, number][] = [];
  for (let dz = -r - 1; dz <= r; dz++) for (let dx = -r - 1; dx <= r; dx++) spots.push([dx, dz]);
  // Nearest first: a corner spot is further than it looks (distances are a rounded disk).
  spots.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
  for (const [dx, dz] of spots) {
    if (!canPlaceBuilding(reader, d, x + dx, z + dz, 0).ok) continue;
    insertBuilding(s, null, d, x + dx, z + dz, 0, 0, { site: false });
    return true;
  }
  return false;
}

/** A second vacant home (the fixture has one, the grown cottage), east of the river. */
function spareHome(s: WorldState): void {
  insertBuilding(s, null, content.buildingById.get('cottage')!, 110, 80, 0, 0, { site: false });
}

function discover(s: WorldState, n: number): void {
  for (const p of content.patterns) {
    if (s.hearth.discovered.length >= n) return;
    if (s.hearth.discovered.some((d) => d.pattern === p.id)) continue;
    s.hearth.discovered.push({ pattern: p.id, tick: s.tick, seat: 0, together: false, anchor: 0 });
  }
}

/** Only `arc` is still to come: the others count as told already. */
function only(s: WorldState, arc: string): void {
  for (const st of s.stories) {
    if (st.arc === arc) continue;
    st.residentId = 999_999;
    st.step = content.storyById.get(st.arc)!.steps.length;
  }
}

function lettersOf(ctx: SimCtx) {
  return eventsOf(ctx.events, 'story.step').map((e) => e.letter);
}

describe('story arcs', () => {
  // C5.0: the I3 arcs (herbalist C5A, stonemason C5D) are appended as stubs until their tracks write them.
  // P7H: the clockmaker and the beekeeper are walked through in test/p7h (each step by both lanes).
  const written = (content.stories as StoryArc[]).filter((a) => a.steps.length > 0 && SATISFY[a.id]);

  it('ships the I2 arcs of four to six steps first, then the I3 arcs appended', () => {
    expect(content.stories.map((a) => a.id)).toEqual([
      'inventor',
      'merchant',
      'musician',
      'herbalist',
      'stonemason',
      'beekeeper',
      'clockmaker',
    ]);
    for (const a of written) {
      expect(a.steps.length, a.id).toBeGreaterThanOrEqual(4);
      expect(a.steps.length, a.id).toBeLessThanOrEqual(6);
    }
    expect(SATISFY.inventor).toHaveLength(content.storyById.get('inventor')!.steps.length);
  });

  for (const arc of written) {
    const who = `${arc.character.given} ${arc.character.family}`;
    it(`${who}: arrives, writes every letter and reaches the finale`, () => {
      const restore = withTestBuilding(testDef('test-post', ['trading-post']));
      try {
        const f = villageFixture();
        const s = f.state;
        only(s, arc.id);
        discover(s, 2);
        spareHome(s);
        const ctx = createTickCtx(s);
        const before = moneySnapshot(s);
        const st = s.stories.find((x) => x.arc === arc.id)!;
        const home = () => {
          const r = resident(s, st.residentId);
          const b = findById(s.buildings, findById(s.households, r.householdId)!.homeId)!;
          return { x: b.x, z: b.z };
        };
        const scene: Scene = { f, s, ctx, home };
        // C5A: Mother Thornbury comes in the autumn.
        if (arc.id === 'herbalist') s.tick = tickAt(1, 2, 2, 8);
        // C5D: Barnaby Ashcombe comes once a raid has been telegraphed (or one has come).
        if (arc.id === 'stonemason')
          insertBuilding(s, null, content.buildingById.get('quarry')!, 126, 60, 0, 0, { site: false });
        if (arc.id === 'stonemason')
          s.threats.history.push({
            tick: 0,
            band: 'small',
            side: 'n',
            stolen: 0,
            captured: 0,
            repelled: true,
          });
        skipToHour(s, 10);

        // Arrival: a household of one, marked as a story character, and the hello letter.
        expect(advanceStories(s, ctx)).toBe(arc.id);
        const r = resident(s, st.residentId);
        expect(r.given).toBe(arc.character.given);
        expect(r.family).toBe(arc.character.family);
        expect(r.species).toBe(arc.character.species);
        expect(r.traits).toEqual(arc.character.traits);
        expect(r.story).toBe(arc.id);
        expect(r.flags & ResidentFlags.story).toBeTruthy();
        expect(findById(s.households, r.householdId)!.members).toEqual([r.id]);
        expect(s.chronicle.some((c) => c.kind === 'story-arrived' && c.text.includes(who))).toBe(true);
        expect(lettersOf(ctx).at(-1)).toMatchObject({ step: -1, text: fill(s, arc.hello), from: who });

        // A few hours later the first step opens.
        expect(advanceStories(s, ctx)).toBeNull();
        skip(s, SETTLE_TICKS);
        expect(advanceStories(s, ctx)).toBe(arc.id);
        expect(st.step).toBe(0);
        expect(lettersOf(ctx).at(-1)!.text).toBe(fill(s, arc.steps[0]!.letter));

        arc.steps.forEach((step, i) => {
          SATISFY[arc.id]![i]!(scene);
          // Never two letters back to back, even when the goal is already met.
          expect(advanceStories(s, ctx)).toBeNull();
          skip(s, STEP_GAP);
          expect(advanceStories(s, ctx), `${arc.id} step ${i}`).toBe(arc.id);
          expect(st.step).toBe(i + 1);
          const next = i + 1 < arc.steps.length ? arc.steps[i + 1]!.letter : arc.finale.letter;
          expect(lettersOf(ctx).at(-1)!.text).toBe(fill(s, next));
          for (const u of step.reward.unlock ?? []) expect(s.hearth.unlocked).toContain(u);
          for (const id of step.reward.innovation ?? []) {
            expect(s.innovations.find((x) => x.id === id)!.unlockedTick).toBeGreaterThanOrEqual(0);
          }
        });
        for (const u of arc.finale.unlock ?? []) expect(s.hearth.unlocked).toContain(u);
        expect(s.chronicle.some((c) => c.kind === 'story-finale' && c.text.includes(who))).toBe(true);
        expect(r.bond).toBeGreaterThanOrEqual(3);
        expect(lettersOf(ctx)).toHaveLength(arc.steps.length + 2);
        for (const l of lettersOf(ctx)) expect(l.text).not.toMatch(/\{\w+\}/);
        // Finished: nothing more to send.
        skip(s, STEP_GAP);
        expect(advanceStories(s, ctx)).toBeNull();
        expectMoneyInvariant(before, s);
      } finally {
        restore();
      }
    });
  }

  it('Odette asks one founder for a pattern of their own, and a pair for both hands on one', () => {
    const f = villageFixture();
    const s = f.state;
    only(s, 'merchant');
    spareHome(s);
    const ctx = createTickCtx(s);
    const st = s.stories.find((x) => x.arc === 'merchant')!;
    const step = content.storyById.get('merchant')!.steps[1]!;
    expect(step.solo).toBeDefined();
    // A valley only seat 0 ever joined, with no pattern found yet.
    s.seats = [];
    ensureSeat(s, 0);
    s.hearth.discovered = [];
    s.hearth.sites = [];
    skipToHour(s, 10);
    expect(advanceStories(s, ctx)).toBe('merchant');
    skip(s, SETTLE_TICKS);
    expect(advanceStories(s, ctx)).toBe('merchant');
    SATISFY.merchant![0]!({ f, s, ctx, home: () => ({ x: 0, z: 0 }) });
    skip(s, STEP_GAP);
    expect(advanceStories(s, ctx)).toBe('merchant');
    expect(st.step).toBe(1);
    skip(s, STEP_GAP);

    // One seat: the solo hint, and the solo goal (a pattern discovered), not met yet.
    expect(storyView(s, st).hint).toBe(step.solo!.hint);
    announceParts(s, ctx);
    expect(eventsOf(ctx.events, 'story.updated')).toHaveLength(0);
    expect(advanceStories(s, ctx)).toBeNull();

    // A partner joins: the step's own hint and goal are back, and the clients are told.
    ensureSeat(s, 1);
    discover(s, 1);
    expect(storyView(s, st).hint).toBe(step.hint);
    announceParts(s, ctx);
    expect(eventsOf(ctx.events, 'story.updated').map((e) => e.s.hint)).toEqual([step.hint]);
    expect(advanceStories(s, ctx)).toBeNull();

    // In the valley of one seat the same pattern is enough, and the next letter comes.
    s.seats = s.seats.slice(0, 1);
    expect(advanceStories(s, ctx)).toBe('merchant');
    expect(st.step).toBe(2);
    expect(lettersOf(ctx).at(-1)!.text).toBe(fill(s, content.storyById.get('merchant')!.steps[2]!.letter));
  });

  it('waits for a vacant home, sends one letter an hour, and only by day', () => {
    const f = villageFixture();
    const s = f.state;
    // One vacant home is not enough: characters never take the last one.
    s.households.push({
      id: s.nextId++,
      family: 'Lodger',
      members: [],
      homeId: f.b.grown,
      pantry: s.households[0]!.pantry.map(() => 0),
      recentFoods: [],
      savings: 0,
      tier: 'settler',
      arrivedDay: 0,
      lowMoodDays: 0,
    });
    const ctx = createTickCtx(s);
    skipToHour(s, 10);
    expect(advanceStories(s, ctx)).toBeNull();
    s.households.pop();
    spareHome(s);
    // The hourly pass at night does nothing; by day the inventor arrives, alone.
    skipToHour(s, 23);
    stories.tick(s, ctx);
    expect(s.stories.every((x) => x.residentId === 0)).toBe(true);
    skipToHour(s, 9);
    stories.tick(s, ctx);
    expect(s.stories.filter((x) => x.residentId !== 0).map((x) => x.arc)).toEqual(['inventor']);
    expect(eventsOf(ctx.events, 'story.step')).toHaveLength(1);
  });

  it('story characters never leave, however glum', () => {
    const f = villageFixture();
    const s = f.state;
    only(s, 'inventor');
    spareHome(s);
    const ctx = createTickCtx(s);
    skipToHour(s, 10);
    advanceStories(s, ctx);
    const r = resident(s, s.stories.find((x) => x.arc === 'inventor')!.residentId);
    for (let d = 0; d < 5; d++) {
      r.mood = 2;
      skip(s, TICKS_PER_DAY);
      morningPass(s);
    }
    expect(r.flags & ResidentFlags.leaving).toBe(0);
  });
});
