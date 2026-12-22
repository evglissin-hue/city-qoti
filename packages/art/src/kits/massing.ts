// What breaks a house out of its box (docs/spec/17-presentation.md, Poster paint): a gabled room
// that oversails the street on brackets, a stair turret under a witch's hat, a chimney built up the
// outside of a gable, a timber gallery hung with flowers, and dormers roofed in the same stuff as the
// house they look out of. A home's own character (`characterOf`) says which of them it has. It is
// rolled from the home's seed alone, on a stream of its own, so every home keeps the walls, colors
// and plan it always had, and keeps its character when it grows a floor.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { beam } from '../shapes';
import type { Shell } from './buildings';
import { eraSet, eraSetOf } from './era';
import {
  chimneyPart,
  claddingDepth,
  dormerPart,
  faceBox,
  facePoint,
  faceQuad,
  outwardOf,
  WALL_JITTER,
  wallsOf,
  wallSurface,
  windowPart,
  type Face,
  type WallMaterial,
  type WindowStyle,
} from './parts';
import { gableEnds, ROOF_SURFACE, roofPart, type RoofMaterial, type RoofSpec } from './roofs';
import type { KitBuildOptions } from './types';

/** How a dormer is roofed: its own little gable, one lifted slope, or a swell in the thatch. */
export type DormerKind = 'gable' | 'shed' | 'eyebrow';

/** What makes one home unlike the next one of its plan. */
export interface Character {
  /** Its roof's height as a share of the kit's own. */
  pitch: number;
  /** An oversailing gable in its front, and where along it (0 the left end, 1 the right). */
  gable: boolean;
  gableAt: number;
  /** A stair turret, and the front corner it would rather stand at. */
  turret: number;
  turretRight: boolean;
  /** Its chimney goes up the outside of a gable, and on which side. */
  outsideStack: boolean;
  stackRight: boolean;
  /** A timber gallery across the first floor. */
  gallery: boolean;
  /** Its dormers sit under one lifted slope each, not a gable. */
  shedDormers: boolean;
  /** A turned finial at the peak of each gable. */
  finial: boolean;
}

/** A home built to the plain plan: every home of the Age of Steam. */
export const PLAIN_CHARACTER: Character = {
  pitch: 1,
  gable: false,
  gableAt: 0.5,
  turret: 1,
  turretRight: true,
  outsideStack: false,
  stackRight: true,
  gallery: false,
  shedDormers: false,
  finial: false,
};

export function characterOf(opts: KitBuildOptions | undefined): Character {
  if (eraSetOf(opts)) return PLAIN_CHARACTER;
  const roll = seeded((opts?.seed ?? 1) * 6151 + 97);
  return {
    pitch: 1 + 0.26 * roll(),
    gable: roll() < 0.5,
    gableAt: roll(),
    turret: roll(),
    turretRight: roll() < 0.5,
    outsideStack: roll() < 0.4,
    stackRight: roll() < 0.5,
    gallery: roll() < 0.4,
    shedDormers: roll() < 0.35,
    finial: roll() < 0.5,
  };
}

/** The wall a home's upper room is framed in: timber over masonry, boards or a frame over plaster. */
export function loftWall(wall: WallMaterial, roll: number): WallMaterial {
  if (wall === 'timber') return roll < 0.75 ? 'timber' : 'weatherboard';
  if (wall === 'weatherboard') return 'weatherboard';
  return roll < 0.7 ? 'timber' : 'weatherboard';
}

// --- The oversailing gable ------------------------------------------------------------------------

export interface FrontGable {
  /** Its middle along the front, its width, and the height of its side walls over the eaves. */
  u: number;
  w: number;
  knee: number;
  /** The lot's depth: nothing hangs past it. */
  lotD: number;
  wall: WallMaterial;
  wallColor: number;
  trim: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
  window: WindowStyle;
  finial: boolean;
  rnd: () => number;
  lights?: V3[];
}

/** How far a front gable's face stands from the lot's edge: its verge, and a hair. */
const GABLE_CLEAR = 0.1;

/** True where a front gable has room: an eave along the street with depth for the room to oversail. */
export function gableFits(sh: Shell, lotD: number): boolean {
  const r = sh.roof;
  if (!r.ridgeAlongX || r.shape === 'mansard' || r.shape === 'lean' || r.shape === 'gambrel') return false;
  return lotD - GABLE_CLEAR >= r.z1 + 0.005 && r.y1 - sh.top > 0.5;
}

