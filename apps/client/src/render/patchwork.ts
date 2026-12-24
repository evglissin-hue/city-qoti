import { hash2 } from './coords';

/**
 * The valley's old field system, look only. A seeded patchwork cuts the open land into
 * fields in two steps, as land was enclosed: first the cells of a jittered grid of sites (the old
 * holdings, with wandering boundaries), then most holdings are cut again by one straight line or
 * two parallel ones (the later, ruled enclosures), which meet the old boundaries in T junctions.
 * Each field is pasture or a hay meadow (where the long grass stands) and a shade lighter or
 * darker than its neighbors. The fields only tint the ground now; what stands on the land is
 * the remnant of the old holdings' boundaries (`edgePieces`, below). Everything here is a pure
 * function of the tile, so both seats see the same land and no chunk needs its neighbors.
 */

/** The grid's pitch in tiles: a holding is about this wide, and its fields a half or a third of it. */
export const FIELD_PITCH = 23;
/** How far a site strays from its grid cell's middle (a share of the pitch, each way). */
const JITTER = 0.4;
/** Length of one boundary piece along its edge, in tiles (a hair under the kit's, so runs join). */
export const PIECE = 0.96;

export const EdgeKind = { open: 0, hedge: 1, wall: 2 } as const;
export type EdgeKind = (typeof EdgeKind)[keyof typeof EdgeKind];

/** Sites are named by their grid cell; cells from -2 on, so the map's rim has neighbors. */
const SPAN = 64;
const siteId = (gx: number, gz: number): number => (gz + 4) * SPAN + gx + 4;
const siteX = (id: number): number => {
  const gx = (id % SPAN) - 4;
  const gz = Math.floor(id / SPAN) - 4;
  return (gx + 0.5 + (hash2(gx, gz, 701) - 0.5) * 2 * JITTER) * FIELD_PITCH;
};
const siteZ = (id: number): number => {
  const gx = (id % SPAN) - 4;
  const gz = Math.floor(id / SPAN) - 4;
  return (gz + 0.5 + (hash2(gx, gz, 702) - 0.5) * 2 * JITTER) * FIELD_PITCH;
};

export interface FieldSpot {
  /** The field this point lies in (its site), and the two next nearest. */
  a: number;
  b: number;
  c: number;
  /** Tiles from the point to the boundary with field `b`. */
  edge: number;
  /** The fourth nearest holding (set by `fieldAt`). */
  d?: number;
}

/** The field at a point (tiles, fractional), with its nearest neighbors. */
export function fieldAt(x: number, z: number, out?: FieldSpot): FieldSpot {
  const gx = Math.floor(x / FIELD_PITCH);
  const gz = Math.floor(z / FIELD_PITCH);
  let a = -1;
  let b = -1;
  let c = -1;
  let e = -1;
  let da = Infinity;
  let db = Infinity;
  let dc = Infinity;
  let de = Infinity;
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const id = siteId(gx + i, gz + j);
      const dx = siteX(id) - x;
      const dz = siteZ(id) - z;
      const d = dx * dx + dz * dz;
      if (d < da) {
        e = c;
        de = dc;
        c = b;
        dc = db;
        b = a;
        db = da;
        a = id;
        da = d;
      } else if (d < db) {
        e = c;
        de = dc;
        c = b;
        dc = db;
        b = id;
        db = d;
      } else if (d < dc) {
        e = c;
        de = dc;
        c = id;
        dc = d;
      } else if (d < de) {
        e = id;
        de = d;
      }
    }
  const span = Math.hypot(siteX(b) - siteX(a), siteZ(b) - siteZ(a));
  const spot = out ?? { a: 0, b: 0, c: 0, edge: 0 };
  spot.a = a;
  spot.b = b;
  spot.c = c;
  spot.d = e;
  spot.edge = (db - da) / (2 * span);
  return spot;
}

const scratch: FieldSpot = { a: 0, b: 0, c: 0, edge: 0 };

/** How a holding is cut into fields: lines across it at `offsets` (tiles from its site along the normal). */
interface Split {
  nx: number;
  nz: number;
  offsets: readonly number[];
}

const NONE: readonly number[] = [];
/** The narrowest field a cut may leave beside the boundary it runs along, in tiles. */
const SLIVER = 4;
const splits = new Map<number, Split>();
const raws = new Map<number, Split>();
const probe: FieldSpot = { a: 0, b: 0, c: 0, edge: 0 };

