// The dressing resolver (docs/spec/20-architecture.md, V3 contracts). A pure function from a
// building's shared state, the rules (packages/content/src/dressingRules.ts) and the plot's anchors
// (anchors.ts) to the pieces on its plot, in kit-local space. Deterministic from its inputs alone, so
// both seats draw the same plot and an unchanged building gives the same list.
import { isAjar, isDoor } from './homeCodes';
import { isPaneCode } from './panes';
import {
  DRESSING_MAX_PER_RULE,
  DRESSING_STATS,
  type DressingAnchor,
  type DressingChoice,
  type DressingCount,
  type DressingKind,
  type DressingRule,
  type DressingSeason,
  type DressingStat,
  type DressingTier,
  type DressingWeather,
} from '@qoti/content';
import type { BufferGeometry } from 'three';
import { ANCHOR_NAMES, type GroundBox } from './anchors';
import type { AnchorPoint, AnchorRect, AnchorRun, KitAnchors } from './kits/types';

/**
 * What the resolver knows about one building, built by the dressing layer from the Mirror (shared
 * state only). `kind` is null for anything the dressing leaves alone (roads, walls, wells).
 */
export interface DressingSubject {
  /** The building's id: placements are keyed by it. */
  id: number;
  /** Its def id. */
  def: string;
  kind: DressingKind | null;
  trade?: string;
  /** 1 to 3 for a business; 1 otherwise. */
  level: number;
  /** R2's place kind; absent on `main` (a gap until R2X). */
  place?: string;
  /** The household's tier, for a home with one. */
  tier?: DressingTier;
  season: DressingSeason;
  /** A master works here (`BuildingView.master`); only rules with `who.master` read it. */
  master?: boolean;
  /** The weather at the door (wet or dry); absent reads as dry. */
  weather?: DressingWeather;
  /** The stats a rule may scale with (`DRESSING_STATS`); a missing one reads as 0. */
  stats: Readonly<Partial<Record<DressingStat, number>>>;
  /** A home's seasonal dressing as its players chose it; absent is the household's whim. */
  dressing?: DressingChoice;
}

/** One piece on a plot, in kit-local space (the same space as the kit's `build` and anchors). */
export interface Placement {
  /** The rule that placed it. */
  rule: string;
  /** The anchor it was set at (the layer's fit and ground logic read it); absent on older lists. */
  anchor?: DressingAnchor;
  kit: string;
  params?: Readonly<Record<string, number | string | boolean>>;
  /** On the ground at y = 0 for yard, garden, front, walls, eaves and door; sills sit at their height. */
  at: [number, number, number];
  /** Turn about +y in radians; 0 faces +z (the street), as a kit's entrance does. */
  yaw: number;
  /** About 0.9 to 1.1, so a row of the same piece does not look stamped. */
  scale: number;
  /** A per-piece seed for the kit's own variation. */
  seed: number;
}

/**
 * A piece's params for one building. A string param written `'$trade'` reads the building's
 * trade (its def when it has none), so one rule can paint each trade's own emblem; every other value
 * passes through unchanged.
 */
export function paramsFor(
  params: Readonly<Record<string, number | string | boolean>>,
  s: DressingSubject,
): Readonly<Record<string, number | string | boolean>> {
  let out: Record<string, number | string | boolean> | null = null;
  for (const [k, v] of Object.entries(params)) {
    if (v !== '$trade') continue;
    out ??= { ...params };
    out[k] = s.trade ?? s.def;
  }
  return out ?? params;
}

