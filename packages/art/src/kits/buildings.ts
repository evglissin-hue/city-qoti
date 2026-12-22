// Storybook homes and civic buildings from the part library: cottages, houses, the shed, the town
// hall, the well and the windmill. Every building gets its own variety from its seed (roof shape
// and material, wall material, porches, props) and honors the player's customization (wall, roof
// and accent swatches, roof material, window boxes, shutters, chimney, sign) from `opts.params`.
import type { ShapeBuilder } from '../geometry';
import { seeded, vary, type V3 } from '../geometry';
import { GLOW_DIAL } from '../homeCodes';
import { palette, PLASTERS } from '../palette';
import { beam, panel } from '../shapes';
import {
  chimneyPart,
  claddingDepth,
  doorPart,
  dormerPart,
  faceBox,
  facePoint,
  foundationPart,
  holdFrames,
  outwardOf,
  porchPart,
  releaseFrames,
  wallsOf,
  windowPart,
  type Face,
  type WallMaterial,
  type WindowStyle,
  type WallSpec,
  kitBuilder,
  WALL_JITTER,
  wallSurface,
} from './parts';
import { SURFACE } from '../surface';
import { leanTo } from './levelPieces';
import { eraRise, fitRow, ROW_NATIVE_STOREYS, rowOf, STOREY_H, storeyLift, storeysOf } from './rows';
import { vanePost } from './birds';
import { eraOf, eraRoof, eraSet, eraWall, type EraSet } from './era';
import { doorRose, wallGarden } from './blooms';
import { seasonedRoof } from './district';
import {
  characterOf,
  finials,
  gableFits,
  gablePlace,
  homeGable,
  outsideStack,
  slopeDormer,
  STACK_OUT,
} from './massing';
import { barrel, bench, flowerPot, wallLantern } from './props';
import {
  gableEnds,
  roofPart,
  VERGE_OVERHANG,
  type RoofMaterial,
  type RoofShape,
  type RoofSpec,
} from './roofs';
import { customOf, FLOWERS, pickWeighted, roofColor, streams, type Custom } from './style';
import type { Kit, KitAnchors, KitBuildOptions, KitPart } from './types';

export interface Built {
  s: ShapeBuilder;
  anchors: KitAnchors;
}

export interface ShellSpec {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  base: number;
  wallH: number;
  wall: WallMaterial;
  wallColor: number;
  trim: number;
  /** An upper floor in another material, starting `at` above the base, oversailing by `jetty`. */
  upper?: { at: number; wall: WallMaterial; color: number; jetty: number };
  /**
   * Draws the ground floor's walls in place of one box (a canted corner), given the spec the box
   * would have had. Absent: `wallsOf`.
   */
  lowerWalls?: (s: ShapeBuilder, w: WallSpec) => void;
  /** Leave the downpipe out (a canted corner has a door where it would stand). */
  noDownpipe?: boolean;
  roof: {
    shape: RoofShape;
    material: RoofMaterial;
    color: number;
    rise: number;
    overhang: number;
    ridgeAlongX: boolean;
  };
  rnd: () => number;
  /**
   * Party walls, where the house joins a neighbor on its left (x-) or right (x+) side: the
   * neighbor's eave height on that side. Those faces are left out below it (shown above, where a
   * taller house steps up), the plinth runs through, and the roof stops flush with no verge.
   */
  party?: PartySides;
  /**
   * The lot this house stands on, [width, depth] in tiles (kit-local, from 0, 0). The roof's
   * overhang and verges are clamped to it, so an unjoined house never roofs over its neighbor.
   */
  lot?: [number, number];
}

/** A house's party walls: the neighbor's eave height on each joined side. */
export interface PartySides {
  l?: number;
  r?: number;
}

export interface Shell {
  /** Top of the walls and the ridge. */
  top: number;
  ridge: number;
  roof: RoofSpec;
  /** Outline of the top floor (with its jetty). */
  outer: [number, number, number, number];
}

/**
 * A shell as the era builds it: the era's walls and roof covering, no jetty (the floor above
 * stands flush, over a string course), and a shallower pitch under slate.
 */
function eraShell(set: EraSet, sp: ShellSpec): ShellSpec {
  const wall = eraWall(set, sp.wall, sp.wallColor);
  const up = sp.upper ? eraWall(set, sp.upper.wall, sp.upper.color) : undefined;
  const roof = eraRoof(set, sp.roof.material, sp.roof.color);
  const pitched = sp.roof.shape === 'gable' || sp.roof.shape === 'hip' || sp.roof.shape === 'halfHip';
  return {
    ...sp,
    wall: wall.material,
    wallColor: wall.color,
    ...(sp.upper && up
      ? {
          upper: {
            at: sp.upper.at,
            wall: up.material,
            color: up.color,
            jetty: Math.min(sp.upper.jetty, 0.02),
          },
        }
      : {}),
    roof: {
      ...sp.roof,
      material: roof.material,
      color: roof.color,
      rise: pitched && roof.material === 'slate' ? sp.roof.rise * 0.84 : sp.roof.rise,
    },
  };
}

/** Foundation, walls (one or two materials), gable ends and the roof. */
export function shell(s: ShapeBuilder, asked: ShellSpec): Shell {
  const set = eraSet(s);
  const sp = set ? eraShell(set, asked) : asked;
  const { x0, z0, x1, z1, base, rnd } = sp;
  const party = sp.party ?? {};
  const pl = party.l !== undefined;
  const pr = party.r !== undefined;
  const skip = (pl ? 'l' : '') + (pr ? 'r' : '');
  foundationPart(s, pl ? x0 : x0 - 0.05, z0 - 0.05, pr ? x1 : x1 + 0.05, z1 + 0.05, base, skip);
  const top = base + sp.wallH;
  let outer: [number, number, number, number] = [x0, z0, x1, z1];
  let topMaterial = sp.wall;
  let topColor = sp.wallColor;
  const partyWalls = (): Partial<Pick<WallSpec, 'skip' | 'partyFrom'>> =>
    skip ? { skip, partyFrom: { ...(pl ? { l: party.l! } : {}), ...(pr ? { r: party.r! } : {}) } } : {};
  if (sp.upper) {
    const yu = base + sp.upper.at;
    (sp.lowerWalls ?? wallsOf)(s, {
      material: sp.wall,
      x0,
      z0,
      x1,
      z1,
      y0: base,
      y1: yu,
      color: sp.wallColor,
      trim: sp.trim,
      rnd,
      capped: true,
      ...partyWalls(),
    });
    const j = sp.upper.jetty;
    outer = [pl ? x0 : x0 - j, z0 - j, pr ? x1 : x1 + j, z1 + j];
    // The jetty's joist ends and sill beam (flush with a party wall), and shade under the jetty.
    // The Age of Steam has no jetty to carry: a string course marks the floor (`dressings`).
    if (!set) {
      s.surface(SURFACE.timber);
      s.box(
        pl ? outer[0] : outer[0] - 0.02,
        yu - 0.06,
        outer[1] - 0.02,
        pr ? outer[2] : outer[2] + 0.02,
        yu + 0.02,
        outer[3] + 0.02,
        sp.trim,
        skip + (s.low ? 't' : ''),
      );
      s.surface(SURFACE.plain);
    }
    if (j > 0.04) s.occlude(x0 - 0.02, yu - 0.25, z0 - 0.02, x1 + 0.02, yu, z1 + 0.02, 0.18, 0.12);
    wallsOf(s, {
      material: sp.upper.wall,
      x0: outer[0],
      z0: outer[1],
      x1: outer[2],
      z1: outer[3],
      y0: yu + 0.02,
      y1: top,
      color: sp.upper.color,
      trim: sp.trim,
      rnd,
      ...partyWalls(),
    });
    topMaterial = sp.upper.wall;
    topColor = sp.upper.color;
  } else {
    (sp.lowerWalls ?? wallsOf)(s, {
      material: sp.wall,
      x0,
      z0,
      x1,
      z1,
      y0: base,
      y1: top,
      color: sp.wallColor,
      trim: sp.trim,
      rnd,
      ...partyWalls(),
    });
  }
  const r = sp.roof;
  // A hipped end cannot meet a party wall: a joined end is a gable.
  const endJoined = r.ridgeAlongX && (pl || pr);
  const shape: RoofShape = endJoined && (r.shape === 'hip' || r.shape === 'halfHip') ? 'gable' : r.shape;
  // A mansard stands on its cornice with hardly any eaves.
  const ov = shape === 'mansard' ? 0.05 : r.overhang + (r.material === 'thatch' ? 0.06 : 0);
  // Gable ends overhang only a little (verges); eaves get the full overhang.
  const verge = shape === 'hip' || shape === 'mansard' ? ov : Math.min(ov, VERGE_OVERHANG);
  const ox = r.ridgeAlongX ? verge : ov;
  const oz = r.ridgeAlongX ? ov : verge;
  const ridge = top + r.rise + (r.material === 'thatch' ? 0.08 : 0);
  // The eaves and verges stop at the lot's edge (never past it, on any side).
  // The ridge cap and verge boards reach a hair past the outline, so the clamp keeps them off the edge.
  const PAD = 0.04;
  const [lotW, lotD] = sp.lot ? [sp.lot[0] - PAD, sp.lot[1] - PAD] : [Infinity, Infinity];
  const roof: RoofSpec = {
    shape,
    material: r.material,
    x0: pl ? outer[0] : Math.max(sp.lot ? PAD : -Infinity, outer[0] - ox),
    z0: Math.max(sp.lot ? PAD : -Infinity, outer[1] - oz),
    x1: pr ? outer[2] : Math.min(lotW, outer[2] + ox),
    z1: Math.min(lotD, outer[3] + oz),
    y0: top - 0.05 - (r.material === 'thatch' ? 0.04 : 0),
    y1: ridge,
    color: r.color,
    trim: vary(palette.timber, rnd, 0.4),
    ridgeAlongX: r.ridgeAlongX,
    rnd,
    ...(skip ? { flush: skip } : {}),
  };
  const gableColor =
    topMaterial === 'stone' || topMaterial === 'brick' || topMaterial === 'log'
      ? topMaterial === 'log'
        ? vary(palette.wood, rnd, 0.6)
        : topColor
      : topColor;
  s.surface(wallSurface(topMaterial)).jitter(WALL_JITTER);
  gableEnds(s, roof, outer[0], outer[1], outer[2], outer[3], top, gableColor);
  s.jitter(0).surface(SURFACE.plain);
  if (topMaterial === 'timber' && roof.shape !== 'hip')
    s.nearOnly(() => gableTimbers(s, roof, outer, top, sp.trim));
  // Shade on the walls under deep eaves.
  if (ov >= 0.15) s.occlude(outer[0], top - 0.12, outer[1], outer[2], top + 0.2, outer[3], 0.1, 0.25);
  s.nearOnly(() => dressings(s, sp, outer, top, roof, skip, set));
  roofPart(s, roof);
  return { top, ridge, roof, outer };
}