function rawSplit(site: number): Split {
  let s = raws.get(site);
  if (!s) {
    const gx = (site % SPAN) - 4;
    const gz = Math.floor(site / SPAN) - 4;
    // The cut runs along the holding's nearest boundary (so across the line to its nearest
    // neighbor), a little askew: it meets the other boundaries squarely and never shadows one.
    let nx = 1;
    let nz = 0;
    let near = Infinity;
    for (let j = -2; j <= 2; j++)
      for (let i = -2; i <= 2; i++) {
        if (!i && !j) continue;
        const other = siteId(gx + i, gz + j);
        const dx = siteX(other) - siteX(site);
        const dz = siteZ(other) - siteZ(site);
        const d = Math.hypot(dx, dz);
        if (d < near) {
          near = d;
          nx = dx / d;
          nz = dz / d;
        }
      }
    const skew = (hash2(gx, gz, 703) - 0.5) * 0.5;
    const c = Math.cos(skew);
    const k = Math.sin(skew);
    const h = hash2(gx, gz, 704);
    const shift = (hash2(gx, gz, 705) - 0.5) * FIELD_PITCH * 0.12;
    const third = FIELD_PITCH * (0.15 + hash2(gx, gz, 706) * 0.05);
    const wanted = h < 0.24 ? NONE : h < 0.82 ? [shift] : [shift - third, shift + third];
    // A cut keeps well clear of the boundary it runs along (no slivers).
    const offsets = wanted.filter((o) => Math.abs(o) < near / 2 - SLIVER);
    s = { nx: nx * c - nz * k, nz: nx * k + nz * c, offsets };
    raws.set(site, s);
  }
  return s;
}

/** Tiles kept between a cut's end and any other meeting of lines, so every meeting is a T or an old corner. */
const MEETING = 4.5;

/**
 * Whether a cut's end is clean: where it runs into the holding's boundary there is no old corner
 * close by, and the neighbor's own cuts (the lower site's stand, the higher's give way) do not
 * arrive at the same spot from the other side. Otherwise the lines would cross in an X.
 */
function cleanEnd(site: number, split: Split, o: number, dir: number): boolean {
  const ux = -split.nz * dir;
  const uz = split.nx * dir;
  const ox = siteX(site) + split.nx * o;
  const oz = siteZ(site) + split.nz * o;
  for (let t = 0.5; t < FIELD_PITCH * 3; t += 0.5) {
    const x = ox + ux * t;
    const z = oz + uz * t;
    const f = fieldAt(x, z, probe);
    if (f.a === site) continue;
    // Past the boundary: `f.a` is the neighbor, and the third nearest holding tells how near a corner is.
    const other = f.b === site ? f.c : f.b;
    const dx = siteX(other) - siteX(site);
    const dz = siteZ(other) - siteZ(site);
    const corner =
      ((x - siteX(other)) ** 2 + (z - siteZ(other)) ** 2 - (x - siteX(site)) ** 2 - (z - siteZ(site)) ** 2) /
      (2 * Math.hypot(dx, dz));
    if (corner < MEETING) return false;
    if (f.a < site) {
      const theirs = rawSplit(f.a);
      const d = across(f.a, theirs, x, z);
      for (const p of theirs.offsets) if (Math.abs(d - p) < MEETING) return false;
    }
    return true;
  }
  return true;
}

function splitOf(site: number): Split {
  let s = splits.get(site);
  if (!s) {
    const raw = rawSplit(site);
    const offsets = raw.offsets.filter((o) => cleanEnd(site, raw, o, 1) && cleanEnd(site, raw, o, -1));
    s = offsets.length === raw.offsets.length ? raw : { nx: raw.nx, nz: raw.nz, offsets };
    splits.set(site, s);
  }
  return s;
}

/** Signed tiles from a point to a holding's site along its split normal. */
function across(site: number, split: Split, x: number, z: number): number {
  return (x - siteX(site)) * split.nx + (z - siteZ(site)) * split.nz;
}

/** The field at a point: its holding and which part of it, as one id. */
function fieldId(f: FieldSpot, x: number, z: number): number {
  const split = splitOf(f.a);
  const d = across(f.a, split, x, z);
  let part = 0;
  for (const o of split.offsets) if (d > o) part++;
  return f.a * 4 + part;
}

/** Tiles from a point to the nearest boundary of its field. */
function boundaryDistance(f: FieldSpot, x: number, z: number): number {
  const split = splitOf(f.a);
  const d = across(f.a, split, x, z);
  let near = f.edge;
  for (const o of split.offsets) near = Math.min(near, Math.abs(d - o));
  return near;
}

