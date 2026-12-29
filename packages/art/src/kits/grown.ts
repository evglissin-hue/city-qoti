// Grown buildings (docs/spec/13-ledger.md, Zoning and growth; 12-hearth.md, District styles).
// Lots grow cottages, Craftsfolk townhouses, shops with flats above, small workshops and
// farmsteads, each in its district's style and fitted to its lot (2x2 to 3x3, entrance toward the
// road). A home keeps its seed when it upgrades in place, so the townhouse wears the cottage's
// walls, roof and paint, just taller and finer. Runtime detail arrives in params like the I1 kits
// ('make' names the good a grown craft or farm is making, 'out:<good>' its output pile).
import type { ShapeBuilder } from '../geometry';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { spotHash } from '../homeCodes';
import { palette, palette2 } from '../palette';
import { DRESS } from '../panes';
import { SURFACE } from '../surface';
import { beam, cylX } from '../shapes';
import {
  cornerDressing,
  cornerWindows,
  cottageChoices,
  type CottageChoices,
  cottageOf,
  floorsOf,
  floorStyle,
  houseKit,
  shell,
  signBoard,
  stringCourses,
  windowRow,
  type Built,
} from './buildings';
import {
  bayWindow,
  flowerBorder,
  gardenEdge,
  hen,
  ironBalcony,
  ivyPart,
  leanToPart,
  postAndRail,
  pump,
  shopfront,
  trough,
  vegRows,
  washingLine,
} from './details';
import { agedOf, districtLook, eraLook, seasonedRoof, VILLAGE_MIX, type DistrictLook } from './district';
import { eraSet, eraSetOf } from './era';
import {
  eraRise,
  fitRow,
  ROW_EAVES,
  ROW_NATIVE_STOREYS,
  rowEra,
  rowOf,
  STOREY_H,
  storeyLift,
  storeysOf,
  type Row,
} from './rows';
import { orchardTree, YARD_TREES } from './village';
import { crateOf, GOOD_COLORS, pileOf } from './goods';
import {
  awningPart,
  chimneyPart,
  claddingDepth,
  doorPart,
  dressingsOf,
  faceBox,
  facePoint,
  hangingSign,
  holdFrames,
  porchPart,
  releaseFrames,
  windowPart,
  type DoorExtras,
  type DoorKind,
  type Face,
  type WallMaterial,
  type WallSpec,
  type WindowStyle,
  kitBuilder,
  wallsOf,
  wallSurface,
  WALL_JITTER,
  paneBetween,
} from './parts';
import { cornerClimber, doorRose, shrub, wallGarden } from './blooms';
import {
  characterOf,
  finials,
  gableFits,
  gablePlace,
  gallery,
  homeGable,
  outsideStack,
  slopeDormer,
  STACK_OUT,
  turret,
  TURRET_BRIM,
} from './massing';
import { barrel, bench, flowerPot, hayBale, sawhorse, wallLantern, weathervane } from './props';
import { letterOn, SHOP_WORDS, stepBoard, waresOf } from './shopWindow';
import { chairOf } from './trades';
import { roofColor, FLOWERS } from './style';
import type { Kit, KitBuildOptions } from './types';

// --- Looks --------------------------------------------------------------------------------------

/**
 * The look of a home: its district's when it grew in one, otherwise the cottage's own seeded
 * choices (so a hand-placed cottage still keeps its walls and colors when it becomes a townhouse).
 */
export function homeLook(opts: KitBuildOptions | undefined, salt: number): DistrictLook {
  const d = districtLook(opts, salt);
  if (d) return d;
  const ch = cottageChoices(opts);
  const tone = seeded((opts?.seed ?? 1) * 53 + 7);
  const upper: WallMaterial = ch.wallMat === 'plaster' ? 'plaster' : 'timber';
  return eraLook(homeMix(opts, ch, tone, upper, salt), eraSetOf(opts));
}

function homeMix(
  opts: KitBuildOptions | undefined,
  ch: CottageChoices,
  tone: () => number,
  upper: WallMaterial,
  salt: number,
): DistrictLook {
  return {
    style: VILLAGE_MIX,
    wall: ch.wallMat,
    upper,
    wallColor: ch.wallColor,
    upperColor: ch.c.wall ?? (ch.wallMat === 'stone' ? vary(ch.plaster, tone, 0.5) : ch.wallColor),
    plaster: ch.plaster,
    roofShape: ch.shape,
    roofMaterial: ch.material,
    roofColor: vary(roofColor(ch.c, ch.material, seasonedRoof(opts?.seed ?? 1, ch.material)), tone, 0.6),
    accent: ch.accent,
    trim: vary(palette.timber, tone, 0.4),
    frame: palette.white,
    windowBoxes: ch.c.windowBoxes ?? true,
    shutters: ch.c.shutters ?? true,
    chimney: ch.c.chimney ?? true,
    ivy: agedOf(opts) >= 2,
    porch: ch.porch,
    leanTo: false,
    dormer: ch.look() < 0.4,
    bench: true,
    garden: null,
    rnd: seeded((opts?.seed ?? 1) * 7 + salt * 131 + 11),
    look: seeded((opts?.seed ?? 1) * 389 + salt * 17 + 29),
    custom: ch.c,
  };
}

export function windowsOf(L: DistrictLook, box = L.windowBoxes): WindowStyle {
  // Stone sills and lintels on brick and stone fronts (both floors of masonry).
  const masonry = (m: WallMaterial): boolean => m === 'brick' || m === 'stone';
  const dress = masonry(L.wall) && masonry(L.upper) ? dressingsOf(L.wall, L.frame) : {};
  const bloom = L.custom.windowFlowers;
  return {
    frame: L.frame,
    shutter: L.shutters ? L.accent : null,
    box,
    flowers: bloom === null ? FLOWERS : [bloom],
    ...dress,
  };
}

/**
 * A side wall's windows: one in the middle, or a full row on a corner house's street side
 * (`street`), so a corner dresses both its faces.
 */
function sideWindows(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  style: WindowStyle,
  rnd: () => number,
  lights: V3[],
  o: number,
  street: boolean,
  size: [number, number] = [0.18, 0.2],
): void {
  if (street) windowRow(s, f, u0, u1, y, { ...style, box: true }, rnd, lights, [], 0.5, size, o);
  else windowPart(s, f, (u0 + u1) / 2, y, size[0], size[1], style, rnd, lights, o);
}

/** What dresses a home's front door: a fanlight in brick and stone, a hood on timber. */
function doorExtras(L: DistrictLook): DoorExtras {
  if (L.wall === 'brick' || L.wall === 'stone') return { fanlight: true };
  if (L.wall === 'timber' && !L.porch) return { hood: L.trim };
  return {};
}

/** True for a home in one of the Age of Steam's own styles: a formal front, its ridge along the street. */
function formalFront(s: ShapeBuilder): boolean {
  const flavor = eraSet(s)?.flavor;
  return flavor === 'terrace' || flavor === 'crescent';
}

export function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function doorKind(L: DistrictLook, look: () => number): DoorKind {
  const r = look();
  if (L.wall === 'brick') return r < 0.6 ? 'plank' : 'arched';
  if (L.wall === 'stone') return r < 0.5 ? 'arched' : 'dutch';
  return r < 0.5 ? 'arched' : r < 0.8 ? 'dutch' : 'plank';
}

/** Stepping stones from a door out to the lot's front edge. */
export function steppingStones(s: ShapeBuilder, u: number, z0: number, z1: number, rnd: () => number): void {
  const n = Math.max(1, Math.floor((z1 - z0) / 0.16));
  for (let i = 0; i < n; i++) {
    const z = z0 + 0.04 + i * 0.16;
    const dx = (rnd() - 0.5) * 0.04;
    s.rbox(u - 0.09 + dx, 0, z, u + 0.09 + dx, 0.018, z + 0.11, vary(palette.stone, rnd, 1.2), 0.01);
  }
}

/** A front garden: an edge along the lot front with a gate at the path, flowers behind it. */
function frontGarden(
  s: ShapeBuilder,
  L: DistrictLook,
  w: number,
  d: number,
  houseZ: number,
  doorU: number,
  x0: number,
  x1: number,
  rnd: () => number,
): void {
  const edge = L.garden;
  const fz = d - 0.07;
  if (edge && fz - houseZ > 0.16) {
    const paint =
      edge === 'picket'
        ? L.style.id === 'plaster'
          ? palette.white
          : vary(L.accent, rnd, 0.3)
        : palette.white;
    gardenEdge(s, edge, [0.07, fz], [w - 0.07, fz], rnd, [doorU, fz], paint);
    // Short returns down the sides when there is room beside the house.
    if (x0 > 0.2) gardenEdge(s, edge, [0.07, fz], [0.07, houseZ - 0.2], rnd, undefined, paint);
    if (w - x1 > 0.2) gardenEdge(s, edge, [w - 0.07, fz], [w - 0.07, houseZ - 0.2], rnd, undefined, paint);
  }
  if (fz - houseZ > 0.22) {
    const bz = fz - 0.1;
    if (doorU - 0.3 > 0.2) flowerBorder(s, [0.18, bz], [doorU - 0.24, bz], rnd);
    if (w - 0.2 > doorU + 0.3) flowerBorder(s, [doorU + 0.24, bz], [w - 0.18, bz], rnd);
  }
}

/** Something in a spare corner of the plot: vegetables, washing, a fruit tree or hens. */
function sideGarden(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  pick: number,
  rnd: () => number,
): void {
  if (x1 - x0 < 0.4 || z1 - z0 < 0.4) return;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (pick < 0.3) vegRows(s, x0 + 0.06, z0 + 0.06, x1 - 0.06, z1 - 0.06, rnd, x1 - x0 > z1 - z0);
  else if (pick < 0.55) {
    washingLine(s, [x0 + 0.1, cz], [x1 - 0.1, cz + 0.05], rnd);
    flowerBorder(s, [x0 + 0.08, z1 - 0.1], [x1 - 0.08, z1 - 0.1], rnd);
  } else if (pick < 0.8) {
    // A fruit tree with a bench in its shade.
    orchardTree(s, cx, cz, 0.85, rnd, YARD_TREES[Math.floor(rnd() * YARD_TREES.length)]!);
    if (z1 - z0 > 0.6) bench(s, cx, z1 - 0.12, true, rnd);
  } else {
    // A hen coop and hens pecking about.
    const hx = x0 + 0.18;
    s.rbox(hx - 0.13, 0.05, z0 + 0.08, hx + 0.13, 0.24, z0 + 0.3, vary(0xb68c64, rnd, 0.5), 0.01);
    s.gable(hx - 0.16, z0 + 0.05, hx + 0.16, z0 + 0.33, 0.24, 0.36, vary(palette.roofTerracotta, rnd), true);
    for (const dx of [-0.1, 0.1])
      beam(s, [hx + dx, 0, z0 + 0.1], [hx + dx, 0.05, z0 + 0.1], 0.01, palette.timber);
    for (let i = 0; i < 3; i++)
      hen(s, x0 + 0.2 + rnd() * (x1 - x0 - 0.4), z0 + 0.35 + rnd() * (z1 - z0 - 0.45), rnd() * 6.28, rnd);
  }
}

function seedOf(opts: KitBuildOptions | undefined): number {
  return opts?.seed ?? 1;
}

/**
 * Shrubs at a home's feet, along its free side walls and at its back corners, so it grows out of its
 * plot instead of standing on it. `busy` names the sides something else is built against.
 */
