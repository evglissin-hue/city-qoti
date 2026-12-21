// The Merchants tier (docs/spec/13-ledger.md, Population tiers): a Craftsfolk household in a
// townhouse that has a clinic and a school in reach, a watched street, variety, evenings and savings
// moves up after three days (the townhouse upgrades into a Merchants' house); one that stops meeting
// them slides back to Craftsfolk after four and keeps the house.
import { content, villagePhrases } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TICKS_PER_DAY, TIER_DOWN_DAYS, TIER_UP_DAYS, TIERS } from '../../src/constants';
import type { Building, Household, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { EVENINGS_NEED } from '../../src/state/evenings';
import { markSeen, SHELF_GOODS, wantedVariety } from '../../src/systems/market/balances';
import { assignJobs } from '../../src/systems/residents/jobs';
import { dayIndex } from '../../src/systems/residents/time';
import { doorTile } from '../../src/systems/movement/api';
import {
  deliverUpgrade,
  homeRoute,
  jobFits,
  startUpgrade,
  tierProgress,
  tierShortages,
} from '../../src/systems/tiers/api';
import { updateTiers } from '../../src/systems/tiers';
import { createTickCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';
import { addDecorAt } from '../fixtures/seasonsPlace';
import { addHousehold, good, place, staff } from '../village/helpers';

interface Town {
  state: WorldState;
  h: Household;
  home: Building;
  clinic: Building;
  school: Building;
  lantern: number;
}

const FOOD = 0;
const WARES = 3;
const TREATS = 4;

function setEvenings(state: WorldState, h: Household, value: number): void {
  for (const id of h.members) {
    const r = findById(state.residents, id)!;
    if (r.stage !== 'child') r.needs[EVENINGS_NEED] = value;
  }
}

/** A Craftsfolk household in a townhouse with everything the Merchants' basket asks for. */
function town(def = 'townhouse'): Town {
  const f = villageFixture();
  const state = f.state;
  state.charter.rank = 'town';
  state.hearth.unlocked.push('merchant');
  state.settings.threat = 'standard';
  const home = place(state, def, 46, 36);
  const h = addHousehold(state, home, 'craftsfolk', 2, 1, 40);
  home.rt!.tier = 'craftsfolk';
  const clinic = place(state, 'clinic', 52, 34);
  staff(state, clinic, 1);
  const school = place(state, 'school', 58, 34);
  staff(state, school, 1);
  const door = doorTile(home);
  const lantern = addDecorAt(state, 'lantern', (door % MAP_SIZE) + 0.5, Math.floor(door / MAP_SIZE) + 0.5);
  // Every shelf good stocked and seen, so variety and amounts are met.
  const store = findById(state.buildings, f.b.storehouses[1])!;
  for (const fam of [FOOD, WARES, TREATS]) for (const g of SHELF_GOODS[fam]!) store.rt!.store[g] = 60;
  markSeen(state);
  setEvenings(state, h, 70);
  return { state, h, home, clinic, school, lantern };
}

function days(state: WorldState, n: number): void {
  const ctx = createTickCtx(state);
  for (let i = 0; i < n; i++) updateTiers(state, ctx);
}

function missing(t: Town): string[] {
  return tierProgress(t.state, t.h)!.missing;
}

describe('the townhouse upgrade route', () => {
  it('upgrades into a Merchants house with brick, timber and glass', () => {
    const def = content.buildingById.get('townhouse')!;
    expect(def.upgradesTo).toEqual({
      def: 'merchant-house',
      goods: [
        ['brick', 12],
        ['timber', 6],
        ['glass', 4],
      ],
    });
  });

  it('reads right for every home and tier', () => {
    const d = (id: string) => content.buildingById.get(id);
    expect(homeRoute(d('townhouse'), 'merchant')).toBe('upgrade');
    expect(homeRoute(d('merchant-house'), 'merchant')).toBe('fits');
    expect(homeRoute(d('merchant-house'), 'craftsfolk')).toBe('fits');
    // A cottage grows one step at a time.
    expect(homeRoute(d('cottage'), 'craftsfolk')).toBe('upgrade');
    expect(homeRoute(d('cottage'), 'merchant')).toBeNull();
    expect(homeRoute(d('townhouse'), 'craftsfolk')).toBe('fits');
    expect(homeRoute(d('corner-shop'), 'merchant')).toBeNull();
  });
});

describe('moving up to Merchants', () => {
  it('meets the basket, counts three days, then asks for brick, timber and glass', () => {
    const t = town();
    expect(missing(t)).toEqual([]);
    days(t.state, TIER_UP_DAYS - 1);
    expect(t.home.rt!.upgrade ?? null).toBeNull();
    days(t.state, 1);
    for (const [g, q] of content.buildingById.get('townhouse')!.upgradesTo!.goods)
      expect(t.home.rt!.upgrade![good(g)]).toBe(q);
    expect(t.h.tier).toBe('craftsfolk');
  });

  it('becomes a Merchants house when the materials are in, and names Merchants', () => {
    const t = town();
    days(t.state, TIER_UP_DAYS);
    const ctx = createTickCtx(t.state);
    for (const [g, q] of content.buildingById.get('townhouse')!.upgradesTo!.goods)
      expect(deliverUpgrade(t.state, ctx, t.home, good(g), q + 2)).toBe(q);
    expect(t.home.def).toBe('merchant-house');
    expect(t.h.tier).toBe('merchant');
    for (const id of t.h.members) expect(findById(t.state.residents, id)!.tier).toBe('merchant');
    const texts = ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'tier' ? [e.text] : []));
    expect(texts.join(' ')).toContain('Merchants');
  });

  it("says a Merchants' house in the upgrade notice, whichever line the day picks", () => {
    const t = town();
    const ctx = createTickCtx(t.state);
    const lines: string[] = [];
    for (let i = 0; i < 6; i++) {
      t.home.rt!.upgrade = null;
      t.state.tick += TICKS_PER_DAY;
      startUpgrade(t.state, ctx, t.h, 'merchant');
      for (const e of ctx.events) if (e.e === 'notify' && e.kind === 'tier') lines.push(e.text);
      ctx.events.length = 0;
    }
    expect(lines).toHaveLength(6);
    for (const l of lines) expect(l).not.toContain('{');
    expect(lines.some((l) => l.includes("merchants' house"))).toBe(true);
  });

  it('names no clinic in reach', () => {
    const t = town();
    t.state.buildings.splice(t.state.buildings.indexOf(t.clinic), 1);
    expect(missing(t)).toEqual([villagePhrases.missing.clinic]);
    days(t.state, TIER_UP_DAYS + 1);
    expect(t.h.tierDays).toBe(0);
  });

  it('names a clinic too far away, and asks nothing of its staff', () => {
    const t = town();
    t.clinic.rt!.workers.length = 0;
    expect(missing(t)).toEqual([]);
    const far = place(t.state, 'clinic', 90, 30);
    t.state.buildings.splice(t.state.buildings.indexOf(t.clinic), 1);
    expect(far.id).toBeGreaterThan(0);
    expect(missing(t)).toEqual([villagePhrases.missing.clinic]);
  });

  it('names no school in reach, a standing school or not, for a household with or without children', () => {
    const t = town();
    t.state.buildings.splice(t.state.buildings.indexOf(t.school), 1);
    expect(missing(t)).toEqual([villagePhrases.missing.school]);
    const kidless = town();
    for (const id of [...kidless.h.members]) {
      const r = findById(kidless.state.residents, id)!;
      if (r.stage === 'child') {
        kidless.h.members.splice(kidless.h.members.indexOf(id), 1);
        kidless.state.residents.splice(kidless.state.residents.indexOf(r), 1);
      }
    }
    // A school that stands, but covers nobody here, still counts.
    expect(missing(kidless)).toEqual([]);
    kidless.state.buildings.splice(kidless.state.buildings.indexOf(kidless.school), 1);
    expect(missing(kidless)).toEqual([villagePhrases.missing.school]);
  });

  it('names a door that is not watched', () => {
    const t = town();
    t.state.decor.splice(
      t.state.decor.findIndex((d) => d.id === t.lantern),
      1,
    );
    // The index of decor lives beside the list: rebuild what reads it.
    t.state.tick += 1;
    expect(missing(t)).toEqual([villagePhrases.missing.watched]);
  });

  it('names too little variety', () => {
    const t = town();
    t.h.seen!.fill(-1);
    for (const g of SHELF_GOODS[FOOD]!.slice(0, 2)) t.h.seen![g] = dayIndex(t.state.tick);
    expect(missing(t).some((m) => m.startsWith('food ('))).toBe(true);
  });

  it('names evenings under 65 and savings under 20 coins', () => {
    const t = town();
    setEvenings(t.state, t.h, 60);
    t.h.savings = 19 * 100;
    expect(missing(t)).toEqual([villagePhrases.missing.evenings, villagePhrases.missing.savings]);
    setEvenings(t.state, t.h, 65);
    t.h.savings = 20 * 100;
    expect(missing(t)).toEqual([]);
  });

  it('names a home that cannot grow (a cottage or a flat)', () => {
    for (const def of ['cottage', 'corner-shop']) {
      const t = town(def);
      expect(missing(t)).toContain(villagePhrases.missingHome.merchant);
    }
  });

  it('nothing moves while Merchants is locked', () => {
    const t = town();
    t.state.hearth.unlocked = t.state.hearth.unlocked.filter((u) => u !== 'merchant');
    days(t.state, TIER_UP_DAYS + 1);
    expect(t.home.rt!.upgrade ?? null).toBeNull();
  });
});

