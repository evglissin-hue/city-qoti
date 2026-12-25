// Where the surveyor would put it: by the rules the tools go by, near the town, and drawn as anybody would draw it.
import { content } from '@qoti/content';
import {
  buildView,
  canPaintRoad,
  canPlaceBuilding,
  canPlaceDecor,
  canPlantTree,
  createValley,
  defaultSettings,
  FIELD_GOOD_FERTILITY,
  footprintSize,
  MAP_SIZE,
  Road,
  TILE_FP,
  Water,
  type LeanId,
} from '@qoti/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import {
  firstPaces,
  flowersAbout,
  groundRev,
  nearRiver,
  nearSpot,
  pathNear,
  pondFor,
  siteFor,
  spotFor,
  stretchFor,
  townMiddle,
  townWays,
  treesAbout,
  wayBack,
  wayFromDoor,
  wayTo,
  type Tile,
} from './chalk';

const S = MAP_SIZE;

function valley(seed: string, lean?: LeanId): Mirror {
  const m = new Mirror();
  m.load(
    buildView(
      createValley(seed, { ...defaultSettings(), mode: 'standard', guide: true, ...(lean && { lean }) }),
    ),
  );
  return m;
}

/** Every pair of tiles in a run shares a side. */
const joined = (tiles: readonly Tile[]) =>
  tiles.every(
    (t, i) => i === 0 || Math.abs(t[0] - tiles[i - 1]![0]) + Math.abs(t[1] - tiles[i - 1]![1]) === 1,
  );

const beside = ([x, z]: Tile, is: (i: number) => boolean) =>
  [
    [x - 1, z],
    [x + 1, z],
    [x, z - 1],
    [x, z + 1],
  ].some(([a, b]) => is(b! * S + a!));

const VALLEYS: [string, LeanId | undefined][] = [
  ['willow', undefined],
  ['ember', undefined],
  ['hazel', 'river'],
  ['b2', 'garden'],
  ['q7', 'shrine'],
  ['d4', 'works'],
];

for (const [seed, lean] of VALLEYS)
  describe(`in the valley ${seed} (${lean ?? 'ordinary'})`, () => {
    let m: Mirror;
    beforeAll(() => {
      m = valley(seed, lean);
    });

    it('finds a site for each of the first works that the tool would say yes to, near the town', () => {
      const mid = townMiddle(m);
      for (const id of ['fishery', 'quarry', 'foresters-lodge']) {
        const def = content.buildingById.get(id)!;
        const site = siteFor(m, def)!;
        expect(site, id).toBeTruthy();
        expect(canPlaceBuilding(m, def, site.x, site.z, site.rot).ok, id).toBe(true);
        expect(Math.max(Math.abs(site.x - mid[0]), Math.abs(site.z - mid[1])), id).toBeLessThan(40);
        const [w, d] = footprintSize(def, site.rot);
        expect(site.tiles, id).toHaveLength(w * d);
        // With the pointer on the pin, the tool holds it exactly there.
        expect([site.pin[0] - ((w - 1) >> 1), site.pin[1] - ((d - 1) >> 1)], id).toEqual([site.x, site.z]);
        // And from its door there is a way to the road that a cart lane could be drawn along.
        const way = wayFromDoor(m, { def: id, x: site.x, z: site.z, rot: site.rot })!;
        expect(way, id).toBeTruthy();
        expect(joined(way.tiles), id).toBe(true);
        if (way.tiles.length > 0) {
          expect(canPaintRoad(m, 'lane', way.tiles).ok, id).toBe(true);
          expect(
            beside(way.tiles[0]!, (i) => townWays(m).road[i] === 1),
            id,
          ).toBe(true);
        }
      }
    });

    it('finds a stretch along a road for each brush, open and level, and good soil for a farm', () => {
      for (const [ask, soil] of [
        [{ deep: 3, long: 8, least: 4 }, false],
        [{ deep: 4, long: 5, least: 3, soil: true }, true],
      ] as const) {
        const strip = stretchFor(m, ask)!;
        expect(strip.tiles.length).toBeGreaterThanOrEqual(ask.deep * ask.least);
        const front = strip.tiles.filter((t) => beside(t, (i) => townWays(m).road[i] === 1));
        expect(front.length).toBeGreaterThanOrEqual(ask.least);
        for (const [x, z] of strip.tiles) {
          expect(m.road(x, z) || m.water(x, z) || m.occupant(x, z)).toBe(0);
          if (soil) expect(m.fertility(x, z)).toBeGreaterThanOrEqual(FIELD_GOOD_FERTILITY);
        }
      }
    });

    it('finds the way to the water, straight on wherever that is as short', () => {
      const near = nearRiver(m, 2);
      const way = wayTo(m, near)!;
      expect(way.tiles.length).toBeGreaterThan(5);
      expect(joined(way.tiles)).toBe(true);
      expect(canPaintRoad(m, 'path', way.tiles).ok).toBe(true);
      expect(near(...way.pin)).toBe(true);
      expect(way.pin).toEqual(way.tiles.at(-1));
      let corners = 0;
      for (let i = 2; i < way.tiles.length; i++) {
        const [a, c] = [way.tiles[i - 2]!, way.tiles[i]!];
        if (a[0] !== c[0] && a[1] !== c[1]) corners++;
      }
      expect(corners).toBeLessThanOrEqual(Math.ceil(way.tiles.length / 3));
      // The first few paces of it are the first path.
      expect(firstPaces(m, 6)!.tiles).toHaveLength(6);
    });

    it('finds room for the small things, and keeps them off one another', () => {
      const flowers = flowersAbout(m, 6)!;
      const bed = content.decorById.get('flower-bed')!;
      expect(flowers.tiles).toHaveLength(6);
      const at = ([x, z]: Tile) => [x * TILE_FP + TILE_FP / 2, z * TILE_FP + TILE_FP / 2] as const;
      for (const t of flowers.tiles) expect(canPlaceDecor(m, bed, ...at(t), 0).ok).toBe(true);
      const trees = treesAbout(m, 4)!;
      expect(trees.tiles).toHaveLength(4);
      for (const [x, z] of trees.tiles) expect(canPlantTree(m, x, z).ok).toBe(true);
      const pond = pondFor(m)!;
      expect(pond.tiles).toHaveLength(4);
      for (const [x, z] of pond.tiles) expect(m.water(x, z) || m.road(x, z) || m.occupant(x, z)).toBe(0);
      const seat = spotFor(m, 'bench', townMiddle(m), () => true, 16)!;
      expect(canPlaceDecor(m, content.decorById.get('bench')!, ...at(seat.pin), 0).ok).toBe(true);
    });
  });

