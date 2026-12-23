// What a town must still have on the morning after, whatever the river, the wood or the hill did in the
// night: asked here of the map and the town themselves, with nothing of the rules the moves are chosen by
// (systems/wilds/safety.ts), so that the one checks the other.
import { content } from '@qoti/content';
import { expect } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { WildMove, WorldState } from '../../src/contracts';
import { Road, Terrain, Water } from '../../src/map/layers';
import { circleHitsTile } from '../../src/rules/geometry';
import { decorClosed, doorReached, townReach, townSources } from '../../src/rules/reach';
import { gateTiles } from '../../src/rules/wall';
import { worldIndex } from '../../src/state/worldIndex';
import { placeIndex } from '../../src/systems/places/index';
import { storehouseStock } from '../../src/systems/economy/decorCost';

const S = MAP_SIZE;
const COMPARED = [
  'terrain',
  'height',
  'tree',
  'road',
  'deposit',
  'fertility',
  'fieldOwner',
  'water',
] as const;

/** Everything about a town that a night of the valley's must leave as it was. */
export interface Standing {
  layers: Record<(typeof COMPARED)[number] | 'occupant' | 'lot' | 'zone', Uint8Array | Int32Array>;
  buildings: string[];
  doors: number[];
  reach: Uint8Array;
  places: { id: string; tiles: number[]; reached: boolean; memories: number }[];
  fields: Map<number, number>;
  decor: Map<number, string>;
  laidBy: number;
  stock: number[];
}

function reachNow(state: WorldState): Uint8Array {
  return townReach(
    worldIndex(state).reader,
    townSources(state.buildings),
    gateTiles(state.buildings),
    decorClosed(state.decor),
  );
}

const nearReach = (reach: Uint8Array, tiles: readonly number[]): boolean =>
  tiles.some((t) => [t, t - 1, t + 1, t - S, t + S].some((i) => reach[i]));

export function standing(state: WorldState): Standing {
  const m = state.map;
  const reader = worldIndex(state).reader;
  const reach = reachNow(state);
  const fields = new Map<number, number>();
  for (let i = 0; i < S * S; i++) {
    const own = m.fieldOwner[i]!;
    if (own) fields.set(own, (fields.get(own) ?? 0) + 1);
  }
  return {
    layers: {
      terrain: m.terrain.slice(),
      height: m.height.slice(),
      tree: m.tree.slice(),
      road: m.road.slice(),
      deposit: m.deposit.slice(),
      fertility: m.fertility.slice(),
      fieldOwner: m.fieldOwner.slice(),
      water: m.water.slice(),
      occupant: m.occupant.slice(),
      lot: m.lot.slice(),
      zone: m.zone.slice(),
    },
    buildings: state.buildings.map((b) => `${b.id} ${b.def} ${b.x},${b.z} ${b.rot} ${b.stage}`),
    doors: state.buildings.filter((b) => doorReached(reach, reader, b)).map((b) => b.id),
    reach,
    places: placeIndex(state).places.map((p) => ({
      id: p.id,
      tiles: [...p.tiles],
      reached: nearReach(reach, p.tiles),
      memories: state.places.find((r) => r.id === p.id)?.memories?.length ?? 0,
    })),
    fields,
    decor: new Map(state.decor.map((d) => [d.id, d.def])),
    laidBy: state.wilds.laidBy.reduce((n, [, k]) => n + k, 0),
    stock: content.goods.map((_, g) => storehouseStock(state, g)),
  };
}

const river = (w: number): boolean => w === Water.river || w === Water.riverDeep;

/** The tiles that are not what they were, the river's depth aside (its bed shifts as it moves over). */
export function changed(before: Standing, state: WorldState): number[] {
  const out: number[] = [];
  for (let i = 0; i < S * S; i++) {
    const differs = COMPARED.some((layer) => {
      const a = before.layers[layer][i]!;
      const b = state.map[layer][i]!;
      return layer === 'water' ? river(a) !== river(b) || (!river(a) && a !== b) : a !== b;
    });
    if (differs) out.push(i);
  }
  return out;
}