/**
 * The near level's masonry and rainwater: a string course at the floor line and a cornice
 * under the eaves of brick and stone fronts, gutters along tiled and slated eaves, and a downpipe
 * at an open front corner.
 */
function dressings(
  s: ShapeBuilder,
  sp: ShellSpec,
  outer: [number, number, number, number],
  top: number,
  roof: RoofSpec,
  skip: string,
  set?: EraSet,
): void {
  const masonry = (m: WallMaterial): boolean => m === 'brick' || m === 'stone' || m === 'stucco';
  const [ox0, oz0, ox1, oz1] = outer;
  const stone = set?.stone ?? palette.stone;
  const band = (x0: number, z0: number, x1: number, z1: number, d: number, y0: number, y1: number): void => {
    s.box(
      skip.includes('l') ? x0 : x0 - d,
      y0,
      z0 - d,
      skip.includes('r') ? x1 : x1 + d,
      y1,
      z1 + d,
      stone,
      skip,
    );
  };
  s.surface(SURFACE.stone);
  if (sp.upper && masonry(sp.wall) && masonry(sp.upper.wall)) {
    const yu = sp.base + sp.upper.at;
    band(sp.x0, sp.z0, sp.x1, sp.z1, 0.03, yu - 0.035, yu + 0.015);
  }
  const topWall = sp.upper?.wall ?? sp.wall;
  if (topWall === 'brick' || (set && masonry(topWall))) {
    band(ox0, oz0, ox1, oz1, 0.035, top - 0.1, top - 0.065);
    band(ox0, oz0, ox1, oz1, 0.05, top - 0.065, top - 0.02);
  }
  s.surface(SURFACE.plain);
  if (roof.material === 'thatch' || roof.shape === 'lean') return;
  // Gutters run along the eaves (the roof's low edges), a downpipe drops at an open front corner.
  const gy = roof.y0 - 0.05;
  const metal = palette.metal;
  if (roof.ridgeAlongX) {
    for (const z of [roof.z0 + 0.03, roof.z1 - 0.03])
      s.box(roof.x0, gy - 0.04, z - 0.025, roof.x1, gy, z + 0.025, metal, 'b' + skip);
  } else {
    for (const x of [roof.x0 + 0.03, roof.x1 - 0.03])
      s.box(x - 0.025, gy - 0.04, roof.z0, x + 0.025, gy, roof.z1, metal, 'b');
  }
  if ((skip.includes('l') && skip.includes('r')) || sp.noDownpipe) return;
  const right = !skip.includes('r');
  const px = right ? ox1 - 0.03 : ox0 + 0.03;
  const pz = roof.ridgeAlongX ? oz1 + 0.035 : oz1 - 0.03;
  const gx = roof.ridgeAlongX ? px : right ? roof.x1 - 0.03 : roof.x0 + 0.03;
  beam(s, [gx, gy - 0.03, roof.ridgeAlongX ? roof.z1 - 0.03 : pz], [px, gy - 0.12, pz], 0.014, metal);
  beam(s, [px, gy - 0.12, pz], [px, 0.04, pz], 0.014, metal);
}

/** A king post and two struts in each gable end, for timber-framed buildings. */
function gableTimbers(
  s: ShapeBuilder,
  roof: RoofSpec,
  outer: [number, number, number, number],
  top: number,
  trim: number,
): void {
  const along = roof.ridgeAlongX;
  const [x0, z0, x1, z1] = outer;
  const a0 = along ? x0 : z0;
  const a1 = along ? x1 : z1;
  const c0 = along ? z0 : x0;
  const c1 = along ? z1 : x1;
  const cm = (c0 + c1) / 2;
  const peak = roof.shape === 'halfHip' ? top + (roof.y1 - top) * 0.45 : roof.y1 - 0.12;
  for (const ae of [a0, a1]) {
    const o = ae === a0 ? -0.012 : 0.012;
    const P = (c: number, y: number): V3 => (along ? [ae + o, y, c] : [c, y, ae + o]);
    if (roof.shape === 'lean') continue;
    beam(s, P(cm, top), P(cm, peak), 0.02, trim);
    beam(s, P(cm, top + 0.04), P(cm - (cm - c0) * 0.5, top + (peak - top) * 0.45), 0.015, trim);
    beam(s, P(cm, top + 0.04), P(cm + (c1 - cm) * 0.5, top + (peak - top) * 0.45), 0.015, trim);
  }
}

export function windowStyle(
  c: Custom,
  accent: number,
  defaults: { box: boolean; shutters: boolean },
): WindowStyle {
  return {
    frame: palette.white,
    shutter: (c.shutters ?? defaults.shutters) ? accent : null,
    box: c.windowBoxes ?? defaults.box,
    flowers: c.windowFlowers === null ? FLOWERS : [c.windowFlowers],
  };
}

/** Windows spaced along a face between u0 and u1 at height y, skipping anything near `avoid`. */
export function windowRow(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  style: WindowStyle,
  rnd: () => number,
  lights: V3[],
  avoid: number[] = [],
  spacing = 0.62,
  size: [number, number] = [0.2, 0.22],
  o = 0,
): void {
  const len = u1 - u0;
  const n = Math.max(1, Math.floor(len / spacing));
  for (let i = 0; i < n; i++) {
    const u = u0 + (len * (i + 0.5)) / n;
    if (avoid.some((a) => Math.abs(a - u) < 0.36)) continue;
    windowPart(s, f, u, y, size[0], size[1], style, rnd, lights, o);
  }
}

// --- Floors and corners of the cottage and the house -------------------------------------------

/** The floors a row kit draws (`params.storeys`, or its native storeys when absent). */
export interface Floors {
  storeys: number;
  /** Full floors. */
  whole: number;
  /** A room in the roof on top (a knee wall and a dormer). */
  half: boolean;
  /** Added to the kit's native wall height (`storeyLift`); zero at the native storeys in the Old Age. */
  lift: number;
  /** Storeys are absent or equal the kit's native: the kit draws exactly today's look. */
  native: boolean;
  /** One whole floor's height in the kit's era (`STOREY_H`, taller in the Age of Steam). */
  floorH: number;
  /** How much higher each floor above the ground floor starts than in the Old Age, a floor. */
  rise: number;
}

