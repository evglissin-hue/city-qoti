// The shy ones: their hours, their places, few, and the same for both seats.
import { describe, expect, it } from 'vitest';
import { boxing, planShy, SHY_CAP, shyAbout, type Shy, type ShyKind, type ShyReader } from './wildPlan';

/** Grass; a wood west of x 40 with loose trees along its edge; a river at z 60 to 62; fields; a village; a road at z 35. */
function valley(): ShyReader {
  const tree = (x: number, z: number): number => (x < 40 || (x < 44 && (x * 7 + z * 3) % 5 === 0) ? 1 : 0);
  const water = (_x: number, z: number): number => (z >= 60 && z <= 62 ? 1 : 0);
  const field = (x: number, z: number): boolean => x >= 70 && x <= 90 && z >= 40 && z <= 55;
  const occupant = (x: number, z: number): number =>
    x >= 48 && x <= 60 && z >= 22 && z <= 34 && x % 4 < 2 && z % 4 < 2 ? 9 : 0;
  return {
    terrain: (x, z) => (water(x, z) ? 6 : field(x, z) ? 7 : z > 64 ? 1 : 0),
    water,
    road: (_x, z) => (z === 35 ? 1 : 0),
    tree,
    occupant,
    field,
    room: (x, z) => (z === 61 ? { x: x + 0.5, z: 61.5, rx: 1.2, rz: 0.9 } : null),
  };
}

const HOURS: Record<ShyKind, number[]> = {
  badger: [22, 1],
  hare: [6, 18.5],
  hedgehog: [20, 2],
  otter: [6, 19],
  squirrel: [9, 15],
};
const all = (kind: ShyKind, season = 2): Shy[] => {
  const out: Shy[] = [];
  for (let day = 1; day <= 6; day++)
    for (const hour of HOURS[kind])
      for (const [focusX, focusZ] of [
        [45, 45],
        [54, 28],
        [80, 60],
        [60, 75],
      ] as const)
        out.push(
          ...planShy(valley(), { focusX, focusZ, hour, season, day, level: 'all' }).filter(
            (w) => w.kind === kind,
          ),
        );
  return out;
};

describe('the shy ones', () => {
  it('keep their hours and seasons', () => {
    expect([...shyAbout(13, 1, 4)]).toEqual(['squirrel']);
    expect(shyAbout(23, 1, 4)).toEqual(new Set(['badger', 'hedgehog']));
    expect(shyAbout(23, 3, 4).size).toBe(0);
    expect(shyAbout(7, 1, 4).has('otter')).toBe(true);
    expect(shyAbout(7, 3, 4, true).has('otter')).toBe(false);
    // Hares box in the first days of spring, and are about till late in the morning for it.
    expect(boxing(0, 2)).toBe(true);
    expect(boxing(1, 2)).toBe(false);
    expect(shyAbout(10, 0, 2).has('hare')).toBe(true);
    expect(shyAbout(10, 1, 2).has('hare')).toBe(false);
  });

  it('are the same for both seats, and few', () => {
    for (const hour of [1, 6, 10, 19, 22])
      for (let day = 1; day <= 6; day++) {
        const at = { focusX: 50, focusZ: 40, hour, season: 0, day, level: 'some' as const };
        const a = planShy(valley(), at);
        expect(planShy(valley(), at)).toEqual(a);
        for (const kind of Object.keys(SHY_CAP.some) as ShyKind[])
          expect(a.filter((w) => w.kind === kind).length).toBeLessThanOrEqual(SHY_CAP.some[kind]);
        expect(planShy(valley(), { ...at, level: 'none' })).toEqual([]);
      }
  });

  it('are where such a one would be', () => {
    const m = valley();
    const at = (w: { x: number; z: number }): [number, number] => [Math.floor(w.x), Math.floor(w.z)];
    const by = (x: number, z: number, r: number, f: (x: number, z: number) => boolean): boolean => {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (f(x + dx, z + dz)) return true;
      return false;
    };
    for (const kind of Object.keys(HOURS) as ShyKind[]) {
      const some = all(kind, kind === 'hare' ? 0 : 2);
      expect(some.length, kind).toBeGreaterThan(0);
      for (const w of some) {
        const [x, z] = at(w);
        if (kind === 'otter') {
          expect(m.water(x, z)).toBe(1);
          continue;
        }
        expect(m.water(x, z) + m.occupant(x, z) + m.road(x, z) + m.tree(x, z), kind).toBe(0);
        if (kind === 'hedgehog') expect(by(x, z, 1, (a, b) => m.occupant(a, b) > 0)).toBe(true);
        if (kind === 'squirrel') expect(m.tree(w.cx, w.cz)).toBe(1);
        if (kind === 'badger') {
          expect(by(x, z, 3, (a, b) => m.tree(a, b) > 0)).toBe(true);
          expect(by(x, z, 2, (a, b) => m.occupant(a, b) > 0 || m.road(a, b) > 0)).toBe(false);
        }
        if (kind === 'hare') expect(by(x, z, 3, (a, b) => m.occupant(a, b) > 0)).toBe(false);
      }
    }
  });

  it('box in twos', () => {
    const pairs = all('hare', 0).filter((w) => w.pair !== undefined);
    expect(pairs.length).toBeGreaterThan(0);
    for (const w of pairs)
      expect(pairs.some((o) => o.pair !== w.pair && o.seed === w.seed && o.x === w.x)).toBe(true);
  });
});