/**
 * A room in the roof that pushes out over the front on a pair of brackets: its own framed walls, a
 * window with its flowers and a steep little roof running back into the slope.
 */
export function frontGable(s: ShapeBuilder, sh: Shell, g: FrontGable): void {
  const roof = sh.roof;
  const cm = (roof.z0 + roof.z1) / 2;
  const half = (roof.z1 - roof.z0) / 2;
  const fall = (roof.y1 - roof.y0) / half;
  const zf = Math.min(roof.z1 + 0.02, g.lotD - GABLE_CLEAR);
  const x0 = g.u - g.w / 2;
  const x1 = g.u + g.w / 2;
  const foot = sh.top - 0.07;
  const plate = sh.top + g.knee;
  const over = g.roofMaterial === 'thatch' ? 0.11 : 0.08;
  const peak = Math.min(roof.y1 - 0.05, plate - 0.05 + (g.w / 2 + over) * 1.22);
  // Its ridge runs back until the big roof swallows it.
  const back = Math.max(cm, cm + (roof.y1 - peak) / fall - 0.12);
  const wallZ = sh.outer[3];
  const face: Face = { dir: 'z+', plane: zf };
  const own: RoofSpec = {
    shape: 'gable',
    material: g.roofMaterial,
    x0: x0 - over,
    z0: back,
    x1: x1 + over,
    z1: zf + 0.05,
    y0: plate - 0.05,
    y1: peak,
    color: g.roofColor,
    trim: roof.trim,
    ridgeAlongX: false,
    rnd: g.rnd,
    sag: 0,
    flush: 'k',
  };
  s.levels(
    () => {
      wallsOf(s, {
        material: g.wall,
        x0,
        z0: wallZ - 0.12,
        x1,
        z1: zf,
        y0: foot,
        y1: plate,
        color: g.wallColor,
        trim: g.trim,
        rnd: g.rnd,
        skip: 'k',
      });
      s.surface(wallSurface(g.wall)).jitter(WALL_JITTER);
      gableEnds(s, own, x0, wallZ - 0.12, x1, zf, plate, g.wallColor);
      s.jitter(0).surface(SURFACE.timber);
      // The beam it stands on, and the brackets under it: a curve cut out of a crooked branch.
      s.box(x0 - 0.045, foot - 0.045, wallZ - 0.02, x1 + 0.045, foot + 0.015, zf + 0.02, g.trim);
      for (const side of [-1, 1]) {
        const u = g.u + side * (g.w / 2 - 0.05);
        const reach = zf - wallZ;
        beam(s, [u, foot - 0.27, wallZ + 0.01], [u, foot - 0.13, wallZ + reach * 0.42], 0.022, g.trim);
        beam(s, [u, foot - 0.13, wallZ + reach * 0.42], [u, foot - 0.03, zf - 0.015], 0.022, g.trim);
      }
      // A collar and a king post in the peak.
      const collar = plate + (peak - plate) * 0.44;
      const span = (g.w / 2) * (1 - (collar - plate) / (peak - plate)) - 0.02;
      beam(s, [g.u - span, collar, zf + 0.012], [g.u + span, collar, zf + 0.012], 0.014, g.trim);
      beam(s, [g.u, collar, zf + 0.012], [g.u, peak - 0.1, zf + 0.012], 0.014, g.trim);
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(wallSurface(g.wall));
      faceQuad(s, face, x0, foot, x1, plate, 0, g.wallColor);
      s.tri([x0, plate, zf], [x1, plate, zf], [g.u, peak - 0.06, zf], g.wallColor, [0, 0, 1]);
      s.surface(SURFACE.plain);
    },
  );
  s.occlude(x0, foot - 0.3, wallZ, x1, foot, zf, 0.16, 0.14);
  const ww = Math.min(0.24, g.w - 0.3);
  const wh = 0.25;
  windowPart(
    s,
    face,
    g.u,
    foot + 0.1 + wh / 2 + (g.window.box ? 0.06 : 0),
    ww,
    wh,
    { ...g.window, shutter: g.w > 0.7 ? g.window.shutter : null },
    g.rnd,
    g.lights,
    claddingDepth(g.wall),
  );
  roofPart(s, own);
  if (g.finial) finial(s, [g.u, peak, zf + 0.05], g.trim);
}

