import {
  artKitId,
  businessParams,
  constructionGeometry,
  isRowKit,
  kitById,
  mergeFlat,
  plantingOf,
  fitModules,
  ROWING_BOAT_DRAFT,
  setPlanting,
  ShapeBuilder,
  type Planting,
  upgradeScaffold,
  type KitBuildOptions,
  WALL_KITS,
  weatherGeometry,
} from '@qoti/art';
import { content } from '@qoti/content';
import { drawDef } from './defs';
import {
  DECOR_ROTATIONS,
  footprintSize,
  MAP_SIZE,
  type BuildingView,
  type MapReader,
  type Rot4,
} from '@qoti/sim';
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { fpToWorld, levelY } from './coords';
import { padLevel } from '../state/pads';
import { groundY, WATER_Y, type SurfaceReader } from './surface';
import { markKind } from './treeMaterial';
import { treeDefOf } from './treeTable';

const cache = new Map<string, BufferGeometry>();

function missing(): BufferGeometry {
  return new ShapeBuilder().box(-0.2, 0, -0.2, 0.2, 0.4, 0.2, 0xff00ff).build();
}

/**
 * Geometry for a building def, built from its art kit at the def's footprint: the picker's
 * portrait and the ghost under the cursor. A def that belongs to later eras only (the steam mill,
 * the Glassworks, the Printing Press) is drawn in its first, since it can only ever be built
 * there; one that every era may build keeps the Old Age's look here (a portrait is drawn once and
 * kept), and takes its era when it is built. The debug era switch pins this too.
 */
export function buildingGeometry(defId: string): BufferGeometry {
  const key = `building:${defId}`;
  let g = cache.get(key);
  if (!g) {
    const def = drawDef(defId);
    const kit = def ? kitById.get(artKitId(def.art)) : undefined;
    const own = def?.eras?.length && !def.eras.includes('old') ? def.eras[0] : undefined;
    const era = kitEraPin?.era ?? own;
    const params = { ...(def?.art.params ?? {}), ...(era && era !== 'old' ? { era } : {}) };
    g =
      def && kit
        ? kit.build({
            size: def.size,
            entrance: def.entrance,
            ...(Object.keys(params).length ? { params } : {}),
          })
        : missing();
    cache.set(key, g);
  }
  return g;
}

// --- Per-building variants (seed, customization, runtime piles, construction stages). -------

/** Seed buckets per def: enough variety that neighbors differ, few enough that geometry is shared. */
const VARIANTS = 12;
/** Units that make a full pile, per kind of buffer. */
const FULL_STORE = 60;
const FULL_STALL = 24;
const FULL_INPUT = 8;

function pile(qty: number, full: number): number {
  return qty <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((qty / full) * 4)));
}

/**
 * Kits whose look follows the season (fruit trees in orchards and farmsteads). Others never
 * see the season in their params, so a new season rebuilds only these. The garden bed too.
 */
const SEASONAL_KITS = new Set(['farmstead', 'orchard', 'vegetable-plot']);
/**
 * A garden bed makes nothing, so its progress never moves and it drew bare soil all year.
 * Its crops follow the season instead: sown in spring, half grown in summer, ripe in autumn, bare
 * under the snow.
 */
const BED_GROWTH = [1, 2, 3, 0] as const;
let drawSeason = 1;

/** Sets the season seasonal kits are drawn in (0 spring to 3 winter); true when it changed. */
export function setDrawSeason(season: number): boolean {
  if (season === drawSeason) return false;
  drawSeason = season;
  return true;
}

/**
 * Playtest round six: plots show their soil. The buildings layer hands in the map's fertility;
 * a plot's params carry it as 1 (thin) to 4 (rich) over its footprint.
 */
let soilAt: ((x: number, z: number) => number) | null = null;

export function setSoilReader(read: ((x: number, z: number) => number) | null): void {
  soilAt = read;
}

/** Fertility 0 to 100 as the four soil levels the plot kit draws. */
export function soilLevel(fertility: number): number {
  return fertility >= 70 ? 4 : fertility >= 45 ? 3 : fertility >= 25 ? 2 : 1;
}

function plotSoil(b: BuildingView): number {
  const def = drawDef(b.def);
  if (!soilAt || !def) return 3;
  const [w, d] = b.rot % 2 ? [def.size[1], def.size[0]] : def.size;
  let sum = 0;
  for (let z = b.z; z < b.z + d; z++) for (let x = b.x; x < b.x + w; x++) sum += soilAt(x, z);
  return soilLevel(sum / (w * d));
}

