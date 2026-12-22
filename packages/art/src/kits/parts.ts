// Modular building parts: walls in plaster, timber frame, stone, weatherboard, brick, logs or
// stucco; windows with shutters and flower boxes; doors (arched, plank, double barn, paneled);
// chimneys; porches; dormers; hanging signs and awnings. Faces are addressed in a local frame (u
// along the face, y up, o outward from the wall plane) so one part works on any of the four sides.
// A builder bound to an era (kits/era.ts) draws the same parts in that era's materials and
// proportions; in the Old Age nothing is bound and every part draws as it always did.
import { mixHex, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, cylZ } from '../shapes';
import { seamGlow, shutterGlow, spotHash } from '../homeCodes';
import { SURFACE } from '../surface';
import { flowerDrifts } from './blooms';
import { bindEra, eraSet, eraWall, eraWindow } from './era';

import type { KitBuildOptions } from './types';

/**
 * The builder every building kit draws with: the level from `opts.lod` (parts draw their far
 * versions at 'low'), the kit AO bake, and the building's era (`params.era`), which the parts read.
 */
export function kitBuilder(opts?: KitBuildOptions): ShapeBuilder {
  return bindEra(new ShapeBuilder(opts?.lod ?? 'high', 'kit'), opts);
}

export type FaceDir = 'z+' | 'z-' | 'x+' | 'x-';

export interface Face {
  dir: FaceDir;
  /** The wall plane coordinate (z for z faces, x for x faces). */
  plane: number;
}

export function facePoint(f: Face, u: number, y: number, o: number): V3 {
  switch (f.dir) {
    case 'z+':
      return [u, y, f.plane + o];
    case 'z-':
      return [u, y, f.plane - o];
    case 'x+':
      return [f.plane + o, y, u];
    case 'x-':
      return [f.plane - o, y, u];
  }
}

export function outwardOf(f: Face): V3 {
  switch (f.dir) {
    case 'z+':
      return [0, 0, 1];
    case 'z-':
      return [0, 0, -1];
    case 'x+':
      return [1, 0, 0];
    case 'x-':
      return [-1, 0, 0];
  }
}

/** Box face letters of the side of a box toward the wall it stands on, by face direction. */
const WALL_SIDE: Record<FaceDir, string> = { 'z+': 'k', 'z-': 'f', 'x+': 'l', 'x-': 'r' };

/**
 * An axis-aligned box given in face-local coordinates. `flush` leaves out the side against
 * the wall and the bottom (stones, quoins and boards proud of a wall, which nobody sees from there).
 */
export function faceBox(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  o0: number,
  u1: number,
  y1: number,
  o1: number,
  hex: number,
  flush = false,
): void {
  const a = facePoint(f, u0, y0, o0);
  const b = facePoint(f, u1, y1, o1);
  s.box(
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.min(a[2], b[2]),
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
    Math.max(a[2], b[2]),
    hex,
    flush ? WALL_SIDE[f.dir] + 'b' : '',
  );
}

/** A quad lying in a face plane (offset o), facing out. */
export function faceQuad(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  o: number,
  hex: number,
): void {
  s.quad(
    facePoint(f, u0, y0, o),
    facePoint(f, u1, y0, o),
    facePoint(f, u1, y1, o),
    facePoint(f, u0, y1, o),
    hex,
    outwardOf(f),
  );
}

/** The four faces of an outline, with each face's u range. */
export function facesOf(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): { f: Face; u0: number; u1: number }[] {
  return [
    { f: { dir: 'z+', plane: z1 }, u0: x0, u1: x1 },
    { f: { dir: 'z-', plane: z0 }, u0: x0, u1: x1 },
    { f: { dir: 'x+', plane: x1 }, u0: z0, u1: z1 },
    { f: { dir: 'x-', plane: x0 }, u0: z0, u1: z1 },
  ];
}

// --- Walls -----------------------------------------------------------------------------------------

export type WallMaterial = 'plaster' | 'timber' | 'stone' | 'weatherboard' | 'brick' | 'log' | 'stucco';

export interface WallSpec {
  material: WallMaterial;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  /** Plaster, board or stone color. */
  color: number;
  /** Timber framing and trim. */
  trim: number;
  rnd: () => number;
  /** Heights of floor beams (timber and plaster walls). */
  beams?: number[];
  /** Low detail: no studs, stones or boards. */
  plain?: boolean;
  /** Faces left out (box skip letters, 'l' and 'r' for party walls). */
  skip?: string;
  /**
   * A party wall shows above the neighbor's eaves (a taller house stepping up): the height on
   * each skipped side from which its face is drawn after all.
   */
  partyFrom?: { l?: number; r?: number };
  /** Another floor (and its sill beam) stands on these walls, hiding their wall plate. */
  capped?: boolean;
}

/** How far cladding stands proud of the wall plane: windows and doors sit on top of it. */
export function claddingDepth(m: WallMaterial): number {
  return m === 'log' ? 0.05 : m === 'weatherboard' ? 0.02 : m === 'stone' ? 0.015 : 0.012;
}

/** The surface a wall material is drawn in (V1A's material lays its pattern on it). */
export function wallSurface(m: WallMaterial): number {
  switch (m) {
    case 'brick':
      return SURFACE.brick;
    case 'stone':
      return SURFACE.stone;
    case 'weatherboard':
    case 'log':
      return SURFACE.timber;
    case 'stucco':
      return SURFACE.stucco;
    default:
      return SURFACE.plaster;
  }
}

/** How much each wall face's color varies, hashed from where it is (both levels alike). */
export const WALL_JITTER = 0.03;

export function wallsOf(s: ShapeBuilder, w: WallSpec): void {
  // A structural part: it draws its far version even inside a kit's decoration.
  s.essential(() => wallsBody(s, w));
}

function wallsBody(s: ShapeBuilder, spec: WallSpec): void {
  // The era builds the wall in its own material (brick or stucco where a frame and limewash were).
  const set = eraSet(s);
  const w = set ? { ...spec, ...eraWall(set, spec.material, spec.color) } : spec;
  const { x0, z0, x1, z1, y0, y1, rnd } = w;
  const core = w.material === 'log' ? vary(palette.darkWood, rnd, 0.5) : w.color;
  // The wall body in its surface, never its bottom; at the far level never its top either (a
  // roof or the floor above covers it). `skip` leaves out party walls.
  const skip = (w.skip ?? '') + 'b' + (s.low ? 't' : '');
  s.surface(wallSurface(w.material)).jitter(WALL_JITTER);
  s.box(x0, y0, z0, x1, y1, z1, w.material === 'log' && s.low ? w.color : core, skip);
  for (const side of ['l', 'r'] as const) {
    const from = w.partyFrom?.[side];
    if (from === undefined || from >= y1 - 0.01) continue;
    const ya = Math.max(y0, from);
    faceQuad(s, { dir: side === 'l' ? 'x-' : 'x+', plane: side === 'l' ? x0 : x1 }, z0, ya, z1, y1, 0, core);
  }
  s.jitter(0).surface(SURFACE.timber);
  s.levels(
    () => {
      if (w.plain) {
        if (w.material === 'timber' || w.material === 'plaster') cornerPosts(s, w);
        return;
      }
      switch (w.material) {
        case 'plaster':
          cornerPosts(s, w);
          for (const y of w.beams ?? []) ringBox(s, w, 0.03, y - 0.03, y + 0.03, w.trim);
          break;
        case 'timber':
          cornerPosts(s, w);
          for (const y of w.beams ?? []) ringBox(s, w, 0.03, y - 0.03, y + 0.03, w.trim);
          timberFrame(s, w);
          break;
        case 'stone':
          s.surface(SURFACE.stone);
          stones(s, w);
          break;
        case 'brick':
          s.surface(SURFACE.stone);
          ringBox(s, w, 0.01, y0, y0 + 0.08, palette.foundation);
          // A terrace runs its brick to the corner; quoins are the Old Age's (and a stone front's).
          if (!set) quoins(s, w, palette.stone);
          ringBox(s, w, 0.015, y1 - 0.05, y1, set?.stone ?? palette.stone);
          break;
        case 'stucco':
          // A plinth a little proud and a shade deeper, and a molded band under the floor above.
          s.surface(SURFACE.stucco);
          ringBox(s, w, 0.012, y0, y0 + 0.1, mixHex(w.color, 0x6a6258, 0.16));
          ringBox(s, w, 0.018, y1 - 0.045, y1, mixHex(w.color, 0xffffff, 0.35));
          break;
        case 'weatherboard':
          boards(s, w);
          break;
        case 'log':
          logs(s, w);
          break;
      }
    },
    () => farTrim(s, w),
  );
  s.surface(SURFACE.plain);
}

