// Storybook homes and civic buildings from the part library: cottages, houses, the shed, the town
// hall, the well and the windmill. Every building gets its own variety from its seed (roof shape
// and material, wall material, porches, props) and honors the player's customization (wall, roof
// and accent swatches, roof material, window boxes, shutters, chimney, sign) from `opts.params`.
import type { ShapeBuilder } from '../geometry';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { GLOW_DIAL } from '../homeCodes';
import { palette, palette2, PLASTERS } from '../palette';
import { beam, cylX } from '../shapes';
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
import { ironBalcony } from './details';
import {
  arcade,
  bullseye,
  buttress,
  cordwood,
  doorSteps,
  flagpole,
  footFlowers,
  hayHood,
  plankDoors,
  roofDormer,
  spire,
} from './landmark';
import { leanTo } from './levelPieces';
import { eraRise, fitRow, ROW_NATIVE_STOREYS, rowOf, STOREY_H, storeyLift, storeysOf } from './rows';
import { vanePost } from './birds';
import { eraOf, eraRoof, eraSet, eraWall, type EraSet } from './era';
import { doorRose, wallGarden } from './blooms';
import { seasonedRoof } from './district';
import {
  characterOf,
  finial,
  finials,
  gableFits,
  gablePlace,
  homeGable,
  outsideStack,
  slopeDormer,
  STACK_OUT,
  turret,
} from './massing';
import { barrel, bench, flowerPot, wallLantern } from './props';
import {
  gableEnds,
  ROOF_SURFACE,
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
    s.levels(
      () => gableTimbers(s, roof, outer, top, sp.trim),
      () => gableTimbers(s, roof, outer, top, sp.trim, true),
    );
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
  far = false,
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
    // Far off each is one flat strip on an open gable's face.
    if (far && roof.flush?.includes(along ? (o < 0 ? 'l' : 'r') : o < 0 ? 'k' : 'f')) continue;
    const timber = (a: V3, b: V3, r: number): void => {
      if (!far) return beam(s, a, b, r, trim);
      const [dc, dy] = [(along ? b[2] - a[2] : b[0] - a[0]) as number, b[1] - a[1]];
      const k = (r * 1.25) / Math.hypot(dc, dy);
      const at = (v: V3, e: number): V3 =>
        along ? [v[0], v[1] + dc * k * e, v[2] - dy * k * e] : [v[0] - dy * k * e, v[1] + dc * k * e, v[2]];
      s.surface(SURFACE.timber);
      s.quad(at(a, -1), at(b, -1), at(b, 1), at(a, 1), trim, along ? [o, 0, 0] : [0, 0, o]);
      s.surface(SURFACE.plain);
    };
    timber(P(cm, top), P(cm, peak), 0.02);
    timber(P(cm, top + 0.04), P(cm - (cm - c0) * 0.5, top + (peak - top) * 0.45), 0.015);
    timber(P(cm, top + 0.04), P(cm + (c1 - cm) * 0.5, top + (peak - top) * 0.45), 0.015);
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
  // No two sheds were ever built alike: a steep gable, a small barn's gambrel, or a gable with its peak
  // clipped where the builder ran out of ladder.
  const own = seeded((opts?.seed ?? 1) * 4327 + 3);
  const plan = own();
  const shape: RoofShape = plan < 0.5 ? 'gable' : plan < 0.8 ? 'gambrel' : 'halfHip';
  const sh = shell(s, {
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
      shape,
      material,
      color: vary(roofColor(c, material), rnd, 0.6),
      rise: (shape === 'gambrel' ? 0.52 : 0.6) + 0.08 * own(),
      overhang: 0.11,
      ridgeAlongX: false,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const accent = c.accent ?? palette.mustard;
  plankDoors(s, front, w / 2, 0.38, 0.5, { paint: accent, frame: palette.white, o: 0.02 }, own);
  // A round window under the peak, and in a gable the ridge run out over it.
  bullseye(s, front, w / 2, sh.top + 0.14, 0.066, 0.022, palette.white, anchors.lights!);
  if (shape === 'gable') {
    const fall = (sh.roof.y1 - sh.roof.y0) / ((sh.roof.x1 - sh.roof.x0) / 2);
    hayHood(s, front, w / 2, sh.ridge, fall, 0.22, 0.26, sh.roof.color, palette.white, material, 0.02);
  }
  windowPart(
    s,
    { dir: 'x+', plane: x1 },
    d / 2 - 0.2,
    0.42,
    0.16,
    0.16,
    windowStyle(c, palette.white, { box: true, shutters: false }),
    rnd,
    anchors.lights,
    0.02,
  );
  // Next winter's wood along the blind side, and the tools that were only put down for a minute.
  cordwood(s, { dir: 'x-', plane: x0 }, z0 + 0.16, z1 - 0.42, 0, 0.32, 0.1, own);
  s.nearOnly(() => {
    s.surface(SURFACE.woodGrain);
    beam(s, [x0 + 0.05, 0, z1 + 0.1], [x0 + 0.09, 0.44, z1 + 0.03], 0.009, vary(palette.wood, own, 0.6));
    beam(s, [x0 + 0.12, 0.05, z1 + 0.11], [x0 + 0.15, 0.4, z1 + 0.03], 0.009, vary(palette.wood, own, 0.6));
    s.surface(SURFACE.wroughtIron);
    for (let i = -2; i <= 2; i++)
      beam(
        s,
        [x0 + 0.09 + i * 0.016, 0.44, z1 + 0.03],
        [x0 + 0.09 + i * 0.02, 0.485, z1 + 0.035],
        0.004,
        palette.metal,
      );
    s.box(x0 + 0.09, 0, z1 + 0.1, x0 + 0.15, 0.08, z1 + 0.115, palette.metal);
    s.surface(SURFACE.plain);
  });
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

/**
 * The town hall: a long front range raised over an open arcade where the market women shelter, a
 * council chamber behind it with tall windows, and before them both the clock tower, with its great
 * arched door, a balcony for reading things out from, an open belfry and a copper spire you can see
 * from the far end of the valley.
 */
function hall(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [4, 4];
  const [ex] = opts?.entrance ?? [2, 3];
  const { rnd } = streams(opts, 4);
  const c = customOf(opts);
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const material = c.roofMaterial ?? 'slate';
  const accent = c.accent ?? palette.navy;
  const upperColor = c.wall ?? palette.plasterSage;
  const roofHex = c.roof ?? roofColor(c, material, palette.roofPlum);
  const stone = vary(palette.stone, rnd, 0.6);
  const pale = vary(palette2.stones[1]!, rnd, 0.4);
  const oak = vary(palette.timber, rnd, 0.3);
  const doorU = ex;
  const BASE = 0.16;
  const FLOOR = 0.8;
  // The council chamber, running back from the front range under a roof of its own.
  const cx0 = 0.92;
  const cx1 = w - 0.92;
  const chamber = shell(s, {
    x0: cx0,
    z0: 0.36,
    x1: cx1,
    z1: 2.1,
    base: BASE,
    wallH: 1.36,
    wall: 'stone',
    wallColor: stone,
    trim: oak,
    noDownpipe: true,
    // (Its buttresses and tall lights dress it: no loose stones as well.)
    lowerWalls: (sb, ws) => wallsOf(sb, { ...ws, plain: true }),
    roof: {
      shape: 'gable',
      material,
      color: vary(roofHex, rnd, 0.6),
      rise: 1.02,
      overhang: 0.15,
      ridgeAlongX: false,
    },
    rnd,
  });
  // The front range: its ground floor stands back behind the arcade, its upper floor over it.
  const x0 = 0.3;
  const x1 = w - 0.3;
  const z0 = 1.98;
  const z1 = d - 0.22;
  const back = d - 0.62;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: BASE,
    wallH: 1.52,
    wall: 'stone',
    wallColor: stone,
    trim: oak,
    noDownpipe: true,
    lowerWalls: (sb, ws) => wallsOf(sb, { ...ws, z1: back, plain: true }),
    upper: { at: FLOOR, wall: 'timber', color: upperColor, jetty: 0.03 },
    roof: {
      shape: 'halfHip',
      material,
      color: vary(roofHex, rnd, 0.4),
      rise: 1.06,
      // Short in front, so the gutter runs into the tower's sides and not across its face.
      overhang: 0.09,
      ridgeAlongX: true,
    },
    rnd,
  });
  const [ox0, , ox1, oz1] = sh.outer;
  const upFront: Face = { dir: 'z+', plane: oz1 };
  const recess: Face = { dir: 'z+', plane: back };
  // The tower stands a hand's breadth before the range, astride the door.
  const TH = 0.46;
  const tz = d - 0.07 - TH;
  const tFront = tz + TH;
  // The arcade either side of it, and the shade of the walk behind.
  const o = z1 - back;
  s.surface(SURFACE.timber);
  s.quad(
    [x0, BASE + FLOOR - 0.03, back],
    [x1, BASE + FLOOR - 0.03, back],
    [x1, BASE + FLOOR - 0.03, z1],
    [x0, BASE + FLOOR - 0.03, z1],
    mixHex(oak, 0x1f1a24, 0.45),
    [0, -1, 0],
  );
  s.surface(SURFACE.plain);
  s.occlude(x0, BASE, back - 0.02, x1, BASE + FLOOR, back + 0.02, 0.3, 0.12);
  for (const [a, b] of [
    [x0, doorU - TH + 0.02],
    [doorU + TH - 0.02, x1],
  ] as const)
    arcade(s, recess, a, b, 2, BASE + 0.44, BASE + FLOOR, o, 0.12, pale, rnd);
  s.nearOnly(() => {
    // The open ends of the walk.
    s.surface(SURFACE.stone);
    for (const x of [x0, x1])
      s.box(x - 0.06, BASE + 0.66, back, x + 0.06, BASE + FLOOR, z1 - 0.1, vary(pale, rnd, 0.5));
    s.surface(SURFACE.plain);
  });
  s.detail(() => {
    const style = windowStyle(c, accent, { box: true, shutters: true });
    windowRow(
      s,
      recess,
      x0,
      x1,
      0.62,
      { ...style, box: false, arch: true, shutter: null },
      rnd,
      anchors.lights!,
      [doorU, doorU - 0.3, doorU + 0.3],
      0.58,
      [0.2, 0.22],
      0.015,
    );
    // The upper floor: tall windows with their boxes, two to a side of the tower.
    for (const [a, b] of [
      [ox0, doorU - TH],
      [doorU + TH, ox1],
    ] as const)
      windowRow(
        s,
        upFront,
        a,
        b,
        1.34,
        { ...style, sill: pale },
        rnd,
        anchors.lights!,
        [],
        0.6,
        [0.22, 0.32],
        0.012,
      );
    const side = { ...style, box: false };
    for (const right of [true, false]) {
      const f: Face = { dir: right ? 'x+' : 'x-', plane: right ? ox1 : ox0 };
      windowRow(s, f, z0 + 0.1, z1, 1.34, side, rnd, anchors.lights!, [], 0.72, [0.2, 0.28], 0.012);
      windowRow(
        s,
        { dir: f.dir, plane: right ? x1 : x0 },
        z0 + 0.1,
        back,
        0.6,
        { ...side, arch: true, shutter: null },
        rnd,
        anchors.lights!,
        [],
        0.72,
        [0.2, 0.22],
        0.015,
      );
      // The chamber's three tall lights a side, between buttresses.
      const cf: Face = { dir: f.dir, plane: right ? cx1 : cx0 };
      windowRow(
        s,
        cf,
        0.44,
        1.92,
        0.86,
        {
          frame: palette.white,
          shutter: null,
          box: false,
          flowers: [],
          arch: true,
          panes: [2, 3],
          sill: pale,
        },
        rnd,
        anchors.lights!,
        [],
        0.48,
        [0.2, 0.5],
        0.015,
      );
      for (const u of [0.42, 0.93, 1.43]) buttress(s, cf, u, 0.11, 1.18, 0.15, stone, rnd);
    }
    // A round window high in the chamber's end, over a pair of tall ones.
    const end: Face = { dir: 'z-', plane: 0.36 };
    windowRow(
      s,
      end,
      cx0 + 0.2,
      cx1 - 0.2,
      0.86,
      { frame: palette.white, shutter: null, box: false, flowers: [], arch: true, panes: [2, 3], sill: pale },
      rnd,
      anchors.lights!,
      [],
      0.8,
      [0.22, 0.5],
      0.015,
    );
    windowPart(
      s,
      end,
      doorU,
      chamber.top + 0.3,
      0.2,
      0.16,
      { frame: palette.white, shutter: null, box: false, flowers: [], arch: true, sill: pale },
      rnd,
      anchors.lights,
      0.015,
    );
  });
  // Dormers looking out of the front slope, either side of the tower.
  const C = characterOf(undefined);
  for (const u of [(ox0 + doorU - TH) / 2 + 0.04, (ox1 + doorU + TH) / 2 - 0.04])
    roofDormer(
      s,
      sh,
      { ...C, shedDormers: false },
      { trim: oak, frame: palette.white },
      u,
      upperColor,
      rnd,
      anchors.lights!,
    );
  finials(s, chamber.roof, oak);
  // A stair turret in the angle behind, for the clerk to be late down.
  turret(s, {
    x: x1 - 0.24,
    z: z0 - 0.08,
    r: 0.25,
    y1: 2.02,
    peak: 2.94,
    wall: 'stone',
    wallColor: stone,
    stone,
    trim: oak,
    frame: palette.white,
    roofMaterial: material,
    roofColor: vary(roofHex, rnd, 0.6),
    windows: [
      { y: 0.86, dir: 'x+' },
      { y: 1.62, dir: 'x+' },
    ],
    rnd,
    lights: anchors.lights!,
  });
  clockTower(s, doorU, tz, TH, {
    foot: BASE,
    floor: BASE + FLOOR,
    dial: 3.04,
    top: 3.3,
    door: accent,
    wall: palette.plasterCream,
    stone: pale,
    trim: oak,
    spire: c.roof ?? palette2.copper,
    material,
    rnd,
    anchors,
  });
  // The door, up its steps, and the balcony over it where the County's paper is read out.
  const portal: Face = { dir: 'z+', plane: tFront };
  doorSteps(s, portal, doorU, 0.72, 3, BASE, pale, rnd, 0.0);
  s.detail(() => {
    // Lanterns either side of the door, tubs of bay and flowers on the pavement.
    anchors.lights!.push(wallLantern(s, facePoint(portal, doorU - 0.38, 0.74, 0.02), [0, 0, 1]));
    anchors.lights!.push(wallLantern(s, facePoint(portal, doorU + 0.38, 0.74, 0.02), [0, 0, 1]));
    // The Charter board: a little roofed notice board with pinned notes.
    const bx = doorU + 1.06;
    const bz = d - 0.05;
    for (const dx of [-0.18, 0.18]) beam(s, [bx + dx, 0, bz], [bx + dx, 0.62, bz], 0.018, palette.timber);
    s.surface(SURFACE.timber);
    s.box(bx - 0.2, 0.3, bz - 0.02, bx + 0.2, 0.58, bz + 0.02, vary(palette.wood, rnd, 0.5));
    s.surface(SURFACE.plain);
    for (const [nx, ny, col] of [
      [-0.1, 0.5, palette.paper],
      [0.06, 0.48, palette.white],
      [-0.06, 0.38, palette.plasterButter],
      [0.11, 0.37, palette.paper],
    ] as const)
      s.box(bx + nx - 0.045, ny - 0.04, bz + 0.02, bx + nx + 0.045, ny + 0.04, bz + 0.026, col);
    s.surface(SURFACE.tile);
    s.gable(bx - 0.25, bz - 0.08, bx + 0.25, bz + 0.08, 0.62, 0.74, roofHex, true);
    s.surface(SURFACE.plain);
    for (const u of [doorU - 0.62, doorU + 0.62]) {
      s.surface(SURFACE.timber);
      s.cylinder(u, d - 0.08, 0.075, 0.06, 0, 0.12, vary(palette.wood, rnd, 0.5), 7);
      s.surface(SURFACE.leaf);
      s.blob(u, 0.2, d - 0.08, 0.085, 0.09, 0.085, vary(palette.leaf, rnd, 0.6), 1);
      s.surface(SURFACE.plain);
    }
    bench(s, x0 + 0.42, back + 0.12, true, rnd);
    bench(s, x1 - 0.42, back + 0.12, true, rnd);
    footFlowers(
      s,
      { dir: 'x-', plane: cx0 },
      0.5,
      1.8,
      [palette.flowerA, palette.flowerD, palette.flowerC],
      rnd,
    );
  });
  // The town's colors on a pole at the front corner.
  flagpole(s, 0.17, d - 0.12, 0, 2.05, palette.accentRed, palette.white);
  if (c.chimney ?? true) {
    anchors.smoke!.push(
      chimneyPart(s, x1 - 0.42, z0 + 0.6, sh.top - 0.1, sh.ridge + 0.18, palette.brick, true),
    );
    anchors.smoke!.push(
      chimneyPart(s, x0 + 0.42, z0 + 0.6, sh.top - 0.1, sh.ridge + 0.18, palette.brick, true),
    );
  }
  if (c.sign) signBoard(s, portal, doorU, 0.98, 0.6, 0.02, anchors);
  return { s, anchors };
}

/** What a clock tower is told: its heights, its stuff, and where to leave its dials and its vane. */
interface TowerSpec {
  /** The heights of its floor, the floor over the door, its dials and the top of its walls. */
  foot: number;
  floor: number;
  dial: number;
  top: number;
  door: number;
  wall: number;
  stone: number;
  trim: number;
  spire: number;
  material: RoofMaterial;
  rnd: () => number;
  anchors: KitAnchors;
}

/**
 * A square clock tower with its middle at (cx, cz), `half` across to a wall: a stone foot round an
 * arched door, plastered above with cut quoins, a balcony, a dial on every side, a belfry open to the
 * weather and a copper spire between four little ones.
 */
function clockTower(s: ShapeBuilder, cx: number, cz: number, half: number, t: TowerSpec): void {
  const { rnd, anchors, top } = t;
  const [x0, x1, z0, z1] = [cx - half, cx + half, cz - half, cz + half];
  const front: Face = { dir: 'z+', plane: z1 };
  const faces: readonly Face[] = [
    front,
    { dir: 'x+', plane: x1 },
    { dir: 'z-', plane: z0 },
    { dir: 'x-', plane: x0 },
  ];
  // The walls: stone to the first floor, limewash above it.
  s.surface(SURFACE.stone);
  s.box(x0 - 0.02, 0, z0 - 0.02, x1 + 0.02, t.floor, z1 + 0.02, t.stone, 'tb');
  s.surface(SURFACE.plaster).jitter(WALL_JITTER);
  s.box(x0, t.floor, z0, x1, top, z1, t.wall, 'tb');
  s.jitter(0);
  s.nearOnly(() => {
    // Cut stone at the corners, long and short, and a string at every floor.
    s.surface(SURFACE.stone);
    const rows = Math.round((top - t.floor) / 0.2);
    for (let i = 0; i < rows; i++) {
      const y = t.floor + ((top - t.floor) * i) / rows;
      const h = (top - t.floor) / rows - 0.012;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const long = (i + (sx * sz > 0 ? 0 : 1)) % 2 === 0;
          const [lx, lz] = long ? [0.15, 0.085] : [0.085, 0.15];
          const ax = sx < 0 ? x0 - 0.012 : x1 + 0.012 - lx;
          const az = sz < 0 ? z0 - 0.012 : z1 + 0.012 - lz;
          s.box(ax, y, az, ax + lx, y + h, az + lz, vary(t.stone, rnd, 1), 'tb');
        }
    }
    for (const y of [t.floor, t.floor + 0.92, top - 0.6])
      s.box(x0 - 0.03, y - 0.025, z0 - 0.03, x1 + 0.03, y + 0.025, z1 + 0.03, vary(t.stone, rnd, 0.5));
    s.surface(SURFACE.plain);
  });
  // The door under its arch, and the balcony over it with the window it is reached by.
  plankDoors(s, front, cx, 0.46, 0.5, { paint: t.door, frame: t.trim, o: 0.02, arch: t.stone }, rnd);
  const by = t.floor + 0.12;
  ironBalcony(s, front, cx - 0.36, cx + 0.36, by, t.stone, 0.13);
  windowPart(
    s,
    front,
    cx,
    by + 0.24,
    0.26,
    0.4,
    {
      frame: palette.white,
      shutter: null,
      box: false,
      flowers: [],
      arch: true,
      panes: [2, 3],
      sill: t.stone,
    },
    rnd,
    anchors.lights,
    0.004,
  );
  for (const f of faces.slice(1))
    s.nearOnly(() =>
      windowPart(
        s,
        f,
        f.dir[0] === 'x' ? cz : cx,
        t.floor + 1.18,
        0.13,
        0.3,
        {
          frame: palette.white,
          shutter: null,
          box: false,
          flowers: [],
          arch: true,
          panes: [1, 2],
          sill: t.stone,
        },
        rnd,
        undefined,
        0.004,
      ),
    );
  // A round dial on each of the four faces, lit softly from behind at night, with the hands the client
  // turns at each `clocks` anchor.
  anchors.clocks = [];
  for (const [nx, nz] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const)
    anchors.clocks.push(clockDial(s, cx + nx * half, t.dial, cz + nz * half, nx, nz));
  anchors.lights!.push([cx, t.dial, z1 + 0.05]);
  // The cornice, on corbels, and the belfry over it: a post at each corner, a round arch to each side.
  s.surface(SURFACE.stone);
  s.box(x0 - 0.06, top - 0.03, z0 - 0.06, x1 + 0.06, top + 0.05, z1 + 0.06, vary(t.stone, rnd, 0.4));
  s.nearOnly(() => {
    for (const f of faces)
      for (let i = 0; i < 5; i++) {
        const u = (f.dir[0] === 'x' ? cz : cx) - half + 0.06 + ((half * 2 - 0.12) * i) / 4;
        faceBox(s, f, u - 0.022, top - 0.085, 0, u + 0.022, top - 0.03, 0.045, vary(t.stone, rnd, 1), true);
      }
  });
  const bell = top + 0.05;
  const open = 0.46;
  const r = half - 0.05;
  const lintel = bell + open;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      s.box(
        cx + sx * r - 0.055,
        bell,
        cz + sz * r - 0.055,
        cx + sx * r + 0.055,
        lintel,
        cz + sz * r + 0.055,
        vary(t.stone, rnd, 0.6),
        'tb',
      );
  s.nearOnly(() => {
    // The arches, from post to post, and a low rail between them.
    const SEG = 5;
    const spring = bell + open * 0.5;
    const reach = r - 0.055;
    for (const f of faces) {
      const mid = f.dir[0] === 'x' ? cz : cx;
      const plane: Face = { dir: f.dir, plane: f.dir[1] === '+' ? f.plane - 0.02 : f.plane + 0.02 };
      const out = outwardOf(f);
      const at = (k: number): [number, number] => {
        const a = Math.PI * (1 - k / SEG);
        return [mid + Math.cos(a) * reach, spring + Math.sin(a) * open * 0.4];
      };
      for (let k = 0; k < SEG; k++) {
        const [ua, ya] = at(k);
        const [ub, yb] = at(k + 1);
        s.quad(
          facePoint(plane, ua, ya, 0),
          facePoint(plane, ub, yb, 0),
          facePoint(plane, ub, lintel, 0),
          facePoint(plane, ua, lintel, 0),
          t.stone,
          out,
        );
      }
      faceBox(s, plane, mid - reach, bell, -0.05, mid + reach, bell + 0.1, 0, vary(t.stone, rnd, 0.8), true);
    }
    s.surface(SURFACE.plain);
    // The bell in its yoke.
    s.surface(SURFACE.timber);
    beam(s, [cx - r, bell + open - 0.07, cz], [cx + r, bell + open - 0.07, cz], 0.022, t.trim);
    s.surface(SURFACE.plain);
    const brass = 0xd2a548;
    s.cylinder(cx, cz, 0.13, 0.085, bell + 0.12, bell + 0.2, brass, 8);
    s.cylinder(cx, cz, 0.085, 0.05, bell + 0.2, bell + 0.32, brass, 8);
    s.blob(cx, bell + 0.115, cz, 0.024, 0.024, 0.024, palette.metal, 0);
  });
  // A lantern hangs beside the bell, a small flame in an ink cage.
  const lx = cx + r * 0.58;
  const lz = cz + r * 0.58;
  s.box(lx - 0.004, bell + 0.22, lz - 0.004, lx + 0.004, lintel, lz + 0.004, palette.ink);
  s.box(lx - 0.03, bell + 0.14, lz - 0.03, lx + 0.03, bell + 0.155, lz + 0.03, palette.ink);
  s.glow(2);
  s.blob(lx, bell + 0.18, lz, 0.024, 0.034, 0.024, 0xfff0c8, 0);
  s.glow(0);
  s.box(lx - 0.03, bell + 0.21, lz - 0.03, lx + 0.03, bell + 0.225, lz + 0.03, palette.ink);
  // Far off the belfry is the dark between its posts.
  if (s.low) {
    s.surface(SURFACE.timber);
    s.box(cx - r + 0.03, bell, cz - r + 0.03, cx + r - 0.03, lintel, cz + r - 0.03, 0x4a4250, 'tb');
  }
  s.surface(SURFACE.stone);
  s.box(x0 - 0.05, lintel, z0 - 0.05, x1 + 0.05, lintel + 0.07, z1 + 0.05, vary(t.stone, rnd, 0.4));
  s.surface(SURFACE.plain);
  // The spire between its four pinnacles.
  const roof = lintel + 0.07;
  const tip = spire(s, cx, cz, roof, half + 0.02, 1.28, 8, t.spire, t.material, rnd, false);
  s.nearOnly(() => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const [px, pz] = [cx + sx * (half - 0.02), cz + sz * (half - 0.02)];
        s.surface(SURFACE.stone);
        s.box(px - 0.05, roof, pz - 0.05, px + 0.05, roof + 0.12, pz + 0.05, vary(t.stone, rnd, 0.6), 'b');
        s.surface(SURFACE.zinc);
        s.cylinder(px, pz, 0.085, 0.034, roof + 0.12, roof + 0.2, vary(t.spire, rnd, 0.6), 4, Math.PI / 4);
        s.cylinder(px, pz, 0.034, 0, roof + 0.2, roof + 0.4, vary(t.spire, rnd, 0.6), 4, Math.PI / 4);
        s.surface(SURFACE.plain);
      }
  });
  // The vane's foot; its cock turns with the wind (the client draws it at the anchor).
  s.blob(cx, tip[1], cz, 0.034, 0.034, 0.034, 0xd9b04a, 0);
  s.surface(SURFACE.wroughtIron);
  vanePost(s, cx, tip[1], cz);
  s.surface(SURFACE.plain);
  anchors.vanes = [[cx, tip[1], cz]];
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