/**
 * Joined facades. The buildings layer hands in a reader for a home's place in its row (the
 * neighbor's kit on each joined side, and the sides that face a road), read from the Mirror's
 * occupant layer; the params carry it, so the key changes, and both houses rebuild, when a
 * neighbor comes, goes or changes.
 */
let rowAt: ((b: BuildingView) => Record<string, string | number | boolean>) | null = null;

export function setRowReader(
  read: ((b: BuildingView) => Record<string, string | number | boolean>) | null,
): void {
  rowAt = read;
}

/**
 * Wall pieces join the wall pieces beside them. The buildings layer hands in a reader for the
 * kit-local sides a piece has a wall neighbor on (`wx-`, `wx+`, `wz-`, `wz+`), so a run of palisade
 * or stone wall reads as one wall and turns its corners.
 */
let wallAt: ((b: BuildingView) => Record<string, boolean>) | null = null;

export function setWallReader(read: ((b: BuildingView) => Record<string, boolean>) | null): void {
  wallAt = read;
}

/**
 * Waterside buildings (the River Dock, the Stone Bridge) reach out over the water behind them;
 * `span` is how many tiles of water lie straight behind the footprint's middle (up to 8), so the
 * bridge lands on the far bank.
 */
let waterAt: ((x: number, z: number) => boolean) | null = null;
/** The level a building stands on, for how far under its boards the river runs. */
let levelAt: ((b: BuildingView) => number) | null = null;

export function setWaterReader(
  read: ((x: number, z: number) => boolean) | null,
  level: ((b: BuildingView) => number) | null = null,
): void {
  waterAt = read;
  levelAt = level;
}

/** How far the water lies under the ground a building stands on, in tiles. */
function waterDrop(b: BuildingView): number {
  return Math.round((levelY(levelAt?.(b) ?? 0) - WATER_Y) * 100) / 100;
}

const spanProbe = new Vector3();
const spanMatrix = new Matrix4();

function waterSpan(b: BuildingView): number {
  const def = drawDef(b.def);
  if (!waterAt || !def) return 0;
  buildingMatrix(b.def, b.x, b.z, b.rot, 0, spanMatrix);
  let n = 0;
  for (let k = 0; k < 8; k++) {
    spanProbe.set(def.size[0] / 2, 0, -0.5 - k).applyMatrix4(spanMatrix);
    if (!waterAt(Math.floor(spanProbe.x), Math.floor(spanProbe.z))) break;
    n++;
  }
  return n;
}

/** The kits that build out over the water beside them, on whichever side it lies. */
const SHORE_KITS: ReadonlySet<string> = new Set(['fishers-hut']);
/** The kits with boats on the water behind them: how broad it is there, and how far down. */
const DOCK_KITS: ReadonlySet<string> = new Set(['river-dock']);

/**
 * Where a shore kit's stage goes: the side of the footprint the water lies on, in the kit's own frame
 * (never the front, where the road is), and which of that side's tiles has the most of it, as `x-0`. Null
 * when the water touches none of them.
 */
export function shoreOf(b: Pick<BuildingView, 'def' | 'x' | 'z' | 'rot'>): string | null {
  const def = drawDef(b.def);
  if (!waterAt || !def) return null;
  buildingMatrix(b.def, b.x, b.z, b.rot, 0, spanMatrix);
  const [w, d] = def.size;
  const wet = (x: number, z: number): boolean => {
    spanProbe.set(x, 0, z).applyMatrix4(spanMatrix);
    return waterAt!(Math.floor(spanProbe.x), Math.floor(spanProbe.z));
  };
  let best: string | null = null;
  let most = 0;
  for (const side of ['x-', 'x+', 'z-'] as const) {
    const tiles = side === 'z-' ? w : d;
    for (let i = 0; i < tiles; i++) {
      let n = 0;
      for (let k = 0; k < 3; k++) {
        const out = 0.5 + k;
        const at = side === 'z-' ? wet(i + 0.5, -out) : wet(side === 'x-' ? -out : w + out, i + 0.5);
        // Water at the wall counts for more than water further out.
        if (at) n += 3 - k;
      }
      if (n > most) [best, most] = [`${side}${i}`, n];
    }
  }
  return best;
}