/**
 * The far level's trim as flat strips on the wall faces: timber framing keeps its corner posts,
 * plates and floor beams (the black and white reads from across the valley), plaster its corner
 * posts and wall plate, brick and stone their coping band.
 */
function farTrim(s: ShapeBuilder, w: WallSpec): void {
  const { x0, z0, x1, z1, y0, y1 } = w;
  const m = w.material;
  if (m === 'log' || m === 'weatherboard') return;
  const o = claddingDepth(m) * 0.6 + 0.004;
  const skip = w.skip ?? '';
  const faces = facesOf(x0, z0, x1, z1).filter(({ f }) => !skip.includes(FACE_LETTER[f.dir]));
  const strip = (f: Face, u0: number, ya: number, u1: number, yb: number, hex: number): void =>
    faceQuad(s, f, u0, ya, u1, yb, o, hex);
  if (m === 'stone' || m === 'brick') {
    s.surface(SURFACE.stone);
    for (const { f, u0, u1 } of faces) strip(f, u0, y1 - 0.05, u1, y1, eraSet(s)?.stone ?? palette.stone);
    return;
  }
  if (m === 'stucco') {
    s.surface(SURFACE.stucco);
    for (const { f, u0, u1 } of faces) strip(f, u0, y1 - 0.045, u1, y1, mixHex(w.color, 0xffffff, 0.35));
    return;
  }
  s.surface(SURFACE.timber);
  for (const { f, u0, u1 } of faces) {
    if (!w.capped) strip(f, u0, y1 - 0.055, u1, y1, w.trim);
    if (m === 'timber') for (const y of w.beams ?? []) strip(f, u0, y - 0.03, u1, y + 0.03, w.trim);
    // The corner posts, half on each face (none against a neighbor's wall).
    for (const [u, into] of [
      [u0, 1],
      [u1, -1],
    ] as const) {
      const [x, , z] = facePoint(f, u, 0, 0);
      if (!partyCorner(w, x, z))
        strip(f, Math.min(u, u + into * 0.055), y0, Math.max(u, u + into * 0.055), y1, w.trim);
    }
  }
}

/** Box face letters (`ShapeBuilder.box` skip) for each face direction. */
export const FACE_LETTER: Record<FaceDir, string> = { 'z+': 'f', 'z-': 'k', 'x+': 'r', 'x-': 'l' };

/**
 * The wall outline grown by `d`, except on party walls (`skip`), which stay flush so nothing
 * pokes into the neighbor's house; and a box through it that leaves those faces out.
 */
function ringBox(s: ShapeBuilder, w: WallSpec, d: number, ya: number, yb: number, hex: number): void {
  const k = w.skip ?? '';
  s.box(
    w.x0 - (k.includes('l') ? 0 : d),
    ya,
    w.z0 - (k.includes('k') ? 0 : d),
    w.x1 + (k.includes('r') ? 0 : d),
    yb,
    w.z1 + (k.includes('f') ? 0 : d),
    hex,
    k,
  );
}

/** The faces of a wall that show (party walls left out). */
function wallFaces(w: WallSpec): { f: Face; u0: number; u1: number }[] {
  const k = w.skip ?? '';
  return facesOf(w.x0, w.z0, w.x1, w.z1).filter(({ f }) => !k.includes(FACE_LETTER[f.dir]));
}

/** True when a corner at (x, z) of the outline stands on a party wall. */
function partyCorner(w: WallSpec, x: number, z: number): boolean {
  const k = w.skip ?? '';
  return (
    (k.includes('l') && x === w.x0) ||
    (k.includes('r') && x === w.x1) ||
    (k.includes('f') && z === w.z1) ||
    (k.includes('k') && z === w.z0)
  );
}

function cornerPosts(s: ShapeBuilder, w: WallSpec): void {
  const { x0, z0, x1, z1, y0, y1 } = w;
  const p = 0.045;
  for (const [x, z] of [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as const) {
    if (partyCorner(w, x, z)) continue;
    s.box(x - p, y0, z - p, x + p, y1, z + p, w.trim);
  }
  ringBox(s, w, 0.035, y1 - 0.055, y1, w.trim);
  ringBox(s, w, 0.03, y0, y0 + 0.05, w.trim);
}

// --- Braces wait for the openings ---------------------------------------------------------------

/** An opening in a wall face (a window, a door, a shopfront), in the face's (u, y) frame. */
export interface Opening {
  f: Face;
  u0: number;
  y0: number;
  u1: number;
  y1: number;
}

/** A timber brace on a wall face, from (ua, ya) to (ub, yb). */
export interface Brace {
  f: Face;
  ua: number;
  ya: number;
  ub: number;
  yb: number;
  hex: number;
}

interface FrameHold {
  braces: Brace[];
  openings: Opening[];
}

/** Builders whose kit holds its timber braces until its windows and doors are drawn. */
const HOLDS = new WeakMap<ShapeBuilder, FrameHold>();

/** A test probe: the braces drawn and every opening noted, per `probeFrames`. */
let probe: { braces: Brace[]; openings: Opening[] } | null = null;

/** Records every brace drawn and every opening noted on a held builder (tests); null stops. */
export function probeFrames(on: boolean): { braces: Brace[]; openings: Opening[] } | null {
  probe = on ? { braces: [], openings: [] } : null;
  return probe;
}

/** Braces keep this far (tiles) off an opening's edge. */
const BRACE_CLEAR = 0.03;

/** True when the brace's line passes through the opening (with `pad` clearance). */
export function braceCrosses(b: Brace, o: Opening, pad = 0): boolean {
  if (b.f.dir !== o.f.dir || Math.abs(b.f.plane - o.f.plane) > 0.06) return false;
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = b.ua + (b.ub - b.ua) * t;
    const y = b.ya + (b.yb - b.ya) * t;
    if (u > o.u0 - pad && u < o.u1 + pad && y > o.y0 - pad && y < o.y1 + pad) return true;
  }
  return false;
}

/**
 * A kit with timber walls calls this first: its braces are then drawn by `releaseFrames`,
 * after the windows and doors, and leave out any brace that would cross one.
 */
export function holdFrames(s: ShapeBuilder): void {
  HOLDS.set(s, { braces: [], openings: [] });
}

/** Notes an opening on a held builder, so no brace crosses it. */
export function noteOpening(s: ShapeBuilder, f: Face, u0: number, y0: number, u1: number, y1: number): void {
  const o = { f, u0, y0, u1, y1 };
  HOLDS.get(s)?.openings.push(o);
  probe?.openings.push(o);
}

/** Draws the held braces that clear every noted opening, then lets go of the hold. */
export function releaseFrames(s: ShapeBuilder): void {
  const hold = HOLDS.get(s);
  if (!hold) return;
  HOLDS.delete(s);
  s.nearOnly(() => {
    s.surface(SURFACE.timber);
    for (const b of hold.braces) {
      if (hold.openings.some((o) => braceCrosses(b, o, BRACE_CLEAR))) continue;
      probe?.braces.push(b);
      beam(s, facePoint(b.f, b.ua, b.ya, 0.016), facePoint(b.f, b.ub, b.yb, 0.016), 0.016, b.hex);
    }
    s.surface(SURFACE.plain);
  });
}