/** A turned post standing at a gable's peak. */
export function finial(s: ShapeBuilder, at: V3, hex: number): void {
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    s.cylinder(at[0], at[2], 0.014, 0.011, at[1] - 0.12, at[1] + 0.1, hex, 5);
    s.blob(at[0], at[1] + 0.055, at[2], 0.024, 0.022, 0.024, hex, 0);
    s.cylinder(at[0], at[2], 0.011, 0, at[1] + 0.1, at[1] + 0.18, hex, 5);
    s.surface(SURFACE.plain);
  });
}

/** Finials at both peaks of a gabled roof (none where a neighbor's wall stands). */
export function finials(s: ShapeBuilder, roof: RoofSpec, hex: number): void {
  if (roof.shape !== 'gable' || roof.material === 'thatch') return;
  const cm = roof.ridgeAlongX ? (roof.z0 + roof.z1) / 2 : (roof.x0 + roof.x1) / 2;
  if (roof.ridgeAlongX) {
    if (!roof.flush?.includes('l')) finial(s, [roof.x0 + 0.02, roof.y1, cm], hex);
    if (!roof.flush?.includes('r')) finial(s, [roof.x1 - 0.02, roof.y1, cm], hex);
  } else {
    finial(s, [cm, roof.y1, roof.z0 + 0.02], hex);
    finial(s, [cm, roof.y1, roof.z1 - 0.02], hex);
  }
}

/** What a home lends its gable and its dormers: its walls' stuff, its paint and its windows. */
export interface Skin {
  wall: WallMaterial;
  plaster: number;
  accent: number;
  trim: number;
  frame: number;
}

/**
 * Where a home's front gable stands between x0 and x1, or null when it has none: where its character
 * puts it, clear of the end walls, and never over a player's sign.
 */
export function gablePlace(
  C: Character,
  x0: number,
  x1: number,
  w: number,
  doorU: number,
  sign: boolean,
): number | null {
  const lo = x0 + w / 2 + 0.14;
  const hi = x1 - w / 2 - 0.14;
  if (!C.gable || hi < lo) return null;
  const u = lo + (hi - lo) * (C.gableAt < 0.4 ? 0 : C.gableAt > 0.6 ? 1 : 0.5);
  return sign && Math.abs(u - doorU) < w / 2 + 0.3 ? null : u;
}

/** A home's front gable at `u`, framed, painted and roofed to go with the house. */
export function homeGable(
  s: ShapeBuilder,
  sh: Shell,
  C: Character,
  skin: Skin & { window: WindowStyle },
  u: number,
  w: number,
  lotD: number,
  rnd: () => number,
  lights: V3[],
): void {
  const wall = loftWall(skin.wall, C.gableAt);
  frontGable(s, sh, {
    u,
    w,
    knee: 0.17,
    lotD,
    wall,
    wallColor: wall === 'weatherboard' ? mixHex(skin.accent, 0xd8cdb8, 0.55) : vary(skin.plaster, rnd, 0.5),
    trim: skin.trim,
    roofMaterial: sh.roof.material,
    roofColor: sh.roof.color,
    window: { ...skin.window, lean: true },
    finial: C.finial && sh.roof.material !== 'thatch',
    rnd,
    lights,
  });
}

/**
 * A dormer on a home's own street slope (its right-hand slope when the gable faces the street),
 * its sill standing on the roof whatever the pitch. The Age of Steam keeps its own painted dormer.
 */
export function slopeDormer(
  s: ShapeBuilder,
  sh: Shell,
  C: Character,
  skin: Pick<Skin, 'trim' | 'frame'>,
  u: number,
  wall: number,
  rnd: () => number,
  lights: V3[],
): void {
  const r = sh.roof;
  const mansard = r.shape === 'mansard';
  const along = r.ridgeAlongX;
  if (eraSet(s) || mansard) {
    const f: Face = along
      ? { dir: 'z+', plane: mansard ? sh.outer[3] : sh.outer[3] - 0.1 }
      : { dir: 'x+', plane: (sh.outer[0] + sh.outer[2]) / 2 + 0.3 };
    const y = sh.top + (mansard ? 0.035 : along ? 0.02 : 0.04);
    dormerPart(s, f, u, y, mansard ? 0.2 : 0.28, wall, r.color, skin.trim, rnd, lights);
    return;
  }
  const [eave, half] = along ? [r.z1, (r.z1 - r.z0) / 2] : [r.x1, (r.x1 - r.x0) / 2];
  const fall = (r.y1 - r.y0) / half;
  // Just inside the wall below, so the eaves run on in front of it.
  const plane = (along ? sh.outer[3] : sh.outer[2]) - 0.02;
  dormer(s, {
    f: { dir: along ? 'z+' : 'x+', plane },
    u,
    y: r.y0 + fall * (eave - plane) + 0.02,
    fall,
    kind: r.material === 'thatch' ? 'eyebrow' : C.shedDormers ? 'shed' : 'gable',
    wall,
    trim: skin.trim,
    frame: skin.frame,
    roofMaterial: r.material,
    roofColor: r.color,
    rnd,
    lights,
  });
}

