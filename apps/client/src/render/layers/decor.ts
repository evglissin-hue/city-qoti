import { artKitId, kitById } from '@qoti/art';
import { content } from '@qoti/content';
import type { EntityId, RestKind, SuppliesView } from '@qoti/sim';
import type { BufferGeometry, Matrix4 } from 'three';
import { placeHash } from '../../state/placeHash';
import { decorPlanting, decorVariant, runVariant, variantCount } from '../decorVariant';
import { footingOf, groundPlan, rowFooting, type Footing } from '../groundPlan';
import { hedgePlantings } from '../hedges';
import { decorGeometry, decorMatrix, decorPlants } from '../kitGeometry';
import { SMALL_RADIUS, type FieldKind } from '../lod';
import { PieceBatch } from '../pieceBatch';
import { plantingBoard } from '../plantingBoard';
import { runsOf } from '../runs';
import type { LayerContext, RenderLayer } from './types';

/** Whether a geometry carries lit parts (a lantern's flame): those stay in view at night, far or not. */
function glows(g: BufferGeometry): boolean {
  const a = g.getAttribute('glow');
  if (!a) return false;
  for (let i = 0; i < a.count; i++) if (a.getX(i) > 0) return true;
  return false;
}

/** Triangles in a geometry (indexed or not). */
function triangles(g: BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}

/**
 * Whether a def has a far level of its own (V1B's fruit trees, V2C's dozen commonest pieces):
 * a far build lighter than the near one. Those stay in view at their far level beyond the decor
 * distance, so a town seen from afar keeps its orchards, planters and benches (a few dozen
 * triangles each); small props without one still shrink away there.
 */
export function hasFarLevel(high: BufferGeometry, low: BufferGeometry): boolean {
  return low !== high && triangles(low) < triangles(high);
}

/** A decor def's two levels, and whether it is a small prop that may shrink away far off. */
function decorKind(def: string, variant = 0): FieldKind {
  const high = decorGeometry(def, 'high', variant);
  const low = decorGeometry(def, 'low', variant);
  if (!high.boundingSphere) high.computeBoundingSphere();
  if (!high.boundingBox) high.computeBoundingBox();
  const radius = high.boundingSphere?.radius ?? 1;
  const top = high.boundingBox?.max.y ?? 1;
  const small = radius < SMALL_RADIUS && !glows(high) && !hasFarLevel(high, low);
  return { high, low, small, height: Math.max(0.5, top) };
}

// --- Resting pieces and the town's lamps ---------------------------------------------------

/**
 * How a supplied piece is drawn: as itself (null), resting (`19-evenings.md`, Supplies: a cold
 * fire, a bare table, faded cloth, a dry basin, an unlit lamp), or, for a lamp the town lights and
 * not resting, with its glass unlit (`off`): the lights layer lights it as the lamplighter reaches
 * it, so the lamp's own geometry never changes through the evening.
 */
export type DecorLook = RestKind | 'off' | null;

/** The look a piece takes tonight, from its def and its rest in the supplies view. */
export function decorLook(defId: string, rest: RestKind | undefined): DecorLook {
  const def = content.decorById.get(defId);
  const supply = def?.supply;
  if (!supply) return null;
  // A piece rests only as its own kind does (a lamp is never "faded").
  if (rest && rest === supply.rests) return rest;
  return supply.kind === 'nightly' ? 'off' : null;
}

/** The field key of a def in a look: the def alone when drawn as itself. */
export function decorKey(defId: string, look: DecorLook): string {
  return look ? `${defId}#${look}` : defId;
}

/**
 * The field key of a piece standing at (fx, fz): a piece with several looks (a bed by its posy, a bench
 * by its joiner, a fence by its run) names the one its place gives it (`def~v2`). A look is a geometry in
 * the one batch, never a draw.
 */
export function placedKey(
  defId: string,
  look: DecorLook,
  fx: number,
  fz: number,
  run: number | undefined = undefined,
): string {
  const key = decorKey(defId, look);
  if (look) return key;
  const v = run ?? (variantCount(defId) <= 1 ? 0 : decorVariant(defId, fx, fz));
  return v ? `${key}~v${v}` : key;
}

/** Rests by piece id from a supplies view (none without one). */
export function restsOf(view: SuppliesView | null): Map<EntityId, RestKind> {
  return new Map((view?.resting ?? []).map((r) => [r.id, r.kind]));
}

/** What stands of a hedge and of a planted tree, whose plants other layers draw: a row, and a trunk. */
const HEDGE_ROW = rowFooting(0.5, 0.17, 0.42);
const PLANTED_TRUNK = rowFooting(0.02, 0.07, 1);
const footings = new Map<string, Footing>();

/** Where a piece of a look stands on the ground (render/groundPlan.ts). */
export function decorFooting(defId: string, variant: number): Footing {
  const key = `${defId}~v${variant}`;
  let f = footings.get(key);
  if (!f) {
    const tags = content.decorById.get(defId)?.tags ?? [];
    f = tags.includes('hedge')
      ? HEDGE_ROW
      : tags.includes('tree')
        ? PLANTED_TRUNK
        : footingOf(decorGeometry(defId, 'high', variant));
    footings.set(key, f);
  }
  return f;
}