/** What stands over a well: a gable on two posts, a tent of a roof on four, or a sweep and the sky. */
type WellHead = 'gable' | 'tent' | 'sweep';

/** A village has a dozen wells, dug by a dozen people: each keeps its own head by its seed. */
function wellHeadOf(seed: number): WellHead {
  const roll = seeded(seed * 31 + 7)();
  return roll < 0.45 ? 'gable' : roll < 0.8 ? 'tent' : 'sweep';
}

/** The windlass: a drum wound with rope from (x0) to (x1), a crank at its right end, the bucket up. */
function windlass(s: ShapeBuilder, x0: number, x1: number, rnd: () => number): void {
  cylX(s, x0, x1, 0.66, 0.5, 0.03, palette.wood, 6);
  s.surface(SURFACE.plain);
  cylX(s, 0.41, 0.59, 0.66, 0.5, 0.042, 0xc3a67c, 6);
  s.surface(SURFACE.wroughtIron);
  beam(s, [x1 + 0.06, 0.66, 0.5], [x1 + 0.17, 0.66, 0.5], 0.01, palette.metal);
  beam(s, [x1 + 0.16, 0.66, 0.5], [x1 + 0.16, 0.55, 0.5], 0.01, palette.metal);
  beam(s, [x1 + 0.15, 0.55, 0.5], [x1 + 0.2, 0.55, 0.5], 0.014, palette.wood);
  s.surface(SURFACE.plain);
  beam(s, [0.5, 0.64, 0.5], [0.5, 0.52, 0.5], 0.006, 0xc3a67c);
  bucket(s, 0.5, 0.4, 0.5, rnd);
}