/** Asserts that nobody and nothing is the worse for these moves. `label` says whose night it was. */
export function expectUnhurt(
  before: Standing,
  state: WorldState,
  moves: readonly WildMove[],
  label: string,
): void {
  const m = state.map;
  const say = (what: string): string => `${label}: ${what}`;
  const made = moves.filter((x) => x.standing === 'made');
  const theirs = new Set(made.flatMap((x) => x.tiles));

  // A dozen tiles at the most each, and not one that was not marked out.
  for (const x of made) expect(x.tiles.length, say(`${x.turn} tiles`)).toBeLessThanOrEqual(12);
  const moved = changed(before, state);
  expect(
    moved.filter((i) => !theirs.has(i)),
    say('tiles nobody foretold'),
  ).toEqual([]);

  // No building, and nothing of a building's: not its ground, its door or the way to it.
  expect(
    state.buildings.map((b) => `${b.id} ${b.def} ${b.x},${b.z} ${b.rot} ${b.stage}`),
    say('buildings'),
  ).toEqual(before.buildings);
  for (const i of theirs) {
    expect(before.layers.occupant[i], say(`occupied tile ${i}`)).toBe(0);
    expect(before.layers.lot[i], say(`a lot's tile ${i}`)).toBe(0);
    expect(before.layers.road[i], say(`a road at ${i}`)).toBeLessThan(Road.lane);
    if (before.layers.road[i]) expect(before.layers.water[i], say(`a bridge at ${i}`)).toBe(0);
  }
  const reader = worldIndex(state).reader;
  const reach = reachNow(state);
  for (const b of state.buildings)
    if (before.doors.includes(b.id))
      expect(doorReached(reach, reader, b), say(`the door of ${b.def} ${b.id}`)).toBe(true);
  const cut: number[] = [];
  for (let i = 0; i < S * S; i++)
    if (before.reach[i] && !reach[i] && !(theirs.has(i) && m.water[i])) cut.push(i);
  expect(cut, say('ground nobody can walk to any more')).toEqual([]);

  // Every place is where it was, can be walked to, and remembers what it remembered.
  const places = placeIndex(state);
  for (const p of before.places) {
    const now = places.byId.get(p.id);
    expect(now?.tiles, say(`the place ${p.id}`)).toEqual(p.tiles);
    if (p.reached) expect(nearReach(reach, p.tiles), say(`the way to ${p.id}`)).toBe(true);
    expect(state.places.find((r) => r.id === p.id)?.memories?.length ?? 0, say(`memories of ${p.id}`)).toBe(
      p.memories,
    );
  }

  // No farm without its field.
  const fields = new Map<number, number>();
  for (let i = 0; i < S * S; i++) {
    const own = m.fieldOwner[i]!;
    if (own) fields.set(own, (fields.get(own) ?? 0) + 1);
  }
  for (const [farm, n] of before.fields) {
    const left = fields.get(farm) ?? 0;
    expect(left * 4, say(`farm ${farm} had ${n} and has ${left}`)).toBeGreaterThanOrEqual(n * 3);
    expect(left, say(`farm ${farm}`)).toBeGreaterThan(0);
  }

  // The map is still a map.
  for (const i of moved) {
    const wet = m.water[i]! > 0;
    expect(m.terrain[i] === Terrain.water, say(`terrain at ${i}`)).toBe(wet);
    if (wet) {
      expect(m.height[i], say(`water level at ${i}`)).toBe(0);
      expect(m.tree[i], say(`a tree in the water at ${i}`)).toBe(0);
      expect(m.road[i], say(`a road in the water at ${i}`)).toBe(0);
      expect(m.zone[i], say(`a zone in the water at ${i}`)).toBe(0);
    }
    for (const j of [i - 1, i + 1, i - S, i + S]) {
      const now = Math.abs(m.height[i]! - m.height[j]!);
      const then = Math.abs(before.layers.height[i]! - before.layers.height[j]!);
      if (now >= 2) expect(now, say(`a cliff at ${i}`)).toBeLessThanOrEqual(then);
    }
  }
  expectRiver(state, label);

  // Every piece either stands where it stood, on dry ground, or is laid by.
  const now = new Map(state.decor.map((d) => [d.id, d]));
  let gone = 0;
  for (const [id, def] of before.decor) if (now.get(id)?.def !== def) gone++;
  const laid = state.wilds.laidBy.reduce((n, [, k]) => n + k, 0);
  expect(laid - before.laidBy, say('pieces laid by')).toBe(gone);
  for (const d of state.decor) {
    const def = content.decorById.get(d.def)!;
    if (def.onWater) continue;
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const j = (z + dz) * S + x + dx;
        if (!theirs.has(j) || !m.water[j]) continue;
        expect(circleHitsTile(d.fx, d.fz, def.radius, x + dx, z + dz), say(`${d.def} in the water`)).toBe(
          false,
        );
      }
  }

  // Nobody is standing in it.
  for (const r of state.residents)
    if (!r.inside && theirs.has(r.tile)) expect(m.water[r.tile], say(`${r.given} ${r.family}`)).toBe(0);

  // And whatever was taken, something was left.
  for (const x of made) {
    if (x.gift) continue;
    const dry = x.tiles.filter((i) => before.layers.water[i] && !m.water[i]).length;
    const trees = x.tiles.filter((i) => !before.layers.tree[i] && m.tree[i]).length;
    const stones = x.tiles.filter((i) => !before.layers.deposit[i] && m.deposit[i]).length;
    const soil = x.tiles.filter((i) => m.fertility[i]! > before.layers.fertility[i]!).length;
    const pieces = state.decor.filter((d) => !before.decor.has(d.id)).length;
    expect(dry + trees + stones + soil + pieces, say(`what ${x.turn} left`)).toBeGreaterThan(0);
  }
}

/** The river runs from one end of the map to the other, in one run (or two round an island), three wide at the least. */
export function expectRiver(state: WorldState, label: string): void {
  const ns = state.meta.flow === 'ns';
  let last: [number, number] | null = null;
  for (let a = 0; a < S; a++) {
    const wet: number[] = [];
    for (let c = 0; c < S; c++) if (river(state.map.water[ns ? a * S + c : c * S + a]!)) wet.push(c);
    expect(wet.length, `${label}: the river at row ${a}`).toBeGreaterThanOrEqual(3);
    const lo = wet[0]!;
    const hi = wet[wet.length - 1]!;
    const breaks = wet.filter((c, k) => k > 0 && c !== wet[k - 1]! + 1).length;
    expect(breaks, `${label}: islands at row ${a}`).toBeLessThanOrEqual(1);
    if (last) {
      expect(Math.abs(lo - last[0]), `${label}: a step in the bank at row ${a}`).toBeLessThanOrEqual(2);
      expect(Math.abs(hi - last[1]), `${label}: a step in the bank at row ${a}`).toBeLessThanOrEqual(2);
    }
    last = [lo, hi];
  }
}
