// Debug and gallery only: a small made-up green with everything people plant on it, for judging it in the
// game's own light (the gallery's `?scene=gardens`). A row for each planted piece, eight of it standing where
// eight players might have put it; hedges and verges in runs, round a corner and either side of a gate; a
// lane of homes with their front gardens and the gardens behind them; and the farms that grow things, at
// each of their levels.
import { content } from '@qoti/content';
import {
  footprintSize,
  MAP_SIZE,
  Road,
  Terrain,
  TILE_FP,
  type BuildingView,
  type LayerName,
  type LotView,
  type Rot4,
  type SimEvent,
} from '@qoti/sim';
import { Mirror } from '../state/mirror';

/** The planted pieces, a row each from the north, with how far apart its eight stand. */
const PIECES: readonly (readonly [def: string, step: number])[] = [
  ['apple-tree', 2.2],
  ['cherry-tree', 2.2],
  ['pear-tree', 2.2],
  ['ornamental-tree', 1.6],
  ['topiary', 1.6],
  ['flower-bed', 1.4],
  ['planter', 1.2],
  ['herb-planter', 1.2],
  ['wildflowers', 1.2],
  ['hanging-basket', 1.4],
  ['planter-wall', 1.8],
  ['wildflower-verge', 1.8],
  ['flower-trellis', 1.6],
  ['rose-arch', 1.6],
  ['arbor-seat', 1.6],
  ['garden-gate', 1.8],
  ['flower-cart', 1.8],
  ['cold-frame', 1.8],
  ['pumpkin-pile', 1.6],
  ['scarecrow', 1.6],
  ['reed-bed', 1.6],
];
const ROW_X = 40;
const ROW_Z = 40;
const ROW_STEP = 3;
const EACH = 8;

/** The hedges' green: a run of ten, a square with a gate in it, a run of verge and one of planter wall. */
const HEDGES = { x: 72, z: 44 };
/** The lane of homes, their gardens behind them. */
const LANE = { x: 70, z: 70 };
const HOMES = ['cottage', 'townhouse', 'cottage', 'house', 'cottage', 'cottage', 'townhouse', 'cottage'];
const STYLES = ['timber', 'plaster', 'stone', 'brick'] as const;
/** The farms that grow something, three levels each. */
const FARMS = { x: 70, z: 88 };
const TRADES = ['market-garden', 'orchard', 'grain-farm', 'hives'] as const;

/** Where things stand, for a script to aim at. */
export const GARDEN_PLACES = {
  rows: Object.fromEntries(PIECES.map(([def], i) => [def, { x: ROW_X + 4, z: ROW_Z + i * ROW_STEP + 0.5 }])),
  hedges: { x: HEDGES.x + 6, z: HEDGES.z + 5 },
  lane: { x: LANE.x + 10, z: LANE.z },
  gardens: { x: LANE.x + 10, z: LANE.z - 5 },
  farms: { x: FARMS.x + 14, z: FARMS.z + 6 },
} as const;

const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** The made-up green, in a Mirror of its own (no sim behind it). */
export function gardensValley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  L.terrain.fill(Terrain.grass);
  L.height.fill(3);
  L.fertility.fill(55);
  m.meta.startArea = [2, 2, 4, 4];
  const road = new Uint8Array(MAP_SIZE * MAP_SIZE);
  const occupant = new Int32Array(MAP_SIZE * MAP_SIZE);
  const events: SimEvent[] = [];
  let id = 1;
  const put = (def: string, x: number, z: number, rot = 0): void => {
    if (!content.decorById.has(def)) return;
    events.push({
      e: 'decor.added',
      d: { id: id++, def, fx: Math.round(x * TILE_FP), fz: Math.round(z * TILE_FP), rot, builtBy: 0 },
    });
  };
  PIECES.forEach(([def, step], row) => {
    for (let k = 0; k < EACH; k++) put(def, ROW_X + 0.5 + k * step, ROW_Z + row * ROW_STEP + 0.5);
  });
  const quarter = 16;
  for (let k = 0; k < 10; k++) {
    put('hedge', HEDGES.x + 0.5 + k, HEDGES.z + 0.5);
    put('wildflower-verge', HEDGES.x + 0.5 + k, HEDGES.z - 1.5);
    put('planter-wall', HEDGES.x + 0.5 + k, HEDGES.z - 3.5);
  }
  // Six by four, a gate in the middle of its south side.
  for (let k = 0; k < 6; k++) {
    put('hedge', HEDGES.x + 0.5 + k, HEDGES.z + 3);
    if (k !== 3) put('hedge', HEDGES.x + 0.5 + k, HEDGES.z + 7);
    else put('garden-gate', HEDGES.x + 0.5 + k, HEDGES.z + 7);
  }
  for (let k = 0; k < 4; k++) {
    put('hedge', HEDGES.x, HEDGES.z + 3.5 + k, quarter);
    put('hedge', HEDGES.x + 6, HEDGES.z + 3.5 + k, quarter);
  }
  const build = (
    def: string,
    x: number,
    z: number,
    rot: Rot4,
    more: Partial<BuildingView> = {},
    lot?: { w: number; d: number; style: string; row: number },
  ): void => {
    const d = content.buildingById.get(def);
    if (!d) return;
    const [w, dz] = footprintSize(d, rot);
    const b = id++;
    for (let lz = 0; lz < dz; lz++) for (let lx = 0; lx < w; lx++) occupant[at(x + lx, z + lz)] = b;
    const view: BuildingView = {
      id: b,
      def,
      x,
      z,
      rot,
      builtBy: 0,
      handmade: false,
      stage: 'built',
      foundation: false,
      ...more,
    };
    if (lot) {
      const plot: LotView = {
        id: id++,
        zone: 'homes',
        x,
        z: z + dz - lot.d,
        w: lot.w,
        d: lot.d,
        rot,
        desirability: 1,
        style: lot.style,
        buildingId: b,
        row: lot.row,
        kind: 'plot',
        storeys: 1,
      };
      view.lot = plot.id;
      view.style = lot.style;
      events.push({ e: 'lot.added', l: plot });
    }
    events.push({ e: 'building.added', b: view });
  };
  // The lane: homes with a tile between them, and a garden behind each.
  for (let x = LANE.x - 2; x < LANE.x + 26; x++) road[at(x, LANE.z + 3)] = Road.lane;
  HOMES.forEach((def, i) => {
    const style = STYLES[i % STYLES.length]!;
    const x = LANE.x + i * 3;
    build(def, x, LANE.z + 1, 0, {}, { w: 2, d: 2, style, row: i + 1 });
    events.push({
      e: 'lot.added',
      l: {
        id: id++,
        zone: '',
        x,
        z: LANE.z - 3,
        w: 2,
        d: i % 2 ? 2 : 3,
        rot: 0,
        desirability: 1,
        style,
        buildingId: 0,
        row: i + 1,
        kind: 'garden',
      },
    });
  });
  for (let x = FARMS.x - 2; x < FARMS.x + 32; x++) road[at(x, FARMS.z + 12)] = Road.lane;
  TRADES.forEach((trade, t) => {
    for (const level of [1, 2, 3])
      build('farmstead', FARMS.x + t * 8, FARMS.z + (level - 1) * 4, 0, { trade, level, style: 'timber' });
  });
  const patch = (layer: LayerName, data: Uint8Array | Int32Array) => ({
    layer,
    rect: [0, 0, MAP_SIZE - 1, MAP_SIZE - 1] as [number, number, number, number],
    data,
  });
  m.apply({ t: 0, events, patches: [patch('road', road), patch('occupant', occupant)] });
  return m;
}
