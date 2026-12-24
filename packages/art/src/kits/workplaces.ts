// The I1 workplaces (docs/spec/13-ledger.md, I1 buildings), each with its own silhouette: the
// builder's yard and its gantry, the woodcutter's log cabin, the forester's nursery, the open
// sawpit, the terraced quarry, the gambrel barn of the farmhouse, the bakery's bow window and oven,
// the vegetable plot's beds, the fisher's jetty and boat, the storehouse yard and the market stall.
// Runtime detail arrives in params: 'out:<good>', 'in:<good>' and 'stock:<good>' levels 0 to 4
// and 'growth' 0 to 3, so piles and crops follow what the building is doing.
import { GLOW_SHOP } from '../homeCodes';
import { DRESS } from '../panes';
import { SURFACE } from '../surface';
import type { ShapeBuilder } from '../geometry';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, cylZ, panel } from '../shapes';
import { coil, ROWING_BOAT_DRAFT, skiffAt } from './boats';
import { shell, signBoard, windowRow, windowStyle, type Built } from './buildings';
import { farBox } from './decorFar';
import { crateOf, GOOD_COLORS, pileOf } from './goods';
import { block, globe, lathe, rod, tone } from './handwork';
import {
  cleat,
  creel,
  decking,
  dryingNet,
  fishBox,
  HEMP,
  jib,
  mooring,
  pile,
  ringAt,
  stageLantern,
  waterLadder,
  type PileOptions,
} from './jetty';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';
import {
  awningPart,
  chimneyPart,
  claddingDepth,
  doorPart,
  dormerPart,
  faceBox,
  facePoint,
  hangingSign,
  porchPart,
  windowPart,
  type Face,
  kitBuilder,
  paneQuad,
} from './parts';
import { displayOf } from './shopWindow';
import {
  barrel,
  bench,
  birdBox,
  choppingBlock,
  dryingRack,
  firewood,
  flowerPot,
  groundPatch,
  hayBale,
  hungFish,
  ladder,
  milkChurn,
  netFrame,
  rowboat,
  sapling,
  sawhorse,
  scarecrow,
  trap,
  wallLantern,
  wateringCan,
  wattle,
  weathervane,
} from './props';
import { gableEnds, roofPart, type RoofMaterial, type RoofSpec } from './roofs';
import { awning, counter, stallPost, tray } from './stalls';
import { customOf, level, roofColor, streams } from './style';
import type { Kit, KitAnchors, KitBuildOptions } from './types';
import { roundStack } from './village';
import { levelOf } from './business';
import {
  antlers,
  buttress,
  cartWheel,
  catslide,
  cordwood,
  cupola,
  footFlowers,
  hayHood,
  hoist,
  lucam,
  openFrame,
  outsideStair,
  paintOf,
  plankDoors,
  pretzelSign,
  roofDormer,
  ROPE,
  treadwheelCrane,
  wallSaw,
} from './landmark';
import { characterOf, outsideStack } from './massing';
import { leanTo, logPile, plankStack } from './levelPieces';

const EARTH = 0xd0b58c;
const GRAVEL = 0xa9a49a;

function kit(id: string, make: (o: KitBuildOptions | undefined) => Built): Kit {
  return {
    id,
    kind: 'building',
    build: (opts) => make(opts).s.build(),
    anchors: (opts) => make(opts).anchors,
  };
}

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

// --- Bakery ---------------------------------------------------------------------------------------

/**
 * The bread oven: a brick dome on a side wall (`wallX`, bulging toward `dir`, -1 for x-, 1 for x+)
 * centered at `oz` along the wall, with its own flue. `k` scales it. Returns the flue's smoke point.
 */
export function bakeOven(
  s: ShapeBuilder,
  wallX: number,
  oz: number,
  dir: -1 | 1,
  rnd: () => number,
  k = 1,
  detail = 1,
): V3 {
  const ox = wallX + dir * 0.22 * k;
  const edge = ox + dir * 0.06;
  const [x0, x1] = [Math.min(wallX, edge), Math.max(wallX, edge)];
  const [z0, z1] = [oz - 0.3 * k, oz + 0.3 * k];
  const brick = vary(palette.brick, rnd, 0.4);
  const clay = vary(mixHex(palette.brick, 0xf0dcc0, 0.42), rnd, 0.6);
  const cx = ox - dir * 0.06;
  const bed = 0.3 * k;
  s.levels(
    () => {
      s.surface(SURFACE.brick);
      s.box(x0, 0, z0, x1, bed - 0.035, z1, brick, 'b');
      s.surface(SURFACE.stone);
      s.box(x0, bed - 0.035, z0 - 0.012, x1 + dir * 0.012, bed, z1 + 0.012, vary(palette.stone, rnd, 0.6));
      // The dome: clay over brick, a little lopsided, as built by somebody in a hurry for breakfast.
      s.surface(SURFACE.plaster);
      const n = 10;
      const rings = 3;
      const at = (q: number, ring: number): V3 => {
        const a = (q / n) * Math.PI * 2;
        const v = (ring / rings) * (Math.PI / 2);
        return [
          cx + Math.cos(a) * Math.cos(v) * 0.21 * k,
          bed + Math.sin(v) * 0.25 * k,
          oz - 0.03 * k + Math.sin(a) * Math.cos(v) * 0.25 * k,
        ];
      };
      for (let r = 0; r < rings; r++)
        for (let q = 0; q < n; q++) {
          const m = ((q + 0.5) / n) * Math.PI * 2;
          const up = (r + 0.5) / rings;
          const out: V3 = [Math.cos(m) * (1 - up), up, Math.sin(m) * (1 - up)];
          const tone = vary(clay, rnd, 0.35 * detail + 0.35);
          if (r === rings - 1) s.tri(at(q, r), at(q + 1, r), at(q, r + 1), tone, out);
          else s.quad(at(q, r), at(q + 1, r), at(q + 1, r + 1), at(q, r + 1), tone, out);
        }
      // Its mouth to the street: a ring of brick, the fire behind it and an iron door leaned by.
      const mouth = z1 - 0.015;
      const [r0, r1] = [0.075 * k, 0.115 * k];
      const spring = bed + 0.05 * k;
      const arc = (q: number, rad: number, z: number): V3 => {
        const a = Math.PI * (q / 5);
        return [cx - Math.cos(a) * rad, spring + Math.sin(a) * rad, z];
      };
      s.surface(SURFACE.brick);
      for (const side of [-1, 1])
        s.box(
          Math.min(cx + side * r0, cx + side * r1),
          bed,
          mouth - 0.13 * k,
          Math.max(cx + side * r0, cx + side * r1),
          spring,
          mouth,
          brick,
          'b',
        );
      for (let q = 0; q < 5; q++) {
        const m = Math.PI * ((q + 0.5) / 5);
        const tone = vary(brick, rnd, 1.6);
        s.quad(
          arc(q, r0, mouth),
          arc(q + 1, r0, mouth),
          arc(q + 1, r1, mouth),
          arc(q, r1, mouth),
          tone,
          [0, 0, 1],
        );
        s.quad(
          arc(q, r1, mouth),
          arc(q + 1, r1, mouth),
          arc(q + 1, r1, mouth - 0.13 * k),
          arc(q, r1, mouth - 0.13 * k),
          tone,
          [-Math.cos(m), Math.sin(m), 0],
        );
      }
      s.surface(SURFACE.plain).glow(2);
      s.quad(
        [cx - r0, bed, mouth - 0.03],
        [cx + r0, bed, mouth - 0.03],
        [cx + r0, spring, mouth - 0.03],
        [cx - r0, spring, mouth - 0.03],
        0xf08a3a,
        [0, 0, 1],
      );
      for (let q = 0; q < 5; q++)
        s.tri(
          [cx, spring, mouth - 0.03],
          arc(q, r0, mouth - 0.03),
          arc(q + 1, r0, mouth - 0.03),
          0xf4b04e,
          [0, 0, 1],
        );
      s.glow(0);
    },
    () => {
      s.surface(SURFACE.brick);
      s.box(x0, 0, z0, x1, bed, z1, brick, 'b');
      s.surface(SURFACE.plaster);
      s.blob(cx, bed, oz, 0.2 * k, 0.2 * k, 0.26 * k, clay, 0);
      s.surface(SURFACE.plain);
    },
  );
  s.surface(SURFACE.plain);
  return chimneyPart(s, ox - dir * 0.04, oz - 0.12 * k, 0.3 * k, 0.72 * k, palette.brick);
}

function bakery(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, 1];
  const { rnd } = streams(opts, 11);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const x0 = 0.2;
  const x1 = w - 0.2;
  const z0 = 0.32;
  const z1 = d - 0.3;
  const material = c.roofMaterial ?? 'tile';
  // The plaster and the paint that goes with it, as each baker fancied.
  const [limewash, paint] = paintOf(opts, 11, [
    [palette.plasterButter, palette.accentRed],
    [palette.plasterRose, 0x3f7a72],
    [palette.plasterCream, 0xc97a3a],
    [palette.plasterSky, palette.navy],
  ] as const);
  const accent = c.accent ?? paint;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 0.84,
    wall: 'plaster',
    wallColor: c.wall ?? vary(limewash, rnd, 0.4),
    trim: palette.timber,
    roof: {
      shape: 'halfHip',
      material,
      color: vary(roofColor(c, material), rnd, 0.5),
      rise: 0.86,
      overhang: 0.19,
      ridgeAlongX: true,
    },
    rnd,
  });
  // A brick plinth course under the plaster.
  s.surface(SURFACE.brick);
  s.box(x0 - 0.012, 0.1, z0 - 0.012, x1 + 0.012, 0.24, z1 + 0.012, vary(palette.brick, rnd, 0.5));
  s.surface(SURFACE.plain);
  // The baker sleeps in the roof, over the warm end, and is up before the birds: a dormer with a light.
  const own = seeded((opts?.seed ?? 1) * 2887 + 11);
  roofDormer(
    s,
    sh,
    characterOf(opts),
    { trim: palette.timber, frame: palette.white },
    x0 + 0.56 + 0.3 * own(),
    c.wall ?? limewash,
    own,
    anchors.lights!,
  );
  const front: Face = { dir: 'z+', plane: z1 };
  const doorU = ex + 0.5;
  doorPart(s, front, doorU, 0.28, 0.62, accent, palette.timber, 'dutch', 0.012);
  // The bow window: a case built out from the wall on the wider side of the door, the morning's bread on its
  // two shelves and the lit shop behind them. What has been baked and not yet carried off lies on the sill.
  const leftward = doorU - x0 > x1 - doorU;
  const bu0 = leftward ? x0 + 0.14 : doorU + 0.3;
  const bu1 = leftward ? doorU - 0.3 : x1 - 0.14;
  const by0 = 0.26;
  const by1 = 0.7;
  const bd = 0.1;
  s.surface(SURFACE.timber);
  faceBox(s, front, bu0 - 0.03, by0 - 0.06, 0, bu1 + 0.03, by0, bd + 0.03, palette.timber);
  s.levels(
    () => {
      s.glow(GLOW_SHOP).surface(SURFACE.glass);
      const pane = { w: bu1 - bu0, h: by1 - by0, dress: DRESS.work, seed: 0 };
      paneQuad(s, front, bu0, by0, bu1, by1, 0.018, pane);
      s.glow(0);
      displayOf(s, front, bu0, bu1, by0, by1, 0.014, bd - 0.02, 'bread', (opts?.seed ?? 1) * 0.37);
      s.surface(SURFACE.woodGrain);
      const bars = Math.max(2, Math.round((bu1 - bu0) / 0.15));
      for (let i = 0; i <= bars; i++) {
        const u = bu0 + ((bu1 - bu0) * i) / bars;
        const half = i === 0 || i === bars ? 0.015 : 0.007;
        faceBox(s, front, u - half, by0, bd - 0.01, u + half, by1, bd + 0.012, palette.white);
      }
      faceBox(s, front, bu0, by1 - 0.1, bd - 0.006, bu1, by1 - 0.088, bd + 0.006, palette.white, true);
      for (const [u, k] of [
        [bu0, -1],
        [bu1, 1],
      ] as const)
        faceBox(
          s,
          front,
          Math.min(u, u + k * 0.012),
          by0,
          0,
          Math.max(u, u + k * 0.012),
          by1,
          bd,
          palette.white,
        );
    },
    () => {
      s.glow(GLOW_SHOP).surface(SURFACE.glass);
      paneQuad(s, front, bu0, by0, bu1, by1, bd, { w: bu1 - bu0, h: by1 - by0, dress: DRESS.work, seed: 0 });
      s.glow(0);
    },
  );
  s.surface(SURFACE.timber);
  faceBox(s, front, bu0 - 0.03, by1, 0, bu1 + 0.03, by1 + 0.05, bd + 0.04, palette.timber);
  s.surface(SURFACE.plain);
  const loaves = 1 + Math.min(4, Math.round(level(opts, 'out:bread')));
  for (let i = 0; i < loaves; i++) {
    const u = bu0 + 0.08 + ((bu1 - bu0 - 0.16) * i) / Math.max(1, loaves - 1);
    const p = facePoint(front, u, by0 + 0.018, bd + 0.02);
    s.blob(p[0], p[1], p[2], 0.036, 0.022, 0.024, vary(GOOD_COLORS.bread, rnd, 0.8), 1);
  }
  anchors.lights!.push(facePoint(front, (bu0 + bu1) / 2, (by0 + by1) / 2, bd + 0.05));
  awningPart(s, front, bu0 - 0.06, bu1 + 0.06, 0.86, 0.36, accent, palette.white, 5);
  // The sign: a golden loaf on a hanging board.
  const sign = hangingSign(s, front, doorU - 0.24, 0.98, vary(palette.paper, rnd, 0.3), (ss, ctr) => {
    for (const k of [-1, 1])
      ss.blob(ctr[0] + k * 0.022, ctr[1], ctr[2], 0.012, 0.045, 0.075, GOOD_COLORS.bread, 1);
  });
  anchors.sign = {
    center: [sign.center[0] + 0.02, sign.center[1], sign.center[2]],
    normal: [1, 0, 0],
    width: 0.24,
    height: 0.18,
  };
  windowPart(
    s,
    { dir: 'x+', plane: x1 },
    (z0 + z1) / 2,
    0.55,
    0.2,
    0.22,
    windowStyle(c, accent, { box: true, shutters: true }),
    rnd,
    anchors.lights,
  );
  windowPart(
    s,
    { dir: 'z-', plane: z0 },
    (x0 + x1) / 2 + 0.3,
    0.55,
    0.2,
    0.22,
    windowStyle(c, accent, { box: false, shutters: true }),
    rnd,
    anchors.lights,
  );
  pretzelSign(s, front, x1 - 0.05, 0.93, 0.14);
  footFlowers(s, { dir: 'x+', plane: x1 }, z0 + 0.55, z1 - 0.1, [0xe8a23c, 0xf4ecdd, 0xd85f6a], own);
  // The bread oven: a brick dome on the side wall with its own flue, plus the main chimney.
  anchors.smoke!.push(bakeOven(s, x0, (z0 + z1) / 2 - 0.15, -1, rnd));
  if (c.chimney ?? true)
    anchors.smoke!.push(
      chimneyPart(s, x1 - 0.32, (z0 + z1) / 2 + 0.1, sh.top - 0.1, sh.ridge + 0.16, palette.brick, true),
    );
  // Out front: a bench with a bread basket, flour sacks by the side, a lantern by the door.
  bench(s, x1 - 0.05, z1 + 0.16, true, rnd);
  s.cylinder(x1 - 0.05, z1 + 0.16, 0.06, 0.07, 0.125, 0.17, 0xa8794a, 8);
  s.blob(x1 - 0.05, 0.18, z1 + 0.16, 0.05, 0.025, 0.04, GOOD_COLORS.bread, 1);
  const sacks = Math.max(1, Math.min(3, Math.round(level(opts, 'in:flour'))));
  for (let i = 0; i < sacks; i++)
    s.blob(
      x1 + 0.12,
      0.07 + (i === 2 ? 0.11 : 0),
      z0 + 0.25 + (i % 2) * 0.17,
      0.08,
      0.07,
      0.07,
      vary(GOOD_COLORS.sack, rnd, 0.5),
      1,
    );
  anchors.lights!.push(wallLantern(s, facePoint(front, doorU + 0.26, 0.74, 0.012), [0, 0, 1]));
  return { s, anchors };
}

