// Modular building parts: walls in plaster, timber frame, stone, weatherboard, brick, logs or
// stucco; windows with shutters and flower boxes; doors (arched, plank, double barn, paneled);
// chimneys; porches; dormers; hanging signs and awnings. Faces are addressed in a local frame (u
// along the face, y up, o outward from the wall plane) so one part works on any of the four sides.
// A builder bound to an era (kits/era.ts) draws the same parts in that era's materials and
// proportions; in the Old Age nothing is bound and every part draws as it always did.
import { mixHex, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, cylZ } from '../shapes';
import { doorGlow, DOORS_AJAR, seamGlow, shutterGlow, spotHash } from '../homeCodes';
import { DRESS, GLAZE, paneCode, type Dress, type Glaze, type PaneLook } from '../panes';
import { SURFACE } from '../surface';
import { flowerDrifts } from './blooms';
import { bindEra, eraSet, eraWall, eraWindow } from './era';

import type { KitBuildOptions } from './types';

/**
 * The builder every building kit draws with: the level from `opts.lod` (parts draw their far
 * versions at 'low'), the kit AO bake, and the building's era (`params.era`), which the parts read.
 */
export function kitBuilder(opts?: KitBuildOptions, use: BuildingUse = 'home'): ShapeBuilder {
  const s = bindEra(new ShapeBuilder(opts?.lod ?? 'high', 'kit'), opts);
  s.close = opts?.close === true && !s.low;
  const no = opts?.params?.no;
  HOUSEHOLDS.set(s, { seed: opts?.seed ?? 1, use, no: typeof no === 'number' ? no : 0 });
  return s;
}

/** What goes on behind a building's windows: curtains belong to homes. */
export type BuildingUse = 'home' | 'work';

interface Household {
  seed: number;
  use: BuildingUse;
  /** The number on the door (0: none). */
  no: number;
}

/** Who lives behind the windows a builder draws, for the parts that ask (`paneLook`). */
const HOUSEHOLDS = new WeakMap<ShapeBuilder, Household>();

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
      if (!hidden) fieldStone(s, f, u, y + sh / 2, sw, sh, c);
    }
  }
  ringBox(s, w, 0.02, w.y0, w.y0 + 0.06, vary(palette.foundation, w.rnd, 0.5));
}

/**
 * A stone the mason fitted where the courses would not close: its corners knocked off, in a bed of its own
 * mortar that covers the joints behind it. (A plain box let the wall's courses run on across its face.)
 */
function fieldStone(s: ShapeBuilder, f: Face, u: number, y: number, w: number, h: number, hex: number): void {
  const roll = (k: number): number => spotHash(u * 1.9 + k, y * 2.7, f.plane);
  const was = s.surfaceId;
  const shape = (): [number, number][] => {
    const [a, b] = [w / 2, h / 2];
    const cut = (k: number): number => 0.012 + 0.016 * roll(k);
    const [c0, c1, c2, c3] = [cut(1), cut(2), cut(3), cut(4)];
    return [
      [u - a + c0, y - b],
      [u + a - c1, y - b],
      [u + a, y - b + c1 * 0.7],
      [u + a, y + b - c2 * 0.7],
      [u + a - c2, y + b],
      [u - a + c3, y + b],
      [u - a, y + b - c3 * 0.7],
      [u - a, y - b + c0 * 0.7],
    ];
  };
  s.surface(SURFACE.plaster);
  faceQuad(
    s,
    f,
    u - w / 2 - 0.007,
    y - h / 2 - 0.007,
    u + w / 2 + 0.007,
    y + h / 2 + 0.007,
    0.005,
    mixHex(hex, 0x4a4148, 0.42),
  );
  facePoly(s, f, shape(), 0.014, hex);
  s.surface(was);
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
  /** What hangs behind the glass (panes.ts `DRESS`); the household's own taste when absent. */
  dress?: Dress;
  /** Leaded lights (panes.ts `GLAZE`); the house's own when absent. */
  glaze?: Glaze;
}

// --- Glass ------------------------------------------------------------------------------------------

/** Which way along `u` is to the right as one faces the wall from outside. */
const RIGHT: Record<FaceDir, 1 | -1> = { 'z+': 1, 'z-': -1, 'x+': -1, 'x-': 1 };

/** A corner of glass at (u, y) on the pane whose middle is (mu, my), in the material's code. */
function paneAt(
  f: Face,
  look: PaneLook,
  mu: number,
  my: number,
  u: number,
  y: number,
): [number, number, number] {
  return paneCode(look, (u - mu) * RIGHT[f.dir], y - my);
}

/** A rectangle of window glass at offset `o`: the pane of `look`, or a piece of it (its middle at `mid`). */
export function paneQuad(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  o: number,
  look: PaneLook,
  mid: readonly [number, number] = [(u0 + u1) / 2, (y0 + y1) / 2],
): void {
  const n = outwardOf(f);
  const at = (u: number, y: number): [V3, [number, number, number]] => [
    facePoint(f, u, y, o),
    paneAt(f, look, mid[0], mid[1], u, y),
  ];
  const [a, ca] = at(u0, y0);
  const [b, cb] = at(u1, y0);
  const [c, cc] = at(u1, y1);
  const [d, cd] = at(u0, y1);
  s.coded(a, b, c, n, ca, cb, cc);
  s.coded(a, c, d, n, ca, cc, cd);
}

/**
 * A light of glass between four corners anywhere (a canted bay, a corner shop's door): `a` and `b` along its
 * foot, left to right as one faces it, `c` and `d` above them. It is a window of its own.
 */
export function paneBetween(
  s: ShapeBuilder,
  a: V3,
  b: V3,
  c: V3,
  d: V3,
  n: V3,
  look: Omit<PaneLook, 'w' | 'h'>,
): void {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  const of = (x: number, y: number): [number, number, number] => paneCode({ ...look, w, h }, x, y);
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  const u: V3 = [n[0] / l, n[1] / l, n[2] / l];
  s.coded(a, b, c, u, of(-w / 2, -h / 2), of(w / 2, -h / 2), of(w / 2, h / 2));
  s.coded(a, c, d, u, of(-w / 2, -h / 2), of(w / 2, h / 2), of(-w / 2, h / 2));
}

/** The round head of an arched window, over a pane whose middle is `mid`: a fan of `seg` triangles. */
export function paneHead(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  o: number,
  look: PaneLook,
  mid: readonly [number, number],
  seg = 4,
  squash = 1,
): void {
  const n = outwardOf(f);
  const c = facePoint(f, u, y, o);
  const cc = paneAt(f, look, mid[0], mid[1], u, y);
  let p = facePoint(f, u + r, y, o);
  let cp = paneAt(f, look, mid[0], mid[1], u + r, y);
  for (let i = 1; i <= seg; i++) {
    const a = (i / seg) * Math.PI;
    const qu = u + Math.cos(a) * r;
    const qy = y + Math.sin(a) * r * squash;
    const q = facePoint(f, qu, qy, o);
    const cq = paneAt(f, look, mid[0], mid[1], qu, qy);
    s.coded(c, p, q, n, cc, cp, cq);
    p = q;
    cp = cq;
  }
}

/**
 * How a window's glass is dressed. A household hangs one sort of curtain in one cloth and makes an
 * exception here and there: a bare window with something on the sill, a blind in the back room. A terrace
 * of the Age of Steam agrees with itself: white blinds or white drapes, down to the same height. Halls,
 * mills and shops hang nothing. All of it from the building's seed and where the window is, so both levels
 * and both laptops agree, and no random stream is touched.
 */
