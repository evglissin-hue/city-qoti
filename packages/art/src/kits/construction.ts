// Construction sites (docs/spec/13-ledger.md, Construction): 0 a staked plot with string lines,
// 1 a stone foundation, 2 a timber frame in scaffolding, 3 the roof going on. Delivered materials
// sit in piles on the site. Each building kit has a massing (outline, wall height, roof) so the
// frame grows into the shape the finished building will have.
import { SURFACE } from '../surface';
import type { BufferGeometry } from 'three';
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { cut, hang, rod, tone, unit } from './handwork';
import {
  fewBricks,
  ginWheel,
  mortarBucket,
  sandHeap,
  scaffoldRound,
  stakeAt,
  timber,
  trestle,
} from './scaffold';
import { cask } from './stores';
import { pileOf } from './goods';
import { groundPatch } from './props';
import { roofPart, type RoofShape } from './roofs';

interface Massing {
  /** Outline inset from the footprint edges: left, back, right, front. */
  inset: [number, number, number, number];
  wallH: number;
  rise: number;
  shape: RoofShape;
  /** Ridge along x (true) or z. */
  alongX: boolean;
  /** Open sites (plots, quarries) never get walls or a roof. */
  open?: boolean;
}

const DEFAULT_MASSING: Massing = {
  inset: [0.22, 0.28, 0.22, 0.3],
  wallH: 0.8,
  rise: 0.6,
  shape: 'gable',
  alongX: true,
};