// --- Farmhouse (barn) ---------------------------------------------------------------------------------

/**
 * The barn: a red gambrel on a rubble footing, a hood run out over its hayloft, a louvered cupola for
 * the hay to breathe by, and a lean-to down one side where the roof comes nearly to the ground.
 */
function farmhouse(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const { rnd, look } = streams(opts, 12);
  const own = streams(opts, 412).look;
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  // The lean-to takes the left or the right.
  const leanLeft = own() < 0.5;
  const out = 0.36;
  const x0 = leanLeft ? 0.2 + out : 0.2;
  const x1 = leanLeft ? w - 0.2 : w - 0.2 - out;
  const z0 = 0.22;
  const z1 = d - 0.32;
  const material: RoofMaterial = c.roofMaterial ?? (look() < 0.5 ? 'shingle' : 'slate');
  // Barn red mostly, as barns are; some are ochre, some slate blue, and some tarred black.
  const boards =
    c.wall ?? vary(paintOf(opts, 15, [0xb8574a, 0xb8574a, 0xc99b52, 0x6f8798, 0x55504c]), rnd, 0.4);
  const roofHex = vary(roofColor(c, material, paintOf(opts, 115, [0x8f8578, 0x8a9270, 0xa07a62])), rnd, 0.5);
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.13,
    wallH: 0.72,
    wall: 'weatherboard',
    wallColor: boards,
    trim: palette.white,
    roof: {
      shape: 'gambrel',
      material,
      color: roofHex,
      rise: 1.02,
      overhang: 0.12,
      ridgeAlongX: false,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const mid = (x0 + x1) / 2;
  doorPart(s, front, mid, 0.62, 0.62, c.accent ?? vary(0xa3493c, rnd, 0.5), palette.white, 'double', 0.02);
  // Hayloft door under its hood, with a hoist beam, a pulley and a rope.
  const loftY = sh.top + 0.2;
  s.surface(SURFACE.timber);
  faceBox(s, front, mid - 0.16, loftY - 0.17, 0.01, mid + 0.16, loftY + 0.17, 0.03, palette.white);
  faceBox(
    s,
    front,
    mid - 0.125,
    loftY - 0.135,
    0.03,
    mid + 0.125,
    loftY + 0.135,
    0.04,
    vary(0x5d3f30, rnd, 0.5),
  );
  s.nearOnly(() => {
    // Hay spilling over the sill.
    s.surface(SURFACE.thatch);
    for (let i = 0; i < 3; i++)
      s.blob(
        mid - 0.07 + i * 0.07,
        loftY - 0.115,
        z1 + 0.05,
        0.05,
        0.035,
        0.035,
        vary(0xdcbc6c, rnd, 0.8),
        0,
      );
  });
  s.surface(SURFACE.plain);
  const half = (sh.roof.x1 - sh.roof.x0) / 2;
  const upperFall = ((sh.roof.y1 - sh.roof.y0) * 0.38) / (half * 0.68);
  hayHood(s, front, mid, sh.ridge, upperFall, 0.26, half * 1.3, roofHex, palette.white, material);
  hoist(s, front, mid, sh.ridge - 0.13, 0.3, sh.ridge - 0.13 - 0.62, palette.timber);
  // The cupola astride the ridge, its vane turning over the yard.
  const tip = cupola(
    s,
    mid,
    (z0 + z1) / 2 - 0.1,
    sh.ridge - 0.08,
    0.13,
    0.25,
    palette.white,
    roofHex,
    material,
    rnd,
  );
  weathervane(s, tip[0], tip[1] + 0.1, tip[2]);
  // The lean-to, its door open on the dark, and the windows of the wall that stands clear.
  const side: Face = leanLeft ? { dir: 'x-', plane: x0 } : { dir: 'x+', plane: x1 };
  const clear: Face = leanLeft ? { dir: 'x+', plane: x1 } : { dir: 'x-', plane: x0 };
  const eave = catslide(
    s,
    {
      f: side,
      u0: z0 + 0.06,
      u1: z1 - 0.18,
      out,
      high: 0.8,
      low: 0.5,
      wall: 'weatherboard',
      wallColor: vary(boards, rnd, 0.6),
      trim: palette.white,
      roofMaterial: material,
      roofColor: roofHex,
    },
    rnd,
  );
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    faceBox(s, eave, z0 + 0.3, 0.09, 0, z0 + 0.62, 0.4, 0.022, palette.white, true);
    faceBox(s, eave, z0 + 0.33, 0.09, 0.01, z0 + 0.59, 0.37, 0.026, 0x3c2c24, true);
    s.surface(SURFACE.plain);
  });
  windowRow(
    s,
    clear,
    z0,
    z1,
    0.56,
    windowStyle(c, palette.white, { box: false, shutters: false }),
    rnd,
    anchors.lights!,
    [],
    0.7,
    [0.17, 0.17],
    0.02,
  );
  // Hay bales stacked by the side, a milk churn, a cart wheel and wheat sheaves from the harvest.
  const hx = leanLeft ? x1 - 0.06 : x0 + 0.4;
  hayBale(s, hx, 0, z1 + 0.16, true, rnd);
  hayBale(s, hx - 0.33, 0, z1 + 0.16, true, rnd);
  hayBale(s, hx - 0.16, 0.14, z1 + 0.16, true, rnd);
  const cx = leanLeft ? x0 + 0.06 : x1 - 0.05;
  milkChurn(s, cx, z1 + 0.15);
  milkChurn(s, cx + 0.11, z1 + 0.11);
  s.detail(() => {
    cartWheel(s, leanLeft ? 0.38 : w - 0.38, 0.19, z1 - 0.115, 0.17, false, vary(palette.darkWood, rnd, 0.5));
    footFlowers(s, clear, z0 + 0.2, z1 - 0.2, [palette.flowerB, palette.flowerD, palette.flowerA], rnd);
  });
  pileOf(s, 'wheat', level(opts, 'out:wheat'), x0 + 0.42, 0, z1 + 0.18, rnd);
  if (c.sign) signBoard(s, front, mid, sh.top - 0.06, 0.4, 0.03, anchors);
  return { s, anchors };
}

// --- Woodcutter's hut ----------------------------------------------------------------------------------

export function woodcutter(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, 1];
  const { rnd } = streams(opts, 13);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.08, 1.05, w - 0.08, d - 0.05, 0xb5946a, rnd);
  for (let i = 0; i < 14; i++) {
    const x = 0.2 + rnd() * (w - 0.4);
    const z = 1.15 + rnd() * (d - 1.3);
    s.box(x - 0.015, 0.006, z - 0.01, x + 0.015, 0.012, z + 0.01, vary(0xe2c89a, rnd, 0.6));
  }
  const x0 = 0.36;
  const x1 = w - 0.3;
  const z0 = 0.18;
  const z1 = 1.08;
  const material = c.roofMaterial ?? 'shingle';
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: 0.62,
    wall: 'log',
    wallColor: palette.wood,
    trim: palette.timber,
    roof: {
      shape: 'gable',
      material,
      color: vary(roofColor(c, material, paintOf(opts, 14, [0x7d6a55, 0x7f8a64, 0x8a857c])), rnd, 0.5),
      rise: 0.66,
      overhang: 0.22,
      ridgeAlongX: true,
    },
    rnd,
  });
  const clad = claddingDepth('log');
  const front: Face = { dir: 'z+', plane: z1 };
  const doorU = ex + 0.5;
  const [door, shutter] = paintOf(opts, 114, [
    [0x6b4a30, palette.accentRed],
    [0x4f7a43, 0x4f7a43],
    [0x3f6f86, 0x3f6f86],
    [0x9c4a3a, palette.mustard],
  ] as const);
  doorPart(s, front, doorU, 0.28, 0.56, c.accent ?? vary(door, rnd, 0.5), palette.timber, 'plank', clad);
  windowPart(
    s,
    front,
    x0 + 0.42,
    0.42,
    0.18,
    0.18,
    windowStyle(c, c.accent ?? shutter, { box: true, shutters: true }),
    rnd,
    anchors.lights,
    clad,
  );
  windowPart(
    s,
    { dir: 'x+', plane: x1 },
    (z0 + z1) / 2,
    0.53,
    0.16,
    0.16,
    windowStyle(c, palette.white, { box: false, shutters: false }),
    rnd,
    anchors.lights,
    clad,
  );
  // A fieldstone chimney up the end of the cabin, and the winter's wood against the other end.
  const hearth: Face = { dir: 'x-', plane: x0 };
  if (c.chimney ?? true)
    anchors.smoke!.push(
      outsideStack(s, hearth, (z0 + z1) / 2, sh.ridge + 0.2, vary(palette.stone, rnd), rnd),
    );
  cordwood(s, { dir: 'x+', plane: x1 + clad }, z0 + 0.06, z1 - 0.04, 0, 0.36, 0.2, rnd);
  // A log porch over the door, and the two-man saw hung up out of the wet.
  porchPart(s, front, doorU, 0.36, 0.66, 0.26, vary(sh.roof.color, rnd, 0.4), palette.timber, true);
  wallSaw(s, front, x0 + 0.42, 0.68, 0.46, clad + 0.012);
  // The yard: logs waiting (more as the output fills), the chopping block and stacked firewood.
  pileOf(s, 'logs', Math.max(1, level(opts, 'out:logs')), 0.5, 0, 1.58, rnd);
  choppingBlock(s, 1.12, 1.62, rnd);
  firewood(s, 0.2, 1.36, true, 3, rnd);
  sawhorse(s, w - 0.24, 1.6, false, rnd);
  cylX(s, w - 0.42, w - 0.05, 0.25, 1.6, 0.05, vary(palette.bark, rnd), 6, 0xd9b98a);
  if (c.sign) signBoard(s, front, doorU, 0.76, 0.36, clad, anchors);
  return { s, anchors };
}

// --- Forester's lodge ---------------------------------------------------------------------------------