export function paneLook(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  w: number,
  h: number,
  style: Pick<WindowStyle, 'dress' | 'glaze' | 'arch'> = {},
): PaneLook {
  const home = HOUSEHOLDS.get(s) ?? { seed: 1, use: 'home' as BuildingUse, no: 0 };
  const own = (k: number): number => spotHash(home.seed * 0.37 + k, k * 1.9, 4.1);
  const here = spotHash(u * 1.7, y * 2.3, f.plane + FACE_DIRS.indexOf(f.dir) * 11.9);
  const steam = eraSet(s) !== undefined;
  // Every other house down a street hangs another color: the seeds step through the cloths.
  const cloth = steam ? (own(1) < 0.5 ? 0 : 5) : (home.seed * 5 + 3) % 8;
  const part = Math.floor(here * 997) % 4;
  let dress: Dress;
  if (style.dress !== undefined) dress = style.dress;
  else if (home.use === 'work' || style.arch) dress = DRESS.work;
  else if (steam) dress = own(2) < 0.55 ? DRESS.blind : DRESS.drapes;
  else if (here < 0.2) dress = DRESS.bare;
  else if (here < 0.28) dress = DRESS.blind;
  else {
    const t = (home.seed * 0.618 + 0.13) % 1;
    dress =
      t < 0.36
        ? DRESS.drapes
        : t < 0.56
          ? DRESS.frill
          : t < 0.76
            ? DRESS.cafe
            : t < 0.9
              ? DRESS.net
              : DRESS.blind;
  }
  const glaze =
    style.glaze ?? (!steam && own(3) < 0.3 ? (own(4) < 0.7 ? GLAZE.diamonds : GLAZE.squares) : GLAZE.clear);
  // A terrace's blinds hang level: the seed's upper part, which sets them, is the house's and not the window's.
  return { w, h, dress, glaze, seed: cloth + 8 * (steam ? Math.floor(own(5) * 4) : part) };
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
        paneQuad(
          s,
          f,
          u - w / 2,
          y - h / 2,
          u + w / 2,
          y + h / 2,
          o + 0.026,
          paneLook(s, f, u, y, w, h, style),
        );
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
      paneQuad(
        s,
        f,
        u - w / 2,
        y - h / 2,
        u + w / 2,
        y + h / 2,
        o + 0.026,
        paneLook(s, f, u, y, w, h, style),
      );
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
  const z = o + 0.046;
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

/** Where the glass lies in front of the wall, and how far its frame stands out over it (tiles). */
const GLASS_AT = 0.004;
const FRAME_PROUD = 0.036;

/**
 * A frame round an opening, mitred at its corners: its face, its outer edge (but for the foot, which
 * stands on the sill) and the reveal inside it, down to the glass. Twenty two triangles.
 */
function frameRing(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  fw: number,
  o: number,
  hex: number,
  arch = false,
): void {
  const out = outwardOf(f);
  const side: V3 = f.dir === 'z+' || f.dir === 'z-' ? [1, 0, 0] : [0, 0, 1];
  const back: V3 = [-side[0], 0, -side[2]];
  const a = o + FRAME_PROUD;
  const p = facePoint;
  const inner = mixHex(hex, 0x3a3340, 0.16);
  // Under a round head the jambs end square where the arch springs.
  const yt = arch ? y1 : y1 + fw;
  // The face: head, foot and the two jambs.
  if (!arch) s.quad(p(f, u0 - fw, yt, a), p(f, u0, y1, a), p(f, u1, y1, a), p(f, u1 + fw, yt, a), hex, out);
  s.quad(p(f, u0 - fw, y0 - fw, a), p(f, u1 + fw, y0 - fw, a), p(f, u1, y0, a), p(f, u0, y0, a), hex, out);
  s.quad(p(f, u0 - fw, y0 - fw, a), p(f, u0, y0, a), p(f, u0, y1, a), p(f, u0 - fw, yt, a), hex, out);
  s.quad(p(f, u1 + fw, y0 - fw, a), p(f, u1 + fw, yt, a), p(f, u1, y1, a), p(f, u1, y0, a), hex, out);
  // Its outer edge, top and sides.
  const edge = (
    ua: number,
    ya: number,
    ub: number,
    yb: number,
    at: number,
    to: number,
    n: V3,
    h: number,
  ): void => {
    s.quad(p(f, ua, ya, at), p(f, ub, yb, at), p(f, ub, yb, to), p(f, ua, ya, to), h, n);
  };
  if (!arch) edge(u0 - fw, yt, u1 + fw, yt, o, a, [0, 1, 0], hex);
  edge(u0 - fw, y0 - fw, u0 - fw, yt, o, a, back, hex);
  edge(u1 + fw, y0 - fw, u1 + fw, yt, o, a, side, hex);
  // The reveal.
  const g = o + GLASS_AT;
  edge(u0, y0, u1, y0, g, a, [0, 1, 0], hex);
  if (!arch) edge(u0, y1, u1, y1, g, a, [0, -1, 0], inner);
  edge(u0, y0, u0, y1, g, a, side, inner);
  edge(u1, y0, u1, y1, g, a, back, inner);
}

/**
 * The frame of a round head, `seg` lengths of it, each with its face, its edge and its reveal: out from
 * the wall at `back` to its face at `front`, and in again to what stands in the opening at `leaf`.
 */
function frameArch(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  fw: number,
  planes: { back: number; leaf: number; front: number },
  hex: number,
  seg = 6,
): void {
  const out = outwardOf(f);
  const { back, leaf, front } = planes;
  const p = facePoint;
  const inner = mixHex(hex, 0x3a3340, 0.16);
  const c0 = p(f, 0, 0, 0);
  for (let i = 0; i < seg; i++) {
    const [ca, sa] = [Math.cos((i / seg) * Math.PI), Math.sin((i / seg) * Math.PI)];
    const [cb, sb] = [Math.cos(((i + 1) / seg) * Math.PI), Math.sin(((i + 1) / seg) * Math.PI)];
    const at = (cs: number, sn: number, rad: number, oo: number): V3 => p(f, u + cs * rad, y + sn * rad, oo);
    s.quad(
      at(ca, sa, r, front),
      at(ca, sa, r + fw, front),
      at(cb, sb, r + fw, front),
      at(cb, sb, r, front),
      hex,
      out,
    );
    const q = p(f, ca + cb, sa + sb, 0);
    const away: V3 = [q[0] - c0[0], q[1] - c0[1], q[2] - c0[2]];
    s.quad(
      at(ca, sa, r + fw, back),
      at(cb, sb, r + fw, back),
      at(cb, sb, r + fw, front),
      at(ca, sa, r + fw, front),
      hex,
      away,
    );
    s.quad(at(ca, sa, r, leaf), at(cb, sb, r, leaf), at(cb, sb, r, front), at(ca, sa, r, front), inner, [
      -away[0],
      -away[1],
      -away[2],
    ]);
  }
}

/** A bar across a pane: its face, and from the doorstep the two edges one can see (`up` runs bottom to top). */
function glazingBar(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  from: number,
  to: number,
  hex: number,
  up: boolean,
): void {
  faceQuad(s, f, u0, y0, u1, y1, to, hex);
  // (Its edges only show from the doorstep.)
  if (!s.close) return;
  const side: V3 = f.dir === 'z+' || f.dir === 'z-' ? [1, 0, 0] : [0, 0, 1];
  const p = facePoint;
  const edge = mixHex(hex, 0x3a3340, 0.2);
  if (up) {
    s.quad(p(f, u0, y0, from), p(f, u0, y1, from), p(f, u0, y1, to), p(f, u0, y0, to), edge, [
      -side[0],
      0,
      -side[2],
    ]);
    s.quad(p(f, u1, y0, from), p(f, u1, y1, from), p(f, u1, y1, to), p(f, u1, y0, to), edge, side);
  } else {
    s.quad(p(f, u0, y1, from), p(f, u1, y1, from), p(f, u1, y1, to), p(f, u0, y1, to), hex, [0, 1, 0]);
    s.quad(p(f, u0, y0, from), p(f, u1, y0, from), p(f, u1, y0, to), p(f, u0, y0, to), edge, [0, -1, 0]);
  }
}

/**
 * An open shutter leaf at the doorstep: three boards with a pair of ledges across them and a brace between,
 * strapped to the frame's side, and the iron stay on the wall that keeps it from banging.
 */
function openShutter(
  s: ShapeBuilder,
  f: Face,
  a: number,
  b: number,
  bot: number,
  top: number,
  o: number,
  hex: number,
  rail: number,
  left: boolean,
): void {
  const h = top - bot;
  faceBox(s, f, a, bot, o + 0.005, b, top, o + 0.022, mixHex(hex, DOOR_GAP, 0.5), true);
  const n = 3;
  const w = (b - a) / n;
  for (let i = 0; i < n; i++) {
    const roll = spotHash(a + i, bot, top);
    faceQuad(
      s,
      f,
      a + w * i + 0.002,
      bot,
      a + w * (i + 1) - 0.002,
      top,
      o + 0.026,
      mixHex(hex, roll < 0.5 ? 0x2b2430 : 0xffffff, 0.07 * Math.abs(roll - 0.5) * 2),
    );
  }
  const [y0, y1] = [bot + h * 0.2, top - h * 0.2];
  for (const ry of [y0, y1]) faceBox(s, f, a, ry - 0.013, o + 0.026, b, ry + 0.013, o + 0.034, rail, true);
  // The brace runs up from the hinge.
  const [hu, fu] = left ? [b, a] : [a, b];
  const k = Math.sign(fu - hu);
  facePoly(
    s,
    f,
    [
      [hu, y0 + 0.013],
      [hu + k * 0.02, y0 + 0.013],
      [fu, y1 - 0.013],
      [fu - k * 0.02, y1 - 0.013],
    ],
    o + 0.031,
    rail,
  );
  for (const ry of [y0, y1]) strapHinge(s, f, hu, k * (b - a) * 0.7, ry, o + 0.036);
  // The stay: an iron S on the wall under the free edge.
  brushOn(
    s,
    f,
    [
      [fu - k * 0.02, bot - 0.02],
      [fu - k * 0.012, bot - 0.028],
      [fu - k * 0.006, bot - 0.012],
      [fu + k * 0.002, bot + 0.012],
    ],
    0.0035,
    o + 0.03,
    DOOR_IRON,
  );
  s.surface(SURFACE.timber);
}

/**
 * What stands on a sill with no flowers on it, at one window in six: a pie put out to cool, a jug, or the cat,
 * who was there first. On a ledge of its own, a little deeper than the sill. At the doorstep only.
 */
function sillThing(s: ShapeBuilder, f: Face, u: number, y: number, w: number, o: number): void {
  const home = HOUSEHOLDS.get(s);
  if (!s.close || home?.use !== 'home' || y > 1.2) return;
  const roll = spotHash(home.seed * 1.13 + u, y * 3.1, f.plane + FACE_DIRS.indexOf(f.dir) * 7.7);
  if (roll > 0.17) return;
  const kind = Math.floor(roll * 1013) % 3;
  const side = Math.floor(roll * 2027) % 2 ? 1 : -1;
  const at = facePoint(f, u + side * w * 0.18, 0, o + 0.074);
  const n = s.close ? 12 : 8;
  faceBox(
    s,
    f,
    u - w / 2 - 0.03,
    y - 0.004,
    o + 0.02,
    u + w / 2 + 0.03,
    y + 0.004,
    o + 0.108,
    palette.wood,
    true,
  );
  const top = y + 0.004;
  if (kind === 0) {
    s.cylinder(at[0], at[2], 0.026, 0.033, top, top + 0.014, 0x9aa3a8, n);
    s.cylinder(at[0], at[2], 0.034, 0.03, top + 0.014, top + 0.02, 0xc98a45, n);
    s.cylinder(at[0], at[2], 0.03, 0.008, top + 0.02, top + 0.0265, 0xdba659, n);
    s.cylinder(at[0], at[2], 0.0045, 0.0045, top + 0.0255, top + 0.0275, 0x6e2f3c, 5);
  } else if (kind === 1) {
    const hex = [0x5d86a6, 0xe6dcc4, 0xb5654b][Math.floor(roll * 311) % 3]!;
    s.cylinder(at[0], at[2], 0.014, 0.021, top, top + 0.018, hex, n);
    s.cylinder(at[0], at[2], 0.021, 0.012, top + 0.018, top + 0.04, hex, n);
    s.cylinder(at[0], at[2], 0.012, 0.0165, top + 0.04, top + 0.056, mixHex(hex, 0xffffff, 0.16), n);
    const h0 = facePoint(f, u + side * w * 0.18 + 0.02, top + 0.047, o + 0.074);
    const h1 = facePoint(f, u + side * w * 0.18 + 0.033, top + 0.034, o + 0.074);
    const h2 = facePoint(f, u + side * w * 0.18 + 0.02, top + 0.018, o + 0.074);
    beam(s, [at[0], h0[1], at[2]], h0, 0.0028, hex);
    beam(s, h0, h1, 0.0028, hex);
    beam(s, h1, h2, 0.0028, hex);
  } else {
    // A loaf with ears.
    const coat = [0x3a363c, 0xc9813f, 0x8f8a86, 0xe9dcc6][Math.floor(roll * 733) % 4]!;
    const d = 1;
    const body = (du: number, dy: number, r: number, ry: number): void => {
      const c = facePoint(f, u + side * w * 0.12 + du, top + dy, o + 0.07);
      s.blob(c[0], c[1], c[2], r, ry, r * 0.92, coat, d, undefined, 0, mixHex(coat, 0xffffff, 0.12));
    };
    body(0, 0.021, 0.034, 0.024);
    body(-side * 0.012, 0.022, 0.03, 0.022);
    const hu = u + side * w * 0.12 + side * 0.031;
    const hd = facePoint(f, hu, top + 0.044, o + 0.074);
    s.blob(hd[0], hd[1], hd[2], 0.0165, 0.015, 0.0155, coat, d);
    for (const k of [-1, 1] as const)
      facePoly(
        s,
        f,
        [
          [hu + k * 0.0135, top + 0.053],
          [hu + k * 0.0035, top + 0.057],
          [hu + k * 0.0115, top + 0.071],
        ],
        o + 0.079,
        coat,
      );
    const tail = facePoint(f, u + side * w * 0.12 - side * 0.03, top + 0.008, o + 0.098);
    const tip = facePoint(f, u + side * w * 0.12 + side * 0.022, top + 0.006, o + 0.103);
    beam(s, tail, tip, 0.005, coat);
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
  if (s.silent) {
    // Drawn for its random draws alone (the far level): the shutters' two rails.
    if (style.shutter !== null) for (let i = 0; i < 2; i++) vary(style.shutter, rnd, 2);
    return;
  }
  const fw = 0.035;
  const top = y + h / 2;
  const bot = y - h / 2;
  s.surface(SURFACE.plain);
  // The frame stands round the glass and proud of the wall; the pane is set back in it, on the wall.
  const look = paneLook(s, f, u, y, w, h, style);
  s.surface(SURFACE.woodGrain);
  frameRing(s, f, u - w / 2, bot, u + w / 2, top, fw, o, style.frame, style.arch === true);
  if (style.arch)
    frameArch(
      s,
      f,
      u,
      top,
      w / 2,
      fw,
      { back: o, leaf: o + GLASS_AT, front: o + FRAME_PROUD },
      style.frame,
      s.close ? 8 : 5,
    );
  s.glow(1).surface(SURFACE.glass);
  paneQuad(s, f, u - w / 2, bot, u + w / 2, top, o + GLASS_AT, look);
  if (style.arch) paneHead(s, f, u, top, w / 2, o + GLASS_AT, look, [u, y]);
  s.glow(0).surface(SURFACE.woodGrain);
  // Glazing bars, a little proud of the glass and behind the face of the frame. Leaded lights need none but
  // the one the two casements meet on.
  const [cols, rows] = look.glaze ? [w > 0.16 ? 2 : 1, 1] : (style.panes ?? [2, 2]);
  const bar = o + GLASS_AT + 0.012;
  for (let i = 1; i < cols; i++) {
    const mu = u - w / 2 + (w * i) / cols;
    const half = look.glaze ? 0.011 : 0.008;
    glazingBar(s, f, mu - half, bot, mu + half, top, o + GLASS_AT, bar, style.frame, true);
  }
  for (let j = 1; j < rows; j++) {
    const my = bot + (h * j) / rows;
    // A sash's meeting rail, where the two lights overlap, is the thick bar across its middle.
    const meet = style.sash === true && j * 2 === rows;
    const half = meet ? 0.015 : 0.008;
    glazingBar(
      s,
      f,
      u - w / 2,
      my - half,
      u + w / 2,
      my + half,
      o + GLASS_AT,
      bar + (meet ? 0.008 : 0.001),
      style.frame,
      false,
    );
  }
  // Sill and lintel. A sash has one of each on every window of a tall front, so its two leave out
  // the faces nobody sees (against the wall, and underneath); any window's do, but at the doorstep.
  const lean = style.sash === true || !s.close;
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
  if (!style.box && !style.arch && w > 0.15) sillThing(s, f, u, bot - fw + 0.004, w, o);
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
      // Ledges: two darker rails read as a ledged and braced shutter.
      const rail = vary(style.shutter, rnd, 2);
      rails.push(rail);
      if (s.close) openShutter(s, f, a, b, bot, top, o, style.shutter, rail, a < u);
      else {
        faceBox(s, f, a, bot, o + 0.005, b, top, o + 0.026, style.shutter, true);
        for (const ry of [bot + h * 0.2, top - h * 0.2])
          faceQuad(s, f, a, ry - 0.012, b, ry + 0.012, o + 0.028, rail);
      }
    }
    // A seam of light round the shut leaves, warm at night while a room is up behind them.
    s.glow(seamGlow(phase));
    faceQuad(s, f, u - w / 2 - fw - 0.006, bot - 0.01, u + w / 2 + fw + 0.006, top + 0.01, o + 0.042, SEAM);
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

/** The arch over a fanlight and the rays that hold its glass. */
function fanFrame(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  squash: number,
  o: number,
  hex: number,
): void {
  const out = outwardOf(f);
  const at = (a: number, rad: number, oo: number): V3 =>
    facePoint(f, u + Math.cos(a) * rad, y + Math.sin(a) * rad * squash, oo);
  const seg = 6;
  const front = o + 0.03;
  const inner = mixHex(hex, 0x3a3340, 0.16);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI;
    const a1 = ((i + 1) / seg) * Math.PI;
    s.quad(at(a0, r, front), at(a0, r + 0.036, front), at(a1, r + 0.036, front), at(a1, r, front), hex, out);
    const c = facePoint(f, 0, 0, 0);
    const q = facePoint(f, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0);
    const away: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
    s.quad(
      at(a0, r + 0.036, o),
      at(a1, r + 0.036, o),
      at(a1, r + 0.036, front),
      at(a0, r + 0.036, front),
      hex,
      away,
    );
    s.quad(at(a0, r, o), at(a1, r, o), at(a1, r, front), at(a0, r, front), inner, [
      -away[0],
      -away[1],
      -away[2],
    ]);
  }
  // Rays from a half round boss.
  for (const a of [0.25, 0.5, 0.75]) {
    const t = a * Math.PI;
    const dt = 0.006;
    const nu = -Math.sin(t) * dt;
    const ny = Math.cos(t) * dt;
    const b0 = [Math.cos(t) * r * 0.24, Math.sin(t) * r * 0.24 * squash] as const;
    const b1 = [Math.cos(t) * r, Math.sin(t) * r * squash] as const;
    const g = o + 0.014;
    s.quad(
      facePoint(f, u + b0[0] - nu, y + b0[1] - ny, g),
      facePoint(f, u + b0[0] + nu, y + b0[1] + ny, g),
      facePoint(f, u + b1[0] + nu, y + b1[1] + ny, g),
      facePoint(f, u + b1[0] - nu, y + b1[1] - ny, g),
      hex,
      out,
    );
  }
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * Math.PI;
    const a1 = ((i + 1) / 4) * Math.PI;
    s.tri(facePoint(f, u, y, o + 0.016), at(a0, r * 0.26, o + 0.016), at(a1, r * 0.26, o + 0.016), hex, out);
  }
}