/** Whether a field is a hay meadow (about three in ten; the rest is pasture). */
export function isHay(field: number): boolean {
  return hash2(field % 1024, Math.floor(field / 1024), 711) < 0.3;
}

/** How a field is worked at a point. */
export interface FieldRows {
  field: number;
  /** The way its rows run (unit), as its later hedges did. */
  ux: number;
  uz: number;
  /** Tiles from its holding's middle to the point, along the rows and across them. */
  along: number;
  across: number;
}

/** The rows of the field at a point (tiles, fractional). */
export function fieldRows(x: number, z: number): FieldRows {
  const f = fieldAt(x, z, scratch);
  const split = splitOf(f.a);
  const dx = x - siteX(f.a);
  const dz = z - siteZ(f.a);
  return {
    field: fieldId(f, x, z),
    ux: -split.nz,
    uz: split.nx,
    along: dz * split.nx - dx * split.nz,
    across: dx * split.nx + dz * split.nz,
  };
}

/** The field a tile's middle lies in. */
export function fieldOfTile(x: number, z: number): number {
  return fieldId(fieldAt(x + 0.5, z + 0.5, scratch), x + 0.5, z + 0.5);
}

/**
 * How much of a hay meadow a tile is (0 to 1): all of one inside a hay field, easing to nothing
 * over the last tile and a half before its boundary (the headland).
 */
export function hayAmount(x: number, z: number): number {
  const f = fieldAt(x + 0.5, z + 0.5, scratch);
  if (!isHay(fieldId(f, x + 0.5, z + 0.5))) return 0;
  const t = Math.min(1, Math.max(0, (boundaryDistance(f, x + 0.5, z + 0.5) - 0.3) / 1.4));
  return t * t * (3 - 2 * t);
}

/**
 * A field's shade at a tile: -1 (a touch darker) to 1 (a touch lighter), easing to none at its
 * boundary. Value only, never hue: the soil's richness owns the grass's hue. About one pasture in
 * six is freshly mown, in faint stripes a tile wide along one side.
 */
export function fieldTone(x: number, z: number): number {
  const f = fieldAt(x + 0.5, z + 0.5, scratch);
  const id = fieldId(f, x + 0.5, z + 0.5);
  // Neutral at the boundary itself, so no step shows where a hedge has given way.
  const t = Math.min(1, Math.max(0, (boundaryDistance(f, x + 0.5, z + 0.5) - 0.3) / 1.7));
  const ease = t * t * (3 - 2 * t);
  const fx = id % 1024;
  const fz = Math.floor(id / 1024);
  const kind = hash2(fx, fz, 713);
  if (!isHay(id) && kind < 0.17) {
    const stripe = ((kind < 0.085 ? x : z) & 1) === 0 ? 1 : -1;
    return (0.45 + stripe * 0.3) * ease;
  }
  return (hash2(fx, fz, 712) * 2 - 1) * ease;
}

/** What stands on a boundary: a hedge, or a wall in stone country (districts, as walls come in life). */
export function edgeKind(x: number, z: number): EdgeKind {
  return stony(x, z) ? EdgeKind.wall : EdgeKind.hedge;
}

/** Stone country: where the boundaries are walls (about a quarter of the valley, in districts). */
function stony(x: number, z: number): boolean {
  const fx = x / 46;
  const fz = z / 46;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const ux = fx - ix;
  const uz = fz - iz;
  const sx = ux * ux * (3 - 2 * ux);
  const sz = uz * uz * (3 - 2 * uz);
  const p = hash2(ix, iz, 731);
  const q = hash2(ix + 1, iz, 731);
  const r = hash2(ix, iz + 1, 731);
  const s = hash2(ix + 1, iz + 1, 731);
  return p + (q - p) * sx + (r - p) * sz + (p - q - r + s) * sx * sz > 0.62;
}

/**
 * What is left of the old boundaries. The valley was farmed long ago and let go: about a third
 * of the holdings' boundaries still stand in part, none of the later ruled cuts do, and every line
 * that stands wanders a tile or more off true, is gone for about half its length in long gaps, and
 * in stone country stands only as short stretches of wall, some of it tumbled.
 */