/** A floor's height, in tiles: a taller stretch of wall braces floor by floor. */
const BRACE_FLOOR = 0.72;

/** Studs and diagonal braces on every face, between the floor beams. */
function timberFrame(s: ShapeBuilder, w: WallSpec): void {
  const levels = [w.y0, ...(w.beams ?? []), w.y1];
  // A wall of several added floors braces floor by floor, not corner to corner.
  for (let i = levels.length - 2; i >= 0; i--) {
    const a = levels[i]!;
    const h = levels[i + 1]! - a;
    const n = h > 1.0 ? Math.round(h / BRACE_FLOOR) : 1;
    for (let k = n - 1; k >= 1; k--) levels.splice(i + 1, 0, a + (h * k) / n);
  }
  const hold = HOLDS.get(s);
  for (const { f, u0, u1 } of wallFaces(w)) {
    const len = u1 - u0;
    const bays = Math.max(1, Math.round(len / 0.5));
    for (let l = 0; l < levels.length - 1; l++) {
      const ya = levels[l]! + 0.04;
      const yb = levels[l + 1]! - 0.04;
      for (let b = 1; b < bays; b++) {
        const u = u0 + (len * b) / bays;
        faceBox(s, f, u - 0.022, ya, 0, u + 0.022, yb, 0.012, w.trim);
      }
      // Braces in the end bays, leaning in toward the middle.
      const bw = len / bays;
      if (bw > 0.25) {
        const k = 0.016;
        const braces: Brace[] = [
          { f, ua: u0 + 0.04, ya, ub: u0 + bw * 0.85, yb, hex: w.trim },
          { f, ua: u1 - 0.04, ya, ub: u1 - bw * 0.85, yb, hex: w.trim },
        ];
        for (const b of braces) {
          if (hold) hold.braces.push(b);
          else beam(s, facePoint(f, b.ua, b.ya, k), facePoint(f, b.ub, b.yb, k), 0.016, w.trim);
        }
      }
    }
  }
}

function quoins(s: ShapeBuilder, w: WallSpec, hex: number): void {
  const { x0, z0, x1, z1, y0, y1, rnd } = w;
  const h = 0.12;
  let k = 0;
  for (let y = y0 + 0.06; y + h <= y1 + 0.001; y += h, k++) {
    for (const [x, z, sx, sz] of [
      [x0, z0, 1, 1],
      [x1, z0, -1, 1],
      [x1, z1, -1, -1],
      [x0, z1, 1, -1],
    ] as const) {
      const lx = k % 2 ? 0.16 : 0.09;
      const lz = k % 2 ? 0.09 : 0.16;
      const c = vary(hex, rnd, 1.2);
      if (partyCorner(w, x, z)) continue;
      s.box(
        Math.min(x, x + sx * lx) - 0.012,
        y,
        Math.min(z, z + sz * 0.012) - 0.012,
        Math.max(x, x + sx * lx) + 0.012,
        y + h - 0.012,
        Math.max(z, z + sz * 0.012) + 0.012,
        c,
        // The side inside the wall and the bottom never show.
        (sz > 0 ? 'f' : 'k') + 'b',
      );
      s.box(
        Math.min(x, x + sx * 0.012) - 0.012,
        y,
        Math.min(z, z + sz * lz) - 0.012,
        Math.max(x, x + sx * 0.012) + 0.012,
        y + h - 0.012,
        Math.max(z, z + sz * lz) + 0.012,
        c,
        (sx > 0 ? 'r' : 'l') + 'b',
      );
    }
  }
}

/** Rubble stone: quoins at the corners and a scatter of proud, varied stones on each face. */
function stones(s: ShapeBuilder, w: WallSpec): void {
  quoins(s, w, vary(palette.stone, w.rnd, 0.6));
  for (const { f, u0, u1 } of facesOf(w.x0, w.z0, w.x1, w.z1)) {
    const len = u1 - u0;
    const n = Math.round(len * 5);
    const hidden = (w.skip ?? '').includes(FACE_LETTER[f.dir]);
    for (let i = 0; i < n; i++) {
      const u = u0 + 0.12 + w.rnd() * (len - 0.24);
      const y = w.y0 + 0.06 + w.rnd() * (w.y1 - w.y0 - 0.14);
      const sw = 0.07 + w.rnd() * 0.07;
      const sh = 0.045 + w.rnd() * 0.04;
      const c = vary(w.color, w.rnd, 2);
      if (!hidden) faceBox(s, f, u - sw / 2, y, 0, u + sw / 2, y + sh, 0.014, c, true);
    }
  }
  ringBox(s, w, 0.02, w.y0, w.y0 + 0.06, vary(palette.foundation, w.rnd, 0.5));
}

/** Horizontal clapboards: each board slightly kicked out at its foot, with corner boards. */
function boards(s: ShapeBuilder, w: WallSpec): void {
  const n = Math.max(3, Math.round((w.y1 - w.y0) / 0.09));
  const step = (w.y1 - w.y0) / n;
  for (const { f, u0, u1 } of facesOf(w.x0, w.z0, w.x1, w.z1)) {
    const out = outwardOf(f);
    const hidden = (w.skip ?? '').includes(FACE_LETTER[f.dir]);
    for (let i = 0; i < n; i++) {
      const ya = w.y0 + i * step;
      const yb = ya + step;
      const hex = vary(w.color, w.rnd, 0.35);
      if (hidden) {
        vary(hex, w.rnd, 0.4);
        continue;
      }
      s.quad(
        facePoint(f, u0, ya, 0.02),
        facePoint(f, u1, ya, 0.02),
        facePoint(f, u1, yb, 0.004),
        facePoint(f, u0, yb, 0.004),
        hex,
        [out[0], 0.25, out[2]],
      );
      s.quad(
        facePoint(f, u0, ya, 0),
        facePoint(f, u1, ya, 0),
        facePoint(f, u1, ya, 0.02),
        facePoint(f, u0, ya, 0.02),
        vary(hex, w.rnd, 0.4),
        [out[0], -1, out[2]],
      );
    }
    if (hidden) continue;
    faceBox(s, f, u0 - 0.02, w.y0, 0, u0 + 0.05, w.y1, 0.03, w.trim);
    faceBox(s, f, u1 - 0.05, w.y0, 0, u1 + 0.02, w.y1, 0.03, w.trim);
  }
  ringBox(s, w, 0.03, w.y1 - 0.05, w.y1, w.trim);
}

/** Log cabin walls: stacked logs whose ends cross and stick out at the corners. */
function logs(s: ShapeBuilder, w: WallSpec): void {
  const r = 0.055;
  const n = Math.max(3, Math.floor((w.y1 - w.y0) / (r * 1.8)));
  const step = (w.y1 - w.y0) / n;
  const stick = 0.09;
  for (let i = 0; i < n; i++) {
    const y = w.y0 + step * (i + 0.5);
    const along = i % 2 === 0;
    const hex = vary(palette.wood, w.rnd, 0.8);
    const end = vary(0xc9a26e, w.rnd, 0.6);
    if (along) {
      for (const z of [w.z0, w.z1]) cylX(s, w.x0 - stick, w.x1 + stick, y, z, r, hex, 6, end);
    } else {
      for (const x of [w.x0, w.x1]) cylZ(s, w.z0 - stick, w.z1 + stick, x, y, r, hex, 6, end);
    }
  }
}

// --- Openings ---------------------------------------------------------------------------------------

export interface WindowStyle {
  frame: number;
  shutter: number | null;
  box: boolean;
  flowers: readonly number[];
  /** Arched top (round-headed), for halls and mills. */
  arch?: boolean;
  /** A lintel over the window in this color (stone or brick styles), none when absent. */
  lintel?: number;
  /** The sill's color (the frame's when absent). */
  sill?: number;
  /** Panes per row and rows (muntins between them), 2 by 2 when absent. */
  panes?: [number, number];
  /** At the far level draw only the lit glass (no shutters, frame or box): a window too small to read. */
  lean?: boolean;
  /**
   * A sash window: two lights, one over the other, with a meeting rail between them. Set (true or
   * false) it also says the style is already drawn for its era, so the era leaves it as it is.
   */
  sash?: boolean;
}