/** Four posts and a tent of a roof with a finial on its point. */
function tentHead(s: ShapeBuilder, oak: number, tint: number, rnd: () => number): void {
  s.surface(SURFACE.timber);
  const plate = 0.88;
  for (const x of [0.14, 0.86])
    for (const z of [0.16, 0.84])
      beam(s, [x, 0, z], [x + (0.5 - x) * 0.05, plate, z + (0.5 - z) * 0.05], 0.028, oak);
  for (const z of [0.18, 0.82]) beam(s, [0.12, plate, z], [0.88, plate, z], 0.02, oak);
  for (const x of [0.16, 0.84]) beam(s, [x, plate, 0.14], [x, plate, 0.86], 0.02, oak);
  // Two rails carry the windlass from post to post.
  for (const x of [0.15, 0.85]) beam(s, [x, 0.66, 0.17], [x, 0.66, 0.83], 0.018, oak);
  windlass(s, 0.15, 0.8, rnd);
  roofPart(s, {
    shape: 'hip',
    material: 'shingle',
    x0: 0.02,
    z0: 0.02,
    x1: 0.98,
    z1: 0.98,
    y0: 0.84,
    y1: 1.42,
    color: tint,
    trim: oak,
    ridgeAlongX: true,
    rnd,
    bell: 0.06,
  });
  finial(s, [0.5, 1.41, 0.5], oak);
}