// --- At the doorstep ----------------------------------------------------------------------------------
// What only shows within a few tiles of a door. None of it draws from a random stream, so the close level
// of a building is its near level with more on it.

/** A ring of round bar standing on a face (a handle, a knocker): `seg` lengths, square in section. */
function ringOn(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  o: number,
  r: number,
  t: number,
  hex: number,
  seg = 10,
): void {
  const lit = mixHex(hex, 0xffffff, 0.3);
  const out = outwardOf(f);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const at = (a: number, rad: number, oo: number): V3 =>
      facePoint(f, u + Math.sin(a) * rad, y - Math.cos(a) * rad, oo);
    s.quad(
      at(a0, r - t, o + t),
      at(a1, r - t, o + t),
      at(a1, r + t, o + t),
      at(a0, r + t, o + t),
      i > seg * 0.2 && i < seg * 0.8 ? lit : hex,
      out,
    );
    const m = (a0 + a1) / 2;
    const c = facePoint(f, 0, 0, 0);
    const q = facePoint(f, Math.sin(m), -Math.cos(m), 0);
    const away: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
    s.quad(at(a0, r + t, o - t), at(a1, r + t, o - t), at(a1, r + t, o + t), at(a0, r + t, o + t), hex, away);
    s.quad(at(a0, r - t, o - t), at(a1, r - t, o - t), at(a1, r - t, o + t), at(a0, r - t, o + t), hex, [
      -away[0],
      -away[1],
      -away[2],
    ]);
  }
}