function cornerShrubs(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  lotW: number,
  seed: number,
  row: Row,
  busy: string,
): void {
  const roll = seeded(seed * 2657 + 13);
  for (const right of [false, true]) {
    const wide = 0.075 + 0.035 * roll();
    const pick = roll();
    const at = roll();
    if ((right ? row.r : row.l) || busy.includes(right ? 'r' : 'l')) continue;
    const gap = right ? lotW - x1 : x0;
    if (gap < 0.16) continue;
    // (Clear of the lot's edge, leaves and all.)
    const r = Math.min(wide, (gap - 0.075) / 2);
    const x = right ? x1 + 0.02 + r : x0 - 0.02 - r;
    if (pick < 0.75) shrub(s, x, z0 + 0.16 + 0.2 * at, r, 0.2 + 0.1 * pick, seed + (right ? 3 : 1));
    if (pick > 0.4) shrub(s, x, z1 - 0.12 - 0.14 * at, r * 0.9, 0.15 + 0.08 * pick, seed + (right ? 7 : 5));
  }
}

// --- Cottage ------------------------------------------------------------------------------------

/** A cottage grown in a district: the district's walls and roof, its details, a garden on the lot. */
function grownCottage(opts: KitBuildOptions | undefined, L: DistrictLook): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [Math.floor(w / 2), d - 1];
  const { rnd, look } = L;
  const { s, anchors } = start(opts);
  holdFrames(s);
  const doorU = ex + 0.5;
  const lean = L.leanTo;
  const row = rowOf(opts);
  const F = floorsOf('cottage', opts);
  const bw0 = clamp(w - 0.44 - (lean && w < 3 ? 0.32 : 0), 1.2, w >= 3 ? 1.85 : 1.56);
  const bx0 = clamp(doorU - bw0 / 2, lean && w < 3 && doorU > w / 2 ? 0.52 : 0.22, w - 0.22 - bw0);
  const bz1 = d >= 3 ? d - 0.95 : d - 0.28;
  // A joined cottage builds to its party walls, in the row's shared band.
  const [x0, z0, x1, z1] = fitRow(
    row,
    w,
    d,
    bx0,
    bx0 + bw0,
    Math.max(0.28, bz1 - (d >= 3 ? 1.6 : 1.42)),
    bz1,
  );
  const bw = x1 - x0;
  const C = characterOf(opts);
  const thatched = L.roofMaterial === 'thatch';
  const gw = bw > 1.45 ? 0.74 : 0.66;
  const ridgeAlongX = bw >= z1 - z0 || row.joined;
  const gableU = ridgeAlongX ? gablePlace(C, x0, x1, gw, doorU, !!L.custom.sign) : null;
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 0.78 + F.lift,
    wall: L.wall,
    wallColor: L.wallColor,
    trim: L.trim,
    roof: {
      shape: L.roofShape,
      material: L.roofMaterial,
      color: L.roofColor,
      rise: (thatched ? 0.7 : 0.64) * C.pitch,
      // Tucked in where a gable has to reach past the eaves.
      overhang: gableU !== null ? (thatched ? 0.07 : 0.12) : 0.18,
      ridgeAlongX,
    },
    rnd,
    party: row.party,
  });
  const gabled = gableU !== null && gableFits(sh, d);
  // The hearth's chimney up the outside of a free gable end, where the lot has room for it.
  const stackRight = row.l || (!row.r && C.stackRight);
  const stackOut =
    C.outsideStack &&
    L.chimney &&
    ridgeAlongX &&
    !lean &&
    !(stackRight ? row.r || row.streetR : row.l || row.streetL) &&
    (stackRight ? w - x1 : x0) >= STACK_OUT + 0.06;
  const clad = claddingDepth(L.wall);
  const front: Face = { dir: 'z+', plane: z1 };
  // A string course at each floor line from the second floor up (flush with party walls).
  stringCourses(
    s,
    sh.outer,
    (row.l ? 'l' : '') + (row.r ? 'r' : ''),
    Array.from({ length: Math.max(0, F.whole - 1) }, (_, i) => 0.1 + (i + 1) * F.floorH),
    L.trim,
  );
  doorPart(s, front, doorU, 0.28, 0.62, L.accent, L.trim, doorKind(L, look), clad, doorExtras(L));
  s.detail(() => {
    const style = windowsOf(L);
    windowRow(s, front, x0, x1, 0.52, style, rnd, anchors.lights!, [doorU], 0.6, [0.2, 0.22], clad);
    const side = { ...style, box: false };
    // A corner lot's second face is a second front: the front's windows on every floor.
    const sideGround = (right: boolean): void => {
      const f: Face = { dir: right ? 'x+' : 'x-', plane: right ? x1 : x0 };
      if (row.corner === (right ? 'R' : 'L'))
        cornerWindows(s, f, z0, z1, 0.52, style, rnd, anchors.lights!, clad);
      else {
        // (In the front half of the wall where the chimney stands in its middle.)
        const za = stackOut && right === stackRight ? (z0 + z1) / 2 + 0.24 : z0;
        sideWindows(s, f, za, z1, 0.52, side, rnd, anchors.lights!, clad, right ? row.streetR : row.streetL);
      }
    };
    if (!row.r) sideGround(true);
    if (!row.l) sideGround(false);
    windowPart(s, { dir: 'z-', plane: z0 }, (x0 + x1) / 2, 0.52, 0.2, 0.22, side, rnd, anchors.lights, clad);
    if (C.rose && !L.porch) doorRose(s, doorU, z1 + clad, 0.14, 0.68, seedOf(opts), doorU < (x0 + x1) / 2);
    else if (C.climber && !L.ivy) {
      // (Up the end of the front that the door leaves room at, or round on a free side.)
      const eaves = 0.86 + F.lift;
      if (doorU - x0 > 0.62) cornerClimber(s, x0, z1 + clad, eaves, false, seedOf(opts));
      else if (!row.r && !row.streetR && !(stackOut && stackRight))
        cornerClimber(s, x1 + clad, z1, eaves, true, seedOf(opts));
    }
    // (A gable over the door is porch enough.)
    if (L.porch && !(gabled && Math.abs(gableU - doorU) < gw / 2 + 0.24))
      porchPart(
        s,
        front,
        doorU,
        0.34,
        0.78,
        0.28,
        vary(L.roofMaterial === 'thatch' ? palette.roofTerracotta : L.roofColor, rnd, 0.5),
        L.trim,
        look() < 0.5,
      );
    if (gabled)
      homeGable(s, sh, C, { ...L, window: windowsOf(L, true) }, gableU, gw, d, rnd, anchors.lights!);
    // A room in the roof (a half storey off the native) always shows a dormer; a whole
    // storey has none; the native storeys keep the look's choice. A gable lights the room as well.
    const mansard = sh.roof.shape === 'mansard';
    if (
      !gabled &&
      (mansard || (F.native ? L.dormer && L.roofShape !== 'hip' && bw > 1.4 && sh.roof.ridgeAlongX : F.half))
    ) {
      const spread = bw > 1.4 && L.roofShape !== 'hip' && !thatched;
      const du = !sh.roof.ridgeAlongX
        ? (z0 + z1) / 2
        : !spread
          ? (x0 + x1) / 2
          : doorU < (x0 + x1) / 2
            ? x1 - 0.42
            : x0 + 0.42;
      slopeDormer(s, sh, C, L, du, L.wallColor, rnd, anchors.lights!);
    }
    if (C.finial) finials(s, sh.roof, L.trim);
    if (L.ivy) {
      const left = look() < 0.5;
      const u = left ? x0 : x1;
      ivyPart(s, front, left ? u - 0.02 : u - 0.3, left ? u + 0.3 : u + 0.02, 0.85, rnd);
    }
    if (lean) {
      const right = x0 < 0.4;
      if (row.joined) {
        // No room for a lean-to against a party wall.
      } else if (right && w - x1 > 0.3)
        leanToPart(
          s,
          { dir: 'x+', plane: x1 },
          z0 + 0.15,
          z1 - 0.2,
          Math.min(0.32, w - x1 - 0.04),
          0.62,
          0.38,
          vary(0xb68c64, rnd, 0.4),
          vary(L.roofColor, rnd, 0.4),
          L.roofMaterial === 'thatch' ? 'shingle' : L.roofMaterial,
          L.trim,
          rnd,
        );
      else if (!right && x0 > 0.3)
        leanToPart(
          s,
          { dir: 'x-', plane: x0 },
          z0 + 0.15,
          z1 - 0.2,
          Math.min(0.32, x0 - 0.04),
          0.62,
          0.38,
          vary(0xb68c64, rnd, 0.4),
          vary(L.roofColor, rnd, 0.4),
          L.roofMaterial === 'thatch' ? 'shingle' : L.roofMaterial,
          L.trim,
          rnd,
        );
    }
    // Doorstep life and the garden.
    flowerPot(s, doorU + 0.26, 0, z1 + 0.1, rnd);
    const benchU = doorU - 0.42 > x0 + 0.1 ? doorU - 0.45 : doorU + 0.45;
    if (C.garden)
      wallGarden(s, x0, x1, z1 + clad, d >= 3 ? 0.17 : 0.13, doorU, seedOf(opts), [
        [doorU + 0.2, doorU + 0.32],
        ...(L.bench ? ([[benchU - 0.23, benchU + 0.23]] as const) : []),
      ]);
    cornerShrubs(
      s,
      x0,
      z0,
      x1,
      z1,
      w,
      seedOf(opts),
      row,
      stackOut ? (stackRight ? 'r' : 'l') : lean ? 'lr' : '',
    );
    if (L.bench) bench(s, benchU, z1 + 0.13, true, rnd);
    else barrel(s, x1 + 0.08 < w - 0.05 ? x1 + 0.08 : x1 - 0.12, 0, z1 + 0.12, rnd, 0.9);
    steppingStones(s, doorU, z1 + 0.16, d - 0.1, rnd);
    frontGarden(s, L, w, d, z1, doorU, x0, x1, rnd);
    if (w - x1 > 0.6) sideGarden(s, x1 + 0.08, z0, w - 0.08, d - 0.25, look(), rnd);
    else if (x0 > 0.6) sideGarden(s, 0.08, z0, x0 - 0.08, d - 0.25, look(), rnd);
    if (look() < 0.25)
      anchors.lights!.push(wallLantern(s, facePoint(front, doorU - 0.24, 0.62, clad), [0, 0, 1]));
    // The floors above the ground floor, from their own stream so the ground floor's garden
    // and doorstep draw as they do at any storeys.
    const urnd = seeded((opts?.seed ?? 1) * 211 + 17);
    for (let i = 1; i < F.whole; i++) {
      const y = 0.48 + i * F.floorH;
      const st = floorStyle(style, i);
      windowRow(s, front, x0, x1, y, st, urnd, anchors.lights!, [], 0.6, [0.2, 0.22], clad);
      s.nearOnly(() => {
        for (const right of [true, false]) {
          if (right ? row.r : row.l) continue;
          const f: Face = { dir: right ? 'x+' : 'x-', plane: right ? x1 : x0 };
          const street = right ? row.streetR : row.streetL;
          if (row.corner === (right ? 'R' : 'L'))
            cornerWindows(s, f, z0, z1, y, st, urnd, anchors.lights!, clad);
          else if (street)
            windowRow(
              s,
              f,
              z0,
              z1,
              y,
              { ...st, box: i < 2 },
              urnd,
              anchors.lights!,
              [],
              0.5,
              [0.18, 0.2],
              clad,
            );
          else
            windowPart(
              s,
              f,
              (z0 + z1) / 2 + (stackOut && right === stackRight ? 0.45 : 0),
              y,
              0.18,
              0.2,
              { ...st, box: false },
              urnd,
              anchors.lights,
              clad,
            );
        }
        windowPart(
          s,
          { dir: 'z-', plane: z0 },
          (x0 + x1) / 2,
          y,
          0.2,
          0.22,
          { ...st, box: false },
          urnd,
          anchors.lights,
          clad,
        );
      });
    }
    if (row.corner)
      cornerDressing(s, row.corner, row.corner === 'R' ? x1 : x0, w, z1, 0.7, clad, urnd, anchors.lights!);
  });
  if (stackOut) {
    const hex = L.wall === 'stone' ? vary(L.wallColor, rnd) : C.gableAt < 0.6 ? palette.brick : palette.stone;
    const wall: Face = { dir: stackRight ? 'x+' : 'x-', plane: stackRight ? x1 : x0 };
    anchors.smoke!.push(outsideStack(s, wall, (z0 + z1) / 2, sh.ridge + 0.2, hex, rnd));
  } else if (L.chimney) {
    const side = look() < 0.5;
    // In a row the stack stands on the right party wall (its neighbor leaves that wall's stack to
    // it), a pair of pots for the two hearths it serves.
    const cx = row.r ? x1 : side ? x1 - 0.3 : x0 + 0.3;
    anchors.smoke!.push(
      chimneyPart(
        s,
        cx,
        row.r ? (z0 + z1) / 2 : (z0 + z1) / 2 - 0.18,
        sh.top - 0.1,
        sh.ridge + 0.12,
        L.wall === 'stone' ? vary(L.wallColor, rnd) : palette.brick,
        row.r,
      ),
    );
  }
  if (L.custom.sign) signBoard(s, front, doorU, 0.86, 0.46, clad, anchors);
  releaseFrames(s);
  return { s, anchors };
}