const MASSING: Record<string, Partial<Massing>> = {
  bakery: { wallH: 0.84, rise: 0.86, shape: 'halfHip' },
  // The village projects (the sign and the beacon stay open: pegs, then the piece itself).
  bandstand: { inset: [0.3, 0.3, 0.3, 0.3], wallH: 1.0, rise: 0.9, shape: 'hip' },
  beacon: { open: true },
  'great-barn': { inset: [0.2, 0.2, 0.2, 0.5], wallH: 1.3, rise: 1.12, shape: 'gambrel' },
  'village-sign': { open: true },
  // The village buildings.
  'brick-kiln': { inset: [0.25, 0.3, 1.2, 1.4], wallH: 1.1, rise: 0.4, shape: 'hip' },
  'cart-shed': { inset: [0.16, 0.16, 0.16, 0.3], wallH: 0.98, rise: 0.94, alongX: false },
  cheesemaker: { inset: [0.22, 0.25, 0.22, 0.36], wallH: 0.82, rise: 0.86, shape: 'hip' },
  'chopping-shed': { inset: [0.16, 0.16, 0.16, 0.9], wallH: 0.6, rise: 0.22, shape: 'lean' },
  'cider-press': { inset: [0.18, 0.18, 0.18, 1.05], wallH: 0.8, rise: 0.8, shape: 'halfHip', alongX: false },
  'clay-pit': { open: true },
  dairy: { inset: [0.2, 0.18, 0.2, 1.8], wallH: 0.66, rise: 0.78 },
  farmstead: { inset: [0.18, 1.6, 1.6, 0.4], wallH: 0.74, rise: 0.56 },
  'herb-garden': { open: true },
  herbalist: { inset: [0.26, 0.3, 0.26, 0.55], wallH: 0.72, rise: 0.96, shape: 'halfHip' },
  orchard: { open: true },
  school: { inset: [0.3, 0.25, 0.3, 1.0], wallH: 1.12, rise: 1.14, alongX: false },
  'sheep-pasture': { open: true },
  shop: { inset: [0.16, 0.22, 0.16, 0.24], wallH: 1.56, rise: 0.88, alongX: false },
  smithy: { inset: [0.2, 0.2, 0.2, 1.05], wallH: 1.0, rise: 0.84, alongX: false },
  spinner: { inset: [0.22, 0.25, 0.22, 0.62], wallH: 0.74, rise: 0.76, shape: 'halfHip' },
  tavern: { inset: [0.2, 0.2, 0.2, 1.0], wallH: 1.5, rise: 1.08, shape: 'halfHip' },
  townhouse: { inset: [0.18, 0.25, 0.18, 0.26], wallH: 1.46, rise: 0.8 },
  'trading-post': { inset: [0.2, 0.2, 0.2, 1.0], wallH: 1.2, rise: 0.94 },
  weaver: { inset: [0.2, 0.2, 0.2, 0.75], wallH: 1.34, rise: 0.92, alongX: false },
  workshop: { inset: [0.2, 0.2, 1.05, 0.85], wallH: 0.86, rise: 0.62, alongX: false },
  'builders-yard': { inset: [0.12, 0.1, 0.12, 2.0], wallH: 0.92, rise: 0.66 },
  cottage: { wallH: 0.78 },
  farmhouse: { wallH: 0.72, rise: 1.02, shape: 'gambrel', alongX: false },
  'fishers-hut': { inset: [0.18, 0.15, 0.45, 1.0], wallH: 0.64, rise: 0.7 },
  'foresters-lodge': { inset: [0.95, 0.15, 0.12, 1.03], wallH: 0.64, rise: 0.62 },
  granary: { inset: [0.75, 0.3, 0.75, 1.2], wallH: 1.3, rise: 1.24, alongX: false },
  house: { wallH: 1.36, rise: 0.85, alongX: false },
  'market-stall': { inset: [0.1, 0.2, 0.1, 0.22], wallH: 0.86, rise: 0.2, shape: 'lean' },
  quarry: { open: true },
  sawpit: { inset: [0.32, 0.45, 0.32, 0.75], wallH: 0.95, rise: 0.7, shape: 'halfHip', alongX: false },
  shed: { inset: [0.14, 0.18, 0.14, 0.18], wallH: 0.62, rise: 0.64, alongX: false },
  storehouse: { inset: [0.42, 0.17, 0.3, 1.2], wallH: 1.3, rise: 0.88 },
  'town-hall': { inset: [0.3, 0.35, 0.3, 0.55], wallH: 1.55, rise: 1.0, shape: 'hip' },
  'vegetable-plot': { open: true },
  well: { inset: [0.2, 0.2, 0.2, 0.2], wallH: 0.6, rise: 0.25 },
  windmill: { inset: [0.3, 0.3, 0.3, 0.3], wallH: 1.9, rise: 0.6, shape: 'hip' },
  // The Watch's towers go up as towers.
  'bell-tower': { inset: [0.2, 0.2, 0.2, 0.2], wallH: 1.9, rise: 0.9, shape: 'hip' },
  'watch-house': { inset: [0.22, 0.25, 0.22, 0.5], wallH: 1.05, rise: 0.86 },
  watchtower: { inset: [0.16, 0.16, 0.16, 0.16], wallH: 2.1, rise: 0.55, shape: 'hip' },
  woodcutter: { inset: [0.3, 0.18, 0.2, 0.9], wallH: 0.66, rise: 0.66 },
  // The Town's buildings (the Lighthouse's site is its tower's foot, scaffolded to the gallery).
  clinic: { inset: [0.28, 0.2, 0.28, 1.15], wallH: 1.65, rise: 0.6, shape: 'hip' },
  glassworks: { inset: [0.14, 0.3, 1.18, 0.5], wallH: 1.06, rise: 0.5 },
  inn: { inset: [0.18, 0.85, 0.18, 0.55], wallH: 2.4, rise: 0.62, shape: 'hip' },
  library: { inset: [0.25, 0.2, 0.25, 1.0], wallH: 1.62, rise: 0.6, shape: 'hip' },
  lighthouse: { inset: [0.42, 0.5, 0.94, 0.86], wallH: 3.0, rise: 0.4, shape: 'hip' },
  'merchant-house': { inset: [0.18, 0.25, 0.18, 0.26], wallH: 2.18, rise: 0.7 },
  'post-office': { inset: [0.16, 0.18, 0.16, 0.6], wallH: 1.58, rise: 0.55, shape: 'hip' },
  'printing-press': { inset: [0.14, 0.22, 0.14, 0.45], wallH: 1.62, rise: 0.4, alongX: false },
  'steam-mill': { inset: [0.8, 0.3, 0.16, 0.55], wallH: 2.35, rise: 0.5, alongX: false },
  theater: { inset: [1.16, 0.18, 0.16, 0.55], wallH: 2.0, rise: 0.5, shape: 'hip' },
};

