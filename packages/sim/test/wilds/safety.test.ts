// The checks a move is held to (./safety.ts) are only worth something if they notice. A town is hurt here in
// every way one of the three could hurt it, one at a time, and each has to be found out.
import { describe, expect, it } from 'vitest';
import { TILE_FP } from '../../src/constants';
import type { WildMove, WorldState } from '../../src/contracts';
import { Road, Terrain, Water } from '../../src/map/layers';
import { doorFront } from '../../src/rules/reach';
import { worldIndex } from '../../src/state/worldIndex';
import { placeIndex } from '../../src/systems/places/index';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { S, town } from './kit';
import { hurts, standing } from './safety';

/** A move that says it changed these, whatever it did. */
const made = (tiles: number[], gift = true): WildMove => ({
  power: 'river',
  turn: 'bank',
  tiles,
  parts: tiles.map(() => 0),
  tile: tiles[0] ?? 0,
  told: 0,
  due: 8,
  standing: 'made',
  gift,
  answered: false,
  count: [0, 0, 5],
});

/** What is found when `harm` is done to a town, told as a move of the tiles it answers. */
function found(harm: (s: WorldState) => number[], gift = true): string {
  const s = town('village');
  const before = standing(s);
  const tiles = harm(s);
  s.networkVersion++;
  return hurts(before, s, [made(tiles, gift)], 'x').join('\n');
}

const first = (_s: WorldState, good: (i: number) => boolean): number => {
  for (let i = S * 12; i < S * (S - 12); i++) if (i % S > 12 && i % S < S - 12 && good(i)) return i;
  throw new Error('no such tile');
};
const drown = (s: WorldState, i: number): void => {
  s.map.water[i] = Water.river;
  s.map.terrain[i] = Terrain.water;
  s.map.height[i] = 0;
  s.map.tree[i] = 0;
  s.map.road[i] = 0;
};

