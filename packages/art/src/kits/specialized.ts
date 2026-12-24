// The specialized buildings the zones-first economy keeps (docs/build/cycle-r1e-trade-art.md,
// "The four new kits"): the Brickworks, the Granary and the Market Square (the Forester's Lodge is
// `forester` in workplaces.ts). Each has one signature mass outside `s.detail` so the far level
// reads (the bottle kiln and its smoke, the granary's tall body on its stones, six colored
// canopies); the small things are near-only. Runtime piles follow `stock:<good>`, `out:<good>` and
// `in:<good>` levels 0 to 4.
import { SURFACE } from '../surface';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import type { ShapeBuilder } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { shell, signBoard, windowRow, windowStyle, type Built } from './buildings';
import { crateOf, GOOD_COLORS, pileOf } from './goods';
import { bar, block, lathe, rod, sheet, tone } from './handwork';
import { faceBox, facePoint, faceQuad, kitBuilder, outwardOf, windowPart, type Face } from './parts';
import {
  bunting,
  cartWheel,
  cupola,
  dial,
  grainBin,
  hayHood,
  hoist,
  paintOf,
  plankDoors,
  spire,
} from './landmark';
import { gallery } from './massing';
import { cup } from './laid';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';
import { barrel, groundPatch } from './props';
import { gableEnds, roofPart, type RoofSpec } from './roofs';
import { awning, counter, stallPost, tray } from './stalls';
import { cask } from './stores';
import { customOf, level, roofColor, streams } from './style';
import type { KitAnchors, KitBuildOptions } from './types';
import { postAndRail } from './details';
import { levelOf } from './business';
import { leanTo } from './levelPieces';
import { bottleKiln, pugMill, spade, villageKit, wheelbarrow } from './village';

const CLAY = GOOD_COLORS.clay;
const CLAY_DARK = GOOD_COLORS.clayDark;

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

/** A small lantern stood on something at a point, lit at night; returns the flame's position. */
function lamp(s: ShapeBuilder, x: number, y: number, z: number): V3 {
  smallLantern(s, flameBox(x - 0.026, y + 0.008, z - 0.026, x + 0.026, y + 0.072, z + 0.026), palette.metal);
  return [x, y + 0.035, z];
}

// --- Brickworks ---------------------------------------------------------------------------------

/** A pallet of fired red bricks stacked in courses, the courses crossed. */
function brickStack(s: ShapeBuilder, x: number, z: number, rows: number, rnd: () => number): void {
  s.levels(
    () => {
      s.box(x - 0.19, 0, z - 0.14, x + 0.19, 0.03, z + 0.14, vary(palette.wood, rnd, 0.5));
      for (let r = 0; r < rows; r++) {
        const y = 0.03 + r * 0.052;
        const along = r % 2 === 0;
        const hx = along ? 0.17 : 0.12;
        const hz = along ? 0.1 : 0.13;
        s.box(x - hx, y, z - hz, x + hx, y + 0.05, z + hz, vary(palette.brick, rnd, 0.5));
        s.box(
          x - hx - 0.004,
          y + 0.044,
          z - hz - 0.004,
          x + hx + 0.004,
          y + 0.05,
          z + hz + 0.004,
          GOOD_COLORS.brickDark,
        );
      }
    },
    () => s.box(x - 0.17, 0, z - 0.13, x + 0.17, 0.03 + rows * 0.052, z + 0.13, palette.brick),
  );
}

/** A low drying hack: posts under a narrow roof sheltering rows of grey-green unfired bricks. */
function dryingHack(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  c: ReturnType<typeof customOf>,
  rnd: () => number,
  tiers = 1,
): void {
  // A big hack (tiers above 1) stands taller, with more rows of bricks under its roof.
  const h = 0.4 + (tiers - 1) * 0.22;
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x0, z1],
    [x1, z1],
  ] as const)
    if (tiers > 1) s.box(x - 0.025, 0, z - 0.025, x + 0.025, h, z + 0.025, palette.timber);
    else beam(s, [x, 0, z], [x, h, z], 0.018, palette.timber);
  roofPart(s, {
    shape: 'gable',
    material: c.roofMaterial ?? 'shingle',
    x0: x0 - 0.1,
    z0: z0 - 0.1,
    x1: x1 + 0.1,
    z1: z1 + 0.1,
    y0: h - 0.02,
    y1: h + 0.18,
    color: vary(roofColor(c, c.roofMaterial ?? 'shingle', 0x8a6a4e), rnd, 0.5),
    trim: palette.timber,
    ridgeAlongX: true,
    rnd,
  });
  const racks = (): void => {
    for (let tier = 0; tier < tiers; tier++)
      for (const z of [z0 + 0.14, z1 - 0.14]) {
        const y = 0.1 + tier * 0.22;
        s.box(x0 + 0.04, y, z - 0.07, x1 - 0.04, y + 0.015, z + 0.07, vary(palette.wood, rnd, 0.5));
        const n = Math.floor((x1 - x0 - 0.1) / 0.085);
        for (let i = 0; i < n; i++) {
          const x = x0 + 0.08 + i * 0.085;
          for (let l = 0; l < 2; l++)
            s.box(
              x - 0.03,
              y + 0.015 + l * 0.04,
              z - 0.055,
              x + 0.03,
              y + 0.05 + l * 0.04,
              z + 0.055,
              vary(0x9aa078, rnd, 0.6),
            );
        }
      }
  };
  if (tiers > 1)
    // The far level shows the tiers as one block of grey-green bricks under the roof.
    s.levels(racks, () => s.box(x0 + 0.04, 0.1, z0 + 0.07, x1 - 0.04, h - 0.04, z1 - 0.07, 0x9aa078));
  else s.detail(racks);
}

