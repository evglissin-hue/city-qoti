// P9I: the gatherings' dressing (docs/build/cycle-p9-people-and-plenty.md, P9I). A gathering's site is
// three by three tiles; `gatheringPieces` lays it out from kits, centered on the origin (the middle
// tile's center) at the villagers' scale (they sit at it). The picnic is two of the cozy kit's
// gingham blankets side by side, grown a little, with a hamper and a jug of lemonade between; the
// tea party is a short table under a long cloth with a teapot, cups on saucers and a three tier cake
// stand, five stools, and a run of the festival's bunting along the back. Each kit keeps to the
// decor budget; the client places the pieces (render/layers/gatherings.ts). The guests' seats are in
// content (`gatherings`), and the stools stand on them.
import { seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import type { Kit, KitBuildOptions } from './types';

const builder = (opts?: KitBuildOptions): ShapeBuilder => new ShapeBuilder(opts?.lod ?? 'high');

/** One kit placed on a gathering's site: tiles from the middle tile's center, a turn, a size. */
export interface GatheringPiece {
  kit: string;
  x: number;
  z: number;
  yaw: number;
  scale: number;
}

/** The tea table's measures (tiles): length, half depth, top, and the stools' seat height. */
export const TEA_TABLE = { len: 1.2, half: 0.14, top: 0.2, seat: 0.12 } as const;

/** Where the tea party's stools stand (the content's seats). */
const STOOLS: readonly (readonly [number, number])[] = [
  [-0.32, -0.3],
  [0.32, 0.3],
  [0.32, -0.3],
  [-0.32, 0.3],
  [0.8, 0],
];

/** The pieces of a gathering's dressing, by content gathering id (none for a kind it does not know). */
export function gatheringPieces(kind: string): GatheringPiece[] {
  if (kind === 'picnic')
    return [
      { kit: 'picnic-blanket', x: -0.5, z: 0, yaw: 0, scale: 1.45 },
      { kit: 'picnic-blanket', x: 0.5, z: 0, yaw: Math.PI, scale: 1.45 },
      { kit: 'picnic-hamper', x: 0, z: 0, yaw: 0, scale: 1 },
    ];
  if (kind === 'tea')
    return [
      { kit: 'tea-table', x: 0, z: 0, yaw: 0, scale: 1 },
      ...STOOLS.map(([x, z]) => ({ kit: 'tea-stool', x, z, yaw: 0, scale: 1 })),
      // The festival's bunting kit runs along x across one tile; three make a run along the back.
      ...[-0.94, 0, 0.94].map((x) => ({ kit: 'bunting', x, z: -1.05, yaw: 0, scale: 1 })),
    ];
  return [];
}

export const picnicHamper: Kit = {
  id: 'picnic-hamper',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 611);
    const s = builder(opts);
    // A big lidded hamper between the blankets, a jug of lemonade and a cake tin.
    s.surface(SURFACE.thatch);
    const wicker = vary(0xc8a064, rnd, 0.2);
    s.rbox(-0.07, 0, -0.2, 0.07, 0.09, -0.08, wicker, 0.012);
    s.rbox(-0.075, 0.09, -0.205, 0.075, 0.105, -0.075, vary(wicker, rnd, 0.1), 0.01);
    beam(s, [-0.04, 0.105, -0.14], [0, 0.15, -0.14], 0.006, wicker);
    beam(s, [0, 0.15, -0.14], [0.04, 0.105, -0.14], 0.006, wicker);
    s.surface(SURFACE.plain);
    s.cylinder(0, 0.06, 0.03, 0.026, 0, 0.09, vary(0xf2e6a0, rnd, 0.1), 8);
    s.cylinder(0, 0.06, 0.02, 0.022, 0.09, 0.1, palette.white, 8);
    s.cylinder(0.02, 0.2, 0.05, 0.05, 0, 0.04, vary(0xc2468a, rnd, 0.2), 10);
    return s.build();
  },
};