/** The figures a sign painter puts on doors, as strokes in a box one wide and two high. */
const FIGURES: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.5, 2],
    [0.1, 1.6],
    [0, 1],
    [0.1, 0.4],
    [0.5, 0],
    [0.9, 0.4],
    [1, 1],
    [0.9, 1.6],
    [0.5, 2],
  ],
  [
    [0.15, 1.6],
    [0.55, 2],
    [0.55, 0],
  ],
  [
    [0.05, 1.55],
    [0.3, 1.95],
    [0.75, 1.95],
    [0.95, 1.5],
    [0.75, 1],
    [0, 0.05],
    [1, 0],
  ],
  [
    [0.05, 1.8],
    [0.5, 2],
    [0.9, 1.7],
    [0.8, 1.25],
    [0.4, 1.08],
    [0.85, 0.9],
    [1, 0.45],
    [0.6, 0],
    [0, 0.2],
  ],
  [
    [0.75, 0],
    [0.75, 2],
    [0, 0.6],
    [1, 0.6],
  ],
  [
    [0.95, 2],
    [0.2, 2],
    [0.1, 1.15],
    [0.6, 1.25],
    [1, 0.8],
    [0.85, 0.2],
    [0.45, 0],
    [0, 0.2],
  ],
  [
    [0.85, 1.9],
    [0.3, 1.5],
    [0, 0.7],
    [0.2, 0.1],
    [0.6, 0],
    [1, 0.4],
    [0.85, 0.95],
    [0.4, 1.05],
    [0.05, 0.7],
  ],
  [
    [0, 1.95],
    [1, 2],
    [0.4, 0],
  ],
  [
    [0.5, 1.05],
    [0.1, 1.4],
    [0.25, 1.9],
    [0.75, 1.9],
    [0.9, 1.4],
    [0.5, 1.05],
    [0, 0.55],
    [0.25, 0.02],
    [0.75, 0.02],
    [1, 0.55],
    [0.5, 1.05],
  ],
  [
    [0.95, 1.3],
    [0.6, 0.95],
    [0.15, 1.05],
    [0, 1.5],
    [0.3, 1.95],
    [0.75, 1.95],
    [0.95, 1.3],
    [0.8, 0.5],
    [0.3, 0],
  ],
];

