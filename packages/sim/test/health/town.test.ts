// The Town's health kinds (view/healthTown.ts): each flags its case, built by hand, and stays quiet
// on its near miss.
import { content } from '@qoti/content';
import { afterEach, describe, expect, it } from 'vitest';
import { MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR, Zone } from '../../src/constants';
import type { DistrictRow, WorldState } from '../../src/contracts';
import { detectors } from '../../src/systems/hearth/patterns/detectors';
import { HealthWatch, type HealthKind } from '../../src/view/health';
import {
  goalUnmeetable,
  patternUnproducible,
  policyIdle,
  RESTYLE_WAIT_TICKS,
  restyleStarved,
} from '../../src/view/healthTown';
import { accepted, madeLastSeason, placeAnywhere, townFixture } from '../agreements/helpers';
import { good } from '../ledger/helpers';
import { COAL, steamFixture } from '../steam/fixture';

const DAY = TICKS_PER_DAY;
const HOUR = TICKS_PER_HOUR;

/** A look every hour for `ticks` more, and the kind's issues from the last one. */
function lookFor(w: HealthWatch, s: WorldState, kind: HealthKind, ticks: number) {
  let last = w.check(s).filter((i) => i.kind === kind);
  for (let t = HOUR; t <= ticks; t += HOUR) {
    s.tick += HOUR;
    last = w.check(s).filter((i) => i.kind === kind);
  }
  return last;
}

/** A district painted over the given tiles. */
function district(s: WorldState, tiles: number[], over: Partial<DistrictRow>): DistrictRow {
  const id = s.districts.list.length + 1;
  const row: DistrictRow = { id, name: 'The Test', drawnBy: 0, policy: null, style: null, ...over };
  s.districts.list.push(row);
  for (const t of tiles) s.map.district[t] = id;
  return row;
}

/** Bare tiles: no road, no zone, nothing standing. */
function bare(s: WorldState, n: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < MAP_SIZE * MAP_SIZE && out.length < n; t++)
    if (!s.map.road[t] && !s.map.zone[t] && !s.map.occupant[t]) out.push(t);
  return out;
}

describe('goal-unmeetable', () => {
  const town = content.charterById.get('town')!;

  it('finds every goal of the Town Charter within a Village’s reach', () => {
    const { state: s } = townFixture();
    s.charter.rank = 'village';
    s.hearth.unlocked.push('craftsfolk');
    for (const g of town.goals) expect(goalUnmeetable(s, g), g.id).toBeNull();
  });

  it('flags a goal past what content can give, once', () => {
    const { state: s } = townFixture();
    const flavors = town.goals.find((g) => g.measure.what === 'foodFlavors')!;
    expect(goalUnmeetable(s, { ...flavors, target: 99 })).toContain('99 flavors');
    const tier = town.goals.find((g) => g.measure.what === 'tierResidents')!;
    s.hearth.unlocked = s.hearth.unlocked.filter((u) => u !== 'craftsfolk');
    expect(goalUnmeetable(s, tier)).toContain('craftsfolk');
    s.charter.charter = 'town';
    s.charter.progress = town.goals.map(() => 0);
    const w = new HealthWatch();
    expect(lookFor(w, s, 'goal-unmeetable', 0)).toHaveLength(1);
    expect(lookFor(w, s, 'goal-unmeetable', HOUR)).toHaveLength(0);
  });
});

describe('contract-unmeetable', () => {
  const cider = () => good('cider');

  it('flags a contract for a good nobody holds or makes, after a day', () => {
    const { state: s } = townFixture();
    const a = accepted(s, { good: cider(), deadline: 40 });
    const w = new HealthWatch();
    expect(lookFor(w, s, 'contract-unmeetable', DAY - HOUR)).toHaveLength(0);
    const issues = lookFor(w, s, 'contract-unmeetable', HOUR);
    expect(issues.map((i) => i.id)).toEqual([a.id]);
    expect(issues[0]!.text).toContain('cider');
  });

  it('stays quiet when the goods are in store, and once it is judged', () => {
    const { state: s } = townFixture();
    const a = accepted(s, { good: cider(), deadline: 40 });
    madeLastSeason(s, [['cider', 30]]);
    const w = new HealthWatch();
    expect(lookFor(w, s, 'contract-unmeetable', 2 * DAY)).toHaveLength(0);
    for (const b of s.buildings) b.rt?.store.fill(0);
    a.status = 'short';
    expect(lookFor(w, s, 'contract-unmeetable', 2 * DAY)).toHaveLength(0);
  });
});

describe('contract-unsent', () => {
  it('flags goods the town holds and the cart leaves for three days, and not once some have gone', () => {
    const { state: s } = townFixture();
    const a = accepted(s, { good: good('cloth'), deadline: 40 });
    madeLastSeason(s, [['cloth', 30]]);
    const w = new HealthWatch();
    expect(lookFor(w, s, 'contract-unsent', 3 * DAY - HOUR)).toHaveLength(0);
    const issues = lookFor(w, s, 'contract-unsent', HOUR);
    expect(issues.map((i) => i.id)).toEqual([a.id]);
    expect(issues[0]!.text).toContain('cloth');
    a.delivered = 5;
    expect(lookFor(w, s, 'contract-unsent', HOUR)).toHaveLength(0);
  });

  it('stays quiet while the town has none to spare', () => {
    const { state: s } = townFixture();
    accepted(s, { good: good('cloth'), deadline: 40 });
    expect(lookFor(new HealthWatch(), s, 'contract-unsent', 4 * DAY)).toHaveLength(0);
  });
});

