import { content, type DecorDef } from '@qoti/content';
import { DECOR_CAP, MAP_SIZE, MAX_RUN_SEGMENTS, TILE_FP } from '../constants';
import type { Decor, RejectReason, SeatId, TickCtx, WorldState } from '../contracts';
import { decorShutsDoor, type ReachDecor } from '../rules/doorShut';
import { isStandard } from '../state/hamlet';
import { reachOf } from '../state/reach';
import { canPlaceDecor, canPlaceDecorPieces, canPlaceDecorRun, type DecorPiece } from '../rules/decor';
import { findById, removeById } from '../state/entities';
import { worldIndex } from '../state/worldIndex';
import { isLandmarkDef } from '../state/lean';
import { chargeDecor, decorBlocked, decorSetBlocked, refundDecor } from '../systems/economy/decorCost';
import { currentPlan } from '../systems/festivals/api';
import { markCharmSoon } from '../systems/hearth/charm/dirty';
import { decorView } from '../view';
import { checkIds, type HandlerFor, takeId, worldChanged } from './util';
import { bumpPlaceInputs } from '../systems/places/inputs';
import { settleMemorials } from '../systems/marks/write';
import { eraOpen } from '../systems/era/api';
import { pieceDeed } from '../systems/wilds/deeds';
import { laidBy, stillOwed, takeLaid } from '../systems/wilds/laid';

/** Rect of tiles around a decor center, for charm and walkability. */
function decorRect(fx: number, fz: number): [number, number, number, number] {
  const x = Math.floor(fx / TILE_FP);
  const z = Math.floor(fz / TILE_FP);
  return [x - 1, z - 1, x + 1, z + 1];
}

function tileAt(fx: number, fz: number): number {
  return Math.floor(fz / TILE_FP) * MAP_SIZE + Math.floor(fx / TILE_FP);
}

/**
 * Standard valleys offer Pattern Book pieces only once unlocked. Sandbox valleys offer everything.
 * Festival pieces may also be placed while this season's festival is planned (they come
 * down the morning after it unless kept).
 */
function lockedReason(state: WorldState, def: DecorDef): 'LOCKED' | null {
  if (state.settings.mode !== 'standard') return null;
  // The era's pieces (a gas lamp) wait for their era.
  if (!eraOpen(state, def.eras)) return 'LOCKED';
  if (!def.locked) return null;
  if (state.hearth.unlocked.includes(def.id)) return null;
  return def.festival && currentPlan(state) ? null : 'LOCKED';
}

/** A festival piece placed for this season's festival (not one unlocked as ordinary decor). */
function temporaryPiece(state: WorldState, def: DecorDef | undefined): boolean {
  return (
    !!def?.festival &&
    state.settings.mode === 'standard' &&
    !state.hearth.unlocked.includes(def.id) &&
    !!currentPlan(state)
  );
}

/** True when the blocking pieces would shut in a door the town walks to now (standard valleys only). */
export function shutsDoor(
  state: WorldState,
  adding: readonly ReachDecor[],
  removing?: readonly ReachDecor[],
): boolean {
  if (!isStandard(state) || adding.length === 0) return false;
  return decorShutsDoor(
    worldIndex(state).reader,
    state.buildings,
    state.decor,
    adding,
    removing,
    reachOf(state),
  );
}

function addDecor(
  state: WorldState,
  ctx: TickCtx,
  seat: SeatId,
  def: string,
  fx: number,
  fz: number,
  rot: number,
  /** One the valley laid by, going down again: the town's own, festival or no festival. */
  laid = false,
): void {
  const d: Decor = { id: takeId(state), def, fx, fz, rot, builtBy: seat };
  if (!laid && temporaryPiece(state, content.decorById.get(def))) {
    d.festival = { kept: false };
    state.festival.pieces.push(d.id);
  }
  state.decor.push(d);
  pieceDeed(state, def, tileAt(fx, fz), true);
  bumpPlaceInputs(state);
  worldIndex(state).decorGrid.add(d);
  ctx.events.push({ e: 'decor.added', d: decorView(d) });
  worldChanged(state, decorRect(fx, fz), !!content.decorById.get(def)?.blocksWalking);
  markCharmSoon(state);
  // A memorial piece within reach of its mark stands for it.
  settleMemorials(state, ctx);
}

export const place: HandlerFor<'decor.place'> = {
  type: 'decor.place',
  validate(state, _seat, cmd) {
    const def = typeof cmd.def === 'string' ? content.decorById.get(cmd.def) : undefined;
    if (!def) return 'INVALID';
    // A lean's landmark comes with the valley; nobody places another.
    if (isLandmarkDef(def.id)) return 'NOT_ALLOWED';
    // (One that is laid by was theirs already, and owes nobody anything.)
    const laid = laidBy(state, def.id) > 0;
    const locked: RejectReason | null = laid ? null : lockedReason(state, def);
    if (locked) return locked;
    if (state.decor.length >= DECOR_CAP) return 'TOO_MANY';
    const result = canPlaceDecor(worldIndex(state).reader, def, cmd.fx, cmd.fz, cmd.rot);
    if (!result.ok) return result.reason ?? 'INVALID';
    if (shutsDoor(state, [{ def: def.id, fx: cmd.fx, fz: cmd.fz }])) return 'CUT_OFF';
    return laid || temporaryPiece(state, def) ? null : decorBlocked(state, def);
  },
  apply(state, seat, cmd, ctx) {
    const def = content.decorById.get(cmd.def)!;
    const laid = laidBy(state, def.id) > 0;
    if (laid) takeLaid(state, ctx, def.id);
    else if (!temporaryPiece(state, def)) chargeDecor(state, ctx, def);
    addDecor(state, ctx, seat, cmd.def, cmd.fx, cmd.fz, cmd.rot, laid);
  },
};