/** A 32-bit integer hash of two values (the resolver's only source of variety). */
export function mix32(a: number, b: number): number {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A small seeded stream, 0 (inclusive) to 1 (exclusive). */
function stream(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when the rule dresses this building. */
export function matches(rule: DressingRule, s: DressingSubject): boolean {
  const w = rule.who;
  if (s.kind === null) return false;
  if (w.kind && !w.kind.includes(s.kind)) return false;
  if (w.def && !w.def.includes(s.def)) return false;
  if (w.trade && (s.trade === undefined || !w.trade.includes(s.trade))) return false;
  if (w.minLevel !== undefined && s.level < w.minLevel) return false;
  if (w.place && (s.place === undefined || !w.place.includes(s.place))) return false;
  if (w.tier && (s.tier === undefined || !w.tier.includes(s.tier))) return false;
  if (w.season && !w.season.includes(s.season)) return false;
  // A rule that names `master` dresses only a building with one; the rest never read the field.
  if (w.master && !s.master) return false;
  // The household's signs, by its stats; the doorstep in the wet.
  for (const [stat, least] of w.atLeast ?? []) if ((s.stats[stat] ?? 0) < least) return false;
  for (const [stat, bound] of w.below ?? []) if ((s.stats[stat] ?? 0) >= bound) return false;
  if (w.weather && !w.weather.includes(s.weather ?? 'dry')) return false;
  // The seasonal sets follow the players' choice: plain wears none, the front set only on 'front'.
  if (rule.set && (s.dressing === 'plain' || (rule.set === 'front' && s.dressing !== 'front'))) return false;
  return true;
}

/**
 * True when a players' choice puts this rule on the home whatever its chance (a `door` rule
 * under 'door' or 'front', a `front` rule under 'front').
 */
export function chosen(rule: DressingRule, s: DressingSubject): boolean {
  return !!rule.set && (s.dressing === 'door' || s.dressing === 'front');
}

/** How many points a point anchor has on this plot (0 for a rect or a run). */
function pointCount(anchor: DressingAnchor, a: KitAnchors): number {
  if (anchor === 'door') return a.door ? 1 : 0;
  if (anchor === 'sills') return a.sills?.length ?? 0;
  if (anchor === 'eaves') return a.eaves?.length ?? 0;
  return 0;
}

/** How many pieces a count gives for this building: bounded by `max` and `DRESSING_MAX_PER_RULE`. */
export function dressingCount(c: DressingCount, s: DressingSubject): number {
  const stat = c.stat ? (s.stats[c.stat] ?? 0) : 0;
  const n = Math.floor(c.base + (c.perUnit ?? 0) * stat);
  return Math.max(0, Math.min(n, c.max, DRESSING_MAX_PER_RULE));
}

function yawOf(f: readonly [number, number]): number {
  return Math.atan2(f[0], f[1]);
}

function inRect(r: AnchorRect, u: number, v: number): [number, number, number] {
  // u runs across (at right angles to facing), v along it; both -0.5 to 0.5 of the rect.
  const [fx, fz] = r.facing;
  const ax = fz;
  const az = -fx;
  const x = r.center[0] + ax * u * r.size[0] + fx * v * r.size[1];
  const z = r.center[2] + az * u * r.size[0] + fz * v * r.size[1];
  return [x, r.center[1], z];
}

function onRun(r: AnchorRun, t: number): [number, number, number] {
  return [
    r.start[0] + (r.end[0] - r.start[0]) * t,
    r.start[1] + (r.end[1] - r.start[1]) * t,
    r.start[2] + (r.end[2] - r.start[2]) * t,
  ];
}

/**
 * The pieces on one building's plot: each rule that matches, in table order, puts its count of its
 * piece at its anchor (spread through a rect, spaced along runs, dealt round points), jittered by a
 * stream from `seed`, the building's id and the rule's seed. A rule whose anchor the plot lacks puts
 * nothing. Pure: equal inputs give equal output.
 */
export function resolveDressing(
  subject: DressingSubject,
  rules: readonly DressingRule[],
  anchors: KitAnchors,
  seed: number,
): Placement[] {
  const out: Placement[] = [];
  if (subject.kind === null) return out;
  for (const rule of rules) {
    if (!matches(rule, subject)) continue;
    const base = mix32(mix32(seed, subject.id), rule.seed);
    const rnd = stream(base);
    // The roll is always drawn, so a chosen set leaves every later number as it was.
    if (rule.chance !== undefined && rnd() >= rule.chance && !chosen(rule, subject)) continue;
    const n = rule.count.perPoint
      ? Math.min(pointCount(rule.anchor, anchors), rule.count.max, DRESSING_MAX_PER_RULE)
      : dressingCount(rule.count, subject);
    if (n === 0) continue;
    const put = (at: [number, number, number], yaw: number, i: number): void => {
      out.push({
        rule: rule.id,
        anchor: rule.anchor,
        kit: rule.piece.kit,
        ...(rule.piece.params ? { params: paramsFor(rule.piece.params, subject) } : {}),
        at,
        yaw,
        scale: 0.9 + rnd() * 0.2,
        seed: mix32(base, i),
      });
    };
    placeAt(rule.anchor, anchors, n, rnd, put);
  }
  return out;
}

function placeAt(
  anchor: DressingAnchor,
  a: KitAnchors,
  n: number,
  rnd: () => number,
  put: (at: [number, number, number], yaw: number, i: number) => void,
): void {
  const rect =
    anchor === 'yard' ? a.yard : anchor === 'front' ? a.front : anchor === 'garden' ? a.garden : null;
  if (rect !== null) {
    if (!rect) return;
    for (let i = 0; i < n; i++) {
      // Jittered cells across the rect, so pieces spread rather than heap.
      const u = (i + 0.2 + rnd() * 0.6) / n - 0.5;
      const v = (rnd() - 0.5) * 0.6;
      put(inRect(rect, u, v), yawOf(rect.facing) + (rnd() - 0.5) * 0.5, i);
    }
    return;
  }
  if (anchor === 'walls') {
    const runs = a.walls;
    if (!runs?.length) return;
    for (let i = 0; i < n; i++) {
      const run = runs[i % runs.length]!;
      const k = Math.floor(i / runs.length);
      const per = Math.ceil((n - (i % runs.length)) / runs.length);
      put(onRun(run, (k + 0.5) / per), yawOf(run.facing), i);
    }
    return;
  }
  const points: readonly AnchorPoint[] | undefined =
    anchor === 'door' ? (a.door ? [a.door] : undefined) : anchor === 'sills' ? a.sills : a.eaves;
  if (!points?.length) return;
  for (let i = 0; i < n; i++) {
    const p = points[i % points.length]!;
    // Repeats at one point step sideways along its face, alternating left and right.
    const k = Math.floor(i / points.length);
    const side = k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * 0.22;
    const [fx, fz] = p.facing;
    put([p.at[0] + fz * side, p.at[1], p.at[2] - fx * side], yawOf(p.facing), i);
  }
}

/**
 * A key that changes exactly when a subject's resolver input changes, for the layer's per-building
 * cache (an unchanged building keeps its placements).
 */
export function subjectKey(s: DressingSubject): string {
  let stats = '';
  for (const d of DRESSING_STATS) stats += `${s.stats[d.id] ?? 0},`;
  return `${s.def}|${s.kind ?? '-'}|${s.trade ?? ''}|${s.level}|${s.place ?? ''}|${s.tier ?? ''}|${s.season}|${s.master ? 'm' : ''}|${s.weather ?? ''}|${stats}|${s.dressing ?? ''}`;
}

/** The rules a preset draws: Low ('some') keeps only signs and stock piles (`low`), the rest all. */
export function rulesFor(level: 'some' | 'all', rules: readonly DressingRule[]): readonly DressingRule[] {
  return level === 'all' ? rules : rules.filter((r) => r.low);
}

/**
 * What is wrong with a rules table, one line each (empty when it is sound): unknown kits, anchors or
 * stats, counts out of bounds, duplicate ids, a chance outside 0 to 1. Tests run it on the shipped
 * table and on bad rules, so a bad rule fails CI.
 */
export function validateDressingRules(
  rules: readonly DressingRule[],
  isKit: (id: string) => boolean,
  isTrade: (id: string) => boolean = () => true,
  isDef: (id: string) => boolean = () => true,
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const seeds = new Set<number>();
  const stats = new Set<string>(DRESSING_STATS.map((d) => d.id));
  const anchors = new Set<string>(ANCHOR_NAMES);
  for (const r of rules) {
    const at = `rule ${r.id}`;
    if (ids.has(r.id)) errors.push(`${at}: duplicate id`);
    ids.add(r.id);
    if (seeds.has(r.seed)) errors.push(`${at}: seed ${r.seed} is another rule's`);
    seeds.add(r.seed);
    if (!isKit(r.piece.kit)) errors.push(`${at}: no kit ${r.piece.kit}`);
    if (!anchors.has(r.anchor)) errors.push(`${at}: no anchor ${r.anchor}`);
    const c = r.count;
    if (c.stat !== undefined && !stats.has(c.stat)) errors.push(`${at}: no stat ${c.stat}`);
    if (c.stat === undefined && c.perUnit) errors.push(`${at}: perUnit without a stat`);
    if (!(c.base >= 0) || !(c.max >= 1) || c.max > DRESSING_MAX_PER_RULE || c.base > c.max)
      errors.push(`${at}: count out of bounds (base ${c.base}, max ${c.max})`);
    if (r.chance !== undefined && !(r.chance > 0 && r.chance <= 1)) errors.push(`${at}: chance ${r.chance}`);
    for (const t of r.who.trade ?? []) if (!isTrade(t)) errors.push(`${at}: no trade ${t}`);
    for (const d of r.who.def ?? []) if (!isDef(d)) errors.push(`${at}: no building ${d}`);
    // `master` only narrows: a rule that sets it sets it true (false would be every building).
    if (r.who.master !== undefined && r.who.master !== true)
      errors.push(`${at}: master must be true when set`);
    if (r.who.minLevel !== undefined && !(r.who.minLevel >= 1 && r.who.minLevel <= 3))
      errors.push(`${at}: minLevel ${r.who.minLevel}`);
    // The stat bounds name known stats.
    for (const [stat] of [...(r.who.atLeast ?? []), ...(r.who.below ?? [])])
      if (!stats.has(stat)) errors.push(`${at}: no stat ${stat}`);
    for (const w of r.who.weather ?? [])
      if (w !== 'wet' && w !== 'dry') errors.push(`${at}: no weather ${w}`);
    // One per point is for point anchors; a set is 'door' or 'front'.
    if (c.perPoint && r.anchor !== 'door' && r.anchor !== 'sills' && r.anchor !== 'eaves')
      errors.push(`${at}: perPoint on ${r.anchor}`);
    if (r.set !== undefined && r.set !== 'door' && r.set !== 'front') errors.push(`${at}: set ${r.set}`);
  }
  return errors;
}

// --- clearance. Derived anchors only guess where a house's walls stand, and a building kit
// carries its own props, so a resolved piece can land in a wall or on a porch. The layer measures
// the geometry the buildings layer draws and fits every piece to it. ---------------------------------

/** Cells a tile in a clearance grid. */
export const CLEAR_CELLS = 8;
/** Height of one band, in tiles; 16 bands cover 0 to 1.6. */
export const CLEAR_BAND = 0.1;
const BANDS = 16;
/** Triangles wholly below this are ground patches, doorsteps and flagstones, not obstacles (a piece may stand on a path). */
const GROUND_PATCH = 0.07;

/** Which 0.1 tile height bands the kit's own triangles occupy, per cell of a plot's ground. */
export interface Clearance {
  /** The grid's origin (in cells) and size in cells; a cell is 1/8 tile. */
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  cells: Uint16Array;
}

/** A piece's near geometry's bounds (unscaled, kit-local): its footprint and height. */
export interface PieceBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  height: number;
}

function bandMask(lo: number, hi: number): number {
  const l = Math.max(0, lo);
  const h = Math.min(BANDS - 1, hi);
  if (h < l) return 0;
  return ((1 << (h + 1)) - 1) & ~((1 << l) - 1) & 0xffff;
}

/**
 * The clearance grid of a kit's geometry over its plot `size` (or `extent`, a ground box that may
 * be wider when the lot is): each cell a 16-bit mask of the height bands the triangles occupy.
 * Pure; the caller caches it.
 */
export function clearanceOf(
  geometry: BufferGeometry,
  size: readonly [number, number],
  extent?: GroundBox,
): Clearance {
  const [ex0, ez0, ex1, ez1] = extent ?? [0, 0, size[0], size[1]];
  const x0 = Math.floor(Math.min(ex0, 0) * CLEAR_CELLS);
  const z0 = Math.floor(Math.min(ez0, 0) * CLEAR_CELLS);
  const nx = Math.max(1, Math.ceil(Math.max(ex1, size[0]) * CLEAR_CELLS) - x0);
  const nz = Math.max(1, Math.ceil(Math.max(ez1, size[1]) * CLEAR_CELLS) - z0);
  const cells = new Uint16Array(nx * nz);
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index ? index.count : pos.count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t);
    const b = at(t + 1);
    const c = at(t + 2);
    const ymin = Math.min(pos.getY(a), pos.getY(b), pos.getY(c));
    const ymax = Math.max(pos.getY(a), pos.getY(b), pos.getY(c));
    if (ymax < GROUND_PATCH || ymin >= BANDS * CLEAR_BAND) continue;
    // A flat face (a top) belongs to the band just under it; a tall one to every band it spans.
    const flat = ymax - ymin < 1e-5;
    const lo = flat ? Math.floor(ymin / CLEAR_BAND - 1e-5) : Math.floor(ymin / CLEAR_BAND + 1e-5);
    const mask = bandMask(lo, flat ? lo : Math.max(lo, Math.floor(ymax / CLEAR_BAND - 1e-5)));
    const xmin = Math.min(pos.getX(a), pos.getX(b), pos.getX(c));
    const xmax = Math.max(pos.getX(a), pos.getX(b), pos.getX(c));
    const zmin = Math.min(pos.getZ(a), pos.getZ(b), pos.getZ(c));
    const zmax = Math.max(pos.getZ(a), pos.getZ(b), pos.getZ(c));
    const ix0 = Math.floor(xmin * CLEAR_CELLS + 1e-5);
    const iz0 = Math.floor(zmin * CLEAR_CELLS + 1e-5);
    const ix1 = Math.max(ix0, Math.ceil(xmax * CLEAR_CELLS - 1e-5) - 1);
    const iz1 = Math.max(iz0, Math.ceil(zmax * CLEAR_CELLS - 1e-5) - 1);
    for (let iz = Math.max(0, iz0 - z0); iz <= Math.min(nz - 1, iz1 - z0); iz++)
      for (let ix = Math.max(0, ix0 - x0); ix <= Math.min(nx - 1, ix1 - x0); ix++)
        cells[iz * nx + ix]! |= mask;
  }
  return { x0, z0, nx, nz, cells };
}