/**
 * How weathered a home is (0 crisp, 1 settled, 2 old; render/homes.ts `homeAges`). The buildings
 * layer hands in a reader from the shared Mirror; the params carry it (and the turn, which decides
 * which slope faces north), so an ageing home rebuilds once as it crosses a step.
 */
let ageAt: ((b: BuildingView) => number) | null = null;

export function setAgeReader(read: ((b: BuildingView) => number) | null): void {
  ageAt = read;
}

/** A building's weathering, 0 when it has none or no reader is set. */
export function homeAge(b: BuildingView): number {
  return ageAt ? ageAt(b) : 0;
}

/** Wall damage as the kits draw it, from hit points left in percent (0 whole to 3 down). */
export function damageLevel(hp: number | undefined): number {
  if (hp === undefined || hp >= 85) return 0;
  return hp <= 0 ? 3 : hp < 50 ? 2 : 1;
}

export function isSeasonal(defId: string): boolean {
  const def = drawDef(defId);
  const kit = def ? artKitId(def.art) : undefined;
  return !!kit && SEASONAL_KITS.has(kit);
}

/**
 * The debug era switch for the kits. `?debug&era=steam` draws every building as the Age of Steam
 * builds it (and `era=old` as the Old Age does), whatever era each was built in, so a valley that
 * has not reached Town rank shows the era for a review; the lamps read the same switch
 * (`LAMP_ERA_PIN`, render/lighting.ts). `&style=terrace` or `&style=crescent` also draws every
 * grown home in that Steam style, and `&style=steam` in the one nearer its own (brick and timber
 * districts as Brick Terrace, plaster and stone as Stucco Crescent). The sim is never asked: this
 * only changes what the kits are told.
 */
export interface KitEraPin {
  era: 'old' | 'steam' | 'bright';
  style: 'terrace' | 'crescent' | 'steam' | null;
}

export function parseKitEraPin(search: string): KitEraPin | null {
  const q = new URLSearchParams(search);
  const e = q.get('era');
  if (!q.has('debug') || (e !== 'old' && e !== 'steam' && e !== 'bright')) return null;
  const st = q.get('style');
  return {
    era: e,
    style: e !== 'old' && (st === 'terrace' || st === 'crescent' || st === 'steam') ? st : null,
  };
}

let kitEraPin: KitEraPin | null = typeof location === 'undefined' ? null : parseKitEraPin(location.search);

/** Sets or clears the pin (tests; the page reads it once from its address). */
export function setKitEraPin(pin: KitEraPin | null): void {
  kitEraPin = pin;
}

/** The era a building draws in: the pin's when one is set, else the era it was built in. */
export function drawnEra(b: Pick<BuildingView, 'era'>): 'old' | 'steam' | 'bright' {
  return kitEraPin?.era ?? b.era ?? 'old';
}

/** The era a building's kit builds in ('steam' from the Age of Steam on), for `rowEaves`. */
export function kitEraOf(b: Pick<BuildingView, 'era'>): 'old' | 'steam' {
  return drawnEra(b) === 'old' ? 'old' : 'steam';
}

/** A pinned Steam style for a district style, or the style itself when none is pinned. */
function drawnStyle(style: string): string {
  const pin = kitEraPin?.style;
  if (!pin || style === 'terrace' || style === 'crescent') return style;
  if (pin !== 'steam') return pin;
  const s = style.toLowerCase();
  return s.includes('plaster') || s.includes('garden') || s.includes('stone') || s.includes('hill')
    ? 'crescent'
    : 'terrace';
}