/** The cottage kit: a district cottage when it grew in one, the hamlet cottage otherwise. */
export const cottage: Kit = houseKit('cottage', (opts) => {
  const L = districtLook(opts, 1);
  return L ? grownCottage(opts, L) : cottageOf(opts);
});

// --- Storeys and corners -------------------------------------------------------------------

/**
 * A thin trim band round a row house at height `y` (a string course between floors), flush
 * with any party wall. Near level only.
 */
function stringCourse(
  s: ShapeBuilder,
  row: Row,
  outer: [number, number, number, number],
  y: number,
  hex: number,
): void {
  const [ox0, oz0, ox1, oz1] = outer;
  const d = 0.015;
  s.nearOnly(() => {
    s.surface(eraSet(s) ? SURFACE.stone : SURFACE.timber);
    s.box(
      row.l ? ox0 : ox0 - d,
      y,
      oz0 - d,
      row.r ? ox1 : ox1 + d,
      y + 0.03,
      oz1 + d,
      hex,
      (row.l ? 'l' : '') + (row.r ? 'r' : ''),
    );
    s.surface(SURFACE.plain);
  });
}

/**
 * A corner building's sills (`KitAnchors.sills`): under each lit ground-floor window on the
 * street face (facing +z) and on the corner's second face (facing out along x). `lights` are the
 * kit's window lights; `plane` is the corner side wall's x, `z1` the front wall's z.
 */
function cornerSills(
  lights: readonly V3[],
  corner: 'L' | 'R',
  plane: number,
  z1: number,
): { at: [number, number, number]; facing: [number, number] }[] {
  const out: { at: [number, number, number]; facing: [number, number] }[] = [];
  const sx = corner === 'R' ? 1 : -1;
  for (const [x, y, z] of lights) {
    if (y >= 0.9) continue;
    if (Math.abs(x - plane) < 0.14 && z < z1 - 0.1) {
      out.push({ at: [x + sx * 0.04, Math.max(0.18, y - 0.12), z], facing: [sx, 0] });
    } else if (z > z1 - 0.15) {
      out.push({ at: [x, Math.max(0.18, y - 0.12), z + 0.04], facing: [0, 1] });
    }
  }
  return out;
}

/** How far a corner shop's ground floor corner is cut back each way, in tiles. */
const CANT = 0.35;

/**
 * A corner shop's ground-floor walls: the lot's corner cut at 45 degrees. Two boxes (the back
 * part at full width, the front part less the cut) and a flat wedge face across the corner.
 */
function cuttingWalls(
  s: ShapeBuilder,
  w: WallSpec,
  corner: 'L' | 'R',
  c: number,
  material: WallMaterial,
): void {
  const R = corner === 'R';
  const skip = w.skip ?? '';
  const { partyFrom: _party, ...rest } = w;
  void _party;
  wallsOf(s, { ...rest, z1: w.z1 - c, skip: skip + 'f' });
  wallsOf(s, {
    ...w,
    x0: R ? w.x0 : w.x0 + c,
    x1: R ? w.x1 - c : w.x1,
    skip: skip + (R ? 'r' : 'l') + 'k',
  });
  const [p0, p1] = cantPoints(corner, R ? w.x1 : w.x0, w.z1, c);
  const n: V3 = [R ? 0.7071 : -0.7071, 0, 0.7071];
  s.essential(() => {
    s.surface(wallSurface(material)).jitter(WALL_JITTER);
    s.quad(
      [p0[0], w.y0, p0[2]],
      [p1[0], w.y0, p1[2]],
      [p1[0], w.y1, p1[2]],
      [p0[0], w.y1, p0[2]],
      w.color,
      n,
    );
    s.jitter(0).surface(SURFACE.plain);
  });
}

/** The cant's two ends, ordered left to right as seen from outside: [p0, p1] at ground level. */
function cantPoints(corner: 'L' | 'R', xe: number, z1: number, c: number): [V3, V3] {
  return corner === 'R'
    ? [
        [xe - c, 0, z1],
        [xe, 0, z1 - c],
      ]
    : [
        [xe, 0, z1 - c],
        [xe + c, 0, z1],
      ];
}

/**
 * The shop door in the cant, in the shop's colors. A proper door: a painted leaf (half
 * glazed, with a kick panel and a brass handle) in a frame, a lit transom with glazing bars over it,
 * and a small bracketed hood in the roof's color, under the name board; and a step.
 * `frame` is the window frame color, `trim` the timber of the brackets, `hood` the roof color.
 */
function cantEntrance(
  s: ShapeBuilder,
  corner: 'L' | 'R',
  xe: number,
  z1: number,
  c: number,
  paint: number,
  frame: number,
  trim: number,
  hood: number,
  rnd: () => number,
  lights: V3[],
): void {
  const [p0, p1] = cantPoints(corner, xe, z1, c);
  const nx = corner === 'R' ? 0.7071 : -0.7071;
  const nz = 0.7071;
  const at = (t: number, y: number, o: number): V3 => [
    p0[0] + (p1[0] - p0[0]) * t + nx * o,
    y,
    p0[2] + (p1[2] - p0[2]) * t + nz * o,
  ];
  const q = (t0: number, y0: number, t1: number, y1: number, o: number, hex: number): void => {
    s.quad(at(t0, y0, o), at(t1, y0, o), at(t1, y1, o), at(t0, y1, o), hex, [nx, 0, nz]);
  };
  // Glass between two places on the cant (from the left as one faces it, whichever way the corner turns).
  const light = (t0: number, y0: number, t1: number, y1: number, o: number): void => {
    const [l, r] = corner === 'R' ? [t0, t1] : [t1, t0];
    const [a, b] = [at(l, y0, o), at(r, y0, o)];
    const flip = (b[0] - a[0]) * nz - (b[2] - a[2]) * nx < 0;
    const [c, d] = flip ? [b, a] : [a, b];
    paneBetween(s, c, d, [d[0], y1, d[2]], [c[0], y1, c[2]], [nx, 0, nz], { dress: DRESS.work, seed: 0 });
  };
  const h = 0.66;
  const leaf = vary(paint, rnd, 1.2);
  const fascia = vary(paint, rnd, 0.8);
  const kick = vary(paint, rnd, 0.9);
  s.levels(
    () => {
      // The door: a leaf in a frame (jambs, head and a sill), half glazed over a kick panel.
      const dh = 0.54;
      s.surface(SURFACE.timber);
      q(0, 0, 1, h + 0.08, 0.03, paint); // the pilasters and the wall behind the door
      q(0.1, 0.02, 0.9, dh, 0.034, leaf);
      q(0.14, 0.04, 0.86, 0.2, 0.038, kick);
      s.glow(1).surface(SURFACE.glass);
      light(0.17, 0.26, 0.83, dh - 0.05, 0.04);
      s.glow(0).surface(SURFACE.timber);
      q(0.49, 0.26, 0.51, dh - 0.05, 0.044, frame); // the glazing bar
      s.surface(SURFACE.plain);
      q(0.06, 0, 0.12, dh + 0.06, 0.046, frame); // jambs
      q(0.88, 0, 0.94, dh + 0.06, 0.046, frame);
      q(0.06, dh, 0.94, dh + 0.06, 0.05, frame); // head
      const hd = at(0.8, 0.28, 0.05);
      s.box(
        hd[0] - 0.012,
        hd[1] - 0.012,
        hd[2] - 0.012,
        hd[0] + 0.012,
        hd[1] + 0.012,
        hd[2] + 0.012,
        0xd9b04a,
      );
      // The transom: a lit light in its own frame, with two glazing bars.
      const ty0 = dh + 0.06;
      const ty1 = h + 0.04;
      q(0.06, ty0, 0.94, ty1 + 0.03, 0.04, frame);
      s.glow(1).surface(SURFACE.glass);
      light(0.1, ty0 + 0.015, 0.9, ty1, 0.046);
      s.glow(0).surface(SURFACE.plain);
      for (const tb of [0.37, 0.63]) q(tb - 0.012, ty0 + 0.015, tb + 0.012, ty1, 0.05, frame);
      // The name board above, and the step.
      s.surface(SURFACE.timber);
      q(0, h + 0.08, 1, h + 0.26, 0.04, paint);
      q(0, h + 0.26, 1, h + 0.29, 0.06, fascia);
      // The hood: a small sloping roof on two brackets, between the transom and the name board.
      const hy = h + 0.1;
      const out = 0.17;
      const [ha, hb, hc, hd2] = [
        at(-0.08, hy + 0.05, 0.03),
        at(1.08, hy + 0.05, 0.03),
        at(1.08, hy, out),
        at(-0.08, hy, out),
      ];
      s.quad(ha, hb, hc, hd2, hood, [nx * 0.3, 0.95, nz * 0.3]);
      s.quad(hd2, hc, at(1.08, hy - 0.035, out), at(-0.08, hy - 0.035, out), vary(hood, rnd, 0.8), [
        nx,
        0,
        nz,
      ]);
      const tx = (p1[0] - p0[0]) / c / Math.SQRT2;
      const tz = (p1[2] - p0[2]) / c / Math.SQRT2;
      s.tri(ha, hd2, at(-0.08, hy - 0.035, out), hood, [-tx, 0, -tz]);
      s.tri(hb, at(1.08, hy - 0.035, out), hc, hood, [tx, 0, tz]);
      for (const tb of [0.04, 0.96])
        beam(s, at(tb, hy - 0.13, 0.03), at(tb, hy - 0.02, out - 0.03), 0.013, trim);
      s.surface(SURFACE.plain);
      const m = at(0.5, 0, 0.13);
      s.box(m[0] - 0.1, 0, m[2] - 0.1, m[0] + 0.1, 0.03, m[2] + 0.1, palette.stone);
    },
    () => {
      s.surface(SURFACE.timber);
      q(0, 0, 1, h + 0.18, 0.03, paint);
      s.glow(1).surface(SURFACE.glass);
      light(0.2, 0.1, 0.8, h - 0.06, 0.04);
      s.glow(0).surface(SURFACE.plain);
    },
  );
  lights.push(at(0.5, h * 0.5, 0.08));
}