/** A window's lintel and sill color for a wall material (stone dressings on brick and stone). */
export function dressingsOf(m: WallMaterial, frame: number): { lintel?: number; sill: number } {
  if (m === 'brick') return { lintel: palette.stone, sill: palette.stone };
  if (m === 'stone') return { lintel: vary(palette.stone, () => 0.7, 1), sill: palette.stone };
  return { sill: frame };
}

/**
 * A window centered at (u, y) on a face. Near: a frame with a reveal, a glowing pane, muntins, a
 * sill, a lintel where the style has one, ledged shutters and a flower box. Far: the frame,
 * pane, shutters and box as flat quads, the pane still glowing at night.
 */
export function windowPart(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  w: number,
  h: number,
  style: WindowStyle,
  rnd: () => number,
  lights?: V3[],
  o = 0,
): void {
  const set = eraSet(s);
  if (set) ({ style, w, h } = eraWindow(set, style, w, h));
  const fw = 0.035;
  noteOpening(
    s,
    f,
    u - w / 2 - fw - (style.shutter !== null ? w * 0.42 : 0),
    y - h / 2 - fw - (style.box ? 0.17 : 0.05),
    u + w / 2 + fw + (style.shutter !== null ? w * 0.42 : 0),
    y + h / 2 + fw + (style.arch ? w / 2 + fw : 0.07),
  );
  s.levels(
    () => windowNear(s, f, u, y, w, h, style, rnd, o),
    () => {
      if (style.lean) {
        faceQuad(
          s,
          f,
          u - w / 2 - fw,
          y - h / 2 - fw,
          u + w / 2 + fw,
          y + h / 2 + fw,
          o + 0.018,
          style.frame,
        );
        s.glow(1).surface(SURFACE.glass);
        faceQuad(s, f, u - w / 2, y - h / 2, u + w / 2, y + h / 2, o + 0.026, palette.windowDay);
        s.glow(0).surface(SURFACE.plain);
        return;
      }
      // Layered quads, far enough apart not to fight in depth: the shutters as one board behind the
      // frame, the frame, the glass; the flower box in front.
      if (style.shutter !== null) {
        s.surface(SURFACE.timber);
        const sw = w * 0.42 + fw;
        faceQuad(s, f, u - w / 2 - sw, y - h / 2, u + w / 2 + sw, y + h / 2, o + 0.01, style.shutter);
      }
      // The pale frame is what makes a window of a dark square, however small it is drawn.
      s.surface(SURFACE.plain);
      faceQuad(s, f, u - w / 2 - fw, y - h / 2 - fw, u + w / 2 + fw, y + h / 2 + fw, o + 0.018, style.frame);
      // The glass sits exactly where the near level's does: the night glow picks lit windows by
      // where their panes are, so the same windows stay lit across a swap.
      s.glow(1).surface(SURFACE.glass);
      faceQuad(s, f, u - w / 2, y - h / 2, u + w / 2, y + h / 2, o + 0.026, palette.windowDay);
      s.glow(0);
      if (style.box) {
        s.surface(SURFACE.flowers);
        const by = y - h / 2 - 0.05;
        faceQuad(s, f, u - w / 2 - 0.02, by - 0.07, u + w / 2 + 0.02, by + 0.04, o + 0.08, palette.leaf);
        // A chosen bloom color shows from afar as a band of it along the top of the box.
        if (style.flowers.length === 1)
          faceQuad(s, f, u - w / 2, by + 0.0, u + w / 2, by + 0.045, o + 0.086, style.flowers[0]!);
      }
      s.surface(SURFACE.plain);
    },
  );
  lights?.push(facePoint(f, u, y, o + 0.05));
}

/** A window's place in the dusk (0 to 1), from where it is on its wall: the same every build. */
function windowPhase(f: Face, u: number, y: number): number {
  return spotHash(u, y, f.plane + FACE_DIRS.indexOf(f.dir) * 17.3);
}

const FACE_DIRS: readonly FaceDir[] = ['x+', 'x-', 'z+', 'z-'];

/** The seam round shut leaves by day: the dark of the gap (it glows warm at night). */
const SEAM = 0x4a3524;

/**
 * A window's shutters swung shut over it: two leaves meeting in the middle, each with half a
 * diamond cut at the inner edge, so a lit room shows through the diamond and down the seam between
 * them. From `a` to `b` across and `bot` to `top` up, flat in front of the frame: seven triangles a
 * leaf, so a shuttered street stays within its budget.
 */
function shutLeaves(
  s: ShapeBuilder,
  f: Face,
  a: number,
  b: number,
  bot: number,
  top: number,
  o: number,
  hex: number,
  rails: readonly number[],
): void {
  const m = (a + b) / 2;
  const seam = 0.005;
  const h = top - bot;
  // The diamond: in the upper third, a fifth of the window high.
  const yc = top - h * 0.3;
  const hh = Math.min(0.035, h * 0.11);
  const hw = Math.min(0.022, (b - a) * 0.09);
  const z = o + 0.04;
  const out = outwardOf(f);
  for (const side of [-1, 1] as const) {
    const inner = m + side * seam;
    const outer = side < 0 ? a : b;
    const lo = Math.min(inner, outer);
    const hi = Math.max(inner, outer);
    // Each leaf a shade off the other, as the open ones' ledges are, so the seam reads.
    const leaf = rails[side < 0 ? 0 : 1] === undefined ? hex : mixHex(hex, rails[side < 0 ? 0 : 1]!, 0.35);
    faceQuad(s, f, lo, bot, hi, yc - hh, z, leaf);
    faceQuad(s, f, lo, yc + hh, hi, top, z, leaf);
    const tip = inner + side * hw;
    const p = (uu: number, yy: number): V3 => facePoint(f, uu, yy, z);
    const tris: [V3, V3, V3][] = [
      [p(outer, yc - hh), p(inner, yc - hh), p(tip, yc)],
      [p(tip, yc), p(inner, yc + hh), p(outer, yc + hh)],
      [p(outer, yc - hh), p(tip, yc), p(outer, yc + hh)],
    ];
    for (const [t0, t1, t2] of tris) s.tri(t0, t1, t2, leaf, out);
  }
}