describe('staying Merchants', () => {
  function merchants(): Town {
    const t = town('merchant-house');
    t.h.tier = 'merchant';
    t.home.rt!.tier = 'merchant';
    for (const id of t.h.members) findById(t.state.residents, id)!.tier = 'merchant';
    return t;
  }

  it('holds while the basket is met', () => {
    const t = merchants();
    days(t.state, TIER_DOWN_DAYS + 1);
    expect(t.h.tier).toBe('merchant');
  });

  it('slides back to Craftsfolk after four days without a clinic, keeps the house, says so', () => {
    const t = merchants();
    t.state.buildings.splice(t.state.buildings.indexOf(t.clinic), 1);
    days(t.state, TIER_DOWN_DAYS - 1);
    expect(t.h.tier).toBe('merchant');
    const ctx = createTickCtx(t.state);
    updateTiers(t.state, ctx);
    expect(t.h.tier).toBe('craftsfolk');
    expect(t.home.def).toBe('merchant-house');
    expect(t.home.rt!.tier).toBe('craftsfolk');
    const text = ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'tier' ? [e.text] : [])).join(' ');
    expect(text).toContain('Craftsfolk again');
    // The house still fits, so meeting the basket again promotes at once after the days.
    expect(homeRoute(content.buildingById.get(t.home.def), 'merchant')).toBe('fits');
  });

  it('slides back when the street goes dark', () => {
    const t = merchants();
    t.state.decor.splice(
      t.state.decor.findIndex((d) => d.id === t.lantern),
      1,
    );
    days(t.state, TIER_DOWN_DAYS);
    expect(t.h.tier).toBe('craftsfolk');
  });

  it('a Craftsfolk household still slides to Settlers again', () => {
    const t = town();
    setEvenings(t.state, t.h, 10);
    const ctx = createTickCtx(t.state);
    for (let i = 0; i < TIER_DOWN_DAYS; i++) updateTiers(t.state, ctx);
    expect(t.h.tier).toBe('settler');
    const text = ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'tier' ? [e.text] : [])).join(' ');
    expect(text.length).toBeGreaterThan(0);
    expect(text).not.toContain('{');
  });
});

