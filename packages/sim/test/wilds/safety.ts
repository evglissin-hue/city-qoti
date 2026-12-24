// What a town must still have on the morning after, whatever the river, the wood or the hill did in the
// night: asked here of the map and the town themselves, with nothing of the rules the moves are chosen by
// (systems/wilds/safety.ts), so that the one checks the other. It answers in words, a line for each thing
// that is wrong, so a test can hold it to none and the bench can print it.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { WildMove, WorldState } from '../../src/contracts';
import { Flags, Road, Terrain, Water } from '../../src/map/layers';
import { circleHitsTile } from '../../src/rules/geometry';
import { decorClosed, doorFront, doorReached, townReach, townSources } from '../../src/rules/reach';
import { gateTiles } from '../../src/rules/wall';
import { deserialize, serialize } from '../../src/state/serialize';
import { worldIndex } from '../../src/state/worldIndex';
import { placeIndex } from '../../src/systems/places/index';
import { storehouseStock } from '../../src/systems/economy/decorCost';
import { wilds } from '../../src/systems/wilds';
import { createTickCtx } from '../../src/turn';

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

/** Whether two tiles touch, corners and all. */
const near = (a: number, b: number): boolean =>
  Math.abs((a % S) - (b % S)) <= 1 && Math.abs(Math.floor(a / S) - Math.floor(b / S)) <= 1;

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

/** Everything that is the worse for these moves, a line each: none, or somebody was hurt. `label` says whose night it was. */
export function hurts(
  before: Standing,
  state: WorldState,
  moves: readonly WildMove[],
  label: string,
): string[] {
  const m = state.map;
  const out: string[] = [];
  const say = (ok: boolean, what: string): void => {
    if (!ok) out.push(`${label}: ${what}`);
  };
  const made = moves.filter((x) => x.standing === 'made');
  const theirs = new Set(made.flatMap((x) => x.tiles));

  // A dozen tiles at the most each, and not one that was not marked out.
  for (const x of made)
    say(x.tiles.length > 0 && x.tiles.length <= 12, `${x.turn} changes ${x.tiles.length} tiles`);
  const moved = changed(before, state);
  for (const i of moved) say(theirs.has(i), `tile ${i} changed, and nobody foretold it`);

  // No building, and nothing of a building's: not its ground, its door or the way to it.
  const stand = state.buildings.map((b) => `${b.id} ${b.def} ${b.x},${b.z} ${b.rot} ${b.stage}`);
  say(stand.join() === before.buildings.join(), 'the buildings are not what they were');
  for (const i of theirs) {
    say(!before.layers.occupant[i], `a building stood on ${i}`);
    say(!before.layers.lot[i], `a lot's tile went, ${i}`);
    say(before.layers.road[i]! < Road.lane, `a road went at ${i}`);
    say(!before.layers.road[i] || !before.layers.water[i], `a bridge went at ${i}`);
  }
  const reader = worldIndex(state).reader;
  const reach = reachNow(state);
  for (const b of state.buildings)
    if (before.doors.includes(b.id))
      say(doorReached(reach, reader, b), `nobody can walk to the door of ${b.def} ${b.id}`);
  // (Under the water, or under something that stands where the move said it would, nobody walks.)
  const shut = decorClosed(state.decor);
  for (let i = 0; i < S * S; i++)
    if (before.reach[i] && !reach[i] && !(theirs.has(i) && (m.water[i] || shut.has(i))))
      say(false, `nobody can walk to ${i} any more`);
  out.push(...roadFaults(before, state, label));

  // Every place is where it was, can be walked to, and remembers what it remembered.
  const places = placeIndex(state);
  const onIce = (list: readonly { id: string }[]): number =>
    list.filter((p) => p.id.startsWith('ice:')).length;
  say(onIce(places.places) >= onIce(before.places), 'there is less ice to skate on than there was');
  for (const p of before.places) {
    // The edge of the ice goes where the river goes: a skaters' spot the move ran over is found again on the
    // new bank. But only that one, and only while nothing has ever happened there.
    const over = p.tiles.some((t) => made.some((x) => x.tiles.some((c) => near(c, t))));
    if (p.id.startsWith('ice:') && over && p.memories === 0) continue;
    say(places.byId.get(p.id)?.tiles.join() === p.tiles.join(), `the place ${p.id} moved or went`);
    if (p.reached) say(nearReach(reach, p.tiles), `the way to ${p.id} went`);
    const left = state.places.find((r) => r.id === p.id)?.memories?.length ?? 0;
    // (It may have one more: somebody saw it from there.)
    say(left >= p.memories, `${p.id} had ${p.memories} memories and has ${left}`);
  }
  // A seat the valley gives is one somebody can walk to.
  const known = new Set(before.places.map((p) => p.id));
  for (const p of places.places)
    if (!known.has(p.id) && p.members.length > 0 && p.tiles.some((t) => theirs.has(t)))
      say(nearReach(reach, p.tiles), `nobody can walk to ${p.id}, and it was a gift`);

  // No farm without its field.
  const fields = new Map<number, number>();
  for (let i = 0; i < S * S; i++) {
    const own = m.fieldOwner[i]!;
    if (own) fields.set(own, (fields.get(own) ?? 0) + 1);
  }
  for (const [farm, n] of before.fields) {
    const left = fields.get(farm) ?? 0;
    say(left * 4 >= n * 3 && left > 0, `farm ${farm} had ${n} tiles of field and has ${left}`);
  }

  // The map is still a map.
  for (const i of moved) {
    const wet = m.water[i]! > 0;
    say((m.terrain[i] === Terrain.water) === wet, `terrain ${m.terrain[i]} and water ${m.water[i]} at ${i}`);
    if (wet) {
      say(m.height[i] === 0, `water at level ${m.height[i]} at ${i}`);
      const stones = (m.flags[i]! & Flags.ford) !== 0;
      say(!m.tree[i] && (!m.road[i] || stones) && !m.zone[i], `something in the water at ${i}`);
    }
    for (const j of [i - 1, i + 1, i - S, i + S]) {
      const now = Math.abs(m.height[i]! - m.height[j]!);
      const then = Math.abs(before.layers.height[i]! - before.layers.height[j]!);
      say(now < 2 || now <= then, `a new cliff at ${i}`);
    }
  }
  out.push(...riverFaults(state, label));

  // Every piece either stands where it stood, on dry ground, or is laid by.
  const now = new Map(state.decor.map((d) => [d.id, d]));
  let gone = 0;
  for (const [id, def] of before.decor) if (now.get(id)?.def !== def) gone++;
  const laid = state.wilds.laidBy.reduce((n, [, k]) => n + k, 0) - before.laidBy;
  say(laid === gone, `${gone} pieces went and ${laid} are laid by`);
  for (const d of state.decor) {
    const def = content.decorById.get(d.def)!;
    if (def.onWater) continue;
    const x = Math.floor(d.fx / TILE_FP);
    const z = Math.floor(d.fz / TILE_FP);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const j = (z + dz) * S + x + dx;
        if (!theirs.has(j) || !m.water[j]) continue;
        say(!circleHitsTile(d.fx, d.fz, def.radius, x + dx, z + dz), `${d.def} ${d.id} stands in the water`);
      }
  }

  // Nobody is standing in it.
  for (const r of state.residents)
    if (!r.inside && theirs.has(r.tile)) say(!m.water[r.tile], `${r.given} ${r.family} is in the water`);

  // And whatever was taken, something was left.
  for (const x of made) {
    if (x.gift) continue;
    const dry = x.tiles.filter((i) => before.layers.water[i] && !m.water[i]).length;
    const trees = x.tiles.filter((i) => !before.layers.tree[i] && m.tree[i]).length;
    const stones = x.tiles.filter((i) => !before.layers.deposit[i] && m.deposit[i]).length;
    const soil = x.tiles.filter((i) => m.fertility[i]! > before.layers.fertility[i]!).length;
    const pieces = state.decor.filter((d) => !before.decor.has(d.id)).length;
    say(dry + trees + stones + soil + pieces > 0, `${x.turn} took and left nothing`);
  }
  return out;
}