function windowNear(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  w: number,
  h: number,
  style: WindowStyle,
  rnd: () => number,
  o: number,
): void {
  const fw = 0.035;
  const top = y + h / 2;
  const bot = y - h / 2;
  s.surface(SURFACE.plain);
  // The frame stands proud of the wall; the pane sits back in it, so the frame casts a reveal.
  faceBox(
    s,
    f,
    u - w / 2 - fw,
    bot - fw,
    o,
    u + w / 2 + fw,
    top + fw,
    o + 0.024,
    style.frame,
    style.sash === true,
  );
  s.glow(1).surface(SURFACE.glass);
  faceQuad(s, f, u - w / 2, bot, u + w / 2, top, o + 0.026, palette.windowDay);
  if (style.arch) {
    const seg = 4;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI;
      const a1 = ((i + 1) / seg) * Math.PI;
      const r = w / 2;
      s.tri(
        facePoint(f, u, top, o + 0.026),
        facePoint(f, u + Math.cos(a0) * r, top + Math.sin(a0) * r, o + 0.026),
        facePoint(f, u + Math.cos(a1) * r, top + Math.sin(a1) * r, o + 0.026),
        palette.windowDay,
        outwardOf(f),
      );
    }
  }
  s.glow(0).surface(SURFACE.plain);
  if (style.arch)
    faceBox(
      s,
      f,
      u - w / 2 - fw,
      top + w / 2 - 0.01,
      o,
      u + w / 2 + fw,
      top + w / 2 + fw,
      o + 0.024,
      style.frame,
    );
  // Muntins: glazing bars between the panes, as thin strips over the glass.
  const [cols, rows] = style.panes ?? [2, 2];
  for (let i = 1; i < cols; i++) {
    const mu = u - w / 2 + (w * i) / cols;
    faceQuad(s, f, mu - 0.009, bot, mu + 0.009, top, o + 0.03, style.frame);
  }
  for (let j = 1; j < rows; j++) {
    const my = bot + (h * j) / rows;
    // A sash's meeting rail, where the two lights overlap, is the thick bar across its middle.
    const half = style.sash && j * 2 === rows ? 0.016 : 0.009;
    faceQuad(s, f, u - w / 2, my - half, u + w / 2, my + half, o + 0.031, style.frame);
  }
  // Sill and lintel. A sash has one of each on every window of a tall front, so its two leave out
  // the faces nobody sees (against the wall, and underneath).
  const lean = style.sash === true;
  s.surface(style.lintel !== undefined || style.sill !== undefined ? SURFACE.stone : SURFACE.plain);
  faceBox(
    s,
    f,
    u - w / 2 - 0.055,
    bot - fw - 0.04,
    o,
    u + w / 2 + 0.055,
    bot - fw + 0.004,
    o + 0.065,
    style.sill ?? style.frame,
    lean,
  );
  if (style.lintel !== undefined && !style.arch) {
    s.surface(SURFACE.stone);
    faceBox(
      s,
      f,
      u - w / 2 - 0.05,
      top + fw,
      o,
      u + w / 2 + 0.05,
      top + fw + 0.06,
      o + 0.03,
      style.lintel,
      lean,
    );
  }
  if (style.shutter !== null) {
    s.surface(SURFACE.timber);
    const sw = w * 0.42;
    // The leaves are drawn open and shut; the world material shows one or the other by the
    // hour (render/homes.ts), at this window's own phase, so a street closes up a window at a time.
    const phase = windowPhase(f, u, y);
    const rails: number[] = [];
    s.glow(shutterGlow(false, phase));
    for (const [a, b] of [
      [u - w / 2 - fw - sw, u - w / 2 - fw - 0.004],
      [u + w / 2 + fw + 0.004, u + w / 2 + fw + sw],
    ] as const) {
      faceBox(s, f, a, bot, o + 0.005, b, top, o + 0.026, style.shutter);
      // Ledges: two darker rails read as a ledged and braced shutter.
      const rail = vary(style.shutter, rnd, 2);
      rails.push(rail);
      for (const ry of [bot + h * 0.2, top - h * 0.2])
        faceQuad(s, f, a, ry - 0.012, b, ry + 0.012, o + 0.028, rail);
    }
    // A seam of light round the shut leaves, warm at night while a room is up behind them.
    s.glow(seamGlow(phase));
    faceQuad(s, f, u - w / 2 - fw - 0.006, bot - 0.01, u + w / 2 + fw + 0.006, top + 0.01, o + 0.036, SEAM);
    s.glow(shutterGlow(true, phase));
    shutLeaves(s, f, u - w / 2 - fw, u + w / 2 + fw, bot - 0.004, top + 0.004, o, style.shutter, rails);
    s.glow(0);
  }
  if (style.box) {
    s.surface(SURFACE.timber);
    const by = bot - fw - 0.04;
    faceBox(s, f, u - w / 2 - 0.02, by - 0.07, o + 0.02, u + w / 2 + 0.02, by, o + 0.1, palette.wood);
    // What grows in it: two drifts, or one color where the player chose it, spilling over the front.
    const roll = spotHash(u * 3.1, y * 5.3, f.plane);
    const pick = (k: number): number =>
      style.flowers.length
        ? style.flowers[Math.floor((roll * 7.13 + k * 0.37) * style.flowers.length) % style.flowers.length]!
        : palette.flowerA;
    const n = Math.max(2, Math.round(w / 0.1));
    const drifts = Array.from({ length: n }, (_, i) => {
      const p = facePoint(f, u - w / 2 + (w * (i + 0.5)) / n, 0, o + 0.066);
      return {
        x: p[0],
        z: p[2],
        r: 0.058,
        h: 0.085 + 0.02 * ((i + (roll > 0.5 ? 1 : 0)) % 2),
        hex: pick(i % 2),
      };
    });
    flowerDrifts(s, drifts, Math.floor(roll * 1e5), {
      y: by - 0.02,
      leaves: 11,
      petals: 13,
      blooms: 1,
      far: false,
    });
  }
  s.surface(SURFACE.plain);
}

export type DoorKind = 'arched' | 'plank' | 'double' | 'dutch' | 'panel';

/** What dresses a door beyond its leaf: a fanlight over it, a hood on brackets. */
export interface DoorExtras {
  /** A half-round glazed fanlight over the door (brick and stucco styles). */
  fanlight?: boolean;
  /** A flat hood on two brackets over the door, in this color (timber styles). */
  hood?: number;
}

/**
 * A door: arched plank door with a step, a square plank door, a dutch door or barn doors. The
 * far level is the frame and the leaf as flat quads (and the fanlight's glass, lit at night).
 */
export function doorPart(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  hex: number,
  frame: number,
  kind: DoorKind = 'arched',
  o = 0,
  extras: DoorExtras = {},
): void {
  // The Age of Steam hangs a paneled door in a painted case under a fanlight where a plank or a
  // stable door was; barn doors and arched doors keep their shape.
  const set = eraSet(s);
  if (set && (kind === 'plank' || kind === 'dutch' || kind === 'panel')) {
    kind = 'panel';
    frame = set.paint;
    extras = { fanlight: true };
  }
  const r = w / 2;
  noteOpening(s, f, u - r - 0.12, 0, u + r + 0.12, h + 0.32);
  s.levels(
    () => {
      doorNear(s, f, u, w, h, hex, frame, kind, o);
      if (extras.fanlight) {
        const fy = h + 0.04;
        const fr = r + 0.02;
        s.surface(SURFACE.plain);
        faceBox(s, f, u - fr - 0.03, fy - 0.01, o, u + fr + 0.03, fy + 0.02, o + 0.03, frame);
        for (const [rad, oo, hx] of [
          [fr + 0.03, o + 0.012, frame],
          [fr - 0.01, o + 0.02, palette.windowDay],
        ] as const) {
          if (hx === palette.windowDay) s.glow(1).surface(SURFACE.glass);
          for (let i = 0; i < 4; i++) {
            const a0 = (i / 4) * Math.PI;
            const a1 = ((i + 1) / 4) * Math.PI;
            s.tri(
              facePoint(f, u, fy + 0.02, oo),
              facePoint(f, u + Math.cos(a0) * rad, fy + 0.02 + Math.sin(a0) * rad * 0.8, oo),
              facePoint(f, u + Math.cos(a1) * rad, fy + 0.02 + Math.sin(a1) * rad * 0.8, oo),
              hx,
              outwardOf(f),
            );
          }
          s.glow(0).surface(SURFACE.plain);
        }
      }
      if (extras.hood !== undefined) {
        s.surface(SURFACE.timber);
        const hy = h + 0.06;
        faceBox(s, f, u - r - 0.1, hy, o, u + r + 0.1, hy + 0.035, o + 0.2, extras.hood);
        for (const side of [-1, 1])
          beam(
            s,
            facePoint(f, u + side * (r + 0.05), hy - 0.14, o),
            facePoint(f, u + side * (r + 0.05), hy, o + 0.16),
            0.014,
            extras.hood,
          );
        s.surface(SURFACE.plain);
      }
    },
    () => {
      const top = kind === 'arched' ? h - r * 0.4 : h;
      s.surface(SURFACE.plain);
      faceQuad(s, f, u - r - 0.04, 0.03, u + r + 0.04, top + 0.04, o + 0.012, frame);
      s.surface(SURFACE.timber);
      faceQuad(s, f, u - r, 0.04, u + r, top, o + 0.018, hex);
      if (extras.fanlight) {
        s.glow(1).surface(SURFACE.glass);
        faceQuad(s, f, u - r, h + 0.06, u + r, h + 0.06 + r * 0.7, o + 0.016, palette.windowDay);
        s.glow(0);
      }
      s.surface(SURFACE.plain);
    },
  );
}

