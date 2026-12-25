// A building in hand stands where it is held, turns itself to fit until somebody turns it, and is never let stand where
// a neighbor would lose the way to a door.
import { readFileSync } from 'node:fs';
import { content } from '@qoti/content';
import {
  buildView,
  canPlaceBuilding,
  createValley,
  defaultSettings,
  deserialize,
  entranceTiles,
  footprintSize,
  footprintTiles,
  LEAN_IDS,
  MAP_SIZE,
  wouldEnclose,
  type LeanId,
  type Rot4,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../state/mirror';
import { siteFor } from '../ui/firstDays/chalk';
import { cutsOff, roomAllRound, standAt, wayRound } from './standing';

const GROWN = new URL('../app/fixtures/grown.qoti', import.meta.url);

function valley(seed: string, lean?: LeanId): Mirror {
  const m = new Mirror();
  m.load(buildView(createValley(seed, { ...defaultSettings(), mode: 'standard', ...(lean && { lean }) })));
  return m;
}
const building = (id: string) => content.buildingById.get(id)!;
const front = (m: Mirror, s: { x: number; z: number; rot: Rot4 }, id: string) => {
  const at = entranceTiles(building(id), s.x, s.z, s.rot).front;
  return m.road(at[0], at[1]);
};

/** The long way of asking, walking the whole valley over for every spot. */
const slowly = (m: Mirror, id: string, x: number, z: number, rot: Rot4): boolean =>
  !m.townReaches({ def: id, x, z, rot }) ||
  wouldEnclose(
    m,
    footprintTiles(building(id), x, z, rot).map(([tx, tz]): [number, number, string] => [tx, tz, id]),
    [...m.buildings.values()],
    m.meta.valleyGate,
    m.decorClosedTiles(),
  ).length > 0 ||
  !m.placedReaches({ def: id, x, z, rot });

describe('what would leave somebody with no way to a door', () => {
  it('is the same asked quickly, in a hamlet, by a river and in a town full of hedges', () => {
    const grown = new Mirror();
    grown.load(buildView(deserialize(new Uint8Array(readFileSync(GROWN)))));
    grown.settings.value = { ...grown.settings.value, mode: 'standard' };
    let room = 0;
    let cut = 0;
    for (const m of [valley('willow'), valley('hazel', 'river'), grown]) {
      const [x0, z0, x1, z1] = m.meta.startArea;
      let n = 0;
      for (let z = z0 - 14; z <= z1 + 14 && n < 90; z += 3)
        for (let x = x0 - 14; x <= x1 + 14 && n < 90; x += 3) {
          const id = n % 3 === 0 ? 'workshop' : 'cottage';
          const rot = (n % 4) as Rot4;
          if (!canPlaceBuilding(m, building(id), x, z, rot).ok) continue;
          n++;
          const quick = cutsOff(m, building(id), x, z, rot);
          expect(quick, `${id} ${x},${z} ${rot}`).toBe(slowly(m, id, x, z, rot));
          if (roomAllRound(m, x, z, ...footprintSize(building(id), rot))) room++;
          if (quick) cut++;
        }
    }
    // And both kinds of ground were among them.
    expect(room).toBeGreaterThan(40);
    expect(cut + room).toBeLessThan(270);
  }, 60_000);

  it('is nothing on open ground, and has to be looked into beside a wall, a pond or a cliff', () => {
    const m = valley('willow');
    const [x0, z0, x1, z1] = m.meta.startArea;
    let at: [number, number] | null = null;
    for (let z = z0; z <= z1 && !at; z++)
      for (let x = x0; x <= x1 && !at; x++) if (roomAllRound(m, x, z, 2, 2)) at = [x, z];
    const [x, z] = at!;
    const i = (dx: number, dz: number) => (z + dz) * MAP_SIZE + x + dx;
    for (const [layer, v] of [
      ['water', 3],
      ['occupant', 77],
      ['height', m.height(x, z) + 3],
    ] as const)
      for (const [dx, dz] of [
        [-1, -1],
        [0, -1],
        [2, -1],
        [2, 1],
        [2, 2],
        [1, 2],
        [-1, 2],
        [-1, 0],
      ] as const) {
        const was = m.layers[layer][i(dx, dz)]!;
        m.layers[layer][i(dx, dz)] = v;
        expect(roomAllRound(m, x, z, 2, 2), `${layer} ${dx},${dz}`).toBe(false);
        m.layers[layer][i(dx, dz)] = was;
      }
    expect(roomAllRound(m, x, z, 2, 2)).toBe(true);
    // A tile further out is nobody's business.
    m.layers.water[i(3, 0)] = 3;
    expect(roomAllRound(m, x, z, 2, 2)).toBe(true);
  });
});

describe('the way round a building stands', () => {
  it('puts its door to the road, wherever a road runs past and it fits', () => {
    const m = valley('willow');
    const def = building('cottage');
    let seen = 0;
    const [x0, z0, x1, z1] = m.meta.startArea;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const ways = ([0, 1, 2, 3] as Rot4[]).map((rot) => standAt(m, def, { x, z }, rot));
        const couldFace = ways.some((s) => s.place.ok && !s.cutOff && front(m, s, 'cottage'));
        if (!couldFace) continue;
        seen++;
        const s = wayRound(m, def, { x, z }, 0);
        expect(s.place.ok && !s.cutOff, `${x},${z}`).toBe(true);
        expect(front(m, s, 'cottage'), `${x},${z}`).toBeGreaterThan(0);
      }
    expect(seen).toBeGreaterThan(10);
  });

  it('stands as it is held on open ground, and as it is held where it fits no way at all', () => {
    const m = valley('willow');
    const def = building('cottage');
    const [x0, z0, x1, z1] = m.meta.startArea;
    let open = 0;
    for (let z = z0; z <= z1; z += 2)
      for (let x = x0; x <= x1; x += 2)
        for (const held of [0, 2] as Rot4[]) {
          const ways = ([0, 1, 2, 3] as Rot4[]).map((rot) => standAt(m, def, { x, z }, rot));
          const all = ways.every((s) => s.place.ok && !s.cutOff && !front(m, s, 'cottage'));
          const none = ways.every((s) => !s.place.ok || s.cutOff);
          if (!all && !none) continue;
          open++;
          expect(wayRound(m, def, { x, z }, held).rot).toBe(held);
        }
    expect(open).toBeGreaterThan(20);
  });

  it('fits on every site the surveyor chalks, held by the pin, in every kind of valley', () => {
    for (const lean of [undefined, ...LEAN_IDS])
      for (const seed of ['willow', 'hazel', 'moss', 'b2']) {
        const m = valley(seed, lean);
        for (const id of ['fishery', 'quarry', 'foresters-lodge']) {
          const site = siteFor(m, building(id));
          if (!site) continue;
          const s = wayRound(m, building(id), { x: site.pin[0], z: site.pin[1] }, 0);
          const where = `${lean ?? 'ordinary'} ${seed} ${id}`;
          expect(canPlaceBuilding(m, building(id), s.x, s.z, s.rot).ok, where).toBe(true);
          expect(cutsOff(m, building(id), s.x, s.z, s.rot), where).toBe(false);
          expect([s.x, s.z], where).toEqual([site.x, site.z]);
        }
      }
  }, 60_000);
});
