// Every town effect has one rule that reads it (docs/spec/23-two-at-the-table.md, Shared machinery): with
// nothing in force the rule is exactly what it was, a percent moves it by that percent and a point by a
// point, both ways, and whatever is stacked is held. One reading a key: a key with none does not compile.
import { content, EFFECTS, PERCENT_EFFECTS, POINT_EFFECTS, type TownEffectKey } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { GOOD_FAMILIES, MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Rect, Rng, TickCtx, WorldState } from '../../src/contracts';
import { TREE_MATURE, treeStage, treeValue } from '../../src/map/layers';
import { findById } from '../../src/state/entities';
import { construction } from '../../src/systems/construction';
import { upkeepPennies } from '../../src/systems/economy/dial';
import { withEffects } from '../../src/systems/effects/api';
import { scoreFestival } from '../../src/systems/festivals/score';
import { chunkRect, recomputeChunk } from '../../src/systems/hearth/charm/compute';
import { familyUseHundredths } from '../../src/systems/market/balances';
import { basketGroups, basketOf, perDayHundredths } from '../../src/systems/market/baskets';
import { targetPrice } from '../../src/systems/market/prices';
import { updatePrices } from '../../src/systems/market';
import { doorTile } from '../../src/systems/movement/api';
import { haulTicks } from '../../src/systems/movement/factors';
import { rollSightings } from '../../src/systems/nature/wildlife';
import { placeIndex } from '../../src/systems/places';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { grows } from '../../src/systems/production/crops';
import { yieldPermille } from '../../src/systems/production/modifiers';
import { arrivals } from '../../src/systems/residents/lifecycle';
import { befriend } from '../../src/systems/residents/friends';
import { computeMood } from '../../src/systems/residents/needs';
import { firewoodADay } from '../../src/systems/seasons/stores';
import { settle } from '../../src/systems/supplies/settle';
import { placesWant } from '../../src/systems/supplies/want';
import { tickAt as supplyTick } from '../../src/systems/supplies/time';
import { dailyGain } from '../../src/systems/threats/pressure';
import { arrivalsToday } from '../../src/systems/tourism/arrivals';
import { trees } from '../../src/systems/trees';
import { burnDay } from '../../src/systems/warmth';
import { snowWalk } from '../../src/systems/weather/effects';
import { createTickCtx } from '../../src/turn';
import { methodOf } from '../../src/state/zones';
import { EMPTY_CHUNK, EX, EZ, natureFixture, setHabitats } from '../fixtures/nature';
import { placeFree, tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { winterFixture } from '../fixtures/winter';
import { feastFixture } from '../festivals/helpers';
import { decor } from '../hearth/helpers';
import { town } from '../tourism/kit';
import { place } from '../village/helpers';

const FIREWOOD = content.goodIndex.get('firewood')!;
const CANDLES = content.goodIndex.get('candles')!;
const S = MAP_SIZE;

/** A context whose `nature` dice always fall on `v`. */
function fixedDice(s: WorldState, v: number): TickCtx {
  const real = createTickCtx(s);
  const rng: Rng = { ...real.rng('nature'), int: (n: number) => Math.min(v, n - 1) } as Rng;
  return { ...real, rng: () => rng };
}

/**
 * What each key's rule comes to in a town set up for it, over enough of it that a tenth shows. A fresh
 * town each time: nothing one reading did may lean on the next.
 */
const READ: Record<TownEffectKey, () => number> = {
  // Families walking in over 300 waves, with three homes standing empty.
  arrivals: () => {
    const s = villageFixture().state;
    for (let i = 0; i < 4; i++) placeFree(s, 'cottage', 70 + 3 * i, 30);
    for (const b of s.buildings) if (b.rt && b.def === 'storehouse') b.rt.store.fill(400);
    s.stats.arrivals = 1;
    s.stats.attractiveness = 100;
    const [hs, rs] = [s.households.length, s.residents.length];
    let came = 0;
    for (let k = 0; k < 300; k++) {
      s.tick += 7;
      came += arrivals(s, createTickCtx(s), createTickCtx(s).rng('residents'));
      s.households.length = hs;
      s.residents.length = rs;
    }
    return came;
  },
  // Work one builder does on a site in a hundred ticks of a work day.
  building: () => {
    const f = villageFixture();
    const s = f.state;
    s.tick = tickAt(0, 1, 2, 10);
    const site = placeFree(s, 'cottage', 70, 30);
    site.stage = 'construction';
    site.rt!.construction = {
      work: 100_000,
      workDone: 0,
      needs: content.goods.map(() => 0),
      delivered: content.goods.map(() => 0),
      paid: 0,
      priority: false,
    };
    const hall = findById(s.buildings, f.b.townHall)!;
    const r = s.residents.find((x) => x.stage === 'adult')!;
    r.jobId = hall.id;
    r.mood = 60;
    r.inside = 0;
    r.move = null;
    r.tile = doorTile(site);
    r.activity = { kind: 'task', taskId: -site.id };
    s.residents = [r];
    const ctx = createTickCtx(s);
    for (let k = 0; k < 100; k++, s.tick++) construction.tick(s, ctx);
    return site.rt!.construction!.workDone;
  },
  // Candles a night for two hundred lanterns.
  candles: () => {
    const s = villageFixture().state;
    for (const fam of s.carrier.families) fam.reserve = 0;
    for (const b of s.buildings) if (b.rt && b.def === 'storehouse') b.rt.store[CANDLES] = 500;
    for (let k = 0; k < 200; k++) decor(s, 'lantern', 34 + (k % 40) * 1.5, 84 + Math.floor(k / 40));
    bumpPlaceInputs(s);
    const wanted = placesWant(s)[CANDLES]!;
    s.tick = supplyTick(0, 17, 30);
    settle(s, createTickCtx(s));
    // Every lantern is lit whatever a night of it costs, and the carrier shops for what it costs.
    expect(s.supplies.lamps).toHaveLength(200);
    const drawn = s.supplies.drawn[s.supplies.drawn.length - 1]![CANDLES]!;
    expect(wanted).toBe(drawn);
    return drawn;
  },
  // Tiles a cart (and a barrow) crosses in a day, on streets of four ticks and five.
  carting: () => {
    const s = villageFixture().state;
    let ticks = 0;
    for (let i = 0; i < 4000; i++) ticks += haulTicks(s, i % 7, i, i % 2 ? 4 : 5);
    return (4000 * 100) / ticks;
  },
  // A garden's yield and a field's growth, together.
  crops: () => {
    const s = villageFixture().state;
    s.tick = tickAt(0, 1, 2, 10);
    const garden = place(s, 'farmstead', 70, 30, 0, 'market-garden');
    const def = content.buildingById.get(garden.def)!;
    let field = 0;
    for (let i = 0; i < 2000; i++) field += grows(s, 4, i, Math.floor(i / 50));
    return yieldPermille(s, garden, def, methodOf(garden)!) + field / 8;
  },
  // Points on a bench's draw.
  draw: () => {
    const s = villageFixture().state;
    decor(s, 'bench', 60.5, 40.5);
    bumpPlaceInputs(s);
    const p = placeIndex(s).places.find((x) => x.source === 'seats')!;
    return p.parts.bent ?? 0;
  },
  festival: () => {
    const { state } = feastFixture(6, 19);
    const plan = state.festival.plan!;
    const rect: Rect = [51, 52, 57, 58];
    plan.site = { rect: [...rect] };
    for (let z = 52; z <= 58; z++) for (let x = 51; x <= 57; x++) state.map.charm[z * S + x] = 20;
    return scoreFestival(state, plan, rect, 40, 40).score!;
  },
  // Firewood the homes burn over forty winter days; the marks and the carrier reckon the same.
  firewood: () => {
    const s = winterFixture().state;
    let burned = 0;
    let reckoned = 0;
    for (let d = 0; d < 40; d++) {
      s.tick += TICKS_PER_DAY * 24;
      for (const h of s.households) h.pantry[FIREWOOD] = 3;
      s.tick = tickAt(1 + d, 3, 2, 8);
      burnDay(s, createTickCtx(s));
      for (const h of s.households) {
        burned += h.warmth!.burnedToday;
        // Fewer logs is not a colder home.
        expect(h.warmth!.coldHours).toBe(0);
      }
      reckoned += firewoodADay(s);
    }
    expect(Math.abs(reckoned - burned)).toBeLessThanOrEqual(reckoned / 12);
    return burned;
  },
  // Points between two who meet two hundred times.
  friendship: () => {
    const s = villageFixture().state;
    const [a, b] = s.residents.filter((r) => r.stage === 'adult' && r.householdId !== 0);
    a!.friends = [];
    b!.friends = [];
    for (let k = 0; k < 400; k++) {
      s.tick += TICKS_PER_HOUR;
      befriend(s, a!, b!, 2);
    }
    return a!.friends[0]!.points;
  },
  guests: () => {
    const { s } = town();
    let n = 0;
    for (let d = 0; d < 400; d++) {
      s.tick = (d * 24 + 7) * TICKS_PER_DAY + 10 * TICKS_PER_HOUR;
      n += arrivalsToday(s);
    }
    return n;
  },
  making: () => {
    const f = villageFixture();
    const bakery = findById(f.state.buildings, f.b.bakery)!;
    return yieldPermille(f.state, bakery, content.buildingById.get(bakery.def)!, methodOf(bakery)!);
  },
  mood: () => {
    const s = villageFixture().state;
    const r = s.residents[0]!;
    r.modifiers = [];
    r.needs = r.needs.map(() => 50);
    return computeMood(s, r);
  },
  // Noise at a workshop's own door.
  noise: () => {
    const f = villageFixture();
    const s = f.state;
    const b = placeFree(s, 'quarry', EX + 4, EZ + 4);
    s.tick = tickAt(0, 1, 2, 12);
    const c = Math.floor(b.z / 16) * (S / 16) + Math.floor(b.x / 16);
    recomputeChunk(s, c, false, null);
    return s.map.charmNoise[(b.z + 1) * S + b.x]!;
  },
  // How far above its base a scarce good is pulled.
  prices: () => {
    const f = villageFixture();
    const s = f.state;
    const bread = content.goodIndex.get('bread')!;
    const base = content.goods[bread]!.basePrice;
    for (const b of s.buildings) if (b.rt) for (const k of ['store', 'output'] as const) b.rt[k][bread] = 0;
    for (const fam of s.carrier.families) fam.rule = 'never';
    s.market.demand[bread] = 40;
    s.market.prices[bread] = base;
    for (let d = 0; d < 30; d++) updatePrices(s);
    return (100 * (s.market.prices[bread]! - base)) / base;
  },
  snow: () => {
    const s = winterFixture().state;
    return snowWalk(s) - 1000;
  },
  threat: () => {
    const s = villageFixture().state;
    s.economy.treasury = 60_000_00;
    return dailyGain(s, 0);
  },
  // An evening's treats: every household's want, and what the town reckons it uses.
  treats: () => {
    const s = villageFixture().state;
    let n = 0;
    for (const h of s.households) {
      const g = basketGroups(basketOf(h)!).find((x) => x.id === 'treats')!;
      n += perDayHundredths(s, g, h);
    }
    const used = familyUseHundredths(s, GOOD_FAMILIES.indexOf('treats'));
    expect(Math.abs(used - n)).toBeLessThanOrEqual(s.households.length);
    return n;
  },
  // Stages a thousand saplings put on in one growth step.
  trees: () => {
    const s = natureFixture().state;
    s.map.tree.fill(0);
    for (let i = 0; i < 1000; i++) s.map.tree[i] = treeValue(1, 1);
    trees.tick(s, createTickCtx(s));
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      expect(treeStage(s.map.tree[i]!)).toBeLessThanOrEqual(TREE_MATURE);
      n += treeStage(s.map.tree[i]!) - 1;
    }
    return n;
  },
  upkeep: () => upkeepPennies(villageFixture().state, 30),
  // The chance itself, found by loading the dice: the highest roll that still sees one.
  wildlife: () => {
    const def = content.wildlife.find((w) => !w.needs && w.rarity >= 40)!;
    const s = natureFixture().state;
    setHabitats(s, EMPTY_CHUNK, Object.fromEntries(def.habitats));
    placeFree(s, 'cottage', EX + 10, EZ + 10);
    for (let x = EX; x < EX + 6; x++) s.map.road[(EZ + 8) * S + x] = 1;
    s.tick = tickAt(0, def.seasons[0]!, 2, def.hours[0]);
    let chance = 0;
    for (let v = 0; v < 1000; v++) {
      s.nature.guide = [];
      rollSightings(s, fixedDice(s, v));
      if (!s.nature.guide.some((e) => e.species === def.id)) break;
      chance = v + 1;
    }
    return chance;
  },
};