/** A copy of a clearance grid, for the per-plot mask the placed pieces mark into. */
export function cloneClearance(c: Clearance): Clearance {
  return { ...c, cells: new Uint16Array(c.cells) };
}

/** A piece's near geometry's xz bounds and height. */
export function boundsOf(geometry: BufferGeometry): PieceBounds {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  if (!b) return { x0: -0.1, z0: -0.1, x1: 0.1, z1: 0.1, height: 0.2 };
  return { x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, height: Math.max(0, b.max.y) };
}

/** A piece's footprint on the plot (the box round its turned, scaled bounds), kit-local. */
export function footprintOf(p: Placement, b: PieceBounds): GroundBox {
  const cos = Math.cos(p.yaw);
  const sin = Math.sin(p.yaw);
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [cx, cz] of [
    [b.x0, b.z0],
    [b.x1, b.z0],
    [b.x0, b.z1],
    [b.x1, b.z1],
  ] as const) {
    const sx = cx * p.scale;
    const sz = cz * p.scale;
    const x = p.at[0] + sx * cos + sz * sin;
    const z = p.at[2] - sx * sin + sz * cos;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return [x0, z0, x1, z1];
}

/** The bands a piece itself occupies: from 0.02 above where it stands to its top. */
function spanMask(p: Placement, b: PieceBounds): number {
  const lo = Math.floor((p.at[1] + 0.02) / CLEAR_BAND + 1e-6);
  const hi = Math.floor((p.at[1] + b.height * p.scale) / CLEAR_BAND - 1e-6);
  return bandMask(lo, Math.max(lo, hi));
}