/**
 * A sweep: a long pole in the fork of a post, a stone lashed to its foot, so a child can lift a full
 * bucket with one hand. No roof, and a trough beside it for whoever comes on four feet.
 */
function sweepHead(s: ShapeBuilder, oak: number, rnd: () => number): void {
  s.surface(SURFACE.timber);
  const fork: V3 = [0.87, 0.94, 0.5];
  beam(s, [0.9, 0, 0.5], fork, 0.036, oak);
  for (const dz of [-0.07, 0.07]) beam(s, [0.876, 0.84, 0.5], [0.862, 1.06, 0.5 + dz], 0.018, oak);
  // The pole: thick at the foot, thin at the tip, up over the water.
  const foot: V3 = [0.955, 0.77, 0.5];
  const tip: V3 = [0.44, 1.62, 0.5];
  const mid: V3 = [fork[0] - 0.012, 0.965, 0.5];
  beam(s, foot, mid, 0.03, vary(oak, rnd, 0.6));
  beam(s, mid, tip, 0.021, vary(oak, rnd, 0.6));
  s.surface(SURFACE.stone);
  s.essential(() => void s.blob(0.94, 0.76, 0.5, 0.05, 0.075, 0.075, vary(palette.stone, rnd, 1.4), 0));
  s.surface(SURFACE.plain);
  beam(s, [tip[0] + 0.01, tip[1] - 0.02, 0.5], [0.5, 0.52, 0.5], 0.007, 0xc3a67c);
  bucket(s, 0.5, 0.4, 0.5, rnd);
  // The trough, on legs.
  s.surface(SURFACE.woodGrain);
  const wood = vary(palette.wood, rnd, 0.8);
  s.box(0.06, 0.09, 0.86, 0.52, 0.2, 0.985, wood, 't');
  s.surface(SURFACE.water);
  s.essential(() =>
    s.quad(
      [0.08, 0.18, 0.875],
      [0.5, 0.18, 0.875],
      [0.5, 0.18, 0.97],
      [0.08, 0.18, 0.97],
      palette.waterShallow,
      [0, 1, 0],
    ),
  );
  s.surface(SURFACE.timber);
  s.nearOnly(() => {
    for (const x of [0.1, 0.46]) s.box(x, 0, 0.87, x + 0.03, 0.1, 0.975, oak, 't');
  });
  s.surface(SURFACE.plain);
}

