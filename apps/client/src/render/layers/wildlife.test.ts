import { AGENT_STRIDE, MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  deerLawns,
  folkNear,
  openTile,
  planWildlife,
  wander,
  WILD_CAP,
  wildAbout,
  type WildReader,
} from './wildlife';

/**
 * A small test valley: grass everywhere, a wood to the west (x < 40), a river at z 60..61 (shallow,
 * the bank either side), a field at x 70..80, z 40..50, a building at 50..52, 30..32, and a road
 * along z 35.
 */
function valley(): WildReader {
  const tree = (x: number, _z: number) => (x < 40 ? 1 : 0);
  const water = (_x: number, z: number) => (z === 60 || z === 61 ? 1 : 0);
  const field = (x: number, z: number) => x >= 70 && x <= 80 && z >= 40 && z <= 50;
  const occupant = (x: number, z: number) => (x >= 50 && x <= 52 && z >= 30 && z <= 32 ? 9 : 0);
  return {
    terrain: (x, z) => (water(x, z) ? 6 : field(x, z) ? 7 : z > 64 ? 1 : 0),
    water,
    road: (_x, z) => (z === 35 ? 1 : 0),
    tree,
    occupant,
    field,
  };
}

const at = (hour: number, extra: Partial<Parameters<typeof planWildlife>[1]> = {}) => ({
  focusX: 45,
  focusZ: 45,
  hour,
  season: 0,
  day: 4,
  level: 'all' as const,
  ...extra,
});

describe('the deer of the valley’s turn', () => {
  it('keep to their lawn all winter, all day, and are nowhere to be seen on it in summer', () => {
    const m = valley();
    let tile = -1;
    for (let z = 34; z < 58 && tile < 0; z++)
      for (let x = 34; x < 58 && tile < 0; x++) {
        let open = true;
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) open &&= openTile(m, x + dx, z + dz);
        if (open) tile = z * MAP_SIZE + x;
      }
    expect(tile).toBeGreaterThan(0);
    const on = (hour: number, season: number, day: number) =>
      planWildlife(m, at(hour, { season, day, lawns: [tile] })).filter(
        (w) =>
          w.kind === 'deer' &&
          Math.hypot(w.x - (tile % MAP_SIZE) - 0.5, w.z - Math.floor(tile / MAP_SIZE) - 0.5) < 2,
      ).length;
    for (const day of [1, 3, 6]) for (const hour of [7, 13, 18]) expect(on(hour, 3, day)).toBeGreaterThan(2);
    expect(on(13, 1, 3)).toBe(0);
    expect(on(23, 3, 3)).toBe(0);
  });

  it('come down to every lawn they were ever sent to', () => {
    const made = { power: 'wood', turn: 'deer', standing: 'made' };
    const view = {
      past: [
        { ...made, tile: 5 },
        { ...made, turn: 'giant', tile: 6 },
      ],
      moves: [
        { ...made, tile: 7 },
        { ...made, tile: 8, standing: 'foretold' },
      ],
    } as unknown as Parameters<typeof deerLawns>[0];
    expect(deerLawns(view)).toEqual([5, 7]);
    expect(deerLawns(null)).toEqual([]);
  });
});