function forester(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, 1];
  const { rnd } = streams(opts, 14);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.08, 0.08, w - 0.08, d - 0.08, vary(0xb5946a, rnd, 0.4), rnd);
  // The log lodge on the right, the open chopping shed against its left wall.
  const x0 = 0.95;
  const x1 = w - 0.12;
  const z0 = 0.15;
  const z1 = 0.97;
  const material = c.roofMaterial ?? 'shingle';
  const green = c.accent ?? 0x4f7a43;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    // Level 2 raises the walls for a loft (a clear half storey over level 1) and the roof with them.
    wallH: lv >= 2 ? 1.08 : 0.64,
    wall: 'log',
    wallColor: palette.wood,
    trim: palette.timber,
    roof: {
      shape: 'gable',
      material,
      color: vary(roofColor(c, material, 0x7f9173), rnd, 0.5),
      rise: lv >= 3 ? 0.9 : lv >= 2 ? 0.8 : 0.62,
      overhang: 0.2,
      ridgeAlongX: true,
    },
    rnd,
  });
  const clad = claddingDepth('log');
  const front: Face = { dir: 'z+', plane: z1 };
  const doorU = ex + 0.5;
  doorPart(s, front, doorU, 0.26, 0.54, green, palette.timber, 'plank', clad);
  windowPart(
    s,
    front,
    x1 - 0.2,
    0.4,
    0.16,
    0.16,
    windowStyle(c, green, { box: true, shutters: true }),
    rnd,
    anchors.lights,
    clad,
  );
  if (c.chimney ?? true)
    anchors.smoke!.push(
      chimneyPart(
        s,
        x1 - 0.18,
        (z0 + z1) / 2 - 0.12,
        sh.top - 0.1,
        sh.ridge + (lv >= 3 ? 0.55 : lv >= 2 ? 0.3 : 0.14),
        vary(palette.stone, rnd),
      ),
    );
  // The chopping shed: a lean-to roof on posts, its back and side walled with split firewood.
  const sx0 = 0.14;
  const sx1 = x0 + 0.02;
  const fire = Math.max(0, Math.min(4, level(opts, 'out:firewood')));
  const top = 0.26 + fire * 0.06;
  for (const [x, z] of [
    [sx0, z0 + 0.02],
    [sx0, z1 - 0.02],
    [sx1 - 0.1, z1 - 0.02],
  ] as const)
    beam(s, [x, 0, z], [x, 0.58, z], 0.022, palette.timber);
  roofPart(s, {
    shape: 'lean',
    material,
    x0: sx0 - 0.08,
    z0: z0 - 0.07,
    x1: sx1,
    z1: z1 + 0.1,
    y0: 0.54,
    y1: 0.72,
    color: vary(roofColor(c, material, 0x7f9173), rnd, 0.5),
    trim: palette.timber,
    ridgeAlongX: true,
    rnd,
  });
  cordwood(s, { dir: 'z+', plane: z0 + 0.03 }, sx0 + 0.02, sx1 - 0.04, 0, top + 0.12, 0.2, rnd);
  cordwood(s, { dir: 'x-', plane: sx0 + 0.17 }, z0 + 0.26, z1 - 0.1, 0, top, 0.15, rnd);
  // The round woodstack in the yard: the lodge's other signature, kept at the far level as a cone.
  s.levels(
    () => roundStack(s, 0.55, 1.5, 0.3, 0.46, rnd),
    () => {
      s.cylinder(0.55, 1.5, 0.28, 0.24, 0, 0.46, 0xd0aa74, 8);
      s.cylinder(0.55, 1.5, 0.3, 0.03, 0.46, 0.7, palette.bark, 8);
    },
  );
  // Felled logs by the output, waiting for the saw.
  if (lv < 2) pileOf(s, 'logs', Math.max(1, level(opts, 'out:timber')), 1.2, 0, 1.62, rnd);
  // The nursery: a bed of saplings for replanting, green from above.
  const bx0 = 1.6;
  const bx1 = w - 0.1;
  s.rbox(bx0, 0, 1.2, bx1, 0.07, d - 0.1, vary(palette.wood, rnd, 0.5), 0.01);
  s.box(bx0 + 0.03, 0.06, 1.23, bx1 - 0.03, 0.075, d - 0.13, 0x6b9a50);
  s.detail(() => {
    choppingBlock(s, 0.5, 0.62, rnd);
    for (let i = 0; i < 4; i++)
      s.cylinder(0.3 + rnd() * 0.45, 0.45 + rnd() * 0.3, 0.03, 0.03, 0, 0.06, vary(0xd9b98a, rnd, 0.6), 6);
    sawhorse(s, 0.5, 1.9, true, rnd);
    for (let k = 0; k < 4; k++)
      for (const x of [bx0 + 0.09, bx1 - 0.09])
        sapling(s, x, 1.34 + k * 0.17, 0.16 + rnd() * 0.08, rnd, (k + (x > 1.8 ? 1 : 0)) % 2 === 0);
    wateringCan(s, bx0 - 0.12, 0, 1.3);
    birdBox(s, w - 0.1, d - 0.12, green);
  });
  // A log porch with antlers over the door.
  porchPart(s, front, doorU, 0.32, 0.62, 0.22, vary(sh.roof.color, rnd, 0.4), palette.timber, true);
  antlers(s, { dir: 'z+', plane: z1 + 0.22 }, doorU, 0.72, 0.01, 0.9);
  if (lv >= 2) {
    // Level 2: a bigger timber yard, a long stacked pile and a second sawhorse with a log on it.
    const lr = streams(opts, 114).rnd;
    logPile(s, 0.9, 1.4, 1.56, 1.92, 7, lr);
    s.detail(() => {
      sawhorse(s, 1.22, 1.2, true, lr);
      cylX(s, 1.04, 1.4, 0.2, 1.2, 0.05, vary(palette.bark, lr, 0.5), 6, 0xd9b98a);
    });
    // The loft: a window in each gable end and a dormer over the door.
    const lofty = 0.06 + 1.08 + 0.14;
    const loftStyle = windowStyle(c, green, { box: false, shutters: true });
    windowPart(
      s,
      { dir: 'x+', plane: x1 },
      (z0 + z1) / 2,
      lofty,
      0.16,
      0.2,
      loftStyle,
      lr,
      anchors.lights,
      clad,
    );
    windowPart(
      s,
      { dir: 'x-', plane: x0 },
      (z0 + z1) / 2,
      lofty,
      0.16,
      0.2,
      loftStyle,
      lr,
      anchors.lights,
      clad,
    );
    dormerPart(
      s,
      front,
      doorU - 0.28,
      sh.top - 0.1,
      0.3,
      vary(palette.wood, lr, 0.4),
      sh.roof.color,
      palette.timber,
      lr,
      anchors.lights,
    );
    // Level 3: a lean-to woodshed over the stack, with a log rack beside it.
    if (lv >= 3)
      leanTo(
        s,
        {
          x0: 0.8,
          z0: 1.3,
          x1: 1.64,
          z1: 1.98,
          lo: 0.9,
          hi: 1.24,
          high: 'z-',
          material,
          color: vary(roofColor(c, material, 0x7f9173), lr, 0.5),
          wall: vary(0xc9a46e, lr, 0.5),
        },
        lr,
      );
  }
  if (c.sign) signBoard(s, { dir: 'z+', plane: z1 + 0.22 }, doorU, 0.56, 0.34, 0.01, anchors);
  return { s, anchors };
}

// --- Sawpit -------------------------------------------------------------------------------------------

function sawpit(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 3];
  const { rnd } = streams(opts, 15);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.08, 0.1, w - 0.08, d - 0.08, 0xc2a57a, rnd);
  // The pit, with a timber rim.
  const px0 = 0.62;
  const px1 = 1.38;
  const pz0 = 0.55;
  const pz1 = 2.15;
  s.box(px0, 0, pz0, px1, 0.008, pz1, 0x3a2a1e);
  s.box(px0 + 0.05, 0, pz0 + 0.05, px1 - 0.05, 0.01, pz1 - 0.05, 0x2a1f17);
  beam(s, [px0, 0.03, pz0], [px1, 0.03, pz0], 0.03, palette.timber);
  beam(s, [px0, 0.03, pz1], [px1, 0.03, pz1], 0.03, palette.timber);
  beam(s, [px0, 0.03, pz0], [px0, 0.03, pz1], 0.03, palette.timber);
  beam(s, [px1, 0.03, pz0], [px1, 0.03, pz1], 0.03, palette.timber);
  // A log across trestles over the pit with the long pit saw standing in its cut.
  for (const z of [0.85, 1.85]) {
    beam(s, [px0 - 0.05, 0.16, z], [px1 + 0.05, 0.16, z], 0.03, palette.timber);
  }
  cylZ(s, 0.65, 2.05, 1.0, 0.25, 0.085, vary(palette.bark, rnd, 0.5), 8, 0xd9b98a);
  s.box(0.995, 0.06, 1.38, 1.005, 0.6, 1.5, palette.metal);
  beam(s, [0.94, 0.6, 1.44], [1.06, 0.6, 1.44], 0.012, palette.wood);
  beam(s, [0.94, 0.07, 1.44], [1.06, 0.07, 1.44], 0.012, palette.wood);
  // The open shelter: six posts and a gable roof.
  const material = c.roofMaterial ?? 'shingle';
  // The shelter's roof stands higher from level 2, so a far sawmill reads taller.
  const roofY = lv >= 3 ? 1.3 : lv >= 2 ? 1.15 : 0.95;
  for (const x of [0.32, w - 0.32])
    for (const z of [0.45, 1.35, 2.25]) {
      beam(s, [x, 0, z], [x, roofY, z], 0.032, palette.timber);
      beam(s, [x, roofY - 0.25, z], [x, roofY - 0.02, z + (z < 1 ? 0.22 : -0.22)], 0.016, palette.timber);
    }
  for (const x of [0.32, w - 0.32]) beam(s, [x, roofY, 0.4], [x, roofY, 2.3], 0.03, palette.timber);
  const cover: RoofSpec = {
    shape: 'halfHip',
    material,
    x0: 0.1,
    z0: 0.28,
    x1: w - 0.1,
    z1: 2.42,
    y0: roofY - 0.04,
    y1: roofY + 0.7,
    color: vary(roofColor(c, material, 0xa58a72), rnd, 0.5),
    trim: palette.timber,
    ridgeAlongX: false,
    rnd,
  };
  roofPart(s, cover);
  // Boarded gables under it, the front one hung with the pit's biggest saw.
  s.surface(SURFACE.timber);
  gableEnds(s, cover, 0.32, 0.45, w - 0.32, 2.25, roofY, vary(0xc09a6a, rnd, 0.5));
  s.surface(SURFACE.plain);
  wallSaw(s, { dir: 'z+', plane: 2.25 }, w / 2, roofY + 0.17, 0.74, 0.02);
  cupola(s, w / 2, 1.35, roofY + 0.56, 0.12, 0.22, vary(0xcaa777, rnd, 0.4), cover.color, material, rnd);
  // Slabwood stacked against the weather side.
  cordwood(s, { dir: 'x-', plane: 0.32 }, 0.5, 1.02, 0, 0.42, 0.2, rnd);
  // Planks out front (more as the output fills), logs waiting at the back, a sawdust heap.
  pileOf(s, 'planks', Math.max(1, level(opts, 'out:planks')), 1.0, 0, 2.62, rnd);
  pileOf(s, 'logs', Math.max(1, level(opts, 'in:logs')), 1.0, 0, 0.3, rnd);
  s.blob(1.55, 0.0, 1.0, 0.18, 0.08, 0.16, 0xe6cf9f, 1);
  s.blob(1.6, 0.0, 1.25, 0.1, 0.05, 0.09, 0xead8ad, 0);
  bench(s, 0.22, 1.2, false, rnd);
  if (lv >= 2) {
    // Level 2: a longer plank stack and a second saw bench; level 3 roofs the stack as a drying shed.
    const lr = streams(opts, 115).rnd;
    plankStack(s, 1.4, 2.5, 1.92, 2.94, 11, lr);
    s.detail(() => {
      bench(s, 0.22, 1.9, false, lr);
      sawhorse(s, 1.72, 0.8, false, lr);
      sawhorse(s, 1.72, 1.15, false, lr);
      s.box(1.6, 0.17, 0.62, 1.84, 0.2, 1.3, vary(0xc9a46e, lr, 0.5));
    });
    if (lv >= 3)
      leanTo(
        s,
        {
          x0: 1.34,
          z0: 2.46,
          x1: 1.98,
          z1: 2.98,
          lo: 0.9,
          hi: 1.12,
          high: 'z-',
          material,
          color: vary(roofColor(c, material, 0xa58a72), lr, 0.5),
          wall: vary(0xc9a46e, lr, 0.5),
        },
        lr,
      );
  }
  if (c.sign) signBoard(s, { dir: 'z+', plane: 2.6 }, w / 2, roofY - 0.1, 0.5, 0.04, anchors);
  return { s, anchors };
}

/**
 * A herring for a weathervane: a cut of sheet copper on an iron rod at (x, z), its foot at `y`, swimming
 * along x. Near only.
 */
function fishVane(s: ShapeBuilder, x: number, y: number, z: number, k: number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.wroughtIron);
    s.cylinder(x, z, 0.012, 0.008, y, y + 0.3 * k, palette.metal, 5);
    s.blob(x, y + 0.12 * k, z, 0.022, 0.022, 0.022, 0xd9b04a, 0);
    const cy = y + 0.34 * k;
    const p = (a: number, b: number): V3 => [x + a * k, cy + b * k, z];
    const copper = 0x7fa79a;
    for (const side of [1, -1]) {
      const n: V3 = [0, 0, side];
      s.quad(p(-0.02, -0.055), p(0.1, 0), p(-0.02, 0.055), p(-0.13, 0), copper, n);
      s.tri(p(-0.11, 0), p(-0.2, 0.06), p(-0.17, 0), copper, n);
      s.tri(p(-0.11, 0), p(-0.17, 0), p(-0.2, -0.06), copper, n);
      s.tri(p(-0.04, 0.05), p(0.03, 0.03), p(-0.05, 0.085), copper, n);
    }
    s.surface(SURFACE.plain);
    for (const side of [1, -1])
      s.blob(x + 0.055 * k, cy + 0.012, z + side * 0.004, 0.01, 0.01, 0.004, 0xf4ecdd, 0);
  });
}

/** Painted net floats on a line along a wall, each a different year's color. Near only. */
function buoys(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  n: number,
  rnd: () => number,
): void {
  const hues = [palette.accentRed, palette.mustard, palette.white, palette.teal, 0xe2803a];
  s.nearOnly(() => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const u = u0 + (u1 - u0) * t;
      const sag = 0.05 * Math.sin(Math.PI * t);
      const hang = 0.05 + 0.07 * rnd();
      const top = facePoint(f, u, y - sag, 0.03);
      beam(s, top, facePoint(f, u, y - sag - hang, 0.035), 0.004, ROPE);
      const c = facePoint(f, u, y - sag - hang - 0.035, 0.045);
      const hex = hues[Math.floor(rnd() * hues.length)]!;
      s.cylinder(c[0], c[2], 0.02, 0.03, c[1] - 0.035, c[1] + 0.005, palette.white, 6);
      s.cylinder(c[0], c[2], 0.03, 0.012, c[1] + 0.005, c[1] + 0.045, hex, 6);
    }
  });
}

