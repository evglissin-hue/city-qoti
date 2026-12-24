// The pond tool's pre-check agrees with the sim on a table of cases, shows a price, and says why
// in one plain line. The same for the fill check Erase uses on pond tiles.
import { content } from '@qoti/content';
import {
  buildView,
  createWorld,
  defaultSettings,
  doorFront,
  fillBlocked,
  insertBuilding,
  MAP_SIZE,
  pondBlocked,
  POND_MAX_TILES,
  Terrain,
  Water,
  type WorldState,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { INPUT_COPY } from '../copy';
import { fillOk, pondOk } from './seasons';

type Tile = [number, number];
const S = MAP_SIZE;

function box(x: number, z: number, w: number, h: number): Tile[] {
  const out: Tile[] = [];
  for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) out.push([x + dx, z + dz]);
  return out;
}

/** A fresh world and a free 4 by 3 spot where the sim would let a pond go. */
function fresh(): { world: WorldState; x: number; z: number } {
  const world = createWorld('p8h-pond', defaultSettings());
  for (let z = 4; z < S - 8; z += 2) {
    for (let x = 4; x < S - 16; x += 2) {
      if (pondBlocked(world, box(x, z, 4, 3)) === null) return { world, x, z };
    }
  }
  throw new Error('no pond ground in the fixture valley');
}

/** Level, open ground, as low and as green as a pond wants it, with a storehouse and a cottage on it: the cottage's front step. */
function hamlet(): { world: WorldState; step: Tile } {
  const world = createWorld('p8h-pond', { ...defaultSettings(), mode: 'standard' });
  world.economy.treasury = 100_000;
  const { height, water, tree, fertility, terrain } = world.map;
  for (let z = 4; z < S - 14; z++)
    for (let x = 4; x < S - 18; x++) {
      const spot = box(x, z, 14, 10).map(([a, b]) => b * S + a);
      if (!spot.every((i) => !water[i] && !tree[i] && height[i] === 1)) continue;
      for (const i of spot) {
        fertility[i] = 60;
        terrain[i] = Terrain.grass;
      }
      const put = (id: string, at: Tile) =>
        insertBuilding(world, null, content.buildingById.get(id)!, ...at, 0, 0, { site: false });
      put('storehouse', [x + 1, z + 2]);
      const step = doorFront(put('cottage', [x + 8, z + 2]));
      return { world, step: [step % S, Math.floor(step / S)] };
    }
  throw new Error('no level ground in the fixture valley');
}

function mirrorOf(world: WorldState): Mirror {
  const m = new Mirror();
  m.load(buildView(world));
  return m;
}

type Case = { name: string; mutate: (w: WorldState, x: number, z: number) => void; tiles: Tile[] | null };

const CASES: Case[] = [
  { name: 'good ground', mutate: () => {}, tiles: null },
  {
    name: 'too high',
    mutate: (w, x, z) => {
      w.map.height[z * S + x] = 2;
    },
    tiles: null,
  },
  {
    name: 'poor soil',
    mutate: (w, x, z) => {
      w.map.fertility[z * S + x] = 5;
    },
    tiles: null,
  },
  {
    name: 'sand',
    mutate: (w, x, z) => {
      w.map.terrain[z * S + x] = Terrain.sand;
    },
    tiles: null,
  },
  {
    name: 'a road',
    mutate: (w, x, z) => {
      w.map.road[z * S + x] = 1;
    },
    tiles: null,
  },
  {
    name: 'water already',
    mutate: (w, x, z) => {
      w.map.water[z * S + x] = Water.river;
    },
    tiles: null,
  },
  {
    name: 'too big once joined to a pond',
    mutate: (w, x, z) => {
      // A 23 tile pond right beside the box.
      let n = 0;
      for (let zz = z + 3; zz < z + 8 && n < POND_MAX_TILES - 1; zz++) {
        for (let xx = x; xx < x + 12 && n < POND_MAX_TILES - 1; xx++, n++) {
          w.map.water[zz * S + xx] = Water.pond;
          w.map.terrain[zz * S + xx] = Terrain.water;
        }
      }
    },
    tiles: null,
  },
  {
    name: 'frozen',
    mutate: (w) => {
      w.weather.river = { frozen: true, frozenTick: w.tick };
    },
    tiles: null,
  },
  { name: 'too many tiles', mutate: () => {}, tiles: box(0, 0, 9, 9) },
];