export function floorsOf(kit: 'cottage' | 'house', opts: KitBuildOptions | undefined): Floors {
  const given = storeysOf(opts);
  const storeys = given ?? ROW_NATIVE_STOREYS[kit]!;
  const whole = Math.floor(storeys);
  const era = eraOf(opts);
  return {
    storeys,
    whole,
    half: storeys > whole,
    lift: storeyLift(kit, given, era),
    native: storeys === ROW_NATIVE_STOREYS[kit],
    floorH: STOREY_H + eraRise(era),
    rise: eraRise(era),
  };
}

/** A window style for floor `i` (0 is the ground floor): flower boxes only on the lower two, and from the third floor up a lean far level: the glass alone. */
export function floorStyle(style: WindowStyle, i: number): WindowStyle {
  return i >= 2 ? { ...style, box: false, lean: true } : style;
}

/**
 * Thin trim bands (0.03 tall, a hair proud) around an outline at each height in `ys`, near
 * level only. Party sides (`skip` letters 'l' and 'r') stay flush, so a band never crosses a party wall.
 */
export function stringCourses(
  s: ShapeBuilder,
  outer: readonly [number, number, number, number],
  skip: string,
  ys: readonly number[],
  trim: number,
): void {
  if (!ys.length) return;
  const [x0, z0, x1, z1] = outer;
  s.nearOnly(() => {
    // Dark timber bands in the Old Age; a dressed stone course in the Age of Steam.
    s.surface(eraSet(s) ? SURFACE.stone : SURFACE.timber);
    for (const y of ys)
      s.box(
        skip.includes('l') ? x0 : x0 - 0.02,
        y - 0.015,
        z0 - 0.02,
        skip.includes('r') ? x1 : x1 + 0.02,
        y + 0.015,
        z1 + 0.02,
        trim,
        skip + 'b',
      );
    s.surface(SURFACE.plain);
  });
}

/**
 * A corner lot's second front, on one floor: front-quality windows (the front's boxes and
 * shutters, each with its sill) along the side face, leaving the front corner to the lantern.
 */
export function cornerWindows(
  s: ShapeBuilder,
  f: Face,
  z0: number,
  z1: number,
  y: number,
  style: WindowStyle,
  rnd: () => number,
  lights: V3[],
  o: number,
  spacing = 0.5,
): void {
  windowRow(s, f, z0, Math.max(z0 + 0.4, z1 - 0.22), y, style, rnd, lights, [], spacing, [0.2, 0.22], o);
}

/**
 * A lantern at the front corner of a corner lot's second face, and a small bench against it
 * when the lot leaves room (a gap of 0.3 to 0.6 tiles; wider gaps hold a garden instead).
 */
export function cornerDressing(
  s: ShapeBuilder,
  side: 'L' | 'R',
  wallX: number,
  lotW: number,
  z1: number,
  y: number,
  clad: number,
  rnd: () => number,
  lights: V3[],
): void {
  const f: Face = { dir: side === 'R' ? 'x+' : 'x-', plane: wallX };
  s.detail(() => {
    lights.push(wallLantern(s, facePoint(f, z1 - 0.08, y, clad), outwardOf(f)));
    const gap = side === 'R' ? lotW - wallX : wallX;
    if (gap >= 0.3 && gap <= 0.6) bench(s, side === 'R' ? wallX + 0.11 : wallX - 0.11, z1 - 0.34, false, rnd);
  });
}

/** A hanging plank sign board for custom sign text, mounted above a door. */
export function signBoard(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  w: number,
  o: number,
  anchors: KitAnchors,
): void {
  faceBox(s, f, u - w / 2 - 0.02, y - 0.09, o, u + w / 2 + 0.02, y + 0.09, o + 0.02, palette.timber);
  faceBox(s, f, u - w / 2, y - 0.075, o + 0.02, u + w / 2, y + 0.075, o + 0.03, palette.paper);
  const n =
    f.dir === 'z+' ? [0, 0, 1] : f.dir === 'z-' ? [0, 0, -1] : f.dir === 'x+' ? [1, 0, 0] : [-1, 0, 0];
  anchors.sign = { center: facePoint(f, u, y, o + 0.032), normal: n as V3, width: w, height: 0.15 };
}

// --- Cottage, house, shed --------------------------------------------------------------------------

/** The cottage's seeded choices, shared with the townhouse it upgrades into. */
export interface CottageChoices {
  shape: RoofShape;
  material: RoofMaterial;
  wallMat: WallMaterial;
  plaster: number;
  wallColor: number;
  accent: number;
  porch: boolean;
  rnd: () => number;
  look: () => number;
  c: Custom;
}

export function cottageChoices(opts: KitBuildOptions | undefined): CottageChoices {
  const { rnd, look } = streams(opts, 1);
  const c = customOf(opts);
  const shape = pickWeighted<RoofShape>(look, [
    ['gable', 4],
    ['halfHip', 4],
    ['hip', 2],
  ]);
  const material =
    c.roofMaterial ??
    pickWeighted<RoofMaterial>(look, [
      ['thatch', 4],
      ['tile', 4],
      ['slate', 2],
    ]);
  const wallMat = pickWeighted<WallMaterial>(look, [
    ['timber', 5],
    ['plaster', 3],
    ['stone', 3],
  ]);
  const plaster = PLASTERS[Math.floor(look() * PLASTERS.length)]!;
  const wallColor = c.wall ?? (wallMat === 'stone' ? vary(palette.stone, rnd, 0.8) : vary(plaster, rnd, 0.5));
  const accentDefault = [palette.teal, palette.accentRed, palette.navy, palette.mustard][
    Math.floor(look() * 4)
  ]!;
  const accent = c.accent ?? accentDefault;
  const porch = look() < 0.4;
  return { shape, material, wallMat, plaster, wallColor, accent, porch, rnd, look, c };
}

