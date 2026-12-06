import { hash2 } from './coords';

/**
 * P6B: the valley's old field system, look only. A seeded patchwork cuts the open land into
 * fields in two steps, as land was enclosed: first the cells of a jittered grid of sites (the old
 * holdings, with wandering boundaries), then most holdings are cut again by one straight line or
 * two parallel ones (the later, ruled enclosures), which meet the old boundaries in T junctions.
 * Each field is pasture or a hay meadow (where the long grass stands) and a shade lighter or
 * darker than its neighbors, and every boundary is a hedge or, in stone country, a dry-stone wall.
 * A boundary always parts two fields, so the lines close into loops and never end in the middle of
 * a meadow (only the forest, the water and the village interrupt them). Everything here is a pure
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
}

const spot: FieldSpot = { a: 0, b: 0, c: 0, edge: 0 };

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
 * The boundary pieces that stand on a tile. Pieces sit every `PIECE` tiles along each line (a
 * holding's boundary, counted from the middle between its two sites; a split, counted from its
 * site), and a piece belongs to the tile its anchor falls in: a run comes out whole across tiles
 * and chunks with nothing doubled.
 */
export function edgePieces(tx: number, tz: number, out: EdgePiece[] = []): EdgePiece[] {
  out.length = 0;
  const px = tx + 0.5;
  const pz = tz + 0.5;
  fieldAt(px, pz, spot);
  const ids = [spot.a, spot.b, spot.c];
  // The old boundaries: no nearer than a tile and a half, none reaches this tile.
  if (spot.edge <= 1.5)
    for (let p = 0; p < 3; p++)
      for (let q = p + 1; q < 3; q++) {
        const lo = Math.min(ids[p]!, ids[q]!);
        const hi = Math.max(ids[p]!, ids[q]!);
        const ax = siteX(lo);
        const az = siteZ(lo);
        const bx = siteX(hi);
        const bz = siteZ(hi);
        const span = Math.hypot(bx - ax, bz - az);
        // Along the boundary: the sites' line turned a quarter.
        const ux = -(bz - az) / span;
        const uz = (bx - ax) / span;
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        const kind = edgeKind(mx, mz);
        const t = ((px - mx) * ux + (pz - mz) * uz) / PIECE;
        for (let k = Math.round(t) - 1; k <= Math.round(t) + 1; k++) {
          const x = mx + ux * k * PIECE;
          const z = mz + uz * k * PIECE;
          if (Math.floor(x) !== tx || Math.floor(z) !== tz) continue;
          // On the line the two sites are equally near; the piece stands only where no third
          // holding is nearer (past the corner the line belongs to others).
          fieldAt(x, z, probe);
          const pair = (probe.a === lo && probe.b === hi) || (probe.a === hi && probe.b === lo);
          if (!pair || yields(lo, hi, probe.c, probe.d!, x, z)) continue;
          out.push({ x, z, yaw: Math.atan2(-uz, ux), kind, lo, hi, k });
        }
      }
  // The splits of this holding (and of the next one, whose line may end on this tile).
  for (let p = 0; p < 2; p++) {
    const site = ids[p]!;
    const split = splitOf(site);
    const ux = -split.nz;
    const uz = split.nx;
    const d = across(site, split, px, pz);
    for (let i = 0; i < split.offsets.length; i++) {
      const o = split.offsets[i]!;
      if (Math.abs(d - o) > 1.5) continue;
      const ox = siteX(site) + split.nx * o;
      const oz = siteZ(site) + split.nz * o;
      const kind = edgeKind(ox, oz);
      const t = ((px - ox) * ux + (pz - oz) * uz) / PIECE;
      for (let k = Math.round(t) - 1; k <= Math.round(t) + 1; k++) {
        const x = ox + ux * k * PIECE;
        const z = oz + uz * k * PIECE;
        if (Math.floor(x) !== tx || Math.floor(z) !== tz) continue;
        // Inside its own holding, and short of the old boundary it runs up to.
        fieldAt(x, z, probe);
        if (probe.a !== site || probe.edge < 0.35) continue;
        out.push({ x, z, yaw: Math.atan2(-uz, ux), kind, lo: site, hi: -1 - i, k });
      }
    }
  }
  return out;
}

/** Whether a point further along a piece's line is still on that line (short of its end). */
export function onLine(p: EdgePiece, x: number, z: number): boolean {
  const f = fieldAt(x, z, probe);
  if (p.hi < 0) return f.a === p.lo && f.edge >= 0.35;
  return (f.a === p.lo && f.b === p.hi) || (f.a === p.hi && f.b === p.lo);
}
