// The Town's predicate feats read straight from state: The 15-Minute Town (Food, work and green
// within a short walk of every home), Reformed (a former bandit at five hearts) and Old Friends (two
// long-settled households with a level 5 friendship between them).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { fifteenMinuteTown, oldFriends, reformedAtBond } from '../../src/conditions/feats';
import type { Building, EntityId, Household, WorldState } from '../../src/contracts';
import { dayIndex } from '../../src/systems/economy/time';
import { hamletFixture } from '../fixtures/hamlet';
import { build, S, standardWorld } from '../hearth/helpers';

const TILES: [string, number][] = [['tiles', 10]];
const BREAD = content.goodIndex.get('bread')!;
const TIMBER = content.goodIndex.get('timber')!;

/** A household of one fixture resident living in `home`, arrived on `arrivedDay`. */
function household(s: WorldState, residentIndex: number, homeId: EntityId, arrivedDay = 0): Household {
  const r = s.residents[residentIndex]!;
  const h: Household = {
    id: s.nextId++,
    family: r.family,
    members: [r.id],
    homeId,
    pantry: new Array<number>(content.goods.length).fill(0),
    recentFoods: [],
    savings: 0,
    tier: r.tier,
    arrivedDay,
    lowMoodDays: 0,
  };
  r.householdId = h.id;
  s.households.push(h);
  return h;
}

function site(s: WorldState, pattern: string, x: number, z: number, tiles: number[] = []): void {
  s.hearth.sites.push({ pattern, anchor: z * S + x, members: [], tiles, seats: [0], tick: 0 });
}

/** The fixture's people with no households or buildings of theirs: a bare Town to lay out by hand. */
function bare() {
  const s = standardWorld();
  s.charter.rank = 'town';
  const f = hamletFixture();
  s.residents = f.state.residents.map((r) => ({ ...r, friends: [] }));
  s.nextId = Math.max(s.nextId, ...s.residents.map((r) => r.id + 1));
  return s;
}

function stall(s: WorldState, x: number, z: number, food = true): Building {
  const b = build(s, 'market-stall', x, z);
  b.rt!.store[food ? BREAD : TIMBER] = 4;
  return b;
}

describe('fifteenMinuteTown', () => {
  /** A cottage at (50, 50) with a stocked stall, a workplace and a park all a few tiles off. */
  function town() {
    const s = bare();
    const home = build(s, 'cottage', 50, 50);
    household(s, 0, home.id);
    const market = stall(s, 54, 50);
    site(s, 'pocket-park', 50, 56);
    return { s, home, market };
  }

  it('is false with no homes', () => {
    expect(fifteenMinuteTown(bare(), undefined, TILES)).toBe(false);
  });

  it('is true when food, work and green are all near the home', () => {
    expect(fifteenMinuteTown(town().s, undefined, TILES)).toBe(true);
  });

  it('is false when the green is 11 or more tiles off', () => {
    const { s } = town();
    s.hearth.sites.length = 0;
    site(s, 'pocket-park', 50, 63);
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(false);
  });

  it('is false when the outlet has no Food on its shelf', () => {
    const { s, market } = town();
    market.rt!.store[BREAD] = 0;
    market.rt!.store[TIMBER] = 4;
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(false);
  });

  it('is false when the only outlet and workplace is still a site', () => {
    const { s, market } = town();
    market.stage = 'construction';
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(false);
  });

  it('counts a nature page and ignores other patterns', () => {
    const { s } = town();
    s.hearth.sites.length = 0;
    site(s, 'well-gathering-place', 50, 56);
    const natured = content.patterns.find((p) => p.siteBonus.category === 'nature')!;
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(false);
    site(s, natured.id, 50, 56);
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(true);
  });

  it('is false while any one home is out of reach', () => {
    const { s } = town();
    const far = build(s, 'cottage', 100, 100);
    household(s, 3, far.id);
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(false);
  });

  it('counts a target just across a bucket boundary but within reach', () => {
    // Home door near the edge of cell 4 (x 40 to 49); the stall and park sit in cell 5 (x 50 to 59).
    const s = bare();
    const home = build(s, 'cottage', 47, 50);
    household(s, 0, home.id);
    stall(s, 55, 50);
    site(s, 'pocket-park', 55, 56);
    expect(fifteenMinuteTown(s, undefined, TILES)).toBe(true);
  });
});

describe('reformedAtBond', () => {
  it('needs a reformed resident at five hearts', () => {
    const s = bare();
    const r = s.residents[0]!;
    r.reformed = true;
    r.bond = 4;
    expect(reformedAtBond(s, undefined, [['bond', 5]])).toBe(false);
    r.bond = 5;
    expect(reformedAtBond(s, undefined, [['bond', 5]])).toBe(true);
  });

  it('ignores a resident who was never a bandit', () => {
    const s = bare();
    s.residents[0]!.bond = 5;
    expect(reformedAtBond(s, undefined, [['bond', 5]])).toBe(false);
  });
});

describe('before Town rank', () => {
  it('none of the three holds in a Village, whatever it has', () => {
    const s = bare();
    const home = build(s, 'cottage', 50, 50);
    household(s, 0, home.id);
    stall(s, 54, 50);
    site(s, 'pocket-park', 50, 46);
    s.residents[0]!.reformed = true;
    s.residents[0]!.bond = 5;
    expect(fifteenMinuteTown(s)).toBe(true);
    expect(reformedAtBond(s)).toBe(true);
    s.charter.rank = 'village';
    expect(fifteenMinuteTown(s)).toBe(false);
    expect(reformedAtBond(s)).toBe(false);
  });
});

describe('oldFriends', () => {
  const PARAMS: [string, number][] = [
    ['days', 48],
    ['level', 5],
  ];

  /** Residents 0 and 3 in two households that arrived `ago` days ago, friends at `level`. */
  function pair(level: number, ago = 60, secondAgo = 60) {
    const s = bare();
    const today = dayIndex(s.tick) + 100;
    s.tick += 100 * 1000;
    const a = s.residents[0]!;
    const b = s.residents[3]!;
    household(s, 0, 0, dayIndex(s.tick) - ago);
    household(s, 3, 0, dayIndex(s.tick) - secondAgo);
    a.friends = [{ id: b.id, level, points: 0, lastMet: today }];
    return s;
  }

  it('is false at level 4 and true at level 5', () => {
    expect(oldFriends(pair(4), undefined, PARAMS)).toBe(false);
    expect(oldFriends(pair(5), undefined, PARAMS)).toBe(true);
  });

  it('is false when one household arrived 47 days ago, true at 48', () => {
    expect(oldFriends(pair(5, 60, 47), undefined, PARAMS)).toBe(false);
    expect(oldFriends(pair(5, 60, 48), undefined, PARAMS)).toBe(true);
  });

  it('is false for two friends in the same household', () => {
    const s = pair(5);
    s.residents[3]!.householdId = s.residents[0]!.householdId;
    expect(oldFriends(s, undefined, PARAMS)).toBe(false);
  });
});