/** Turf over the top of a rock face at height `y`: a green quilt whose front hem hangs over the edge. */
function turfCap(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  rnd: () => number,
): void {
  const n = Math.max(3, Math.round((x1 - x0) / 0.24));
  const hem = Array.from({ length: n + 1 }, (_, i): V3 => [
    x0 + ((x1 - x0) * i) / n,
    y + 0.012 + 0.012 * rnd(),
    z1 - 0.03 + 0.12 * rnd(),
  ]);
  s.surface(SURFACE.grass);
  s.levels(
    () => {
      for (let i = 0; i < n; i++) {
        const tone = vary(0x8bab58, rnd, 0.7);
        const [a, b] = [hem[i]!, hem[i + 1]!];
        s.quad([a[0], y + 0.03, z0], [b[0], y + 0.03, z0], b, a, tone, [0, 1, 0]);
        const drop = 0.03 + 0.05 * rnd();
        s.tri(
          a,
          b,
          [(a[0] + b[0]) / 2, y - drop, (a[2] + b[2]) / 2 + 0.012],
          mixHex(tone, 0x3f5a2c, 0.25),
          [0, 0.2, 1],
        );
      }
      for (let i = 0; i < Math.round(n * 0.7); i++) {
        const bx = x0 + 0.1 + (x1 - x0 - 0.2) * rnd();
        const bz = z0 + 0.08 + (z1 - z0 - 0.18) * rnd();
        const r = 0.05 + 0.06 * rnd();
        s.surface(SURFACE.leaf);
        s.blob(bx, y + 0.03 + r * 0.5, bz, r, r * 0.8, r, vary(0x6d8f45, rnd, 1), 0);
        s.surface(SURFACE.flowers);
        s.blob(bx + r * 0.3, y + 0.03 + r * 1.2, bz + r * 0.4, 0.025, 0.02, 0.025, 0xf0c63c, 0);
        s.surface(SURFACE.grass);
      }
    },
    () =>
      s.quad(
        [x0, y + 0.02, z0],
        [x1, y + 0.02, z0],
        [x1, y + 0.02, z1],
        [x0, y + 0.02, z1],
        0x8bab58,
        [0, 1, 0],
      ),
  );
  s.surface(SURFACE.plain);
}

// --- Quarry -------------------------------------------------------------------------------------------

function quarry(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const { rnd } = streams(opts, 16);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.05, 0.05, w - 0.05, d - 0.05, GRAVEL, rnd);
  // Cut terraces stepping up toward the back, faced with fresh pale cuts and darker weathered rock.
  const terraces: [number, number, number, number][] = [
    [0.05, 0.05, 2.0, 0.78],
    [0.05, 0.05, 1.45, 1.25],
    [0.05, 0.05, 0.9, 1.7],
  ];
  terraces.forEach(([tx0, tz0, tx1, tz1], i) => {
    const h = 0.78 - i * 0.24;
    const y0 = 0;
    const n = Math.round((tx1 - tx0) / 0.32);
    for (let k = 0; k < n; k++) {
      const bx0 = tx0 + ((tx1 - tx0) * k) / n;
      const bx1 = tx0 + ((tx1 - tx0) * (k + 1)) / n;
      const hh = h - (k % 2) * 0.04 - rnd() * 0.03;
      const col = vary(i === 0 ? 0x8f8a80 : k % 2 ? 0xb9b1a3 : 0xc8c0b0, rnd, 1.2);
      // Cut stone, with its surface (pale plain blocks read as a stand-in close up).
      s.surface(SURFACE.stone);
      s.rbox(bx0 + 0.005, y0, tz0, bx1 - 0.005, hh, tz1 - (k % 3) * 0.03, col, 0.025);
      s.surface(SURFACE.plain);
    }
  });
  s.surface(SURFACE.stone);
  for (let i = 0; i < 6; i++) {
    const x = 2.1 + rnd() * 0.7;
    const z = 0.15 + rnd() * 0.6;
    s.rbox(x - 0.1, 0, z - 0.08, x + 0.1, 0.12 + rnd() * 0.15, z + 0.08, vary(palette.rock, rnd, 1.4), 0.03);
  }
  s.surface(SURFACE.plain);
  // The meadow still runs to the lip of the cut, gorse and all, and hangs over it a little.
  const turf = seeded((opts?.seed ?? 1) * 2953 + 16);
  turfCap(s, 0.05, 0.05, 1.98, 0.42, 0.785, turf);
  turfCap(s, 0.05, 0.42, 0.62, 0.74, 0.785, turf);
  // A wooden derrick: mast, boom out over the terraces, rope and a hanging block, with a windlass.
  const mx = 2.35;
  const mz = 1.55;
  beam(s, [mx, 0, mz], [mx, 1.45, mz], 0.035, palette.timber);
  beam(s, [mx - 0.3, 0, mz + 0.3], [mx, 1.1, mz], 0.02, palette.timber);
  beam(s, [mx + 0.3, 0, mz + 0.3], [mx, 1.1, mz], 0.02, palette.timber);
  beam(s, [mx, 0.35, mz], [1.25, 1.35, 1.0], 0.028, palette.wood);
  beam(s, [mx, 1.45, mz], [1.25, 1.35, 1.0], 0.006, 0xbfa27a);
  beam(s, [1.25, 1.33, 1.0], [1.25, 0.72, 1.0], 0.005, 0xbfa27a);
  s.rbox(1.15, 0.52, 0.92, 1.35, 0.7, 1.08, vary(palette.stone, rnd, 0.8), 0.015);
  cylX(s, mx + 0.06, mx + 0.1, 0.3, mz + 0.25, 0.2, palette.wood, 10);
  cylX(s, mx + 0.03, mx + 0.13, 0.3, mz + 0.25, 0.04, palette.timber, 6);
  ladder(s, [0.7, 0, 1.95], [0.7, 0.52, 1.72], [1, 0, 0]);
  // Cut blocks waiting to go (more as the output fills), a pick leaning on them, a handcart.
  pileOf(s, 'stone', Math.max(1, level(opts, 'out:stone')), 0.6, 0, 2.5, rnd);
  beam(s, [0.95, 0, 2.45], [1.0, 0.32, 2.55], 0.01, palette.wood);
  s.box(0.93, 0.3, 2.53, 1.07, 0.33, 2.57, palette.metal);
  const cx = 2.3;
  const cz = 2.5;
  s.rbox(cx - 0.18, 0.12, cz - 0.24, cx + 0.18, 0.18, cz + 0.2, vary(palette.wood, rnd, 0.5), 0.01);
  for (const x of [cx - 0.22, cx + 0.22]) cylX(s, x - 0.02, x + 0.02, 0.11, cz, 0.11, palette.darkWood, 10);
  pileOf(s, 'stone', 1, cx, 0.18, cz, rnd);
  if (lv >= 2) {
    // Level 2: a second derrick over the upper cut and a bigger stack of dressed blocks.
    const lr = streams(opts, 116).rnd;
    treadwheelCrane(s, 1.5, 2.12, 0.98, 1.32, 1.42, lr);
    pileOf(s, 'stone', 3, 1.2, 0, 2.72, lr);
    pileOf(s, 'stone', 2, 1.7, 0, 2.78, lr);
    if (lv >= 3) {
      // Level 3: a deeper cut to the east with its own terrace, and a second loaded cart.
      s.surface(SURFACE.stone);
      for (let k = 0; k < 2; k++) {
        const bx0 = 2.05 + k * 0.42;
        s.rbox(
          bx0 + 0.005,
          0,
          0.05,
          bx0 + 0.415,
          0.62 - (k % 2) * 0.04,
          0.62,
          vary(0xc8c0b0, lr, 1.0),
          0.025,
        );
      }
      s.surface(SURFACE.plain);
      turfCap(s, 2.06, 0.05, 2.86, 0.34, 0.63, turf);
      const kx = 2.65;
      const kz = 1.0;
      s.rbox(kx - 0.18, 0.12, kz - 0.24, kx + 0.18, 0.18, kz + 0.2, vary(palette.wood, lr, 0.5), 0.01);
      for (const x of [kx - 0.22, kx + 0.22])
        cylX(s, x - 0.02, x + 0.02, 0.11, kz, 0.11, palette.darkWood, 10);
      pileOf(s, 'stone', 2, kx, 0.18, kz, lr);
      for (const z of [kz - 0.35, kz + 0.35]) s.box(2.3, 0, z - 0.012, 2.95, 0.04, z + 0.012, palette.timber);
    }
  }
  if (c.sign) signBoard(s, { dir: 'z+', plane: 2.0 }, 2.35, 0.75, 0.4, 0.04, anchors);
  return { s, anchors };
}

// --- Vegetable plot ---------------------------------------------------------------------------------------

/** Bed colors for thin, sandy soil and rich, dark loam. */
const THIN_SOIL = 0xb59a72;
const RICH_SOIL = 0x4a3222;

function vegetablePlot(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, 1];
  const { rnd } = streams(opts, 17);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const growth = Math.max(0, Math.min(3, Math.round(level(opts, 'growth'))));
  // Playtest round six: the soil shows. 'soil' 1 (thin) to 4 (rich); absent reads as good soil.
  const soil = Math.max(1, Math.min(4, Math.round(level(opts, 'soil')) || 3));
  const bed = mixHex(THIN_SOIL, RICH_SOIL, (soil - 1) / 3);
  const lush = 0.7 + soil * 0.1;
  // Wattle fence around, with a gap at the gate.
  const gate = ex + 0.5;
  wattle(s, [0.08, 0.08], [w - 0.08, 0.08], rnd);
  wattle(s, [0.08, 0.08], [0.08, d - 0.08], rnd);
  wattle(s, [w - 0.08, 0.08], [w - 0.08, d - 0.08], rnd);
  wattle(s, [0.08, d - 0.08], [gate - 0.22, d - 0.08], rnd);
  wattle(s, [gate + 0.22, d - 0.08], [w - 0.08, d - 0.08], rnd);
  // Three mounded rows with body, by growth stage: beans on pole wigwams at the back (the
  // poles stand all year), cabbages in the middle, squash sprawling at the front with pumpkins lying
  // out when ripe. Growth 0 is bare soil and bare poles.
  const rows = [0.42, 0.88, 1.34];
  const g = growth / 3;
  rows.forEach((z, r) => {
    s.rbox(0.22, 0, z - 0.14, w - 0.22, 0.06, z + 0.14, vary(bed, rnd, 0.4), 0.04);
    if (r === 0) {
      // Wigwams: three poles tied at the top, and the vine a leafy cone climbing them.
      const n = 3;
      for (let i = 0; i < n; i++) {
        const x = 0.42 + ((w - 1.3) * i) / (n - 1);
        const top = 0.46 + rnd() * 0.05;
        s.nearOnly(() => {
          for (let k = 0; k < 3; k++) {
            const a = (k / 3) * Math.PI * 2 + 0.5;
            beam(
              s,
              [x + Math.cos(a) * 0.09, 0.04, z + Math.sin(a) * 0.09],
              [x, top, z],
              0.008,
              palette.timber,
            );
          }
        });
        if (growth === 0) continue;
        const climb = top * (0.3 + 0.62 * g) * lush;
        const leaf = vary(growth === 3 ? 0x6f9a3e : 0x5f9a3e, rnd, 0.9);
        // Two lumpy masses, the lower one broad, so the poles' tips stand clear of the leaves.
        const girth = 0.085 * (0.65 + 0.35 * g);
        s.blob(x, 0.06 + climb * 0.3, z, girth, climb * 0.34, girth, leaf, 1, rnd, 0.25);
        if (growth >= 2)
          s.blob(
            x,
            0.06 + climb * 0.66,
            z,
            girth * 0.62,
            climb * 0.26,
            girth * 0.62,
            vary(0x79b04a, rnd, 0.8),
            0,
            rnd,
            0.25,
          );
      }
      return;
    }
    if (growth === 0) return;
    // Far off, a row of crops is its heads alone (the outer leaves and the vines drop out).
    const crops = (b: ShapeBuilder): void => {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x = 0.38 + ((w - 0.76) * i) / (n - 1) + (rnd() - 0.5) * 0.04;
        const k = (0.88 + rnd() * 0.24) * lush;
        if (r === 1) {
          // Cabbages: a dark rosette of outer leaves, and from half grown a pale heart in it.
          const rr = (0.04 + 0.075 * g) * k;
          b.blob(x, 0.065 + rr * 0.35, z, rr, rr * 0.55, rr, vary(0x5c9440, rnd, 0.8), growth >= 2 ? 1 : 0);
          if (growth >= 2)
            b.blob(x, 0.07 + rr * 0.62, z, rr * 0.58, rr * 0.5, rr * 0.58, vary(0xa9d07a, rnd, 0.6), 0);
        } else {
          // Squash: broad leaves sprawling over the bed, and pumpkins lying among them when ripe.
          const rr = (0.05 + 0.07 * g) * k;
          const dz = (i % 2 === 0 ? 1 : -1) * 0.04;
          b.blob(x, 0.075, z + dz, rr * 1.15, 0.022 + 0.02 * g, rr, vary(0x5f8f40, rnd, 0.8), 0);
          if (growth >= 2 && i % 2 === 0) {
            const pr = (growth === 3 ? 0.07 : 0.04) * k;
            b.blob(
              x + 0.1,
              0.06 + pr * 0.8,
              z - dz * 1.6,
              pr,
              pr * 0.8,
              pr,
              vary(growth === 3 ? 0xe08a2e : 0x9fb050, rnd, 0.6),
              growth === 3 ? 1 : 0,
            );
          }
        }
      }
    };
    s.proxy(crops);
  });
  scarecrow(s, w - 0.3, 0.3, c.accent ?? vary(palette.navy, rnd, 0.5));
  wateringCan(s, gate - 0.32, 0, d - 0.25);
  // A trug of the day's picking by the gate when there is some.
  if (level(opts, 'out:vegetables') > 0) {
    s.cylinder(gate + 0.34, d - 0.3, 0.07, 0.08, 0, 0.06, 0xa8794a, 8);
    s.blob(gate + 0.32, 0.07, d - 0.3, 0.04, 0.035, 0.04, 0x7fae4e, 0);
    s.blob(gate + 0.37, 0.07, d - 0.32, 0.03, 0.03, 0.03, 0x9c3a4f, 0);
  }
  if (c.sign) signBoard(s, { dir: 'z+', plane: d - 0.06 }, gate + 0.45, 0.32, 0.3, 0.01, anchors);
  return { s, anchors };
}

// --- The fishers' stage -----------------------------------------------------------------------------------

/** How deep a pile goes under the water. */
const BED = 0.5;

/** Where a stage stands: out from `edge`, along `out`, with `side` to its left as one walks down it. */
interface Shore {
  /** The river is really there: boats float, the piles go down to the bed. */
  wet: boolean;
  /** The river's level in the kit's own height (its ground is 0; the client's `params.drop`). */
  river: number;
  /** Where it leaves the yard. */
  from: V3;
  out: readonly [number, number];
}

