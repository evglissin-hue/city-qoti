// The specialized buildings the zones-first economy keeps (docs/build/cycle-r1e-trade-art.md,
// "The four new kits"): the Brickworks, the Granary and the Market Square (the Forester's Lodge is
// `forester` in workplaces.ts). Each has one signature mass outside `s.detail` so the far level
// reads (the bottle kiln and its smoke, the granary's tall body on its stones, six colored
// canopies); the small things are near-only. Runtime piles follow `stock:<good>`, `out:<good>` and
// `in:<good>` levels 0 to 4.
import { SURFACE } from '../surface';
import { mixHex, vary, type V3 } from '../geometry';
import type { ShapeBuilder } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { shell, signBoard, windowRow, windowStyle, type Built } from './buildings';
import { cheeseWheel, crateOf, GOOD_COLORS, pileOf } from './goods';
import { faceBox, facePoint, faceQuad, kitBuilder, outwardOf, type Face } from './parts';
import { cartWheel, cupola, grainBin, hayHood, hoist, plankDoors } from './landmark';
import { barrel, groundPatch } from './props';
import { roofPart } from './roofs';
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

/** A tiny lit lamp (a glowing pane in a frame) at a point; returns the flame position. */
function lamp(s: ShapeBuilder, x: number, y: number, z: number): V3 {
  s.box(x - 0.035, y - 0.02, z - 0.035, x + 0.035, y, z + 0.035, palette.metal);
  s.glow(2);
  s.box(x - 0.028, y, z - 0.028, x + 0.028, y + 0.07, z + 0.028, palette.lantern);
  s.glow(0);
  s.box(x - 0.04, y + 0.07, z - 0.04, x + 0.04, y + 0.085, z + 0.04, palette.metal);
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
      // Far off: the bottle as four plain rings, still the tallest thing on the lot.
      for (const [r0, r1, y0, y1] of [
        [0.62, 0.5, 0, 0.8],
        [0.5, 0.32, 0.8, 1.15],
        [0.32, 0.19, 1.15, 1.38],
        [0.19, 0.16, 1.38, 1.8],
      ] as const)
        s.cylinder(kx, kz, r0, r1, y0, y1, palette.brick, 8);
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
  const roofHex = roofColor(c, material, 0x9aa070);
  const boards = c.wall ?? vary(0xc39c6c, rnd, 0.4);
  const paint = c.accent ?? vary(0xa8604a, rnd, 0.4);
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
    case 'bread':
      s.cylinder(x, z, 0.14, 0.16, y, y + 0.04, 0xa8794a, 8);
      for (let i = 0; i < n + 2; i++) {
        const a = i * 2.1;
        const r = i === 0 ? 0 : 0.07;
        s.blob(
          x + Math.cos(a) * r,
          y + 0.06,
          z + Math.sin(a) * r * 0.7,
          0.05,
          0.028,
          0.032,
          vary(GOOD_COLORS.bread, rnd, 0.6),
          1,
        );
      }
      break;
    case 'vegetables':
      for (let i = 0; i < n + 2; i++) {
        const hex = [GOOD_COLORS.cabbage, GOOD_COLORS.carrot, GOOD_COLORS.beet][i % 3]!;
        s.blob(
          x - 0.17 + (i % 4) * 0.115,
          y + 0.035,
          z + (i > 3 ? 0.07 : -0.05),
          0.05,
          0.04,
          0.05,
          vary(hex, rnd, 0.5),
          1,
        );
      }
      break;
    case 'cheese':
      for (let i = 0; i < Math.min(3, 1 + (n >> 1)); i++)
        cheeseWheel(s, x - 0.1 + i * 0.1, y + i * 0.01, z, 0.075, rnd);
      cheeseWheel(s, x - 0.02, y + 0.07, z, 0.06, rnd);
      break;
    case 'cloth':
      for (let i = 0; i < Math.min(4, n); i++) {
        const hex = [0xb85a4a, 0x4f6f9a, 0xd6c49a, 0x8fa37a][i]!;
        s.rbox(
          x - 0.2 + i * 0.1,
          y,
          z - 0.07,
          x - 0.11 + i * 0.1,
          y + 0.05 + (i % 2) * 0.05,
          z + 0.07,
          vary(hex, rnd, 0.5),
          0.01,
        );
      }
      break;
    case 'candles':
      for (let i = 0; i < n + 2; i++) {
        const cx = x - 0.18 + i * 0.07;
        s.cylinder(cx, z + ((i % 2) - 0.5) * 0.08, 0.016, 0.016, y, y + 0.11 + (i % 3) * 0.02, 0xf1e6c8, 5);
      }
      break;
    default:
      // Cider in a little keg, honey in jars.
      s.cylinder(x - 0.13, z, 0.07, 0.07, y, y + 0.12, vary(palette.wood, rnd, 0.5), 8);
      for (let i = 0; i < Math.min(4, n); i++)
        s.cylinder(x + 0.0 + i * 0.07, z + (i % 2) * 0.05 - 0.03, 0.025, 0.025, y, y + 0.06, 0xe0a63a, 6);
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
  // The market cross: three steps, a tall shaft and a cross-piece.
  if (!hidden) {
    s.cylinder(cx, cz, 0.27, 0.25, 0.03, 0.1, 0xcfc6b2, 8);
    s.cylinder(cx, cz, 0.2, 0.18, 0.1, 0.17, 0xbdb4a0, 8);
    s.cylinder(cx, cz, 0.13, 0.12, 0.17, 0.24, 0xcfc6b2, 8);
    s.box(cx - 0.045, 0.24, cz - 0.045, cx + 0.045, 0.78, cz + 0.045, 0xd6cdb8);
    s.box(cx - 0.13, 0.62, cz - 0.03, cx + 0.13, 0.68, cz + 0.03, 0xd6cdb8);
    s.box(cx - 0.06, 0.78, cz - 0.06, cx + 0.06, 0.84, cz + 0.06, 0xbdb4a0);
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
        [a, zb, 0.8],
        [b, zb, 0.8],
        [a, zf, 0.6],
        [b, zf, 0.6],
      ] as const)
        s.detail(() => beam(s, [x, 0.03, z], [x, h, z], 0.022, palette.timber));
      // The counter and its cloth.
      s.detail(() => {
        s.rbox(a + 0.03, 0.03, zf - 0.26, b - 0.03, 0.3, zf - 0.02, vary(palette.wood, rnd, 0.5), 0.012);
        s.box(a + 0.02, 0.18, zf - 0.02, b - 0.02, 0.3, zf + 0.004, vary(colorHex, rnd, 0.4));
        s.surface(SURFACE.cloth);
        s.box(a + 0.01, 0.3, zf - 0.28, b - 0.01, 0.315, zf, palette.white);
        s.surface(SURFACE.plain);
      });
      // Far off: the stall is a block under its canopy.
      if (s.low) s.box(a + 0.03, 0.03, zf - 0.26, b - 0.03, 0.55, zf - 0.02, 0x8a6a4a, 'tb');
      // The canopy in stripes with a scalloped fringe.
      const n = 4;
      for (let k = 0; k < n; k++) {
        const xa = a - 0.07 + ((b - a + 0.14) * k) / n;
        const xb = a - 0.07 + ((b - a + 0.14) * (k + 1)) / n;
        const hex = k % 2 === 0 ? stripe : 0xf1e8d4;
        panel(
          s,
          [xa, 0.84, zb - 0.1],
          [xb, 0.84, zb - 0.1],
          [xb, 0.62, zf + 0.14],
          [xa, 0.62, zf + 0.14],
          hex,
          vary(hex, rnd, 1.5),
        );
        s.nearOnly(() =>
          s.tri(
            [xa, 0.62, zf + 0.14],
            [xb, 0.62, zf + 0.14],
            [(xa + xb) / 2, 0.55, zf + 0.15],
            hex,
            [0, 0, 1],
          ),
        );
      }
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

