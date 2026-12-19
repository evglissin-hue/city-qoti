import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { LEAN_IDS, MAP_SIZE } from '../../src/constants';
import type { LeanId, MapLayers, WorldMeta } from '../../src/contracts';
import { Deposit, Flags, Road, Terrain, Water } from '../../src/map/layers';
import { LEAN_ROAD_CLEAR, LEAN_START_CLEAR, SPRING_REACH } from '../../src/map/lean';
import { DEPOSIT_REACH, generateValley, NEAR_STONE_REACH, PARCEL_COUNT } from '../../src/map/worldgen';
import { defaultSettings } from '../../src/state/create';

// P12H: every lean keeps every worldgen guarantee (worldgen.test.ts, worldgen-props.test.ts) and turns
// up what it promises. The unit suite checks SEEDS seeds a lean; QOTI_SLOW=1 runs the brief's 200
// (about a minute and a half a lean on a shared box).
const S = MAP_SIZE;
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const SEEDS = env?.QOTI_SLOW ? 200 : 16;

/** Water tiles connected to the first edge reach the opposite edge. */
function riverSpans(map: MapLayers, flow: 'ns' | 'we'): boolean {
  const seen = new Uint8Array(S * S);
  const queue: number[] = [];
  for (let k = 0; k < S; k++) {
    const i = flow === 'ns' ? k : k * S;
    if (map.water[i] === Water.river || map.water[i] === Water.riverDeep) {
      seen[i] = 1;
      queue.push(i);
    }
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % S;
    const z = Math.floor(i / S);
    if ((flow === 'ns' && z === S - 1) || (flow === 'we' && x === S - 1)) return true;
    for (const n of [x < S - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + S, i - S]) {
      if (n < 0 || n >= S * S || seen[n] || !map.water[n]) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return false;
}

/** Road tiles from the gate reach the start area, a level at most each step. */
function laneReachesStart(map: MapLayers, gate: [number, number]): boolean {
  const seen = new Uint8Array(S * S);
  const queue = [gate[1] * S + gate[0]];
  seen[queue[0]!] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    if (map.flags[i]! & Flags.startArea) return true;
    const x = i % S;
    for (const n of [x < S - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + S, i - S]) {
      if (n < 0 || n >= S * S || seen[n] || !map.road[n]) continue;
      if (Math.abs(map.height[n]! - map.height[i]!) > 1) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return false;
}

function count(map: MapLayers, meta: WorldMeta, kind: number, reach: number): number {
  const [x0, z0, x1, z1] = meta.startArea;
  let n = 0;
  for (let z = Math.max(0, z0 - reach); z <= Math.min(S - 1, z1 + reach); z++)
    for (let x = Math.max(0, x0 - reach); x <= Math.min(S - 1, x1 + reach); x++)
      if (map.deposit[z * S + x] === kind) n++;
  return n;
}

function checkGuarantees(seed: string, lean: LeanId): void {
  const v = generateValley(seed, { ...defaultSettings(), lean });
  const { map, meta } = v;
  const tag = `${lean} ${seed}`;
  expect(riverSpans(map, meta.flow), tag).toBe(true);
  // Counted, then checked once: an expect a tile is slow over 200 seeds.
  let bad = 0;
  for (let i = 0; i < S * S; i++) {
    if (map.water[i] && (map.terrain[i] !== Terrain.water || map.height[i] !== 0)) bad++;
    if (map.height[i]! > 15 || map.fertility[i]! > 100) bad++;
  }
  expect(bad, `${tag}: water, height, fertility`).toBe(0);
  // Start area: 24 x 24, flagged, dry, no rock, level within 2, treeless middle, soil worth working.
  const [x0, z0, x1, z1] = meta.startArea;
  expect([x1 - x0 + 1, z1 - z0 + 1], tag).toEqual([24, 24]);
  let hMin = 99;
  let hMax = -1;
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const i = z * S + x;
      if (!(map.flags[i]! & Flags.startArea) || map.water[i] || map.terrain[i] === Terrain.rock) bad++;
      if (map.fertility[i]! < 45) bad++;
      hMin = Math.min(hMin, map.height[i]!);
      hMax = Math.max(hMax, map.height[i]!);
      if (x >= x0 + 4 && x < x0 + 20 && z >= z0 + 4 && z < z0 + 20 && map.tree[i]) bad++;
    }
  expect(bad, `${tag}: start area`).toBe(0);
  expect(hMax - hMin, tag).toBeLessThanOrEqual(2);
  // The valley road: from a flagged gate on the edge to the start area.
  const [gx, gz] = meta.valleyGate;
  expect(gx === 0 || gz === 0 || gx === S - 1 || gz === S - 1, tag).toBe(true);
  expect(map.flags[gz * S + gx]! & Flags.valleyGate, tag).toBeTruthy();
  expect(map.road[gz * S + gx], tag).toBe(Road.lane);
  expect(laneReachesStart(map, meta.valleyGate), tag).toBe(true);
  // Stone and clay in reach, and a first quarry's worth close by.
  expect(count(map, meta, Deposit.stone, DEPOSIT_REACH), tag).toBeGreaterThanOrEqual(24);
  expect(count(map, meta, Deposit.clay, DEPOSIT_REACH), tag).toBeGreaterThan(0);
  expect(count(map, meta, Deposit.stone, NEAR_STONE_REACH), tag).toBeGreaterThanOrEqual(9);
  // Parcels.
  expect(map.parcel[((z0 + z1 + 1) >> 1) * S + ((x0 + x1 + 1) >> 1)], tag).toBe(0);
  for (let i = 0; i < S * S; i += 97) if (map.parcel[i]! >= PARCEL_COUNT) bad++;
  // Some forest.
  let trees = 0;
  for (let i = 0; i < S * S; i++) if (map.tree[i]) trees++;
  expect(trees, tag).toBeGreaterThan(500);
  // Nothing new on the start area or the road, or right beside them.
  for (let i = 0; i < S * S; i++) {
    if (map.water[i] !== Water.pond) continue;
    const x = i % S;
    const z = (i - x) / S;
    const C = LEAN_START_CLEAR;
    if (x >= x0 - C && x <= x1 + C && z >= z0 - C && z <= z1 + C) bad++;
    for (let dz = -LEAN_ROAD_CLEAR; dz <= LEAN_ROAD_CLEAR; dz++)
      for (let dx = -LEAN_ROAD_CLEAR; dx <= LEAN_ROAD_CLEAR; dx++) {
        const n = i + dz * S + dx;
        if (n >= 0 && n < S * S && map.road[n]) bad++;
      }
  }
  expect(bad, `${tag}: parcels, and ponds clear of the start and the road`).toBe(0);
  // The landmark, where the lean has one, off the road and out of the start area.
  const mark = content.leanById.get(lean)?.landmark;
  if (mark) {
    expect(v.landmark?.decor, tag).toBe(mark.decor);
    const { x, z } = v.landmark!;
    const i = z * S + x;
    expect(map.water[i] || map.road[i] || map.flags[i]! & Flags.startArea, tag).toBeFalsy();
    expect(map.terrain[i], tag).not.toBe(Terrain.rock);
  } else expect(v.landmark, tag).toBeUndefined();
}

describe('P12H: every lean keeps the worldgen guarantees', () => {
  it('has a content row for every lean id', () => {
    expect(content.leans.map((l) => l.id).sort()).toEqual([...LEAN_IDS].sort());
  });

  for (const lean of LEAN_IDS) {
    it(`holds for ${lean} over ${SEEDS} seeds`, { tags: ['long'], timeout: 600_000 }, () => {
      for (let n = 0; n < SEEDS; n++) checkGuarantees(`lean-${n}`, lean);
    });
  }
});

/** What each lean turns up, against the same seed with no lean. */
describe('P12H: what each lean turns up', () => {
  const seeds = ['hazel', 'alpha', 'prop-3', 'w7k2'];
  const plain = (seed: string) => generateValley(seed, defaultSettings()).map;
  const leaned = (seed: string, lean: LeanId) => generateValley(seed, { ...defaultSettings(), lean }).map;
  const tally = (_map: MapLayers, f: (i: number) => boolean) => {
    let n = 0;
    for (let i = 0; i < S * S; i++) if (f(i)) n++;
    return n;
  };

  it('River: a river twice as wide, and more floodplain-low bank', () => {
    for (const seed of seeds) {
      const a = plain(seed);
      const b = leaned(seed, 'river');
      const river = (m: MapLayers) =>
        tally(m, (i) => m.water[i] === Water.river || m.water[i] === Water.riverDeep);
      expect(river(b), seed).toBe(2 * river(a));
      const low = (m: MapLayers) => tally(m, (i) => !m.water[i] && m.height[i] === 1);
      expect(low(b), seed).toBeGreaterThan(low(a));
    }
  });

  it('Plain: fertility 80 or more across the valley floor', () => {
    const floor = content.leanById.get('plain')!.worldgen;
    for (const seed of seeds) {
      const m = leaned(seed, 'plain');
      for (let i = 0; i < S * S; i++) {
        const t = m.terrain[i];
        if (t === Terrain.water || t === Terrain.mountain || t === Terrain.rock) continue;
        if (m.height[i]! > floor.floorHeight!) continue;
        expect(m.fertility[i]!, `${seed} ${i}`).toBeGreaterThanOrEqual(80);
      }
    }
  });

  it('Works: twice the stone and clay, and more old wood', () => {
    for (const seed of seeds) {
      const a = plain(seed);
      const b = leaned(seed, 'works');
      for (const kind of [Deposit.stone, Deposit.clay]) {
        const n = (m: MapLayers) => tally(m, (i) => m.deposit[i] === kind);
        expect(n(b), `${seed} ${kind}`).toBe(2 * n(a));
      }
      const wood = (m: MapLayers) => tally(m, (i) => m.tree[i]! > 0);
      expect(wood(b), seed).toBeGreaterThan(wood(a));
    }
  });

  it('Garden: a lake, a wildflower meadow and more trees', () => {
    for (const seed of seeds) {
      const a = plain(seed);
      const b = leaned(seed, 'garden');
      expect(
        tally(b, (i) => b.water[i] === Water.pond),
        seed,
      ).toBeGreaterThanOrEqual(30);
      const meadow = (m: MapLayers) => tally(m, (i) => m.terrain[i] === Terrain.meadow);
      expect(meadow(b), seed).toBeGreaterThan(meadow(a));
      const wood = (m: MapLayers) => tally(m, (i) => m.tree[i]! > 0);
      expect(wood(b), seed).toBeGreaterThan(wood(a));
    }
  });

  it('Shrine: an old shrine on high ground, and a spring below it', () => {
    for (const seed of seeds) {
      const v = generateValley(seed, { ...defaultSettings(), lean: 'shrine' });
      const { x, z } = v.landmark!;
      const h = v.map.height[z * S + x]!;
      expect(h, seed).toBeGreaterThanOrEqual(4);
      // The spring: pond water (the only pond in a new Shrine valley), below the shrine, near it.
      let spring = 0;
      let nearest = Infinity;
      for (let i = 0; i < S * S; i++) {
        if (v.map.water[i] !== Water.pond) continue;
        spring++;
        nearest = Math.min(nearest, Math.max(Math.abs((i % S) - x), Math.abs(Math.floor(i / S) - z)));
      }
      expect(spring, seed).toBeGreaterThanOrEqual(4);
      expect(nearest, seed).toBeLessThanOrEqual(SPRING_REACH + 1);
    }
  });
});