describe('a path worth walking', () => {
  it('is wanted even where a lane has got to the water first, and what is laid of it counts', () => {
    const m = valley('willow', 'river');
    const near = nearRiver(m, 2);
    const lane = wayTo(m, near)!;
    for (const [x, z] of lane.tiles) m.layers.road[z * S + x] = Road.lane;
    m.load({ ...structuredClone(snapshot(m)) });
    expect(wayTo(m, near)!.tiles).toHaveLength(0);
    const walk = wayTo(m, near, 6)!;
    expect(walk.tiles.length).toBeGreaterThanOrEqual(6);
    expect(pathNear(m, near, 6)).toBe(false);
    // All but the last two of it: two more, and that will do.
    for (const [x, z] of walk.tiles.slice(0, -2)) m.layers.road[z * S + x] = Road.path;
    m.load({ ...structuredClone(snapshot(m)) });
    expect(pathNear(m, near, 6)).toBe(false);
    const left = wayTo(m, near, 6)!;
    expect(left.tiles.length).toBeLessThanOrEqual(2);
    for (const [x, z] of left.tiles) m.layers.road[z * S + x] = Road.path;
    m.load({ ...structuredClone(snapshot(m)) });
    expect(pathNear(m, near, 6)).toBe(true);
  });

  it('leads to a spot on the map too, and nowhere over the water', () => {
    const m = valley('b2', 'garden');
    const mark = [...m.decor.values()].find((d) =>
      content.decorById.get(d.def)?.tags.includes('lean-landmark'),
    )!;
    const at: Tile = [Math.floor(mark.fx / TILE_FP), Math.floor(mark.fz / TILE_FP)];
    const way = wayTo(m, nearSpot(at, 3))!;
    expect(way.tiles.length).toBeGreaterThan(10);
    expect(way.tiles.every(([x, z]) => m.water(x, z) === Water.none)).toBe(true);
    expect(wayBack(m, way.pin)).toEqual(way.tiles);
    // The middle of a river is no place to walk back from.
    const wet = m.layers.water.findIndex((w) => w === Water.riverDeep);
    expect(wayBack(m, [wet % S, Math.floor(wet / S)])).toBeNull();
  });
});

describe('what the chalk goes by', () => {
  it('moves with the ground, and not with what grows and wears on it all day', () => {
    const m = valley('willow');
    const rev = groundRev(m);
    const patch = (layer: 'wear' | 'road') =>
      m.apply({
        events: [],
        patches: [{ layer, rect: [0, 0, 0, 0], data: new Uint8Array([1]) }],
      } as unknown as Parameters<Mirror['apply']>[0]);
    patch('wear');
    expect(groundRev(m)).toBe(rev);
    patch('road');
    expect(groundRev(m)).toBeGreaterThan(rev);
  });
});

/** What the mirror holds, as a view to load again (the map has changed under it). */
function snapshot(m: Mirror): Parameters<Mirror['load']>[0] {
  return {
    simVersion: m.simVersion,
    saveVersion: 0,
    size: m.size,
    lastTurn: 0,
    layers: m.layers,
    buildings: [...m.buildings.values()],
    decor: [...m.decor.values()],
    notes: [],
    seats: [],
    settings: m.settings.value,
    clock: m.clock.value,
    meta: m.meta,
  } as unknown as Parameters<Mirror['load']>[0];
}