// --- Townhouse (Craftsfolk) ---------------------------------------------------------------------

/**
 * The townhouse, and the Merchants' house on the same plan (`kit` 'merchant-house'): three storeys
 * natively, always a formal front with its ridge along the street, a dressed stone ground floor,
 * stone quoins, and a balcony over the door.
 */
function townhouseOf(
  opts: KitBuildOptions | undefined,
  kit: 'townhouse' | 'merchant-house' = 'townhouse',
): Built {
  const grand = kit === 'merchant-house';
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [Math.floor(w / 2), d - 1];
  const L = homeLook(opts, 31);
  const { rnd, look } = L;
  const { s, anchors } = start(opts);
  holdFrames(s);
  const doorU = ex + 0.5;
  const row = rowOf(opts);
  // Storeys (absent draws the native two). Whole floors carry window rows; a half storey is a
  // room in the roof under dormers.
  const nat = storeysOf(opts);
  const N = nat ?? ROW_NATIVE_STOREYS[kit]!;
  const floors = Math.floor(N);
  // The era: taller floors, and a Steam style's formal front (its ridge along the street, a
  // mansard's dormers at any storeys, a course at every floor line).
  const era = rowEra(opts);
  const rise = eraRise(era);
  const floorH = STOREY_H + rise;
  const formal = formalFront(s) || grand;
  const crescent = eraSet(s)?.flavor === 'crescent';
  const mansard = L.roofShape === 'mansard';
  const dormers = N === 2 || N > floors || mansard;
  const bw0 = clamp(w - 0.36, 1.4, 2.3);
  const bx0 = clamp(doorU - bw0 / 2, 0.18, w - 0.18 - bw0);
  const bz1 = d >= 3 ? d - 0.72 : d - 0.26;
  const bz0 = Math.max(0.2, bz1 - (d >= 3 ? 1.95 : 1.5));
  const [x0, z0, x1, z1] = fitRow(row, w, d, bx0, bx0 + bw0, bz0, bz1);
  const bw = x1 - x0;
  // Narrow houses turn a gable to the street; wider ones run their ridge along it with dormers.
  // In a row the ridge always runs along the street.
  const gableRoll = bw0 <= bz1 - bz0 + 0.1 ? look() < 0.75 : look() < 0.25;
  const gableFront = gableRoll && !row.joined && !formal;
  const timberUpper = L.upper === 'timber';
  // What its character adds: a stair turret at a free front corner (a corner house stands it on the
  // corner), a gable over the street, a timber gallery along the first floor.
  const C = characterOf(opts);
  const TR = 0.24;
  // (Never where the door is.)
  const turretClear = (right: boolean): boolean =>
    Math.abs((right ? x1 - 0.1 : x0 + 0.1) - doorU) > TR + 0.2 && !(right ? row.r : row.l);
  const turretRight = row.corner
    ? row.corner === 'R'
    : C.turretRight
      ? turretClear(true)
      : !turretClear(false);
  const turreted =
    !eraSet(s) && C.turret < (grand ? 0.5 : row.corner ? 0.5 : 0.2) && turretClear(turretRight) && bw > 1.3;
  // The windows' share of the front, beside the turret.
  const fx0 = turreted && !turretRight ? x0 + TR * 1.5 : x0;
  const fx1 = turreted && turretRight ? x1 - TR * 1.5 : x1;
  const gw = bw > 1.7 ? 0.8 : 0.7;
  const gableU =
    gableFront || formal || L.roofShape === 'mansard'
      ? null
      : gablePlace(C, fx0, fx1, gw, doorU, !!L.custom.sign);
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: ROW_EAVES[kit]! - 0.12 + storeyLift(kit, nat, era),
    // The Merchants' ground floor is dressed stone under whatever the floors above are built of.
    wall: grand ? 'stone' : L.wall,
    wallColor: grand ? vary(palette2.stones[1]!, rnd, 0.4) : L.wallColor,
    trim: L.trim,
    ...(floors >= 2
      ? {
          upper: {
            at: 0.72 + rise,
            wall: L.upper,
            color: L.upperColor,
            jetty: timberUpper && !turreted ? 0.08 : 0.025,
          },
        }
      : {}),
    roof: {
      shape: L.roofShape === 'hip' && gableFront ? 'halfHip' : L.roofShape,
      material: L.roofMaterial,
      color: L.roofColor,
      rise: (gableFront ? 0.9 : 0.74) * C.pitch,
      overhang: gableU !== null ? (timberUpper ? 0.05 : 0.1) : 0.16,
      ridgeAlongX: !gableFront,
    },
    rnd,
    party: row.party,
  });
  const [ox0, oz0, ox1, oz1] = sh.outer;
  const clad = claddingDepth(L.wall);
  const front: Face = { dir: 'z+', plane: z1 };
  const upFront: Face = { dir: 'z+', plane: oz1 };
  const gabled = gableU !== null && gableFits(sh, d);
  const galleried =
    C.gallery && !eraSet(s) && !grand && !gabled && floors >= 2 && L.upper !== 'brick' && d - oz1 >= 0.17;
  // A front door with a fanlight under a bracketed hood, up two steps.
  doorPart(s, front, doorU, 0.26, 0.56, L.accent, L.trim, L.wall === 'brick' ? 'plank' : 'dutch', clad);
  const stepColor = vary(palette.stone, rnd, 0.6);
  s.nearOnly(() => s.rbox(doorU - 0.2, 0, z1 + clad, doorU + 0.2, 0.06, z1 + clad + 0.22, stepColor, 0.01));
  s.detail(() => {
    windowPart(
      s,
      front,
      doorU,
      0.64,
      0.2,
      0.06,
      { frame: L.frame, shutter: null, box: false, flowers: [], arch: true },
      rnd,
      anchors.lights,
      clad,
    );
    // The Merchants' balcony is the porch in the Old Age (a gabled hood would stand in its floor).
    const hood = vary(L.roofColor, rnd, 0.4);
    // (A gallery roofs the door as well.)
    if ((!grand && !galleried) || eraSet(s)) porchPart(s, front, doorU, 0.3, 0.8, 0.22, hood, L.trim, false);
    const style = windowsOf(L);
    // Ground floor: a bay window on the wider side of the door, sash windows elsewhere.
    const leftRoom = doorU - fx0;
    const rightRoom = fx1 - doorU;
    const bayU = leftRoom > rightRoom ? (fx0 + doorU - 0.18) / 2 : (doorU + 0.18 + fx1) / 2;
    const bayW = Math.min(0.62, Math.max(leftRoom, rightRoom) - 0.34);
    const bayed = bayW > 0.36 && look() < 0.75;
    if (C.garden && z1 + 0.2 < d)
      wallGarden(s, fx0, fx1, z1 + clad, Math.min(0.13, d - z1 - 0.1), doorU, seedOf(opts), [
        [doorU - 0.3, doorU + 0.3],
        ...(bayed ? ([[bayU - bayW / 2 - 0.08, bayU + bayW / 2 + 0.08]] as const) : []),
      ]);
    cornerShrubs(s, x0, z0, x1, z1 - (turreted ? 0.4 : 0), w, seedOf(opts), row, '');
    if (C.climber && !L.ivy && !turreted && floors < 2 && doorU - fx0 > 0.62)
      cornerClimber(
        s,
        fx0,
        z1 + clad,
        ROW_EAVES[kit]! - 0.04 + storeyLift(kit, nat, era),
        false,
        seedOf(opts),
      );
    if (bayed) {
      bayWindow(
        s,
        front,
        bayU,
        0.18,
        bayW,
        0.42,
        0.14,
        L.frame,
        vary(L.roofColor, rnd, 0.3),
        rnd,
        anchors.lights!,
        clad,
        L.windowBoxes,
      );
      const other = leftRoom > rightRoom ? (doorU + 0.18 + fx1) / 2 : (fx0 + doorU - 0.18) / 2;
      if (Math.min(leftRoom, rightRoom) > 0.4)
        windowPart(s, front, other, 0.42, 0.18, 0.28, style, rnd, anchors.lights, clad);
    } else windowRow(s, front, fx0, fx1, 0.42, style, rnd, anchors.lights!, [doorU], 0.55, [0.2, 0.28], clad);
    // Upper floors: taller windows, boxes on the second floor and plainer above; from three storeys
    // the first floor is the piano nobile, taller than the rest. Floors from the third up are near
    // only (far off they are a taller box).
    const upper = (
      i: number,
      f: Face,
      u0: number,
      u1: number,
      st: WindowStyle,
      spacing: number,
      size: [number, number],
    ): void => {
      const nob = N >= 3 && i === 1 ? 0.08 : 0;
      const draw = (): void =>
        windowRow(
          s,
          f,
          u0,
          u1,
          1.12 + rise + (i - 1) * floorH + nob / 2,
          { ...st, box: st.box && i === 1 },
          rnd,
          anchors.lights!,
          [],
          spacing,
          [size[0], size[1] + nob],
          0.012,
        );
      if (i >= 2) s.nearOnly(draw);
      else draw();
    };
    // A crescent's first floor opens onto an iron balcony, the flower boxes left off behind it.
    const balcony = (crescent || grand) && floors >= 2;
    const ux0 = turreted && !turretRight ? fx0 : ox0;
    const ux1 = turreted && turretRight ? fx1 : ox1;
    for (let i = 1; i < floors; i++)
      upper(i, upFront, ux0, ux1, { ...style, box: !((balcony || galleried) && i === 1) }, 0.52, [0.2, 0.3]);
    if (galleried)
      gallery(
        s,
        upFront,
        ux0 + (turreted && !turretRight ? 0.05 : 0.03),
        ux1 - (turreted && turretRight ? 0.05 : 0.03),
        0.12 + 0.74 + rise,
        Math.min(0.13, d - oz1 - 0.075),
        L.trim,
        style.flowers,
        rnd,
      );
    if (balcony) {
      const nob = N >= 3 ? 0.08 : 0;
      const sill = 1.12 + rise + nob / 2 - ((0.3 + nob) * 1.16) / 2;
      // The Merchants' balcony is the width of the room over the door, a crescent's the whole front.
      if (crescent) ironBalcony(s, upFront, ox0 + 0.07, ox1 - 0.07, sill - 0.012, L.trim, 0.1);
      else
        ironBalcony(
          s,
          upFront,
          Math.max(ox0 + 0.07, doorU - 0.42),
          Math.min(ox1 - 0.07, doorU + 0.42),
          sill - 0.012,
          L.trim,
          0.12,
          0,
          false,
        );
    }
    // The Merchants' side and back windows go without shutters (three storeys of them, and the budget).
    const side = { ...style, box: false, ...(grand ? { shutter: null } : {}) };
    for (const f of [
      { dir: 'x+', plane: ox1 },
      { dir: 'x-', plane: ox0 },
    ] as Face[]) {
      const right = f.dir === 'x+';
      if (right ? row.r : row.l) continue;
      // A corner house's street side gets the front's windows, boxes and all.
      const street = right ? row.streetR : row.streetL;
      // A street side's windows are glass alone at the far level (the budget; they are small there).
      const st = street ? { ...style, box: true, lean: true } : side;
      // (Short of the turret, on the side it stands.)
      const cut = turreted && right === turretRight ? TR * 1.5 : 0;
      for (let i = 1; i < floors; i++) upper(i, f, oz0, oz1 - cut, st, street ? 0.5 : 0.85, [0.18, 0.26]);
      windowRow(
        s,
        { dir: f.dir, plane: right ? x1 : x0 },
        z0,
        z1 - cut,
        0.42,
        st,
        rnd,
        anchors.lights!,
        [],
        street ? 0.55 : 1.0,
        [0.18, 0.24],
        clad,
      );
    }
    // The back wall's windows are glass alone at the far level (nobody looks, and the budget).
    for (let i = 1; i < floors; i++)
      upper(i, { dir: 'z-', plane: oz0 }, ox0, ox1, { ...side, lean: true }, grand ? 0.95 : 0.7, [0.2, 0.26]);
    if (gableFront) {
      // An attic window high in the gable, and decorative bargeboards on timber fronts.
      if (N > 1) {
        windowPart(
          s,
          upFront,
          (ox0 + ox1) / 2,
          sh.top + 0.34,
          0.16,
          0.18,
          { frame: L.frame, shutter: null, box: false, flowers: [], arch: look() < 0.5 },
          rnd,
          anchors.lights,
          0.01,
        );
        if (look() < 0.5) {
          // A hoist beam over the attic window: a craftsman's house stores its stock upstairs.
          beam(
            s,
            facePoint(upFront, (ox0 + ox1) / 2, sh.top + 0.6, -0.1),
            facePoint(upFront, (ox0 + ox1) / 2, sh.top + 0.6, 0.3),
            0.022,
            L.trim,
          );
        }
      }
    } else {
      if (gabled)
        homeGable(s, sh, C, { ...L, window: windowsOf(L, true) }, gableU, gw, d, rnd, anchors.lights!);
      if (dormers) {
        const n = bw > 1.9 || (mansard && bw > 1.5) ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const u = n === 1 ? (ux0 + ux1) / 2 : ux0 + ((ux1 - ux0) * (i + 0.5)) / n;
          // A gable takes the place of the dormer it stands in front of.
          if (gabled && Math.abs(u - gableU) < gw / 2 + 0.34) continue;
          slopeDormer(s, sh, C, L, u, L.upperColor, rnd, anchors.lights!);
        }
      }
    }
    if (C.finial) finials(s, sh.roof, L.trim);
    if (turreted) {
      const x = clamp(
        turretRight ? x1 - 0.1 : x0 + 0.1,
        TR + TURRET_BRIM + 0.02,
        w - TR - TURRET_BRIM - 0.02,
      );
      const z = Math.min(z1 - 0.1, d - TR - TURRET_BRIM - 0.02);
      const masonry = L.wall === 'stone' || L.wall === 'brick';
      const y1 = sh.top + 0.42;
      turret(s, {
        x,
        z,
        r: TR,
        y1,
        peak: y1 + 0.84,
        wall: masonry ? L.wall : 'plaster',
        wallColor: masonry ? L.wallColor : L.upperColor,
        stone: L.style.stone,
        trim: L.trim,
        frame: L.frame,
        roofMaterial: sh.roof.material === 'thatch' ? 'tile' : sh.roof.material,
        roofColor:
          sh.roof.material === 'thatch'
            ? vary(palette.roofTerracotta, rnd, 0.5)
            : mixHex(sh.roof.color, 0x5f6f86, 0.12),
        windows: [
          { y: 0.62, dir: turretRight ? 'x+' : 'x-' },
          { y: 0.98 + rise, dir: 'z+' },
          { y: y1 - 0.23, dir: turretRight ? 'x+' : 'x-' },
          { y: y1 - 0.23, dir: 'z+' },
        ],
        rnd,
        lights: anchors.lights!,
      });
    }
    anchors.lights!.push(wallLantern(s, facePoint(front, doorU + 0.26, 0.68, clad), [0, 0, 1]));
    if (L.ivy && !(turreted && !turretRight)) ivyPart(s, front, x0 - 0.02, x0 + 0.32, 1.3, rnd);
    // A house plaque, a boot scraper and pots on the step.
    faceBox(s, front, doorU - 0.32, 0.55, clad, doorU - 0.22, 0.62, clad + 0.012, palette.white);
    flowerPot(s, doorU - 0.24, 0, z1 + 0.12, rnd);
    flowerPot(s, doorU + 0.24, 0, z1 + 0.12, rnd);
    if (d >= 3) {
      steppingStones(s, doorU, z1 + 0.25, d - 0.1, rnd);
      frontGarden(s, { ...L, garden: L.garden ?? 'railing' }, w, d, z1, doorU, x0, x1, rnd);
      if (look() < 0.5) bench(s, x0 + 0.35, d - 0.32, true, rnd);
    } else if (L.garden === 'railing') {
      // Railings tight to the front, either side of the steps.
      const rz = d - 0.06;
      gardenEdge(s, 'railing', [x0, rz], [doorU - 0.22, rz], rnd);
      gardenEdge(s, 'railing', [doorU + 0.22, rz], [x1, rz], rnd);
    }
  });
  // Chimney stacks at both ends: a home that can afford to keep two fires.
  if (L.chimney) {
    const brick = L.wall === 'stone' ? vary(L.wallColor, rnd) : palette.brick;
    if (gableFront) {
      anchors.smoke!.push(chimneyPart(s, x1 - 0.18, z0 + 0.35, sh.top - 0.1, sh.ridge + 0.05, brick, true));
    } else {
      // In a row the left stack is the neighbor's (on the party wall), the right one stands on it.
      if (!row.l)
        anchors.smoke!.push(
          chimneyPart(s, x0 + 0.22, (z0 + z1) / 2, sh.top - 0.1, sh.ridge + 0.14, brick, true),
        );
      anchors.smoke!.push(
        chimneyPart(s, row.r ? x1 : x1 - 0.22, (z0 + z1) / 2, sh.top - 0.1, sh.ridge + 0.14, brick, row.r),
      );
    }
  }
  // From the third floor up a string course marks each floor line (the jetty's sill beam marks
  // the first). A one storey house hangs its sign lower, under the eaves.
  for (let i = rise ? 1 : 2; i < floors; i++) stringCourse(s, row, sh.outer, 0.12 + i * floorH, L.trim);
  if (L.custom.sign) signBoard(s, front, doorU, N < 2 ? 0.72 : 0.92, 0.44, clad, anchors);
  // A corner house's sills, on both of its faces.
  if (row.corner) anchors.sills = cornerSills(anchors.lights!, row.corner, row.corner === 'R' ? x1 : x0, z1);
  releaseFrames(s);
  return { s, anchors };
}