/** Reads `params.shore` (the client's `shoreOf`: a side of the footprint and a tile along it). */
function shoreSide(shore: unknown, drop: unknown, w: number, doorU: number): Shore {
  const river = -Math.max(0.1, typeof drop === 'number' ? drop : 0.12);
  const m = typeof shore === 'string' ? /^([xz][-+])(\d)$/.exec(shore) : null;
  if (!m) return { wet: false, river, from: [doorU, 0, 1.02], out: [0, 1] };
  const lane = Number(m[2]);
  // From the yard before the hut on its two sides, off the back wall behind it.
  if (m[1] === 'z-') return { wet: true, river, from: [lane ? 1.2 : 0.62, 0, 0.13], out: [0, -1] };
  const z = lane ? 1.52 : 1.26;
  return m[1] === 'x-'
    ? { wet: true, river, from: [0.2, 0, z], out: [-1, 0] }
    : { wet: true, river, from: [w - 0.2, 0, z], out: [1, 0] };
}

/**
 * The fishers' stage: planks on piles out over the river, a ladder down to the boat that lies along it, her
 * line on a ring; creels, a box of the morning's catch and a net over the rail. From level 2 a head across its
 * end with a crane on it, at level 3 a second boat.
 */
function fishersStage(
  s: ShapeBuilder,
  shore: Shore,
  lv: number,
  paint: number,
  rnd: () => number,
  lr: () => number,
  anchors: KitAnchors,
): void {
  const { from, out, wet, river: RIVER } = shore;
  const oak = vary(palette.timber, rnd, 0.6);
  const board = vary(0xa58862, rnd, 0.5);
  /** `a` out along the stage from where it leaves the yard, `c` to its left. */
  const P = (a: number, y: number, c: number): V3 => [
    from[0] + out[0] * a + out[1] * c,
    y,
    from[2] + out[1] * a - out[0] * c,
  ];
  const Y = 0.1;
  const W = 0.2;
  const head = lv >= 2;
  // (With nobody to say where the river is it keeps to its own lot.)
  const L = wet ? 1.36 : head ? 0.88 : 0.98;
  const lay = (a0: number, a1: number, c0: number, c1: number, runs: boolean): void => {
    const [p, q] = [P(a0, 0, c0), P(a1, 0, c1)];
    const along = out[0] !== 0 ? 'x' : 'z';
    const across = out[0] !== 0 ? 'z' : 'x';
    decking(
      s,
      Math.min(p[0], q[0]),
      Math.min(p[2], q[2]),
      Math.max(p[0], q[0]),
      Math.max(p[2], q[2]),
      Y,
      board,
      rnd,
      { runs: runs ? along : across },
    );
  };
  lay(0, L, -W, W, true);
  const [h0, h1, hw] = [L + 0.004, L + 0.32, 0.44];
  // The head lies square across the end; on dry land all to the one side, so a bigger stage looks it.
  const [hl, hr] = wet ? [hw, -hw] : [0.76, -0.24];
  if (head) lay(h0, h1, hr, hl, false);
  // The step up onto it.
  s.nearOnly(() => {
    s.surface(SURFACE.woodGrain);
    const p = P(-0.075, 0.028, 0);
    block(s, p, out[0] ? [0.05, 0.028, 0.16] : [0.16, 0.028, 0.05], tone(board, -0.12), rnd, {
      soft: 0.01,
      rough: 0.003,
    });
    s.surface(SURFACE.plain);
  });
  const y0 = wet ? RIVER - BED : -0.15;
  const water = wet ? RIVER + 0.02 : 0.01;
  const stand = (a: number, c: number, y1: number, o: PileOptions = {}): V3 => {
    const p = P(a, 0, c);
    pile(s, p[0], p[2], y0, y1, oak, rnd, { wet: water, r: 0.034, ...o });
    return p;
  };
  // In pairs down its length, the last ones standing up to make fast to.
  const last = head ? h1 - 0.03 : L - 0.03;
  const [left, right] = head ? [hl, hr] : [W + 0.006, -W - 0.006];
  for (const c of [-W + 0.012, W - 0.012]) {
    stand(0.46, c, Y - 0.02);
    if (head) stand(L - 0.05, c, Y - 0.02);
  }
  const mast = stand(last, right, 0.36, { band: true });
  stand(last, left, 0.3, { band: true, turns: 3 });
  const mid = stand(0.86, W + 0.012, 0.27, { turns: 2 });
  const back = stand(0.2, -W - 0.008, 0.4);
  const rail = stand(0.86, -W - 0.012, 0.42);
  // The net over a rail between two of them, and its corks.
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    rod(
      s,
      [
        [back[0], 0.372, back[2]],
        [rail[0], 0.392, rail[2]],
      ],
      0.0125,
      tone(oak, 0.12),
      { sides: 5, caps: true },
    );
    s.surface(SURFACE.plain);
  });
  const side: readonly [number, number] = [-out[1], out[0]];
  dryingNet(s, along3(back, rail, 0.07, 0.376), along3(back, rail, 0.93, 0.386), Y + 0.03, side);
  // The boat along its left side: down the ladder to her, her line on the pile.
  const bow: readonly [number, number] = [out[0], out[1]];
  if (wet) {
    // (Past the bank's foot: the higher it stands, the further out that is.)
    const reach = Math.min(1.04, 0.74 + Math.max(0, -RIVER - 0.12) * 0.9);
    const at = P(reach, RIVER - ROWING_BOAT_DRAFT, W + 0.24);
    skiffAt(s, { at, bow }, paint, rnd);
    const l = P(reach - 0.14, 0, W);
    waterLadder(s, l[0], l[2], out[1], -out[0], RIVER - 0.05, Y, tone(oak, 0.2));
    mooring(s, P(reach + 0.34, RIVER + 0.09, W + 0.24), [mid[0], 0.21, mid[2]], 0.035);
    if (lv >= 3) {
      const o2 = P(reach + 0.04, RIVER - ROWING_BOAT_DRAFT, -W - 0.26);
      skiffAt(s, { at: o2, bow: [-out[0], -out[1]] }, vary(palette.accentRed, lr, 0.5), lr);
      mooring(s, P(reach - 0.3, RIVER + 0.09, -W - 0.26), [rail[0], 0.24, rail[2]], 0.03);
    }
  }
  const [r0, r1] = [P(0.86, 0.2, W + 0.05), P(last, 0.2, right - 0.04)];
  ringAt(s, r0, [out[1], -out[0]]);
  ringAt(s, r1, [-out[1], out[0]]);
  // What is left about on it.
  const turn = Math.atan2(out[1], out[0]);
  const spot = (a: number, c: number): V3 => P(a, Y, c);
  const b1 = spot(0.22, 0.12);
  barrel(s, b1[0], Y, b1[2], rnd, 0.8);
  const c1 = spot(L - 0.24, -0.12);
  creel(s, c1[0], Y, c1[2], turn + 0.5);
  const c2 = spot(L - 0.36, -0.08);
  creel(s, c2[0], Y, c2[2], turn - 0.9, 0.86);
  const f1 = spot(head ? L + 0.17 : L - 0.12, head ? 0.25 : 0.08);
  fishBox(s, f1[0], Y, f1[2], turn + 0.2, rnd);
  s.nearOnly(() => coil(s, spot(L - 0.55, 0.11), 0.046));
  anchors.lights!.push(stageLantern(s, mast[0], mast[2], 0.68, turn + Math.PI, tone(oak, 0.06), 0.3));
  if (head) {
    const foot = P(L + 0.1, Y, -0.24);
    const reach = 0.36;
    jib(
      s,
      foot,
      0.84,
      [out[0] * reach + out[1] * 0.06, out[1] * reach - out[0] * 0.06],
      oak,
      0.47,
      (hook) => {
        // The morning's boxes coming up on a sling.
        s.surface(SURFACE.plain);
        const y = hook[1] - 0.2;
        for (const [dx, dz] of [
          [-0.07, -0.05],
          [0.07, -0.05],
          [0.07, 0.05],
          [-0.07, 0.05],
        ] as const)
          rod(
            s,
            [
              [hook[0], hook[1], hook[2]],
              [hook[0] + dx, y + 0.05, hook[2] + dz],
            ],
            0.0036,
            HEMP,
            { sides: 3 },
          );
        fishBox(s, hook[0], y, hook[2], 0, lr, 4);
      },
    );
    const b2 = P(L + 0.2, 0, 0.02);
    cleat(s, b2[0], Y, b2[2], turn, tone(oak, 0.1));
  }
  s.surface(SURFACE.plain);
}

/** The point a share of the way from a to b, at height y. */
const along3 = (a: V3, b: V3, t: number, y: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  y,
  a[2] + (b[2] - a[2]) * t,
];

// --- Fisher's hut -------------------------------------------------------------------------------------------

function fishersHut(opts: KitBuildOptions | undefined): Built {
  const [w] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, 1];
  const { rnd } = streams(opts, 18);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  const x0 = 0.18;
  const x1 = 1.55;
  const z0 = 0.15;
  const z1 = 1.0;
  // Fishers paint their huts so as to know them from the water: no two along a shore the same.
  const [hut, paint] = paintOf(opts, 18, [
    [0x6f8fa3, palette.mustard],
    [0xd9907a, 0x3f6f86],
    [0x8fb5a0, palette.accentRed],
    [0xe3c56e, palette.navy],
    [0xeee8dc, palette.teal],
    [0xc26a56, 0xf0e6d2],
  ] as const);
  const trim = c.accent ?? paint;
  const material = c.roofMaterial ?? 'shingle';
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.06,
    wallH: lv >= 3 ? 1.12 : lv >= 2 ? 0.92 : 0.64,
    wall: 'weatherboard',
    wallColor: c.wall ?? vary(hut, rnd, 0.4),
    trim: palette.white,
    roof: {
      shape: 'gable',
      material,
      color: vary(roofColor(c, material, 0x8a827c), rnd, 0.5),
      rise: lv >= 3 ? 0.84 : lv >= 2 ? 0.78 : 0.7,
      overhang: 0.16,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const own = seeded((opts?.seed ?? 1) * 2917 + 18);
  // The net loft: a gable in the roof with a hoist, for nets go up to the dry and the mice to a cat.
  if (lv >= 2)
    lucam(
      s,
      front,
      {
        u: x0 + 0.42,
        w: 0.42,
        out: 0.09,
        foot: sh.top - 0.09,
        plate: sh.top + 0.26,
        peak: sh.ridge - 0.05,
        back: 0.42,
        wall: vary(0xe9e2d2, own, 0.5),
        trim: palette.white,
        door: trim,
        roofMaterial: sh.roof.material,
        roofColor: sh.roof.color,
        doors: [sh.top - 0.02],
      },
      own,
    );
  // A herring swims over the ridge and tells the wind, and last year's floats hang by the door.
  fishVane(s, x1 - 0.18, sh.ridge - 0.02, (z0 + z1) / 2, 1);
  buoys(s, front, x0 + 0.06, x0 + 0.24, 0.5, 4, own);
  buoys(s, { dir: 'x-', plane: x0 }, z0 + 0.12, z1 - 0.12, 0.46, 6, own);
  const doorU = Math.min(x1 - 0.25, ex + 0.3);
  doorPart(s, front, doorU, 0.26, 0.54, trim, palette.white, 'plank', 0.02);
  windowPart(
    s,
    front,
    x0 + 0.35,
    0.42,
    0.18,
    0.18,
    windowStyle(c, trim, { box: false, shutters: true }),
    rnd,
    anchors.lights,
    0.02,
  );
  // A tin stovepipe with a little hat.
  const px = x0 + 0.25;
  const pz = z0 + 0.25;
  s.cylinder(px, pz, 0.035, 0.035, sh.top, sh.ridge + 0.18, palette.metal, 6);
  s.cylinder(px, pz, 0.07, 0, sh.ridge + 0.2, sh.ridge + 0.26, palette.metal, 6);
  anchors.smoke!.push([px, sh.ridge + 0.28, pz]);
  // The stage out over the water, on whichever side it lies (`shore`), or out of the front where nobody has
  // said; the boats that are not on the water pulled up on the grass; racks of fish and a net.
  const shore = shoreSide(opts?.params?.shore, opts?.params?.drop, w, doorU);
  const boat = c.accent ?? vary(palette.teal, rnd, 0.5);
  fishersStage(s, shore, lv, boat, rnd, streams(opts, 118).rnd, anchors);
  if (shore.wet) {
    // Boards from the door across the yard, so nobody carries the mud in.
    s.nearOnly(() => {
      s.surface(SURFACE.woodGrain);
      for (let i = 0; i < 7; i++) {
        const z = z1 + 0.1 + i * 0.128;
        const slip = (own() - 0.5) * 0.05;
        block(
          s,
          [doorU + slip, 0.011, z],
          [0.15 + own() * 0.02, 0.011, 0.047],
          vary(0xa98c6a, own, 1.4),
          own,
          { soft: 0.006, turn: (own() - 0.5) * 0.12, rough: 0.002 },
        );
      }
      s.surface(SURFACE.plain);
    });
  } else rowboat(s, 0.5, 0, 1.55, false, boat, rnd);
  const fish = 2 + Math.min(4, Math.round(level(opts, 'out:fish')));
  if (lv < 3) dryingRack(s, w - 0.2, 0.62, false, fish, rnd);
  netFrame(s, x0 + 0.1, z0 - 0.02, true);
  if (lv < 2) {
    trap(s, x1 + 0.15, z1 + 0.15, true);
    trap(s, x1 + 0.2, z1 + 0.35, false);
  }
  if (lv >= 3) {
    // Level 3: a tall drying rack in three tiers, poles and not boards, for the wind does half the work.
    const lr = streams(opts, 218).rnd;
    const rx = w - 0.16;
    const oak = vary(palette.timber, lr, 0.6);
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        for (const z of [0.18, 0.59, 1.0])
          for (const k of [-1, 1])
            rod(
              s,
              [
                [rx + k * 0.19, 0, z],
                [rx + k * 0.13, 1.2, z],
              ],
              0.018,
              vary(oak, lr, 0.8),
              { sides: 6, taper: 0.8, caps: true },
            );
        for (const [y, k] of [
          [0.43, 0.169],
          [0.76, 0.153],
          [1.09, 0.137],
        ] as const) {
          for (const z of [0.18, 0.59, 1.0])
            rod(
              s,
              [
                [rx - k - 0.03, y - 0.014, z],
                [rx + k + 0.03, y - 0.014, z],
              ],
              0.0105,
              oak,
              { sides: 5, caps: true },
            );
          for (const q of [-0.62, 0.62])
            rod(
              s,
              [
                [rx + q * k, y + 0.004, 0.12],
                [rx + q * k, y, 0.6],
                [rx + q * k, y + 0.004, 1.06],
              ],
              0.0095,
              vary(palette.wood, lr, 0.8),
              { sides: 5, caps: true },
            );
        }
        s.surface(SURFACE.plain);
        for (const [i, y] of [0.43, 0.76, 1.09].entries())
          for (let j = 0; j < 6; j++) {
            const q = (i + j) % 2 ? 0.62 : -0.62;
            const k = 0.169 - i * 0.016;
            hungFish(
              s,
              [rx + q * k, y - 0.006, 0.255 + j * 0.128 + (lr() - 0.5) * 0.02],
              [0, 0, 1],
              0.13 + lr() * 0.02,
              vary(0x9fb4bd, lr, 0.8),
              (lr() - 0.5) * 0.2,
            );
          }
      },
      () => {
        s.surface(SURFACE.timber);
        for (const z of [0.18, 1.0])
          for (const k of [-1, 1])
            farBox(
              s,
              rx + k * 0.16 - 0.017,
              0,
              z - 0.017,
              rx + k * 0.16 + 0.017,
              1.19,
              z + 0.017,
              oak,
              'b t',
            );
        for (const y of [0.43, 0.76, 1.09]) {
          farBox(s, rx - 0.15, y - 0.012, 0.12, rx + 0.15, y + 0.008, 1.06, palette.wood, 'b');
          for (const n of [-1, 1])
            s.quad([rx, y - 0.15, 0.24], [rx, y - 0.15, 0.92], [rx, y, 0.92], [rx, y, 0.24], 0x9fb4bd, [
              n,
              0,
              0,
            ]);
        }
      },
    );
    s.surface(SURFACE.plain);
    // The second boat: afloat at the stage's other side, or pulled up by the first.
    if (!shore.wet) {
      const red = vary(palette.accentRed, lr, 0.5);
      s.levels(
        () => rowboat(s, 2.09, 0, 1.56, false, red, lr),
        () => farBox(s, 1.95, 0.01, 1.2, 2.23, 0.1, 1.92, red),
      );
    }
  }
  if (c.sign) signBoard(s, front, doorU, 0.68, 0.32, 0.02, anchors);
  return { s, anchors };
}