/** The share of the old holdings' boundaries that still stand somewhere along their length. */
export const KEEP = 0.34;
/** How far a line wanders off true (tiles, at most), and over what length it sways (tiles). */
export const SWAY = 1.8;
const SWAY_LEN = 10;
/** Shorter kinks on top of the sway, and shorter wiggles on those (tiles off, tiles long). */
const KINK = 0.5;
const KINK_LEN = 3.0;
const WIGGLE = 0.22;
const WIGGLE_LEN = 4.6;
/** A piece's own small step off the line and turn, so no two neighbors line up exactly. */
const JOG = 0.1;
const TWIST = 0.16;
/** The length over which a line comes and goes (tiles), and the cut above which a hedge stands. */
const GAP_LEN = 6.5;
const HEDGE_STANDS = 0.5;
/** A wall stands in shorter stretches: a higher cut, then four to ten pieces of each stretch. */
const WALL_STANDS = 0.56;
export const WALL_MIN = 4;
export const WALL_MAX = 10;
/** The share of a wall's pieces that have tumbled. */
const FALLEN = 0.18;
/** How far a tile may lie from a line's true course and still hold one of its pieces. */
const REACH_TILES = 1.5 + SWAY + KINK + WIGGLE + JOG;

export interface EdgePiece {
  /** Where the piece stands (tiles) and how it is turned (radians about y, its length along the line). */
  x: number;
  z: number;
  yaw: number;
  kind: EdgeKind;
  /** Its line (two numbers that name it, for seeded choices) and its place along it. */
  lo: number;
  hi: number;
  k: number;
  /** How deep into a standing stretch the piece is (0 at a ragged end, 1 in its thickest middle). */
  body: number;
  /** A wall piece that has tumbled into the grass. */
  fallen: boolean;
}

/** Smooth value noise along a line (0 to 1): `s` in units of its wavelength. */
function along(line: number, s: number, salt: number): number {
  const i = Math.floor(s);
  const f = s - i;
  const e = f * f * (3 - 2 * f);
  const a = hash2(line, i, salt);
  return a + (hash2(line, i + 1, salt) - a) * e;
}

/** Tiles off true at `s` tiles along a line: its sway and its kinks. */
export function lineOffset(line: number, s: number): number {
  return (
    SWAY * (2 * along(line, s / SWAY_LEN, 752) - 1) +
    KINK * (2 * along(line, s / KINK_LEN, 753) - 1) +
    // A slow swing that never runs flat for long, its pace a little different on every line.
    WIGGLE *
      Math.sin(
        (s / (WIGGLE_LEN * (0.85 + 0.3 * hash2(line, 0, 756)))) * 6.2832 + hash2(line, 1, 756) * 6.2832,
      )
  );
}

/** Whether a line stands at all (about a third do), from its two holdings. */
export function lineKept(lo: number, hi: number): boolean {
  return hash2(lo, hi, 760) < KEEP;
}

/** One number naming a line, for the noise along it. */
export function lineId(lo: number, hi: number): number {
  return lo * 4099 + hi;
}

/** How much a line stands at piece `k` (0 or less: gone). */
function standing(line: number, k: number, wall: boolean): number {
  const cut = wall ? WALL_STANDS : HEDGE_STANDS;
  return (along(line, (k * PIECE) / GAP_LEN, 754) - cut) / (1 - cut);
}

/** Whether a line's piece `k` stands (before the tile, the corners and the clear bands have their say). */
export function pieceStands(line: number, k: number, wall: boolean): boolean {
  return wall ? wallStands(line, k) : standing(line, k, false) > 0;
}

/** Whether a wall stands at piece `k`: inside a stretch long enough, and within four to ten pieces of it. */
function wallStands(line: number, k: number): boolean {
  if (standing(line, k, true) <= 0) return false;
  let k0 = k;
  while (k - k0 < 80 && standing(line, k0 - 1, true) > 0) k0--;
  let k1 = k;
  while (k1 - k < 80 && standing(line, k1 + 1, true) > 0) k1++;
  if (k1 - k0 + 1 < WALL_MIN) return false;
  const cap = WALL_MIN + Math.floor(hash2(line, k0, 765) * (WALL_MAX - WALL_MIN + 1));
  // The stretch that stands sits somewhere along the run the noise allows, not always at its start.
  const room = k1 - k0 + 1 - cap;
  const start = k0 + (room > 0 ? Math.floor(hash2(line, k0, 766) * (room + 1)) : 0);
  return k >= start && k < start + cap;
}

const spot: FieldSpot = { a: 0, b: 0, c: 0, edge: 0 };
const ids = [0, 0, 0, 0];

/**
 * Where four holdings meet at almost one point their four boundaries would cross in an X. One of
 * the four (the one between the highest site and the higher of its two neighbors there) stops
 * short of the meeting, which leaves an old three-way corner and a gap like a gateway.
 */