describe('pond tool pre-check', () => {
  for (const c of CASES) {
    it(`agrees with the sim: ${c.name}`, () => {
      const { world, x, z } = fresh();
      c.mutate(world, x, z);
      const tiles = c.tiles ?? box(x, z, 4, 3);
      const sim = pondBlocked(world, tiles);
      if (c.name !== 'good ground') expect(sim, c.name).not.toBeNull();
      const mine = pondOk({ mirror: mirrorOf(world) }, tiles);
      expect(mine.ok, `${c.name}: sim says ${sim}`).toBe(sim === null);
      if (!mine.ok) expect(mine.why).toBeTruthy();
    });
  }

  it('agrees with the sim: the step in front of a door, and the ground beyond it', () => {
    const { world, step } = hamlet();
    const mirror = mirrorOf(world);
    expect(pondBlocked(world, [step])).toBe('CUT_OFF');
    expect(pondOk({ mirror }, [step]).why).toBe(INPUT_COPY.pondWhy.CUT_OFF);
    const beyond: Tile[] = [[step[0], step[1] + 1]];
    expect(pondBlocked(world, beyond)).toBeNull();
    expect(pondOk({ mirror }, beyond).ok).toBe(true);
  });

  it('prices the box at 3 coins a tile and says so', () => {
    const { world, x, z } = fresh();
    const r = pondOk({ mirror: mirrorOf(world) }, box(x, z, 4, 3));
    expect(r.ok).toBe(true);
    expect(r.tiles).toBe(12);
    expect(r.coins).toBe(36);
    expect(INPUT_COPY.pondSummary(4, 12)).toBe('12 coins');
  });

  it('gives one plain line a refusal', () => {
    const { world, x, z } = fresh();
    world.map.height[z * S + x] = 2;
    expect(pondOk({ mirror: mirrorOf(world) }, [[x, z]]).why).toBe(INPUT_COPY.pondWhy.TOO_STEEP);
    world.map.height[z * S + x] = 1;
    world.map.fertility[z * S + x] = 5;
    expect(pondOk({ mirror: mirrorOf(world) }, [[x, z]]).why).toBe(INPUT_COPY.pondWhy.NEEDS_FERTILITY);
    world.map.fertility[z * S + x] = 60;
    world.weather.river = { frozen: true, frozenTick: world.tick };
    expect(pondOk({ mirror: mirrorOf(world) }, [[x, z]]).why).toBe(INPUT_COPY.pondWhy.FROZEN);
  });
});

describe('fill check (Erase on a pond)', () => {
  it('agrees with the sim on pond, river, a decor-free tile and frozen water', () => {
    const { world, x, z } = fresh();
    world.map.water[z * S + x] = Water.pond;
    world.map.terrain[z * S + x] = Terrain.water;
    world.map.water[z * S + x + 1] = Water.river;
    world.map.terrain[z * S + x + 1] = Terrain.water;
    const pondTile: Tile[] = [[x, z]];
    const riverTile: Tile[] = [[x + 1, z]];
    const m = mirrorOf(world);
    expect(fillOk({ mirror: m }, pondTile).ok).toBe(fillBlocked(world, pondTile) === null);
    expect(fillOk({ mirror: m }, riverTile).ok).toBe(fillBlocked(world, riverTile) === null);
    expect(fillOk({ mirror: m }, pondTile)).toMatchObject({ ok: true, coins: 1 });
    world.weather.river = { frozen: true, frozenTick: world.tick };
    const cold = mirrorOf(world);
    expect(fillOk({ mirror: cold }, pondTile).ok).toBe(fillBlocked(world, pondTile) === null);
    expect(INPUT_COPY.fillSummary(1)).toBe('Fill in the pond: 1 coin');
  });
});
