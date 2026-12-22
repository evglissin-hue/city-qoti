// Wishes: every I1 template is generated and granted in the hamlet, plus caps, expiry, rewards,
// letters and the system's daily schedule.
import { content, type WishTemplate } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, MAP_SIZE, ResidentFlags, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, Household, Wish, WorldState } from '../../src/contracts';
import { evaluate } from '../../src/conditions';
import { findRoute } from '../../src/conditions/route';
import { goodsArray } from '../../src/state/hamlet';
import { findById, removeById } from '../../src/state/entities';
import { doorTileOf } from '../../src/systems/movement/api';
import { checkWishes, generateWishes, makeWish, wishBinding, wishCap } from '../../src/systems/hearth/wishes';
import { wishProgress } from '../../src/systems/hearth/wishes/progress';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { type HamletFixture, hamletFixture } from '../fixtures/hamlet';
import { pondBlocked } from '../../src/commands/pond';
import { Terrain, Water } from '../../src/map/layers';
import { bakerCouldOpen, build, decor, events, plot, road, runHours, S, settle, tree } from './helpers';

function homeOf(s: WorldState, w: Wish): Building {
  return findById(s.buildings, w.home)!;
}

/** Moves a household into a new cottage at (x, z). */
function rehouse(f: HamletFixture, household: number, x: number, z: number): Building {
  const b = build(f.state, 'cottage', x, z);
  findById(f.state.households, household)!.homeId = b.id;
  return b;
}

function removeBuilding(s: WorldState, id: number): void {
  const b = removeById(s.buildings, id)!;
  for (let i = 0; i < s.map.occupant.length; i++) if (s.map.occupant[i] === b.id) s.map.occupant[i] = 0;
}

interface Case {
  /** Makes the hamlet a place where this wish is wanted (and not yet granted). */
  setup?: (f: HamletFixture) => void;
  /** Builds whatever grants it. */
  grant: (f: HamletFixture, w: Wish) => void;
}

/** A flat valley holds Village rank, for the wishes that wait for the Charter. */
function village(f: HamletFixture): void {
  f.state.charter.rank = 'village';
}

/** No stall holds the good, so a wish for it on a shelf is wanted. */
function shelvesBare(f: HamletFixture, good: string): void {
  const g = content.goodIndex.get(good)!;
  for (const b of f.state.buildings) if (b.rt) b.rt.store[g] = 0;
}

/** A stall beside the wisher's home with the good on it (fish, honey, candles...). */
function stocked(good: string): Case {
  return {
    setup: (f) => shelvesBare(f, good),
    grant: (f, w) => {
      const h = homeOf(f.state, w);
      const stall = build(f.state, 'market-stall', h.x, h.z + 3);
      stall.rt!.store[content.goodIndex.get(good)!] = 3;
    },
  };
}

/** A decor piece just north of the wisher's home; `unlock` first for a locked one. */
function piece(def: string, n = 1, unlock = false): Case {
  return {
    ...(unlock && { setup: (f: HamletFixture) => void f.state.hearth.unlocked.push(def) }),
    grant: (f, w) => {
      const h = homeOf(f.state, w);
      for (let i = 0; i < n; i++) decor(f.state, def, h.x + i, h.z - 1);
    },
  };
}

/** A Village building a short walk north of the wisher's home. */
function raised(def: string): Case {
  return {
    setup: village,
    grant: (f, w) => build(f.state, def, homeOf(f.state, w).x, homeOf(f.state, w).z - 12),
  };
}

/** Level 1 and fertile ground north of the cottages, where a pond may be dug. */
function lowGround(f: HamletFixture): void {
  const m = f.state.map;
  for (let z = 36; z <= 44; z++) {
    for (let x = 48; x <= 62; x++) {
      if (m.water[z * S + x] || m.occupant[z * S + x]) continue;
      m.height[z * S + x] = 1;
      m.fertility[z * S + x] = 60;
    }
  }
}