const readWith = (key: TownEffectKey, ...n: number[]): number =>
  withEffects(
    n.map((x) => ({ key, n: x })),
    READ[key],
  );

describe('what bends the rules, a key at a time', () => {
  for (const key of PERCENT_EFFECTS) {
    it(`${key}: by its percent either way, and never past ${EFFECTS.percentMost}`, () => {
      const plain = READ[key]();
      expect(plain).toBeGreaterThan(0);
      // Nothing in force, said out loud, is nothing in force.
      expect(readWith(key, 0)).toBe(plain);
      const near = (n: number, percent: number) => {
        const want = (plain * (100 + percent)) / 100;
        const give = Math.max(1, plain * 0.05);
        expect(n, `${key} ${percent}: ${n} of ${plain}`).toBeGreaterThan(want - give);
        expect(n, `${key} ${percent}: ${n} of ${plain}`).toBeLessThan(want + give);
      };
      near(readWith(key, 20), 20);
      near(readWith(key, -20), -20);
      near(readWith(key, 25, -10), 15);
      expect(readWith(key, 40, 40, 40)).toBe(readWith(key, EFFECTS.percentMost));
      expect(readWith(key, -40, -40, -40)).toBe(readWith(key, -EFFECTS.percentMost));
    });
  }

  for (const key of POINT_EFFECTS) {
    it(`${key}: by its points either way, and never past ${EFFECTS.pointsMost}`, () => {
      const plain = READ[key]();
      expect(readWith(key, 0)).toBe(plain);
      expect(readWith(key, 3) - plain).toBe(3);
      expect(readWith(key, -3) - plain).toBe(-3);
      expect(readWith(key, 5, -3) - plain).toBe(2);
      expect(readWith(key, 9, 9, 9) - plain).toBe(EFFECTS.pointsMost);
    });
  }

  it('noise is of what is already heard: a quiet meadow stays quiet', () => {
    const read = () => {
      const s = villageFixture().state;
      recomputeChunk(s, EMPTY_CHUNK, false, null);
      const [x0, z0] = chunkRect(EMPTY_CHUNK);
      return s.map.charmNoise[z0 * S + x0]!;
    };
    expect(read()).toBe(0);
    expect(withEffects([{ key: 'noise', n: 6 }], read)).toBe(0);
  });

  it('prices go back to what a thing costs, whatever the swing, when there is plenty of it', () => {
    expect(targetPrice(100, 300)).toBe(targetPrice(100, 300, 50));
    expect(targetPrice(100, 60, 50)).toBeLessThan(targetPrice(100, 60));
    expect(targetPrice(100, 2400, 50)).toBeGreaterThan(targetPrice(100, 2400));
  });
});