function cellRange(c: Clearance, box: GroundBox): [number, number, number, number] {
  const ix0 = Math.floor(box[0] * CLEAR_CELLS + 1e-5);
  const iz0 = Math.floor(box[1] * CLEAR_CELLS + 1e-5);
  return [
    ix0 - c.x0,
    iz0 - c.z0,
    Math.max(ix0, Math.ceil(box[2] * CLEAR_CELLS - 1e-5) - 1) - c.x0,
    Math.max(iz0, Math.ceil(box[3] * CLEAR_CELLS - 1e-5) - 1) - c.z0,
  ];
}

/** True when a cell under `box` has a band of `mask` set. Cells off the grid are clear. */
function hits(c: Clearance, box: GroundBox, mask: number): boolean {
  if (mask === 0) return false;
  const [ix0, iz0, ix1, iz1] = cellRange(c, box);
  for (let iz = Math.max(0, iz0); iz <= Math.min(c.nz - 1, iz1); iz++)
    for (let ix = Math.max(0, ix0); ix <= Math.min(c.nx - 1, ix1); ix++)
      if ((c.cells[iz * c.nx + ix]! & mask) !== 0) return true;
  return false;
}

/**
 * True when the kit's geometry (or a placed piece) fills any cell under `box` between heights
 * `y0` and `y1` (a door or a wall, for a wreath to hang on).
 */