export const teaTable: Kit = {
  id: 'tea-table',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 613);
    const s = builder(opts);
    const { len, half, top } = TEA_TABLE;
    const hx = len / 2;
    s.surface(SURFACE.woodGrain);
    s.box(-hx, top - 0.02, -half, hx, top, half, vary(palette.wood, rnd, 0.3));
    for (const x of [-hx + 0.06, hx - 0.06])
      s.box(x - 0.014, 0, -half + 0.02, x + 0.014, top - 0.02, half - 0.02, palette.timber);
    // A long white cloth hanging well down every side, a blue gingham runner down the middle.
    s.surface(SURFACE.cloth);
    const linen = 0xf8f4ea;
    const o = 0.02;
    s.box(-hx - o, top, -half - o, hx + o, top + 0.005, half + o, linen);
    // The drop of the cloth on every side, a face each, out from the table.
    const d = top - 0.09;
    const [ax, bx, az, bz] = [-hx - o, hx + o, -half - o, half + o];
    s.quad([ax, d, az], [bx, d, az], [bx, top, az], [ax, top, az], linen, [0, 0, -1]);
    s.quad([bx, d, bz], [ax, d, bz], [ax, top, bz], [bx, top, bz], linen, [0, 0, 1]);
    s.quad([ax, d, bz], [ax, d, az], [ax, top, az], [ax, top, bz], linen, [-1, 0, 0]);
    s.quad([bx, d, az], [bx, d, bz], [bx, top, bz], [bx, top, az], linen, [1, 0, 0]);
    const check = vary(0x8fb8d9, rnd, 0.15);
    const step = (hx * 1.6) / 6;
    for (let i = 0; i < 6; i += 2) {
      const x0 = -hx * 0.8 + step * i;
      const x1 = x0 + step;
      const h = top + 0.006;
      s.quad([x0, h, -0.04], [x1, h, -0.04], [x1, h, 0.04], [x0, h, 0.04], check, [0, 1, 0]);
    }
    // On the cloth: the teapot, its spout toward the cake stand.
    const y = top + 0.005;
    s.surface(SURFACE.plain);
    const pot = vary(0x7aa0c4, rnd, 0.15);
    s.cylinder(-0.08, 0, 0.034, 0.03, y, y + 0.05, pot, 6);
    s.cylinder(-0.08, 0, 0.03, 0.012, y + 0.05, y + 0.066, pot, 6);
    beam(s, [-0.05, y + 0.025, 0], [-0.02, y + 0.055, 0], 0.007, pot);
    beam(s, [-0.112, y + 0.045, 0], [-0.126, y + 0.02, 0], 0.006, pot);
    // The cake stand: three plates up a gilt rod, a cake on each.
    const icing = [0xf2b8c6, 0xe9707a, 0xf3d35b];
    s.cylinder(0.16, 0, 0.004, 0.004, y, y + 0.15, 0xc9a24a, 4);
    [
      [0.04, 0.06],
      [0.075, 0.042],
      [0.11, 0.03],
    ].forEach(([h, r], i) => {
      s.cylinder(0.16, 0, r!, r!, y + h!, y + h! + 0.004, palette.white, 6);
      s.cylinder(0.16 + r! * 0.4, 0, 0.014, 0.012, y + h! + 0.004, y + h! + 0.02, icing[i]!, 5);
    });
    // A cup at every place, toward its stool.
    for (const [x, z] of STOOLS) {
      const cx = Math.max(-hx + 0.06, Math.min(hx - 0.06, x));
      const cz = z === 0 ? 0 : z < 0 ? -half + 0.045 : half - 0.045;
      s.cylinder(cx, cz, 0.013, 0.017, y, y + 0.026, palette.white, 5);
    }
    return s.build();
  },
};

export const teaStool: Kit = {
  id: 'tea-stool',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 617);
    const s = builder(opts);
    const seat = TEA_TABLE.seat;
    // A round three legged stool, splayed a little.
    s.surface(SURFACE.woodGrain);
    const wood = vary(palette.darkWood, rnd, 0.3);
    s.cylinder(0, 0, 0.06, 0.06, seat - 0.016, seat, wood, 10);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      beam(
        s,
        [Math.cos(a) * 0.035, seat - 0.016, Math.sin(a) * 0.035],
        [Math.cos(a) * 0.05, 0.008, Math.sin(a) * 0.05],
        0.007,
        palette.timber,
      );
    }
    s.surface(SURFACE.plain);
    return s.build();
  },
};