/**
 * Everything the valley is about to make worse in a running town, at the very tick one of its moves is due: a
 * copy of the town as it stands gets that hour of the valley's and nothing else, so that a house going up in
 * the same tick is not held against the river.
 */
export function hurtsNow(state: WorldState, k: number, label: string): string[] {
  const copy = deserialize(serialize(state));
  const before = standing(copy);
  wilds.tick(copy, createTickCtx(copy));
  const move = copy.wilds.moves[k]!;
  return hurts(before, copy, [move], `${label} ${move.turn}`);
}

/** Steps by road from the town's stores and hall to every tile, -1 where no road goes. */
function byRoad(road: Uint8Array | Int32Array, from: readonly number[]): Int32Array {
  const steps = new Int32Array(S * S).fill(-1);
  const queue: number[] = [];
  for (const t of from) {
    if (!road[t] || steps[t]! >= 0) continue;
    steps[t] = 0;
    queue.push(t);
  }
  for (let h = 0; h < queue.length; h++) {
    const t = queue[h]!;
    for (const n of [t - 1, t + 1, t - S, t + S]) {
      if (n < 0 || n >= S * S || !road[n] || steps[n]! >= 0) continue;
      steps[n] = steps[t]! + 1;
      queue.push(n);
    }
  }
  return steps;
}

/** Doors the carts could get to by road and cannot now, or only by a long way round. */
function roadFaults(before: Standing, state: WorldState, label: string): string[] {
  const from = townSources(state.buildings);
  const then = byRoad(before.layers.road, from);
  const now = byRoad(state.map.road, from);
  const out: string[] = [];
  for (const b of state.buildings) {
    const door = doorFront(b);
    if (then[door]! < 0) continue;
    if (now[door]! < 0) out.push(`${label}: no road goes to ${b.def} ${b.id} any more`);
    else if (now[door]! > then[door]! + 12)
      out.push(`${label}: ${b.def} ${b.id} is ${now[door]} steps by road, and was ${then[door]}`);
  }
  return out;
}

/** What is wrong with the river: it runs from one end of the map to the other, in one run (or two round an island), three wide at the least. */
export function riverFaults(state: WorldState, label: string): string[] {
  const ns = state.meta.flow === 'ns';
  const out: string[] = [];
  let last: [number, number] | null = null;
  for (let a = 0; a < S; a++) {
    const wet: number[] = [];
    for (let c = 0; c < S; c++) if (river(state.map.water[ns ? a * S + c : c * S + a]!)) wet.push(c);
    if (wet.length < 3) {
      out.push(`${label}: the river is ${wet.length} wide at row ${a}`);
      continue;
    }
    const lo = wet[0]!;
    const hi = wet[wet.length - 1]!;
    const breaks = wet.filter((c, k) => k > 0 && c !== wet[k - 1]! + 1).length;
    if (breaks > 1) out.push(`${label}: ${breaks} islands across row ${a}`);
    if (last && (Math.abs(lo - last[0]) > 2 || Math.abs(hi - last[1]) > 2))
      out.push(`${label}: the bank steps aside at row ${a}`);
    last = [lo, hi];
  }
  return out;
}