// --- Storehouse ------------------------------------------------------------------------------------------

const STORE_YARD: [good: string, x: number, z: number][] = [
  ['logs', 0.6, 2.25],
  ['planks', 0.6, 2.72],
  ['stone', 2.4, 2.25],
  ['flour', 2.4, 2.72],
];
const STORE_CRATES: [good: string, x: number][] = [
  ['bread', 0.55],
  ['vegetables', 0.85],
  ['fish', 2.15],
  ['wheat', 2.45],
];

/** The paints a storehouse's boards have been given: honey, barn red, sage or a weathered blue. */
const STORE_BOARDS = [0xb98f63, 0xb0664e, 0x94a07c, 0x8fa3a6] as const;

/**
 * The town's warehouse: a stone undercroft shored up with buttresses, a boarded store over it, and the
 * lucam (the tall hoist housing on its front) standing over the loading platform, with a louvered vent
 * on the ridge to keep the grain sweet. A stair climbs its side to the loft, and from level 3 a wing of
 * heavy goods leans on the other.
 */
function storehouse(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, 2];
  const { rnd, look } = streams(opts, 19);
  const own = streams(opts, 419).look;
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.08, 1.85, w - 0.08, d - 0.06, EARTH, rnd);
  const z0 = 0.17;
  const z1 = 1.8;
  const doorU = ex + 0.5;
  // The stair stands on the side the door leaves room on.
  const x0 = 0.42;
  const x1 = w - 0.3;
  const material = c.roofMaterial ?? (look() < 0.5 ? 'tile' : 'slate');
  const boards = c.wall ?? vary(STORE_BOARDS[Math.floor(own() * STORE_BOARDS.length)]!, rnd, 0.4);
  const stone = vary(palette.stone, rnd, 0.6);
  const paint = c.accent ?? vary(paintOf(opts, 19, [0x7f9c68, 0xb0664e, 0x5f7f96]), rnd, 0.4);
  const oak = vary(palette.timber, rnd, 0.4);
  // A raised wall from level 2 (the lucam rides up with the eaves).
  const wallH = lv >= 3 ? 1.96 : lv >= 2 ? 1.84 : 1.24;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH,
    wall: 'stone',
    wallColor: stone,
    trim: oak,
    upper: { at: 0.66, wall: 'weatherboard', color: boards, jetty: 0.05 },
    roof: {
      shape: 'gable',
      material,
      color: vary(roofColor(c, material), rnd, 0.5),
      rise: lv >= 3 ? 1.12 : lv >= 2 ? 1.02 : 0.88,
      overhang: 0.17,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const upFront: Face = { dir: 'z+', plane: sh.outer[3] };
  plankDoors(s, front, doorU, 0.6, 0.42, { paint, frame: oak, o: 0.015, arch: vary(stone, rnd, 0.6) }, rnd);
  // A loading platform in front of the doors, on short posts, with a ramp for the barrows.
  s.surface(SURFACE.timber);
  s.rbox(doorU - 0.5, 0.05, z1 + 0.02, doorU + 0.5, 0.11, z1 + 0.3, vary(palette.wood, rnd, 0.5), 0.01);
  s.nearOnly(() => {
    for (const u of [doorU - 0.45, doorU + 0.45])
      s.box(u - 0.025, 0, z1 + 0.24, u + 0.025, 0.05, z1 + 0.29, oak);
  });
  s.surface(SURFACE.plain);
  // The lucam: from over the doors to near the ridge.
  const foot = 0.12 + 0.66 + 0.12;
  const half = (sh.roof.z1 - sh.roof.z0) / 2;
  const fall = (sh.roof.y1 - sh.roof.y0) / half;
  const peak = sh.ridge - 0.1;
  const hook = lucam(
    s,
    upFront,
    {
      u: doorU,
      w: 0.56,
      out: 0.24,
      foot,
      plate: sh.top + 0.26,
      peak,
      back: half - (sh.roof.z1 - sh.outer[3]) - (sh.ridge - peak) / fall + 0.12,
      wall: mixHex(boards, 0xfff4e0, 0.12),
      trim: oak,
      door: paint,
      roofMaterial: material,
      roofColor: sh.roof.color,
      doors: lv >= 2 ? [foot + 0.12, foot + 0.72] : [foot + 0.12],
    },
    rnd,
  );
  crateOf(s, 'vegetables', hook[0], hook[1] - 0.13, hook[2], rnd);
  const style = windowStyle(c, paint, { box: false, shutters: true });
  const upperY = 1.06;
  windowRow(
    s,
    upFront,
    x0,
    x1,
    upperY,
    style,
    rnd,
    anchors.lights!,
    [doorU, doorU - 0.2, doorU + 0.2],
    0.62,
    [0.18, 0.2],
    0.02,
  );
  for (const f of [
    { dir: 'x+', plane: sh.outer[2] },
    { dir: 'x-', plane: sh.outer[0] },
  ] as const)
    windowRow(s, f, z0, z1, upperY, style, rnd, anchors.lights!, [], 0.9, [0.18, 0.2], 0.02);
  // Buttresses at the corners and between the bays of the undercroft.
  for (const u of [x0 + 0.1, x1 - 0.1]) buttress(s, front, u, 0.13, 0.74, 0.12, stone, rnd);
  const right: Face = { dir: 'x+', plane: x1 };
  for (const u of lv >= 3 ? [z0 + 0.12] : [z0 + 0.12, (z0 + z1) / 2, z1 - 0.12])
    buttress(s, right, u, 0.13, 0.74, 0.12, stone, rnd);
  // The stair up the left side to a door in the store, and cordwood kept dry under its landing.
  const left: Face = { dir: 'x-', plane: x0 };
  const upLeft: Face = { dir: 'x-', plane: sh.outer[0] };
  outsideStair(s, left, z1 - 0.04, z0 + 0.12, 0.82, 0.3, 0.42, vary(palette.wood, rnd, 0.6), oak, false, rnd);
  s.detail(() =>
    plankDoors(s, upLeft, z0 + 0.34, 0.26, 1.3, { paint, frame: oak, o: 0.02, single: true }, rnd),
  );
  cordwood(s, left, z0 + 0.14, z0 + 0.54, 0.0, 0.46, 0.22, rnd);
  // The vent on the ridge, turned a little off the middle as if it had to miss a rafter.
  const vent = doorU < w / 2 ? x1 - 0.62 : x0 + 0.62;
  const tip = cupola(
    s,
    vent,
    (z0 + z1) / 2,
    sh.ridge - 0.12,
    0.13,
    0.26,
    mixHex(boards, 0xfff4e0, 0.35),
    sh.roof.color,
    material,
    rnd,
  );
  s.nearOnly(() => weathervane(s, tip[0], tip[1] + 0.12, tip[2]));
  anchors.lights!.push(wallLantern(s, facePoint(front, doorU - 0.46, 0.66, 0.015), [0, 0, 1]));
  // The yard: piles that grow with what the town has in store.
  for (const [good, x, z] of STORE_YARD) pileOf(s, good, level(opts, `stock:${good}`), x, 0, z, rnd);
  for (const [good, x] of STORE_CRATES) {
    const lv = level(opts, `stock:${good}`);
    if (lv > 0) crateOf(s, good, x, 0, z1 + 0.14, rnd);
    if (lv > 2) crateOf(s, good, x, 0.12, z1 + 0.14, rnd);
  }
  s.detail(() => {
    barrel(s, x1 - 0.34, 0, z1 + 0.16, rnd, 0.95);
    cartWheel(s, x0 + 0.36, 0.17, z1 + 0.075, 0.17, false, vary(palette.darkWood, rnd, 0.5));
    footFlowers(s, front, x1 - 0.24, x1 - 0.02, [palette.flowerA, palette.flowerB], rnd);
  });
  if (lv >= 2) {
    // Level 2: a whole upper storey, a row of loft windows on every side under the raised wall.
    const ur = streams(opts, 119).rnd;
    windowRow(
      s,
      upFront,
      x0,
      x1,
      1.62,
      style,
      ur,
      anchors.lights!,
      [doorU, doorU - 0.2, doorU + 0.2],
      0.62,
      [0.18, 0.2],
      0.02,
    );
    for (const f of [
      { dir: 'x+', plane: sh.outer[2] },
      { dir: 'x-', plane: sh.outer[0] },
    ] as const)
      windowRow(s, f, z0, z1, 1.62, style, ur, anchors.lights!, [], 0.9, [0.18, 0.2], 0.02);
  }
  if (lv >= 3) {
    // Level 3: a side wing in the yard, a lean-to bay with its own roof over the heavy goods.
    const lr = streams(opts, 219).rnd;
    leanTo(
      s,
      {
        x0: 1.9,
        z0: 1.95,
        x1: 2.96,
        z1: 2.96,
        lo: 1.05,
        hi: 1.6,
        high: 'x+',
        material,
        color: vary(roofColor(c, material), lr, 0.5),
        wall: vary(0xb68c64, lr, 0.4),
      },
      lr,
    );
  }
  if (c.sign) signBoard(s, front, doorU, 0.8, 0.5, 0.05, anchors);
  return { s, anchors };
}

// --- Market stall ----------------------------------------------------------------------------------------

const STALL_GOODS = ['bread', 'vegetables', 'fish', 'flour', 'wheat'];

/**
 * What a stallholder hangs along the front of the awning, at the height of a customer's nose: ropes of
 * onions, bunches of herbs, a copper pan, links of sausage, and in the middle a lantern for the evening.
 */