/**
 * The village well: a ring of mossy stones on a worn step, and over it what the seed gives (`WellHead`):
 * most often crooked posts that have leaned toward each other for a hundred years under a steep little
 * roof with a finial, and a windlass with its bucket up.
 */
export const well: Kit = {
  id: 'well',
  kind: 'building',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 1);
    const s = kitBuilder(opts);
    const at = (a: number, r: number, y: number): V3 => [0.5 + Math.cos(a) * r, y, 0.5 + Math.sin(a) * r];
    // The step, worn hollow where people stand.
    s.surface(SURFACE.stone);
    s.cylinder(0.5, 0.5, 0.42, 0.4, 0, 0.045, vary(palette.stone, rnd, 1), 9, 0.2);
    // The ring, three courses of field stones, each its own shade and a little proud or shy.
    const n = 10;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < n; i++) {
        const a0 = ((i + row * 0.5) / n) * Math.PI * 2;
        const a1 = ((i + row * 0.5 + 1) / n) * Math.PI * 2;
        const r0 = 0.225;
        const r1 = 0.315 + (rnd() - 0.5) * 0.03;
        const y0 = 0.045 + row * 0.115;
        const y1 = y0 + 0.11 + (row === 2 ? rnd() * 0.025 : 0);
        const mossy = row === 2 ? rnd() < 0.4 : rnd() < 0.2;
        const stone = vary(palette.stone, rnd, 1.8);
        const hex = mossy ? mixHex(stone, palette.roofMoss, 0.55) : stone;
        const am = (a0 + a1) / 2;
        const out: V3 = [Math.cos(am), 0, Math.sin(am)];
        const g = 0.018;
        s.quad(at(a0 + g, r1, y0), at(a1 - g, r1, y0), at(a1 - g, r1, y1), at(a0 + g, r1, y1), hex, out);
        s.quad(
          at(a0 + g, r0, y1),
          at(a1 - g, r0, y1),
          at(a1 - g, r1, y1),
          at(a0 + g, r1, y1),
          mossy ? mixHex(hex, palette.roofMoss, 0.35) : vary(hex, rnd, 0.5),
          [0, 1, 0],
        );
        s.quad(
          at(a0 + g, r0, y0),
          at(a1 - g, r0, y0),
          at(a1 - g, r0, y1),
          at(a0 + g, r0, y1),
          vary(hex, rnd, 0.5),
          [-out[0], 0, -out[2]],
        );
      }
    }
    s.cylinder(0.5, 0.5, 0.25, 0.25, 0.03, 0.27, palette.foundation, 10);
    s.surface(SURFACE.water);
    s.cylinder(0.5, 0.5, 0.225, 0.225, 0.27, 0.275, palette.waterDeep, 10);
    const head = wellHeadOf(opts?.seed ?? 1);
    s.surface(SURFACE.timber);
    const oak = vary(palette.timber, rnd, 0.8);
    const thatch = (opts?.seed ?? 1) % 3 === 0;
    const tint = thatch
      ? vary(palette.roofThatch, rnd, 0.8)
      : vary(mixHex(palette.roofTerracotta, 0xa58a72, 0.3), rnd);
    if (head === 'tent')
      tentHead(s, oak, (opts?.seed ?? 1) % 2 ? vary(palette.roofSlate, rnd, 0.8) : tint, rnd);
    else if (head === 'sweep') sweepHead(s, oak, rnd);
    else {
      // The posts lean in, each braced to the roof it carries.
      const lean = 0.03 + rnd() * 0.02;
      const plate = 0.9;
      beam(s, [0.12, 0, 0.49], [0.12 + lean, plate, 0.51], 0.034, oak);
      beam(s, [0.88, 0, 0.51], [0.88 - lean, plate, 0.49], 0.034, oak);
      s.nearOnly(() => {
        for (const [x, dir] of [
          [0.12 + lean * 0.8, 1],
          [0.88 - lean * 0.8, -1],
        ] as const) {
          beam(s, [x, 0.68, 0.5], [x + dir * 0.02, plate + 0.02, 0.3], 0.014, oak);
          beam(s, [x, 0.68, 0.5], [x + dir * 0.02, plate + 0.02, 0.7], 0.014, oak);
          // Wedge stones packed round each foot.
          s.surface(SURFACE.stone);
          s.rbox(x - 0.07 - lean, 0, 0.44, x + 0.07 - lean, 0.05, 0.56, vary(palette.stone, rnd, 1.4), 0.015);
          s.surface(SURFACE.timber);
        }
      });
      beam(s, [0.05, plate, 0.5], [0.95, plate, 0.5], 0.022, oak);
      windlass(s, 0.2, 0.8, rnd);
      roofPart(s, {
        shape: 'gable',
        material: thatch ? 'thatch' : 'shingle',
        x0: 0.0,
        z0: 0.17,
        x1: 1.0,
        z1: 0.83,
        y0: 0.86,
        y1: 1.34,
        color: tint,
        trim: oak,
        ridgeAlongX: true,
        rnd,
        bell: 0.05,
        sag: 0.025,
      });
      finial(s, [0.02, 1.34, 0.5], oak);
      finial(s, [0.98, 1.34, 0.5], oak);
    }
    // A bucket waiting on the step, and what grows where it is always a little wet.
    bucket(s, 0.79, 0.045, 0.83, rnd);
    s.nearOnly(() => {
      for (let i = 0; i < 6; i++) {
        const a = 2.2 + i * 0.62 + rnd() * 0.3;
        const p = at(a, 0.41, 0.03);
        s.surface(SURFACE.leaf);
        s.blob(p[0], 0.035, p[2], 0.055, 0.045 + rnd() * 0.025, 0.055, vary(palette.leaf, rnd, 1.2), 0);
        if (i % 2 === 0) {
          s.surface(SURFACE.flowers);
          const q = at(a + 0.1, 0.42, 0.1);
          s.blob(q[0], 0.095, q[2], 0.022, 0.02, 0.022, i === 0 ? palette.flowerD : palette.flowerC, 0);
        }
      }
      s.surface(SURFACE.plain);
    });
    return s.build();
  },
};