function doorNear(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  hex: number,
  frame: number,
  kind: DoorKind = 'arched',
  o = 0,
): void {
  const r = w / 2;
  const out = outwardOf(f);
  // Step.
  s.surface(SURFACE.stone);
  faceBox(s, f, u - r - 0.06, 0, o, u + r + 0.06, 0.035, o + 0.12, palette.stone);
  s.surface(SURFACE.timber);
  if (kind === 'double') {
    faceBox(s, f, u - r - 0.04, 0, o, u + r + 0.04, h + 0.04, o + 0.02, frame);
    for (const side of [-1, 1]) {
      const a = side < 0 ? u - r : u + 0.006;
      const b = side < 0 ? u - 0.006 : u + r;
      faceBox(s, f, a, 0.035, o + 0.02, b, h, o + 0.035, hex);
      // The X brace of a barn door.
      const k = o + 0.04;
      s.quad(
        facePoint(f, a + 0.02, 0.06, k),
        facePoint(f, a + 0.06, 0.06, k),
        facePoint(f, b - 0.02, h - 0.03, k),
        facePoint(f, b - 0.06, h - 0.03, k),
        palette.white,
        out,
      );
      s.quad(
        facePoint(f, b - 0.02, 0.06, k),
        facePoint(f, b - 0.06, 0.06, k),
        facePoint(f, a + 0.02, h - 0.03, k),
        facePoint(f, a + 0.06, h - 0.03, k),
        palette.white,
        out,
      );
      faceBox(s, f, a, h - 0.05, o + 0.035, b, h - 0.02, o + 0.042, palette.white);
      faceBox(s, f, a, 0.04, o + 0.035, b, 0.07, o + 0.042, palette.white);
    }
    return;
  }
  if (kind === 'panel') {
    // A painted case, the leaf, and six raised panels in two columns (small, tall, tall).
    faceBox(s, f, u - r - 0.045, 0, o, u + r + 0.045, h + 0.045, o + 0.022, frame);
    faceBox(s, f, u - r, 0.035, o + 0.022, u + r, h, o + 0.036, hex);
    const raised = mixHex(hex, 0xffffff, 0.12);
    const rows: [number, number][] = [
      [0.07, 0.36],
      [0.4, 0.72],
      [0.76, 0.93],
    ];
    for (const side of [-1, 1])
      for (const [a, b] of rows)
        faceQuad(
          s,
          f,
          u + (side < 0 ? -r + 0.022 : 0.012),
          0.035 + (h - 0.035) * a,
          u + (side < 0 ? -0.012 : r - 0.022),
          0.035 + (h - 0.035) * b,
          o + 0.04,
          raised,
        );
    const k = facePoint(f, u + r * 0.72, h * 0.5, o + 0.046);
    s.blob(k[0], k[1], k[2], 0.013, 0.013, 0.013, 0xd9b04a, 0);
    return;
  }
  if (kind === 'plank' || kind === 'dutch') {
    faceBox(s, f, u - r - 0.04, 0, o, u + r + 0.04, h + 0.04, o + 0.02, frame);
    faceBox(s, f, u - r, 0.035, o + 0.02, u + r, h, o + 0.035, hex);
    for (const du of [-r / 3, r / 3])
      faceBox(
        s,
        f,
        u + du - 0.004,
        0.04,
        o + 0.035,
        u + du + 0.004,
        h - 0.01,
        o + 0.038,
        vary(hex, () => 0.2, 2),
      );
    if (kind === 'dutch')
      faceBox(s, f, u - r, h * 0.5 - 0.015, o + 0.035, u + r, h * 0.5 + 0.015, o + 0.045, frame);
    const k = facePoint(f, u + r * 0.6, h * 0.45, o + 0.045);
    s.blob(k[0], k[1], k[2], 0.014, 0.014, 0.014, palette.mustard, 0);
    return;
  }
  const yr = h - r;
  faceBox(s, f, u - r - 0.04, 0, o, u + r + 0.04, yr, o + 0.02, frame);
  faceBox(s, f, u - r, 0.035, o + 0.02, u + r, yr, o + 0.035, hex);
  const seg = 5;
  for (const [rad, o0, o1, col] of [
    [r + 0.04, o, o + 0.02, frame],
    [r, o + 0.02, o + 0.035, hex],
  ] as const) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI;
      const a1 = ((i + 1) / seg) * Math.PI;
      const p0f = facePoint(f, u + Math.cos(a0) * rad, yr + Math.sin(a0) * rad, o1);
      const p1f = facePoint(f, u + Math.cos(a1) * rad, yr + Math.sin(a1) * rad, o1);
      s.tri(facePoint(f, u, yr, o1), p0f, p1f, col, out);
      const p0b = facePoint(f, u + Math.cos(a0) * rad, yr + Math.sin(a0) * rad, o0);
      const p1b = facePoint(f, u + Math.cos(a1) * rad, yr + Math.sin(a1) * rad, o0);
      const mid = (a0 + a1) / 2;
      const rim = facePoint(f, u + Math.cos(mid), yr + Math.sin(mid), 0);
      const c = facePoint(f, u, yr, 0);
      s.quad(p0b, p1b, p1f, p0f, col, [rim[0] - c[0], rim[1] - c[1], rim[2] - c[2]]);
    }
  }
  const k = facePoint(f, u + r * 0.55, yr * 0.55, o + 0.045);
  s.blob(k[0], k[1], k[2], 0.015, 0.015, 0.015, palette.mustard, 0);
}

// --- Chimneys, porches, dormers ----------------------------------------------------------------------

/**
 * A chunky chimney (brick or stone) with a cap and pots; returns the smoke anchor at its top. V1B:
 * the far level is the stack as a box; `pots` 2 puts a pair on the cap (party walls, big stacks).
 */
export function chimneyPart(
  s: ShapeBuilder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  hex: number,
  big = false,
  pots = big ? 2 : 1,
): V3 {
  // The Age of Steam's stacks stand taller and carry a pot for every flue.
  if (eraSet(s)) {
    y1 += big ? 0.14 : 0.1;
    pots = big ? 3 : 2;
  }
  const r = big ? 0.15 : 0.1;
  const rz = big ? 0.12 : r;
  const surf =
    hex === palette.brick || ((hex >> 16) & 255) > ((hex >> 8) & 255) + 30 ? SURFACE.brick : SURFACE.stone;
  s.surface(surf);
  s.levels(
    () => {
      s.rbox(x - r, y0, z - rz, x + r, y1, z + rz, hex, 0.015);
      // A string course below the cap, the cap stone, and the pots.
      s.box(
        x - r - 0.012,
        y1 - 0.18,
        z - rz - 0.012,
        x + r + 0.012,
        y1 - 0.14,
        z + rz + 0.012,
        vary(hex, () => 0.3, 2),
      );
      s.surface(SURFACE.stone);
      s.rbox(x - r - 0.03, y1, z - rz - 0.03, x + r + 0.03, y1 + 0.06, z + rz + 0.03, palette.stone, 0.015);
      s.surface(SURFACE.plain);
      for (let i = 0; i < pots; i++) {
        const px = pots === 1 ? x : pots === 2 ? x + (i === 0 ? -r * 0.5 : r * 0.5) : x + (i - 1) * r * 0.62;
        const k = pots === 3 ? 0.8 : 1;
        const dip = pots === 3 ? (i === 1 ? 0 : 0.02) : i * 0.02;
        s.cylinder(px, z, 0.042 * k, 0.048 * k, y1 + 0.06, y1 + 0.14 - dip, palette.roofTerracotta, 6);
        s.cylinder(px, z, 0.05 * k, 0.05 * k, y1 + 0.14 - dip, y1 + 0.155 - dip, palette.roofTerracotta, 6);
      }
    },
    () => {
      // The stack, its pale cap and a dab of terracotta for the pots.
      s.box(x - r, y0, z - rz, x + r, y1, z + rz, hex, 'tb');
      s.surface(SURFACE.stone);
      s.box(x - r - 0.03, y1, z - rz - 0.03, x + r + 0.03, y1 + 0.06, z + rz + 0.03, palette.stone, 'b');
      s.surface(SURFACE.plain);
      const px = pots > 1 ? r * 0.6 : 0.042;
      s.box(x - px, y1 + 0.06, z - 0.042, x + px, y1 + 0.14, z + 0.042, palette.roofTerracotta, 'b');
    },
  );
  s.surface(SURFACE.plain);
  return [x, y1 + 0.15, z];
}