function hangings(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  y: number,
  z: number,
  rnd: () => number,
  lights: V3[],
): void {
  s.nearOnly(() => {
    beam(s, [x0 - 0.06, y - 0.03, z], [x1 + 0.06, y - 0.03, z], 0.01, palette.timber);
    const n = 5;
    const first = Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / (n - 1);
      const top = y - 0.04;
      if (i === 2) {
        rod(
          s,
          [
            [x, top, z],
            [x, top - 0.03, z],
          ],
          0.0026,
          palette.metal,
          { sides: 3 },
        );
        smallLantern(
          s,
          flameBox(x - 0.024, top - 0.124, z - 0.024, x + 0.024, top - 0.066, z + 0.024),
          palette.metal,
          true,
        );
        lights.push([x, top - 0.1, z]);
        continue;
      }
      const kind = (first + i) % 4;
      const drop = 0.05 + 0.03 * rnd();
      rod(
        s,
        [
          [x, top, z],
          [x, top - drop, z],
        ],
        0.0028,
        ROPE,
        { sides: 3 },
      );
      const foot = top - drop;
      if (kind === 0) {
        // A string of onions, plaited by their necks.
        rod(
          s,
          [
            [x, foot, z],
            [x, foot - 0.12, z],
          ],
          0.0065,
          0xc9ab6c,
          { sides: 5, taper: 0.6 },
        );
        for (let k = 0; k < 7; k++) {
          const a = k * 2.2;
          globe(
            s,
            x + Math.cos(a) * 0.017,
            foot - 0.02 - k * 0.018,
            z + Math.sin(a) * 0.017,
            0.0175,
            0.92,
            vary(k % 4 === 1 ? 0xa8506a : 0xd0944a, rnd, 0.9),
            0xe9d2a0,
            6,
          );
        }
      } else if (kind === 1) {
        // A bunch of herbs, heads down.
        const green = vary(0x7fa05a, rnd, 1);
        s.surface(SURFACE.plain);
        rod(
          s,
          [
            [x, foot + 0.004, z],
            [x, foot - 0.03, z],
          ],
          0.0105,
          0x9a8a5c,
          { sides: 6, taper: 0.8 },
        );
        for (let k = 0; k < 9; k++) {
          const a = k * 0.7 + rnd() * 0.3;
          const [c, d] = [Math.cos(a), Math.sin(a)];
          const [r, l] = [0.02 + rnd() * 0.02, 0.085 + rnd() * 0.035];
          const q: V3 = [x + c * r, foot - l, z + d * r];
          for (const m of [-1, 1])
            s.tri(
              [x - d * 0.004, foot - 0.02, z + c * 0.004],
              [x + c * r * 0.8 - d * 0.013, foot - l * 0.62, z + d * r * 0.8 + c * 0.013],
              q,
              k % 3 ? green : 0x9f86c8,
              [c * m, 0.2, d * m],
            );
        }
      } else if (kind === 2) {
        // A copper pan, its inside bright.
        const c = 0xc4753a;
        s.surface(SURFACE.zinc);
        rod(
          s,
          [
            [x, foot, z],
            [x, foot - 0.075, z],
          ],
          0.0052,
          tone(c, -0.3),
          { sides: 4 },
        );
        const o: V3 = [x, foot - 0.108, z];
        const m = 12;
        const at = (j: number, r: number, k: number): V3 => [
          o[0] + Math.cos((j / m) * 6.283) * r,
          o[1] + Math.sin((j / m) * 6.283) * r,
          o[2] + k,
        ];
        for (let j = 0; j < m; j++) {
          const h = ((j + 0.5) / m) * 6.283;
          const n: V3 = [Math.cos(h), Math.sin(h), 0];
          s.quad(
            at(j, 0.04, 0.012),
            at(j + 1, 0.04, 0.012),
            at(j + 1, 0.032, -0.014),
            at(j, 0.032, -0.014),
            c,
            n,
          );
          s.quad(
            at(j, 0.037, 0.012),
            at(j + 1, 0.037, 0.012),
            at(j + 1, 0.031, -0.01),
            at(j, 0.031, -0.01),
            tone(c, 0.3),
            [-n[0], -n[1], 0.6],
          );
          s.quad(
            at(j, 0.04, 0.012),
            at(j + 1, 0.04, 0.012),
            at(j + 1, 0.037, 0.012),
            at(j, 0.037, 0.012),
            tone(c, 0.44),
            [0, 0, 1],
          );
          s.tri(
            [o[0], o[1], o[2] - 0.01],
            at(j, 0.031, -0.01),
            at(j + 1, 0.031, -0.01),
            tone(c, 0.2),
            [0, 0, 1],
          );
          s.tri(
            [o[0], o[1], o[2] - 0.0145],
            at(j, 0.032, -0.014),
            at(j + 1, 0.032, -0.014),
            tone(c, -0.1),
            [0, 0, -1],
          );
        }
        s.surface(SURFACE.plain);
      } else
        for (let k = 0; k < 3; k++)
          globe(s, x, foot - 0.026 - k * 0.046, z, 0.0125, 2, vary(0x9c4a34, rnd, 0.7), 0xc4785a, 6);
    }
  });
}

/** A pair of scales in brass on the counter, a weight in one pan. */
function scales(s: ShapeBuilder, x: number, y: number, z: number): void {
  const brass = 0xc8963e;
  s.surface(SURFACE.zinc);
  const turned = (r: number, h: number, hex = brass): readonly [number, number, number] => [r, y + h, hex];
  lathe(
    s,
    [
      turned(0.034, 0, tone(brass, -0.3)),
      turned(0.034, 0.008),
      turned(0.009, 0.018, tone(brass, 0.2)),
      turned(0.007, 0.11),
      turned(0.0115, 0.118, tone(brass, 0.3)),
      turned(0, 0.13),
    ],
    7,
    { x, z },
  );
  const tip = 0.012;
  rod(
    s,
    [
      [x - 0.066, y + 0.112 + tip, z],
      [x, y + 0.118, z],
      [x + 0.066, y + 0.112 - tip, z],
    ],
    0.0042,
    brass,
    { sides: 4, caps: true },
  );
  for (const k of [-1, 1]) {
    const [px, top] = [x + k * 0.066, y + 0.112 - k * tip];
    const pan = top - 0.064;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      rod(
        s,
        [
          [px, top, z],
          [px + Math.cos(a) * 0.028, pan, z + Math.sin(a) * 0.028],
        ],
        0.0016,
        tone(brass, -0.2),
        { sides: 3 },
      );
    }
    lathe(
      s,
      [
        [0.012, pan - 0.009, tone(brass, -0.2)],
        [0.031, pan, tone(brass, 0.3)],
        [0.026, pan - 0.002, brass],
        [0, pan - 0.006, brass],
      ],
      8,
      { x: px, z },
    );
    if (k > 0)
      lathe(
        s,
        [
          [0.011, pan - 0.004, 0x5c6168],
          [0.01, pan + 0.016, 0x7b8087],
          [0.004, pan + 0.02, 0x5c6168],
          [0.006, pan + 0.027, 0x7b8087],
          [0, pan + 0.029, 0x7b8087],
        ],
        6,
        { x: px, z },
      );
    else
      for (const [dx, dz] of [
        [-0.01, 0.004],
        [0.01, -0.006],
      ] as const)
        s.blob(px + dx, pan + 0.009, z + dz, 0.012, 0.011, 0.012, 0xc7432f, 0);
  }
  s.surface(SURFACE.plain);
}

function marketStall(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [1, 2];
  const { rnd, look } = streams(opts, 20);
  const c = customOf(opts);
  const lv = levelOf(opts);
  const { s, anchors } = start(opts);
  const accent =
    c.accent ?? [palette.accentRed, palette.teal, palette.navy, palette.mustard][Math.floor(look() * 4)]!;
  const x0 = 0.1;
  const x1 = w - 0.1;
  const z0 = 0.2;
  const z1 = d - 0.22;
  // Posts: taller at the back so the awning slopes toward the customers.
  // From level 2 the stall is a long two-bay stall under a canopy standing much higher, so it
  // reads bigger than a level 1 stall from the default camera.
  const up = lv >= 2 ? 0.4 : 0;
  const back = 1.05 + up;
  const frontH = 0.86 + up;
  const zm = (z0 + z1) / 2;
  const oak = vary(palette.timber, rnd, 0.6);
  for (const [x, z, h] of [
    [x0, z0, back],
    [x1, z0, back],
    [x0, z1, frontH],
    [x1, z1, frontH],
  ] as const)
    stallPost(s, x, z, 0, h, oak, 0.05);
  // Awning in stripes with a scalloped edge (cloth).
  const n = 6;
  const stripes: readonly [number, number] = [accent, palette.white];
  const [ax0, ax1] = [x0 - 0.06, x1 + 0.06];
  if (lv < 2)
    awning(s, {
      x0: ax0,
      x1: ax1,
      zb: z0 - 0.08,
      yb: back + 0.03,
      zf: z1 + 0.16,
      yf: frontH + 0.02,
      colors: stripes,
    });
  else {
    // Two bays: the back bay slopes from the back posts to a middle post, then the front bay steps up
    // a hand's width and slopes on to the customers, each with its own scalloped edge.
    awning(s, {
      x0: ax0,
      x1: ax1,
      zb: z0 - 0.08,
      yb: back + 0.02,
      zf: zm + 0.04,
      yf: back - 0.2,
      colors: stripes,
    });
    awning(s, {
      x0: ax0,
      x1: ax1,
      zb: zm + 0.04,
      yb: back - 0.08,
      zf: z1 + 0.16,
      yf: frontH + 0.02,
      colors: stripes,
    });
    // The middle posts, and the riser between the bays.
    for (const x of [x0, x1]) beam(s, [x, 0, zm], [x, back - 0.1, zm], 0.025, palette.timber);
    s.box(x0 - 0.06, back - 0.28, zm + 0.03, x1 + 0.06, back - 0.08, zm + 0.05, palette.white);
    if (lv >= 3) {
      // Level 3: a second, higher tier over the back bay, a small gabled canopy on tall posts.
      const eave = back + 0.42;
      const ridge = back + 0.66;
      const za = z0 - 0.1;
      const zb = zm + 0.12;
      const xm = (x0 + x1) / 2;
      for (const [x, z] of [
        [x0, z0],
        [x1, z0],
        [x0, zm],
        [x1, zm],
      ] as const)
        beam(s, [x, back - 0.1, z], [x, eave, z], 0.025, palette.timber);
      for (let i = 0; i < n; i++) {
        const za2 = za + ((zb - za) * i) / n;
        const zb2 = za + ((zb - za) * (i + 1)) / n;
        const hex = i % 2 === 0 ? palette.white : accent;
        panel(s, [x0 - 0.08, eave, za2], [x0 - 0.08, eave, zb2], [xm, ridge, zb2], [xm, ridge, za2], hex);
        panel(s, [x1 + 0.08, eave, zb2], [x1 + 0.08, eave, za2], [xm, ridge, za2], [xm, ridge, zb2], hex);
      }
      // The gable ends, boarded, and the ridge beam.
      for (const z of [za, zb]) {
        panel(s, [x0 - 0.08, eave, z], [x1 + 0.08, eave, z], [xm, ridge, z], [xm, ridge, z], palette.timber);
      }
      s.box(xm - 0.015, ridge - 0.01, za, xm + 0.015, ridge + 0.015, zb, palette.timber);
    }
  }
  s.surface(SURFACE.plain);
  // The counter with a cloth and the goods on show, then crates and a barrel behind.
  const cz0 = z1 - 0.3;
  const cz1 = z1 + 0.02;
  counter(
    s,
    { x0: x0 + 0.02, x1: x1 - 0.02, z0: cz0, z1: cz1, y0: 0, y1: 0.38, cloth: vary(accent, rnd, 0.5) },
    rnd,
  );
  const shown = STALL_GOODS.map((g) => [g, level(opts, `stock:${g}`)] as const).filter(([, lv]) => lv > 0);
  const display = shown.length > 0 ? shown.slice(0, 3) : ([['vegetables', 1]] as const);
  display.forEach(([good, lv], i) => {
    const x =
      display.length === 1 ? (x0 + x1) / 2 : x0 + 0.14 + (i * (x1 - x0 - 0.28)) / (display.length - 1);
    tray(s, good, x, 0.383, (cz0 + cz1) / 2 + 0.01, lv, rnd, display.length > 2 ? 0.98 : 1.16);
  });
  s.nearOnly(() => {
    // What did not fit on it, under it, seen past the cloth's ends; and the scales.
    if (display.length < 3) scales(s, x1 - 0.13, 0.383, (cz0 + cz1) / 2);
  });
  crateOf(s, display[0]![0], x0 + 0.2, 0, z0 + 0.2, rnd);
  barrel(s, x1 - 0.16, 0, z0 + 0.22, rnd, 0.9);
  hangings(
    s,
    x0 + 0.08,
    x1 - 0.08,
    frontH - 0.02,
    z1 + 0.06,
    seeded((opts?.seed ?? 1) * 4447 + 20),
    anchors.lights!,
  );
  // A chalkboard at the front corner.
  const bx = x1 + 0.02;
  const bz = z1 + 0.28;
  beam(s, [bx - 0.08, 0, bz + 0.05], [bx, 0.34, bz], 0.008, palette.wood);
  beam(s, [bx + 0.08, 0, bz + 0.05], [bx, 0.34, bz], 0.008, palette.wood);
  s.box(bx - 0.1, 0.12, bz + 0.025, bx + 0.1, 0.3, bz + 0.035, palette.timber);
  s.box(bx - 0.085, 0.135, bz + 0.035, bx + 0.085, 0.285, bz + 0.04, 0x2f3a33);
  for (const [y, l] of [
    [0.25, 0.12],
    [0.21, 0.08],
    [0.17, 0.1],
  ] as const)
    s.box(bx - l / 2, y - 0.006, bz + 0.04, bx + l / 2, y + 0.006, bz + 0.043, palette.white);
  flowerPot(s, x0 - 0.02, 0, z1 + 0.18, rnd);
  if (lv >= 2) {
    // Level 2: a back shelf of goods along the whole wall and a tower of crates.
    const lr = streams(opts, 120).rnd;
    s.box(x0 + 0.04, 0.0, z0 + 0.02, x1 - 0.04, 0.03, z0 + 0.14, palette.timber);
    for (const sy of [0.04, 0.4, 0.74])
      s.box(x0 + 0.04, sy, z0 + 0.02, x1 - 0.04, sy + 0.03, z0 + 0.14, vary(palette.wood, lr, 0.5));
    for (const x of [x0 + 0.05, x1 - 0.05])
      s.box(x - 0.02, 0, z0 + 0.02, x + 0.02, 0.77, z0 + 0.14, palette.timber);
    // Canisters and jars with their lids on, no two alike.
    const hues = [accent, 0xe2c25a, 0x7fae4e, palette.plasterCream, 0xc8553d, 0x6f9a94];
    s.nearOnly(() => {
      for (const sy of [0.07, 0.43])
        for (let i = 0; i < 6; i++) {
          const x = x0 + 0.105 + (i * (x1 - x0 - 0.21)) / 5;
          const c = vary(hues[(i * 2 + (sy > 0.2 ? 3 : 0)) % hues.length]!, lr, 0.6);
          const [r, h] = [0.042 + lr() * 0.01, 0.1 + lr() * 0.07];
          const y = sy;
          lathe(
            s,
            [
              [r * 0.9, y, tone(c, -0.2)],
              [r, y + 0.012, c],
              [r, y + h * 0.78, tone(c, 0.08)],
              [r * 0.8, y + h * 0.86, c],
              [r * 0.9, y + h * 0.88, tone(c, 0.4)],
              [r * 0.82, y + h * 0.98, tone(c, 0.3)],
              [0, y + h, tone(c, 0.3)],
            ],
            8,
            { x, z: z0 + 0.082 },
          );
        }
    });
    // The counter turns the corner and runs back along the right side into the middle bay, its own
    // baskets of goods on it, with crates and a barrel along the left side.
    const sz0 = zm - 0.12;
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        for (const z of [sz0 + 0.05, (sz0 + cz0) / 2, cz0 - 0.05])
          for (const x of [x1 - 0.28, x1 - 0.05])
            rod(
              s,
              [
                [x, 0, z],
                [x, 0.36, z],
              ],
              0.016,
              palette.timber,
              { sides: 5 },
            );
        for (let i = 0; i < 3; i++)
          block(
            s,
            [x1 - 0.265 + i * 0.1, 0.368, (sz0 + cz0) / 2 + 0.01],
            [0.0485, 0.011, (cz0 - sz0) / 2 + 0.02],
            vary(palette.wood, lr, 0.9),
            lr,
            { soft: 0.006, wear: 0.4, noBase: false },
          );
      },
      () => farBox(s, x1 - 0.31, 0.05, sz0 - 0.01, x1 - 0.01, 0.38, cz0 + 0.03, palette.wood),
    );
    s.surface(SURFACE.plain);
    for (let i = 0; i < 2; i++) {
      const bz = sz0 + 0.14 + i * 0.5 * (cz0 - sz0 - 0.28);
      tray(s, i ? 'apples' : 'vegetables', x1 - 0.16, 0.38, bz, 4, lr, 0.98);
    }
    s.detail(() => {
      crateOf(s, display[1 % display.length]![0], x0 + 0.2, 0, zm + 0.12, lr);
      barrel(s, x0 + 0.17, 0, zm + 0.42, lr, 0.9);
      for (let k = 0; k < 3; k++) crateOf(s, display[0]![0], x1 - 0.2, k * 0.12, z0 + 0.5, lr);
      for (let k = 0; k < 2; k++)
        crateOf(s, display[1 % display.length]![0], x0 + 0.2, k * 0.12, z0 + 0.5, lr);
    });
  }
  if (lv >= 3) {
    // Level 3: a tall pole at the front corner with a painted hanging sign, bunting up to the second tier.
    const lr = streams(opts, 220).rnd;
    const px = x1 + 0.1;
    const pz = z1 + 0.2;
    s.box(px - 0.03, 0, pz - 0.03, px + 0.03, 1.95, pz + 0.03, palette.timber);
    s.box(px - 0.4, 1.7, pz - 0.015, px, 1.74, pz + 0.015, palette.wood);
    s.box(px - 0.4, 1.4, pz - 0.015, px - 0.36, 1.74, pz + 0.015, palette.timber);
    s.rbox(px - 0.58, 1.34, pz - 0.03, px - 0.2, 1.62, pz + 0.03, accent, 0.012);
    s.box(px - 0.54, 1.38, pz + 0.03, px - 0.24, 1.58, pz + 0.04, palette.paper);
    s.blob(px - 0.39, 1.48, pz + 0.045, 0.07, 0.05, 0.01, vary(0xd9a24a, lr, 0.5), 0);
    // Bunting from the pole top to the back post, little flags hanging from the string.
    const a: V3 = [px, 1.92, pz];
    const b: V3 = [x0 - 0.08, back + 0.42, zm + 0.12];
    beam(s, a, b, 0.008, palette.timber);
    s.nearOnly(() => {
      for (let i = 1; i < 7; i++) {
        const f = i / 7;
        const fx = a[0] + (b[0] - a[0]) * f;
        const fy = a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 0.04;
        const hex = [accent, palette.white, 0xe2c25a][i % 3]!;
        panel(
          s,
          [fx - 0.035, fy, a[2] + (b[2] - a[2]) * f],
          [fx + 0.035, fy, a[2] + (b[2] - a[2]) * f],
          [fx, fy - 0.09, a[2] + (b[2] - a[2]) * f],
          [fx, fy - 0.09, a[2] + (b[2] - a[2]) * f],
          hex,
        );
      }
    });
  }
  if (c.sign) {
    s.box(x0, frontH - 0.02, z1 + 0.15, x1, frontH + 0.0, z1 + 0.17, palette.timber);
    anchors.sign = {
      center: [(x0 + x1) / 2, frontH - 0.12, z1 + 0.175],
      normal: [0, 0, 1],
      width: x1 - x0 - 0.1,
      height: 0.13,
    };
    s.box(x0 + 0.03, frontH - 0.2, z1 + 0.15, x1 - 0.03, frontH - 0.04, z1 + 0.17, palette.paper);
  }
  return { s, anchors };
}