/** Charged pieces per def (festival temporary pieces are free, and those laid by), in first-seen order. */
function pieceCounts(state: WorldState, pieces: readonly DecorPiece[]): Map<DecorDef, number> {
  const counts = new Map<DecorDef, number>();
  for (const p of pieces) {
    const def = content.decorById.get(p.def);
    if (!def) continue;
    counts.set(def, (counts.get(def) ?? 0) + (temporaryPiece(state, def) ? 0 : 1));
  }
  for (const [def, n] of counts) counts.set(def, stillOwed(state, def.id, n));
  return counts;
}

function validatePieces(state: WorldState, pieces: unknown): RejectReason | null {
  if (!Array.isArray(pieces) || pieces.length === 0) return 'INVALID';
  if (pieces.length > MAX_RUN_SEGMENTS) return 'TOO_MANY';
  for (const p of pieces as DecorPiece[]) {
    const def = p && typeof p.def === 'string' ? content.decorById.get(p.def) : undefined;
    if (!def) return 'INVALID';
    const locked = lockedReason(state, def);
    if (locked) return locked;
  }
  if (state.decor.length + pieces.length > DECOR_CAP) return 'TOO_MANY';
  const result = canPlaceDecorPieces(worldIndex(state).reader, pieces as DecorPiece[]);
  if (!result.ok) return result.reason ?? 'INVALID';
  if (shutsDoor(state, pieces as DecorPiece[])) return 'CUT_OFF';
  return decorSetBlocked(state, pieceCounts(state, pieces as DecorPiece[]));
}

export const placeRun: HandlerFor<'decor.placeRun'> = {
  type: 'decor.placeRun',
  validate(state, _seat, cmd) {
    const def = typeof cmd.def === 'string' ? content.decorById.get(cmd.def) : undefined;
    if (!def || !Array.isArray(cmd.from) || !Array.isArray(cmd.to)) return 'INVALID';
    if (cmd.pieces !== undefined) return validatePieces(state, cmd.pieces);
    const locked = lockedReason(state, def);
    if (locked) return locked;
    const result = canPlaceDecorRun(worldIndex(state).reader, def, cmd.from, cmd.to);
    if (!result.ok) return result.reason ?? 'INVALID';
    if (state.decor.length + result.segments.length > DECOR_CAP) return 'TOO_MANY';
    if (
      shutsDoor(
        state,
        result.segments.map((s) => ({ def: def.id, fx: s.fx, fz: s.fz })),
      )
    )
      return 'CUT_OFF';
    const owed = temporaryPiece(state, def) ? 0 : stillOwed(state, def.id, result.segments.length);
    return owed > 0 ? decorBlocked(state, def, owed) : null;
  },
  apply(state, seat, cmd, ctx) {
    if (cmd.pieces) {
      for (const [def, n] of pieceCounts(state, cmd.pieces)) if (n > 0) chargeDecor(state, ctx, def, n);
      for (const p of cmd.pieces) {
        takeLaid(state, ctx, p.def);
        addDecor(state, ctx, seat, p.def, p.fx, p.fz, p.rot);
      }
      return;
    }
    const def = content.decorById.get(cmd.def)!;
    const { segments } = canPlaceDecorRun(worldIndex(state).reader, def, cmd.from, cmd.to);
    const owed = temporaryPiece(state, def) ? 0 : stillOwed(state, def.id, segments.length);
    if (owed > 0) chargeDecor(state, ctx, def, owed);
    takeLaid(state, ctx, def.id, segments.length);
    for (const s of segments) addDecor(state, ctx, seat, def.id, s.fx, s.fz, s.rot);
  },
};

/** Removing another seat's handmade decor is allowed here; the client asks for confirmation. */
export const remove: HandlerFor<'decor.remove'> = {
  type: 'decor.remove',
  validate(state, _seat, cmd) {
    const bad = checkIds(cmd.ids);
    if (bad) return bad;
    if (!cmd.ids.every((id) => findById(state.decor, id))) return 'NOT_FOUND';
    // A lean's landmark came with the valley and stays.
    return cmd.ids.some((id) => isLandmarkDef(findById(state.decor, id)!.def)) ? 'NOT_ALLOWED' : null;
  },
  apply(state, _seat, cmd, ctx) {
    const grid = worldIndex(state).decorGrid;
    for (const id of cmd.ids) {
      const d = removeById(state.decor, id);
      if (!d) continue;
      pieceDeed(state, d.def, tileAt(d.fx, d.fz), false);
      bumpPlaceInputs(state);
      // A piece that cost something comes back in full (festival pieces never cost anything).
      const def = content.decorById.get(d.def);
      if (def && !d.festival) refundDecor(state, ctx, def, d.fx, d.fz);
      if (d.festival) state.festival.pieces = state.festival.pieces.filter((p) => p !== id);
      grid.remove(d);
      ctx.events.push({ e: 'decor.removed', id });
      worldChanged(state, decorRect(d.fx, d.fz), !!content.decorById.get(d.def)?.blocksWalking);
      markCharmSoon(state);
    }
    settleMemorials(state, ctx);
  },
};