/** A coopered bucket with an iron hoop and its bail standing up. */
function bucket(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number): void {
  s.surface(SURFACE.woodGrain);
  s.cylinder(x, z, 0.05, 0.064, y, y + 0.09, vary(palette.wood, rnd, 0.6), 7);
  s.surface(SURFACE.wroughtIron);
  s.cylinder(x, z, 0.0605, 0.0635, y + 0.055, y + 0.07, palette.metal, 7);
  s.surface(SURFACE.water);
  s.cylinder(x, z, 0.05, 0.05, y + 0.082, y + 0.092, palette.waterDeep, 7);
  s.surface(SURFACE.plain);
  beam(s, [x - 0.06, y + 0.085, z], [x, y + 0.14, z], 0.005, palette.metal);
  beam(s, [x + 0.06, y + 0.085, z], [x, y + 0.14, z], 0.005, palette.metal);
}

// --- Windmill -----------------------------------------------------------------------------------------

const MILL_SPIN = 0.6;

function millSize(opts: KitBuildOptions | undefined): [number, number] {
  return opts?.size ?? [2, 2];
}

/** Where the sails turn: out before the gallery, so they never sweep it. */
function hubOf(opts: KitBuildOptions | undefined): V3 {
  const [w, d] = millSize(opts);
  return [w / 2, 2.36, d / 2 + 0.93];
}