/** How far short of a four-way meeting the yielding line stops: a gateway's width. */
const GATEWAY = 2.2;

function yields(lo: number, hi: number, c: number, d: number, x: number, z: number): boolean {
  const near = (id: number): number => Math.hypot(siteX(id) - x, siteZ(id) - z);
  // Tiles from the piece to where the fourth holding's ground begins: far means an ordinary corner.
  const base = near(lo);
  const span = Math.hypot(siteX(d) - siteX(lo), siteZ(d) - siteZ(lo));
  if ((near(d) ** 2 - base ** 2) / (2 * span) > GATEWAY) return false;
  const top = Math.max(lo, hi, c, d);
  if (hi !== top) return false;
  // Of the other three, the one across the meeting from the highest is the farthest from it.
  let across = -1;
  let far = -1;
  for (const id of [lo, c, d]) {
    const gap = Math.hypot(siteX(id) - siteX(top), siteZ(id) - siteZ(top));
    if (gap > far) {
      far = gap;
      across = id;
    }
  }
  let partner = -1;
  for (const id of [lo, c, d]) if (id !== across) partner = Math.max(partner, id);
  return lo === partner;
}

/**
 * The remnant pieces that stand on a tile. Along each kept boundary a piece is due every `PIECE`
 * tiles (counted from the middle between its two sites); it stands where the line still stands
 * there, is moved off the true line by the line's wander, and belongs to the tile it is moved into:
 * a run comes out whole across tiles and chunks with nothing doubled.
 */
export function edgePieces(tx: number, tz: number, out: EdgePiece[] = []): EdgePiece[] {
  out.length = 0;
  const px = tx + 0.5;
  const pz = tz + 0.5;
  fieldAt(px, pz, spot);
  ids[0] = spot.a;
  ids[1] = spot.b;
  ids[2] = spot.c;
  ids[3] = spot.d!;
  for (let p = 0; p < 4; p++)
    for (let q = p + 1; q < 4; q++) {
      const lo = Math.min(ids[p]!, ids[q]!);
      const hi = Math.max(ids[p]!, ids[q]!);
      if (!lineKept(lo, hi)) continue;
      const ax = siteX(lo);
      const az = siteZ(lo);
      const bx = siteX(hi);
      const bz = siteZ(hi);
      const span = Math.hypot(bx - ax, bz - az);
      // Across the boundary (from lo to hi) and along it (the sites' line turned a quarter).
      const nx = (bx - ax) / span;
      const nz = (bz - az) / span;
      const ux = -nz;
      const uz = nx;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      if (Math.abs((px - mx) * nx + (pz - mz) * nz) > REACH_TILES) continue;
      const kind = edgeKind(mx, mz);
      const wall = kind === EdgeKind.wall;
      const line = lineId(lo, hi);
      const t = ((px - mx) * ux + (pz - mz) * uz) / PIECE;
      for (let k = Math.round(t) - 1; k <= Math.round(t) + 1; k++) {
        const s = k * PIECE;
        const body = standing(line, k, wall);
        if (body <= 0 || (wall && !wallStands(line, k))) continue;
        const off = lineOffset(line, s) + (hash2(line, k, 767) - 0.5) * 2 * JOG;
        const x = mx + ux * s + nx * off;
        const z = mz + uz * s + nz * off;
        if (Math.floor(x) !== tx || Math.floor(z) !== tz) continue;
        // On the true line the two sites are equally near; a piece is due only where no third
        // holding is nearer (past the corner the line belongs to others).
        const x0 = mx + ux * s;
        const z0 = mz + uz * s;
        fieldAt(x0, z0, probe);
        const pair = (probe.a === lo && probe.b === hi) || (probe.a === hi && probe.b === lo);
        if (!pair || yields(lo, hi, probe.c, probe.d!, x0, z0)) continue;
        // Turned along the wandering line, with a twist of its own.
        const slope = (lineOffset(line, s + PIECE * 0.5) - lineOffset(line, s - PIECE * 0.5)) / PIECE;
        const dx = ux + nx * slope;
        const dz = uz + nz * slope;
        const yaw = Math.atan2(-dz, dx) + (hash2(line, k, 768) - 0.5) * 2 * TWIST * (wall ? 0.5 : 1);
        const fallen = wall && hash2(line, k, 769) < FALLEN;
        out.push({ x, z, yaw, kind, lo, hi, k, body: Math.min(1, body), fallen });
      }
    }
  return out;
}