// --- The stair turret -------------------------------------------------------------------------------

export interface Turret {
  x: number;
  z: number;
  r: number;
  /** The top of its wall, and of its hat. */
  y1: number;
  peak: number;
  wall: WallMaterial;
  wallColor: number;
  stone: number;
  trim: number;
  frame: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
  /** The heights of its windows, and the sides they face. */
  windows: readonly { y: number; dir: 'z+' | 'x+' | 'x-' }[];
  rnd: () => number;
  lights?: V3[];
}

/** How far a turret's hat reaches past its wall. */
export const TURRET_BRIM = 0.09;

/**
 * A round stair turret at a corner, a head taller than the house: a stone foot, the house's own
 * wall, a window that climbs with the stair, and a hat that kicks out at the brim.
 */
export function turret(s: ShapeBuilder, t: Turret): void {
  const { x, z, r, y1, peak } = t;
  const rnd = t.rnd;
  const sides = 8;
  // A flat of the wall faces each of the four ways, so a window sits square in it.
  const turn = Math.PI / sides;
  const ring = (rad: number, y: number, k: number): V3 => {
    const a = turn + (k / sides) * Math.PI * 2;
    return [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad];
  };
  const out = (k: number, up = 0): V3 => {
    const a = ((k + 1) / sides) * Math.PI * 2;
    const l = Math.sqrt(1 + up * up);
    return [Math.cos(a) / l, up / l, Math.sin(a) / l];
  };
  const band = (r0: number, ya: number, rb: number, yb: number, hex: number, up = 0): void => {
    for (let k = 0; k < sides; k++)
      s.quad(ring(r0, ya, k), ring(r0, ya, k + 1), ring(rb, yb, k + 1), ring(rb, yb, k), hex, out(k, up));
  };
  const foot = 0.42;
  const stone = vary(t.stone, rnd, 0.5);
  const slate = ROOF_SURFACE[t.roofMaterial];
  // The hat: how far out and how high each course's lower edge is (it sweeps out at the brim).
  const high = peak - y1;
  const brim = r + TURRET_BRIM;
  const hat = (v: number): number => brim * (0.86 * (1 - v) + 0.14 * (1 - v) ** 4);
  s.levels(
    () => {
      s.surface(SURFACE.stone);
      band(r + 0.03, 0, r + 0.02, foot, stone);
      band(r + 0.02, foot, r, foot + 0.02, vary(stone, rnd, 1), 1);
      s.surface(wallSurface(t.wall)).jitter(WALL_JITTER);
      band(r, foot + 0.02, r, y1, t.wallColor);
      s.jitter(0).surface(SURFACE.timber);
      // Corbels and a molded band carry the brim.
      band(r + 0.02, y1 - 0.09, r + 0.02, y1 - 0.045, t.trim);
      band(r + 0.045, y1 - 0.045, r + 0.045, y1, t.trim);
      const courses = Math.max(4, Math.round(high / 0.12));
      for (let c = 0; c < courses; c++) {
        const v0 = c / courses;
        const v1 = (c + 1) / courses;
        const hex = vary(t.roofColor, rnd, 0.9);
        const [ya, yb] = [y1 + v0 * high, y1 + v1 * high];
        const lip = 0.02 * (1 - v0 * 0.6);
        s.surface(slate);
        for (let k = 0; k < sides; k++) {
          const n = out(k, brim / high + 0.25);
          const tint = vary(hex, rnd, 0.7);
          const [a, b] = [ring(hat(v0) + lip, ya, k), ring(hat(v0) + lip, ya, k + 1)];
          s.triN(a, b, ring(hat(v1), yb, k + 1), n, tint);
          if (c < courses - 1) s.triN(a, ring(hat(v1), yb, k + 1), ring(hat(v1), yb, k), n, tint);
          s.quad(
            ring(hat(v0), ya - 0.012, k),
            ring(hat(v0), ya - 0.012, k + 1),
            b,
            a,
            mixHex(tint, 0x2a2536, 0.3),
            out(k),
          );
        }
      }
      // The brim's shaded underside, then a gilded ball and a spike.
      s.surface(SURFACE.timber);
      for (let k = 0; k < sides; k++)
        s.quad(
          ring(r, y1 - 0.01, k),
          ring(r, y1 - 0.01, k + 1),
          ring(brim, y1 - 0.012, k + 1),
          ring(brim, y1 - 0.012, k),
          mixHex(t.trim, 0x1a1420, 0.5),
          [0, -1, 0],
        );
      s.surface(SURFACE.plain);
      s.cylinder(x, z, 0.012, 0.004, peak - 0.06, peak + 0.2, palette.metal, 5);
      s.blob(x, peak + 0.05, z, 0.03, 0.03, 0.03, 0xd9b04a, 0);
    },
    () => {
      s.surface(wallSurface(t.wall));
      for (let k = 0; k < sides; k += 2)
        s.quad(
          ring(r, 0, k),
          ring(r, 0, k + 2),
          ring(r, y1, k + 2),
          ring(r, y1, k),
          t.wallColor,
          out(k + 0.5),
        );
      s.surface(slate);
      for (let k = 0; k < sides; k += 2)
        s.tri(ring(brim, y1, k), ring(brim, y1, k + 2), [x, peak, z], t.roofColor, out(k + 0.5, 0.6));
      s.surface(SURFACE.plain);
    },
  );
  const flat = r * Math.cos(Math.PI / sides);
  for (const w of t.windows) {
    const f: Face = { dir: w.dir, plane: w.dir === 'z+' ? z + flat : w.dir === 'x+' ? x + flat : x - flat };
    windowPart(
      s,
      f,
      w.dir === 'z+' ? x : z,
      w.y,
      Math.min(0.11, r * 0.44),
      0.2,
      { frame: t.frame, shutter: null, box: false, flowers: [], panes: [1, 2], lean: true },
      rnd,
      t.lights,
    );
  }
}