function brickworks(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const { rnd } = streams(opts, 61);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.08, 0.08, w - 0.08, d - 0.08, vary(0xa89276, rnd, 0.4), rnd);
  // The kiln: the tallest mass, in the back left corner, smoking.
  const kx = 0.85;
  const kz = 0.9;
  s.levels(
    () => anchors.smoke!.push(bottleKiln(s, kx, kz, rnd, anchors.lights!)),
    () => {
      // Far off: the same bottle on eight sides, its sooty mouth and the glow of its fire.
      const sides = 8;
      const at = (k: number, r: number, y: number): V3 => {
        const a = (k / sides) * Math.PI * 2;
        return [kx + Math.cos(a) * r, y, kz + Math.sin(a) * r];
      };
      const profile = [
        [0.65, 0],
        [0.63, 0.32],
        [0.5, 0.8],
        [0.275, 1.22],
        [0.19, 1.46],
        [0.185, 1.8],
      ] as const;
      s.surface(SURFACE.brick);
      for (let i = 0; i + 1 < profile.length; i++) {
        const [r0, y0] = profile[i]!;
        const [r1, y1] = profile[i + 1]!;
        for (let k = 0; k < sides; k++) {
          const m = ((k + 0.5) / sides) * Math.PI * 2;
          s.quad(at(k, r0, y0), at(k + 1, r0, y0), at(k + 1, r1, y1), at(k, r1, y1), palette.brick, [
            Math.cos(m),
            0.3,
            Math.sin(m),
          ]);
        }
      }
      s.surface(SURFACE.plain);
      s.quad(at(0, 0.2, 1.81), at(2, 0.2, 1.81), at(4, 0.2, 1.81), at(6, 0.2, 1.81), 0x4a3b38, [0, 1, 0]);
      s.glow(2);
      faceQuad(s, { dir: 'z+', plane: kz + 0.63 }, kx - 0.11, 0.02, kx + 0.11, 0.24, 0, 0xffa04a);
      s.glow(0);
    },
  );
  // The clay pit, dug into the back right corner: ochre banks with turf on top and a wet floor.
  const px0 = 1.75;
  const pz0 = 0.15;
  const px1 = w - 0.15;
  const pz1 = 1.05;
  s.rbox(px0 + 0.25, 0, pz0 + 0.25, px1 - 0.25, 0.014, pz1, vary(0x9a5532, rnd, 0.4), 0.05);
  s.blob((px0 + px1) / 2, 0.016, (pz0 + pz1) / 2 + 0.1, 0.3, 0.006, 0.17, 0x6f8f8a, 0);
  const bank = (x0: number, z0: number, x1: number, z1: number, h: number): void => {
    s.rbox(x0, 0, z0, x1, h, z1, vary(CLAY, rnd, 0.5), 0.03);
    s.rbox(x0 - 0.01, h - 0.035, z0 - 0.01, x1 + 0.01, h + 0.02, z1 + 0.01, vary(0x7f8a4a, rnd, 0.6), 0.02);
    s.box(x0 - 0.004, 0.03, z0 - 0.004, x1 + 0.004, 0.07, z1 + 0.004, vary(CLAY_DARK, rnd, 0.4));
  };
  bank(px0, pz0, px1, pz0 + 0.3, 0.42);
  bank(px0, pz0 + 0.3, px0 + 0.26, pz1, 0.3);
  bank(px1 - 0.26, pz0 + 0.3, px1, pz1 - 0.15, 0.24);
  // Drying hacks: one by the pit, one in front of the kiln.
  dryingHack(s, px0 + 0.05, 1.5, px1 - 0.05, 2.05, c, rnd);
  dryingHack(s, 0.25, 2.3, 1.2, 2.85, c, rnd);
  // Level 2: a big tall hack beside them, three tiers of bricks under one roof; level 3 a second.
  if (lv >= 2) dryingHack(s, 1.35, 2.3, 2.1, 2.9, c, streams(opts, 161).rnd, 3);
  if (lv >= 3) dryingHack(s, 0.25, 1.65, 1.25, 2.1, c, streams(opts, 261).rnd, 3);
  // Fired bricks stacked at the front by the output, more of them as it fills.
  const outLv = Math.max(0, Math.min(4, level(opts, 'out:brick') + level(opts, 'out:bricks')));
  const spots: [number, number][] = [
    [2.62, 2.7],
    [2.2, 2.7],
    [2.62, 2.35],
    [2.2, 2.35],
  ];
  const stacks = Math.min(4, 1 + outLv);
  for (let i = 0; i < stacks; i++) brickStack(s, spots[i]![0], spots[i]![1], 4 + (i % 3), rnd);
  s.detail(() => {
    pugMill(s, 1.8, 1.25, rnd, CLAY_DARK);
    if (lv < 2) wheelbarrow(s, 1.5, 2.3, CLAY, rnd);
    spade(s, px0 + 0.4, pz1 - 0.1, 0.06);
    // Kiln wood, stacked by the firing mouth.
    if (lv < 3) pileOf(s, 'firewood', Math.max(1, level(opts, 'in:firewood')), 0.55, 0, 1.85, rnd);
    // Spade marks in the fresh cut of the back bank.
    for (let i = 0; i < 5; i++) {
      const x = px0 + 0.1 + i * 0.2;
      s.box(x - 0.025, 0.2, pz0 + 0.3, x + 0.025, 0.34, pz0 + 0.335, vary(CLAY_DARK, rnd, 0.6));
    }
  });
  if (c.sign) signBoard(s, { dir: 'z+', plane: 2.95 }, 1.5, 0.42, 0.4, 0.02, anchors);
  return { s, anchors };
}

// --- Granary ------------------------------------------------------------------------------------

/** A mushroom-shaped staddle stone: a stem under a wide flat cap. */
function staddle(s: ShapeBuilder, x: number, z: number, h: number, rnd: () => number): void {
  s.cylinder(x, z, 0.09, 0.065, 0, h - 0.07, vary(palette.stone, rnd, 0.6), 8);
  s.cylinder(x, z, 0.16, 0.12, h - 0.07, h, vary(palette.stone, rnd, 0.4), 8);
}

/** Sacks in a little pyramid, one to four high. */
function sacks(s: ShapeBuilder, x: number, y: number, z: number, lv: number, rnd: () => number): void {
  const at: [number, number, number][] = [
    [-0.075, 0, 0],
    [0.075, 0, 0],
    [0, 0.1, 0],
    [0, 0.0, 0.14],
    [0.0, 0.1, 0.14],
  ];
  for (let i = 0; i < Math.min(5, 1 + lv); i++) {
    const [dx, dy, dz] = at[i]!;
    s.blob(x + dx, y + 0.055 + dy, z + dz, 0.075, 0.06, 0.07, vary(GOOD_COLORS.sack, rnd, 0.5), 1);
    s.blob(x + dx, y + 0.115 + dy, z + dz, 0.022, 0.02, 0.022, GOOD_COLORS.sackTie, 0);
  }
}