export function solidAt(c: Clearance, box: GroundBox, y0: number, y1: number): boolean {
  const lo = Math.floor(y0 / CLEAR_BAND + 1e-6);
  const hi = Math.floor(y1 / CLEAR_BAND - 1e-6);
  return hits(c, box, bandMask(lo, Math.max(lo, hi)));
}

/** Marks a placed piece's footprint into a (per-plot) clearance grid, so later pieces keep off it. */
export function markPlacement(c: Clearance, p: Placement, b: PieceBounds): void {
  const mask = spanMask(p, b);
  if (mask === 0) return;
  const [ix0, iz0, ix1, iz1] = cellRange(c, footprintOf(p, b));
  for (let iz = Math.max(0, iz0); iz <= Math.min(c.nz - 1, iz1); iz++)
    for (let ix = Math.max(0, ix0); ix <= Math.min(c.nx - 1, ix1); ix++) c.cells[iz * c.nx + ix]! |= mask;
}

/** Half the door corridor's width, tiles. */
export const DOOR_HALF = 0.25;
/** How far a front or doorstep piece may overhang the lot's front edge (onto the verge). */
export const FRONT_OVERHANG = 0.15;
/** How far an awning may reach out past the lot's front edge. */
export const AWNING_OVERHANG = 0.45;
const SNAP_STEP = 1 / 16;
const SNAP_REACH = 1;
const SHIFTS = [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4] as const;

