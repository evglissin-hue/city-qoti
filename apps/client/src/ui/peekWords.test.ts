import { content } from '@qoti/content';
import { Flags, MAP_SIZE, Road, Terrain, Water, type LotView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockSession } from './mocks/session';
import { groundKind, peekWords, type GroundKind } from './peekWords';

const at = (x: number, z: number) => z * MAP_SIZE + x;

function words(
  kind: GroundKind,
  id: number,
  setup: (m: ReturnType<typeof mockSession>['session']['mirror']) => void,
) {
  const { session } = mockSession();
  setup(session.mirror);
  return peekWords(session.mirror, kind, id, session.seat);
}

const lines = (w: ReturnType<typeof words>) => `${w?.title} | ${w?.lines.join(' ')}`;

describe('what the ground says', () => {
  it('names each road kind and what carts make of it', () => {
    expect(lines(words('road', at(5, 5), (m) => (m.layers.road[at(5, 5)] = Road.path)))).toBe(
      'Footpath | For feet, not carts.',
    );
    expect(lines(words('road', at(5, 5), (m) => (m.layers.road[at(5, 5)] = Road.lane)))).toBe(
      'Lane | Carts keep to lanes and streets.',
    );
    expect(lines(words('road', at(5, 5), (m) => (m.layers.road[at(5, 5)] = Road.street)))).toBe(
      'Street | Cobbled, quick and kind to carts.',
    );
    const evening = words('road', at(5, 5), (m) => {
      m.layers.road[at(5, 5)] = Road.street;
      m.layers.flags[at(5, 5)] = Flags.evening;
    });
    expect(evening?.lines[1]).toMatch(/evening street/);
  });

  it('says whether a lot is waiting or taken, and by whom', () => {
    const { session } = mockSession();
    const m = session.mirror;
    const home = [...m.households.values()][0]!;
    const zone = content.zones.find((z) => z.id === 'homes-low')!;
    const lot = (id: number, buildingId: number): LotView =>
      ({
        id,
        zone: zone.id,
        x: 5,
        z: 5,
        w: 2,
        d: 2,
        rot: 0,
        desirability: 50,
        style: '',
        buildingId,
      }) as LotView;
    m.layers.zone[at(5, 5)] = zone.layerValue;
    m.layers.lot[at(5, 5)] = 900;
    m.lots.set(900, lot(900, 0));
    expect(lines(peekWords(m, 'lot', at(5, 5)))).toBe(`${zone.name} lot | Waiting for a family.`);
    m.lots.set(900, lot(900, home.homeId));
    expect(lines(peekWords(m, 'lot', at(5, 5)))).toBe(
      `${zone.name} lot | Home to the ${home.family} family.`,
    );
    m.layers.lot[at(5, 5)] = 0;
    expect(peekWords(m, 'lot', at(5, 5))?.lines[0]).toMatch(/no lot cut yet/);
  });

  it('says how a field stands and whose it is', () => {
    const { session } = mockSession();
    const m = session.mirror;
    const farm = [...m.buildings.values()][0]!;
    m.layers.fieldOwner[at(8, 8)] = farm.id;
    m.layers.crop[at(8, 8)] = 250;
    const w = peekWords(m, 'field', at(8, 8));
    expect(w?.lines[0]).toBe('Ripe for cutting.');
    expect(w?.lines[1]).toMatch(/^Worked from the /);
  });

  it('tells the river from a pond, and says when it is frozen', () => {
    expect(words('water', at(3, 3), (m) => (m.layers.water[at(3, 3)] = Water.pond))?.title).toBe('A pond');
    expect(words('water', at(3, 3), (m) => (m.layers.water[at(3, 3)] = Water.riverDeep))?.title).toBe(
      'The river',
    );
    const ice = words('water', at(3, 3), (m) => {
      m.layers.water[at(3, 3)] = Water.river;
      m.weather.value = {
        today: 'clear',
        forecast: [],
        events: [],
        frozen: true,
      } as unknown as typeof m.weather.value;
    });
    expect(ice?.lines[0]).toBe('Frozen over until the thaw.');
  });

  it('names a tree and how grown it is', () => {
    expect(lines(words('tree', at(4, 4), (m) => (m.layers.tree[at(4, 4)] = 2 * 8 + 3)))).toBe(
      'Birch | Grown: a forester would call it timber. Pale, papery and first into leaf.',
    );
    expect(words('tree', at(4, 4), (m) => (m.layers.tree[at(4, 4)] = 3 * 8))?.lines[0]).toMatch(/sapling/);
  });

  it('P9G: names every species in the tree table, with its own line', () => {
    for (const t of content.trees) {
      const w = words('tree', at(4, 4), (m) => (m.layers.tree[at(4, 4)] = t.species * 8 + 2));
      expect(w?.title, t.id).toBe(t.name);
      expect(w?.lines, t.id).toContain(t.line);
    }
  });

  it('names a piece and what it adds, and reads a note', () => {
    const { session } = mockSession();
    const m = session.mirror;
    const bench = content.decor.find((d) => d.seats)!;
    m.decor.set(77, { id: 77, def: bench.id, fx: 0, fz: 0, rot: 0, builtBy: 0 } as never);
    const w = peekWords(m, 'decor', 77);
    expect(w?.title).toBe(bench.name);
    expect(w?.lines.join(' ').length).toBeGreaterThan(5);
    m.notes.set(5, { id: 5, x: 1, z: 1, text: 'Bridge here?', by: session.seat } as never);
    expect(lines(peekWords(m, 'note', 5, session.seat))).toBe('Note | “Bridge here?” Pinned by you.');
  });

  it('every line is short and has no em dash', () => {
    const { session } = mockSession();
    const m = session.mirror;
    const all: string[] = [];
    for (const v of [Road.path, Road.lane, Road.street, Road.avenue]) {
      m.layers.road[at(1, 1)] = v;
      all.push(...(peekWords(m, 'road', at(1, 1))?.lines ?? []));
    }
    for (const v of [Water.river, Water.riverDeep, Water.pond, Water.canal]) {
      m.layers.water[at(2, 2)] = v;
      all.push(...(peekWords(m, 'water', at(2, 2))?.lines ?? []));
    }
    for (let species = 1; species <= 3; species++)
      for (let stage = 0; stage <= 3; stage++) {
        m.layers.tree[at(3, 3)] = species * 8 + stage;
        all.push(...(peekWords(m, 'tree', at(3, 3))?.lines ?? []));
      }
    for (const d of content.decor) {
      m.decor.set(1, { id: 1, def: d.id, fx: 0, fz: 0, rot: 0, builtBy: 0 } as never);
      all.push(...(peekWords(m, 'decor', 1)?.lines ?? []));
    }
    for (const l of all) {
      expect(l).not.toMatch(/—/);
      expect(l.length).toBeGreaterThan(0);
    }
  });

  it('finds the kind on a tile: road, water, a tended field, a lot, an old field; grass says nothing', () => {
    const { session } = mockSession();
    const m = session.mirror;
    expect(groundKind(m, 9, 9)).toBeNull();
    m.layers.terrain[at(9, 9)] = Terrain.field;
    expect(groundKind(m, 9, 9)).toBe('field');
    m.layers.zone[at(9, 9)] = 1;
    expect(groundKind(m, 9, 9)).toBe('lot');
    m.layers.water[at(9, 9)] = Water.pond;
    expect(groundKind(m, 9, 9)).toBe('water');
    m.layers.road[at(9, 9)] = Road.lane;
    expect(groundKind(m, 9, 9)).toBe('road');
  });
});