/** Kit params for one building: its def's params, the player's customization and runtime levels. */
export function buildingParams(b: BuildingView): Record<string, number | string | boolean> {
  const def = drawDef(b.def);
  const p: Record<string, number | string | boolean> = { ...(def?.art.params ?? {}) };
  for (const [k, v] of Object.entries(b.custom ?? {})) p[k] = v;
  // Grown buildings take their district's look; seasonal kits the season.
  if (b.style) p.style = drawnStyle(b.style);
  // The era it was built in (absent for the Old Age, so no key changes and nothing rebuilds), or
  // the debug switch's.
  const era = drawnEra(b);
  if (era !== 'old') p.era = era;
  // Pinned to the Old Age, a kit is told so (a Steam style alone would draw its own era).
  else if (kitEraPin) p.era = 'old';
  if (def && SEASONAL_KITS.has(artKitId(def.art))) p.season = drawSeason;
  // A business draws its trade's look at its level (packages/art kits/business.ts).
  const trade = b.trade ? content.tradeById.get(b.trade) : undefined;
  if (trade) Object.assign(p, businessParams(artKitId(trade.look), trade.makes, b.level, trade.look.params));
  // A specialized building above level 1 draws its level (level 1 keeps its keys and geometry).
  if (def?.levels && b.level !== undefined && b.level > 1) p.level = b.level;
  if (def?.tags?.includes('plot')) p.soil = plotSoil(b);
  if (rowAt && def && isRowKit(artKitId(def.art))) Object.assign(p, rowAt(b));
  if (wallAt && def && WALL_KITS.has(artKitId(def.art))) Object.assign(p, wallAt(b));
  if (def?.placement?.some((r) => r.kind === 'waterEdge')) p.span = waterSpan(b);
  if (def && SHORE_KITS.has(artKitId(def.art))) {
    const shore = shoreOf(b);
    if (shore) [p.shore, p.drop] = [shore, waterDrop(b)];
  }
  if (def && DOCK_KITS.has(artKitId(def.art))) [p.span, p.drop] = [waterSpan(b), waterDrop(b)];
  // Modules fitted (`mod:<slot>`), wall damage, a shut gate, a sprung trap.
  for (const [slot, m] of b.modules ?? []) {
    p[`mod:${slot}`] = m;
    // The flower-boxes module brings its own boxes; the kit's would sit on the same sills.
    if (m === 'flower-boxes') p.windowBoxes = false;
  }
  const rt = b.rt;
  if (rt && b.stage === 'built') {
    if (def?.defense?.trap) {
      if (rt.hp === 0) p.sprung = true;
    } else if (rt.hp !== undefined) {
      const dmg = damageLevel(rt.hp);
      if (dmg) p.dmg = dmg;
    }
    if (rt.open === false) p.open = false;
  }
  // An older home weathers (moss on its north slope, grime at its foot, ivy when old).
  const aged = b.stage === 'built' && def?.category === 'home' ? homeAge(b) : 0;
  if (aged > 0) {
    p.aged = aged;
    p.agedRot = b.rot;
  }
  if (rt?.method) {
    // What a grown craft or farm is making, by its method's first output.
    const out = def?.methods?.find((m) => m.id === rt.method)?.outputs[0]?.[0];
    if (out) p.make = out;
  }
  if (rt && b.stage === 'built') {
    const storeFull =
      def?.tags?.includes('outlet') && !def.tags.includes('storehouse') ? FULL_STALL : FULL_STORE;
    for (const [good, qty] of rt.store) p[`stock:${good}`] = pile(qty, storeFull);
    for (const [good, qty] of rt.output) p[`out:${good}`] = pile(qty, def?.outputBuffer ?? 10);
    for (const [good, qty] of rt.input) p[`in:${good}`] = pile(qty, FULL_INPUT);
    if (def?.tags?.includes('plot'))
      p.growth = def.methods?.length
        ? Math.min(3, Math.floor(rt.progress * 4))
        : (BED_GROWTH[drawSeason] ?? 0);
  }
  return p;
}

function variantSeed(b: BuildingView): number {
  return (b.id % VARIANTS) + 1;
}

/** Construction stage of a building view, or null when it is built. */
export function constructionStage(b: BuildingView): number | null {
  if (b.stage !== 'construction') return null;
  return b.rt?.construction?.stage ?? 0;
}

/** The levels a building is drawn at: `close` is the near one with what only shows at the doorstep. */
export type BuildingLevel = 'close' | 'high' | 'low';

/**
 * The number on a house's door. Houses are two or three tiles wide, so along a street the numbers run on
 * by twos and threes, and the other side of the street has its own.
 */
export function houseNumber(b: Pick<BuildingView, 'x' | 'z'>): number {
  return ((b.x + b.z * 5) % 98) + 1;
}

/** A stable key for everything that shapes a building's geometry. */
export function buildingKey(b: BuildingView, lod: BuildingLevel = 'high'): string {
  const stage = constructionStage(b);
  if (stage !== null) {
    const delivered = (b.rt?.construction?.delivered ?? [])
      .map(([g, q]) => `${g}${pile(q, 10)}`)
      .sort()
      .join(',');
    // Sites have two levels too (the far one drops tools, poles and small stock).
    return `site:${b.def}:${stage}:${variantSeed(b)}:${delivered}${lod === 'low' ? ':low' : ''}`;
  }
  const params = buildingParams(b);
  const keys = Object.keys(params).sort();
  const up = b.rt?.upgrading ? ':up' : '';
  // At the doorstep a house has its own number, so no two share a model there (there are never many).
  const no = lod === 'close' ? `:no${houseNumber(b)}` : '';
  return `b:${b.def}:${variantSeed(b)}:${lod}${no}${up}:${keys.map((k) => `${k}=${String(params[k])}`).join(';')}`;
}

