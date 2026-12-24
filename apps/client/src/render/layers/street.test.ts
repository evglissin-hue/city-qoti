// @vitest-environment happy-dom
// Street furniture. Placement on synthetic Mirrors, and the layer's draw and light discs.
import { LAMP_COLORS } from '@qoti/art';
import {
  MAP_SIZE,
  TILE_FP,
  type BuildingView,
  type DecorView,
  type DistrictView,
  type EraView,
  type LotView,
} from '@qoti/sim';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { atReferenceSpeed, describeReading, hostSpeed } from '../../../../../tools/measure/hostSpeed';
import type { Mirror } from '../../state/mirror';
import { decorVariant } from '../decorVariant';
import { createWorldEnv } from '../env';
import { lampTown } from '../lighting';
import { chunkOf, plantingBoard } from '../plantingBoard';
import {
  eraPiece,
  pieceKey,
  pieceLook,
  STREET_KITS,
  STREET_LIGHT_SOURCE,
  STYLES,
  streetDiscs,
  streetFurniture,
  streetLayer,
} from './street';
import type { LayerContext } from './types';

const S = MAP_SIZE;

interface World {
  roads?: [x: number, z: number, cls: number][];
  lots?: Partial<LotView>[];
  buildings?: Partial<BuildingView>[];
  decor?: DecorView[];
  stairs?: [number, number][];
  era?: EraView;
  districts?: Partial<DistrictView>[];
  /** Tiles in a district: x0 to x1 on rows z0 to z1, and the district's id. */
  districtTiles?: [x0: number, x1: number, z0: number, z1: number, id: number][];
}

function mirrorOf(w: World): Mirror {
  const road = new Uint8Array(S * S);
  for (const [x, z, c] of w.roads ?? []) road[z * S + x] = c;
  const occ = new Int32Array(S * S);
  const flags = new Uint8Array(S * S);
  for (const [x, z] of w.stairs ?? []) flags[z * S + x] = 8;
  const buildings = new Map<number, BuildingView>();
  for (const b of w.buildings ?? []) {
    const v = { rot: 0, stage: 'built', ...b } as BuildingView;
    buildings.set(v.id, v);
    const [bw, bd] = v.def === 'market-stall' ? [1, 2] : [2, 2];
    for (let z = v.z; z < v.z + bd; z++) for (let x = v.x; x < v.x + bw; x++) occ[z * S + x] = v.id;
  }
  const lots = new Map<number, LotView>();
  (w.lots ?? []).forEach((l, i) =>
    lots.set(i + 1, {
      id: i + 1,
      zone: 'homes',
      w: 2,
      d: 3,
      rot: 0,
      style: 'brick',
      buildingId: 0,
      ...l,
    } as LotView),
  );
  const decor = new Map<number, DecorView>((w.decor ?? []).map((d) => [d.id, d]));
  const district = new Uint8Array(S * S);
  for (const [x0, x1, z0, z1, id] of w.districtTiles ?? [])
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) district[z * S + x] = id;
  return {
    tick: { value: 0 },
    era: { value: w.era ?? null },
    districts: { value: w.districts ?? [] },
    road: (x: number, z: number) => (x < 0 || z < 0 || x >= S || z >= S ? 0 : road[z * S + x]!),
    occupant: (x: number, z: number) => occ[z * S + x]!,
    water: () => 0,
    height: () => 2,
    padLevel: () => 2,
    layers: { flags, district },
    buildings,
    lots,
    decor,
    decorNear: (fx: number, fz: number, r: number) =>
      [...decor.values()].filter((d) => Math.hypot(d.fx - fx, d.fz - fz) <= r),
  } as unknown as Mirror;
}

/** An east-west road at `z` from x0 to x1 with 2-wide lots north of it (rot 0 faces +z). */
function street(z: number, x0: number, x1: number, style: string, cls = 3): World {
  const roads: World['roads'] = [];
  for (let x = x0; x <= x1; x++) roads.push([x, z, cls]);
  const lots: Partial<LotView>[] = [];
  for (let x = x0; x + 1 <= x1; x += 2) lots.push({ x, z: z - 3, style });
  return { roads, lots };
}