export function cottageOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [Math.floor(w / 2), d - 1];
  const { shape, material, wallMat, plaster, wallColor, accent, porch, rnd, look, c } = cottageChoices(opts);
  const s = kitBuilder(opts);
  holdFrames(s);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const row = rowOf(opts);
  const F = floorsOf('cottage', opts);
  const [x0, z0, x1, z1] = fitRow(row, w, d, 0.22, w - 0.22, 0.3, d - 0.26);
  const C = characterOf(opts);
  const doorU = ex + 0.5;
  const gw = 0.74;
  const gableU = gablePlace(C, x0, x1, gw, doorU, !!c.sign);
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 0.78 + F.lift,
    wall: wallMat,
    wallColor,
    trim: vary(palette.timber, rnd, 0.4),
    roof: {
      shape,
      material,
      color: vary(roofColor(c, material, seasonedRoof(opts?.seed ?? 1, material)), rnd, 0.6),
      rise: (material === 'thatch' ? 0.7 : 0.64) * characterOf(opts).pitch,
      overhang: gableU !== null ? (material === 'thatch' ? 0.07 : 0.12) : 0.18,
      ridgeAlongX: true,
    },
    rnd,
    party: row.party,
  });
  const clad = claddingDepth(wallMat);
  const front: Face = { dir: 'z+', plane: z1 };
  const gabled = gableU !== null && gableFits(sh, d);
  const stackRight = row.l || (!row.r && C.stackRight);
  const stackOut =
    C.outsideStack &&
    (c.chimney ?? true) &&
    !(stackRight ? row.r || row.streetR : row.l || row.streetL) &&
    (stackRight ? w - x1 : x0) >= STACK_OUT + 0.06;
  // A string course at each floor line from the second floor up (flush with party walls).
  stringCourses(
    s,
    sh.outer,
    (row.l ? 'l' : '') + (row.r ? 'r' : ''),
    Array.from({ length: Math.max(0, F.whole - 1) }, (_, i) => 0.1 + (i + 1) * F.floorH),
    sh.roof.trim,
  );
  doorPart(s, front, doorU, 0.28, 0.62, accent, palette.timber, 'arched', clad);
  if (porch && !(gabled && Math.abs(gableU - doorU) < gw / 2 + 0.24))
    porchPart(
      s,
      front,
      doorU,
      0.34,
      0.78,
      0.28,
      vary(roofColor(c, material === 'thatch' ? 'tile' : material), rnd, 0.6),
      palette.timber,
      false,
    );
  s.detail(() => {
    const style = windowStyle(c, accent, { box: false, shutters: true });
    windowRow(s, front, x0, x1, 0.52, style, rnd, anchors.lights!, [doorU], 0.6, [0.2, 0.22], clad);
    const side = { ...style, box: false };
    // A corner lot's second face is a second front: the front's windows on every floor.
    for (const right of [true, false]) {
      if (right ? row.r : row.l) continue;
      const f: Face = { dir: right ? 'x+' : 'x-', plane: right ? x1 : x0 };
      if (row.corner === (right ? 'R' : 'L'))
        cornerWindows(s, f, z0, z1, 0.52, style, rnd, anchors.lights!, clad);
      else {
        const past = stackOut && right === stackRight ? 0.45 : 0;
        windowPart(s, f, (z0 + z1) / 2 + past, 0.52, 0.18, 0.2, side, rnd, anchors.lights, clad);
      }
    }
    windowPart(s, { dir: 'z-', plane: z0 }, (x0 + x1) / 2, 0.52, 0.2, 0.22, side, rnd, anchors.lights, clad);
    // Doorstep life: pots, a bench or a rain barrel, stepping stones, flowers at the wall's foot.
    flowerPot(s, doorU + 0.26, 0, z1 + 0.1, rnd);
    const benchU = x0 + 0.3 < doorU - 0.4 ? x0 + 0.3 : x1 - 0.3;
    const seated = look() < 0.5;
    if (C.garden)
      wallGarden(s, x0, x1, z1 + clad, 0.13, doorU, opts?.seed ?? 1, [
        [doorU + 0.2, doorU + 0.32],
        ...(seated ? ([[benchU - 0.23, benchU + 0.23]] as const) : []),
      ]);
    if (C.rose && !porch) doorRose(s, doorU, z1 + clad, 0.14, 0.68, opts?.seed ?? 1, doorU < (x0 + x1) / 2);
    if (seated) bench(s, benchU, z1 + 0.12, true, rnd);
    else barrel(s, x1 + 0.08, 0, z1 - 0.12, rnd, 0.9);
    for (let i = 0; i < 2; i++)
      s.rbox(
        doorU - 0.09,
        0,
        z1 + 0.18 + i * 0.16,
        doorU + 0.09,
        0.018,
        z1 + 0.3 + i * 0.16,
        vary(palette.stone, rnd, 1.2),
        0.01,
      );
    // The floors above the ground floor, from their own stream so the doorstep draws as it
    // does at any storeys; a room in the roof (a half storey off the native) shows a dormer.
    const urnd = seeded((opts?.seed ?? 1) * 211 + 17);
    for (let i = 1; i < F.whole; i++) {
      const y = 0.48 + i * F.floorH;
      const st = floorStyle(style, i);
      windowRow(s, front, x0, x1, y, st, urnd, anchors.lights!, [], 0.6, [0.2, 0.22], clad);
      s.nearOnly(() => {
        for (const right of [true, false]) {
          if (right ? row.r : row.l) continue;
          const f: Face = { dir: right ? 'x+' : 'x-', plane: right ? x1 : x0 };
          if (row.corner === (right ? 'R' : 'L'))
            cornerWindows(s, f, z0, z1, y, st, urnd, anchors.lights!, clad);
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
    const skin = { wall: wallMat, plaster, accent, trim: palette.timber, frame: palette.white };
    if (gabled)
      homeGable(
        s,
        sh,
        C,
        { ...skin, window: windowStyle(c, accent, { box: true, shutters: true }) },
        gableU,
        gw,
        d,
        urnd,
        anchors.lights!,
      );
    if (!F.native && F.half && !gabled)
      slopeDormer(s, sh, C, skin, (x0 + x1) / 2, wallColor, urnd, anchors.lights!);
    if (C.finial) finials(s, sh.roof, palette.timber);
    if (row.corner)
      cornerDressing(s, row.corner, row.corner === 'R' ? x1 : x0, w, z1, 0.7, clad, urnd, anchors.lights!);
  });
  if (stackOut) {
    const hex =
      wallMat === 'stone' ? vary(palette.stone, rnd) : C.gableAt < 0.6 ? palette.brick : palette.stone;
    const wall: Face = { dir: stackRight ? 'x+' : 'x-', plane: stackRight ? x1 : x0 };
    anchors.smoke!.push(outsideStack(s, wall, (z0 + z1) / 2, sh.ridge + 0.2, hex, rnd));
  } else if (c.chimney ?? true) {
    const side = look() < 0.5;
    const cx = row.r ? x1 : side ? x1 - 0.32 : x0 + 0.32;
    anchors.smoke!.push(
      chimneyPart(
        s,
        cx,
        row.r ? (z0 + z1) / 2 : (z0 + z1) / 2 - 0.18,
        sh.top - 0.1,
        sh.ridge + 0.12,
        wallMat === 'stone' ? vary(palette.stone, rnd) : palette.brick,
        row.r,
      ),
    );
  }
  if (c.sign) signBoard(s, front, doorU, 0.86, 0.46, clad, anchors);
  releaseFrames(s);
  return { s, anchors };
}

function houseOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 2);
  const c = customOf(opts);
  const material =
    c.roofMaterial ??
    pickWeighted<RoofMaterial>(look, [
      ['slate', 4],
      ['tile', 4],
      ['shingle', 1],
    ]);
  const lower = pickWeighted<WallMaterial>(look, [
    ['stone', 4],
    ['brick', 3],
    ['plaster', 3],
  ]);
  const plaster = PLASTERS[Math.floor(look() * PLASTERS.length)]!;
  const upperColor = c.wall ?? vary(plaster, rnd, 0.5);
  const lowerColor =
    lower === 'stone'
      ? vary(palette.stone, rnd, 0.8)
      : lower === 'brick'
        ? vary(palette.brick, rnd, 0.6)
        : upperColor;
  const accent = c.accent ?? [palette.accentRed, palette.navy, palette.teal][Math.floor(look() * 3)]!;
  const gableFront = look() < 0.6 && !rowOf(opts).joined;
  const s = kitBuilder(opts);
  holdFrames(s);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const row = rowOf(opts);
  const F = floorsOf('house', opts);
  // Below two storeys there is no jettied upper floor, only the one wall (and a room in the roof).
  const hasUpper = F.whole >= 2;
  const [x0, z0, x1, z1] = fitRow(row, w, d, 0.2, w - 0.2, 0.25, d - 0.3);
  const jetty = 0.08;
  const sh = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 1.36 + F.lift,
    wall: lower,
    wallColor: lowerColor,
    trim: vary(palette.timber, rnd, 0.4),
    ...(hasUpper ? { upper: { at: 0.66 + F.rise, wall: 'timber' as const, color: upperColor, jetty } } : {}),
    roof: {
      shape: gableFront ? 'gable' : 'halfHip',
      material,
      color: vary(roofColor(c, material), rnd, 0.6),
      rise: gableFront ? 0.85 : 0.7,
      overhang: 0.16,
      ridgeAlongX: !gableFront,
    },
    rnd,
    party: row.party,
  });
  const [ox0, oz0, ox1, oz1] = sh.outer;
  const clad = claddingDepth(lower);
  const front: Face = { dir: 'z+', plane: z1 };
  const upFront: Face = { dir: 'z+', plane: oz1 };
  const doorU = ex + 0.5;
  // A string course at each floor line from the third floor up (the jetty beam marks the first).
  stringCourses(
    s,
    sh.outer,
    (row.l ? 'l' : '') + (row.r ? 'r' : ''),
    // The Age of Steam has no jetty beam, so its course marks the first floor too.
    Array.from(
      { length: Math.max(0, F.whole - (F.rise ? 1 : 2)) },
      (_, i) => 0.76 + F.rise + (i + (F.rise ? 0 : 1)) * F.floorH,
    ),
    palette.timber,
  );
  doorPart(s, front, doorU, 0.28, 0.6, accent, palette.timber, look() < 0.5 ? 'arched' : 'dutch', clad);
  s.detail(() => {
    const style = windowStyle(c, accent, { box: false, shutters: true });
    windowRow(s, front, x0, x1, 0.45, style, rnd, anchors.lights!, [doorU], 0.6, [0.2, 0.22], clad);
    // The floors above the ground floor: floor i's windows at 1.12 for the first, a storey higher each.
    const ups = Array.from({ length: hasUpper ? F.whole - 1 : 0 }, (_, k) => k + 1);
    const upY = (i: number): number => 1.12 + F.rise + (i - 1) * F.floorH;
    // From the third floor up the side windows are near only (far off they are a taller wall).
    const sideFloor = (i: number, draw: () => void): void => {
      if (i >= 2) s.nearOnly(draw);
      else draw();
    };
    for (const i of ups)
      windowRow(
        s,
        upFront,
        ox0,
        ox1,
        upY(i),
        floorStyle(style, i),
        rnd,
        anchors.lights!,
        [],
        0.6,
        [0.22, 0.24],
        0.012,
      );
    const side = { ...style, box: false };
    for (const f of [
      { dir: 'x+', plane: ox1 },
      { dir: 'x-', plane: ox0 },
    ] as Face[]) {
      const right = f.dir === 'x+';
      if (right ? row.r : row.l) continue;
      const gf: Face = { dir: f.dir, plane: right ? x1 : x0 };
      // A corner lot's second face is a second front: the front's windows on every floor.
      if (row.corner === (right ? 'R' : 'L')) {
        for (const i of ups)
          sideFloor(i, () =>
            cornerWindows(
              s,
              f,
              oz0,
              oz1,
              upY(i),
              { ...floorStyle(style, i), lean: true },
              rnd,
              anchors.lights!,
              0.012,
              0.62,
            ),
          );
        cornerWindows(s, gf, z0, z1, 0.45, style, rnd, anchors.lights!, clad, 0.62);
        continue;
      }
      for (const i of ups)
        sideFloor(i, () =>
          windowRow(
            s,
            f,
            oz0,
            oz1,
            upY(i),
            floorStyle(side, i),
            rnd,
            anchors.lights!,
            [],
            0.9,
            [0.18, 0.2],
            0.012,
          ),
        );
      windowRow(s, gf, z0, z1, 0.45, side, rnd, anchors.lights!, [], 1.1, [0.18, 0.2], clad);
    }
    if (!F.native) {
      // The back (today's native house has none): a row on each floor, near level only.
      const urnd = seeded((opts?.seed ?? 1) * 211 + 19);
      s.nearOnly(() => {
        windowRow(
          s,
          { dir: 'z-', plane: z0 },
          x0,
          x1,
          0.45,
          side,
          urnd,
          anchors.lights!,
          [],
          0.9,
          [0.2, 0.22],
          clad,
        );
        for (const i of ups)
          windowRow(
            s,
            { dir: 'z-', plane: oz0 },
            ox0,
            ox1,
            upY(i),
            floorStyle(side, i),
            urnd,
            anchors.lights!,
            [],
            0.9,
            [0.2, 0.22],
            0.012,
          );
      });
    }
    if (row.corner)
      cornerDressing(
        s,
        row.corner,
        row.corner === 'R' ? x1 : x0,
        w,
        z1,
        0.62,
        clad,
        seeded((opts?.seed ?? 1) * 211 + 23),
        anchors.lights!,
      );
    if (gableFront) {
      // A small round window up in the gable.
      windowPart(
        s,
        upFront,
        (ox0 + ox1) / 2,
        sh.top + 0.3,
        0.12,
        0.12,
        { frame: palette.white, shutter: null, box: false, flowers: [] },
        rnd,
        anchors.lights,
        0.01,
      );
      const roll = look() < 0.7;
      if (F.native ? roll : F.half) {
        const dz = (oz0 + oz1) / 2;
        dormerPart(
          s,
          { dir: 'x+', plane: (ox0 + ox1) / 2 + 0.38 },
          dz,
          sh.top + 0.04,
          0.3,
          upperColor,
          sh.roof.color,
          palette.timber,
          rnd,
          anchors.lights,
        );
      }
    } else if (F.native || F.half) {
      dormerPart(
        s,
        { dir: 'z+', plane: (oz0 + oz1) / 2 + 0.5 },
        (ox0 + ox1) / 2,
        sh.top + 0.02,
        0.3,
        upperColor,
        sh.roof.color,
        palette.timber,
        rnd,
        anchors.lights,
      );
    }
    porchPart(s, front, doorU, 0.32, 0.72, 0.24, vary(sh.roof.color, rnd, 0.5), palette.timber, false);
    flowerPot(s, doorU - 0.26, 0, z1 + 0.1, rnd);
    flowerPot(s, doorU + 0.26, 0, z1 + 0.1, rnd);
  });
  if (c.chimney ?? true) {
    const cx = row.r ? x1 : gableFront ? x1 - 0.22 : x1 - 0.3;
    const cz = gableFront || row.r ? (z0 + z1) / 2 : (z0 + z1) / 2 - 0.2;
    anchors.smoke!.push(chimneyPart(s, cx, cz, sh.top - 0.1, sh.ridge + 0.1, palette.brick, row.r));
  }
  if (c.sign) signBoard(s, front, doorU, 0.78, 0.44, clad, anchors);
  releaseFrames(s);
  return { s, anchors };
}