describe('jobs', () => {
  const d = (id: string) => content.buildingById.get(id);

  it('Merchants take a job of any tier; Settlers and Craftsfolk are as they were', () => {
    const basic = d('quarry');
    const skilled = d('school');
    const merchantJob = [...content.buildings].find((b) => b.jobs?.tier === 'merchant');
    expect(jobFits('merchant', basic)).toBe(true);
    expect(jobFits('merchant', skilled)).toBe(true);
    if (merchantJob) expect(jobFits('merchant', merchantJob)).toBe(true);
    expect(jobFits('patron', basic)).toBe(true);
    expect(jobFits('settler', basic)).toBe(true);
    expect(jobFits('settler', skilled)).toBe(false);
    expect(jobFits('craftsfolk', basic)).toBe(true);
    expect(jobFits('craftsfolk', skilled)).toBe(true);
    if (merchantJob) {
      expect(jobFits('craftsfolk', merchantJob)).toBe(false);
      expect(jobFits('settler', merchantJob)).toBe(false);
    }
  });

  it('a Merchants resident who lost their job is hired again by a basic job', () => {
    const t = town('merchant-house');
    t.h.tier = 'merchant';
    for (const id of t.h.members) findById(t.state.residents, id)!.tier = 'merchant';
    const adult = findById(t.state.residents, t.h.members[0]!)!;
    for (const r of t.state.residents) if (r.id !== adult.id && !r.jobId) r.jobId = -1;
    // Everybody else is busy elsewhere; one quarry with a free hand.
    adult.jobId = 0;
    const quarry = place(t.state, 'quarry', 50, 40);
    expect(content.buildingById.get('quarry')!.jobs?.tier ?? 'settler').toBe('settler');
    assignJobs(t.state, createTickCtx(t.state));
    // Some workplace with a basic job took them (which one is the hiring pass's choice).
    expect(adult.jobId).not.toBe(0);
    const work = findById(t.state.buildings, adult.jobId)!;
    expect(work.rt!.workers).toContain(adult.id);
    expect(jobFits('merchant', content.buildingById.get(work.def))).toBe(true);
    expect(quarry.id).toBeGreaterThan(0);
  });
});