// --- Builder's yard ------------------------------------------------------------------------------------------

/** The builders' sign: a white board with a saw and a hammer crossed on it. Near only. */
function tradeBoard(s: ShapeBuilder, f: Face, u: number, y: number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.paintedWood);
    faceBox(s, f, u - 0.25, y - 0.12, 0, u + 0.25, y + 0.12, 0.018, palette.navy, true);
    faceBox(s, f, u - 0.23, y - 0.1, 0.01, u + 0.23, y + 0.1, 0.024, palette.paper, true);
    const p = (a: number, b: number): V3 => facePoint(f, u + a, y + b, 0.03);
    const n: V3 = [0, 0, 1];
    // The saw: a long blade tapering to its toe, and its handle.
    s.surface(SURFACE.zinc);
    s.quad(p(-0.1, -0.055), p(0.16, 0.05), p(0.155, 0.075), p(-0.125, 0.0), 0x8f9aa3, n);
    s.surface(SURFACE.woodGrain);
    s.quad(p(-0.17, -0.085), p(-0.1, -0.055), p(-0.125, 0.005), p(-0.18, -0.02), palette.wood, n);
    // The hammer over it.
    s.quad(p(0.115, -0.09), p(0.135, -0.075), p(-0.085, 0.065), p(-0.1, 0.045), palette.darkWood, n);
    s.surface(SURFACE.wroughtIron);
    s.quad(p(-0.14, 0.015), p(-0.105, -0.005), p(-0.045, 0.085), p(-0.08, 0.1), palette.metal, n);
    s.surface(SURFACE.plain);
  });
}

function buildersYard(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const { rnd } = streams(opts, 21);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  groundPatch(s, 0.06, 0.95, w - 0.06, d - 0.06, EARTH, rnd);
  // The workshop: a long open-fronted hall along the back, posts on stone pads with braces cut from
  // crooked boughs, a boarded gable over the middle to carry the trade's sign, and a vent for the glue pot.
  const x0 = 0.12;
  const x1 = w - 0.12;
  const z0 = 0.1;
  const z1 = 1.0;
  const plate = 0.92;
  const oak = palette.timber;
  const own = seeded((opts?.seed ?? 1) * 4649 + 21);
  const boardColor = c.wall ?? vary(0xb68c64, rnd, 0.4);
  const material = c.roofMaterial ?? 'shingle';
  const roof: RoofSpec = {
    shape: 'gable',
    material,
    x0: x0 - 0.08,
    z0: z0 - 0.08,
    x1: x1 + 0.08,
    z1: z1 + 0.18,
    y0: plate - 0.08,
    y1: plate + 0.66,
    color: vary(roofColor(c, material, paintOf(opts, 21, [0x7d6a55, 0x8a857c, 0x7f8a64])), rnd, 0.5),
    trim: oak,
    ridgeAlongX: true,
    rnd,
  };
  s.surface(SURFACE.timber);
  s.levels(
    () => {
      const n = 11;
      for (let i = 0; i < n; i++) {
        const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
        s.box(a + 0.003, 0, z0, b - 0.003, plate, z0 + 0.05, vary(boardColor, rnd, 1.1), 'tb');
      }
    },
    () => s.box(x0, 0, z0, x1, plate, z0 + 0.05, boardColor, 'tb'),
  );
  // The ends are boarded halfway along, and right up into the gables.
  for (const [x, side] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    s.box(x - 0.025, 0, z0, x + 0.025, plate, z0 + 0.5, vary(boardColor, rnd, 0.6), 'tb');
    s.box(x - 0.03, 0, z0 + 0.47, x + 0.03, plate, z0 + 0.53, oak, 'tb');
    s.quad(
      [x + side * 0.01, plate - 0.04, z0],
      [x + side * 0.01, plate - 0.04, z1],
      [x + side * 0.01, plate + 0.02, z1],
      [x + side * 0.01, plate + 0.02, z0],
      oak,
      [side, 0, 0],
    );
  }
  gableEnds(s, roof, x0, z0, x1, z1, plate, boardColor);
  const posts = [x0 + 0.03, x0 + (x1 - x0) * 0.31, x0 + (x1 - x0) * 0.69, x1 - 0.03];
  const zp = z1 - 0.04;
  posts.forEach((x, k) => {
    s.surface(SURFACE.timber);
    s.box(x - 0.036, 0.06, zp - 0.036, x + 0.036, plate, zp + 0.036, oak, 'tb');
    s.nearOnly(() => {
      for (const dir of [-1, 1]) {
        if ((k === 0 && dir < 0) || (k === 3 && dir > 0)) continue;
        beam(s, [x + dir * 0.02, plate - 0.3, zp], [x + dir * 0.09, plate - 0.13, zp], 0.02, oak);
        beam(s, [x + dir * 0.09, plate - 0.13, zp], [x + dir * 0.24, plate - 0.03, zp], 0.02, oak);
      }
      s.surface(SURFACE.stone);
      s.rbox(x - 0.07, 0, zp - 0.07, x + 0.07, 0.065, zp + 0.07, vary(palette.stone, rnd, 0.8), 0.015);
    });
  });
  s.surface(SURFACE.timber);
  s.box(x0 - 0.02, plate - 0.045, zp - 0.04, x1 + 0.02, plate + 0.03, zp + 0.04, oak);
  s.surface(SURFACE.plain);
  roofPart(s, roof);
  const mid = w / 2;
  const front: Face = { dir: 'z+', plane: z1 };
  lucam(
    s,
    front,
    {
      u: mid,
      w: 0.92,
      out: 0.08,
      foot: plate - 0.02,
      plate: plate + 0.22,
      peak: plate + 0.62,
      back: 0.5,
      wall: vary(boardColor, own, 0.6),
      trim: oak,
      door: oak,
      roofMaterial: material,
      roofColor: roof.color,
      doors: [],
    },
    own,
  );
  if (!c.sign) tradeBoard(s, { dir: 'z+', plane: z1 + 0.08 }, mid, plate + 0.17);
  cupola(
    s,
    x0 + (x1 - x0) * 0.2,
    (roof.z0 + roof.z1) / 2,
    roof.y1 - 0.06,
    0.08,
    0.17,
    mixHex(palette.wood, palette.white, 0.35),
    roof.color,
    material,
    own,
  );
  // The bench: a thick top on trestles, a shelf of offcuts under it, a vise at one end and shavings below.
  s.surface(SURFACE.timber);
  s.box(0.38, 0.27, 0.26, 1.42, 0.315, 0.52, vary(palette.wood, rnd, 0.5));
  s.nearOnly(() => {
    for (const x of [0.46, 1.3])
      for (const z of [0.3, 0.48]) s.box(x - 0.022, 0, z - 0.022, x + 0.022, 0.27, z + 0.022, oak, 'tb');
    s.box(0.44, 0.09, 0.29, 1.32, 0.11, 0.49, vary(palette.wood, rnd, 0.8));
    s.box(1.18, 0.2, 0.52, 1.34, 0.3, 0.56, vary(palette.darkWood, rnd, 0.5));
    s.surface(SURFACE.woodGrain);
    s.box(0.52, 0.11, 0.33, 0.96, 0.17, 0.43, vary(GOOD_COLORS.plank, rnd, 0.6), 'b');
    s.box(0.6, 0.315, 0.32, 0.92, 0.335, 0.4, vary(GOOD_COLORS.plank, rnd, 0.6), 'b');
  });
  s.surface(SURFACE.plain);
  for (const [x, l] of [
    [0.6, 0.3],
    [0.9, 0.22],
    [1.15, 0.26],
  ] as const) {
    s.box(x - 0.012, 0.55, z0 + 0.065, x + 0.012, 0.55 + l, z0 + 0.08, palette.wood);
    s.box(x - 0.04, 0.55 + l - 0.04, z0 + 0.065, x + 0.04, 0.55 + l, z0 + 0.09, palette.metal);
  }
  barrel(s, 2.3, 0, 0.4, rnd);
  barrel(s, 2.48, 0, 0.5, rnd, 0.85);
  // The yard: timber and stone ready for the next job, sawhorses, a gantry with a hanging block.
  pileOf(s, 'planks', Math.max(1, level(opts, 'stock:planks')), 0.55, 0, 1.45, rnd);
  pileOf(s, 'logs', Math.max(1, level(opts, 'stock:logs')), 0.55, 0, 2.35, rnd);
  pileOf(s, 'stone', Math.max(1, level(opts, 'stock:stone')), 2.45, 0, 2.55, rnd);
  sawhorse(s, 1.72, 1.26, true, rnd);
  sawhorse(s, 2.12, 1.26, true, rnd);
  s.surface(SURFACE.woodGrain);
  s.box(1.55, 0.22, 1.22, 2.3, 0.245, 1.32, vary(GOOD_COLORS.plank, rnd, 0.5));
  s.surface(SURFACE.plain);
  // The crane that puts up the town's walls, and the next house's frame pegged together to see if it fits.
  treadwheelCrane(s, 2.42, 1.92, 1.9, 2.42, 1.34, rnd);
  openFrame(s, 0.98, 1.62, 1.52, 2.3, 0.5, 0.36, 0xcfa673, rnd);
  ladder(s, [x1 - 0.2, 0, z1 + 0.28], [x1 - 0.2, plate - 0.02, z1 + 0.03], [1, 0, 0]);
  if (c.sign) signBoard(s, { dir: 'z+', plane: z1 + 0.08 }, mid, plate + 0.16, 0.6, 0.02, anchors);
  return { s, anchors };
}

export const bakeryKit = kit('bakery', bakery);
export const buildersYardKit = kit('builders-yard', buildersYard);
export const farmhouseKit = kit('farmhouse', farmhouse);
export const fishersHutKit = kit('fishers-hut', fishersHut);
export const forestersLodgeKit = kit('foresters-lodge', forester);
export const marketStallKit = kit('market-stall', marketStall);
export const quarryKit = kit('quarry', quarry);
export const sawpitKit = kit('sawpit', sawpit);
export const storehouseKit = kit('storehouse', storehouse);
export const vegetablePlotKit = kit('vegetable-plot', vegetablePlot);
export const woodcutterKit = kit('woodcutter', woodcutter);