// --- The chimney up the outside of a gable ----------------------------------------------------------

/** How far an outside stack stands out from its wall. */
export const STACK_OUT = 0.15;

/**
 * A chimney built up the outside of a wall: a broad hearth at the foot, a pair of sloped shoulders, and
 * the stack clear of the ridge. Returns where its smoke comes out.
 */
export function outsideStack(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y1: number,
  hex: number,
  rnd: () => number,
): V3 {
  const brick = ((hex >> 16) & 255) > ((hex >> 8) & 255) + 30;
  const surf = brick ? SURFACE.brick : SURFACE.stone;
  const wide = 0.19;
  const slim = 0.1;
  const shoulder = 0.56;
  const neck = 0.74;
  const mid = STACK_OUT / 2 - 0.03;
  const p = (uu: number, y: number, o: number): V3 => facePoint(f, uu, y, o);
  const across = (d: number): V3 => {
    const a = facePoint(f, d, 0, 0);
    const b = facePoint(f, 0, 0, 0);
    return [a[0] - b[0], 0, a[2] - b[2]];
  };
  s.levels(
    () => {
      s.surface(SURFACE.stone);
      faceBox(
        s,
        f,
        u - wide - 0.025,
        0,
        -0.02,
        u + wide + 0.025,
        0.12,
        STACK_OUT + 0.025,
        palette.foundation,
      );
      s.surface(surf);
      faceBox(s, f, u - wide, 0.12, -0.02, u + wide, shoulder, STACK_OUT, hex, true);
      // The shoulders: tiled slopes from the hearth in to the stack.
      const o1 = mid + slim;
      s.quad(
        p(u - wide, shoulder, STACK_OUT),
        p(u + wide, shoulder, STACK_OUT),
        p(u + slim, neck, o1),
        p(u - slim, neck, o1),
        hex,
        outwardOf(f),
      );
      for (const side of [-1, 1]) {
        s.quad(
          p(u + side * wide, shoulder, -0.02),
          p(u + side * wide, shoulder, STACK_OUT),
          p(u + side * slim, neck, o1),
          p(u + side * slim, neck, -0.02),
          vary(palette.stone, rnd, 0.8),
          [across(side)[0], 1, across(side)[2]],
        );
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(surf);
      faceBox(s, f, u - wide, 0, 0, u + wide, shoulder + 0.08, STACK_OUT, hex, true);
      s.surface(SURFACE.plain);
    },
  );
  const c = p(u, 0, mid);
  return chimneyPart(s, c[0], c[2], neck - 0.03, y1, hex);
}

// --- The timber gallery ------------------------------------------------------------------------------

/**
 * A timber gallery across an upper floor: a boarded walk on brackets, posts and a rail of cut
 * balusters, and a trough of flowers hung along the outside of it.
 */
export function gallery(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  out: number,
  trim: number,
  flowers: readonly number[],
  rnd: () => number,
): void {
  if (u1 - u0 < 0.5) return;
  const h = 0.17;
  const p = (u: number, yy: number, o: number): V3 => facePoint(f, u, yy, o);
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      faceBox(s, f, u0, y - 0.03, 0, u1, y, out, vary(palette.wood, rnd, 0.6), true);
      const posts = Math.max(2, Math.round((u1 - u0) / 0.55) + 1);
      for (let i = 0; i < posts; i++) {
        const u = u0 + 0.025 + ((u1 - u0 - 0.05) * i) / (posts - 1);
        beam(s, p(u, y - 0.17, 0.005), p(u, y - 0.03, out - 0.02), 0.016, trim);
        faceBox(s, f, u - 0.018, y, out - 0.036, u + 0.018, y + h + 0.02, out, trim);
      }
      faceBox(s, f, u0, y + h - 0.02, out - 0.03, u1, y + h + 0.005, out + 0.004, trim);
      const n = Math.max(3, Math.round((u1 - u0) / 0.062));
      for (let i = 0; i < n; i++) {
        const u = u0 + ((u1 - u0) * (i + 0.5)) / n;
        faceQuad(s, f, u - 0.017, y, u + 0.017, y + h - 0.02, out - 0.014, vary(trim, rnd, 1.4));
      }
      // The trough, and what spills out of it.
      const a = u0 + 0.05;
      const b = u1 - 0.05;
      faceBox(s, f, a, y + h * 0.42, out, b, y + h * 0.82, out + 0.055, vary(palette.wood, rnd, 1), true);
      const heads = Math.max(3, Math.round((b - a) / 0.085));
      for (let i = 0; i < heads; i++) {
        const u = a + ((b - a) * (i + 0.5)) / heads + (rnd() - 0.5) * 0.02;
        const leaf = p(u, y + h * (0.86 + 0.12 * rnd()), out + 0.03);
        const bloom = p(u + (rnd() - 0.5) * 0.03, y + h * (1.02 + 0.2 * rnd()), out + 0.042);
        const trail = p(u, y + h * 0.5, out + 0.058);
        s.surface(SURFACE.leaf);
        s.blob(leaf[0], leaf[1], leaf[2], 0.05, 0.04, 0.045, vary(palette.leaf, rnd, 0.9), 0);
        if (i % 2 === 0)
          s.blob(trail[0], trail[1], trail[2], 0.028, 0.05, 0.024, vary(palette.leaf, rnd, 1.2), 0);
        s.surface(SURFACE.flowers);
        const hex = flowers.length ? flowers[Math.floor(rnd() * flowers.length)]! : palette.flowerA;
        s.blob(bloom[0], bloom[1], bloom[2], 0.036, 0.03, 0.036, hex, 0);
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.timber);
      faceQuad(s, f, u0, y - 0.03, u1, y + h, out, trim);
      s.surface(SURFACE.plain);
    },
  );
  const a = p(u0, y - 0.24, 0);
  const b = p(u1, y - 0.02, out);
  s.occlude(a[0], a[1], a[2], b[0], b[1], b[2], 0.14, 0.12);
}