/** A low stone foundation, slightly wider than the walls. `skip` leaves out party walls. */
export function foundationPart(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  h: number,
  skip = '',
): void {
  s.surface(SURFACE.stone).jitter(WALL_JITTER);
  // (Its top shows all round the walls, a ledge: left out far off, it was a slit of grass.)
  if (skip || s.low) s.essential(() => s.box(x0, 0, z0, x1, h, z1, palette.foundation, skip));
  else s.rbox(x0, 0, z0, x1, h, z1, palette.foundation, 0.035);
  s.jitter(0).surface(SURFACE.plain);
}

/** Legacy simple walls (plaster box with corner posts, a top plate and an optional beam). */
export function wallsPart(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  y1: number,
  plaster: number,
  timber: number,
  beamY: number | null,
): void {
  wallsOf(s, {
    material: 'plaster',
    x0,
    z0,
    x1,
    z1,
    y0,
    y1,
    color: plaster,
    trim: timber,
    rnd: () => 0.5,
    ...(beamY !== null ? { beams: [beamY] } : {}),
  });
}

/** A little gabled hood over a door on two brackets, or on two posts when `posts`. */
export function porchPart(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  y: number,
  depth: number,
  roof: number,
  trim: number,
  posts: boolean,
): void {
  // The Age of Steam: a flat stone hood on two consoles (or two slim columns), not a gabled porch.
  const set = eraSet(s);
  if (set) {
    const hw = w / 2 + 0.06;
    const dp = Math.min(depth, 0.18);
    s.surface(SURFACE.stone);
    s.essential(() => faceBox(s, f, u - hw, y, 0, u + hw, y + 0.045, dp, set.stone));
    s.nearOnly(() => {
      faceBox(s, f, u - hw - 0.014, y + 0.045, 0, u + hw + 0.014, y + 0.06, dp + 0.014, set.stone);
      for (const side of [-1, 1]) {
        const cu = u + side * (hw - 0.035);
        if (posts) faceBox(s, f, cu - 0.02, 0, dp - 0.06, cu + 0.02, y, dp - 0.02, set.paint);
        else beam(s, facePoint(f, cu, y - 0.14, 0), facePoint(f, cu, y - 0.01, dp - 0.04), 0.016, set.stone);
      }
    });
    s.surface(SURFACE.plain);
    const h0 = facePoint(f, u - hw, 0, 0);
    const h1 = facePoint(f, u + hw, y, dp);
    s.occlude(
      Math.min(h0[0], h1[0]),
      0,
      Math.min(h0[2], h1[2]),
      Math.max(h0[0], h1[0]),
      y,
      Math.max(h0[2], h1[2]),
      0.1,
      0.1,
    );
    return;
  }
  const out = outwardOf(f);
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const half = w / 2 + 0.08;
  const peak = y + 0.2;
  // Two slopes running out from the wall (the far level keeps the slopes and the gable).
  s.surface(SURFACE.tile);
  for (const side of [-1, 1]) {
    const a = p(u + side * half, y, 0);
    const b = p(u + side * half, y, depth);
    const c = p(u, peak, depth);
    const d = p(u, peak, 0);
    s.essential(() =>
      s.quad(a, b, c, d, roof, [out[0] * 0 + (f.dir[0] === 'x' ? 0 : side), 1, f.dir[0] === 'x' ? side : 0]),
    );
    s.surface(SURFACE.timber);
    s.nearOnly(() => s.quad(a, b, c, d, trim, [0, -1, 0]));
    s.surface(SURFACE.tile);
  }
  s.surface(SURFACE.timber);
  s.essential(() => s.tri(p(u - half, y, depth), p(u + half, y, depth), p(u, peak, depth), trim, out));
  // Shade on the wall and step under the hood.
  const c0 = p(u - half, 0, 0);
  const c1 = p(u + half, y, depth);
  s.occlude(c0[0], 0, c0[2], c1[0], y, c1[2], 0.12, 0.12);
  if (posts) {
    for (const side of [-1, 1])
      faceBox(
        s,
        f,
        u + side * (half - 0.04) - 0.025,
        0,
        depth - 0.07,
        u + side * (half - 0.04) + 0.025,
        y,
        depth - 0.02,
        trim,
      );
  } else {
    for (const side of [-1, 1])
      beam(
        s,
        p(u + side * (half - 0.05), y - 0.2, 0),
        p(u + side * (half - 0.05), y - 0.01, depth - 0.05),
        0.016,
        trim,
      );
  }
  s.surface(SURFACE.plain);
}

/** A dormer on a roof slope facing `f`: a small box with a window and its own little gable. */
export function dormerPart(
  s: ShapeBuilder,
  f: Face,
  u: number,
  yBase: number,
  depth: number,
  wall: number,
  roof: number,
  trim: number,
  rnd: () => number,
  lights?: V3[],
): void {
  // Dormers are near-only detail (the far level keeps the plain roof plane).
  s.nearOnly(() => dormerNear(s, f, u, yBase, depth, wall, roof, trim, rnd, lights));
}

function dormerNear(
  s: ShapeBuilder,
  f: Face,
  u: number,
  yBase: number,
  depth: number,
  wall: number,
  roof: number,
  trim: number,
  rnd: () => number,
  lights?: V3[],
): void {
  const set = eraSet(s);
  if (set) {
    steamDormer(s, set.paint, f, u, yBase, depth, roof, rnd, lights);
    return;
  }
  const w = 0.32;
  const h = 0.26;
  s.surface(SURFACE.plaster);
  faceBox(s, f, u - w / 2, yBase, -depth, u + w / 2, yBase + h, 0, wall);
  windowPart(
    s,
    f,
    u,
    yBase + h * 0.5,
    0.16,
    0.14,
    { frame: palette.white, shutter: null, box: false, flowers: [] },
    rnd,
    lights,
  );
  const out = outwardOf(f);
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const peak = yBase + h + 0.16;
  s.surface(SURFACE.tile);
  for (const side of [-1, 1]) {
    s.quad(
      p(u + side * (w / 2 + 0.05), yBase + h, 0.05),
      p(u + side * (w / 2 + 0.05), yBase + h, -depth),
      p(u, peak, -depth),
      p(u, peak, 0.05),
      roof,
      [f.dir[0] === 'x' ? 0 : side, 1, f.dir[0] === 'x' ? side : 0],
    );
  }
  s.surface(SURFACE.plaster);
  s.tri(p(u - w / 2, yBase + h, 0.001), p(u + w / 2, yBase + h, 0.001), p(u, peak - 0.03, 0.001), wall, out);
  s.surface(SURFACE.timber);
  faceBox(s, f, u - w / 2 - 0.02, yBase + h - 0.02, 0, u + w / 2 + 0.02, yBase + h + 0.01, 0.03, trim);
  s.surface(SURFACE.plain);
}

/**
 * The Age of Steam's dormer: a painted box with lead cheeks under a low slate pediment, one sash
 * window in its face. It stands on the wall head of a mansard as well as on a pitched slope.
 */