describe('the safety checks', () => {
  it('find nothing wrong with a town left alone', () => {
    expect(found(() => [])).toMatch(/^x: bank changes 0 tiles$/);
  });

  it('notice a tile nobody foretold, and a move that is too big', () => {
    expect(
      found((s) => {
        const i = first(s, (k) => s.map.terrain[k] === Terrain.grass && !s.map.tree[k]);
        s.map.terrain[i] = Terrain.meadow;
        return [i + 40];
      }),
    ).toMatch(/nobody foretold it/);
    expect(found(() => Array.from({ length: 13 }, (_, k) => k + 5000))).toMatch(/changes 13 tiles/);
  });

  it('notice a building gone, or its ground taken', () => {
    expect(
      found((s) => {
        s.buildings.pop();
        return [5000];
      }),
    ).toMatch(/buildings are not what they were/);
    expect(found((s) => [first(s, (i) => s.map.occupant[i]! > 0)])).toMatch(/a building stood on/);
  });

  it('notice a door nobody can walk to', () => {
    // A moat round one house, bridges and all.
    expect(
      found((s) => {
        const b = s.buildings.find((x) => x.def === 'cottage' && x.stage === 'built')!;
        const tiles: number[] = [];
        for (let z = b.z - 2; z < b.z + 6; z++)
          for (let x = b.x - 2; x < b.x + 6; x++) {
            const i = z * S + x;
            if (s.map.occupant[i]) continue;
            drown(s, i);
            tiles.push(i);
          }
        return tiles;
      }),
    ).toMatch(/nobody can walk to the door of cottage/);
  });

  it('notice a road or a bridge taken', () => {
    expect(
      found((s) => {
        const i = first(s, (k) => s.map.road[k]! >= Road.lane && !s.map.water[k]);
        s.map.road[i] = 0;
        return [i];
      }),
    ).toMatch(/a road went/);
    // (This village has no bridge: it is lent one.)
    const s = town('village');
    const span = first(s, (k) => s.map.water[k] === Water.riverDeep);
    for (const i of [span - 1, span, span + 1]) s.map.road[i] = Road.path;
    s.networkVersion++;
    const before = standing(s);
    s.map.road[span] = 0;
    s.networkVersion++;
    expect(hurts(before, s, [made([span])], 'x').join()).toMatch(/a bridge went/);
  });

  it('notice a door the carts can no longer get to', () => {
    expect(
      found((s) => {
        // Every road tile round one front door, but the door's own.
        const b = s.buildings.find((x) => x.def === 'cottage' && s.map.road[doorFront(x)]! > 0)!;
        const door = doorFront(b);
        const tiles = [door - 1, door + 1, door - S, door + S].filter((i) => s.map.road[i]);
        for (const i of tiles) s.map.road[i] = 0;
        return tiles;
      }),
    ).toMatch(/no road goes to cottage/);
  });

  it('notice a place gone, and what it remembered', () => {
    expect(
      found((s) => {
        const p = placeIndex(s).places.find((x) => !x.hosts?.length)!;
        const spots = new Set(p.tiles);
        for (const d of [...s.decor]) {
          if (!spots.has(Math.floor(d.fz / TILE_FP) * S + Math.floor(d.fx / TILE_FP))) continue;
          s.decor.splice(s.decor.indexOf(d), 1);
          worldIndex(s).decorGrid.remove(d);
        }
        bumpPlaceInputs(s);
        return [5000];
      }),
    ).toMatch(/the place .* moved or went/);
    const s = town('village');
    const row = s.places.find((r) => placeIndex(s).byId.has(r.id))!;
    row.memories = [{} as never, {} as never];
    const before = standing(s);
    row.memories = [];
    expect(hurts(before, s, [made([5000])], 'x').join()).toMatch(/had 2 memories and has 0/);
  });

  it('notice a farm that lost its field', () => {
    expect(
      found((s) => {
        const farm = s.map.fieldOwner.find((v) => v > 0)!;
        const tiles: number[] = [];
        s.map.fieldOwner.forEach((v, i) => {
          if (v !== farm || tiles.length >= 12) return;
          s.map.fieldOwner[i] = 0;
          tiles.push(i);
        });
        return tiles;
      }),
    ).toMatch(/tiles of field and has/);
  });

  it('notice a cliff, a tree in the water and a river pinched shut', () => {
    expect(
      found((s) => {
        const i = first(s, (k) => s.map.terrain[k] === Terrain.grass && !s.map.occupant[k]);
        s.map.height[i]! += 3;
        return [i];
      }),
    ).toMatch(/a new cliff/);
    expect(
      found((s) => {
        const i = first(s, (k) => s.map.tree[k]! > 0);
        s.map.water[i] = Water.pond;
        s.map.terrain[i] = Terrain.water;
        s.map.height[i] = 0;
        return [i];
      }),
    ).toMatch(/something in the water/);
    expect(
      found((s) => {
        const i = first(s, (k) => s.map.water[k] === Water.riverDeep);
        s.map.water[i] = 0;
        s.map.terrain[i] = Terrain.sand;
        return [i];
      }),
    ).toMatch(/the river is 2 wide/);
  });

  it('notice somebody in the water, a piece gone astray, and a take that left nothing', () => {
    expect(
      found((s) => {
        const r = s.residents.find((x) => !x.inside) ?? s.residents[0]!;
        r.inside = 0;
        drown(s, r.tile);
        return [r.tile];
      }),
    ).toMatch(/is in the water/);
    expect(
      found((s) => {
        const d = s.decor.pop()!;
        worldIndex(s).decorGrid.remove(d);
        bumpPlaceInputs(s);
        return [5000];
      }),
    ).toMatch(/1 pieces went and 0 are laid by/);
    expect(
      found((s) => {
        const i = first(
          s,
          (k) => s.map.terrain[k] === Terrain.grass && s.map.height[k] === 1 && !s.map.tree[k],
        );
        s.map.terrain[i] = Terrain.meadow;
        return [i];
      }, false),
    ).toMatch(/took and left nothing/);
  });
});