export const townhouse: Kit = {
  ...houseKit('townhouse', townhouseOf),
  footprint: { size: [2, 2], entrance: [1, 1] },
};

export const merchantHouse: Kit = {
  ...houseKit('merchant-house', (o) => townhouseOf(o, 'merchant-house')),
  footprint: { size: [2, 2], entrance: [1, 1] },
};

// --- Shop (flats above) -------------------------------------------------------------------------

export type Emblem = (s: ShapeBuilder, c: V3, f: Face) => void;

/** Sign emblems, drawn on both faces of a hanging board (the board faces along u). */
function both(draw: (s: ShapeBuilder, c: V3, side: number, f: Face) => void): Emblem {
  return (s, c, f) => {
    for (const side of [-1, 1]) draw(s, c, side, f);
  };
}

function off(c: V3, f: Face, side: number, dy = 0, du = 0): V3 {
  // Boards face along u: x for z faces, z for x faces.
  const k = 0.022 * side;
  return f.dir[0] === 'z' ? [c[0] + k, c[1] + dy, c[2] + du] : [c[0] + du, c[1] + dy, c[2] + k];
}

export const EMBLEMS: Record<string, Emblem> = {
  bread: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1], p[2], 0.02, 0.04, 0.07, GOOD_COLORS.bread, 1);
  }),
  apples: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1], p[2], 0.02, 0.055, 0.055, GOOD_COLORS.apple, 1);
    const q = off(c, f, side, 0.06, 0.01);
    s.blob(q[0], q[1], q[2], 0.012, 0.012, 0.025, palette.leaf, 0);
  }),
  cheese: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1] - 0.01, p[2], 0.015, 0.035, 0.07, GOOD_COLORS.cheese, 0);
  }),
  yarn: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1], p[2], 0.02, 0.05, 0.05, GOOD_COLORS.yarnA, 1);
  }),
  cloth: both((s, c, side, f) => {
    const p = off(c, f, side, 0.02);
    s.blob(p[0], p[1], p[2], 0.012, 0.03, 0.07, GOOD_COLORS.cloth, 0);
    const q = off(c, f, side, -0.04);
    s.blob(q[0], q[1], q[2], 0.012, 0.025, 0.06, GOOD_COLORS.clothB, 0);
  }),
  tools: both((s, c, side, f) => {
    const p = off(c, f, side, 0.02);
    s.blob(p[0], p[1], p[2], 0.012, 0.03, 0.06, palette.metal, 0);
    const q = off(c, f, side, -0.04);
    s.blob(q[0], q[1], q[2], 0.01, 0.05, 0.012, palette.wood, 0);
  }),
  herbs: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1], p[2], 0.015, 0.06, 0.035, GOOD_COLORS.herb, 0);
    const q = off(c, f, side, 0.04);
    s.blob(q[0], q[1], q[2], 0.015, 0.03, 0.03, GOOD_COLORS.lavender, 0);
  }),
  boot: both((s, c, side, f) => {
    const p = off(c, f, side, 0.02, -0.01);
    s.blob(p[0], p[1], p[2], 0.012, 0.055, 0.03, 0x5a3e2a, 0);
    const q = off(c, f, side, -0.04, 0.02);
    s.blob(q[0], q[1], q[2], 0.012, 0.022, 0.06, 0x5a3e2a, 0);
  }),
  key: both((s, c, side, f) => {
    const p = off(c, f, side, 0, -0.04);
    s.blob(p[0], p[1], p[2], 0.012, 0.035, 0.035, palette.mustard, 0);
    const q = off(c, f, side, 0, 0.03);
    s.blob(q[0], q[1], q[2], 0.01, 0.012, 0.06, palette.mustard, 0);
  }),
  teapot: both((s, c, side, f) => {
    const p = off(c, f, side);
    s.blob(p[0], p[1], p[2], 0.015, 0.045, 0.05, palette.white, 0);
    const q = off(c, f, side, 0.01, 0.06);
    s.blob(q[0], q[1], q[2], 0.01, 0.015, 0.025, palette.white, 0);
  }),
  hat: both((s, c, side, f) => {
    const p = off(c, f, side, 0.015);
    s.blob(p[0], p[1], p[2], 0.012, 0.045, 0.04, palette.navy, 0);
    const q = off(c, f, side, -0.03);
    s.blob(q[0], q[1], q[2], 0.012, 0.01, 0.07, palette.navy, 0);
  }),
};
const SHOP_TRADES = ['boot', 'key', 'teapot', 'hat', 'bread', 'cloth', 'apples', 'cheese'];

/** What a building is making: its 'make' param, else its first output pile. */
export function makingOf(opts: KitBuildOptions | undefined): string | null {
  const m = opts?.params?.make;
  if (typeof m === 'string' && m.length > 0) return m;
  for (const [k, v] of Object.entries(opts?.params ?? {}))
    if (k.startsWith('out:') && typeof v === 'number' && v > 0) return k.slice(4);
  return null;
}