function shedOf(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [1, 2];
  const { rnd, look } = streams(opts, 3);
  const c = customOf(opts);
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const x0 = 0.14;
  const x1 = w - 0.14;
  const z0 = 0.18;
  const z1 = d - 0.18;
  const board = c.wall ?? [0x93b39a, 0xb68c64, 0xa58a72, 0x85a4bb][Math.floor(look() * 4)]!;
  const material = c.roofMaterial ?? 'shingle';
  shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.06,
    wallH: 0.62,
    wall: 'weatherboard',
    wallColor: vary(board, rnd, 0.5),
    trim: palette.white,
    roof: {
      shape: 'lean',
      material,
      color: vary(roofColor(c, material), rnd, 0.6),
      rise: 0.26,
      overhang: 0.12,
      ridgeAlongX: false,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  doorPart(s, front, w / 2, 0.36, 0.52, c.accent ?? palette.mustard, palette.white, 'double', 0.02);
  windowPart(
    s,
    { dir: 'x+', plane: x1 },
    d / 2 - 0.2,
    0.42,
    0.16,
    0.16,
    windowStyle(c, palette.white, { box: false, shutters: false }),
    rnd,
    anchors.lights,
    0.02,
  );
  barrel(s, x1 + 0.06, 0, z1 - 0.1, rnd, 0.8);
  if (c.sign) signBoard(s, front, w / 2, 0.66, 0.36, 0.02, anchors);
  return { s, anchors };
}

export function houseKit(id: string, make: (o: KitBuildOptions | undefined) => Built): Kit {
  return {
    id,
    kind: 'building',
    build: (opts) => make(opts).s.build(),
    anchors: (opts) => make(opts).anchors,
  };
}

export const house2 = houseKit('house', houseOf);
export const shed = houseKit('shed', shedOf);

// --- Town hall --------------------------------------------------------------------------------------

function hall(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [4, 4];
  const [ex] = opts?.entrance ?? [2, 3];
  const { rnd } = streams(opts, 4);
  const c = customOf(opts);
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const x0 = 0.3;
  const x1 = w - 0.3;
  const z0 = 0.35;
  const z1 = d - 0.55;
  const material = c.roofMaterial ?? 'slate';
  const accent = c.accent ?? palette.navy;
  const upperColor = c.wall ?? palette.plasterSage;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.16,
    wallH: 1.55,
    wall: 'stone',
    wallColor: vary(palette.stone, rnd, 0.6),
    trim: palette.timber,
    upper: { at: 0.8, wall: 'timber', color: upperColor, jetty: 0.05 },
    roof: {
      shape: 'hip',
      material,
      color: c.roof ?? roofColor(c, material, palette.roofPlum),
      rise: 1.0,
      overhang: 0.2,
      ridgeAlongX: true,
    },
    rnd,
  });
  const [ox0, , ox1, oz1] = sh.outer;
  const front: Face = { dir: 'z+', plane: z1 };
  const doorU = ex;
  // Steps up to a columned porch with a pediment.
  for (let i = 0; i < 3; i++)
    s.rbox(
      doorU - 0.55 + i * 0.05,
      0,
      z1 + 0.42 - i * 0.12,
      doorU + 0.55 - i * 0.05,
      0.055 * (i + 1),
      z1 + 0.54 - i * 0.12 + (i === 2 ? 0.12 : 0),
      vary(palette.stone, rnd, 0.6),
      0.01,
    );
  doorPart(s, front, doorU, 0.42, 0.72, accent, palette.white, 'double', 0.015);
  s.detail(() => {
    for (const du of [-0.45, 0.45]) {
      s.cylinder(doorU + du, z1 + 0.36, 0.05, 0.045, 0.16, 0.95, palette.white, 8);
      s.box(doorU + du - 0.07, 0.95, z1 + 0.29, doorU + du + 0.07, 0.99, z1 + 0.43, palette.white);
    }
    s.box(doorU - 0.58, 0.99, z1, doorU + 0.58, 1.06, z1 + 0.46, palette.white);
    s.gable(doorU - 0.6, z1, doorU + 0.6, z1 + 0.48, 1.06, 1.32, vary(sh.roof.color, rnd, 0.4), false);
    s.tri(
      [doorU - 0.52, 1.07, z1 + 0.485],
      [doorU + 0.52, 1.07, z1 + 0.485],
      [doorU, 1.29, z1 + 0.485],
      palette.white,
      [0, 0, 1],
    );
    const style = windowStyle(c, accent, { box: false, shutters: true });
    windowRow(
      s,
      front,
      x0,
      x1,
      0.55,
      { ...style, arch: true },
      rnd,
      anchors.lights!,
      [doorU - 0.4, doorU + 0.4],
      0.62,
      [0.22, 0.24],
      0.015,
    );
    windowRow(
      s,
      { dir: 'z+', plane: oz1 },
      ox0,
      ox1,
      1.32,
      style,
      rnd,
      anchors.lights!,
      [],
      0.62,
      [0.22, 0.24],
      0.012,
    );
    for (const f of [
      { dir: 'x+', plane: x1 },
      { dir: 'x-', plane: x0 },
    ] as Face[]) {
      windowRow(
        s,
        f,
        z0,
        z1,
        0.55,
        { ...style, box: false, arch: true },
        rnd,
        anchors.lights!,
        [],
        0.9,
        [0.2, 0.22],
        0.015,
      );
      windowRow(
        s,
        { dir: f.dir, plane: f.dir === 'x+' ? ox1 : ox0 },
        z0,
        z1,
        1.32,
        { ...style, box: false },
        rnd,
        anchors.lights!,
        [],
        0.9,
        [0.2, 0.22],
        0.012,
      );
    }
    // The Charter board: a little roofed notice board with pinned notes.
    const bx = doorU + 1.0;
    const bz = z1 + 0.32;
    for (const dx of [-0.18, 0.18]) beam(s, [bx + dx, 0, bz], [bx + dx, 0.62, bz], 0.018, palette.timber);
    s.box(bx - 0.2, 0.3, bz - 0.02, bx + 0.2, 0.58, bz + 0.02, vary(palette.wood, rnd, 0.5));
    for (const [nx, ny, col] of [
      [-0.1, 0.5, palette.paper],
      [0.06, 0.48, palette.white],
      [-0.06, 0.38, palette.plasterButter],
      [0.11, 0.37, palette.paper],
    ] as const)
      s.box(bx + nx - 0.045, ny - 0.04, bz + 0.02, bx + nx + 0.045, ny + 0.04, bz + 0.026, col);
    s.gable(bx - 0.25, bz - 0.08, bx + 0.25, bz + 0.1, 0.62, 0.72, palette.roofPlum, true);
    // Lanterns either side of the door, planters on the steps.
    anchors.lights!.push(wallLantern(s, facePoint(front, doorU - 0.62, 0.72, 0.015), [0, 0, 1]));
    anchors.lights!.push(wallLantern(s, facePoint(front, doorU + 0.62, 0.72, 0.015), [0, 0, 1]));
    flowerPot(s, doorU - 0.65, 0, z1 + 0.55, rnd, palette.flowerA);
    flowerPot(s, doorU + 0.65, 0, z1 + 0.55, rnd, palette.flowerB);
    // A flag on a pole at the front corner.
    const fx = x0 - 0.05;
    const fz = z1 + 0.35;
    beam(s, [fx, 0, fz], [fx, 1.9, fz], 0.016, palette.white);
    s.blob(fx, 1.92, fz, 0.025, 0.025, 0.025, palette.mustard, 0);
    panel(
      s,
      [fx + 0.02, 1.85, fz],
      [fx + 0.36, 1.78, fz + 0.02],
      [fx + 0.36, 1.66, fz + 0.02],
      [fx + 0.02, 1.6, fz],
      palette.accentRed,
      vary(palette.accentRed, rnd, 1.5),
    );
    bench(s, doorU - 1.05, z1 + 0.4, true, rnd);
  });
  // The clock tower on the ridge, with an open belfry and a pyramid roof.
  const cx = w / 2;
  const cz = (z0 + z1) / 2;
  // The tower rises from the ridge so its clock face clears the roof.
  const ty = sh.ridge - 0.28;
  const tw = 0.3;
  // Plastered, as the walls are (it was a pale plain box, the stand-in check's find).
  s.surface(SURFACE.plaster);
  s.rbox(cx - tw, sh.top + 0.2, cz - tw, cx + tw, ty + 0.95, cz + tw, palette.plasterCream, 0.02);
  s.surface(SURFACE.plain);
  s.box(
    cx - tw - 0.025,
    ty + 0.28,
    cz - tw - 0.025,
    cx + tw + 0.025,
    ty + 0.33,
    cz + tw + 0.025,
    palette.timber,
  );
  s.box(cx - tw - 0.03, ty + 0.92, cz - tw - 0.03, cx + tw + 0.03, ty + 0.99, cz + tw + 0.03, palette.timber);
  // Belfry posts and the bell.
  for (const [px, pz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    s.box(
      cx + px * tw - 0.035,
      ty + 0.99,
      cz + pz * tw - 0.035,
      cx + px * tw + 0.035,
      ty + 1.32,
      cz + pz * tw + 0.035,
      palette.white,
    );
  s.cylinder(cx, cz, 0.04, 0.11, ty + 1.05, ty + 1.24, palette.mustard, 8);
  s.box(cx - tw - 0.05, ty + 1.32, cz - tw - 0.05, cx + tw + 0.05, ty + 1.38, cz + tw + 0.05, palette.timber);
  s.cylinder(cx, cz, 0.5, 0, ty + 1.38, ty + 1.95, c.roof ?? palette.roofPlum, 4, Math.PI / 4);
  // The vane's foot; its cock turns with the wind (the client draws it at the anchor).
  s.surface(SURFACE.wroughtIron);
  vanePost(s, cx, ty + 1.94, cz);
  s.surface(SURFACE.plain);
  anchors.vanes = [[cx, ty + 1.94, cz]];
  // A round dial on each of the tower's four faces, lit softly from behind at night, with the
  // hands the client turns at each `clocks` anchor. One lantern hangs in the belfry.
  anchors.clocks = [];
  for (const [nx, nz] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const)
    anchors.clocks.push(clockDial(s, cx + nx * tw, ty + 0.62, cz + nz * tw, nx, nz));
  // The lantern hangs from the roof beam beside the bell, a small flame in an ink cage.
  const lx = cx + 0.17;
  const lz = cz + 0.19;
  s.box(lx - 0.004, ty + 1.2, lz - 0.004, lx + 0.004, ty + 1.32, lz + 0.004, palette.ink);
  s.box(lx - 0.03, ty + 1.14, lz - 0.03, lx + 0.03, ty + 1.17, lz + 0.03, palette.ink);
  s.box(lx - 0.03, ty + 1.17, lz - 0.03, lx - 0.024, ty + 1.2, lz - 0.024, palette.ink);
  s.glow(2);
  s.blob(lx, ty + 1.185, lz, 0.024, 0.034, 0.024, 0xfff0c8, 0);
  s.glow(0);
  s.box(lx - 0.03, ty + 1.2, lz - 0.03, lx + 0.03, ty + 1.215, lz + 0.03, palette.ink);
  anchors.lights!.push([cx, ty + 0.62, cz + tw + 0.05]);
  if (c.chimney ?? true)
    anchors.smoke!.push(chimneyPart(s, x1 - 0.5, z0 + 0.5, sh.top - 0.1, sh.ridge - 0.1, palette.brick));
  if (c.sign) signBoard(s, front, doorU, 1.18, 0.6, 0.05, anchors);
  return { s, anchors };
}

/**
 * A clock dial standing on a wall: a dark timber bezel, a round ivory face lit from behind at
 * night (`GLOW_DIAL`: steady, never a flame), twelve ink hour ticks (the quarters longer and
 * broader) and a boss. `(nx, nz)` is the wall's outward normal (a unit axis) and `(wx, wy, wz)` the
 * point on the wall at the dial's center. The hands are the client's (windToys.ts), drawn just proud
 * of the boss at the returned anchor. Under 80 triangles.
 */
function clockDial(
  s: ShapeBuilder,
  wx: number,
  wy: number,
  wz: number,
  nx: number,
  nz: number,
): NonNullable<KitAnchors['clocks']>[number] {
  const out: V3 = [nx, 0, nz];
  // The viewer's right looking at the wall (up x normal), as the client's hands use.
  const rx = nz;
  const rz = -nx;
  const at = (u: number, v: number, d: number): V3 => [wx + rx * u + nx * d, wy + v, wz + rz * u + nz * d];
  const bezel = 0.17;
  const rad = 0.15;
  const dFace = 0.0145;
  const dTick = 0.0165;
  const dBoss = 0.0185;
  // The timber bezel: a square plate a little proud of the wall, the face set into its front.
  const [ax, , az] = at(-bezel, 0, 0);
  const [bx, , bz] = at(bezel, 0, 0.014);
  s.box(
    Math.min(ax, bx),
    wy - bezel,
    Math.min(az, bz),
    Math.max(ax, bx),
    wy + bezel,
    Math.max(az, bz),
    palette.timber,
  );
  // The face: a twelve-sided disc of ivory, glowing steadily at night.
  s.glow(GLOW_DIAL);
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    s.tri(
      at(0, 0, dFace),
      at(Math.cos(a0) * rad, Math.sin(a0) * rad, dFace),
      at(Math.cos(a1) * rad, Math.sin(a1) * rad, dFace),
      0xfaf3df,
      out,
    );
  }
  s.glow(0);
  // Hour ticks at the rim: thin ink quads along the radius, the quarters longer and broader.
  s.detail(() => {
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      const quarter = h % 3 === 0;
      const r0 = quarter ? 0.1 : 0.115;
      const r1 = 0.142;
      const hw = quarter ? 0.0085 : 0.0055;
      const dx = Math.sin(a);
      const dy = Math.cos(a);
      s.quad(
        at(dx * r0 - dy * hw, dy * r0 + dx * hw, dTick),
        at(dx * r0 + dy * hw, dy * r0 - dx * hw, dTick),
        at(dx * r1 + dy * hw, dy * r1 - dx * hw, dTick),
        at(dx * r1 - dy * hw, dy * r1 + dx * hw, dTick),
        palette.ink,
        out,
      );
    }
  });
  // The boss at the middle: a small ink diamond.
  const bs = 0.016;
  s.quad(at(-bs, 0, dBoss), at(0, -bs, dBoss), at(bs, 0, dBoss), at(0, bs, dBoss), palette.ink, out);
  return { center: at(0, 0, 0.02), normal: [nx, 0, nz], radius: rad };
}