/** How far a sail reaches from the hub. */
const SAIL = 1.4;

/**
 * The windmill: a stone foot, a tapering limewashed tower ribbed in oak, a gallery to set the sails
 * from, and a round shingled cap that turns to face the weather, a little fan at its tail to turn it.
 */
function mill(opts: KitBuildOptions | undefined): Built {
  const [w, d] = millSize(opts);
  const { rnd } = streams(opts, 5);
  const c = customOf(opts);
  const cx = w / 2;
  const cz = d / 2;
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const TURN = Math.PI / 8;
  const top = 2.44;
  const foot = 0.5;
  /** The tower's radius (to a corner) at a height. */
  const girth = (y: number): number => 0.77 - ((y - foot) / (top - foot)) * 0.25;
  const pt = (k: number, r: number, y: number): V3 => {
    const a = TURN + (k / 8) * Math.PI * 2;
    return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  };
  s.surface(SURFACE.stone);
  const stone = vary(palette.stone, rnd, 0.6);
  s.cylinder(cx, cz, 0.88, 0.82, 0, foot, stone, 8, TURN);
  s.nearOnly(() => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      // (None before the door.)
      if (Math.sin(a) > 0.86) continue;
      const y = 0.08 + ((i * 5) % 14) * 0.026;
      const r = 0.795;
      const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
      s.box(x - 0.06, y, z - 0.06, x + 0.06, y + 0.085, z + 0.06, vary(palette.stone, rnd, 1.6));
    }
    s.cylinder(cx, cz, 0.84, 0.8, foot - 0.02, foot + 0.035, vary(stone, rnd, 1), 8, TURN);
  });
  const wall = c.wall ?? palette.plasterCream;
  s.surface(SURFACE.plaster);
  s.cylinder(cx, cz, girth(foot), girth(top), foot, top, vary(wall, rnd, 0.4), 8, TURN);
  s.surface(SURFACE.timber);
  const oak = vary(palette.timber, rnd, 0.4);
  s.nearOnly(() => {
    // Oak ribs up every corner.
    for (let k = 0; k < 8; k++)
      beam(s, pt(k, girth(foot) - 0.004, foot), pt(k, girth(top) - 0.004, top), 0.024, oak);
  });
  for (const y of [0.98, 1.86])
    s.cylinder(cx, cz, girth(y) + 0.02, girth(y) + 0.015, y, y + 0.06, oak, 8, TURN);
  // The gallery the sails are reefed from: planks on struts, a rail all round.
  const stageY = 1.3;
  const rIn = girth(stageY) - 0.06;
  const rOut = 0.89;
  const seg = 12;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a: number, r: number, y: number): V3 => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    s.surface(SURFACE.woodGrain);
    s.quad(
      p(a0, rIn, stageY),
      p(a1, rIn, stageY),
      p(a1, rOut, stageY),
      p(a0, rOut, stageY),
      vary(palette.wood, rnd, 1),
      [0, 1, 0],
    );
    s.quad(
      p(a0, rIn, stageY - 0.045),
      p(a1, rIn, stageY - 0.045),
      p(a1, rOut, stageY - 0.045),
      p(a0, rOut, stageY - 0.045),
      palette.darkWood,
      [0, -1, 0],
    );
    s.quad(
      p(a0, rOut, stageY - 0.045),
      p(a1, rOut, stageY - 0.045),
      p(a1, rOut, stageY),
      p(a0, rOut, stageY),
      palette.darkWood,
      [Math.cos(a0), 0, Math.sin(a0)],
    );
    s.surface(SURFACE.timber);
    beam(s, p(a0, rOut - 0.02, stageY), p(a0, rOut - 0.02, stageY + 0.2), 0.011, oak);
    beam(s, p(a0, rOut - 0.02, stageY + 0.2), p(a1, rOut - 0.02, stageY + 0.2), 0.011, oak);
    beam(s, p(a0, rOut - 0.02, stageY + 0.1), p(a1, rOut - 0.02, stageY + 0.1), 0.007, oak);
    if (i % 2 === 0) beam(s, p(a0, girth(0.96) - 0.03, 0.96), p(a0, rOut - 0.05, stageY - 0.04), 0.017, oak);
  }
  s.occlude(cx - 0.7, stageY - 0.3, cz - 0.7, cx + 0.7, stageY, cz + 0.7, 0.12, 0.12);
  // The cap: a round-shouldered dome of shingles on an oak curb.
  const capMaterial = c.roofMaterial ?? 'shingle';
  const capColor = vary(roofColor(c, capMaterial, 0xb0705a), rnd, 0.6);
  s.cylinder(cx, cz, 0.6, 0.6, top - 0.03, top + 0.06, oak, 8, TURN);
  const crown = top + 0.06;
  const high = 0.62;
  const dome: readonly (readonly [number, number])[] = [
    [0.68, 0],
    [0.64, 0.16],
    [0.57, 0.34],
    [0.46, 0.55],
    [0.31, 0.76],
    [0.13, 0.92],
    [0.03, 1],
  ];
  s.surface(ROOF_SURFACE[capMaterial]);
  s.levels(
    () => {
      for (let i = 0; i + 1 < dome.length; i++) {
        const [r0, h0] = dome[i]!;
        const [r1, h1] = dome[i + 1]!;
        const row = vary(capColor, rnd, 0.9);
        const [ya, yb] = [crown + h0 * high, crown + h1 * high];
        const steep = (r0 - r1) / Math.max(0.01, yb - ya);
        for (let k = 0; k < 8; k++) {
          const a = TURN + ((k + 0.5) / 8) * Math.PI * 2;
          const l = Math.sqrt(1 + steep * steep);
          const n: V3 = [Math.cos(a) / l, steep / l, Math.sin(a) / l];
          const tint = vary(row, rnd, 0.8);
          const [p0, p1] = [pt(k, r0 + 0.016, ya), pt(k + 1, r0 + 0.016, ya)];
          s.triN(p0, p1, pt(k + 1, r1, yb), n, tint);
          s.triN(p0, pt(k + 1, r1, yb), pt(k, r1, yb), n, tint);
          s.quad(
            pt(k, r0 - 0.01, ya - 0.02),
            pt(k + 1, r0 - 0.01, ya - 0.02),
            p1,
            p0,
            mixHex(tint, 0x2a2536, 0.3),
            [Math.cos(a), 0, Math.sin(a)],
          );
        }
      }
    },
    () => {
      s.cylinder(cx, cz, 0.68, 0.5, crown, crown + high * 0.48, capColor, 8, TURN);
      s.cylinder(cx, cz, 0.5, 0.04, crown + high * 0.48, crown + high, capColor, 8, TURN);
    },
  );
  s.surface(SURFACE.plain);
  s.blob(cx, crown + high + 0.02, cz, 0.036, 0.036, 0.036, 0xd9b04a, 0);
  // A weathervane on the crown of the cap.
  s.surface(SURFACE.wroughtIron);
  vanePost(s, cx, crown + high + 0.03, cz);
  s.surface(SURFACE.plain);
  anchors.vanes = [[cx, crown + high + 0.03, cz]];
  // The windshaft's housing: a gabled snout out of the cap, over the gallery to the sails (the sails
  // themselves are a separate spinning part).
  const [hx, hy, hz] = hubOf(opts);
  s.surface(SURFACE.timber);
  s.box(hx - 0.13, hy - 0.1, cz + 0.4, hx + 0.13, hy + 0.13, hz - 0.2, vary(palette.wood, rnd, 0.6));
  s.surface(ROOF_SURFACE[capMaterial]);
  s.gable(hx - 0.18, cz + 0.36, hx + 0.18, hz - 0.16, hy + 0.12, hy + 0.27, vary(capColor, rnd, 0.6), false);
  s.surface(SURFACE.timber);
  beam(s, [hx, hy, hz - 0.24], [hx, hy, hz], 0.05, oak);
  // The fan at the cap's tail, on its two stays.
  s.nearOnly(() => {
    const fz = cz - 0.86;
    const fy = top + 0.26;
    for (const x of [cx - 0.1, cx + 0.1]) {
      beam(s, [x, top + 0.02, cz - 0.52], [x, fy, fz], 0.018, oak);
      beam(s, [x, top + 0.34, cz - 0.4], [x, fy, fz], 0.013, oak);
    }
    beam(s, [cx - 0.11, fy, fz], [cx + 0.11, fy, fz], 0.013, oak);
    s.surface(SURFACE.paintedWood);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const q = (r: number, t: number): V3 => [
        cx + (t > 0 ? 0.02 : -0.02),
        fy + Math.sin(a) * r + Math.cos(a) * t,
        fz + Math.cos(a) * r - Math.sin(a) * t,
      ];
      const hex = i % 2 ? palette.white : palette.accentRed;
      for (const side of [1, -1])
        s.quad(q(0.05, -0.018), q(0.2, -0.045), q(0.2, 0.045), q(0.05, 0.018), hex, [side, 0, 0]);
    }
    s.surface(SURFACE.plain);
  });
  const face: Face = { dir: 'z+', plane: cz + 0.76 };
  plankDoors(
    s,
    face,
    cx,
    0.32,
    0.44,
    { paint: c.accent ?? palette.mustard, frame: oak, o: 0.02, arch: vary(stone, rnd, 0.8), single: true },
    rnd,
  );
  doorSteps(s, face, cx, 0.42, 1, 0.05, palette.stone, rnd, 0.02);
  const style = windowStyle(c, c.accent ?? palette.teal, { box: false, shutters: true });
  windowPart(s, { dir: 'z+', plane: cz + 0.6 }, cx, 1.62, 0.17, 0.22, style, rnd, anchors.lights);
  windowPart(
    s,
    { dir: 'x+', plane: cx + 0.69 },
    cz,
    0.78,
    0.16,
    0.2,
    { ...style, box: false },
    rnd,
    anchors.lights,
  );
  windowPart(
    s,
    { dir: 'x-', plane: cx - 0.535 },
    cz,
    2.08,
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
    // Four lattice sails, their cloth half furled, built around the hub so the pivot is its center.
    s.surface(SURFACE.timber);
    s.cylinder(hx, hz + 0.05, 0.1, 0.1, hy - 0.05, hy + 0.05, palette.timber, 6);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const pt = (r: number, t: number, z: number): V3 => [
        hx + cs * r - sn * t,
        hy + sn * r + cs * t,
        hz + z,
      ];
      s.surface(SURFACE.woodGrain);
      beam(s, pt(0.05, 0, 0.06), pt(SAIL, 0, 0.06), 0.026, palette.timber);
      // The lattice: two rails and the bars across them, a narrow leading board on the other side.
      beam(s, pt(0.3, 0.16, 0.05), pt(SAIL - 0.02, 0.17, 0.05), 0.009, palette.wood);
      beam(s, pt(0.3, 0.31, 0.05), pt(SAIL - 0.02, 0.34, 0.05), 0.012, palette.wood);
      const bars = 8;
      for (let i = 0; i < bars; i++) {
        const r = 0.31 + (i * (SAIL - 0.34)) / (bars - 1);
        beam(s, pt(r, -0.07, 0.05), pt(r, 0.31 + (i / (bars - 1)) * 0.03, 0.05), 0.009, palette.wood);
      }
      for (const side of [1, -1])
        s.quad(
          pt(0.3, -0.02, 0.064),
          pt(SAIL - 0.02, -0.02, 0.064),
          pt(SAIL - 0.02, -0.075, 0.05),
          pt(0.3, -0.075, 0.05),
          palette.accentRed,
          [0, 0, side],
        );
      // Cloth over the outer two thirds, bellied a little, its hem gathered in at the hub end.
      s.surface(SURFACE.cloth);
      const cut = 4;
      for (const [z, hex, out] of [
        [0.042, palette.white, 1],
        [0.036, palette.paperShade, -1],
      ] as const)
        for (let i = 0; i < cut; i++) {
          const [r0, r1] = [0.5 + ((SAIL - 0.55) * i) / cut, 0.5 + ((SAIL - 0.55) * (i + 1)) / cut];
          const wide = (r: number): number => 0.2 + 0.12 * Math.min(1, (r - 0.5) / 0.3);
          const belly = (r: number): number =>
            z + 0.02 * Math.sin((Math.PI * (r - 0.5)) / (SAIL - 0.55)) * out;
          s.quad(
            pt(r0, 0.02, z),
            pt(r1, 0.02, z),
            pt(r1, wide(r1), belly(r1)),
            pt(r0, wide(r0), belly(r0)),
            i === cut - 1 && out > 0 ? mixHex(hex, palette.accentRed, 0.16) : hex,
            [0, 0, out],
          );
        }
      s.surface(SURFACE.plain);
    }
    return [{ geometry: s.build(false), pivot: [hx, hy, hz], spinAxis: [0, 0, 1], spinSpeed: MILL_SPIN }];
  },
};