export interface ConstructionOptions {
  /** The finished building's kit id. */
  kit: string;
  size: [number, number];
  /** 0 staked, 1 foundation, 2 frame, 3 roof. */
  stage: number;
  /** Delivered material levels (0 to 4) by good id. */
  delivered?: Record<string, number>;
  seed?: number;
  /** The level of detail (the far level drops props, poles and small stock by size). */
  lod?: 'high' | 'low';
}

const FRAME = 0xb88a58;
const STRING = 0xf7f4ec;

function frame(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  y1: number,
  rnd: () => number,
): void {
  const wood = vary(FRAME, rnd, 0.5);
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as const)
    timber(s, [x, y0, z], [x, y1, z], 0.035, wood);
  const ring = (y: number, t: number): void => {
    timber(s, [x0, y, z0], [x1, y, z0], t, wood);
    timber(s, [x1, y, z0], [x1, y, z1], t, wood);
    timber(s, [x1, y, z1], [x0, y, z1], t, wood);
    timber(s, [x0, y, z1], [x0, y, z0], t, wood);
  };
  ring(y0 + 0.03, 0.03);
  ring(y1 - 0.03, 0.03);
  // Studs and a brace on each face.
  for (const [a, b] of [
    [
      [x0, z0],
      [x1, z0],
    ],
    [
      [x1, z0],
      [x1, z1],
    ],
    [
      [x1, z1],
      [x0, z1],
    ],
    [
      [x0, z1],
      [x0, z0],
    ],
  ] as [[number, number], [number, number]][]) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / 0.45));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      timber(s, [x, y0, z], [x, y1, z], 0.02, wood);
    }
    timber(
      s,
      [a[0], y0 + 0.05, a[1]],
      [a[0] + (b[0] - a[0]) * 0.35, y1 - 0.05, a[1] + (b[1] - a[1]) * 0.35],
      0.016,
      wood,
    );
  }
}

/** Where delivered materials pile up: along the front of the site, then down the side. */
function materials(
  s: ShapeBuilder,
  w: number,
  d: number,
  delivered: Record<string, number>,
  rnd: () => number,
): void {
  const spots: [number, number][] = [
    [w * 0.25, d - 0.18],
    [w * 0.75, d - 0.18],
    [w - 0.18, d * 0.4],
  ];
  let i = 0;
  for (const good of ['logs', 'firewood', 'planks', 'timber', 'stone', 'brick']) {
    const lv = delivered[good] ?? 0;
    if (lv <= 0) continue;
    const [x, z] = spots[i++ % spots.length]!;
    pileOf(s, good, lv, x, 0, z, rnd);
  }
}

/**
 * Scaffolding round a building while its home upgrade is under way (Settler cottage to
 * Craftsfolk townhouse): poles and planks up past the eaves, a ladder, a rope hoist and bricks
 * waiting on the planks. Drawn on top of the building as it stands.
 */