/**
 * Digs pond tiles along row `z` the way the command does (the sim says first that it may). Not
 * through `run`: a turn ticks the hourly wish check, which would grant the wish before the test asks.
 */
function dig(f: HamletFixture, xs: number[], z: number): void {
  const tiles = xs.map((x) => [x, z] as [number, number]);
  expect(pondBlocked(f.state, tiles)).toBeNull();
  for (const x of xs) {
    f.state.map.water[z * S + x] = Water.pond;
    f.state.map.terrain[z * S + x] = Terrain.water;
    f.state.map.height[z * S + x] = 0;
  }
}

const CASES: Record<string, Case> = {
  // The seasonal repertoire. The loop below moves the calendar into each template's season.
  'a-bird-table': piece('bird-table'),
  'a-dovecote': piece('dovecote', 1, true),
  'a-hedge': piece('hedge', 2),
  'a-hot-bath': raised('bath-house'),
  'a-library-near-home': {
    // Voiced by the Bookish, from Town rank (where a library can be built).
    setup: (f) => {
      f.state.charter.rank = 'town';
      for (const r of f.state.residents) if (r.stage !== 'child') r.traits = ['bookish'];
    },
    grant: (f, w) => build(f.state, 'library', homeOf(f.state, w).x, homeOf(f.state, w).z - 8),
  },
  'a-lamp-at-the-well': {
    // A home out on its own with a well and no light by it (the hamlet's well has its lanterns).
    setup: (f) => {
      rehouse(f, f.households[2], 140, 140);
      build(f.state, 'well', 140, 136);
      for (const h of [f.households[0], f.households[1]])
        for (const id of findById(f.state.households, h)!.members) findById(f.state.residents, id)!.bond = 5;
    },
    grant: (f) => decor(f.state, 'lantern', 140, 135),
  },
  'a-rain-barrel': piece('rain-barrel'),
  'a-seat-at-the-tavern': {
    setup: (f) => {
      rehouse(f, f.households[2], 140, 140);
      build(f.state, 'tavern', 140, 130);
      for (const h of [f.households[0], f.households[1]])
        for (const id of findById(f.state.households, h)!.members) findById(f.state.residents, id)!.bond = 5;
    },
    grant: (f) => decor(f.state, 'bench', 140, 129),
  },
  'a-swing': piece('swing'),
  'a-winter-fire': piece('brazier', 1, true),
  'a-woodpile': {
    setup: (f) => {
      const g = content.goodIndex.get('firewood')!;
      for (const b of f.state.buildings) if (b.rt) b.rt.store[g] = b.rt.output[g] = 0;
    },
    grant: (f, w) => {
      const r = findById(f.state.residents, w.residentId)!;
      findById(f.state.households, r.householdId)!.pantry[content.goodIndex.get('firewood')!] = 4;
    },
  },
  'apples-by-the-door': piece('apple-tree'),
  'bees-for-the-garden': raised('apiary'),
  'blossom-by-the-door': piece('cherry-tree'),
  'candles-for-the-dark': stocked('candles'),
  'cheese-on-the-stall': stocked('cheese'),
  'cider-for-the-evenings': stocked('cider'),
  'cloth-for-winter': stocked('cloth'),
  'fruit-in-season': stocked('fruit'),
  'honey-for-the-toast': stocked('honey'),
  'market-nearer-home': {
    setup: (f) => {
      rehouse(f, f.households[2], 140, 140);
    },
    grant: (f) => build(f.state, 'market-stall', 140, 144),
  },
  'shade-at-the-market': {
    grant: (f, w) => {
      const stall = findById(f.state.buildings, w.market)!;
      tree(f.state, stall.x, stall.z - 1, 1);
      tree(f.state, stall.x + 1, stall.z - 1, 1);
    },
  },
  'skating-lantern': {
    setup: (f) => {
      rehouse(f, f.households[1], 90, 40);
    },
    grant: (f) => decor(f.state, 'lantern', 98, 42),
  },
  'something-for-the-cough': raised('herbalist'),
  'spring-greens': stocked('vegetables'),
  'the-fiddle': raised('tavern'),
  'the-school-bell': raised('school'),
  'a-garden-plot': {
    // A garden bed beside the home.
    grant: (f, w) => plot(f.state, homeOf(f.state, w).x, homeOf(f.state, w).z - 4),
  },
  'a-proper-path': {
    setup: (f) => {
      // Hazel's baker's workshop moves out to a spot whose door (81, 56) opens onto grass.
      const shop = build(f.state, 'workshop', 80, 53, 0, 0, 'baker');
      findById(f.state.residents, f.residents[0]![1]!)!.jobId = shop.id;
    },
    grant: (f) => {
      road(f.state, 'path', 79, 51, 79, 56);
      road(f.state, 'path', 80, 56, 81, 56);
    },
  },
  // Offered only where no well's radius reaches home, granted once a well serves it.
  'a-well-closer': {
    setup: (f) => {
      rehouse(f, f.households[2], 140, 140);
    },
    grant: (f, w) => build(f.state, 'well', homeOf(f.state, w).x, homeOf(f.state, w).z - 2),
  },
  // Home is inside the well's radius, but the well already serves all it can.
  'a-second-well': {
    setup: (f) => {
      // The Thistledowns, served first (lowest id), grow to 28 and leave the well no room.
      const h = findById(f.state.households, f.households[0])!;
      const base = findById(f.state.residents, h.members[0]!)!;
      for (let k = 0; k < 25; k++) {
        const r = JSON.parse(JSON.stringify(base)) as typeof base;
        r.id = f.state.nextId++;
        r.given = `Cousin ${k + 1}`;
        r.bond = 5;
        f.state.residents.push(r);
        h.members.push(r.id);
      }
    },
    grant: (f, w) => build(f.state, 'well', homeOf(f.state, w).x, homeOf(f.state, w).z - 2),
  },
  'bakery-nearby': {
    setup: (f) => {
      rehouse(f, f.households[2], 140, 140);
      // Voiced only where a baker could open: Workshops land in a windmill's reach.
      bakerCouldOpen(f.state, 143, 140);
    },
    grant: (f) => build(f.state, 'workshop', 143, 140, 0, 0, 'baker'),
  },
  'flowers-on-the-lane': {
    grant: (f, w) => {
      const h = homeOf(f.state, w);
      for (let i = 0; i < 3; i++) decor(f.state, 'planter', h.x + i, h.z - 1);
    },
  },
  'fresh-fish': {
    // Fish on a shelf in reach of home: a stall beside it, stocked.
    grant: (f, w) => {
      const h = homeOf(f.state, w);
      const stall = build(f.state, 'market-stall', h.x, h.z + 3);
      stall.rt!.store[content.goodIndex.get('fish')!] = 3;
    },
  },
  'lantern-on-my-way-home': {
    grant: (f, w) => {
      const route = findRoute(f.state, doorTileOf(f.state, w.work), doorTileOf(f.state, w.home), false)!;
      for (let i = 0; i < route.length; i += 2) {
        decor(f.state, 'lantern', route[i]! % MAP_SIZE, Math.floor(route[i]! / MAP_SIZE));
      }
    },
  },
  neighbors: {
    grant: (f, w) => {
      const h = homeOf(f.state, w);
      const b = build(f.state, 'cottage', h.x - 3, h.z - 3);
      const hh: Household = {
        id: f.state.nextId++,
        family: 'Fernsby',
        members: [],
        homeId: b.id,
        pantry: goodsArray(),
        recentFoods: [],
        savings: 0,
        tier: 'settler',
        arrivedDay: 0,
        lowMoodDays: 0,
      };
      f.state.households.push(hh);
    },
  },
  'quiet-please': {
    setup: (f) => {
      build(f.state, 'quarry', 53, 44);
      settle(f.state);
    },
    grant: (f) => {
      removeBuilding(f.state, f.state.buildings.find((b) => b.def === 'quarry')!.id);
      settle(f.state);
    },
  },
  // water. The hamlet's ground is level 2, so a patch north of the cottages is lowered and made
  // fertile for the pond wishes (a pond is dug at level 1 or lower, in good soil).
  'a-pond-in-sight': {
    setup: lowGround,
    grant: (f) => dig(f, [56, 57], 44),
  },
  'a-bench-by-the-pond': {
    setup: (f) => {
      lowGround(f);
      dig(f, [56, 57], 44);
    },
    grant: (f) => decor(f.state, 'bench', 56, 43),
  },
  'somewhere-for-the-ducks': {
    setup: (f) => {
      lowGround(f);
      // The wish waits for a fourth household.
      const h = JSON.parse(JSON.stringify(findById(f.state.households, f.households[0])!)) as Household;
      h.id = f.state.nextId++;
      h.members = [];
      f.state.households.push(h);
    },
    grant: (f) => dig(f, [52, 53, 54, 55, 56, 57], 44),
  },
  'river-bench': {
    setup: (f) => {
      rehouse(f, f.households[1], 90, 40);
    },
    grant: (f) => decor(f.state, 'bench', 98, 42),
  },
  'somewhere-to-sit': {
    grant: (f, w) => decor(f.state, 'bench', homeOf(f.state, w).x, homeOf(f.state, w).z - 1),
  },
  'tree-by-my-window': {
    grant: (f, w) => tree(f.state, homeOf(f.state, w).x, homeOf(f.state, w).z - 1, 1),
  },
};