/** The Market Hall over the square: posts and tie beams, a hipped roof, a clock turret, a balcony. */
function marketHall(s: ShapeBuilder, w: number, d: number, rnd: () => number, anchors: KitAnchors): void {
  const eave = 1.36;
  const oak = vary(0x6b4a30, rnd, 0.3);
  const xs = [0.12, w / 2, w - 0.12];
  const zs = [0.12, d / 2, d - 0.12];
  // Oak posts on stone pads round the edge, open between so the stalls show beneath.
  for (const x of xs)
    for (const z of zs) {
      if (x === w / 2 && z === d / 2) continue;
      if (x === w / 2 && z === d - 0.12) continue;
      s.box(x - 0.05, 0.03, z - 0.05, x + 0.05, eave, z + 0.05, oak);
      s.detail(() => s.box(x - 0.08, 0.03, z - 0.08, x + 0.08, 0.1, z + 0.08, 0xbdb4a0));
    }
  // Tie beams along each side, a little below the eave.
  for (const z of [0.12, d - 0.12]) s.box(0.07, eave - 0.12, z - 0.04, w - 0.07, eave, z + 0.04, oak);
  for (const x of [0.12, w - 0.12]) s.box(x - 0.04, eave - 0.12, 0.07, x + 0.04, eave, d - 0.07, oak);
  s.detail(() => {
    // Braces at the corners and a curved arch over the entrance.
    for (const x of [0.12, w - 0.12])
      for (const z of [0.12, d - 0.12]) {
        const ix = x < w / 2 ? 0.35 : -0.35;
        const iz = z < d / 2 ? 0.35 : -0.35;
        beam(s, [x, eave - 0.45, z], [x + ix, eave - 0.1, z], 0.02, oak);
        beam(s, [x, eave - 0.45, z], [x, eave - 0.1, z + iz], 0.02, oak);
      }
  });
  roofPart(s, {
    shape: 'hip',
    material: 'tile',
    x0: -0.04,
    z0: -0.04,
    x1: w + 0.04,
    z1: d + 0.04,
    y0: eave,
    y1: eave + 0.95,
    color: vary(0xa4552f, rnd, 0.3),
    trim: oak,
    ridgeAlongX: true,
    rnd,
  });
  // The clock turret on the ridge: a white box with a face on each side, a lead cap and a vane.
  const cx = w / 2;
  const cz = d / 2;
  const ty = eave + 0.8;
  s.box(cx - 0.2, ty, cz - 0.2, cx + 0.2, ty + 0.42, cz + 0.2, 0xf1e8d4);
  s.cylinder(cx, cz, 0.3, 0, ty + 0.42, ty + 0.72, 0x5d6b6e, 8);
  for (const [nx, nz] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const) {
    const fx = cx + nx * 0.205;
    const fz = cz + nz * 0.205;
    const r = 0.13;
    const y = ty + 0.22;
    if (nx === 0) s.box(fx - r, y - r, fz - 0.005, fx + r, y + r, fz + 0.005, palette.white);
    else s.box(fx - 0.005, y - r, fz - r, fx + 0.005, y + r, fz + r, palette.white);
    s.detail(() => {
      const ink = palette.ink;
      if (nx === 0) {
        s.box(fx - 0.008, y, fz - 0.012 * -nz, fx + 0.008, y + 0.09, fz + 0.012 * nz, ink);
        s.box(fx, y - 0.008, fz - 0.012 * -nz, fx + 0.07, y + 0.008, fz + 0.012 * nz, ink);
      } else {
        s.box(fx - 0.012 * -nx, y, fz - 0.008, fx + 0.012 * nx, y + 0.09, fz + 0.008, ink);
        s.box(fx - 0.012 * -nx, y - 0.008, fz, fx + 0.012 * nx, y + 0.008, fz + 0.07, ink);
      }
    });
  }
  s.detail(() => beam(s, [cx, ty + 0.72, cz], [cx, ty + 0.92, cz], 0.012, palette.metal));
  // Odette's balcony over the entrance, for announcements, with a rail and a little lantern.
  const by = 0.95;
  s.box(cx - 0.42, by - 0.04, d - 0.32, cx + 0.42, by, d + 0.06, oak);
  s.detail(() => {
    for (let k = 0; k <= 8; k++) {
      const x = cx - 0.4 + k * 0.1;
      s.box(x - 0.008, by, d + 0.03, x + 0.008, by + 0.2, d + 0.05, oak);
    }
    s.box(cx - 0.42, by + 0.2, d + 0.025, cx + 0.42, by + 0.23, d + 0.06, oak);
    for (const x of [cx - 0.4, cx + 0.4]) beam(s, [x, 0.03, d - 0.06], [x, by - 0.04, d - 0.06], 0.025, oak);
  });
  anchors.lights!.push(lamp(s, cx, eave - 0.2, d - 0.04));
}

export const brickworksKit = villageKit('brickworks', [3, 3], [1, 2], brickworks);
export const granaryKit = villageKit('granary', [3, 3], [1, 2], granary);
export const marketSquareKit = villageKit('market-square', [3, 3], [1, 2], marketSquare);