/** A stroke of a brush on a face through `pts`, as wide as `t` either side. */
export function brushOn(
  s: ShapeBuilder,
  f: Face,
  pts: readonly (readonly [number, number])[],
  t: number,
  o: number,
  hex: number,
): void {
  const out = outwardOf(f);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    const l = Math.hypot(bx - ax, by - ay) || 1;
    // A little past each end, so that the strokes join without a gap at a corner.
    const ex = ((bx - ax) / l) * t * 0.5;
    const ey = ((by - ay) / l) * t * 0.5;
    const nx = (-(by - ay) / l) * t;
    const ny = ((bx - ax) / l) * t;
    s.quad(
      facePoint(f, ax - ex - nx, ay - ey - ny, o),
      facePoint(f, bx + ex - nx, by + ey - ny, o),
      facePoint(f, bx + ex + nx, by + ey + ny, o),
      facePoint(f, ax - ex + nx, ay - ey + ny, o),
      hex,
      out,
    );
  }
}

/** A number painted on a face, its middle at (u, y), `h` high. */
function numberOn(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  h: number,
  n: number,
  o: number,
  hex: number,
): void {
  const k = RIGHT[f.dir];
  const text = String(n);
  const step = h * 0.68;
  [...text].forEach((c, i) => {
    const x0 = (i - (text.length - 1) / 2) * step - h * 0.23;
    brushOn(
      s,
      f,
      FIGURES[Number(c)]!.map(([x, yy]) => [u + k * (x0 + x * h * 0.46), y - h / 2 + (yy * h) / 2] as const),
      h * 0.065,
      o,
      hex,
    );
  });
}

/** What an eye at the doorstep finds on a door: its knocker, its nails, its keyhole, a slot, its number. */
function leafClose(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  hex: number,
  kind: DoorKind,
  leaf: number,
  half: LeafHalf,
): void {
  const r = w / 2;
  const no = HOUSEHOLDS.get(s)?.no ?? 0;
  const foot = 0.03;
  const at = (k: number): number => foot + (h - foot) * k;
  const luma = (0.3 * ((hex >> 16) & 255) + 0.6 * ((hex >> 8) & 255) + 0.1 * (hex & 255)) / 255;
  const paint = luma < 0.55 ? 0xf1e4c4 : 0x2f2a33;
  const boards = kind !== 'panel';
  const front = leaf + (boards ? 0.006 : 0.004);
  const metal = boards ? DOOR_IRON : DOOR_BRASS;
  s.surface(SURFACE.wroughtIron);
  const nails = (ys: readonly number[]): void => {
    for (const yy of ys)
      for (const t of [0.12, 0.34, 0.56]) {
        const n = facePoint(f, u - r + w * t, yy, front + 0.006);
        s.blob(n[0], n[1], n[2], 0.0035, 0.0035, 0.0035, mixHex(DOOR_IRON, 0xffffff, 0.22), 0);
      }
  };
  if (half !== 'lower') {
    // The knocker: a boss, and the ring that hangs in it.
    const ky = at(boards ? 0.7 : 0.765);
    ringOn(s, f, u, ky - 0.018, front + 0.008, 0.017, 0.0035, metal);
    const b = facePoint(f, u, ky, front + 0.01);
    s.blob(b[0], b[1], b[2], 0.009, 0.009, 0.009, metal, 0);
    if (half === 'upper') nails([at(0.5) + 0.07, h - 0.07]);
    s.surface(SURFACE.plain);
    if (no > 0)
      numberOn(
        s,
        f,
        u,
        at(boards ? 0.83 : 0.87) - (kind === 'arched' ? 0.01 : 0),
        0.05,
        no,
        front + 0.003,
        paint,
      );
    s.surface(SURFACE.wroughtIron);
  }
  if (half !== 'upper') {
    const ku = u + r * (boards ? 0.66 : 0.84);
    const y = at(boards ? 0.42 : 0.4) - (boards ? 0.014 : 0.026);
    facePoly(
      s,
      f,
      [
        [ku - 0.003, y - 0.007],
        [ku + 0.003, y - 0.007],
        [ku + 0.002, y],
        [ku + 0.0035, y + 0.004],
        [ku, y + 0.007],
        [ku - 0.0035, y + 0.004],
        [ku - 0.002, y],
      ],
      front + 0.0045,
      DOOR_GAP,
    );
    if (boards) {
      ringOn(s, f, ku, at(0.42) - 0.008, front + 0.012, 0.013, 0.003, DOOR_IRON, 8);
      nails(
        half === 'lower'
          ? [foot + 0.07, at(0.5) - 0.07]
          : [foot + 0.1, (kind === 'arched' ? h - r : h) - 0.02],
      );
      // A slot for letters, low down.
      faceQuad(s, f, u - 0.03, at(0.3) - 0.008, u + 0.03, at(0.3) + 0.008, front + 0.002, DOOR_IRON);
      faceQuad(s, f, u - 0.023, at(0.3) - 0.003, u + 0.023, at(0.3) + 0.003, front + 0.003, DOOR_GAP);
    }
  }
  s.surface(SURFACE.timber);
}