export function upgradeScaffold(
  kit: string,
  size: [number, number],
  seed = 1,
  lod: 'high' | 'low' = 'high',
): BufferGeometry {
  const m: Massing = { ...DEFAULT_MASSING, ...(MASSING[kit] ?? {}) };
  const [w, d] = size;
  const rnd = seeded(seed * 29 + 3);
  const s = new ShapeBuilder(lod);
  const x0 = m.inset[0];
  const z0 = m.inset[1];
  const x1 = w - m.inset[2];
  const z1 = d - m.inset[3];
  const h = Math.max(1.2, m.wallH + 0.55);
  scaffoldRound(s, { x0, z0, x1, z1, h }, rnd);
  // A wheel and a rope at the corner, a pail and a few bricks waiting on the planks; the sand and the trestle.
  const o = 0.16;
  ginWheel(s, [x1 + o, h + 0.12, z1 + o], [1, 0, 0], h * 0.34, rnd);
  const level = h * 0.55 + 0.034;
  mortarBucket(s, (x0 + x1) / 2 + 0.2, level, z1 + o - 0.02);
  fewBricks(s, x0 + 0.16, level, z1 + o - 0.03, rnd);
  return s.build();
}

/** A construction site for a building kit at a stage. */
export function constructionGeometry(o: ConstructionOptions): BufferGeometry {
  const m: Massing = { ...DEFAULT_MASSING, ...(MASSING[o.kit] ?? {}) };
  const [w, d] = o.size;
  const rnd = seeded((o.seed ?? 1) * 17 + o.stage);
  const s = new ShapeBuilder(o.lod ?? 'high');
  const x0 = m.inset[0];
  const z0 = m.inset[1];
  const x1 = w - m.inset[2];
  const z1 = d - m.inset[3];
  const stage = Math.max(0, Math.min(3, Math.round(o.stage)));
  groundPatch(s, 0.05, 0.05, w - 0.05, d - 0.05, 0xd0b58c, rnd);
  if (stage === 0 || m.open) {
    // Stakes at the corners with string lines between, a few pegs and the plan on a board.
    const flag = palette.accentRed;
    for (const [x, z] of [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ] as const)
      stakeAt(s, x, z, flag, rnd);
    for (const [a, b] of [
      [
        [x0, z0],
        [x1, z0],
      ],
      [
        [x1, z0],
        [x1, z1],
      ],
      [
        [x1, z1],
        [x0, z1],
      ],
      [
        [x0, z1],
        [x0, z0],
      ],
    ] as [[number, number], [number, number]][])
      s.levels(
        () => rod(s, hang([a[0], 0.15, a[1]], [b[0], 0.15, b[1]], 0.012, 4), 0.0032, STRING, { sides: 3 }),
        () => beam(s, [a[0], 0.14, a[1]], [b[0], 0.14, b[1]], 0.004, STRING),
      );
    const bx = x0 + 0.25;
    const bz = z1 + 0.15;
    // The plan, pinned to a board that leans back: walls in blue, and one line rubbed out and drawn again.
    s.levels(
      () => {
        s.surface(SURFACE.woodGrain);
        for (const k of [-1, 1])
          rod(
            s,
            [
              [bx + k * 0.07, 0, bz + 0.03],
              [bx + k * 0.06, 0.4, bz - 0.012],
            ],
            0.0095,
            FRAME,
            { sides: 5, caps: true },
          );
        rod(
          s,
          [
            [bx, 0, bz - 0.1],
            [bx, 0.33, bz - 0.01],
          ],
          0.008,
          FRAME,
          { sides: 5 },
        );
        const up = unit([0, 1, -0.1]);
        cut(
          s,
          [
            [-0.125, -0.085],
            [0.125, -0.085],
            [0.125, 0.085],
            [-0.125, 0.085],
          ],
          [bx, 0.32, bz + 0.009],
          [1, 0, 0],
          up,
          0.014,
          palette.timber,
          { edge: tone(palette.timber, 0.3) },
        );
        s.surface(SURFACE.plain);
        const on = (u: number, v: number, lift = 0): V3 => [
          bx + u,
          0.32 + v * up[1],
          bz + 0.0168 + v * up[2] + lift,
        ];
        const sheet = (u0: number, v0: number, u1: number, v1: number, hex: number, lift: number): void =>
          void s.quad(
            on(u0, v0, lift),
            on(u1, v0, lift),
            on(u1, v1, lift),
            on(u0, v1, lift),
            hex,
            [0, 0.1, 1],
          );
        sheet(-0.104, -0.068, 0.104, 0.07, palette.paper, 0);
        const w = 0.0026;
        for (const [u0, v0, u1, v1] of [
          [-0.08, -0.045, 0.034, -0.045],
          [-0.08, 0.045, 0.034, 0.045],
          [-0.08, -0.045, -0.08, 0.045],
          [0.034, -0.045, 0.034, 0.045],
          [-0.02, -0.045, -0.02, 0.012],
        ] as const)
          sheet(
            Math.min(u0, u1) - w,
            Math.min(v0, v1) - w,
            Math.max(u0, u1) + w,
            Math.max(v0, v1) + w,
            palette.navy,
            0.0008,
          );
        for (const [v, l] of [
          [0.034, 0.036],
          [0.018, 0.028],
          [0.002, 0.034],
        ] as const)
          sheet(0.052, v - 0.0024, 0.052 + l, v + 0.0024, 0x8d8791, 0.0008);
        for (const u of [-0.098, 0.098])
          for (const v of [-0.062, 0.064])
            sheet(u - 0.004, v - 0.004, u + 0.004, v + 0.004, palette.accentRed, 0.0014);
      },
      () => {
        beam(s, [bx, 0, bz], [bx, 0.34, bz], 0.012, FRAME);
        s.box(bx - 0.12, 0.24, bz + 0.012, bx + 0.12, 0.4, bz + 0.024, palette.paper);
      },
    );
    if (m.open && stage >= 1) {
      // Open sites: the ground broken and the first rows or cuts laid out.
      for (let i = 0; i < stage + 1; i++) {
        const z = z0 + 0.2 + i * ((z1 - z0 - 0.4) / Math.max(1, stage));
        s.rbox(x0 + 0.1, 0, z - 0.1, x1 - 0.1, 0.05, z + 0.1, vary(palette.soil, rnd, 0.5), 0.03);
      }
    }
    materials(s, w, d, o.delivered ?? {}, rnd);
    return s.build();
  }
  // Stage 1 on: the foundation, with the last course still going in. Stone, timber and plaster
  // with their surfaces: a site was mostly plain faces, and its half-built walls a pale plain box,
  // which close up read as a stand-in rather than work in progress.
  const fh = 0.12;
  s.surface(SURFACE.stone);
  s.rbox(x0 - 0.05, 0, z0 - 0.05, x1 + 0.05, fh * 0.6, z1 + 0.05, vary(palette.foundation, rnd, 0.5), 0.02);
  const n = Math.max(4, Math.round(((x1 - x0) * 2 + (z1 - z0) * 2) / 0.22));
  const per = stage === 1 ? Math.floor(n * 0.6) : n;
  // Far off, the course of stones is one band round the foundation.
  s.levels(
    () => course(s, x0, z0, x1, z1, fh, n, per, rnd),
    () => s.box(x0 - 0.09, fh * 0.6, z0 - 0.07, x1 + 0.09, fh, z1 + 0.07, palette.stone),
  );
  s.surface(SURFACE.plain);
  if (stage === 1) {
    // A half cask of lime, the sand it is let down with, and a trestle with a plank half through.
    cask(s, [x1 + 0.2, 0, z1 + 0.05], 0.09, 0.1, vary(palette.wood, rnd, 0.5), rnd, {
      staves: 9,
      hoops: 2,
      open: 0xeee8dc,
    });
    sandHeap(s, (x0 + x1) / 2 + 0.12, z1 + 0.1, 0.15, rnd);
    trestle(s, (x0 + x1) / 2 - 0.1, (z0 + z1) / 2, 0.5 + rnd(), rnd);
    materials(s, w, d, o.delivered ?? {}, rnd);
    return s.build();
  }
  const top = fh + m.wallH;
  s.surface(SURFACE.woodGrain);
  frame(s, x0, z0, x1, z1, fh, top, rnd);
  scaffoldRound(s, { x0, z0, x1, z1, h: top }, rnd);
  ginWheel(s, [x1 + 0.16, top + 0.12, z1 + 0.16], [1, 0, 0], top * 0.34, rnd);
  mortarBucket(s, (x0 + x1) / 2 + 0.2, top * 0.55 + 0.034, z1 + 0.14);
  fewBricks(s, x0 + 0.18, top * 0.55 + 0.034, z1 + 0.12, rnd);
  s.surface(SURFACE.plain);
  if (stage >= 3) {
    // Walls going up to about half, rafters over the frame, and one slope already covered. The
    // walls are rubble stone (the plaster goes on last), their top course ragged.
    s.surface(SURFACE.stone);
    s.box(
      x0 + 0.01,
      fh,
      z0 + 0.01,
      x1 - 0.01,
      fh + m.wallH * 0.45,
      z1 - 0.01,
      vary(palette.foundation, rnd, 0.5),
    );
    s.surface(SURFACE.woodGrain);
    const ridge = top + m.rise;
    const along = m.alongX;
    const a0 = along ? x0 - 0.06 : z0 - 0.06;
    const a1 = along ? x1 + 0.06 : z1 + 0.06;
    const c0 = along ? z0 - 0.15 : x0 - 0.15;
    const c1 = along ? z1 + 0.15 : x1 + 0.15;
    const cm = m.shape === 'lean' ? c0 : (c0 + c1) / 2;
    const P = (a: number, y: number, c: number): V3 => (along ? [a, y, c] : [c, y, a]);
    const rafters = Math.max(3, Math.round((a1 - a0) / 0.3));
    for (let i = 0; i <= rafters; i++) {
      const a = a0 + ((a1 - a0) * i) / rafters;
      timber(s, P(a, top - 0.03, c1), P(a, ridge, cm), 0.018, vary(FRAME, rnd, 0.4));
      if (m.shape !== 'lean') timber(s, P(a, top - 0.03, c0), P(a, ridge, cm), 0.018, vary(FRAME, rnd, 0.4));
    }
    timber(s, P(a0, ridge, cm), P(a1, ridge, cm), 0.025, FRAME);
    s.surface(SURFACE.plain);
    roofPart(s, {
      shape: 'lean',
      material: 'tile',
      x0: along ? a0 : cm,
      z0: along ? cm : a0,
      x1: along ? a1 : c1,
      z1: along ? c1 : a1,
      y0: top - 0.02,
      y1: ridge + 0.01,
      color: vary(palette.roofTerracotta, rnd, 0.5),
      trim: palette.timber,
      ridgeAlongX: along,
      rnd,
    });
  }
  materials(s, w, d, o.delivered ?? {}, rnd);
  return s.build();
}

/** The foundation's top course of stones, laid round the outline (all of it, or `per` of `n`). */
function course(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  fh: number,
  n: number,
  per: number,
  rnd: () => number,
): void {
  for (let i = 0; i < per; i++) {
    const t = i / n;
    const perim = (x1 - x0) * 2 + (z1 - z0) * 2;
    let p = t * perim;
    let x: number;
    let z: number;
    if (p < x1 - x0) [x, z] = [x0 + p, z0];
    else if ((p -= x1 - x0) < z1 - z0) [x, z] = [x1, z0 + p];
    else if ((p -= z1 - z0) < x1 - x0) [x, z] = [x1 - p, z1];
    else [x, z] = [x0, z1 - (p - (x1 - x0))];
    s.rbox(x - 0.09, fh * 0.6, z - 0.07, x + 0.09, fh, z + 0.07, vary(palette.stone, rnd, 1.4), 0.012);
  }
}