/** Kit options for a building view (seed variant, params), as the effects layer and signs need. */
export function buildingKitOptions(b: BuildingView): KitBuildOptions {
  const def = drawDef(b.def);
  return {
    ...(def ? { size: def.size, entrance: def.entrance } : {}),
    params: buildingParams(b),
    seed: variantSeed(b),
  };
}

/**
 * Geometry for one building as it stands: a construction site or the finished, customized kit.
 * Not cached: the buildings batch copies it once per key and the caller disposes it.
 */
export function buildingVariantGeometry(b: BuildingView, level: BuildingLevel = 'high'): BufferGeometry {
  const lod = level === 'low' ? 'low' : 'high';
  const def = drawDef(b.def);
  const kit = def ? kitById.get(artKitId(def.art)) : undefined;
  const stage = constructionStage(b);
  if (!def || !kit) return missing();
  if (stage !== null) {
    const delivered: Record<string, number> = {};
    for (const [good, qty] of b.rt?.construction?.delivered ?? []) delivered[good] = pile(qty, 10);
    return constructionGeometry({
      kit: artKitId(def.art),
      size: def.size,
      stage,
      delivered,
      seed: variantSeed(b),
      ...(lod === 'low' ? { lod } : {}),
    });
  }
  const opts: KitBuildOptions = { ...buildingKitOptions(b), lod };
  if (level === 'close') {
    opts.close = true;
    opts.params = { ...opts.params, no: houseNumber(b) };
  }
  let g = kit.build(opts);
  // Modules fitted to the kit as built (the wall kits draw their own).
  if (b.modules?.length && !WALL_KITS.has(artKitId(def.art))) {
    const fitted = setPlanting(fitModules(g, opts), plantingOf(g));
    g.dispose();
    g = fitted;
  }
  // Weathering, on the vertex colors of the home as built; world north (-z) in kit space.
  const aged = opts.params?.aged;
  if (typeof aged === 'number' && aged > 0) {
    const a = (b.rot * Math.PI) / 2;
    weatherGeometry(g, aged, [-Math.sin(a), -Math.cos(a)], variantSeed(b));
  }
  if (!b.rt?.upgrading) return g;
  // A home upgrade under way: scaffolding round the house as it stands.
  const merged = mergeFlat([g, upgradeScaffold(artKitId(def.art), def.size, variantSeed(b), lod)]);
  g.dispose();
  return merged;
}

/** What grows in a decor piece of one look, planted one of its ways (`decorPlanting`). */
const plantings = new Map<string, Planting>();
export function decorPlants(defId: string, variant: number, planting: number): Planting {
  if (!planting) return plantingOf(decorGeometry(defId, 'high', variant));
  const key = `${defId}:${variant}:${planting}`;
  let p = plantings.get(key);
  if (!p) {
    const g = decorGeometry(defId, 'high', variant, planting);
    plantings.set(key, (p = plantingOf(g)));
    // (The made part is the same whoever planted it: the plain build's is the one that is drawn.)
    cache.delete(`decor:${defId}${variant ? `:v${variant}` : ''}:p${planting}`);
    g.dispose();
  }
  return p;
}

/**
 * A decor kit's geometry; `lod` picks the kit's far level (lod.ts chooses which shows), `variant` the look a
 * piece takes from its place (0 or none is the plain build). What grows in it is its `plantingOf`.
 */
export function decorGeometry(
  defId: string,
  lod: 'high' | 'low' = 'high',
  variant = 0,
  planting = 0,
): BufferGeometry {
  const key = `decor:${defId}${lod === 'high' ? '' : ':low'}${variant ? `:v${variant}` : ''}${planting ? `:p${planting}` : ''}`;
  let g = cache.get(key);
  if (!g) {
    const def = content.decorById.get(defId);
    const kit = def ? kitById.get(artKitId(def.art)) : undefined;
    const params = {
      ...(def?.art.params ?? {}),
      ...(variant ? { variant } : {}),
      ...(planting ? { planting } : {}),
    };
    g = kit
      ? kit.build({
          ...(Object.keys(params).length ? { params } : {}),
          ...(lod === 'high' ? {} : { lod }),
        })
      : missing();
    cache.set(key, g);
  }
  return g;
}