export const townHall: Kit = {
  id: 'town-hall',
  kind: 'building',
  build: (opts) => hall(opts).s.build(),
  anchors: (opts) => hall(opts).anchors,
};

// --- Well --------------------------------------------------------------------------------------------

export const well: Kit = {
  id: 'well',
  kind: 'building',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 1);
    const s = kitBuilder(opts);
    // A ring of chunky stones, a winch on two posts with a bucket, under a little tiled roof.
    const n = 10;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < n; i++) {
        const a0 = ((i + row * 0.5) / n) * Math.PI * 2;
        const a1 = ((i + row * 0.5 + 1) / n) * Math.PI * 2;
        const r0 = 0.24;
        const r1 = 0.33;
        const y0 = row * 0.12;
        const y1 = y0 + 0.115;
        const p = (a: number, r: number, y: number): V3 => [0.5 + Math.cos(a) * r, y, 0.5 + Math.sin(a) * r];
        const hex = vary(palette.stone, rnd, 1.6);
        const am = (a0 + a1) / 2;
        s.quad(p(a0 + 0.02, r1, y0), p(a1 - 0.02, r1, y0), p(a1 - 0.02, r1, y1), p(a0 + 0.02, r1, y1), hex, [
          Math.cos(am),
          0,
          Math.sin(am),
        ]);
        s.quad(
          p(a0 + 0.02, r0, y1),
          p(a1 - 0.02, r0, y1),
          p(a1 - 0.02, r1, y1),
          p(a0 + 0.02, r1, y1),
          vary(hex, rnd, 0.5),
          [0, 1, 0],
        );
        s.quad(
          p(a0 + 0.02, r0, y0),
          p(a1 - 0.02, r0, y0),
          p(a1 - 0.02, r0, y1),
          p(a0 + 0.02, r0, y1),
          vary(hex, rnd, 0.5),
          [-Math.cos(am), 0, -Math.sin(am)],
        );
      }
    }
    s.cylinder(0.5, 0.5, 0.25, 0.25, 0.0, 0.3, palette.foundation, 10);
    s.cylinder(0.5, 0.5, 0.24, 0.24, 0.3, 0.305, palette.waterDeep, 10);
    s.rbox(0.13, 0.0, 0.46, 0.2, 0.9, 0.54, palette.timber, 0.01);
    s.rbox(0.8, 0.0, 0.46, 0.87, 0.9, 0.54, palette.timber, 0.01);
    s.box(0.2, 0.66, 0.485, 0.8, 0.7, 0.515, palette.wood);
    s.box(0.87, 0.64, 0.495, 0.93, 0.67, 0.505, palette.metal);
    s.box(0.92, 0.58, 0.495, 0.94, 0.67, 0.505, palette.metal);
    beam(s, [0.5, 0.66, 0.5], [0.5, 0.48, 0.5], 0.004, 0xbfa27a);
    s.cylinder(0.5, 0.5, 0.05, 0.06, 0.4, 0.48, vary(palette.wood, rnd, 0.5), 8);
    s.box(0.44, 0.475, 0.495, 0.56, 0.485, 0.505, palette.metal);
    const roof: RoofSpec = {
      shape: 'gable',
      material: 'tile',
      x0: 0.04,
      z0: 0.22,
      x1: 0.96,
      z1: 0.78,
      y0: 0.86,
      y1: 1.14,
      color: vary(palette.roofTerracotta, rnd),
      trim: palette.timber,
      ridgeAlongX: true,
      rnd,
    };
    roofPart(s, roof);
    // A bucket waiting on the rim.
    s.cylinder(0.78, 0.74, 0.045, 0.055, 0.36, 0.44, vary(palette.wood, rnd, 0.5), 8);
    return s.build();
  },
};