export function shopOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 3];
  const [ex] = opts?.entrance ?? [Math.floor(w / 2), d - 1];
  const L = homeLook(opts, 41);
  const { rnd, look } = L;
  const { s, anchors } = start(opts);
  holdFrames(s);
  let doorU = ex + 0.5;
  const row = rowOf(opts);
  // Storeys (absent draws the native two): the ground floor is always the shopfront, the floors
  // above are the flat. A half storey is a room in the roof under dormers.
  const nat = storeysOf(opts);
  const N = nat ?? ROW_NATIVE_STOREYS.shop!;
  const floors = Math.floor(N);
  // The era: the shopfront keeps its height and the flat's floors above it stand taller; a Steam
  // style runs its ridge along the street whatever the width.
  const era = rowEra(opts);
  const rise = eraRise(era);
  const floorH = STOREY_H + rise;
  const formal = formalFront(s);
  const dormers = N === 2 || N > floors || L.roofShape === 'mansard';
  // A corner shop cuts its ground floor's corner at 45 degrees and puts the door in the cant.
  const corner = row.corner;
  const bz1 = d - 0.24;
  const [x0, z0, x1, z1] = fitRow(
    row,
    w,
    d,
    0.16,
    w - 0.16,
    Math.max(0.22, bz1 - (d >= 3 ? 2.2 : 1.55)),
    bz1,
  );
  const wide = w >= 3;
  const along = wide || formal;
  const C = characterOf(opts);
  const gw = 0.8;
  const gableU =
    along && !formal && L.roofShape !== 'mansard' ? gablePlace(C, x0, x1, gw, doorU, !!L.custom.sign) : null;
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.08,
    wallH: 1.56 + storeyLift('shop', nat, era),
    wall: L.wall,
    wallColor: L.wallColor,
    trim: L.trim,
    ...(floors >= 2
      ? {
          upper: {
            at: 0.86 + rise,
            wall: L.upper,
            color: L.upperColor,
            jetty: L.upper === 'timber' ? 0.07 : 0.02,
          },
        }
      : {}),
    ...(corner
      ? {
          noDownpipe: true,
          lowerWalls: (sb: ShapeBuilder, ws: WallSpec): void => cuttingWalls(sb, ws, corner, CANT, L.wall),
        }
      : {}),
    roof: {
      shape: along ? L.roofShape : L.roofShape === 'hip' ? 'gable' : L.roofShape,
      material: L.roofMaterial === 'thatch' ? 'tile' : L.roofMaterial,
      color: L.roofMaterial === 'thatch' ? vary(palette.roofTerracotta, rnd, 0.5) : L.roofColor,
      rise: (wide ? 0.78 : formal ? 0.7 : 0.88) * C.pitch,
      overhang: gableU !== null ? (L.upper === 'timber' ? 0.04 : 0.09) : 0.14,
      ridgeAlongX: along,
    },
    rnd,
    party: row.party,
  });
  const [ox0, oz0, ox1, oz1] = sh.outer;
  const front: Face = { dir: 'z+', plane: z1 };
  const upFront: Face = { dir: 'z+', plane: oz1 };
  const trade = makingOf(opts) ?? SHOP_TRADES[Math.floor(look() * SHOP_TRADES.length)]!;
  const paint = vary(L.accent === palette.white ? palette.navy : L.accent, rnd, 0.3);
  // A shop drawn with a level (params.level) is level-driven; without one it draws as in C4E.
  const lvParam = opts?.params?.level;
  const lv = typeof lvParam === 'number' ? clamp(Math.round(lvParam), 1, 3) : 0;
  // The flat's own door to one side on wide fronts; the shop door in the middle of the front.
  // On a corner the door is in the cant, and the glazing runs on round the corner.
  if (corner) doorU = corner === 'R' ? x1 - CANT / 2 : x0 + CANT / 2;
  const flatU = wide ? (doorU < w / 2 ? x1 - 0.28 : x0 + 0.28) : null;
  let sf0 = wide && flatU! < doorU ? flatU! + 0.22 : x0 + 0.06;
  let sf1 = wide && flatU! > doorU ? flatU! - 0.22 : x1 - 0.06;
  if (corner === 'R') sf1 = x1 - CANT - 0.03;
  if (corner === 'L') sf0 = x0 + CANT + 0.03;
  const { fascia, fasciaW } = shopfront(
    s,
    front,
    sf0,
    sf1,
    doorU,
    0.66,
    paint,
    rnd,
    anchors.lights!,
    0.012,
    !corner,
    waresOf(trade),
  );
  const sideFace: Face | null = corner
    ? { dir: corner === 'R' ? 'x+' : 'x-', plane: corner === 'R' ? x1 : x0 }
    : null;
  // The glazing round the corner (the second street), then plain windows behind it.
  const sz1 = z1 - CANT - 0.03;
  const sz0 = Math.max(z0 + 0.3, sz1 - 1.0);
  if (sideFace) {
    shopfront(s, sideFace, sz0, sz1, 0, 0.66, paint, rnd, anchors.lights!, 0.012, false, waresOf(trade));
    cantEntrance(
      s,
      corner!,
      corner === 'R' ? x1 : x0,
      z1,
      CANT,
      paint,
      L.frame,
      L.trim,
      L.roofColor,
      rnd,
      anchors.lights!,
    );
    if (sz0 - z0 > 0.45)
      windowRow(
        s,
        sideFace,
        z0 + 0.04,
        sz0 - 0.08,
        0.42,
        { ...windowsOf(L, true), lean: true },
        rnd,
        anchors.lights!,
        [],
        0.5,
        [0.18, 0.28],
        claddingDepth(L.wall),
      );
  }
  if (flatU !== null)
    doorPart(s, front, flatU, 0.22, 0.56, vary(L.accent, rnd, 0.6), L.trim, 'plank', claddingDepth(L.wall));
  // Painted lettering on the fascia unless the player wrote their own.
  if (L.custom.sign) {
    anchors.sign = { center: fascia, normal: [0, 0, 1], width: fasciaW, height: 0.12 };
  } else if (lv >= 2) {
    // Level 2 and up: the fascia carries the keeper's name, lettered by the buildings layer.
    anchors.sign = {
      center: [fascia[0], fascia[1], fascia[2] + 0.012],
      normal: [0, 0, 1],
      width: fasciaW,
      height: 0.12,
    };
  } else if (lv === 0)
    s.detail(() => {
      // Lettered by hand in gilt: what the shop sells, in the shop's own words.
      const gilt = L.accent === palette.mustard ? palette.white : 0xe8c35a;
      const words = SHOP_WORDS[waresOf(trade)];
      const text = words[Math.floor(spotHash(opts?.seed ?? 1, 2.3, 7.1) * words.length)]!;
      letterOn(
        s,
        front,
        text,
        (sf0 + sf1) / 2,
        0.735,
        0.066,
        fasciaW - 0.06,
        fascia[2] - z1 + 0.002,
        gilt,
        s.close ? mixHex(paint, 0x1d1626, 0.55) : undefined,
      );
    });
  // Today's news on a slate by the door, on its narrower side, out of the way of whoever comes in.
  if (!corner)
    s.nearOnly(() => {
      const k = doorU - sf0 > sf1 - doorU ? 1 : -1;
      const edge = k > 0 ? sf1 - doorU : doorU - sf0;
      stepBoard(
        s,
        front,
        doorU + k * Math.min(0.3, Math.max(0.27, edge - 0.1)),
        0.17,
        waresOf(trade),
        (opts?.seed ?? 1) * 0.31,
      );
    });
  s.detail(() => {
    const awned = look() < 0.65;
    if (lv === 3 || (lv === 0 && awned)) {
      const a = vary(L.accent === palette.white ? palette.accentRed : L.accent, rnd, 0.3);
      // It is fixed under the fascia, before the display.
      awningPart(
        s,
        { dir: 'z+', plane: z1 + 0.09 },
        sf0 - 0.02,
        sf1 + 0.02,
        0.655,
        0.27,
        a,
        palette.white,
        Math.max(4, Math.round((sf1 - sf0) / 0.13)),
      );
      // The awning turns the corner, shallower so it stays inside the lot.
      if (sideFace)
        awningPart(
          s,
          sideFace,
          sz0 - 0.02,
          sz1 + 0.02,
          0.64,
          Math.min(0.34, w - (corner === 'R' ? x1 : w - x0) - 0.03),
          a,
          palette.white,
          Math.max(4, Math.round((sz1 - sz0) / 0.13)),
        );
    }
    // A one storey shop has no wall above its awning for the hanging sign: the fascia names it.
    if (lv <= 1 && N >= 2)
      hangingSign(
        s,
        upFront,
        x0 + 0.08 < doorU - 0.5 ? x0 + 0.1 : x1 - 0.1,
        1.1,
        vary(palette.paper, rnd, 0.3),
        EMBLEMS[trade] ?? EMBLEMS.key!,
      );
    const style = windowsOf(L, true);
    // Floors above the shop: the first with boxes, the rest plainer and near only (far off they are
    // a taller box).
    const upper = (
      i: number,
      f: Face,
      u0: number,
      u1: number,
      st: WindowStyle,
      spacing: number,
      size: [number, number],
    ): void => {
      const draw = (): void =>
        windowRow(
          s,
          f,
          u0,
          u1,
          1.2 + rise + (i - 1) * floorH,
          { ...st, box: st.box && i === 1 },
          rnd,
          anchors.lights!,
          [],
          spacing,
          size,
          0.012,
        );
      if (i >= 2) s.nearOnly(draw);
      else draw();
    };
    for (let i = 1; i < floors; i++) upper(i, upFront, ox0, ox1, style, 0.5, [0.2, 0.28]);
    const side = { ...style, box: false };
    for (const right of [true, false]) {
      if (right ? row.r : row.l) continue;
      const street = right ? row.streetR : row.streetL;
      for (let i = 1; i < floors; i++)
        upper(
          i,
          { dir: right ? 'x+' : 'x-', plane: right ? ox1 : ox0 },
          oz0,
          oz1,
          // A corner's second face keeps its windows inside the lot, so no boxes hang over the street.
          // On a corner shop the side windows are glass alone at the far level (the budget).
          corner
            ? { ...(street && corner !== (right ? 'R' : 'L') ? style : side), lean: true }
            : street
              ? style
              : side,
          street ? 0.5 : 0.9,
          [0.18, 0.24],
        );
    }
    // A level 1 shop leaves the back wall's windows out (the budget, and nobody looks).
    if (lv !== 1)
      for (let i = 1; i < floors; i++)
        upper(i, { dir: 'z-', plane: oz0 }, ox0, ox1, { ...side, lean: true }, 0.7, [0.2, 0.24]);
    if (along) {
      const gabled = gableU !== null && gableFits(sh, d);
      if (gabled)
        homeGable(s, sh, C, { ...L, window: windowsOf(L, true) }, gableU, gw, d, rnd, anchors.lights!);
      if (dormers)
        for (const u of wide ? [ox0 + 0.55, ox1 - 0.55] : [(ox0 + ox1) / 2]) {
          if (gabled && Math.abs(u - gableU) < gw / 2 + 0.34) continue;
          slopeDormer(s, sh, C, L, u, L.upperColor, rnd, anchors.lights!);
        }
    } else if (N > 1) {
      windowPart(
        s,
        upFront,
        (ox0 + ox1) / 2,
        sh.top + 0.36,
        0.16,
        0.16,
        { frame: L.frame, shutter: null, box: false, flowers: [] },
        rnd,
        anchors.lights,
        0.01,
      );
    }
    if (C.finial) finials(s, sh.roof, L.trim);
    // Wares out front: a display bench with the shop's goods, pots by the door.
    const goodsAt = doorU > (sf0 + sf1) / 2 ? sf0 + 0.28 : sf1 - 0.28;
    const ware = ['apples', 'bread', 'cheese', 'herbs', 'yarn', 'tools'].includes(trade) ? trade : '';
    const bench = (cx: number, half: number): void => {
      s.box(cx - half, 0.12, z1 + 0.06, cx + half, 0.15, z1 + 0.24, vary(palette.wood, rnd, 0.5));
      for (const dx of [-half + 0.03, half - 0.03])
        s.box(cx + dx - 0.015, 0, z1 + 0.08, cx + dx + 0.015, 0.12, z1 + 0.22, palette.timber);
      for (const dx of half > 0.18 ? [-0.11, 0.11] : [0]) crateOf(s, ware, cx + dx, 0.15, z1 + 0.15, rnd);
    };
    if (lv === 0) {
      bench(goodsAt, 0.22);
      flowerPot(s, doorU - 0.24, 0, z1 + 0.12, rnd);
      if (look() < 0.5) barrel(s, doorU + 0.26, 0, z1 + 0.12, rnd, 0.8);
    } else {
      // Away from the door the wares bench (two short ones at level 3), on the door's side a
      // little table with two chairs (level 2 and up); level 3 adds tubs of flowers by the door.
      const away = doorU > (sf0 + sf1) / 2 ? -1 : 1;
      const at = (d: number): number => clamp(doorU + away * d, 0.14, w - 0.14);
      if (lv === 1) bench(at(1.0), 0.17);
      else if (lv === 2) bench(goodsAt, 0.22);
      else {
        bench(at(1.08), 0.14);
        bench(at(0.78), 0.14);
      }
      if (lv >= 2) {
        const tx = clamp(doorU - away * 0.32, 0.3, w - 0.3);
        s.box(tx - 0.1, 0.19, z1 + 0.06, tx + 0.1, 0.205, z1 + 0.22, vary(palette.wood, rnd, 0.5));
        for (const [dx, dz] of [
          [-0.08, 0.08],
          [0.08, 0.08],
          [-0.08, 0.2],
          [0.08, 0.2],
        ] as const)
          s.box(
            tx + dx - 0.01,
            0,
            z1 + dz - 0.01 - 0.02,
            tx + dx + 0.01,
            0.19,
            z1 + dz + 0.01 - 0.02,
            palette.timber,
          );
        for (const dx of [-0.17, 0.17]) chairOf(s, tx + dx, z1 + 0.14, vary(0xa67445, rnd, 0.4));
      }
      if (lv === 3) {
        for (const d of [0.5, 0.3]) {
          const fx = at(d);
          s.cylinder(fx, z1 + 0.14, 0.075, 0.065, 0, 0.1, vary(palette.wood, rnd, 0.5), 7);
          for (let i = 0; i < 3; i++)
            s.blob(
              fx + (i - 1) * 0.04,
              0.12,
              z1 + 0.14 + (i % 2) * 0.02,
              0.03,
              0.03,
              0.03,
              vary(FLOWERS[i % FLOWERS.length]!, rnd, 0.5),
              0,
            );
        }
      } else flowerPot(s, doorU + away * 0.24, 0, z1 + 0.12, rnd);
    }
    anchors.lights!.push(wallLantern(s, facePoint(front, sf0 - 0.02, 0.8, 0.02), [0, 0, 1]));
    if (L.ivy && !wide && !row.r) ivyPart(s, { dir: 'x+', plane: x1 }, z0 + 0.1, z0 + 0.5, 1.2, rnd);
  });
  if (L.chimney) {
    const brick = L.wall === 'stone' ? vary(L.wallColor, rnd) : palette.brick;
    anchors.smoke!.push(
      along
        ? chimneyPart(s, row.r ? x1 : x1 - 0.3, (z0 + z1) / 2, sh.top - 0.1, sh.ridge + 0.12, brick, true)
        : chimneyPart(s, row.l ? x0 + 0.42 : x0 + 0.3, z0 + 0.3, sh.top - 0.1, sh.ridge - 0.05, brick, true),
    );
  }
  // From the third floor up a string course marks each floor line, flush with party walls.
  for (let i = rise ? 1 : 2; i < floors; i++)
    stringCourse(s, row, sh.outer, 0.08 + 0.86 + rise + (i - 1) * floorH, L.trim);
  if (corner) anchors.sills = cornerSills(anchors.lights!, corner, corner === 'R' ? x1 : x0, z1);
  releaseFrames(s);
  return { s, anchors };
}