describe('shortages and variety', () => {
  it('tierShortages with Merchants locked is the Craftsfolk answer; unlocked it adds the larger asks', () => {
    const f = villageFixture();
    const state = f.state;
    state.charter.rank = 'town';
    const stock = new Array<number>(content.goods.length).fill(0);
    const locked = tierShortages(state, stock);
    expect(locked.length).toBeGreaterThan(0);
    state.hearth.unlocked.push('merchant');
    const open = tierShortages(state, stock);
    for (const g of locked) expect(open).toContain(g);
    // With some wares but fewer than Merchants want (0.4 a household against Craftsfolk's), it grows
    // only when the larger need is the one that tips it.
    const wares = SHELF_GOODS[WARES]!;
    const need = (per: number) => Math.max(4, Math.ceil(per * state.households.length));
    const craft = need(
      content.basketByTier.get('craftsfolk')!.wants.find((w) => w.family === 'wares')!.amount,
    );
    const merch = need(content.basketByTier.get('merchant')!.wants.find((w) => w.family === 'wares')!.amount);
    const between = new Array<number>(content.goods.length).fill(0);
    if (merch > craft) {
      between[wares[0]!] = craft;
      state.hearth.unlocked = state.hearth.unlocked.filter((u) => u !== 'merchant');
      const a = tierShortages(state, between);
      state.hearth.unlocked.push('merchant');
      const b = tierShortages(state, between);
      expect(b.length).toBeGreaterThanOrEqual(a.length);
      expect(b.filter((g) => wares.map((w) => content.goods[w]!.id).includes(g)).length).toBeGreaterThan(
        a.filter((g) => wares.map((w) => content.goods[w]!.id).includes(g)).length,
      );
    }
  });

  it('wantedVariety reads every open tier', () => {
    const f = villageFixture();
    const state = f.state;
    state.hearth.unlocked = state.hearth.unlocked.filter((u) => u !== 'merchant');
    const craft = content.basketByTier.get('craftsfolk')!;
    const want = (fam: string) => craft.wants.find((w) => w.family === fam)!.variety;
    expect(wantedVariety(state, FOOD)).toBeGreaterThanOrEqual(want('food'));
    const lockedFood = wantedVariety(state, FOOD);
    const lockedWares = wantedVariety(state, WARES);
    const lockedTreats = wantedVariety(state, TREATS);
    expect(lockedWares).toBe(want('wares'));
    expect(lockedTreats).toBe(want('treats'));
    state.hearth.unlocked.push('merchant');
    expect(wantedVariety(state, FOOD)).toBe(5);
    expect(wantedVariety(state, WARES)).toBe(3);
    expect(wantedVariety(state, TREATS)).toBe(3);
    expect(lockedFood).toBeLessThanOrEqual(5);
    expect(TIERS).toContain('merchant');
  });
});