const LIFT = 0.36;

/**
 * Slatted grain walls: boards set a finger apart between the posts, so the wind blows through and the
 * mice, on their side of the staddle stones, can only smell it. Near only, over the boarded wall.
 */
function slats(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  hex: number,
  posts: number,
  rnd: () => number,
): void {
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    faceQuad(s, f, u0, y0, u1, y1, 0.021, 0x3d3128);
    const n = Math.max(3, Math.round((y1 - y0) / 0.082));
    for (let i = 0; i < n; i++) {
      const y = y0 + ((y1 - y0) * i) / n;
      const h = (y1 - y0) / n;
      const tone = vary(hex, rnd, 1.1);
      s.quad(
        facePoint(f, u0, y + h * 0.1, 0.052),
        facePoint(f, u1, y + h * 0.1, 0.052),
        facePoint(f, u1, y + h * 0.82, 0.026),
        facePoint(f, u0, y + h * 0.82, 0.026),
        tone,
        [outwardOf(f)[0], 0.5, outwardOf(f)[2]],
      );
    }
    for (let i = 0; i <= posts; i++) {
      const u = u0 + ((u1 - u0) * i) / posts;
      faceBox(s, f, u - 0.028, y0 - 0.02, 0.01, u + 0.028, y1 + 0.02, 0.066, palette.timber, true);
    }
    s.surface(SURFACE.plain);
  });
}

/**
 * The granary: a tall slatted store standing on mushroom stones, a hoist under the hood of its gable, a
 * vent on the ridge, and woven bins with hats of thatch waiting in the yard for the harvest.
 */
