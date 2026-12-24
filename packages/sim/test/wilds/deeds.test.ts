// What the river, the wood and the hill notice, counted where it is done: by a seat's command, by the
// foresters, by whatever goes up on a lot. What is taken back the way it came is nobody's fault.
import { wildDeeds } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { deed, takeBack, worth } from '../../src/systems/wilds/deeds';
import { isFree, readLand } from '../../src/systems/wilds/land';
import { looksMissing } from '../../src/systems/wilds/looks';
import { because, turnOfMonth } from '../../src/systems/wilds/regard';
import { run } from '../helpers';
import { at, town } from './kit';

const S = MAP_SIZE;
const count = (s: WorldState, id: string): number => s.wilds.deeds.find((d) => d.id === id)?.n ?? 0;
const mid = (v: number): number => v * TILE_FP + TILE_FP / 2;

/** Open ground out of everybody's way, by a test of its own. */
function spot(s: WorldState, good: (i: number) => boolean): number {
  const land = readLand(s);
  for (let i = 0; i < S * S; i++) if (isFree(land, i) && good(i)) return i;
  throw new Error('no such ground');
}

describe('deeds', () => {
  it('counts a tree felled and a tree planted, and forgives a sapling pulled out again', () => {
    const s = town('village');
    const wood = spot(s, (i) => (s.map.tree[i]! & 7) === 3 && s.map.height[i]! === 2);
    run(s, { t: 'tree.remove', tiles: [at(wood)] });
    expect(count(s, 'felled')).toBe(1);
    const [x, z] = at(wood);
    run(s, { t: 'tree.plant', x, z, species: 'oak' });
    expect(count(s, 'planted')).toBe(1);
    run(s, { t: 'tree.remove', tiles: [[x, z]] });
    expect(count(s, 'planted')).toBe(0);
    expect(count(s, 'felled')).toBe(1);
    // One tree is not yet an opinion.
    expect(s.wilds.pending[1]).toBe(0);
  });

  it('weighs what was felled against what was put back, as one sum', () => {
    const s = town('village');
    const points = (id: string): number => s.wilds.deeds.find((d) => d.id === id)?.points ?? 0;
    deed(s, 'felled', 138);
    deed(s, 'planted', 56);
    expect([points('felled'), points('planted'), s.wilds.pending[1]]).toEqual([-41, 0, -41]);
    expect(because(s, 'wood')[0]).toMatch(/138 trees felled since .*, and only 56 put back/);
    deed(s, 'planted', 100);
    expect([points('felled'), points('planted'), s.wilds.pending[1]]).toEqual([0, 9, 9]);
    expect(because(s, 'wood')[0]).toMatch(/156 trees planted since .*, to 138 felled/);
    takeBack(s, 'planted', 18);
    expect([points('felled'), points('planted'), s.wilds.pending[1]]).toEqual([0, 0, 0]);
  });

  it('knows a bank from a slope', () => {
    const s = town('village');
    // (The strip right at the water is sand, where nothing roots: the bank's grass starts a step back.)
    const river = (i: number): boolean =>
      [i - 2, i + 2, i - 2 * S, i + 2 * S].some((j) => s.map.water[j] === 1);
    const bank = spot(s, (i) => river(i) && !s.map.tree[i] && s.map.terrain[i] === 0);
    const [x, z] = at(bank);
    run(s, { t: 'tree.plant', x, z, species: 'willow' });
    expect(count(s, 'bank-planted')).toBe(1);
    const slope = spot(s, (i) => s.map.height[i]! >= 4 && (s.map.tree[i]! & 7) === 3);
    run(s, { t: 'tree.remove', tiles: [at(slope)] });
    expect(count(s, 'slope-bared')).toBe(1);
  });

  it('lets a hedge be thought better of, and minds one that was there', () => {
    const s = town('village');
    const free = spot(s, (i) => !s.map.tree[i] && s.map.terrain[i] === 0 && s.map.height[i]! < 3);
    const [x, z] = at(free);
    run(s, { t: 'decor.place', def: 'hedge', fx: mid(x), fz: mid(z), rot: 0 });
    expect(count(s, 'hedge-laid')).toBe(1);
    const id = s.decor[s.decor.length - 1]!.id;
    run(s, { t: 'decor.remove', ids: [id] });
    expect(count(s, 'hedge-laid')).toBe(0);
    expect(count(s, 'hedge-grubbed')).toBe(0);
    run(s, { t: 'decor.place', def: 'hedge', fx: mid(x), fz: mid(z), rot: 0 });
    s.wilds.deeds = [];
    run(s, { t: 'decor.remove', ids: [s.decor[s.decor.length - 1]!.id] });
    expect(count(s, 'hedge-grubbed')).toBe(1);
  });

  it('counts ground moved about by the square', () => {
    const s = town('village');
    s.economy.treasury = 1_000_000;
    const flat = spot(
      s,
      (i) => s.map.height[i] === 2 && [i - 1, i + 1, i - S, i + S].every((j) => s.map.height[j] === 2),
    );
    run(s, { t: 'terrain.raise', tiles: [at(flat)] });
    expect(count(s, 'leveled')).toBe(1);
  });

  it('comes to no more in a year than its row allows, either way', () => {
    for (const def of wildDeeds) {
      expect(Math.abs(worth(def, 100_000)), def.id).toBe(def.most);
      expect(Math.sign(worth(def, 100_000)), def.id).toBe(Math.sign(def.points));
      expect(worth(def, 0) === 0, def.id).toBe(true);
    }
  });

  it('has something that looks at everything that is looked at, and says something for each', () => {
    expect(looksMissing()).toEqual([]);
    const s = town('village');
    turnOfMonth(s);
    const seen = s.wilds.deeds.filter((d) => wildDeeds.find((w) => w.id === d.id)!.look);
    expect(seen.length).toBeGreaterThan(1);
    for (const d of seen) expect(d.n).toBeGreaterThan(0);
  });

  it('answers a deed with a deed that answers it back', () => {
    for (const def of wildDeeds) {
      if (!def.against) continue;
      const other = wildDeeds.find((d) => d.id === def.against);
      expect(other?.against, def.id).toBe(def.id);
      expect(other?.power, def.id).toBe(def.power);
      expect(def.because.met?.length, def.id).toBeGreaterThan(0);
    }
  });
});