describe('every template', () => {
  it('has a test case', () => {
    for (const t of content.wishes) expect(CASES[t.id], t.id).toBeDefined();
    // The twelve I1 wishes, P1's A Second Well, P7G's twenty-six, P8H's three and the Town's library.
    expect(content.wishes).toHaveLength(43);
  });

  for (const t of content.wishes) {
    it(`${t.id}: is wished for, then granted`, () => {
      const f = hamletFixture();
      const s = f.state;
      const c = CASES[t.id]!;
      // 06:00 on the first day of the template's first season (tick 0 is spring).
      if (t.seasons) s.tick = t.seasons[0]! * DAYS_PER_SEASON * TICKS_PER_DAY;
      c.setup?.(f);
      const ctx = createTickCtx(s);
      expect(generateWishes(s, ctx, [t])).toBeGreaterThanOrEqual(1);
      const w = s.wishes.find((x) => x.template === t.id)!;
      expect(w).toBeDefined();
      const r = findById(s.residents, w.residentId)!;
      expect(r.wishId).toBe(w.id);
      expect(events(ctx, 'wish.added')[0]!.w.text).toContain(r.given);
      expect(evaluate(s, t.target, wishBinding(w))).toBe(false);
      expect(checkWishes(s, ctx)).toEqual([0, 0]);
      // The Wishes book says what it still wants, in words (no bare tag: "a birds", "a play").
      const wants = wishProgress(s).find((p) => p.id === w.id)?.wants ?? '';
      expect(wants.length, t.id).toBeGreaterThan(10);
      expect(wants, t.id).not.toMatch(
        /\ba (birds|play|light|fire|rain|fruit|blossom|market|seat-[a-z]+) (within|\()/,
      );

      c.grant(f, w);
      const bond = r.bond;
      const after = createTickCtx(s);
      const [granted] = checkWishes(s, after);
      expect(granted).toBeGreaterThanOrEqual(1);
      expect(s.wishes.find((x) => x.id === w.id)).toBeUndefined();
      expect(r.wishId).toBe(0);
      expect(r.bond).toBe(bond + t.reward.bond);
      expect(r.flags & ResidentFlags.hop).toBeTruthy();
      expect(r.modifiers.find((m) => m.kind === 'wish-granted')!.value).toBe(t.reward.mood);
      expect(events(after, 'wish.granted').map((e) => e.id)).toContain(w.id);
      const letter = events(after, 'notify').find((e) => e.kind === 'letter')!;
      expect(letter.text).toContain(r.given);
      expect(s.stats.digest.some(([id, tid]) => id === r.id && tid === t.id)).toBe(true);
    });
  }
});

describe('generation', () => {
  it('caps active wishes at 2 + population / 15, at most 12', () => {
    expect(wishCap(0)).toBe(2);
    expect(wishCap(9)).toBe(2);
    expect(wishCap(15)).toBe(3);
    expect(wishCap(44)).toBe(4);
    expect(wishCap(1000)).toBe(12);
    const f = hamletFixture();
    const ctx = createTickCtx(f.state);
    expect(generateWishes(f.state, ctx)).toBe(2);
    expect(generateWishes(f.state, ctx)).toBe(0);
    expect(f.state.wishes).toHaveLength(2);
  });

  it('never wishes for what is already there, and one template is open once in town', () => {
    const f = hamletFixture();
    const s = f.state;
    const sit = content.wishById.get('somewhere-to-sit')!;
    for (const c of f.b.cottages) {
      const h = findById(s.buildings, c)!;
      decor(s, 'bench', h.x, h.z - 1);
    }
    expect(generateWishes(s, createTickCtx(s), [sit])).toBe(0);
    const garden = content.wishById.get('a-garden-plot')!;
    const ctx = createTickCtx(s);
    // A template is open at one home at a time, so nine open wishes are nine different things.
    expect(generateWishes(s, ctx, [garden])).toBe(1);
    expect(generateWishes(s, createTickCtx(s), [garden])).toBe(0);
    expect(generateWishes(s, createTickCtx(s), [garden, content.wishById.get('a-hedge')!])).toBe(1);
    expect(s.wishes.map((w) => w.template).sort()).toEqual(['a-garden-plot', 'a-hedge']);
  });

  it('skips residents at bond 5, with a wish, or leaving', () => {
    const f = hamletFixture();
    const s = f.state;
    for (const r of s.residents) r.bond = 5;
    expect(generateWishes(s, createTickCtx(s))).toBe(0);
    for (const r of s.residents) r.flags |= ResidentFlags.leaving;
    s.residents[0]!.bond = 1;
    expect(generateWishes(s, createTickCtx(s))).toBe(0);
  });

  it('runs at 07:00 each day and is deterministic', () => {
    const one = hamletFixture();
    const two = hamletFixture();
    runHours(one.state, 2);
    runHours(two.state, 2);
    expect(one.state.wishes).toHaveLength(2);
    expect(one.state.wishes.every((w) => w.createdTick === TICKS_PER_HOUR + 1)).toBe(true);
    expect(one.state.wishes).toEqual(two.state.wishes);
  });
});

describe('expiry and cleanup', () => {
  function oneWish(): { f: HamletFixture; w: Wish; t: WishTemplate; ctx: SimCtx } {
    const f = hamletFixture();
    const t = content.wishById.get('tree-by-my-window')!;
    const r = f.state.residents[0]!;
    const ctx = createTickCtx(f.state);
    const w = makeWish(f.state, ctx, r, t);
    return { f, w, t, ctx };
  }

  it('fades quietly after six days, no penalty', () => {
    const { f, w } = oneWish();
    const r = findById(f.state.residents, w.residentId)!;
    expect(w.expiresTick).toBe(6 * TICKS_PER_DAY);
    const mood = r.mood;
    f.state.tick = w.expiresTick - 1;
    expect(checkWishes(f.state, createTickCtx(f.state))).toEqual([0, 0]);
    f.state.tick = w.expiresTick;
    const ctx = createTickCtx(f.state);
    expect(checkWishes(f.state, ctx)).toEqual([0, 1]);
    expect(events(ctx, 'wish.expired')).toHaveLength(1);
    expect(events(ctx, 'resident.updated')[0]!.r.wishId).toBe(0);
    expect(r.wishId).toBe(0);
    expect(r.mood).toBe(mood);
    expect(r.modifiers).toHaveLength(0);
    expect(f.state.stats.wishesExpired).toBe(1);
  });

  it('drops wishes whose resident or home is gone', () => {
    const { f, w } = oneWish();
    removeById(f.state.residents, w.residentId);
    expect(checkWishes(f.state, createTickCtx(f.state))).toEqual([0, 1]);
    expect(f.state.wishes).toHaveLength(0);
  });

  it('a curious resident adds a postscript with a hint', () => {
    const f = hamletFixture();
    const pippa = f.state.residents.find((r) => r.given === 'Pippa')!;
    const t = content.wishById.get('tree-by-my-window')!;
    const ctx = createTickCtx(f.state);
    const w = makeWish(f.state, ctx, pippa, t);
    tree(f.state, homeOf(f.state, w).x, homeOf(f.state, w).z - 1);
    checkWishes(f.state, ctx);
    const letter = events(ctx, 'notify').find((e) => e.kind === 'letter')!;
    expect(letter.text).toMatch(/P\.S\./);
    // An extra hint: the Well Gathering Place is not among the three the Book shows.
    expect(f.state.hearth.hints).not.toContain('well-gathering-place');
    expect(letter.text).toMatch(/fetch water/);
    expect(letter.text.split('\n')).toHaveLength(3);
    expect(letter.at).toEqual([homeOf(f.state, w).x, homeOf(f.state, w).z]);
  });
});

describe('wish views', () => {
  it('fill names and places and point at the target area', () => {
    const f = hamletFixture();
    const ctx = createTickCtx(f.state);
    const r = f.state.residents[0]!;
    makeWish(f.state, ctx, r, content.wishById.get('somewhere-to-sit')!, undefined, 2);
    const view = events(ctx, 'wish.added')[0]!.w;
    expect(view.text).toBe(
      'Clover would like a bench by the cottage, for sitting, thinking, and sometimes only sitting.',
    );
    expect(view.area).toEqual({ x: 54, z: 49, radius: 4 });
    const lantern = makeWish(
      f.state,
      ctx,
      f.state.residents[1]!,
      content.wishById.get('lantern-on-my-way-home')!,
    );
    const lv = events(ctx, 'wish.added')[1]!.w;
    expect(lv.text).toContain('Hazel');
    expect(lantern.work).toBe(f.b.bakery);
    expect(lv.area!.radius).toBeGreaterThan(2);
    expect(S).toBe(MAP_SIZE);
  });
});

describe('what a wish still wants (playtest round six)', () => {
  it('counts what is near the home and how much of the walk is grass or dark', () => {
    const f = hamletFixture();
    const s = f.state;
    const ctx = createTickCtx(s);
    const r = s.residents.find((x) => x.jobId)!;
    const sit = makeWish(s, ctx, r, content.wishById.get('somewhere-to-sit')!);
    const flowers = makeWish(s, ctx, r, content.wishById.get('flowers-on-the-lane')!);
    const path = makeWish(s, ctx, r, content.wishById.get('a-proper-path')!);
    const lantern = makeWish(s, ctx, r, content.wishById.get('lantern-on-my-way-home')!);
    const home = homeOf(s, sit);
    decor(s, 'flower-bed', home.x - 1, home.z);
    const wants = new Map(wishProgress(s).map((p) => [p.id, p.wants]));
    expect(wants.get(sit.id)).toBe('a bench within 3 steps of the home');
    expect(wants.get(flowers.id)).toBe('1 of 3 flowers within 3 steps of the home');
    if (wants.has(path.id)) expect(wants.get(path.id)).toContain('a path all the way');
    expect(wants.get(lantern.id)).toMatch(/^lanterns along 50% of the walk home from work \(\d+% lit now\)$/);
    // Granted conditions say nothing.
    decor(s, 'bench', home.x - 1, home.z + 1);
    expect(wishProgress(s).some((p) => p.id === sit.id)).toBe(false);
  });
});