// --- Workshop (crafts zone) ---------------------------------------------------------------------

export function workbench(s: ShapeBuilder, x: number, z: number, alongX: boolean, rnd: () => number): void {
  const L = 0.24;
  const P = (a: number, y: number, c: number): V3 => (alongX ? [x + a, y, z + c] : [x + c, y, z + a]);
  const top = vary(palette.wood, rnd, 0.5);
  const a = P(-L, 0.2, -0.09);
  const b = P(L, 0.23, 0.09);
  s.box(
    Math.min(a[0], b[0]),
    0.2,
    Math.min(a[2], b[2]),
    Math.max(a[0], b[0]),
    0.23,
    Math.max(a[2], b[2]),
    top,
  );
  for (const [la, lc] of [
    [-L + 0.03, -0.07],
    [L - 0.03, -0.07],
    [-L + 0.03, 0.07],
    [L - 0.03, 0.07],
  ] as const)
    beam(s, P(la, 0, lc), P(la, 0.2, lc), 0.012, palette.timber);
  // A vice, a mallet and shavings.
  const v = P(L - 0.05, 0.23, 0.09);
  s.box(v[0] - 0.03, 0.2, v[2] - 0.02, v[0] + 0.03, 0.27, v[2] + 0.02, palette.metal);
  const m = P(-0.05, 0.235, 0);
  s.box(m[0] - 0.04, 0.23, m[2] - 0.02, m[0] + 0.04, 0.26, m[2] + 0.02, vary(palette.wood, rnd, 1.2));
  const sh = P(0.08, 0.232, -0.03);
  s.blob(sh[0], sh[1], sh[2], 0.04, 0.008, 0.03, 0xe6cfa0, 0);
}

export function workshopOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const L = homeLook(opts, 51);
  const { rnd, look } = L;
  const { s, anchors } = start(opts);
  const doorU = ex + 0.5;
  const yardRight = doorU < w / 2;
  const bw = w >= 3 ? 1.75 : w - 0.36;
  const x0 = w >= 3 ? (yardRight ? 0.2 : w - 0.2 - bw) : 0.18;
  const x1 = x0 + bw;
  const z1 = d >= 3 ? d - 0.85 : d - 0.3;
  const z0 = 0.2;
  const wall: WallMaterial = L.wall === 'plaster' && look() < 0.5 ? 'weatherboard' : L.wall;
  const wallColor = wall === L.wall ? L.wallColor : vary(0xa58a72, rnd, 0.5);
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.08,
    wallH: 0.86,
    wall,
    wallColor,
    trim: L.trim,
    roof: {
      shape: L.roofShape === 'hip' ? 'halfHip' : L.roofShape,
      material: L.roofMaterial === 'thatch' ? 'shingle' : L.roofMaterial,
      color: L.roofMaterial === 'thatch' ? vary(0xa58a72, rnd, 0.5) : L.roofColor,
      rise: 0.66 * characterOf(opts).pitch,
      overhang: 0.16,
      ridgeAlongX: false,
    },
    rnd,
  });
  const clad = claddingDepth(wall);
  const front: Face = { dir: 'z+', plane: z1 };
  const du = clamp(doorU, x0 + 0.4, x1 - 0.4);
  doorPart(
    s,
    front,
    du,
    0.56,
    0.62,
    vary(L.accent === palette.white ? 0x86a56c : L.accent, rnd, 0.5),
    L.trim,
    'double',
    clad,
  );
  const trade = makingOf(opts);
  s.detail(() => {
    // Wide multi-pane workshop windows down the long sides, a loft door with a hoist at the front.
    const style: WindowStyle = { frame: L.frame, shutter: null, box: false, flowers: [] };
    for (const f of [
      { dir: 'x+', plane: x1 },
      { dir: 'x-', plane: x0 },
    ] as Face[])
      windowRow(s, f, z0, z1, 0.5, style, rnd, anchors.lights!, [], 0.48, [0.3, 0.26], clad);
    faceBox(s, front, du - 0.14, sh.top + 0.06, clad, du + 0.14, sh.top + 0.34, clad + 0.02, L.trim);
    faceBox(
      s,
      front,
      du - 0.11,
      sh.top + 0.08,
      clad + 0.02,
      du + 0.11,
      sh.top + 0.31,
      clad + 0.03,
      vary(palette.wood, rnd, 0.5),
    );
    beam(
      s,
      facePoint(front, du, sh.top + 0.46, -0.1),
      facePoint(front, du, sh.top + 0.46, 0.34),
      0.022,
      L.trim,
    );
    beam(
      s,
      facePoint(front, du, sh.top + 0.44, 0.31),
      facePoint(front, du, sh.top - 0.12, 0.31),
      0.004,
      0xbfa27a,
    );
    hangingSign(
      s,
      front,
      du + 0.42 < x1 ? du + 0.42 : du - 0.42,
      0.82,
      vary(palette.paper, rnd, 0.3),
      (trade && EMBLEMS[trade]) || EMBLEMS.tools!,
    );
    anchors.lights!.push(wallLantern(s, facePoint(front, du - 0.38, 0.7, clad), [0, 0, 1]));
    // The yard: packed earth, a workbench, a sawhorse, what it is making and what it needs.
    const yx0 = yardRight ? x1 + 0.08 : 0.08;
    const yx1 = yardRight ? w - 0.08 : x0 - 0.08;
    const yardZ1 = d - 0.08;
    if (yx1 - yx0 > 0.4) {
      s.rbox(yx0, 0, z0 + 0.1, yx1, 0.008, yardZ1, vary(0xd0b58c, rnd, 0.4), 0.05);
      workbench(s, (yx0 + yx1) / 2, z0 + 0.45, true, rnd);
      sawhorse(s, (yx0 + yx1) / 2, z0 + 0.95, false, rnd);
      if (trade)
        pileOf(
          s,
          trade,
          Math.max(2, Math.round((opts?.params?.[`out:${trade}`] as number | undefined) ?? 2)),
          (yx0 + yx1) / 2,
          0,
          yardZ1 - 0.42,
          rnd,
        );
      else for (let i = 0; i < 3; i++) crateOf(s, '', yx0 + 0.18 + i * 0.22, 0, yardZ1 - 0.3, rnd);
      barrel(s, yx1 - 0.1, 0, z0 + 0.2, rnd);
      barrel(s, yx1 - 0.1, 0, z0 + 0.38, rnd, 0.85);
      // A spare cart wheel against the wall and offcuts in a crate.
      const wx = yardRight ? x1 + 0.05 : x0 - 0.05;
      cylX(s, wx - 0.02, wx + 0.02, 0.17, z1 - 0.3, 0.16, palette.darkWood, 10);
      cylX(s, wx - 0.03, wx + 0.03, 0.17, z1 - 0.3, 0.04, palette.metal, 6);
      crateOf(s, 'planks', (yx0 + yx1) / 2 + 0.22, 0, z0 + 0.95, rnd);
      gardenEdge(s, 'picket', [yx0, yardZ1], [yx1, yardZ1], rnd, undefined, vary(0x9a7a52, rnd, 0.4));
    } else if (d >= 3) {
      s.rbox(x0, 0, z1 + 0.1, x1, 0.008, d - 0.08, vary(0xd0b58c, rnd, 0.4), 0.05);
      workbench(s, x0 + 0.4, d - 0.4, true, rnd);
      if (trade) pileOf(s, trade, 2, x1 - 0.4, 0, d - 0.42, rnd);
    }
    if (L.leanTo && yardRight === false && x0 > 0.5)
      leanToPart(
        s,
        { dir: 'x-', plane: x0 },
        z0 + 0.1,
        z0 + 0.9,
        0.34,
        0.66,
        0.42,
        vary(0xb68c64, rnd, 0.4),
        vary(sh.roof.color, rnd, 0.3),
        sh.roof.material,
        L.trim,
        rnd,
      );
    else if (L.leanTo && yardRight && w - x1 > 0.5)
      leanToPart(
        s,
        { dir: 'x+', plane: x1 },
        z0 + 0.1,
        z0 + 0.9,
        0.34,
        0.66,
        0.42,
        vary(0xb68c64, rnd, 0.4),
        vary(sh.roof.color, rnd, 0.3),
        sh.roof.material,
        L.trim,
        rnd,
      );
  });
  // A brick flue or a stovepipe, smoking while the bench is busy.
  const fx = (x0 + x1) / 2 + (look() < 0.5 ? 0.3 : -0.3);
  const fz = z0 + 0.4;
  if (look() < 0.5) anchors.smoke!.push(chimneyPart(s, fx, fz, sh.top - 0.1, sh.ridge + 0.1, palette.brick));
  else {
    s.cylinder(fx, fz, 0.045, 0.045, sh.top, sh.ridge + 0.22, palette.metal, 6);
    s.cylinder(fx, fz, 0.08, 0, sh.ridge + 0.22, sh.ridge + 0.3, palette.metal, 6);
    anchors.smoke!.push([fx, sh.ridge + 0.32, fz]);
  }
  if (L.custom.sign) signBoard(s, front, du, sh.top - 0.06, 0.5, clad, anchors);
  return { s, anchors };
}

