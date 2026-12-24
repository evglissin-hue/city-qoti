// The Forester's Lodge (docs/spec/13-ledger.md, Land and specialized buildings): it replants its
// own wood and cuts firewood toward the Fuel mark.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { BuildingStatus, MAP_SIZE, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, SeasonHand, WorldState } from '../../src/contracts';
import { TREE_SPECIES, treeStage, treeValue } from '../../src/map/layers';
import { insertBuilding } from '../../src/state/place';
import { HealthWatch, VAIN_TICKS } from '../../src/view/health';
import { buildingDetail } from '../../src/view/inspect';
import { lodgeYield, woodsThin } from '../../src/systems/production/forestry';
import { woodpile } from '../../src/systems/seasons/stores';
import { hamletFixture } from '../fixtures/hamlet';
import { tickAt } from '../fixtures/seasonsPlace';
import { building, good, hire, stockOf, ticks, toWork } from '../ledger/helpers';

const S = MAP_SIZE;
const H = TICKS_PER_HOUR;

function lodgeWithGrove(state: WorldState): Building {
  const d = content.buildingById.get('foresters-lodge')!;
  const b = insertBuilding(state, null, d, 120, 80, 0, 0, { site: false });
  for (let z = 82; z < 92; z++) {
    for (let x = 118; x < 128; x++) {
      if (!state.map.occupant[z * S + x]) state.map.tree[z * S + x] = treeValue(TREE_SPECIES.oak, 3);
    }
  }
  return b;
}

function stock(f: ReturnType<typeof hamletFixture>, id: string, n: number): void {
  building(f.state, f.b.stall).rt!.store[good(id)] = n;
}

function saplings(state: WorldState): number {
  let n = 0;
  for (let z = 70; z < 100; z++) {
    for (let x = 108; x < 138; x++) {
      const v = state.map.tree[z * S + x]!;
      if (v !== 0 && treeStage(v) === 0) n++;
    }
  }
  return n;
}