function granary(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, 2];
  const { rnd } = streams(opts, 62);
  const c = customOf(opts);
  const lv = levelOf(opts);
  // A taller body from level 2.
  const rise = lv >= 2 ? 0.6 : 0;
  const { s, anchors } = start(opts);
  const x0 = 0.75;
  const x1 = w - 0.75;
  const z0 = 0.3;
  const z1 = 1.8;
  const doorU = ex + 0.5;
  const material = c.roofMaterial ?? 'shingle';
  const roofHex = roofColor(c, material, paintOf(opts, 62, [0x9aa070, 0x938b80, 0xb07f62]));
  const boards = c.wall ?? vary(0xc39c6c, rnd, 0.4);
  const paint = c.accent ?? vary(paintOf(opts, 162, [0xa8604a, 0x4f7a70, 0x5f7a9a, 0xbf9440]), rnd, 0.4);
  // The body is drawn at ground level, then lifted onto its stones below.
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.04,
    wallH: 1.2 + rise,
    wall: 'weatherboard',
    wallColor: boards,
    trim: palette.timber,
    roof: {
      shape: 'gable',
      material,
      color: vary(roofHex, rnd, 0.4),
      rise: lv >= 3 ? 1.6 : lv >= 2 ? 1.45 : 1.24,
      overhang: 0.2,
      ridgeAlongX: false,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const half = (sh.roof.x1 - sh.roof.x0) / 2;
  const fall = (sh.roof.y1 - sh.roof.y0) / half;
  // The heavy sill it all stands on.
  s.surface(SURFACE.timber);
  s.box(x0 - 0.06, -0.03, z0 - 0.06, x1 + 0.06, 0.07, z1 + 0.06, vary(palette.timber, rnd, 0.4));
  s.surface(SURFACE.plain);
  plankDoors(s, front, doorU, 0.48, 0.6, { paint, frame: palette.timber, o: 0.02 }, rnd);
  // The hoist loft: an upper hatch under the gable, its beam running out beneath the hood.
  const hatch = 0.92 + rise;
  plankDoorsUp(s, front, doorU, 0.32, hatch, hatch + 0.36, paint, rnd);
  hayHood(s, front, doorU, sh.ridge, fall, 0.3, 0.72, vary(roofHex, rnd, 0.5), palette.timber, material);
  const hook = hoist(s, front, doorU, sh.ridge - 0.17, 0.33, sh.ridge - 0.17 - 0.72, palette.timber);
  s.blob(hook[0], hook[1] - 0.05, hook[2], 0.07, 0.065, 0.06, GOOD_COLORS.sack, 1);
  // Slatted sides over a boarded foot, a small window high in each.
  const sideTop = 0.04 + 1.2 + rise - 0.1;
  for (const f of [{ dir: 'x+', plane: x1 } as Face, { dir: 'x-', plane: x0 } as Face])
    slats(s, f, z0 + 0.06, z1 - 0.06, 0.3, sideTop, boards, 3, rnd);
  slats(s, front, x0 + 0.05, doorU - 0.32, 0.3, 0.86 + rise, boards, 1, rnd);
  slats(s, front, doorU + 0.32, x1 - 0.05, 0.3, 0.86 + rise, boards, 1, rnd);
  const style = windowStyle(c, paint, { box: false, shutters: true });
  windowRow(
    s,
    { dir: 'z-', plane: z0 },
    x0,
    x1,
    0.8,
    style,
    rnd,
    anchors.lights!,
    [],
    0.9,
    [0.14, 0.18],
    0.02,
  );
  if (lv >= 2) {
    const sr = streams(opts, 162).rnd;
    windowRow(
      s,
      { dir: 'z-', plane: z0 },
      x0,
      x1,
      1.45,
      style,
      sr,
      anchors.lights!,
      [],
      0.9,
      [0.14, 0.18],
      0.02,
    );
  }
  const tip = cupola(
    s,
    (x0 + x1) / 2,
    (z0 + z1) / 2 - 0.22,
    sh.ridge - 0.13,
    0.14,
    0.27,
    mixHex(boards, 0xfff4e0, 0.35),
    vary(roofHex, rnd, 0.4),
    material,
    rnd,
  );
  s.nearOnly(() => {
    s.surface(SURFACE.wroughtIron);
    beam(
      s,
      [tip[0] - 0.1, tip[1] + 0.13, tip[2]],
      [tip[0] + 0.1, tip[1] + 0.13, tip[2]],
      0.006,
      palette.metal,
    );
    s.surface(SURFACE.plain);
  });
  // The loading platform, its steps and a hand rail, all above ground level once lifted.
  // A plank deck on posts, with its boards' edge in shadow, so it reads light from above.
  const deck = vary(palette.wood, rnd, 0.5);
  s.surface(SURFACE.timber);
  s.rbox(x0 + 0.05, -0.005, z1, x1 + 0.1, 0.04, z1 + 0.5, deck, 0.01);
  s.box(x0 + 0.05, -0.05, z1 + 0.48, x1 + 0.1, -0.005, z1 + 0.5, palette.darkWood);
  for (const x of [x0 + 0.09, (x0 + x1) / 2, x1 + 0.06])
    s.box(x - 0.025, -LIFT, z1 + 0.44, x + 0.025, -0.005, z1 + 0.49, palette.timber);
  s.detail(() => {
    for (let k = 1; k < 7; k++) {
      const x = x0 + 0.05 + ((x1 + 0.05 - x0) * k) / 7;
      s.box(x - 0.003, 0.04, z1 + 0.01, x + 0.003, 0.042, z1 + 0.49, palette.darkWood);
    }
    // A rail along the platform, either side of the steps.
    for (const [a, b] of [
      [x0 + 0.07, doorU - 0.24],
      [doorU + 0.24, x1 + 0.08],
    ] as const) {
      for (const x of [a, b]) s.box(x - 0.014, 0.04, z1 + 0.45, x + 0.014, 0.26, z1 + 0.48, palette.timber);
      beam(s, [a, 0.25, z1 + 0.465], [b, 0.25, z1 + 0.465], 0.013, palette.timber);
      beam(s, [a, 0.15, z1 + 0.465], [b, 0.15, z1 + 0.465], 0.009, palette.timber);
    }
  });
  for (const [i, h] of [
    [0, -0.12],
    [1, -0.24],
  ] as const)
    s.rbox(
      doorU - 0.22,
      -LIFT,
      z1 + 0.5 + i * 0.15,
      doorU + 0.22,
      h,
      z1 + 0.65 + i * 0.15,
      vary(palette.wood, rnd, 0.5),
      0.01,
    );
  s.surface(SURFACE.plain);
  s.detail(() => {
    // The stock: sacks of grain by the door and crates of the rest along the platform.
    const lv = (g: string): number => Math.max(0, Math.min(4, level(opts, `stock:${g}`)));
    const grain = Math.max(lv('grain'), 1);
    sacks(s, x0 + 0.2, 0.04, z1 + 0.14, grain, rnd);
    const slots: [string, number, number][] = [
      ['vegetables', x0 + 0.46, z1 + 0.14],
      ['fruit', x1 - 0.42, z1 + 0.14],
      ['cheese', x1 - 0.14, z1 + 0.14],
      ['fish', x0 + 0.3, z1 + 0.36],
      ['bread', x1 - 0.3, z1 + 0.36],
    ];
    for (const [g, x, z] of slots) {
      const n = lv(g);
      if (n > 0) crateOf(s, g, x, 0.04, z, rnd);
      if (n > 2) crateOf(s, g, x, 0.16, z, rnd);
    }
    barrel(s, x0 + 0.12, 0.04, z1 + 0.36, rnd, 0.9);
    barrel(s, x1 + 0.0, 0.04, z1 + 0.36, rnd, 0.9);
    // A lantern by the door.
    anchors.lights!.push(lamp(s, doorU + 0.34, 0.74, z1 + 0.06));
  });
  s.translate(0, LIFT, 0);
  for (const l of anchors.lights!) l[1] += LIFT;
  groundPatch(s, 0.08, 0.08, w - 0.08, d - 0.08, vary(0xc2ab80, rnd, 0.4), rnd);
  // Staddle stones under the corners and the middle of each long side.
  s.levels(
    () => {
      for (const x of [x0 + 0.1, x1 - 0.1])
        for (const z of [z0 + 0.1, (z0 + z1) / 2, z1 - 0.1]) staddle(s, x, z, LIFT - 0.02, rnd);
    },
    // Far off: a dark gap and four stone stubs read as a body standing on stones.
    () => {
      s.surface(SURFACE.stone);
      for (const x of [x0 + 0.1, x1 - 0.1])
        for (const z of [z0 + 0.1, z1 - 0.1])
          s.box(x - 0.1, 0, z - 0.1, x + 0.1, LIFT, z + 0.1, palette.stone);
      s.surface(SURFACE.plain);
    },
  );
  // Woven bins either side, until the wings of level 3 want their ground.
  if (lv < 3) {
    grainBin(s, 0.38, 0.95, 0.21, 0.62, rnd);
    grainBin(s, w - 0.36, 0.62, 0.19, 0.5, rnd);
    grainBin(s, w - 0.38, 1.24, 0.22, 0.66, rnd);
  }
  s.detail(() => {
    // Mid-span stones and a yard fence either side.
    staddle(s, (x0 + x1) / 2, z0 + 0.1, LIFT - 0.02, rnd);
    postAndRail(s, [0.12, 0.3], [0.12, d - 0.2], rnd);
    postAndRail(s, [w - 0.12, 0.3], [w - 0.12, d - 0.2], rnd);
    sacks(s, 0.5, 0, 2.55, 2, rnd);
    cartWheel(s, x1 + 0.13, 0.17, 1.62, 0.17, true, vary(palette.darkWood, rnd, 0.5));
  });
  if (lv >= 3) {
    // Level 3: a side wing, a lean-to with its own roof, sacks stacked inside.
    const lr = streams(opts, 262).rnd;
    leanTo(
      s,
      {
        x0: x1 + 0.04,
        z0: 0.35,
        x1: w - 0.08,
        z1: 1.75,
        lo: 0.95,
        hi: 1.5,
        high: 'x-',
        material,
        color: vary(roofHex, lr, 0.4),
        wall: vary(boards, lr, 0.4),
      },
      lr,
    );
    // A second wing on the other side, so the level 3 granary spreads wider than it stands.
    leanTo(
      s,
      {
        x0: 0.08,
        z0: 0.35,
        x1: x0 - 0.04,
        z1: 1.75,
        lo: 0.95,
        hi: 1.5,
        high: 'x+',
        material,
        color: vary(roofHex, lr, 0.4),
        wall: vary(boards, lr, 0.4),
      },
      lr,
    );
    s.detail(() => {
      sacks(s, x1 + 0.3, 0, 0.7, 3, lr);
      sacks(s, x1 + 0.3, 0, 1.2, 4, lr);
      grainBin(s, 0.4, 2.3, 0.2, 0.55, lr);
    });
  }
  if (c.sign) signBoard(s, { dir: 'z+', plane: 2.9 }, 1.5, 0.4, 0.4, 0.02, anchors);
  return { s, anchors };
}