// --- Farmstead (farms zone) ---------------------------------------------------------------------

export function farmsteadOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const L = homeLook(opts, 61);
  const { rnd, look } = L;
  const { s, anchors } = start(opts);
  const doorU = ex + 0.5;
  const left = doorU <= w / 2 + 0.01;
  // The farmhouse faces the road on one side, the barn stands at the back on the other with the
  // yard in front of its doors, and the produce corner (pen, trees, rows) hides behind the house.
  const hx0 = left ? 0.18 : w - 1.4;
  const hx1 = hx0 + 1.22;
  const hz1 = d - 0.4;
  const hz0 = hz1 - 1.0;
  const house = shell(s, {
    lot: [w, d],
    x0: hx0,
    z0: hz0,
    x1: hx1,
    z1: hz1,
    base: 0.08,
    wallH: 0.74,
    wall: L.wall,
    wallColor: L.wallColor,
    trim: L.trim,
    roof: {
      shape: L.roofShape,
      material: L.roofMaterial,
      color: L.roofColor,
      rise: 0.56,
      overhang: 0.16,
      ridgeAlongX: true,
    },
    rnd,
  });
  const clad = claddingDepth(L.wall);
  const hFront: Face = { dir: 'z+', plane: hz1 };
  const hdoor = clamp(doorU, hx0 + 0.3, hx1 - 0.3);
  doorPart(s, hFront, hdoor, 0.26, 0.58, L.accent, L.trim, 'dutch', clad);
  if (L.chimney)
    anchors.smoke!.push(
      chimneyPart(
        s,
        left ? hx0 + 0.26 : hx1 - 0.26,
        (hz0 + hz1) / 2,
        house.top - 0.1,
        house.ridge + 0.1,
        L.wall === 'stone' ? vary(L.wallColor, rnd) : palette.brick,
      ),
    );
  // The barn: weatherboard in barn red (or the district's stone), a gambrel or long gable roof.
  const bx0 = left ? w - 1.48 : 0.16;
  const bx1 = bx0 + 1.32;
  const bz0 = 0.16;
  const bz1 = Math.max(0.9, Math.min(d - 1.3, 1.45));
  const stoneBarn = L.wall === 'stone' || L.wall === 'brick';
  const barn = shell(s, {
    lot: [w, d],
    x0: bx0,
    z0: bz0,
    x1: bx1,
    z1: bz1,
    base: 0.06,
    wallH: 0.68,
    wall: stoneBarn ? L.wall : 'weatherboard',
    wallColor: stoneBarn ? L.wallColor : vary(look() < 0.6 ? 0xc05f4c : 0xa58a72, rnd, 0.4),
    trim: stoneBarn ? L.trim : palette.white,
    roof: {
      shape: look() < 0.5 ? 'gambrel' : 'gable',
      material: L.roofMaterial === 'thatch' ? 'thatch' : look() < 0.5 ? 'shingle' : 'slate',
      color: L.roofMaterial === 'thatch' ? L.roofColor : vary(0x8a827c, rnd, 0.5),
      rise: 0.78,
      overhang: 0.12,
      ridgeAlongX: false,
    },
    rnd,
  });
  const bFront: Face = { dir: 'z+', plane: bz1 };
  doorPart(s, bFront, (bx0 + bx1) / 2, 0.56, 0.56, vary(0xa9503f, rnd, 0.5), palette.white, 'double', 0.02);
  s.detail(() => {
    weathervane(s, (bx0 + bx1) / 2, barn.ridge + 0.02, (bz0 + bz1) / 2);
    const style = windowsOf(L);
    windowRow(s, hFront, hx0, hx1, 0.5, style, rnd, anchors.lights!, [hdoor], 0.55, [0.18, 0.2], clad);
    windowPart(
      s,
      { dir: 'x+', plane: hx1 },
      (hz0 + hz1) / 2,
      0.5,
      0.16,
      0.18,
      { ...style, box: false },
      rnd,
      anchors.lights,
      clad,
    );
    windowPart(
      s,
      { dir: 'x-', plane: hx0 },
      (hz0 + hz1) / 2,
      0.5,
      0.16,
      0.18,
      { ...style, box: false },
      rnd,
      anchors.lights,
      clad,
    );
    if (L.porch)
      porchPart(
        s,
        hFront,
        hdoor,
        0.3,
        0.74,
        0.24,
        vary(L.roofMaterial === 'thatch' ? palette.roofTerracotta : L.roofColor, rnd, 0.4),
        L.trim,
        true,
      );
    // The yard: packed earth in front of the barn doors, a pump and trough, hens and hay.
    const yx0 = left ? hx1 + 0.06 : 0.1;
    const yx1 = left ? w - 0.1 : hx0 - 0.06;
    s.rbox(yx0, 0, bz1 + 0.04, yx1, 0.007, d - 0.12, vary(0xd0b58c, rnd, 0.4), 0.06);
    pump(s, left ? yx1 - 0.14 : yx0 + 0.14, bz1 + 0.3, palette.navy);
    trough(s, left ? yx1 - 0.14 : yx0 + 0.14, bz1 + 0.62, false, true);
    hayBale(s, left ? bx0 + 0.24 : bx1 - 0.24, 0, bz1 + 0.2, true, rnd);
    hayBale(s, left ? bx0 + 0.24 : bx1 - 0.24, 0.14, bz1 + 0.2, true, rnd);
    // The hens, their cock and whoever else keeps this yard walk about in it (the client's animals layer). The draws
    // four still hens used to take are drawn, so nothing after them moves.
    for (let i = 0; i < 24; i++) rnd();
    // (Before the bales and beside the trough, or they walk through both.)
    const yard = {
      kind: 'hen' as const,
      pen: [yx0 + (left ? 0.12 : 0.25), bz1 + 0.34, yx1 - (left ? 0.25 : 0.12), d - 0.2] as [
        number,
        number,
        number,
        number,
      ],
      count: 4,
    };
    // The produce corner behind the house: what this farm grows.
    const make = makingOf(opts) ?? ['vegetables', 'wheat', 'apples', 'wool', 'milk'][Math.floor(look() * 5)]!;
    const px0 = left ? 0.1 : bx1 + 0.12;
    const px1 = left ? bx0 - 0.12 : w - 0.1;
    const pz0 = 0.12;
    const pz1 = hz0 - 0.2;
    if (px1 - px0 > 0.45 && pz1 - pz0 > 0.45) {
      if (make === 'wool' || make === 'milk') {
        for (const [a, b] of [
          [
            [px0, pz0],
            [px1, pz0],
          ],
          [
            [px1, pz0],
            [px1, pz1],
          ],
          [
            [px1, pz1],
            [px0, pz1],
          ],
          [
            [px0, pz1],
            [px0, pz0],
          ],
        ] as [[number, number], [number, number]][])
          postAndRail(s, a, b, rnd);
        trough(s, (px0 + px1) / 2, pz0 + 0.14, true, false);
        anchors.animals = [
          {
            kind: make === 'wool' ? 'sheep' : 'cow',
            pen: [px0 + 0.12, pz0 + 0.3, px1 - 0.12, pz1 - 0.1],
            count: make === 'wool' ? 3 : 1,
          },
        ];
      } else if (make === 'apples') {
        for (let i = 0; i < 2; i++) {
          const tx = px0 + (px1 - px0) * (0.3 + i * 0.4);
          const tz = pz0 + (pz1 - pz0) * (i === 0 ? 0.35 : 0.65);
          orchardTree(s, tx, tz, 0.85, rnd);
        }
      } else if (make === 'wheat') {
        s.rbox(px0, 0, pz0, px1, 0.012, pz1, 0x9a7a48, 0.03);
        const n = Math.max(2, Math.round((px1 - px0) / 0.2));
        for (let i = 0; i < n; i++)
          for (let j = 0; j < 2; j++) {
            const sx = px0 + (px1 - px0) * ((i + 0.5) / n);
            const sz = pz0 + (pz1 - pz0) * (j === 0 ? 0.3 : 0.7);
            s.cylinder(sx, sz, 0.06, 0.02, 0, 0.2, vary(GOOD_COLORS.wheatDark, rnd, 0.5), 6);
            s.cylinder(sx, sz, 0.05, 0, 0.16, 0.27, vary(GOOD_COLORS.wheat, rnd, 0.5), 6);
          }
      } else vegRows(s, px0, pz0, px1, pz1, rnd, px1 - px0 > pz1 - pz0);
    }
    anchors.animals = [...(anchors.animals ?? []), yard];
    pileOf(
      s,
      make,
      Math.round((opts?.params?.[`out:${make}`] as number | undefined) ?? 0),
      (yx0 + yx1) / 2,
      0,
      d - 0.42,
      rnd,
    );
    // The front fence, with a gate to the yard and another to the house door.
    const gates = Math.abs(hdoor - doorU) > 0.45 ? [Math.min(hdoor, doorU), Math.max(hdoor, doorU)] : [doorU];
    let fx = 0.06;
    for (const g of gates) {
      postAndRail(s, [fx, d - 0.06], [g - 0.2, d - 0.06], rnd);
      fx = g + 0.2;
    }
    postAndRail(s, [fx, d - 0.06], [w - 0.06, d - 0.06], rnd);
    steppingStones(s, hdoor, hz1 + 0.15, d - 0.08, rnd);
  });
  return { s, anchors };
}