const lamps = (ps: ReturnType<typeof streetFurniture>) => ps.filter((p) => p.lamp);

describe('streetFurniture', () => {
  it('puts lamps at an even spacing along a brick street, every 4 tiles', () => {
    const ps = streetFurniture(mirrorOf(street(40, 20, 60, 'brick')));
    const xs = lamps(ps).map((p) => Math.floor(p.x));
    expect(xs.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBe(STYLES.brick!.every);
    // On the curb of the fronted (north) side, 0.12 inside the road tile.
    for (const p of lamps(ps)) expect(p.z).toBeCloseTo(40 + 0.5 - 0.38, 5);
  });

  it('keeps a row of homes lit when every other tile is a doorstep (lamps step off doors)', () => {
    for (const style of ['brick', 'plaster', 'stone', 'timber']) {
      const w = street(40, 20, 60, style);
      w.lots = [];
      // Two-wide cottages shoulder to shoulder, each door fronting one tile of the street.
      w.buildings = [];
      for (let x = 20, id = 100; x + 1 <= 60; x += 2, id++)
        w.buildings.push({ id, def: 'cottage', x, z: 38, style });
      const ls = lamps(streetFurniture(mirrorOf(w)));
      const every = STYLES[style]!.every;
      expect(ls.length, style).toBeGreaterThanOrEqual(Math.floor(40 / every) - 2);
    }
  });

  it('treats a street two tiles wide as straight, not as a junction', () => {
    const w = street(40, 20, 60, 'brick');
    for (let x = 20; x <= 60; x++) w.roads!.push([x, 41, 3]);
    expect(lamps(streetFurniture(mirrorOf(w))).length).toBeGreaterThanOrEqual(8);
  });

  it('spaces by style and takes lanes at half the density', () => {
    const gap = (style: string, cls: number): number => {
      const xs = lamps(streetFurniture(mirrorOf(street(40, 20, 80, style, cls)))).map((p) => Math.floor(p.x));
      return xs[1]! - xs[0]!;
    };
    expect(gap('plaster', 3)).toBe(6);
    expect(gap('stone', 3)).toBe(6);
    expect(gap('timber', 3)).toBe(5);
    expect(gap('brick', 2)).toBe(8);
    expect(gap('village', 3)).toBe(7);
  });

  it('keeps village streets to streets and avenues, and gives timber lantern posts', () => {
    expect(lamps(streetFurniture(mirrorOf(street(40, 20, 80, 'old', 2))))).toEqual([]);
    expect(lamps(streetFurniture(mirrorOf(street(40, 20, 80, 'old', 4)))).length).toBeGreaterThan(0);
    const t = lamps(streetFurniture(mirrorOf(street(40, 20, 60, 'timber'))));
    expect(t.every((p) => p.kit === 'lantern')).toBe(true);
  });

  it('alternates sides when both sides of a street are fronted', () => {
    const w = street(40, 20, 80, 'brick');
    for (let x = 20; x < 80; x += 2) w.lots!.push({ x, z: 41, rot: 2, style: 'brick' });
    const ps = lamps(streetFurniture(mirrorOf(w))).sort((a, b) => a.x - b.x);
    expect(ps.length).toBeGreaterThan(8);
    ps.forEach((p, i) => expect(p.z > 40.5).toBe(i % 2 === 0));
  });

  it('leaves a road through empty fields bare', () => {
    const roads: [number, number, number][] = [];
    for (let x = 20; x < 80; x++) roads.push([x, 40, 3]);
    expect(streetFurniture(mirrorOf({ roads }))).toEqual([]);
  });

  it('never puts anything on paths', () => {
    expect(streetFurniture(mirrorOf(street(40, 20, 80, 'brick', 1)))).toEqual([]);
  });

  it('puts nothing on junctions or corner tiles', () => {
    const w = street(40, 20, 60, 'brick');
    for (let z = 30; z <= 50; z++) w.roads!.push([40, z, 3]);
    for (const p of streetFurniture(mirrorOf(w))) expect(Math.floor(p.x)).not.toBe(40);
  });

  it('puts nothing before an entrance except flanking bollards at a brick shop door', () => {
    const w = street(40, 20, 60, 'brick');
    w.lots = [];
    // A market stall (1 x 2, entrance at its second tile) whose door fronts road tile (30, 40).
    w.buildings = [{ id: 9, def: 'market-stall', x: 30, z: 38, style: 'brick' }];
    const ps = streetFurniture(mirrorOf(w)).filter((p) => Math.floor(p.x) === 30);
    expect(ps.map((p) => p.kit)).toEqual(['bollard', 'bollard']);
    expect(ps.map((p) => p.x).sort()).toEqual([30.2, 30.8]);
    expect(new Set(ps.map((p) => p.x)).size).toBe(2);
    // A pair or none: with decor beside one of the pair's spots, neither stands.
    const pot = {
      id: 3,
      def: 'flower-pot',
      fx: Math.round(30.2 * TILE_FP),
      fz: Math.round(40.12 * TILE_FP),
      rot: 0,
      builtBy: 0,
    } as DecorView;
    const blockedPair = streetFurniture(mirrorOf({ ...w, decor: [pot] })).filter((p) => p.kit === 'bollard');
    expect(blockedPair).toEqual([]);
    // A home's door gets nothing at all, in any style.
    const h = street(40, 20, 60, 'plaster');
    h.lots = [];
    h.buildings = [{ id: 8, def: 'cottage', x: 30, z: 38, style: 'plaster' }];
    expect(streetFurniture(mirrorOf(h)).filter((p) => Math.floor(p.x) === 31)).toEqual([]);
  });

  it('keeps clear of decor lanterns and other decor, and of stairs', () => {
    const base = street(40, 20, 60, 'brick');
    const free = lamps(streetFurniture(mirrorOf(base)));
    const target = free[2]!;
    const lantern = {
      id: 1,
      def: 'lantern',
      fx: Math.round((target.x + 0.5) * TILE_FP),
      fz: Math.round(target.z * TILE_FP),
      rot: 0,
      builtBy: 0,
    } as DecorView;
    const withLantern = streetFurniture(mirrorOf({ ...base, decor: [lantern] }));
    expect(
      withLantern.some(
        (p) => Math.hypot(p.x - lantern.fx / TILE_FP, p.z - lantern.fz / TILE_FP) < 1.2 && p.lamp,
      ),
    ).toBe(false);
    const stone = { ...lantern, id: 2, def: 'bench', fx: Math.round(target.x * TILE_FP) } as DecorView;
    const withBench = streetFurniture(mirrorOf({ ...base, decor: [stone] }));
    expect(withBench.some((p) => Math.hypot(p.x - target.x, p.z - target.z) < 0.5)).toBe(false);
    const stairs = streetFurniture(mirrorOf({ ...base, stairs: [[Math.floor(target.x), 40]] }));
    expect(stairs.some((p) => Math.floor(p.x) === Math.floor(target.x))).toBe(false);
  });

  it('is deterministic and sorted', () => {
    const w = street(40, 20, 80, 'plaster');
    const a = streetFurniture(mirrorOf(w));
    expect(streetFurniture(mirrorOf(w))).toEqual(a);
    const sorted = [...a].sort((p, q) => p.z - q.z || p.x - q.x);
    expect(a.map((p) => [p.x, p.z])).toEqual(sorted.map((p) => [p.x, p.z]));
    expect(a.some((p) => !p.lamp)).toBe(true);
  });

  it('places fillers by style: plaster gets planters and benches, village none', () => {
    const kinds = new Set(streetFurniture(mirrorOf(street(40, 20, 120, 'plaster'))).map((p) => p.kit));
    expect(kinds.has('planter')).toBe(true);
    expect(kinds.has('bench')).toBe(true);
    expect(streetFurniture(mirrorOf(street(40, 20, 120, 'old'))).every((p) => p.lamp)).toBe(true);
    const stone = new Set(streetFurniture(mirrorOf(street(40, 20, 120, 'stone'))).map((p) => p.kit));
    expect(stone.has('bollard-stone')).toBe(true);
  });

  it('gives a street of Steam buildings gas lamps and iron benches, and leaves older fronts as they were', () => {
    expect(eraPiece('street-lamp', 'old')).toBe('street-lamp');
    expect(eraPiece('street-lamp', 'steam')).toBe('gas-lamp');
    expect(eraPiece('lantern', 'bright')).toBe('gas-lamp');
    expect(eraPiece('bench', 'steam')).toBe('iron-bench');
    expect(eraPiece('planter', 'steam')).toBe('planter');
    for (const k of ['gas-lamp', 'iron-bench']) expect(STREET_KITS[k], k).toBeDefined();
    const row = (era?: 'old' | 'steam'): World => {
      const w = street(40, 20, 120, 'plaster');
      w.lots = [];
      w.buildings = [];
      for (let x = 20, id = 100; x + 1 <= 120; x += 2, id++)
        w.buildings.push({ id, def: 'cottage', x, z: 38, style: 'plaster', ...(era && { era }) });
      return w;
    };
    const old = streetFurniture(mirrorOf(row()));
    const steam = streetFurniture(mirrorOf(row('steam')));
    expect(steam.map((p) => [p.x, p.z])).toEqual(old.map((p) => [p.x, p.z]));
    expect(old.some((p) => p.kit === 'gas-lamp' || p.kit === 'iron-bench')).toBe(false);
    expect(lamps(steam).length).toBeGreaterThan(0);
    expect(lamps(steam).every((p) => p.kit === 'gas-lamp' && p.light === 'steam')).toBe(true);
    expect(steam.some((p) => p.kit === 'bench')).toBe(false);
    expect(steam.filter((p) => p.kit === 'iron-bench')).toHaveLength(
      old.filter((p) => p.kit === 'bench').length,
    );
    expect(lamps(old).every((p) => p.light === undefined)).toBe(true);
  });

  it('furnishes the Steam styles: a crescent sparsely with planters, a terrace with lamps and bollards', () => {
    for (const style of ['crescent', 'terrace']) {
      expect(STYLES[style], style).toBeDefined();
      const ps = streetFurniture(mirrorOf(street(40, 20, 120, style)));
      expect(lamps(ps).length, style).toBeGreaterThan(8);
    }
    expect(STYLES.terrace!.every).toBeLessThan(STYLES.crescent!.every);
  });

  it('lights an older lamp by its district: gas in a Steam-styled one, candles in the rest of the valley', () => {
    const w = street(40, 20, 80, 'brick');
    w.districts = [{ id: 2, era: 'steam', style: 'terrace', policy: null }];
    w.districtTiles = [[20, 49, 36, 42, 2]];
    const m = mirrorOf(w);
    const ps = lamps(streetFurniture(m, lampTown(m, 0)));
    const inside = ps.filter((p) => p.x < 50);
    const outside = ps.filter((p) => p.x >= 50);
    expect(inside.length).toBeGreaterThan(2);
    expect(outside.length).toBeGreaterThan(2);
    // Empty lots take their district's era: its posts are the era's, and burn its light.
    expect(inside.every((p) => p.kit === 'gas-lamp' && p.light === 'steam')).toBe(true);
    expect(outside.every((p) => p.kit === 'street-lamp' && p.light === undefined)).toBe(true);
    const discs = streetDiscs(ps);
    expect(discs.filter((d) => d.color === LAMP_COLORS.steam)).toHaveLength(inside.length);
    expect(discs.filter((d) => d.color === LAMP_COLORS.old)).toHaveLength(outside.length);
    // An old town keeps the old posts and the old light whatever its style.
    w.districts = [{ id: 2, era: 'steam', style: 'terrace', policy: 'old-town' }];
    const o = mirrorOf(w);
    const kept = lamps(streetFurniture(o, lampTown(o, 0)));
    expect(kept.every((p) => p.kit === 'street-lamp' && p.light === undefined)).toBe(true);
  });

  it('keys a lamp by its kit, and by its light when an older kit burns a later one', () => {
    expect(pieceKey({ kit: 'bench' })).toBe('bench');
    expect(pieceKey({ kit: 'street-lamp' })).toBe('street-lamp');
    expect(pieceKey({ kit: 'street-lamp', light: 'steam' })).toBe('street-lamp~steam');
    expect(pieceKey({ kit: 'gas-lamp', light: 'steam' })).toBe('gas-lamp');
  });

  it('runs in well under 2 ms on a large town', () => {
    const w = street(40, 4, 188, 'brick');
    for (const z of [60, 80, 100, 120, 140, 160]) {
      const s = street(z, 4, 188, ['plaster', 'stone', 'timber'][z % 3]!);
      w.roads!.push(...s.roads!);
      w.lots!.push(...s.lots!);
    }
    const m = mirrorOf(w);
    // The budget is for the steady state: a rebuild in a running game, long after the engine has
    // optimized this code. The first twenty or so calls run about two and a half times slower than
    // that, and on a test host with every core busy they alone pass the bound. So warm up past
    // them, then take the best of twenty.
    for (let i = 0; i < 40; i++) streetFurniture(m);
    const host = hostSpeed();
    let best = Infinity;
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      streetFurniture(m);
      best = Math.min(best, performance.now() - t0);
    }
    // The budget is 2 ms on a 192 x 192 valley; the bound here leaves room for a busy test machine,
    // and is held at an ordinary host's speed (tools/measure/hostSpeed.ts).
    const reading = describeReading('street furniture on a large town, best of 20', best, host);
    console.info(reading);
    expect(atReferenceSpeed(best, host), reading).toBeLessThan(6);
  });
});