/** What stands and lies on the step. */
function stepClose(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  kind: DoorKind,
  o: number,
): void {
  const r = w / 2;
  const leaf = Math.max(o + 0.008, DOOR_LEAF);
  const seed = HOUSEHOLDS.get(s)?.seed ?? 1;
  const roll = (k: number): number => spotHash(seed * 0.71 + k, u + k * 1.3, h);
  // A mat, a scraper for boots at one side, and what the morning left there.
  const top = 0.044;
  s.surface(SURFACE.cloth);
  const mat = [0xa9814e, 0x8d6a45, 0x9a5a48, 0x5f7a6a][Math.floor(roll(1) * 4)]!;
  const mz0 = leaf + 0.034;
  const mz1 = o + 0.158;
  if (mz1 - mz0 > 0.03 && kind !== 'double') {
    faceBox(s, f, u - r * 0.72, top - 0.004, mz0, u + r * 0.72, top + 0.007, mz1, mat);
    const flat = (u0: number, u1: number, a: number, b: number, c: number): void => {
      s.quad(
        facePoint(f, u0, top + 0.0078, a),
        facePoint(f, u1, top + 0.0078, a),
        facePoint(f, u1, top + 0.0078, b),
        facePoint(f, u0, top + 0.0078, b),
        c,
        [0, 1, 0],
      );
    };
    flat(u - r * 0.62, u + r * 0.62, mz0 + 0.009, mz1 - 0.009, mixHex(mat, 0x2b2430, 0.28));
    flat(u - r * 0.52, u + r * 0.52, mz0 + 0.016, mz1 - 0.016, mixHex(mat, 0xffffff, 0.12));
  }
  const side = roll(2) < 0.5 ? -1 : 1;
  const su = u + side * (r + 0.055);
  s.surface(SURFACE.wroughtIron);
  for (const d of [0.075, 0.145])
    faceBox(s, f, su - 0.004, top - 0.004, o + d - 0.004, su + 0.004, top + 0.034, o + d + 0.004, DOOR_IRON);
  faceBox(
    s,
    f,
    su - 0.002,
    top + 0.018,
    o + 0.075,
    su + 0.002,
    top + 0.026,
    o + 0.145,
    mixHex(DOOR_IRON, 0xffffff, 0.15),
  );
  const left = roll(3);
  const pu = u - side * (r + 0.045);
  if (left < 0.4) {
    // The milk.
    for (const [du, d] of [
      [0, 0.09],
      [side * 0.03, 0.12],
    ] as const) {
      const p = facePoint(f, pu + du, 0, o + d);
      s.surface(SURFACE.plain);
      s.cylinder(p[0], p[2], 0.0115, 0.0115, top, top + 0.034, 0xf3efe4, 7);
      s.cylinder(p[0], p[2], 0.0115, 0.006, top + 0.034, top + 0.05, 0xe6e6e0, 7);
      s.cylinder(
        p[0],
        p[2],
        0.0072,
        0.0072,
        top + 0.05,
        top + 0.056,
        [0xc4524a, 0x4f7a9a][Math.floor(roll(4) * 2)]!,
        7,
      );
    }
  } else if (left < 0.7) {
    // Boots, put out to dry.
    s.surface(SURFACE.cloth);
    const c = [0x5a4030, 0x3f4a3c, 0x33343c][Math.floor(roll(4) * 3)]!;
    for (const [i, du] of [-0.016, 0.016].entries()) {
      const p = facePoint(f, pu + du, 0, o + 0.085);
      const q = facePoint(f, pu + du * 1.3, 0, o + 0.115 + i * 0.006);
      s.cylinder(p[0], p[2], 0.0125, 0.0135, top, top + 0.05, c, 7);
      s.cylinder(p[0], p[2], 0.0105, 0.0105, top + 0.0495, top + 0.0505, mixHex(c, 0x000000, 0.5), 7);
      s.blob(q[0], top + 0.009, q[2], 0.0135, 0.0125, 0.0135, c, 1);
    }
  }
  s.surface(SURFACE.timber);
}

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
      if (s.close) stepClose(s, f, u, w, h, kind, o);
      if (extras.fanlight && !s.silent) {
        const fy = h + 0.04;
        const fr = r + 0.02;
        s.surface(SURFACE.plain);
        faceBox(s, f, u - fr - 0.03, fy - 0.01, o, u + fr + 0.03, fy + 0.02, o + 0.03, frame);
        // The light over the door: glass between rays, under a painted arch.
        const look = paneLook(s, f, u, fy, fr * 2, fr * 1.6, { dress: DRESS.hall, glaze: GLAZE.clear });
        s.glow(1).surface(SURFACE.glass);
        paneHead(s, f, u, fy + 0.02, fr - 0.01, o + 0.006, look, [u, fy + 0.02], 6, 0.8);
        s.glow(0).surface(SURFACE.plain);
        fanFrame(s, f, u, fy + 0.02, fr - 0.01, 0.8, o, frame);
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
      const d = Math.max(o + 0.012, DOOR_LEAF);
      faceQuad(s, f, u - r - 0.04, 0.03, u + r + 0.04, top + 0.04, d, frame);
      s.surface(SURFACE.timber);
      faceQuad(s, f, u - r, 0.04, u + r, top, d + 0.006, hex);
      if (extras.fanlight) {
        s.glow(1).surface(SURFACE.glass);
        const look = paneLook(s, f, u, h + 0.04, (r + 0.02) * 2, (r + 0.02) * 1.6, {
          dress: DRESS.hall,
          glaze: GLAZE.clear,
        });
        paneQuad(s, f, u - r, h + 0.06, u + r, h + 0.06 + r * 0.7, o + 0.016, look, [u, h + 0.06]);
        s.glow(0);
      }
      s.surface(SURFACE.plain);
    },
  );
}

/** The least a door's leaf stands out from the wall's plane: just clear of the plinth that runs behind it. */
const DOOR_LEAF = 0.053;

/** Iron, brass and the dark of a gap, on every door. */
const DOOR_IRON = 0x3d3b42;
const DOOR_BRASS = 0xd3a544;
const DOOR_GAP = 0x2b211f;

/** A flat shape on a face from its corners in order (convex), as a fan. */
export function facePoly(
  s: ShapeBuilder,
  f: Face,
  pts: readonly (readonly [number, number])[],
  o: number,
  hex: number,
): void {
  const out = outwardOf(f);
  const a = facePoint(f, pts[0]![0], pts[0]![1], o);
  for (let i = 1; i + 1 < pts.length; i++)
    s.tri(
      a,
      facePoint(f, pts[i]![0], pts[i]![1], o),
      facePoint(f, pts[i + 1]![0], pts[i + 1]![1], o),
      hex,
      out,
    );
}

/** A doorstep: one stone, hollowed in the middle and rounded at its lip by everybody who ever came in. */
function wornStep(s: ShapeBuilder, f: Face, u: number, half: number, o: number, depth = 0.17): void {
  const hex = palette.stone;
  const side: V3 = f.dir === 'z+' || f.dir === 'z-' ? [1, 0, 0] : [0, 0, 1];
  const out = outwardOf(f);
  const n = s.close ? 6 : 3;
  const dip = (t: number): number => 0.044 - 0.005 * (1 - (2 * t - 1) ** 2) ** 2;
  const lip = (t: number): number => depth - 0.006 * (2 * t - 1) ** 4;
  s.surface(SURFACE.stone);
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const u0 = u - half + 2 * half * t0;
    const u1 = u - half + 2 * half * t1;
    const pale = (t: number): number => 1 + 0.1 * (1 - (2 * t - 1) ** 2);
    const p = (uu: number, y: number, oo: number): V3 => facePoint(f, uu, y, o + oo);
    // The tread, paler where it is walked on; a soft lip; the riser.
    s.quadK(
      p(u0, dip(t0) + 0.002, 0),
      p(u1, dip(t1) + 0.002, 0),
      p(u1, dip(t1), lip(t1) - 0.006),
      p(u0, dip(t0), lip(t0) - 0.006),
      [0, 1, 0],
      hex,
      0.86,
      0.86,
      pale(t1),
      pale(t0),
    );
    s.quadK(
      p(u0, dip(t0), lip(t0) - 0.006),
      p(u1, dip(t1), lip(t1) - 0.006),
      p(u1, dip(t1) - 0.006, lip(t1)),
      p(u0, dip(t0) - 0.006, lip(t0)),
      [out[0], 1, out[2]],
      hex,
      pale(t0) + 0.05,
      pale(t1) + 0.05,
      1,
      1,
    );
    s.quadK(
      p(u0, dip(t0) - 0.006, lip(t0)),
      p(u1, dip(t1) - 0.006, lip(t1)),
      p(u1, 0, lip(t1)),
      p(u0, 0, lip(t0)),
      out,
      hex,
      0.94,
      0.94,
      0.72,
      0.72,
    );
  }
  for (const k of [-1, 1] as const) {
    const e = u + k * half;
    s.quad(
      facePoint(f, e, 0, o),
      facePoint(f, e, 0, o + lip(0)),
      facePoint(f, e, dip(0) - 0.006, o + lip(0)),
      facePoint(f, e, dip(0), o),
      mixHex(hex, 0x3a3340, 0.12),
      [side[0] * k, 0, side[2] * k],
    );
  }
}

/**
 * Boards side by side from `u0` to `u1`, standing on `y0` under the line `top`, over the dark of the gaps
 * between them. Every board is its own shade of the paint, and one of them has been replaced.
 */