// --- Windmill -----------------------------------------------------------------------------------------

const MILL_SPIN = 0.6;

function millSize(opts: KitBuildOptions | undefined): [number, number] {
  return opts?.size ?? [2, 2];
}

function hubOf(opts: KitBuildOptions | undefined): V3 {
  const [w, d] = millSize(opts);
  return [w / 2, 2.15, d / 2 + 0.66];
}

function mill(opts: KitBuildOptions | undefined): Built {
  const [w, d] = millSize(opts);
  const { rnd } = streams(opts, 5);
  const c = customOf(opts);
  const cx = w / 2;
  const cz = d / 2;
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  // A stone base, then a tapering white tower in timber bands, a reefing stage and a boat cap.
  // With their surfaces (the tower was a pale plain cylinder, the stand-in check's find).
  s.surface(SURFACE.stone);
  s.cylinder(cx, cz, 0.84, 0.8, 0, 0.42, vary(palette.stone, rnd, 0.6), 8, Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + 0.2;
    const x = cx + Math.cos(a) * 0.83;
    const z = cz + Math.sin(a) * 0.83;
    s.box(
      x - 0.07,
      0.12 + (i % 3) * 0.08,
      z - 0.07,
      x + 0.07,
      0.2 + (i % 3) * 0.08,
      z + 0.07,
      vary(palette.stone, rnd, 1.6),
    );
  }
  const wall = c.wall ?? palette.plasterCream;
  s.surface(SURFACE.plaster);
  s.cylinder(cx, cz, 0.74, 0.52, 0.42, 2.3, vary(wall, rnd, 0.4), 8, Math.PI / 8);
  s.surface(SURFACE.timber);
  for (const y of [1.0, 1.7]) {
    const r = 0.74 - ((y - 0.42) / (2.3 - 0.42)) * 0.22;
    s.cylinder(cx, cz, r + 0.02, r + 0.015, y, y + 0.06, palette.timber, 8, Math.PI / 8);
  }
  s.surface(SURFACE.plain);
  // The reefing stage: a ring of planks on brackets with a railing.
  const stageY = 1.26;
  const rIn = 0.64;
  const rOut = 0.98;
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    const p = (a: number, r: number, y: number): V3 => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    s.quad(
      p(a0, rIn, stageY),
      p(a1, rIn, stageY),
      p(a1, rOut, stageY),
      p(a0, rOut, stageY),
      vary(palette.wood, rnd, 0.6),
      [0, 1, 0],
    );
    s.quad(
      p(a0, rIn, stageY - 0.04),
      p(a1, rIn, stageY - 0.04),
      p(a1, rOut, stageY - 0.04),
      p(a0, rOut, stageY - 0.04),
      palette.darkWood,
      [0, -1, 0],
    );
    s.quad(
      p(a0, rOut, stageY - 0.04),
      p(a1, rOut, stageY - 0.04),
      p(a1, rOut, stageY),
      p(a0, rOut, stageY),
      palette.darkWood,
      [Math.cos(a0), 0, Math.sin(a0)],
    );
    beam(s, p(a0, rOut - 0.02, stageY), p(a0, rOut - 0.02, stageY + 0.22), 0.01, palette.timber);
    beam(s, p(a0, rOut - 0.02, stageY + 0.22), p(a1, rOut - 0.02, stageY + 0.22), 0.009, palette.timber);
    if (i % 3 === 0)
      beam(s, p(a0, 0.68, stageY - 0.3), p(a0, rOut - 0.05, stageY - 0.04), 0.015, palette.timber);
  }
  // Boat-shaped cap.
  const capMaterial = c.roofMaterial ?? 'shingle';
  const capColor = vary(roofColor(c, capMaterial, palette.roofSlate), rnd, 0.6);
  s.cylinder(cx, cz, 0.58, 0.58, 2.28, 2.36, palette.timber, 8, Math.PI / 8);
  const cap: RoofSpec = {
    shape: 'gable',
    material: capMaterial,
    x0: cx - 0.62,
    z0: cz - 0.7,
    x1: cx + 0.62,
    z1: cz + 0.7,
    y0: 2.36,
    y1: 2.92,
    color: capColor,
    trim: palette.timber,
    ridgeAlongX: false,
    rnd,
  };
  roofPart(s, cap);
  gableEnds(s, cap, cx - 0.56, cz - 0.62, cx + 0.56, cz + 0.62, 2.36, vary(palette.wood, rnd, 0.5));
  s.blob(cx, 2.98, cz - 0.62, 0.05, 0.05, 0.05, palette.mustard, 0);
  // A weathervane on the cap's tail.
  s.surface(SURFACE.wroughtIron);
  vanePost(s, cx, 3.0, cz - 0.62);
  s.surface(SURFACE.plain);
  anchors.vanes = [[cx, 3.0, cz - 0.62]];
  // Hub housing (the sails are a separate spinning part).
  const [hx, hy, hz] = hubOf(opts);
  s.box(hx - 0.1, hy - 0.1, hz - 0.24, hx + 0.1, hy + 0.1, hz, palette.timber);
  const face: Face = { dir: 'z+', plane: cz + 0.72 };
  doorPart(s, face, cx, 0.28, 0.66, c.accent ?? palette.mustard, palette.timber, 'arched', 0.02);
  const style = windowStyle(c, c.accent ?? palette.teal, { box: false, shutters: true });
  windowPart(s, { dir: 'z+', plane: cz + 0.6 }, cx, 1.62, 0.16, 0.2, style, rnd, anchors.lights);
  windowPart(
    s,
    { dir: 'x+', plane: cx + 0.62 },
    cz,
    0.95,
    0.16,
    0.2,
    { ...style, box: false },
    rnd,
    anchors.lights,
  );
  windowPart(
    s,
    { dir: 'x-', plane: cx - 0.62 },
    cz,
    1.95,
    0.14,
    0.18,
    { ...style, box: false, shutter: null },
    rnd,
    anchors.lights,
  );
  // Flour sacks waiting by the door, more when the output buffer fills.
  const sacks = Math.max(
    1,
    Math.min(4, Math.round((opts?.params?.['out:flour'] as number | undefined) ?? 1)),
  );
  for (let i = 0; i < sacks; i++) {
    const sx = cx + 0.42 + (i % 2) * 0.15;
    const sz = cz + 0.72 + Math.floor(i / 2) * 0.16;
    s.blob(sx, 0.07, sz, 0.08, 0.07, 0.065, vary(0xece4d2, rnd, 0.5), 1);
  }
  // A lean-to flour store beside the door from level 2, a second one from level 3. Its walls
  // are the tower's plaster, drawn with the plaster's surface (no pale plain face).
  const lvl = Math.max(1, Math.min(3, Math.round(Number(opts?.params?.level ?? 1))));
  if (lvl >= 2) {
    const lr = streams(opts, 105).rnd;
    const roofCol = vary(capColor, lr, 0.3);
    s.surface(SURFACE.plaster);
    leanTo(
      s,
      {
        x0: cx - 0.96,
        z0: cz + 0.05,
        x1: cx - 0.45,
        z1: cz + 0.95,
        lo: 0.55,
        hi: 0.85,
        high: 'x+',
        material: capMaterial,
        color: roofCol,
        wall: vary(wall, lr, 0.4),
      },
      lr,
    );
    s.detail(() => {
      for (let i = 0; i < 4; i++)
        s.blob(
          cx - 0.78 + (i % 2) * 0.2,
          0.07 + Math.floor(i / 2) * 0.1,
          cz + 0.4 + (i % 2) * 0.05 + Math.floor(i / 2) * 0.1,
          0.08,
          0.07,
          0.065,
          vary(0xece4d2, lr, 0.5),
          1,
        );
    });
    if (lvl >= 3) {
      s.surface(SURFACE.plaster);
      leanTo(
        s,
        {
          x0: cx + 0.45,
          z0: cz - 0.85,
          x1: cx + 0.96,
          z1: cz + 0.05,
          lo: 0.55,
          hi: 0.85,
          high: 'x-',
          material: capMaterial,
          color: roofCol,
          wall: vary(wall, lr, 0.4),
        },
        lr,
      );
      s.detail(() => {
        for (let i = 0; i < 5; i++)
          s.blob(
            cx + 0.7 + (i % 2) * 0.12,
            0.07 + Math.floor(i / 3) * 0.1,
            cz - 0.6 + (i % 3) * 0.17,
            0.08,
            0.07,
            0.065,
            vary(0xece4d2, lr, 0.5),
            1,
          );
      });
    }
    s.surface(SURFACE.plain);
  }
  if (c.sign) signBoard(s, face, cx, 0.95, 0.4, 0.02, anchors);
  return { s, anchors };
}