/** The door corridor: from just behind the door anchor straight out to the lot's edge. */
export function doorCorridor(door: AnchorPoint, lot: GroundBox): GroundBox {
  const [fx, fz] = door.facing;
  const [dx, , dz] = door.at;
  if (Math.abs(fz) >= Math.abs(fx)) {
    const out = fz >= 0 ? Math.max(lot[3], dz) + 0.5 : Math.min(lot[1], dz) - 0.5;
    const back = dz - (fz >= 0 ? 0.6 : -0.6);
    return [dx - DOOR_HALF, Math.min(out, back), dx + DOOR_HALF, Math.max(out, back)];
  }
  const out = fx >= 0 ? Math.max(lot[2], dx) + 0.5 : Math.min(lot[0], dx) - 0.5;
  const back = dx - (fx >= 0 ? 0.6 : -0.6);
  return [Math.min(out, back), dz - DOOR_HALF, Math.max(out, back), dz + DOOR_HALF];
}

function overlaps(a: GroundBox, b: GroundBox): boolean {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

/** True for a piece that stands against a wall, and so snaps to it. */
function snaps(p: Placement): boolean {
  // Doorstep pieces (boots, churns) stand against the front wall beside the door; a sign stays
  // out by the path, where it can be read.
  if (p.anchor === 'door') return p.kit !== 'yard-sign' && p.kit !== 'master-sign';
  return p.anchor === 'eaves' || p.anchor === 'sills' || p.anchor === 'front' || p.kit === 'yard-awning';
}

/**
 * True when a piece stands clear: inside the lot (a front piece may overhang its front edge by
 * `FRONT_OVERHANG`), off the door corridor and over no band of its own height that `clear` has set.
 */
export function placementFree(
  q: Placement,
  bounds: PieceBounds,
  clear: Clearance,
  lot: GroundBox,
  lane: GroundBox | null,
  mask: number = spanMask(q, bounds),
): boolean {
  const over = q.anchor === 'front' || q.anchor === 'door';
  // An awning is meant to reach out over the verge, so a shop on a plot that is only its footprint
  // may still hang one.
  const reach = q.kit === 'yard-awning' ? AWNING_OVERHANG : FRONT_OVERHANG;
  const room: GroundBox = [lot[0], lot[1], lot[2], over ? lot[3] + reach : lot[3]];
  const b = footprintOf(q, bounds);
  const inside =
    b[0] >= room[0] - 1e-6 && b[1] >= room[1] - 1e-6 && b[2] <= room[2] + 1e-6 && b[3] <= room[3] + 1e-6;
  return inside && !(lane && overlaps(b, lane)) && !hits(clear, b, mask);
}

/**
 * Moves a piece to the nearest clear spot, or returns null to drop it. `bounds` is the piece's near
 * geometry's (`boundsOf`), `clear` the plot's clearance with the pieces placed so far marked in
 * (`markPlacement`), `lot` the box the piece must stay in (a front piece may overhang its front edge
 * by `FRONT_OVERHANG`) and `door` the door anchor, whose corridor stays free. Candidates in order:
 * as placed, then sideways along the anchor by 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, then beside the
 * door; wall pieces (eaves, sills, front, awnings) first snap to the wall. Deterministic.
 */
export function fitPlacement(
  p: Placement,
  bounds: PieceBounds,
  clear: Clearance,
  lot: GroundBox,
  door?: AnchorPoint,
): Placement | null {
  const fitted = fitTurned(p, bounds, clear, lot, door);
  if (fitted || !(p.anchor === 'front' || p.anchor === 'door')) return fitted;
  // A table set a little askew has a deeper footprint than the strip of verge in front of a
  // shop's wall (a quarter turn of jitter on half a tile of table adds a tenth of a tile of depth):
  // when it finds no spot as turned, stand it square to the facade.
  const sx = Math.sin(p.yaw);
  const sz = Math.cos(p.yaw);
  const square =
    Math.abs(sx) > Math.abs(sz) ? Math.atan2(Math.sign(sx), 0) : Math.atan2(0, Math.sign(sz) || 1);
  return Math.abs(square - p.yaw) < 1e-9 ? null : fitTurned({ ...p, yaw: square }, bounds, clear, lot, door);
}

function fitTurned(
  p: Placement,
  bounds: PieceBounds,
  clear: Clearance,
  lot: GroundBox,
  door?: AnchorPoint,
): Placement | null {
  // The piece's facing, turned to the nearest axis: marches and sideways moves run along it.
  const sx = Math.sin(p.yaw);
  const sz = Math.cos(p.yaw);
  const [fx, fz]: [number, number] =
    Math.abs(sx) > Math.abs(sz) ? [Math.sign(sx), 0] : [0, Math.sign(sz) || 1];
  const ax = fz;
  const az = -fx;
  const mask = spanMask(p, bounds);
  const lane = door ? doorCorridor(door, lot) : null;
  const moved = (x: number, z: number): Placement => ({ ...p, at: [x, p.at[1], z] });
  const free = (q: Placement): boolean => placementFree(q, bounds, clear, lot, lane, mask);

  /** March to the wall behind the piece (-facing), or out of what it stands in (+facing). */
  function snap(x: number, z: number): [number, number] | null {
    if (!free(moved(x, z))) {
      for (let i = 1; i <= 8; i++) {
        const nx = x + fx * i * SNAP_STEP;
        const nz = z + fz * i * SNAP_STEP;
        if (free(moved(nx, nz))) return [nx, nz];
      }
      // The steps may jump a strip as narrow as the piece; stand it flush with the front edge.
      if (fz > 0 && (p.anchor === 'front' || p.anchor === 'door')) {
        const out =
          lot[3] +
          (p.kit === 'yard-awning' ? AWNING_OVERHANG : FRONT_OVERHANG) -
          footprintOf(moved(x, z), bounds)[3];
        if (out > 0 && out <= SNAP_REACH && free(moved(x, z + out))) return [x, z + out];
      }
      return null;
    }
    const max = SNAP_REACH / SNAP_STEP;
    let n = 0;
    while (n < max && free(moved(x - fx * (n + 1) * SNAP_STEP, z - fz * (n + 1) * SNAP_STEP))) n++;
    // No wall within reach: stay where the anchor put it.
    return n >= max ? [x, z] : [x - fx * n * SNAP_STEP, z - fz * n * SNAP_STEP];
  }

  const tries: [number, number][] = SHIFTS.map((s) => [p.at[0] + ax * s, p.at[2] + az * s]);
  if (door) {
    // Beside the door: just clear of its corridor on either side.
    const half =
      Math.max(
        Math.abs(bounds.x0) * p.scale,
        Math.abs(bounds.x1) * p.scale,
        Math.abs(bounds.z0) * p.scale,
        Math.abs(bounds.z1) * p.scale,
      ) +
      DOOR_HALF +
      0.04;
    const shift = door.at[0] * ax + door.at[2] * az - (p.at[0] * ax + p.at[2] * az);
    for (const s of [1, -1])
      tries.push([p.at[0] + ax * (shift + s * half), p.at[2] + az * (shift + s * half)]);
  }
  for (const [x, z] of tries) {
    if (snaps(p)) {
      const at = snap(x, z);
      if (at && free(moved(at[0], at[1]))) return moved(at[0], at[1]);
    } else if (free(moved(x, z))) return moved(x, z);
  }
  return null;
}

// --- The eaves line. A garland or a lantern string hangs along the front's eaves, which stand
// anywhere from three quarters of a tile (a cottage) to two and more (a town house), so the layer
// measures them on the geometry the buildings layer draws, as it measures the facade for a sign. ---

/** Cells a tile across and up the eaves grid. */
const EAVES_CX = 16;
const EAVES_CY = 32;
/** How high the grid reaches, tiles. */
const EAVES_HEIGHT = 3.4;
/** The least run a garland is hung on, tiles. */
export const EAVES_MIN_RUN = 0.5;
/** How many of the likeliest front walls are tried before a front is said to have no eaves. */
const EAVES_TRIES = 6;

/** Where the front's eaves run: from x0 to x1 at height y, the wall's face at depth z (kit-local). */
export interface EavesLine {
  x0: number;
  x1: number;
  y: number;
  z: number;
}

/**
 * The front eaves of a kit's geometry over a plot `width` tiles wide (the street face at +z), or
 * null when it has none to hang a garland on. The faces that look at the street are drawn into a
 * depth grid (the nearest wins), keeping how steep each is. The front wall is the depth most of the
 * ground floor's cells share; each column climbs from the ground floor while it stays on that wall
 * (windows sit a little in, boxes and frames a little out) and stops at the first roof or open sky:
 * its eave. The line's height is the eave most columns share (a porch roof over the door is lower,
 * a gable's peak higher), and it runs along the widest stretch of columns that reach it. Pure.
 */
export function eavesLineOf(geometry: BufferGeometry, width: number): EavesLine | null {
  const nx = Math.max(1, Math.round(width * EAVES_CX));
  const ny = Math.round(EAVES_HEIGHT * EAVES_CY);
  const zBuf = new Float32Array(nx * ny).fill(-Infinity);
  const steep = new Uint8Array(nx * ny);
  const opening = new Uint8Array(nx * ny);
  const pos = geometry.getAttribute('position');
  const glow = geometry.getAttribute('glow');
  const color = geometry.getAttribute('color');
  const index = geometry.getIndex();
  const count = index ? index.count : pos.count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t);
    const b = at(t + 1);
    const c = at(t + 2);
    // (A door's open leaf is not wall, and is only there on a warm evening.)
    if (glow && isAjar(glow.getX(a))) continue;
    const ax = pos.getX(a);
    const ay = pos.getY(a);
    const az = pos.getZ(a);
    const bx = pos.getX(b);
    const by = pos.getY(b);
    const bz = pos.getZ(b);
    const cx = pos.getX(c);
    const cy = pos.getY(c);
    const cz = pos.getZ(c);
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const nxx = uy * vz - uz * vy;
    const nyy = uz * vx - ux * vz;
    const nzz = ux * vy - uy * vx;
    const len = Math.sqrt(nxx * nxx + nyy * nyy + nzz * nzz);
    if (len < 1e-12 || nzz / len < 0.2) continue;
    // A face that leans back more than a little is a roof (or a sill's slope), not wall.
    const roof = Math.abs(nyy / len) > 0.35 ? 1 : 0;
    const hole = (color && isPaneCode(color.getX(a))) || (glow && isDoor(glow.getX(a))) ? 1 : 0;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) * EAVES_CX));
    const i1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, cx) * EAVES_CX));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, cy) * EAVES_CY));
    const j1 = Math.min(ny - 1, Math.ceil(Math.max(ay, by, cy) * EAVES_CY));
    for (let j = j0; j <= j1; j++) {
      const y = (j + 0.5) / EAVES_CY;
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / EAVES_CX;
        const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
        const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
        const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
        if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue;
        const z = az + (nxx * (ax - x) + nyy * (ay - y)) / nzz;
        const k = j * nx + i;
        if (z > zBuf[k]!) {
          zBuf[k] = z;
          steep[k] = roof;
          opening[k] = hole;
        }
      }
    }
  }
  // The front wall: the depth most of the ground floor's upright cells share (to a hundredth), the
  // nearer the street the better. Glass and doors have no say in it: a bay's panes are one great sheet,
  // and stand well out from the wall.
  const votes = new Map<number, number>();
  for (let j = Math.round(0.2 * EAVES_CY); j < Math.round(0.6 * EAVES_CY); j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (zBuf[k] === -Infinity || steep[k] || opening[k]) continue;
      const key = Math.round(zBuf[k]! * 100);
      votes.set(key, (votes.get(key) ?? 0) + 1);
    }
  // Where nothing hangs over the likeliest depth (a shop's awning is the most of its front), the next.
  const likely = [...votes].sort((p, q) => q[1] * q[0] - p[1] * p[0] || q[0] - p[0]);
  for (const [key] of likely.slice(0, EAVES_TRIES)) {
    const line = eavesOver(zBuf, steep, nx, ny, key / 100);
    if (line) return line;
  }
  return null;
}