function boardLeaf(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y0: number,
  top: (u: number) => number,
  o: number,
  hex: number,
  n: number,
  bend: boolean,
): void {
  const w = (u1 - u0) / n;
  const back: [number, number][] = [
    [u0, y0],
    [u1, y0],
  ];
  const steps = bend ? 6 : 1;
  for (let i = 0; i <= steps; i++) {
    const uu = u1 - ((u1 - u0) * i) / steps;
    back.push([uu, top(uu)]);
  }
  facePoly(s, f, back, o, mixHex(hex, DOOR_GAP, 0.72));
  const odd = Math.floor(spotHash(u0, u1, y0 + 7) * n);
  for (let i = 0; i < n; i++) {
    const a = u0 + w * i + (i === 0 ? 0 : 0.0035);
    const b = u0 + w * (i + 1) - (i === n - 1 ? 0 : 0.0035);
    const roll = spotHash(u0 + i * 0.31, y0, i + 0.5);
    const tone = mixHex(
      hex,
      roll < 0.5 ? 0x2b2430 : 0xffffff,
      i === odd ? 0.1 : 0.08 * Math.abs(roll - 0.5) * 2,
    );
    const m = (a + b) / 2;
    facePoly(
      s,
      f,
      bend
        ? [
            [a, y0],
            [b, y0],
            [b, top(b)],
            [m, top(m)],
            [a, top(a)],
          ]
        : [
            [a, y0],
            [b, y0],
            [b, top(b)],
            [a, top(a)],
          ],
      o + 0.006,
      tone,
    );
  }
}

/** A strap hinge: a long tapering tongue of iron from the jamb at `u0`, ending in a spear. */
function strapHinge(s: ShapeBuilder, f: Face, u0: number, len: number, y: number, o: number): void {
  const k = Math.sign(len);
  const e = u0 + len;
  s.surface(SURFACE.wroughtIron);
  facePoly(
    s,
    f,
    [
      [u0, y - 0.013],
      [e, y - 0.006],
      [e, y + 0.006],
      [u0, y + 0.013],
    ],
    o,
    DOOR_IRON,
  );
  facePoly(
    s,
    f,
    [
      [e - k * 0.004, y],
      [e + k * 0.012, y - 0.013],
      [e + k * 0.034, y],
      [e + k * 0.012, y + 0.013],
    ],
    o,
    DOOR_IRON,
  );
}

/** A raised panel in its molding: the upper edges in shade, the lower ones catching the light. */
function raisedPanel(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  y0: number,
  u1: number,
  y1: number,
  o: number,
  hex: number,
): void {
  const m = 0.013;
  const out = outwardOf(f);
  const dark = mixHex(hex, 0x241c30, 0.34);
  const pale = mixHex(hex, 0xffffff, 0.3);
  const p = facePoint;
  const [a, b, c, d] = [u0 + m, u1 - m, y0 + m, y1 - m];
  s.quad(p(f, u0, y1, o), p(f, u1, y1, o), p(f, b, d, o), p(f, a, d, o), dark, out);
  s.quad(p(f, u0, y0, o), p(f, u0, y1, o), p(f, a, d, o), p(f, a, c, o), dark, out);
  s.quad(p(f, u0, y0, o), p(f, a, c, o), p(f, b, c, o), p(f, u1, y0, o), pale, out);
  s.quad(p(f, u1, y0, o), p(f, b, c, o), p(f, b, d, o), p(f, u1, y1, o), pale, out);
  faceQuad(s, f, a, c, b, d, o, mixHex(hex, 0xffffff, 0.07));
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
  if (s.silent) return;
  const r = w / 2;
  const out = outwardOf(f);
  wornStep(s, f, u, r + 0.075, o);
  s.surface(SURFACE.timber);
  const foot = 0.03;
  if (kind === 'double') {
    const d = Math.max(o + 0.024, DOOR_LEAF);
    faceBox(s, f, u - r - 0.04, 0, o, u + r + 0.04, h + 0.04, d - 0.004, frame, true);
    for (const side of [-1, 1]) {
      const a = side < 0 ? u - r : u + 0.006;
      const b = side < 0 ? u - 0.006 : u + r;
      boardLeaf(s, f, a, b, foot, () => h, d, hex, Math.max(3, Math.round((b - a) / 0.075)), false);
      // The X brace of a barn door.
      const k = d + 0.012;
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
      faceBox(s, f, a, h - 0.05, d + 0.006, b, h - 0.02, d + 0.018, palette.white, true);
      faceBox(s, f, a, 0.04, d + 0.006, b, 0.07, d + 0.018, palette.white, true);
      for (const y of [0.14, h - 0.12]) strapHinge(s, f, side < 0 ? a : b, side * -0.12, y, d + 0.02);
      s.surface(SURFACE.timber);
    }
    return;
  }
  const leaf = Math.max(o + 0.008, DOOR_LEAF);
  const arched = kind === 'arched';
  const yr = arched ? h - r : h;
  s.surface(kind === 'panel' ? SURFACE.plain : SURFACE.timber);
  doorCase(s, f, u, r, yr, o, leaf, frame, arched);
  s.surface(SURFACE.timber);
  const mid = foot + (h - foot) * 0.5;
  const draw = (half: LeafHalf): void => {
    doorLeaf(s, f, u, w, h, hex, frame, kind, leaf, half);
    if (s.close) leafClose(s, f, u, w, h, hex, kind, leaf, half);
  };
  const home = HOUSEHOLDS.get(s);
  const phase = spotHash((home?.seed ?? 1) * 1.31, u + h, f.plane + FACE_DIRS.indexOf(f.dir) * 5.3);
  const dutch = kind === 'dutch';
  if (dutch) draw('lower');
  if (home?.use !== 'home' || phase >= DOORS_AJAR || s.glowNow !== 0) {
    draw(dutch ? 'upper' : 'whole');
    return;
  }
  // A door that stands ajar on a warm evening is drawn both ways, and the world material shows one or the
  // other (homeCodes.ts): shut, or swung out over the step with the lit hall behind it.
  s.glow(doorGlow(false, phase));
  draw(dutch ? 'upper' : 'whole');
  s.glow(doorGlow(true, phase)).surface(SURFACE.glass);
  const y0 = dutch ? mid : foot;
  const look: PaneLook = { w: w, h: yr - y0, dress: DRESS.hall, seed: Math.floor(phase * 97) % 32 };
  paneQuad(s, f, u - r, y0, u + r, yr, leaf, look);
  if (arched) paneHead(s, f, u, yr, r, leaf, look, [u, (y0 + yr) / 2], 6);
  s.surface(SURFACE.timber);
  const hinge = facePoint(f, u - r, 0, leaf);
  const open = dutch ? 1.5 + phase * 3 : 0.55 + phase * 2.4;
  s.swung(hinge[0], hinge[2], -RIGHT[f.dir] * open, () => {
    draw(dutch ? 'upper' : 'whole');
    // Its back and its edge, which only an open leaf shows.
    const top = arched ? yr + r * 0.55 : yr;
    faceBox(
      s,
      f,
      u - r + 0.004,
      y0,
      leaf - 0.016,
      u + r - (arched ? r * 0.12 : 0),
      top,
      leaf - 0.0005,
      mixHex(hex, 0x2b2430, 0.2),
    );
  });
  s.glow(0);
}

/** Which part of a door is drawn: a stable door is two leaves, one over the other. */
type LeafHalf = 'whole' | 'upper' | 'lower';