/** A loft hatch: a pair of little doors in a frame, from `y0` up to `y1` on a face. */
function plankDoorsUp(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  y0: number,
  y1: number,
  paint: number,
  rnd: () => number,
): void {
  s.surface(SURFACE.timber);
  faceBox(s, f, u - w / 2 - 0.04, y0 - 0.03, 0.004, u + w / 2 + 0.04, y1 + 0.04, 0.034, palette.timber);
  s.nearOnly(() => {
    for (const side of [-1, 1]) {
      const [a, b] = side < 0 ? [u - w / 2, u - 0.004] : [u + 0.004, u + w / 2];
      faceQuad(s, f, a, y0, b, y1, 0.038, vary(paint, rnd, 0.8));
      for (const t of [0.2, 0.74])
        faceQuad(
          s,
          f,
          a + 0.01,
          y0 + (y1 - y0) * t,
          b - 0.01,
          y0 + (y1 - y0) * t + 0.026,
          0.042,
          mixHex(paint, 0xfff4e0, 0.22),
        );
    }
  });
  s.surface(SURFACE.plain);
}

// --- Market Square ------------------------------------------------------------------------------

const CANOPY = [0xc4553f, 0xe0a63a, 0xd9803a, 0xc86a8a, 0x8a9a4a, 0x9a5a7a];
const STALL_STOCK = ['bread', 'vegetables', 'cheese', 'cloth', 'candles', 'cider'] as const;

/** What a stall sets out on its counter at (x, z); `n` pieces, 2 to 6. */
function stallGoods(
  s: ShapeBuilder,
  kind: string,
  x: number,
  y: number,
  z: number,
  n: number,
  rnd: () => number,
): void {
  switch (kind) {
    case 'cloth':
      // Bolts end on, a length pulled off the first of them to show the weave.
      s.surface(SURFACE.cloth);
      for (let i = 0; i < Math.min(5, n + 1); i++) {
        const hex = vary([0xb85a4a, 0x4f6f9a, 0xe0b45c, 0x8fa37a, 0x9f8fc4][i]!, rnd, 0.6);
        const px = x - 0.21 + (i % 4) * 0.095 + (i > 3 ? 0.14 : 0);
        const py = y + 0.036 + (i > 3 ? 0.062 : 0);
        rod(
          s,
          [
            [px, py, z - 0.1],
            [px, py, z + 0.1],
          ],
          0.036,
          hex,
          { sides: 8 },
        );
        for (const k of [-1, 1]) {
          rod(
            s,
            [
              [px, py, z + k * 0.099],
              [px, py, z + k * 0.1],
            ],
            0.036,
            tone(hex, -0.14),
            { sides: 8, caps: true },
          );
          rod(
            s,
            [
              [px, py, z + k * 0.1],
              [px, py, z + k * 0.102],
            ],
            0.02,
            tone(hex, 0.26),
            { sides: 8, caps: true },
          );
          rod(
            s,
            [
              [px, py, z + k * 0.1],
              [px, py, z + k * 0.11],
            ],
            0.009,
            0xd2b182,
            { sides: 6, caps: true },
          );
        }
      }
      sheet(
        s,
        3,
        6,
        (u, v) => [
          x - 0.245 + u * 0.07,
          y + 0.012 + 0.058 * Math.max(0, 0.3 - v) - Math.max(0, v - 0.55) * 0.2,
          z + 0.06 + Math.min(v, 0.62) * 0.13 + Math.sin(u * 7 + v * 3) * 0.003,
        ],
        () => 0xc9685a,
      );
      s.surface(SURFACE.plain);
      break;
    case 'candles': {
      // Dips hung by their wicks from a rail, and a few stood up in a block.
      s.surface(SURFACE.woodGrain);
      for (const k of [-1, 1])
        rod(
          s,
          [
            [x + k * 0.2, y, z - 0.03],
            [x + k * 0.2, y + 0.19, z - 0.03],
          ],
          0.0085,
          palette.wood,
          { sides: 5, caps: true },
        );
      rod(
        s,
        [
          [x - 0.215, y + 0.18, z - 0.03],
          [x + 0.215, y + 0.18, z - 0.03],
        ],
        0.0075,
        palette.wood,
        { sides: 5, caps: true },
      );
      s.surface(SURFACE.plain);
      for (let i = 0; i < 6 + n; i++) {
        const px = x - 0.175 + (i * 0.35) / (5 + n);
        const wax = vary(i % 4 === 2 ? 0xd98f86 : 0xf3ecdc, rnd, 0.5);
        const long = 0.085 + rnd() * 0.02;
        lathe(
          s,
          [
            [0, y + 0.172 - long, wax],
            [0.0125, y + 0.176 - long, tone(wax, -0.05)],
            [0.0085, y + 0.158, tone(wax, 0.1)],
            [0, y + 0.168, wax],
          ],
          6,
          { x: px, z: z - 0.03 },
        );
      }
      block(s, [x, y + 0.016, z + 0.07], [0.13, 0.016, 0.026], palette.wood, rnd, {
        soft: 0.005,
        wear: 0.36,
      });
      for (let i = 0; i < 4; i++) {
        const px = x - 0.09 + i * 0.06;
        lathe(
          s,
          [
            [0.0145, y + 0.03, 0xeadfc0],
            [0.0135, y + 0.075 + (i % 3) * 0.02, 0xf6efdc],
            [0, y + 0.08 + (i % 3) * 0.02, 0xfaf5e8],
          ],
          7,
          { x: px, z: z + 0.07 },
        );
      }
      break;
    }
    case 'cider': {
      // A little keg on its cradle with a tap in it, and mugs to try it from.
      const wood = vary(palette.wood, rnd, 0.8);
      cask(s, [x - 0.1, y + 0.078, z - 0.09], 0.066, 0.2, wood, rnd, {
        axis: [0, 0, 1],
        staves: 9,
        hoops: 2,
      });
      s.surface(SURFACE.woodGrain);
      for (const dz of [-0.05, 0.07])
        bar(s, [x - 0.17, y + 0.014, z + dz], [x - 0.03, y + 0.014, z + dz], palette.darkWood, {
          w: 0.024,
          h: 0.028,
          soft: 0.3,
        });
      s.surface(SURFACE.zinc);
      rod(
        s,
        [
          [x - 0.1, y + 0.05, z + 0.108],
          [x - 0.1, y + 0.05, z + 0.135],
          [x - 0.1, y + 0.034, z + 0.139],
        ],
        0.0062,
        0xc8963e,
        { sides: 5 },
      );
      s.surface(SURFACE.plain);
      for (let i = 0; i < Math.min(5, n + 1); i++)
        cup(
          s,
          x + 0.02 + (i % 3) * 0.062,
          y + 0.001,
          z - 0.03 + Math.floor(i / 3) * 0.066,
          [0xc9a678, 0xb98d5c, 0xd8c2a0][i % 3]!,
          i * 1.3,
          0xd9a24a,
        );
      break;
    }
    default:
      // Everything else is heaped in withy trays, more of it the more there is.
      tray(s, kind, x - 0.155, y, z, n - 2, rnd, 1.14);
      tray(s, kind, x + 0.15, y, z + 0.005, n - 1, rnd, 1.14);
  }
}