/** The front eaves over the wall at depth `wall`, of the front as `eavesLineOf` measured it. */
function eavesOver(
  zBuf: Float32Array,
  steep: Uint8Array,
  nx: number,
  ny: number,
  wall: number,
): EavesLine | null {
  const onWall = (k: number): boolean =>
    zBuf[k] !== -Infinity && !steep[k] && zBuf[k]! >= wall - 0.08 && zBuf[k]! <= wall + 0.16;
  // An upper floor may stand out over the street (a jetty) or behind a ledge: still wall.
  const upper = (k: number): boolean =>
    zBuf[k] !== -Infinity && !steep[k] && zBuf[k]! >= wall - 0.08 && zBuf[k]! <= wall + 0.4;
  // Each column on the front wall at the ground floor has its eave over the topmost wall cell in it
  // (a porch roof or a jetty's underside on the way up does not end the wall).
  const start = Math.round(0.4 * EAVES_CY);
  const eave = new Int32Array(nx).fill(-1);
  for (let i = 0; i < nx; i++) {
    if (!onWall(start * nx + i)) continue;
    let top = start;
    for (let j = start + 1; j < ny; j++) if (upper(j * nx + i)) top = j;
    if (top + 1 < ny) eave[i] = top + 1;
  }
  const rows = new Map<number, number>();
  for (const j of eave) if (j >= 0) rows.set(j, (rows.get(j) ?? 0) + 1);
  let row = -1;
  let best = 0;
  for (const [j, n] of rows) if (n > best || (n === best && j < row)) [row, best] = [j, n];
  if (row < 0) return null;
  // The widest stretch of columns that reach the line.
  let runA = -1;
  let runB = -1;
  for (let i = 0; i < nx;) {
    if (eave[i]! < row) {
      i++;
      continue;
    }
    let e = i;
    while (e + 1 < nx && eave[e + 1]! >= row) e++;
    if (e - i > runB - runA) [runA, runB] = [i, e];
    i = e + 1;
  }
  if (runA < 0) return null;
  const x0 = runA / EAVES_CX;
  const x1 = (runB + 1) / EAVES_CX;
  if (x1 - x0 < EAVES_MIN_RUN) return null;
  return { x0, x1, y: row / EAVES_CY, z: wall };
}