describe('wildlife', () => {
  it('keeps each kind to its hours', () => {
    expect(wildAbout(6, 0, 1).has('deer')).toBe(true);
    expect(wildAbout(13, 0, 1).has('deer')).toBe(false);
    expect(wildAbout(13, 0, 1).has('rabbit')).toBe(true);
    expect(wildAbout(23, 0, 1).has('rabbit')).toBe(false);
    expect(wildAbout(23, 0, 1).has('fox')).toBe(true);
    expect(wildAbout(13, 0, 1).has('fox')).toBe(false);
    expect(wildAbout(12, 0, 1).has('heron')).toBe(true);
    expect(wildAbout(12, 3, 1, true).has('heron')).toBe(false);
    expect(wildAbout(19, 2, 1).has('starling')).toBe(true);
    expect(wildAbout(12, 2, 1).has('starling')).toBe(false);
  });

  it('places the same animals in the same places on both seats', () => {
    const a = planWildlife(valley(), at(6.2));
    const b = planWildlife(valley(), at(6.2));
    expect(a.length).toBeGreaterThan(0);
    expect(b).toEqual(a);
  });

  it('places deer at the forest edge, rabbits by cover, the heron in the shallows', () => {
    const m = valley();
    for (let day = 1; day < 30; day++)
      for (const hour of [6, 11, 13, 19, 23]) {
        for (const w of planWildlife(
          m,
          at(hour, { day, focusX: 40 + (day % 3) * 10, focusZ: 45 + (day % 4) * 6 }),
        )) {
          const x = Math.floor(w.x);
          const z = Math.floor(w.z);
          if (w.kind === 'heron') {
            expect(m.water(x, z), 'heron in the river').toBe(1);
          } else if (w.kind !== 'starling') {
            expect(m.water(x, z), `${w.kind} not on water`).toBe(0);
            expect(m.occupant(x, z), `${w.kind} not in a building`).toBe(0);
          }
          if (w.kind === 'deer') expect(x).toBeGreaterThanOrEqual(40);
          if (w.kind === 'deer') expect(x).toBeLessThan(46);
          if (w.kind === 'rabbit' || w.kind === 'deer') expect(openTile(m, x, z), w.kind).toBe(true);
        }
      }
  });

  it('keeps the count near the focus small, and none on Low', () => {
    let most = 0;
    for (let day = 1; day < 40; day++) {
      const ws = planWildlife(valley(), at(6.5, { day }));
      const beasts = ws.filter((w) => w.kind !== 'starling').length;
      most = Math.max(most, beasts);
      for (const w of ws) {
        if (w.kind === 'starling') continue;
        expect(Math.abs(w.x - 45)).toBeLessThan(32);
        expect(Math.abs(w.z - 45)).toBeLessThan(32);
      }
    }
    const cap = WILD_CAP.all;
    expect(most).toBeLessThanOrEqual(cap.deer + cap.rabbit + cap.fox + cap.heron);
    expect(planWildlife(valley(), at(6.5, { level: 'none' }))).toEqual([]);
  });

  it('is rare: on some days a spot has nobody about', () => {
    let empty = 0;
    for (let day = 1; day < 40; day++) {
      const ws = planWildlife(valley(), at(6.5, { day, level: 'some', focusX: 44, focusZ: 20 }));
      if (!ws.some((w) => w.kind === 'deer')) empty++;
    }
    expect(empty).toBeGreaterThan(0);
  });

  it('shows deer some mornings and not others, rabbits in a group or two', () => {
    let deerDays = 0;
    for (let day = 1; day <= 200; day++) {
      const ws = planWildlife(valley(), at(6.5, { day, level: 'some', focusX: 46, focusZ: 55 }));
      if (ws.some((w) => w.kind === 'deer')) deerDays++;
      expect(ws.filter((w) => w.kind === 'rabbit').length).toBeLessThanOrEqual(6);
    }
    expect(deerDays).toBeGreaterThan(40);
    expect(deerDays).toBeLessThan(130);
  });

  it('wanders on open ground and rests most of the time', () => {
    const m = valley();
    let w = planWildlife(m, at(6.2)).find((v) => v.kind === 'deer');
    for (let day = 1; !w && day < 60; day++)
      w = planWildlife(m, at(6.2, { day })).find((v) => v.kind === 'deer');
    expect(w).toBeDefined();
    if (!w) return;
    let still = 0;
    for (let t = 0; t < 600; t += 0.5) {
      const p = wander(w, t, 1.6, (x, z) => openTile(m, x, z));
      if (!p.moving) still++;
      expect(Math.abs(p.x - w.x)).toBeLessThanOrEqual(1.6 + 1e-6);
    }
    expect(still / 1200).toBeGreaterThan(0.55);
  });

  it('notices folk coming near', () => {
    const frame = new Float32Array(AGENT_STRIDE * 2);
    frame.set([1, 10, 10, 0, 0, 0, 0, 0], 0);
    frame.set([2, 30, 30, 0, 0, 0, 0, 0], AGENT_STRIDE);
    expect(folkNear(frame, 12, 11, 4)).toEqual([10, 10]);
    expect(folkNear(frame, 20, 20, 4)).toBeNull();
    expect(MAP_SIZE).toBeGreaterThan(64);
  });
});