describe('engine-cold', () => {
  const cold = () => {
    const f = steamFixture();
    f.engine.rt!.input[COAL] = 0;
    f.state.economy.treasury = 1_000_000;
    return f;
  };

  it('flags an engine with hands and no coal for a whole day', () => {
    const { state: s, engine } = cold();
    const w = new HealthWatch();
    expect(lookFor(w, s, 'engine-cold', DAY - HOUR)).toHaveLength(0);
    expect(lookFor(w, s, 'engine-cold', HOUR).map((i) => i.id)).toEqual([engine.id]);
  });

  it('stays quiet with coal in the bunker, with none allowed, and with no coins to buy it', () => {
    const fed = cold();
    fed.engine.rt!.input[COAL] = content.steam.coalPerDay;
    expect(lookFor(new HealthWatch(), fed.state, 'engine-cold', DAY)).toHaveLength(0);
    const refused = cold();
    for (const f of refused.state.carrier.families) f.rule = 'never';
    expect(lookFor(new HealthWatch(), refused.state, 'engine-cold', DAY)).toHaveLength(0);
    const poor = cold();
    poor.state.economy.treasury = 0;
    expect(lookFor(new HealthWatch(), poor.state, 'engine-cold', DAY)).toHaveLength(0);
  });
});

describe('policy-idle', () => {
  it('flags a policy drawn over ground it cannot touch, after a day', () => {
    for (const policy of ['market', 'garden', 'mill'] as const) {
      const { state: s } = townFixture();
      const d = district(s, bare(s, 12), { policy });
      expect(policyIdle(s, d.id), policy).not.toBeNull();
      const w = new HealthWatch();
      expect(lookFor(w, s, 'policy-idle', DAY - HOUR)).toHaveLength(0);
      expect(lookFor(w, s, 'policy-idle', HOUR).map((i) => i.id)).toEqual([d.id]);
    }
  });

  it('stays quiet over ground the policy works on, and with no policy', () => {
    const cases = [
      ['market', Zone.shops],
      ['garden', Zone.homesLow],
      ['mill', Zone.crafts],
    ] as const;
    for (const [policy, zone] of cases) {
      const { state: s } = townFixture();
      const tiles = bare(s, 12);
      for (const t of tiles) s.map.zone[t] = zone;
      const d = district(s, tiles, { policy });
      expect(policyIdle(s, d.id), policy).toBeNull();
      d.policy = null;
      expect(policyIdle(s, d.id)).toBeNull();
    }
  });

  it('lets the Old Town wait for the age to turn', () => {
    const { state: s } = townFixture();
    const d = district(s, bare(s, 12), { policy: 'old-town' });
    expect(policyIdle(s, d.id)).toBeNull();
    s.era = { now: 'steam', since: 0 };
    expect(policyIdle(s, d.id)).toContain('old age');
  });
});

describe('restyle-starved', () => {
  const steam = content.styles.find((x) => x.era === 'steam')!.id;
  const setup = () => {
    const { state: s } = townFixture();
    s.era = { now: 'steam', since: 0 };
    s.buildings = s.buildings.filter((b) => b.stage !== 'built' || b.def === 'storehouse');
    const d = district(s, bare(s, 12), { style: steam, restyle: { style: steam, startedTick: 0 } });
    return { s, d };
  };

  it('flags a restyle whose material nothing brings, after days', () => {
    const { s, d } = setup();
    for (const f of s.carrier.families) f.rule = 'never';
    expect(restyleStarved(s, d.id)).not.toBeNull();
    const w = new HealthWatch();
    expect(lookFor(w, s, 'restyle-starved', RESTYLE_WAIT_TICKS - HOUR)).toHaveLength(0);
    expect(lookFor(w, s, 'restyle-starved', HOUR).map((i) => i.id)).toEqual([d.id]);
  });

  it('stays quiet when the store holds it, and when no restyle is under way', () => {
    const { s, d } = setup();
    for (const f of s.carrier.families) f.rule = 'never';
    const store = s.buildings.find((b) => b.def === 'storehouse')!;
    store.rt!.store.fill(100);
    expect(restyleStarved(s, d.id)).toBeNull();
    store.rt!.store.fill(0);
    delete d.restyle;
    expect(restyleStarved(s, d.id)).toBeNull();
  });
});

describe('guest-stranded', () => {
  it('flags a guest with no inn to stay at, once', () => {
    const { state: s } = townFixture();
    s.tourism.guests.push({ id: 7, inn: 999_999, arrived: 0, nights: 2, stops: [] });
    const w = new HealthWatch();
    expect(lookFor(w, s, 'guest-stranded', 0).map((i) => i.id)).toEqual([7]);
    expect(lookFor(w, s, 'guest-stranded', HOUR)).toHaveLength(0);
  });

  it('stays quiet about a guest with a room and an evening planned', () => {
    const { state: s } = townFixture();
    const inn = placeAnywhere(s, 'inn');
    s.tourism.guests.push({
      id: 8,
      inn: inn.id,
      arrived: 0,
      nights: 2,
      stops: [[`host:${inn.id}`, content.tourism.planHour]],
    });
    expect(lookFor(new HealthWatch(), s, 'guest-stranded', 2 * DAY)).toHaveLength(0);
  });
});

describe('pattern-unproducible', () => {
  const id = content.patterns[0]!.id;
  const detector = content.patterns[0]!.detector;
  const real = detectors.get(detector)!;
  afterEach(() => {
    (detectors as Map<string, typeof real>).set(detector, real);
  });

  it('finds every pattern findable', () => {
    for (const p of content.patterns) expect(patternUnproducible(p.id), p.id).toBeNull();
  });

  it('says when nothing can find a pattern, and when there is no such pattern', () => {
    (detectors as Map<string, typeof real>).delete(detector);
    expect(patternUnproducible(id)).toContain(id);
    expect(patternUnproducible('no-such-thing')).toContain('no-such-thing');
  });
});