// --- Dormers -------------------------------------------------------------------------------------------

export interface Dormer {
  /** The roof slope's facing and the dormer's own front plane. */
  f: Face;
  u: number;
  /** Where its sill meets the slope. */
  y: number;
  /** How steeply the slope behind it climbs (tiles up a tile back). */
  fall: number;
  kind: DormerKind;
  wall: number;
  trim: number;
  frame: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
  rnd: () => number;
  lights?: V3[];
}

/** A dormer in the house's own roofing. Near only: far off the slope is plain. */
export function dormer(s: ShapeBuilder, d: Dormer): void {
  s.nearOnly(() => {
    if (d.kind === 'eyebrow') eyebrow(s, d);
    else if (d.kind === 'shed') shedDormer(s, d);
    else gableDormer(s, d);
  });
}

/** Cheeks and a front `w` wide and `h` high at the dormer's plane, running back into the slope. */
function dormerBox(s: ShapeBuilder, d: Dormer, w: number, h: number): void {
  const { f, u, y, fall, wall, trim } = d;
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  s.surface(SURFACE.plaster);
  faceQuad(s, f, u - w / 2, y - 0.03, u + w / 2, y + h, 0, wall);
  const deep = h / fall;
  const cheek = mixHex(wall, trim, 0.12);
  for (const side of [-1, 1]) {
    const c = u + side * (w / 2);
    const q = facePoint(f, u + side, 0, 0);
    const o = facePoint(f, u, 0, 0);
    s.tri(p(c, y - 0.03, 0), p(c, y + h, 0), p(c, y + h, -deep), cheek, [q[0] - o[0], 0, q[2] - o[2]]);
  }
  s.surface(SURFACE.timber);
  for (const side of [-1, 1])
    faceBox(
      s,
      f,
      u + side * (w / 2) - 0.02,
      y - 0.03,
      0,
      u + side * (w / 2) + 0.02,
      y + h,
      0.014,
      trim,
      true,
    );
  s.surface(SURFACE.plain);
}

