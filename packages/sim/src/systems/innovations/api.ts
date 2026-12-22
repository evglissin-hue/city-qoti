// Innovations API (C4.0 contract; C4C owns the measures and conditions). docs/spec/15-progression.md.
import { content, type BuildingDef } from '@qoti/content';
import type { TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { hasInnovation, rankAtLeast } from '../../state/village';
import { innovationView } from '../../view/village';
import { eraAtLeast, eraOpen } from '../era/api';

/**
 * True when a def's `requires` (a rank, an innovation, buildings standing) is met. Sandbox valleys have everything.
 * Checked when a building is placed or grown.
 */
export function meetsRequires(
  state: WorldState,
  req: BuildingDef['requires'] | undefined,
  /** The def id: a story's unlock (hearth.unlocked) waives an innovation and meets `story`. */
  id?: string,
): boolean {
  if (!isStandard(state)) return true;
  // The era gate: a def that lists eras waits for the earliest of them (the steam mill, the steam era).
  if (id !== undefined && !eraOpen(state, content.buildingById.get(id)?.eras)) return false;
  if (!req) return true;
  if (req.rank && !rankAtLeast(state, req.rank)) return false;
  const unlocked = !!id && state.hearth.unlocked.includes(id);
  if (req.innovation && !hasInnovation(state, req.innovation) && !unlocked) return false;
  if (req.story && !unlocked) return false;
  // Renown (the River Dock waits for renown 1).
  if (req.renown && state.renown.level < req.renown) return false;
  return hasBuilt(state, req.built);
}

/**
 * True while an innovation still counts the brick the town fires (the Steam Engine, from the day the era
 * turns until it is learned).
 */
export function brickTeaches(state: WorldState): boolean {
  if (!eraAtLeast(state, 'steam')) return false;
  for (const s of state.innovations) {
    if (s.unlockedTick >= 0) continue;
    const def = content.innovationById.get(s.id);
    if (def?.measure === 'brickSinceEra' && rankAtLeast(state, def.rank)) return true;
  }
  return false;
}

/**
 * True when a building of def `have` counts as a `want` for `requires.built`: the same def, or one
 * it upgrades into (a cottage that became a townhouse is still one of the four cottages the
 * builder's yard asks for; counting only cottages locked the yard again as homes upgraded).
 */
export function countsAsBuilt(have: string, want: string): boolean {
  let def: string | undefined = want;
  for (let guard = 0; def && guard < 8; guard++) {
    if (def === have) return true;
    def = content.buildingById.get(def)?.upgradesTo?.def;
  }
  return false;
}

/** Playtest round six: every [def, count] in `built` has that many standing (built, not sites). */
export function hasBuilt(
  state: WorldState,
  built: readonly (readonly [string, number])[] | undefined,
): boolean {
  if (!built) return true;
  for (const [def, count] of built) {
    let n = 0;
    for (const b of state.buildings) if (b.stage === 'built' && countsAsBuilt(b.def, def)) n++;
    if (n < count) return false;
  }
  return true;
}

/**
 * Unlocks an innovation now (its condition held, or a story reward completed it): marks it, adds its
 * unlock ids to hearth.unlocked, emits innovation.unlocked. False when unknown or already unlocked.
 */
export function unlockInnovation(state: WorldState, ctx: TickCtx | null, id: string): boolean {
  const s = state.innovations.find((i) => i.id === id);
  const def = content.innovationById.get(id);
  if (!s || !def || s.unlockedTick >= 0) return false;
  s.unlockedTick = state.tick;
  s.progress = 100;
  for (const u of def.unlocks) if (!state.hearth.unlocked.includes(u)) state.hearth.unlocked.push(u);
  ctx?.events.push({ e: 'innovation.unlocked', i: innovationView(state, id) });
  return true;
}