function marketSquare(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const { rnd } = streams(opts, 63);
  const { s, anchors } = start(opts);
  // The paved square with a kerb round it and a ring of lighter stone about the cross. Setts
  // and stone with their surfaces (it was all plain, a pale slab close up).
  s.surface(SURFACE.cobble);
  s.rbox(0.06, 0, 0.06, w - 0.06, 0.03, d - 0.06, vary(0xb4a994, rnd, 0.3), 0.02);
  s.surface(SURFACE.stone);
  s.detail(() => {
    for (const x of [0.06, w - 0.1]) s.box(x, 0.03, 0.06, x + 0.04, 0.05, d - 0.06, 0xcfc6b2);
    for (const z of [0.06, d - 0.1]) s.box(0.06, 0.03, z, w - 0.06, 0.05, z + 0.04, 0xcfc6b2);
    for (let i = 1; i < 6; i++) {
      s.box(0.1 + i * ((w - 0.2) / 6), 0.03, 0.1, 0.11 + i * ((w - 0.2) / 6), 0.034, d - 0.1, 0x9a907c);
      s.box(0.1, 0.03, 0.1 + i * ((d - 0.2) / 6), w - 0.1, 0.034, 0.11 + i * ((d - 0.2) / 6), 0x9a907c);
    }
  });
  const cx = w / 2;
  const cz = 1.12;
  // Far off, the Market Hall's roof hides the cross and the stalls under it.
  const hidden = opts?.params?.hall === true && s.low;
  // The market cross: three worn steps, a tapered shaft, a carved head under its own little roof, and
  // flowers left on the steps by whoever had some over.
  const crossTop = 1.18;
  if (!hidden) {
    s.cylinder(cx, cz, 0.29, 0.27, 0.03, 0.1, 0xcfc6b2, 8);
    s.cylinder(cx, cz, 0.21, 0.19, 0.1, 0.17, 0xbdb4a0, 8);
    s.cylinder(cx, cz, 0.13, 0.12, 0.17, 0.24, 0xcfc6b2, 8);
    s.essential(() => s.cylinder(cx, cz, 0.055, 0.036, 0.24, 0.84, 0xd6cdb8, 6));
    s.essential(() => s.cylinder(cx, cz, 0.045, 0.085, 0.82, 0.88, 0xbdb4a0, 6));
    s.box(cx - 0.055, 0.88, cz - 0.055, cx + 0.055, 1, cz + 0.055, 0xd6cdb8);
    s.surface(SURFACE.slate);
    s.essential(() => s.cylinder(cx, cz, 0.1, 0, 1, crossTop, 0x7a8a8c, 6));
    s.nearOnly(() => {
      const own = seeded((opts?.seed ?? 1) * 3671 + 63);
      // (Under the hall's roof nobody would see them.)
      const posies = opts?.params?.hall === true ? 0 : 7;
      for (let k = 0; k < posies; k++) {
        const a = (k / 7) * 6.283 + own() * 0.5;
        const r = k % 2 ? 0.235 : 0.16;
        const y = k % 2 ? 0.1 : 0.17;
        const [px, pz] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
        s.surface(SURFACE.leaf);
        s.blob(px, y + 0.02, pz, 0.035, 0.026, 0.035, vary(palette.leaf, own, 1), 0);
        s.surface(SURFACE.flowers);
        s.blob(px, y + 0.045, pz, 0.026, 0.018, 0.026, [0xe07a4a, 0xf4ecdd, 0xd85f6a, 0x9a82c4][k % 4]!, 0);
      }
    });
    // Flags from the cross to the lamp posts and the back stalls, whenever there is no roof over them.
    if (opts?.params?.hall !== true) {
      const hues = [palette.accentRed, palette.white, palette.mustard, palette.teal];
      for (const [bx, by, bz, n] of [
        [0.18, 0.74, d - 0.2, 9],
        [w - 0.18, 0.74, d - 0.2, 9],
        [0.18, 0.84, 0.1, 7],
        [w - 0.18, 0.84, 0.1, 7],
      ] as const)
        bunting(s, [cx, crossTop - 0.03, cz], [bx, by, bz], n, 0.16, hues);
    }
  }
  s.surface(SURFACE.plain);
  // Six stalls in two rows of three, all open toward the entrance.
  const cols = [0.58, 1.5, 2.42];
  const rows = [0.15, 1.6];
  let i = 0;
  for (const sz of hidden ? [] : rows) {
    for (const sx of cols) {
      const colorHex = CANOPY[i]!;
      const kind = STALL_STOCK[i]!;
      const a = sx - 0.4;
      const b = sx + 0.4;
      const zb = sz;
      const zf = sz + 0.55;
      const stripe = vary(colorHex, rnd, 0.3);
      // Posts, tall at the back so the canopy slopes toward the customers.
      for (const [x, z, h] of [
        [a, zb, 0.83],
        [b, zb, 0.83],
        [a, zf, 0.63],
        [b, zf, 0.63],
      ] as const)
        s.detail(() => stallPost(s, x, z, 0.03, h, palette.timber, 0.042));
      // The counter and its cloth; the canopy in stripes with a scalloped edge.
      counter(
        s,
        {
          x0: a + 0.03,
          x1: b - 0.03,
          z0: zf - 0.27,
          z1: zf - 0.012,
          y0: 0.03,
          y1: 0.313,
          cloth: vary(colorHex, rnd, 0.4),
        },
        rnd,
      );
      awning(s, {
        x0: a - 0.07,
        x1: b + 0.07,
        zb: zb - 0.1,
        yb: 0.84,
        zf: zf + 0.14,
        yf: 0.62,
        colors: [stripe, 0xf1e8d4],
        stripes: 6,
        drop: 0.066,
      });
      const lv = Math.max(0, Math.min(4, level(opts, `stock:${kind}`)));
      s.detail(() => stallGoods(s, kind, sx, 0.315, zf - 0.14, 2 + lv, rnd));
      i++;
    }
  }
  // Odette Fenwick's finale (R1D's `market-hall` unlock) roofs the square into the Market Hall:
  // a timber hall on posts over the six stalls, a clock turret everybody argues about and her
  // balcony over the entrance. Same footprint; the buildings layer passes `hall`.
  if (opts?.params?.hall === true) marketHall(s, w, d, rnd, anchors);
  s.detail(() => {
    // Crates and barrels at the edges, and two lamp posts at the front corners.
    crateOf(s, 'vegetables', 0.35, 0.03, 2.55, rnd);
    crateOf(s, 'fruit', 0.55, 0.03, 2.62, rnd);
    barrel(s, w - 0.35, 0.03, 2.6, rnd, 0.9);
    for (const x of [0.18, w - 0.18]) {
      beam(s, [x, 0.03, d - 0.2], [x, 0.7, d - 0.2], 0.018, palette.timber);
      anchors.lights!.push(lamp(s, x, 0.7, d - 0.2));
    }
  });
  return { s, anchors };
}