function gableDormer(s: ShapeBuilder, d: Dormer): void {
  const w = 0.36;
  const h = 0.27;
  const { f, u, y } = d;
  dormerBox(s, d, w, h);
  windowPart(
    s,
    f,
    u,
    y + h * 0.5,
    0.19,
    0.19,
    { frame: d.frame, shutter: null, box: false, flowers: [] },
    d.rnd,
    d.lights,
  );
  const over = d.roofMaterial === 'thatch' ? 0.09 : 0.065;
  const eave = y + h - 0.03;
  const peak = eave + (w / 2 + over) * 1.05;
  // Back until the slope is higher than its ridge.
  const deep = (peak - y) / d.fall + 0.06;
  const alongX = f.dir[0] === 'x';
  const a = facePoint(f, u - w / 2 - over, 0, 0.05);
  const b = facePoint(f, u + w / 2 + over, 0, -deep);
  const spec: RoofSpec = {
    shape: 'gable',
    material: d.roofMaterial,
    x0: Math.min(a[0], b[0]),
    z0: Math.min(a[2], b[2]),
    x1: Math.max(a[0], b[0]),
    z1: Math.max(a[2], b[2]),
    y0: eave,
    y1: peak,
    color: d.roofColor,
    trim: d.trim,
    ridgeAlongX: alongX,
    rnd: d.rnd,
    sag: 0,
    bell: 0.02,
    flush: f.dir === 'z+' ? 'k' : f.dir === 'z-' ? 'f' : f.dir === 'x+' ? 'l' : 'r',
  };
  roofPart(s, spec);
  s.surface(SURFACE.plaster);
  s.tri(
    facePoint(f, u - w / 2, y + h, 0.002),
    facePoint(f, u + w / 2, y + h, 0.002),
    facePoint(f, u, peak - 0.09, 0.002),
    d.wall,
    outwardOf(f),
  );
  s.surface(SURFACE.plain);
}

/** One lifted slope over a wide, low window: the roof opens an eye without a gable of its own. */
function shedDormer(s: ShapeBuilder, d: Dormer): void {
  const w = 0.5;
  const h = 0.23;
  const { f, u, y } = d;
  dormerBox(s, d, w, h);
  windowPart(
    s,
    f,
    u,
    y + h * 0.48,
    0.34,
    0.15,
    { frame: d.frame, shutter: null, box: false, flowers: [], panes: [3, 1] },
    d.rnd,
    d.lights,
  );
  // The lid is flatter than the slope, so it runs back until the slope catches it up.
  const lid = d.fall * 0.34;
  const deep = (h + 0.05) / (d.fall - lid) + 0.03;
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const over = 0.06;
  const [a, b] = [u - w / 2 - over, u + w / 2 + over];
  const [ye, yb] = [y + h - 0.004 - lid * 0.09, y + h + 0.03 + lid * deep];
  const t = d.roofMaterial === 'thatch' ? 0.07 : 0.045;
  const n = outwardOf(f);
  const up: V3 = [n[0] * lid, 1, n[2] * lid];
  s.surface(ROOF_SURFACE[d.roofMaterial]);
  const rows = 3;
  for (let i = 0; i < rows; i++) {
    const [v0, v1] = [i / rows, (i + 1) / rows];
    const at = (uu: number, v: number, lift: number): V3 =>
      p(uu, ye + t + (yb - ye) * v + lift, 0.09 - (deep + 0.09) * v);
    const hex = vary(d.roofColor, d.rnd, 0.8);
    s.quad(at(a, v0, 0.018), at(b, v0, 0.018), at(b, v1, 0), at(a, v1, 0), hex, up);
    s.quad(at(a, v0, 0), at(b, v0, 0), at(b, v0, 0.018), at(a, v0, 0.018), mixHex(hex, 0x2a2536, 0.25), n);
  }
  s.surface(SURFACE.timber);
  s.quad(p(a, ye, 0.09), p(b, ye, 0.09), p(b, ye + t + 0.012, 0.09), p(a, ye + t + 0.012, 0.09), d.trim, n);
  for (const [uu, side] of [
    [a, -1],
    [b, 1],
  ] as const) {
    const q = facePoint(f, side, 0, 0);
    const o = facePoint(f, 0, 0, 0);
    s.quad(p(uu, ye, 0.09), p(uu, ye + t + 0.012, 0.09), p(uu, yb + t, -deep), p(uu, yb, -deep), d.trim, [
      q[0] - o[0],
      0,
      q[2] - o[2],
    ]);
  }
  s.surface(SURFACE.plain);
}