describe('streetLayer', () => {
  function setup(w: World) {
    const mirror = mirrorOf(w);
    const env = createWorldEnv(new PerspectiveCamera(60, 1.6, 0.5, 500));
    env.camera.position.set(40, 8, 52);
    env.camera.lookAt(40, 0, 40);
    env.camera.updateMatrixWorld();
    env.focus.set(40, 0, 40);
    const scene = new Scene();
    const ctx: LayerContext = {
      scene,
      mirror,
      material: undefined as never,
      invalidate: () => {},
      camera: env.camera,
      env,
    };
    const layer = streetLayer();
    layer.init(ctx);
    return { layer, env, scene, mirror };
  }

  it('writes one disc per lamp under the street source, and clears them on dispose', () => {
    const { layer, env, mirror } = setup(street(40, 20, 60, 'brick'));
    const ps = streetFurniture(mirror);
    const n = ps.filter((p) => p.lamp).length;
    expect(n).toBeGreaterThan(0);
    expect(streetDiscs(ps)).toHaveLength(n);
    const writer = env.lightWriter;
    expect(writer.count).toBe(n);
    layer.dispose();
    expect(writer.count).toBe(0);
    expect(STREET_LIGHT_SOURCE).toBe('street');
  });

  it('draws everything in one batched mesh', () => {
    const { scene, layer } = setup(street(40, 20, 60, 'brick'));
    let meshes = 0;
    scene.traverse((o) => {
      if ((o as { isBatchedMesh?: boolean }).isBatchedMesh) meshes++;
    });
    expect(meshes).toBe(1);
    expect(layer.frame?.(0.016)).toBeTypeOf('boolean');
  });

  it('plants every pot it stands along a street, by more than one pair of hands', () => {
    const { mirror } = setup(street(40, 20, 120, 'plaster'));
    const pots = streetFurniture(mirror).filter((p) => p.kit === 'planter');
    expect(pots.length).toBeGreaterThan(1);
    const board = plantingBoard(mirror);
    const beds = new Set(pots.flatMap((p) => [...board.in(chunkOf(p.x, p.z))]));
    expect(beds.size).toBeGreaterThanOrEqual(pots.length);
    expect(new Set([...beds].map((b) => b.planting)).size).toBeGreaterThan(1);
    for (const b of beds) expect(b.planting.sown.length).toBeGreaterThan(3);
  });
});

describe('a street bench’s look', () => {
  it('is the look a player’s bench has on that spot, and a lamp has only the one', () => {
    for (const [x, z] of [
      [20.5, 31.25],
      [64.75, 12.5],
      [101.5, 88.5],
    ] as const) {
      expect(pieceLook({ kit: 'bench', x, z })).toBe(decorVariant('bench', x * TILE_FP, z * TILE_FP));
      expect(pieceLook({ kit: 'street-lamp', x, z })).toBe(0);
    }
  });
});