/**
 * The Market Hall over the square: oak posts and curved braces on stone pads, a steep tiled roof kicked
 * out at the eaves, a framed gable over the balcony, and a clock turret under a copper spire whose four
 * faces have never once agreed.
 */
function marketHall(s: ShapeBuilder, w: number, d: number, rnd: () => number, anchors: KitAnchors): void {
  const eave = 1.36;
  const oak = vary(0x6b4a30, rnd, 0.3);
  const own = seeded(Math.floor(rnd() * 1e6) + 7);
  const xs = [0.12, w / 2, w - 0.12];
  const zs = [0.12, d / 2, d - 0.12];
  const cx = w / 2;
  const cz = d / 2;
  s.surface(SURFACE.timber);
  // Oak posts on stone pads round the edge, open between so the stalls show beneath.
  for (const x of xs)
    for (const z of zs) {
      if (x === w / 2 && z === d / 2) continue;
      if (x === w / 2 && z === d - 0.12) continue;
      s.box(x - 0.05, 0.03, z - 0.05, x + 0.05, eave, z + 0.05, oak);
      s.detail(() => {
        s.surface(SURFACE.stone);
        s.box(x - 0.08, 0.03, z - 0.08, x + 0.08, 0.12, z + 0.08, 0xbdb4a0);
        s.surface(SURFACE.timber);
      });
    }
  // Tie beams along each side, a little below the eave.
  for (const z of [0.12, d - 0.12]) s.box(0.07, eave - 0.12, z - 0.04, w - 0.07, eave, z + 0.04, oak);
  for (const x of [0.12, w - 0.12]) s.box(x - 0.04, eave - 0.12, 0.07, x + 0.04, eave, d - 0.07, oak);
  // Braces cut from crooked boughs, a pair to every bay, so each side reads as a row of arches.
  s.nearOnly(() => {
    const brace = (x: number, z: number, dx: number, dz: number): void => {
      // The street side's are bent; the others, seen from behind the stalls, are straight.
      if (z < d / 2 || dx === 0) {
        beam(s, [x, eave - 0.44, z], [x + dx * 0.86, eave - 0.11, z + dz * 0.86], 0.024, oak);
        return;
      }
      beam(s, [x, eave - 0.46, z], [x + dx * 0.34, eave - 0.24, z + dz * 0.34], 0.022, oak);
      beam(s, [x + dx * 0.34, eave - 0.24, z + dz * 0.34], [x + dx, eave - 0.11, z + dz], 0.022, oak);
    };
    const reach = 0.4;
    for (const z of [0.12, d - 0.12]) {
      brace(0.12, z, reach, 0);
      brace(w - 0.12, z, -reach, 0);
    }
    brace(w / 2, 0.12, reach, 0);
    brace(w / 2, 0.12, -reach, 0);
    for (const x of [0.12, w - 0.12]) {
      brace(x, 0.12, 0, reach);
      brace(x, d - 0.12, 0, -reach);
      brace(x, d / 2, 0, reach);
      brace(x, d / 2, 0, -reach);
    }
  });
  s.surface(SURFACE.plain);
  const tile = vary(0xb0603a, rnd, 0.3);
  const ridge = eave + 1.18;
  const plaster = vary(palette.plasterCream, own, 0.3);
  const big: RoofSpec = {
    shape: 'halfHip',
    material: 'tile',
    x0: -0.04,
    z0: -0.04,
    x1: w + 0.04,
    z1: d + 0.04,
    y0: eave,
    y1: ridge,
    color: tile,
    trim: oak,
    ridgeAlongX: true,
    rnd,
  };
  roofPart(s, big);
  // Its two ends are framed and plastered: a tie, a collar and a row of studs between them.
  s.surface(SURFACE.plaster);
  gableEnds(s, big, 0.1, 0.1, w - 0.1, d - 0.1, eave, plaster);
  s.surface(SURFACE.timber);
  s.nearOnly(() => {
    for (const f of [
      { dir: 'x-', plane: 0.1 },
      { dir: 'x+', plane: w - 0.1 },
    ] as const) {
      const rise = (u: number): number => (ridge - eave) * (1 - Math.abs(u - d / 2) / (d / 2 + 0.04)) * 0.94;
      for (const k of [-1, 0, 1]) {
        const u = d / 2 + k * 0.52;
        faceBox(s, f, u - 0.026, eave, 0, u + 0.026, eave + Math.min(0.56, rise(u) - 0.04), 0.02, oak, true);
      }
      faceBox(s, f, d / 2 - 0.68, eave + 0.52, 0, d / 2 + 0.68, eave + 0.58, 0.026, oak, true);
    }
  });
  // The gable over the entrance: framed, plastered and lit, where the market's clerk keeps the weights.
  const gz = d - 0.02;
  const gw = 0.44;
  const plate = eave + 0.34;
  const peak = plate + 0.5;
  const gable: Face = { dir: 'z+', plane: gz };
  s.surface(SURFACE.plaster);
  faceQuad(s, gable, cx - gw, eave - 0.02, cx + gw, plate, 0, plaster);
  s.tri([cx - gw, plate, gz], [cx + gw, plate, gz], [cx, peak - 0.06, gz], plaster, [0, 0, 1]);
  for (const side of [-1, 1])
    s.quad(
      [cx + side * gw, eave - 0.02, gz],
      [cx + side * gw, plate, gz],
      [cx + side * gw, plate, gz - 0.62],
      [cx + side * gw, eave - 0.02, gz - 0.3],
      plaster,
      [side, 0, 0],
    );
  s.surface(SURFACE.timber);
  s.nearOnly(() => {
    for (const side of [-1, 1]) {
      const [a, b] = [cx + side * (gw - 0.02), cx + side * 0.17];
      faceBox(s, gable, a - 0.022, eave - 0.02, 0, a + 0.022, plate, 0.02, oak, true);
      faceBox(s, gable, b - 0.018, eave - 0.02, 0, b + 0.018, plate, 0.018, oak, true);
      beam(
        s,
        [cx + side * 0.2, eave + 0.04, gz + 0.008],
        [cx + side * (gw - 0.05), plate - 0.03, gz + 0.008],
        0.013,
        oak,
      );
    }
    faceBox(s, gable, cx - gw - 0.02, plate - 0.022, 0, cx + gw + 0.02, plate + 0.022, 0.026, oak, true);
    faceBox(s, gable, cx - gw - 0.03, eave - 0.05, 0, cx + gw + 0.03, eave + 0.01, 0.034, oak, true);
    beam(s, [cx, plate, gz + 0.008], [cx, peak - 0.09, gz + 0.008], 0.014, oak);
  });
  s.surface(SURFACE.plain);
  windowPart(
    s,
    gable,
    cx,
    eave + 0.18,
    0.26,
    0.22,
    { frame: palette.white, shutter: null, box: false, flowers: [] },
    own,
    anchors.lights,
    0.01,
  );
  roofPart(s, {
    shape: 'gable',
    material: 'tile',
    x0: cx - gw - 0.1,
    z0: cz + 0.2,
    x1: cx + gw + 0.1,
    z1: gz + 0.08,
    y0: plate - 0.05,
    y1: peak,
    color: tile,
    trim: oak,
    ridgeAlongX: false,
    rnd: own,
    sag: 0,
    flush: 'k',
  });
  // The clock turret on the ridge.
  const tr = 0.21;
  const ty = ridge - 0.2;
  const top = ty + 0.6;
  s.surface(SURFACE.plaster);
  s.box(cx - tr, ty, cz - tr, cx + tr, top, cz + tr, plaster, 'b');
  s.surface(SURFACE.timber);
  s.nearOnly(() => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        s.box(
          cx + sx * tr - 0.028,
          ty,
          cz + sz * tr - 0.028,
          cx + sx * tr + 0.028,
          top,
          cz + sz * tr + 0.028,
          oak,
          'tb',
        );
    s.box(cx - tr - 0.045, top - 0.035, cz - tr - 0.045, cx + tr + 0.045, top + 0.02, cz + tr + 0.045, oak);
  });
  s.surface(SURFACE.plain);
  const hours = [3.05, 9.42, 12.2, 6.6];
  (
    [
      { dir: 'z+', plane: cz + tr },
      { dir: 'z-', plane: cz - tr },
      { dir: 'x+', plane: cx + tr },
      { dir: 'x-', plane: cx - tr },
    ] as const
  ).forEach((f, i) => dial(s, f, f.dir[0] === 'z' ? cx : cz, top - 0.22, 0.135, 0, hours[i]!));
  spire(s, cx, cz, top + 0.02, tr + 0.08, 0.72, 8, 0x74a08f, 'slate', own);
  // Odette's balcony over the entrance, for announcements, hung with flowers, on two posts.
  const by = 0.95;
  s.surface(SURFACE.timber);
  for (const x of [cx - 0.4, cx + 0.4]) beam(s, [x, 0.03, d - 0.06], [x, eave - 0.02, d - 0.06], 0.026, oak);
  s.box(cx - 0.42, by - 0.04, d - 0.32, cx + 0.42, by, d - 0.05, oak);
  s.surface(SURFACE.plain);
  gallery(
    s,
    { dir: 'z+', plane: d - 0.06 },
    cx - 0.42,
    cx + 0.42,
    by,
    0.13,
    oak,
    [0xe07a4a, 0xf4ecdd, 0xd85f6a],
    own,
  );
  anchors.lights!.push(lamp(s, cx, eave - 0.2, d - 0.04));
}

export const brickworksKit = villageKit('brickworks', [3, 3], [1, 2], brickworks);
export const granaryKit = villageKit('granary', [3, 3], [1, 2], granary);
export const marketSquareKit = villageKit('market-square', [3, 3], [1, 2], marketSquare);