/** The thatch lifts over a window like an eyebrow: a swell in the slope, with no edge but its lip. */
function eyebrow(s: ShapeBuilder, d: Dormer): void {
  const w = 0.7;
  const h = 0.3;
  const { f, u, y, fall } = d;
  const n = 10;
  const thick = 0.085;
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  // The brow's height over the sill, 0 to 1 across: a long shoulder, a round crown.
  const brow = (t: number): number => {
    const k = Math.sin(Math.PI * t);
    return h * k * k * (1.35 - 0.35 * k);
  };
  const out = outwardOf(f);
  const uOf = (t: number): number => u - w / 2 + w * t;
  const hex = vary(d.roofColor, d.rnd, 0.5);
  const lip = mixHex(hex, 0xffffff, 0.1);
  // The wall under the brow, and a low window in it.
  s.surface(SURFACE.plaster);
  for (let i = 1; i < n - 1; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    s.quad(
      p(uOf(t0), y - 0.03, 0),
      p(uOf(t1), y - 0.03, 0),
      p(uOf(t1), y + brow(t1), 0),
      p(uOf(t0), y + brow(t0), 0),
      d.wall,
      out,
    );
  }
  windowPart(
    s,
    f,
    u,
    y + h * 0.42,
    0.26,
    0.15,
    { frame: d.frame, shutter: null, box: false, flowers: [], panes: [3, 1] },
    d.rnd,
    d.lights,
  );
  s.surface(SURFACE.thatch);
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [y0, y1] = [y + brow(t0), y + brow(t1)];
    const slopeUp = (y1 - y0) / (w / n);
    const across = facePoint(f, 1, 0, 0);
    const zero = facePoint(f, 0, 0, 0);
    const nor: V3 = [
      (across[0] - zero[0]) * -slopeUp + out[0] * 0.35,
      1,
      (across[2] - zero[2]) * -slopeUp + out[2] * 0.35,
    ];
    const l = Math.sqrt(nor[0] * nor[0] + 1 + nor[2] * nor[2]);
    const unit: V3 = [nor[0] / l, 1 / l, nor[2] / l];
    // From the brow's edge, a little lower at the front, back to where the slope meets it.
    const [f0, f1] = [p(uOf(t0), y0 + thick, 0.1), p(uOf(t1), y1 + thick, 0.1)];
    const back = (yy: number): number => -((yy - y + thick + 0.05) / fall) - 0.04;
    const [b0, b1] = [p(uOf(t0), y0 + thick + 0.05, back(y0)), p(uOf(t1), y1 + thick + 0.05, back(y1))];
    s.triN(f0, f1, b1, unit, lip, lip, hex);
    s.triN(f0, b1, b0, unit, lip, hex, hex);
    // The lip's round edge.
    const [g0, g1] = [p(uOf(t0), y0, 0.085), p(uOf(t1), y1, 0.085)];
    s.triN(g0, g1, f1, out, mixHex(hex, 0x3a2a1a, 0.2), mixHex(hex, 0x3a2a1a, 0.2), lip);
    s.triN(g0, f1, f0, out, mixHex(hex, 0x3a2a1a, 0.2), lip, lip);
  }
  s.surface(SURFACE.plain);
}