export const windmill: Kit = {
  id: 'windmill',
  kind: 'building',
  build: (opts) => mill(opts).s.build(),
  anchors: (opts) => mill(opts).anchors,
  parts: (opts): KitPart[] => {
    const [hx, hy, hz] = hubOf(opts);
    const s = kitBuilder(opts);
    // Four lattice sails with half-furled cloth, built around the hub so the pivot is its center.
    s.cylinder(hx, hz + 0.05, 0.09, 0.09, hy - 0.05, hy + 0.05, palette.timber, 6);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const pt = (r: number, t: number, z: number): V3 => [
        hx + cs * r - sn * t,
        hy + sn * r + cs * t,
        hz + z,
      ];
      beam(s, pt(0.05, 0, 0.06), pt(1.3, 0, 0.06), 0.022, palette.timber);
      // Lattice: two rails and cross bars.
      beam(s, pt(0.28, 0.27, 0.05), pt(1.28, 0.3, 0.05), 0.01, palette.wood);
      for (let i = 0; i < 6; i++) {
        const r = 0.3 + i * 0.19;
        beam(s, pt(r, 0.02, 0.05), pt(r, 0.29, 0.05), 0.008, palette.wood);
      }
      // Cloth over the outer two thirds.
      for (const [z, hex, out] of [
        [0.042, palette.white, 1],
        [0.038, palette.paperShade, -1],
      ] as const)
        s.quad(pt(0.5, 0.03, z), pt(1.26, 0.03, z), pt(1.26, 0.28, z), pt(0.5, 0.25, z), hex, [0, 0, out]);
    }
    return [{ geometry: s.build(false), pivot: [hx, hy, hz], spinAxis: [0, 0, 1], spinSpeed: MILL_SPIN }];
  },
};