/**
 * Forest tree geometry by tree-layer species index (the tree table's `species`, its kit from
 * the table) and growth stage (0 to 3; the kit scales and shapes each stage). It carries the crown
 * material's `tkind`, so a portrait drawn with that material turns and blossoms as the tree does. `solid`
 * asks for a crown of plain lumps, for any other material (a ghost's).
 */
export function treeGeometry(species: number, stage = 3, solid = false): BufferGeometry {
  const key = `tree:${species}:${stage}:${solid ? 1 : 0}`;
  let g = cache.get(key);
  if (!g) {
    const def = treeDefOf(species);
    const kit = def ? kitById.get(def.art.kit) : undefined;
    g = kit && def ? kit.build({ stage, params: solid ? { solid: 1 } : {} }) : missing();
    if (def) markKind(g, def.shade);
    cache.set(key, g);
  }
  return g;
}

const q = new Quaternion();
const up = new Vector3(0, 1, 0);
const pos = new Vector3();
const scl = new Vector3(1, 1, 1);
const toOrigin = new Matrix4();

/** Highest and lowest height level under a footprint. */
export function footprintHeights(
  reader: MapReader,
  defId: string,
  x: number,
  z: number,
  rot: Rot4,
): [number, number] {
  const def = drawDef(defId);
  if (!def) return [0, 0];
  const [w, d] = footprintSize(def, rot);
  let lo = 15;
  let hi = 0;
  for (let tz = z; tz < z + d; tz++) {
    for (let tx = x; tx < x + w; tx++) {
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
      const h = reader.height(tx, tz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }
  return [lo, hi];
}

/**
 * The level a building stands at: its flat pad, which the ground is drawn to as well. A placed
 * building asks the reader (the Mirror caches pads); a ghost works it out from its def.
 */
export function standLevel(
  reader: Pick<MapReader, 'height' | 'water' | 'occupant'> & Pick<SurfaceReader, 'padLevel'>,
  defId: string,
  x: number,
  z: number,
  rot: Rot4,
): number {
  if (reader.padLevel && reader.occupant(x, z)) return reader.padLevel(x, z);
  return padLevel(reader, drawDef(defId), x, z, rot);
}

/** Places a building kit: rotate about the footprint center, stand it on its pad's level. */
export function buildingMatrix(
  defId: string,
  x: number,
  z: number,
  rot: Rot4,
  baseLevel: number,
  out = new Matrix4(),
): Matrix4 {
  const def = drawDef(defId);
  const [w, d] = def?.size ?? [1, 1];
  const [rw, rd] = def ? footprintSize(def, rot) : [1, 1];
  toOrigin.makeTranslation(-w / 2, 0, -d / 2);
  q.setFromAxisAngle(up, (-rot * Math.PI) / 2);
  pos.set(x + rw / 2, levelY(baseLevel), z + rd / 2);
  out.compose(pos, q, scl).multiply(toOrigin);
  return out;
}

/**
 * Decor that floats, by def id: how deep its keel sits under the water's surface (tiles). On
 * water it rides the surface instead of standing on the bed; on land it stands as any piece does.
 */
export const FLOATING_DECOR: ReadonlyMap<string, number> = new Map([['rowing-boat', ROWING_BOAT_DRAFT]]);

/**
 * Places a decor kit at a fixed point position with a 0 to 63 rotation. `def` (the decor def's id)
 * lets a floating piece ride the water (`FLOATING_DECOR`).
 */
export function decorMatrix(
  reader: MapReader,
  fx: number,
  fz: number,
  rot: number,
  out = new Matrix4(),
  def?: string,
): Matrix4 {
  const x = fpToWorld(fx);
  const z = fpToWorld(fz);
  q.setFromAxisAngle(up, (-rot * 2 * Math.PI) / DECOR_ROTATIONS);
  // Stand on the drawn ground, which slopes between tile centers.
  let y = groundY(reader, x, z);
  const draft = def === undefined ? undefined : FLOATING_DECOR.get(def);
  if (draft !== undefined) y = Math.max(y, WATER_Y - draft);
  pos.set(x, y, z);
  return out.compose(pos, q, scl);
}