/** A def built in a look (its kit with `rest`, or `flame: 'off'`), at a level, cached. */
const lookCache = new Map<string, BufferGeometry>();
function lookGeometry(defId: string, look: Exclude<DecorLook, null>, lod: 'high' | 'low'): BufferGeometry {
  const key = `${defId}#${look}:${lod}`;
  let g = lookCache.get(key);
  if (!g) {
    const def = content.decorById.get(defId);
    const kit = def ? kitById.get(artKitId(def.art)) : undefined;
    if (!kit) return decorGeometry(defId, lod);
    const params = { ...(def?.art.params ?? {}), ...(look === 'off' ? { flame: 'off' } : { rest: look }) };
    g = kit.build(lod === 'high' ? { params } : { params, lod });
    lookCache.set(key, g);
  }
  return g;
}

/** A piece in a look: its levels; a town lamp never shrinks away far off (its glass is lit there). */
function lookKind(defId: string, look: Exclude<DecorLook, null>): FieldKind {
  const high = lookGeometry(defId, look, 'high');
  const low = lookGeometry(defId, look, 'low');
  if (!high.boundingSphere) high.computeBoundingSphere();
  if (!high.boundingBox) high.computeBoundingBox();
  const radius = high.boundingSphere?.radius ?? 1;
  const top = high.boundingBox?.max.y ?? 1;
  const lamp = content.decorById.get(defId)?.supply?.kind === 'nightly';
  const small = !lamp && radius < SMALL_RADIUS && !glows(high) && !hasFarLevel(high, low);
  return { high, low, small, height: Math.max(0.5, top) };
}

/**
 * Decor: every piece the players have set, in one draw (`pieceBatch.ts`) whatever its kind, look and
 * level. Within the preset's decor distance a piece draws at full detail, beyond it at its far level. Small
 * props shrink away there unless they have a far level of their own (planters, benches and the rest) or glow
 * (lanterns). What grows in a piece goes on the planting board (`plantingBoard.ts`); a piece that is nothing
 * but a plant has no part in the batch.
 */
export function decorLayer(): RenderLayer {
  let batch: PieceBatch | null = null;
  let ctx: LayerContext | null = null;
  /** The rests the batch was last filled with, as a key, to rebuild on a change only. */
  let restKey = '';
  let seenView: SuppliesView | null | undefined;
  const keyOf = (rests: Map<EntityId, RestKind>): string =>
    [...rests].map(([id, k]) => `${id}:${k}`).join(',');

  function kindFor(full: string): FieldKind {
    const tilde = full.lastIndexOf('~v');
    const key = tilde >= 0 ? full.slice(0, tilde) : full;
    const variant = tilde >= 0 ? Number(full.slice(tilde + 2)) : 0;
    const hash = key.indexOf('#');
    if (hash >= 0) return lookKind(key.slice(0, hash), key.slice(hash + 1) as Exclude<DecorLook, null>);
    return decorKind(key, variant);
  }

  function rebuild(): void {
    if (!ctx || !batch) return;
    const m = ctx.mirror;
    seenView = m.supplies.value;
    restKey = keyOf(restsOf(seenView));
    const rests = restsOf(seenView);
    const runs = runsOf(m.decor.values());
    const board = plantingBoard(m);
    const plan = groundPlan(m);
    // (A hedge joins the hedges beside it.)
    const hedges = hedgePlantings(m.decor.values());
    const standing = new Set<string>();
    const made: { key: string; matrix: Matrix4 }[] = [];
    for (const d of m.decor.values()) {
      const matrix = decorMatrix(m, d.fx, d.fz, d.rot, undefined, d.def);
      const run = runs.get(d.id);
      const variant = run ? runVariant(m, d, run) : decorVariant(d.def, d.fx, d.fz);
      const grows = hedges.get(d.id) ?? decorPlants(d.def, variant, decorPlanting(d.def, d.fx, d.fz));
      const bed = `decor:${d.id}`;
      standing.add(bed);
      board.set(bed, grows, matrix, placeHash(d.fx, d.fz, 5));
      plan.set(bed, decorFooting(d.def, variant), matrix);
      if (decorGeometry(d.def, 'high', variant).getAttribute('position').count === 0) continue;
      made.push({
        key: placedKey(d.def, decorLook(d.def, rests.get(d.id)), d.fx, d.fz, run && variant),
        matrix,
      });
    }
    board.retain('decor:', standing);
    plan.retain('decor:', standing);
    batch.set(made);
    ctx.invalidate();
  }

  return {
    id: 'decor',
    init(c) {
      ctx = c;
      batch = new PieceBatch(c.scene, c.material, kindFor);
      rebuild();
    },
    update(change) {
      if (change.full || change.decor || change.rects.has('height') || change.rects.has('occupant'))
        rebuild();
    },
    frame() {
      if (!batch || !ctx?.env) return false;
      // A new supplies view (the settling, a priority, a well built) refills the batch only
      // when the rests differ, so the lamps' nightly updates cost nothing here.
      if (ctx.mirror.supplies.value !== seenView) {
        seenView = ctx.mirror.supplies.value;
        if (keyOf(restsOf(seenView)) !== restKey) rebuild();
      }
      batch.setDetail(ctx.env.detailDistance);
      return batch.update(ctx.env.camera, ctx.env.focus);
    },
    dispose() {
      // (The geometries live in kitGeometry's cache, which owns them.)
      batch?.dispose();
    },
  };
}