describe("the Forester's Lodge", () => {
  it('plants a sapling in its range for every tree it fells', () => {
    const f = hamletFixture();
    stock(f, 'firewood', 500);
    stock(f, 'timber', 500);
    const lodge = lodgeWithGrove(f.state);
    const before = saplings(f.state);
    toWork(f.state, hire(f.state, lodge.id, 1));
    ticks(f.state, 3 * H);
    expect(stockOf(lodge, 'output', 'timber')).toBe(4);
    expect(saplings(f.state)).toBeGreaterThan(before);
  });

  it('cuts firewood from Summer day 4 while the woodpile is under the Fuel mark, timber once over it', () => {
    const f = hamletFixture();
    stock(f, 'timber', 500);
    f.state.tick = tickAt(0, 1, 4, 9);
    const lodge = lodgeWithGrove(f.state);
    const mark = f.state.seasonPlan.reserve * Math.max(1, f.state.households.length);
    expect(woodpile(f.state)).toBeLessThan(mark);
    expect(lodgeYield(f.state, lodge)).toEqual(['firewood', 6]);
    toWork(f.state, hire(f.state, lodge.id, 1));
    ticks(f.state, 3 * H);
    expect(stockOf(lodge, 'output', 'firewood')).toBe(6);
    expect(stockOf(lodge, 'output', 'timber')).toBe(0);

    stock(f, 'firewood', mark + 10);
    expect(lodgeYield(f.state, lodge)).toEqual(['timber', 4]);
    ticks(f.state, 3 * H);
    expect(stockOf(lodge, 'output', 'timber')).toBe(4);
  });

  it("follows the Ledger's own Fuel mark when the plan sets one", () => {
    const f = hamletFixture();
    stock(f, 'timber', 500);
    f.state.tick = tickAt(0, 1, 5, 9);
    f.state.seasonPlan.fuel = 1;
    const lodge = lodgeWithGrove(f.state);
    stock(f, 'firewood', f.state.households.length + 1);
    expect(lodgeYield(f.state, lodge)[0]).toBe('timber');
  });

  it('cuts firewood in spring while the woodpile is under the carrier reserve', () => {
    const f = hamletFixture();
    stock(f, 'timber', 500);
    // Before the carrier's 10:00 round, which would fill the woodpile itself.
    f.state.tick = tickAt(0, 0, 2, 6);
    const lodge = lodgeWithGrove(f.state);
    const reserve = f.state.carrier.families[1]!.reserve;
    stock(f, 'firewood', 0);
    expect(woodpile(f.state)).toBeLessThan(reserve);
    toWork(f.state, hire(f.state, lodge.id, 1));
    ticks(f.state, 3 * H);
    expect(stockOf(lodge, 'output', 'firewood')).toBe(6);
  });

  it('alternates fuel and timber when both are short, whichever it made less of today', () => {
    const f = hamletFixture();
    f.state.tick = tickAt(0, 1, 4, 9);
    const lodge = lodgeWithGrove(f.state);
    const t = good('timber');
    const w = good('firewood');
    for (const b of f.state.buildings) {
      if (!b.rt) continue;
      b.rt.store[t] = 0;
      b.rt.output[t] = 0;
    }
    expect(lodgeYield(f.state, lodge)[0]).toBe('firewood');
    lodge.rt!.producedToday[w] = 6;
    expect(lodgeYield(f.state, lodge)[0]).toBe('timber');
    lodge.rt!.producedToday[t] = 8;
    expect(lodgeYield(f.state, lodge)[0]).toBe('firewood');
  });

  describe('once the town has grown into its woods', () => {
    const def = content.buildingById.get('foresters-lodge')!;

    /** A lodge at `level` with `n` grown oaks on the ring `from` tiles out, and no other tree near. */
    function lodgeWithRing(state: WorldState, level: number, from: number, n: number): Building {
      const b = insertBuilding(state, null, def, 120, 80, 0, 0, { site: false });
      b.level = level;
      state.map.tree.fill(0);
      let left = n;
      for (let x = b.x - from; x <= b.x + from && left > 0; x++) {
        const i = (b.z + from + 1) * S + x;
        if (state.map.occupant[i] || state.map.road[i]) continue;
        state.map.tree[i] = treeValue(TREE_SPECIES.oak, 3);
        left--;
      }
      expect(left).toBe(0);
      return b;
    }

    it('fells in the ground its level reaches, where eight tiles used to be all that counted', () => {
      const f = hamletFixture();
      stock(f, 'firewood', 500);
      stock(f, 'timber', 500);
      const lodge = lodgeWithRing(f.state, 3, 10, 16);
      expect(woodsThin(f.state, lodge, def)).toBe(false);
      lodge.level = 1;
      expect(woodsThin(f.state, lodge, def)).toBe(true);
      lodge.level = 3;
      toWork(f.state, hire(f.state, lodge.id, 1));
      ticks(f.state, 3 * H);
      expect(stockOf(lodge, 'output', 'timber')).toBe(4);
    });

    it('plants a thin wood back until it holds its twelve, says so, and then fells', () => {
      const f = hamletFixture();
      stock(f, 'firewood', 500);
      stock(f, 'timber', 500);
      const lodge = lodgeWithRing(f.state, 3, 10, 10);
      const planting = 'Planting its woods back before it fells any more';
      expect(buildingDetail(f.state, lodge.id)!.status).toContain(planting);
      toWork(f.state, hire(f.state, lodge.id, 1));
      ticks(f.state, 6 * H);
      expect(saplings(f.state)).toBe(2);
      expect(stockOf(lodge, 'output', 'timber')).toBe(0);
      expect(woodsThin(f.state, lodge, def)).toBe(false);
      expect(buildingDetail(f.state, lodge.id)!.status).not.toContain(planting);
      ticks(f.state, 3 * H);
      expect(stockOf(lodge, 'output', 'timber')).toBe(4);
    });

    it('with no ground left to plant, rests and says so, and keeps the trees its wood comes back from', () => {
      const f = hamletFixture();
      stock(f, 'firewood', 500);
      stock(f, 'timber', 500);
      const lodge = lodgeWithRing(f.state, 3, 10, 5);
      // Fields to the last tile.
      const { fieldOwner, tree } = f.state.map;
      for (let i = 0; i < fieldOwner.length; i++) if (!tree[i]) fieldOwner[i] = 1;
      const trees = () => tree.reduce((n, v) => n + (v ? 1 : 0), 0);
      const resting = 'Too few trees within 12 tiles to fell, and no ground to plant more';
      toWork(f.state, hire(f.state, lodge.id, 1));
      ticks(f.state, 2 * H);
      expect(trees()).toBe(5);
      expect(stockOf(lodge, 'output', 'timber')).toBe(0);
      expect(lodge.rt!.status & BuildingStatus.noTrees).toBeTruthy();
      expect(buildingDetail(f.state, lodge.id)!.status).toContain(resting);
      // Three tiles of a field come free: few enough that throwing at random would mostly miss them.
      for (let x = 112; x < 115; x++) fieldOwner[90 * S + x] = 0;
      ticks(f.state, 7 * H);
      expect(trees()).toBe(7);
      expect(stockOf(lodge, 'output', 'timber')).toBe(0);
      expect(buildingDetail(f.state, lodge.id)!.status).not.toContain(
        'Output is piling up, waiting for a porter',
      );
    });
  });

  it('is caught when its hands work for days, make nothing and say nothing of why', () => {
    /** Looks hourly at a lodge whose hand is at work, `hours` long; true once it is flagged. */
    const flagged = (
      hours: number,
      set: (lodge: Building, hour: number, s: WorldState) => unknown,
    ): boolean => {
      const f = hamletFixture();
      const s = f.state;
      const lodge = lodgeWithGrove(s);
      hire(s, lodge.id, 1);
      lodge.rt!.present = 1;
      const watch = new HealthWatch();
      let found = false;
      for (let h = 0; h <= hours; h++) {
        set(lodge, h, s);
        s.tick += H;
        found ||= watch.check(s).some((i) => i.kind === 'works-in-vain' && i.id === lodge.id);
      }
      return found;
    };
    const enough = VAIN_TICKS / H;
    expect(flagged(enough - 1, () => {})).toBe(false);
    expect(flagged(enough + 1, () => {})).toBe(true);
    // A crate now and then, or a word on the building, and nobody is fooled.
    expect(flagged(2 * enough, (l, h) => (l.rt!.producedToday[good('timber')] = h % 24 === 0 ? 4 : 0))).toBe(
      false,
    );
    expect(flagged(2 * enough, (l) => (l.rt!.status |= BuildingStatus.noTrees))).toBe(false);
    // Nor for a season in the hedges, when the panel says that the axes are hung up.
    const hedges: SeasonHand = {
      season: 0,
      laid: 0,
      name: 'A Season in the Hedges',
      cards: [],
      force: [],
      terms: ['axes-hung-up'],
    };
    expect(flagged(2 * enough, (_lodge, _hour, s) => (s.hand.season = hedges))).toBe(false);
    // Nobody at work is another matter.
    expect(flagged(2 * enough, (l) => (l.rt!.present = 0))).toBe(false);
  });
});