/** A door's leaf, `leaf` out from the wall: its boards or its panels, its straps and what one turns to open it. */
function doorLeaf(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  hex: number,
  frame: number,
  kind: DoorKind,
  leaf: number,
  half: LeafHalf,
): void {
  const r = w / 2;
  const foot = 0.03;
  const at = (k: number): number => foot + (h - foot) * k;
  if (kind === 'panel') {
    // Six panels (small, tall, tall in two columns).
    s.surface(SURFACE.plain);
    faceQuad(s, f, u - r, foot, u + r, h, leaf, hex);
    const rows: [number, number][] = [
      [0.1, 0.36],
      [0.44, 0.74],
      [0.79, 0.95],
    ];
    for (const side of [-1, 1])
      for (const [a, b] of rows)
        raisedPanel(
          s,
          f,
          u + (side < 0 ? -r + 0.024 : 0.013),
          at(a),
          u + (side < 0 ? -0.013 : r - 0.024),
          at(b),
          leaf + 0.004,
          hex,
        );
    // The letter slot in the middle rail, and a knob where the hand goes.
    faceQuad(s, f, u - 0.034, at(0.4) - 0.0095, u + 0.034, at(0.4) + 0.0095, leaf + 0.005, DOOR_BRASS);
    faceQuad(s, f, u - 0.026, at(0.4) - 0.0035, u + 0.026, at(0.4) + 0.0035, leaf + 0.007, DOOR_GAP);
    const k = facePoint(f, u + r * 0.84, at(0.4), leaf + 0.018);
    s.blob(k[0], k[1], k[2], 0.013, 0.013, 0.013, DOOR_BRASS, 0);
    s.surface(SURFACE.timber);
    return;
  }
  const arched = kind === 'arched';
  const yr = arched ? h - r : h;
  s.surface(SURFACE.timber);
  const top = (uu: number): number => (arched ? yr + Math.sqrt(Math.max(0, r * r - (uu - u) * (uu - u))) : h);
  const mid = at(0.5);
  if (half === 'upper') {
    boardLeaf(s, f, u - r, u + r, mid + 0.006, top, leaf, hex, 4, arched);
    for (const y of [mid + 0.07, h - 0.07]) strapHinge(s, f, u - r, w * 0.56, y, leaf + 0.009);
    s.surface(SURFACE.timber);
    return;
  }
  if (half === 'lower') {
    // The lower leaf, with a ledge to lean on.
    boardLeaf(s, f, u - r, u + r, foot, () => mid - 0.006, leaf, hex, 4, false);
    faceBox(s, f, u - r, mid - 0.018, leaf, u + r, mid, leaf + 0.03, frame, true);
    for (const y of [foot + 0.07, mid - 0.07]) strapHinge(s, f, u - r, w * 0.56, y, leaf + 0.009);
  } else {
    boardLeaf(s, f, u - r, u + r, foot, top, leaf, hex, 5, arched);
    for (const y of [foot + 0.1, yr - 0.02]) strapHinge(s, f, u - r, w * 0.66, y, leaf + 0.009);
  }
  // A plate and a ring to turn.
  s.surface(SURFACE.wroughtIron);
  const ku = u + r * 0.66;
  const ky = at(0.42);
  faceQuad(s, f, ku - 0.011, ky - 0.024, ku + 0.011, ky + 0.024, leaf + 0.009, DOOR_IRON);
  s.surface(SURFACE.plain);
  const k = facePoint(f, ku, ky + 0.004, leaf + 0.02);
  s.blob(k[0], k[1], k[2], 0.012, 0.014, 0.012, DOOR_BRASS, 0);
  s.surface(SURFACE.timber);
}

/** The frame a door hangs in: two jambs and a head (or an arch), standing out round a leaf set back in it. */
function doorCase(
  s: ShapeBuilder,
  f: Face,
  u: number,
  r: number,
  y: number,
  o: number,
  leaf: number,
  hex: number,
  arched: boolean,
): void {
  const fw = 0.042;
  const a = leaf + 0.026;
  const g = leaf - 0.002;
  const out = outwardOf(f);
  const side: V3 = f.dir === 'z+' || f.dir === 'z-' ? [1, 0, 0] : [0, 0, 1];
  const p = facePoint;
  const inner = mixHex(hex, 0x2c2430, 0.24);
  const yt = arched ? y : y + fw;
  for (const k of [-1, 1] as const) {
    const iu = u + k * r;
    const ou = u + k * (r + fw);
    const n: V3 = [side[0] * k, 0, side[2] * k];
    s.quad(p(f, iu, 0, a), p(f, ou, 0, a), p(f, ou, yt, a), p(f, iu, y, a), hex, out);
    s.quad(p(f, ou, 0, o), p(f, ou, yt, o), p(f, ou, yt, a), p(f, ou, 0, a), hex, n);
    s.quad(p(f, iu, 0, g), p(f, iu, y, g), p(f, iu, y, a), p(f, iu, 0, a), inner, [-n[0], 0, -n[2]]);
  }
  if (arched) {
    frameArch(s, f, u, y, r, fw, { back: o, leaf: g, front: a }, hex, s.close ? 10 : 6);
    return;
  }
  s.quad(p(f, u - r, y, a), p(f, u + r, y, a), p(f, u + r + fw, yt, a), p(f, u - r - fw, yt, a), hex, out);
  s.quad(
    p(f, u - r - fw, yt, o),
    p(f, u + r + fw, yt, o),
    p(f, u + r + fw, yt, a),
    p(f, u - r - fw, yt, a),
    hex,
    [0, 1, 0],
  );
  s.quad(p(f, u - r, y, g), p(f, u + r, y, g), p(f, u + r, y, a), p(f, u - r, y, a), inner, [0, -1, 0]);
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
  s.surface(SURFACE.cloth);
  // Canvas on a frame: it hangs a little between the wall and its bar, and more in the middle of a wide one.
  const sag = (t: number, k: number): number =>
    0.022 * Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(Math.PI * t));
  const at = (t: number, k: number): V3 =>
    facePoint(f, u0 + (u1 - u0) * t, y - drop * k - sag(t, k), depth * k);
  const under: V3 = [-out[0], -1, -out[2]];
  const up: V3 = [out[0], 1, out[2]];
  const K = [0, 0.36, 0.7, 1] as const;
  for (let i = 0; i < stripes; i++) {
    const t0 = i / stripes;
    const t1 = (i + 1) / stripes;
    const hex = i % 2 === 0 ? a : b;
    const shade = mixHex(hex, 0x3a3048, 0.24);
    for (let k = 0; k < 3; k++) {
      const q = [at(t0, K[k]!), at(t1, K[k]!), at(t1, K[k + 1]!), at(t0, K[k + 1]!)] as const;
      s.quad(q[0], q[1], q[2], q[3], hex, up);
      if (k !== 1) continue;
      s.quad(at(t0, 0), at(t1, 0), at(t1, 1), at(t0, 1), shade, under);
    }
    // The valance: a round scallop to a stripe, bound along its edge.
    const l = at(t0, 1);
    const r = at(t1, 1);
    const hang = (t: number): V3 => {
      const m = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      return [l[0] + (r[0] - l[0]) * t, l[1] - 0.022 - 0.036 * m, l[2] + (r[2] - l[2]) * t];
    };
    const cut = s.close ? [0, 0.12, 0.32, 0.5, 0.68, 0.88, 1] : [0, 0.25, 0.75, 1];
    const pts = cut.map(hang);
    for (let n = 0; n + 1 < pts.length; n++) {
      const tl: V3 = [l[0] + (r[0] - l[0]) * cut[n]!, l[1], l[2] + (r[2] - l[2]) * cut[n]!];
      const tr: V3 = [l[0] + (r[0] - l[0]) * cut[n + 1]!, l[1], l[2] + (r[2] - l[2]) * cut[n + 1]!];
      s.quad(tl, tr, pts[n + 1]!, pts[n]!, hex, out);
      s.quad(tl, tr, pts[n + 1]!, pts[n]!, shade, [-out[0], 0, -out[2]]);
    }
  }
  // The bar it is laced to and the two arms that hold it out.
  s.surface(SURFACE.wroughtIron);
  beam(
    s,
    facePoint(f, u0, y - drop, depth - 0.004),
    facePoint(f, u1, y - drop, depth - 0.004),
    0.007,
    DOOR_IRON,
  );
  for (const e of [u0 + 0.012, u1 - 0.012])
    beam(
      s,
      facePoint(f, e, y - drop - 0.09, 0.005),
      facePoint(f, e, y - drop, depth - 0.006),
      0.006,
      DOOR_IRON,
    );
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