function steamDormer(
  s: ShapeBuilder,
  paint: number,
  f: Face,
  u: number,
  yBase: number,
  depth: number,
  roof: number,
  rnd: () => number,
  lights?: V3[],
): void {
  const w = 0.3;
  const h = 0.3;
  const lead = mixHex(roof, 0x9aa0a6, 0.35);
  s.surface(SURFACE.plain);
  faceBox(s, f, u - w / 2, yBase, -depth, u + w / 2, yBase + h, 0, lead, true);
  faceBox(s, f, u - w / 2 - 0.012, yBase, -0.02, u + w / 2 + 0.012, yBase + h, 0.012, paint, true);
  windowPart(
    s,
    f,
    u,
    yBase + h * 0.5 - 0.01,
    0.17,
    0.18,
    { frame: paint, shutter: null, box: false, flowers: [] },
    rnd,
    lights,
    0.012,
  );
  const out = outwardOf(f);
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const peak = yBase + h + 0.075;
  s.surface(SURFACE.slate);
  for (const side of [-1, 1]) {
    s.quad(
      p(u + side * (w / 2 + 0.035), yBase + h, 0.04),
      p(u + side * (w / 2 + 0.035), yBase + h, -depth),
      p(u, peak, -depth),
      p(u, peak, 0.04),
      roof,
      [f.dir[0] === 'x' ? 0 : side, 1, f.dir[0] === 'x' ? side : 0],
    );
  }
  s.surface(SURFACE.plain);
  s.tri(
    p(u - w / 2 - 0.035, yBase + h, 0.04),
    p(u + w / 2 + 0.035, yBase + h, 0.04),
    p(u, peak, 0.04),
    paint,
    out,
  );
  faceBox(s, f, u - w / 2 - 0.035, yBase + h - 0.018, 0, u + w / 2 + 0.035, yBase + h, 0.04, paint, true);
}

/** A hanging sign on an iron bracket, sticking out from a face at height y. Returns the board's center. */
export function hangingSign(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  board: number,
  emblem: ((s: ShapeBuilder, c: V3, f: Face) => void) | null,
): { center: V3; normal: V3 } {
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const o0 = 0.08;
  const o1 = 0.34;
  const center = p(u, y - 0.16, (o0 + o1) / 2);
  // A near-only detail.
  s.nearOnly(() => {
    // The bracket runs out from the wall; the board hangs edge-on to the street (facing along u).
    beam(s, p(u, y, 0), p(u, y, 0.36), 0.012, palette.metal);
    beam(s, p(u, y - 0.12, 0), p(u, y, 0.2), 0.008, palette.metal);
    for (const o of [o0 + 0.03, o1 - 0.03]) beam(s, p(u, y, o), p(u, y - 0.05, o), 0.004, palette.metal);
    s.surface(SURFACE.timber);
    faceBox(s, f, u - 0.015, y - 0.27, o0, u + 0.015, y - 0.05, o1, board);
    faceBox(s, f, u - 0.02, y - 0.285, o0 - 0.01, u + 0.02, y - 0.265, o1 + 0.01, palette.timber);
    s.surface(SURFACE.plain);
    if (emblem) emblem(s, center, f);
  });
  const normal: V3 = f.dir[0] === 'z' ? [1, 0, 0] : [0, 0, 1];
  return { center, normal };
}

/** A sloping canvas awning in stripes over a face opening. */
export function awningPart(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  depth: number,
  a: number,
  b: number,
  stripes = 6,
): void {
  const out = outwardOf(f);
  const drop = 0.16;
  s.surface(SURFACE.awning);
  if (s.low) {
    // The far level is the canvas as one sloping quad (the awning pattern draws the stripes).
    s.essential(() =>
      s.quad(
        facePoint(f, u0, y, 0),
        facePoint(f, u1, y, 0),
        facePoint(f, u1, y - drop, depth),
        facePoint(f, u0, y - drop, depth),
        a,
        [out[0], 1, out[2]],
      ),
    );
    s.surface(SURFACE.plain);
    return;
  }
  for (let i = 0; i < stripes; i++) {
    const ua = u0 + ((u1 - u0) * i) / stripes;
    const ub = u0 + ((u1 - u0) * (i + 1)) / stripes;
    const hex = i % 2 === 0 ? a : b;
    const q: V3[] = [
      facePoint(f, ua, y, 0),
      facePoint(f, ub, y, 0),
      facePoint(f, ub, y - drop, depth),
      facePoint(f, ua, y - drop, depth),
    ];
    s.quad(q[0]!, q[1]!, q[2]!, q[3]!, hex, [out[0], 1, out[2]]);
    s.quad(
      q[0]!,
      q[1]!,
      q[2]!,
      q[3]!,
      vary(hex, () => 0.2, 1.5),
      [-out[0], -1, -out[2]],
    );
    // Scalloped valance.
    const v0 = facePoint(f, ua, y - drop, depth);
    const v1 = facePoint(f, ub, y - drop, depth);
    const vm = facePoint(f, (ua + ub) / 2, y - drop - 0.07, depth);
    s.tri(v0, v1, vm, hex, out);
    s.tri(v0, v1, vm, hex, [-out[0], 0, -out[2]]);
  }
  s.surface(SURFACE.plain);
}

/**
 * A flower's head in the space of a blob of radius `r` and half height `ry`: petals round an eye
 * (`ShapeBuilder.bloom`), the one bloom every planter, bed, border and window box shares. A kit that
 * sets a small plain blob on the flowers' surface gets the same head at its near level without
 * calling this; call it where a bloom is wanted at every level.
 */
export function bloomHead(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  ry: number,
  hex: number,
): void {
  const before = s.currentSurface;
  s.surface(SURFACE.flowers);
  s.bloom(x, y, z, r, ry, hex);
  s.surface(before);
}

/**
 * Leaves breaking out of a mound of green (a planter's dome, a pot's): `count` folded leaves
 * arching out and over its rim, so from close to the mound is foliage with flowers in it, not a
 * smooth dome with gems on it. Near level only; placed by the mound's own position (no draw from any
 * random stream). Two triangles a leaf. A piece the dressing layer fits by its near bounds passes
 * `reach` 1, so its leaves stay inside the footprint it had.
 */
export function leafSpray(
  s: ShapeBuilder,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  h: number,
  hex: number,
  count = 6,
  /** How far a leaf's tip may reach from the middle, in radii: 1 keeps the spray inside the mound's own footprint. */
  reach = 1.65,
): void {
  s.nearOnly(() => {
    const before = s.currentSurface;
    s.surface(SURFACE.leaf);
    const turn = (Math.abs(Math.sin(cx * 91.3 + cz * 47.9 + cy * 13.1) * 43758.5453) % 1) * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const k = Math.abs(Math.sin((i + 1) * 12.9898 + turn) * 43758.5453) % 1;
      const a = turn + ((i + k * 0.6) * Math.PI * 2) / count;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const len = r * (reach - 0.5) * (0.65 + k * 0.35);
      const from = r * 0.5;
      const lift = h * (0.45 + k * 0.35);
      const stem: V3 = [cx + ca * from, cy + lift, cz + sa * from];
      const tip: V3 = [cx + ca * (from + len), cy + lift - h * (0.35 + k * 0.5), cz + sa * (from + len)];
      const mx = cx + ca * (from + len * 0.45);
      const mz = cz + sa * (from + len * 0.45);
      const my = cy + lift - h * 0.02;
      const w = len * 0.3;
      const left: V3 = [mx - sa * w, my - h * 0.14, mz + ca * w];
      const right: V3 = [mx + sa * w, my - h * 0.14, mz - ca * w];
      const tone = i % 2 ? mixHex(hex, 0xffffff, 0.1) : hex;
      const up: V3 = [ca * 0.5, 1, sa * 0.5];
      s.tri(stem, left, tip, mixHex(tone, 0x000000, 0.12), up);
      s.tri(stem, tip, right, mixHex(tone, 0xffffff, 0.08), up);
    }
    s.surface(before);
  });
}
