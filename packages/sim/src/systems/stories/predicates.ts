// R1 (R1D): the story arcs' named predicates (docs/spec/11-residents.md, the [R1] note), for goals a
// JSON condition cannot say well. Registered in conditions/code.ts, one line each. Pure: reads
// state, never writes.
import { type Condition, content, type StoryStep } from '@qoti/content';
import { evaluate, type Binding } from '../../conditions';
import {
  buildingRect,
  decorInRect,
  decorTileX,
  decorTileZ,
  expandRect,
  tileGap2,
  within,
} from '../../conditions/geo';
import type { WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { hasTag, isFood } from '../../state/zones';
import { soloValley } from '../guide/tasks';

/**
 * What a story step asks now: its own goal and hint, or its solo ones (`StoryStep.solo`) while only
 * one seat has ever joined the valley. The stories pass, the story view and the health view all ask
 * here. Read from the seats each time and never saved, so a partner joining later puts the step's own
 * goal and hint back.
 */
export function stepAsk(state: WorldState, step: StoryStep): { goal: Condition; hint: string } {
  return step.solo && soloValley(state) ? step.solo : step;
}

function param(params: readonly [string, number][], name: string, fallback: number): number {
  for (const [k, v] of params) if (k === name) return v;
  return fallback;
}

/** Odette: at least `flavors` (default 3) kinds of Food in stock at once on the bound market stall. */
export function stallFlavors(state: WorldState, bind: Binding, params: readonly [string, number][]): boolean {
  const stall = bind.market ? findById(state.buildings, bind.market) : undefined;
  if (!stall?.rt || stall.stage !== 'built') return false;
  const need = param(params, 'flavors', 3);
  let n = 0;
  for (let g = 0; g < stall.rt.store.length; g++) {
    if (isFood(g) && (stall.rt.store[g] ?? 0) > 0 && ++n >= need) return true;
  }
  return false;
}

/** Odette: the season plan has taken one of the neighbors' deals (season.setPlan checks it is on offer). */
export function seasonDeal(state: WorldState): boolean {
  return state.seasonPlan.deal !== null;
}

// --- P7H: the clockmaker's and the beekeeper's goals ---------------------------------------------

/** A `ref` of two ids joined by a colon ('flower:apiary'), or null when it is not one. */
function pair(ref: string | undefined): [string, string] | null {
  const i = ref === undefined ? -1 : ref.indexOf(':');
  return i <= 0 || i === ref!.length - 1 ? null : [ref!.slice(0, i), ref!.slice(i + 1)];
}

/**
 * Some built building answering to `ref`'s second id (a def id, a trade or a tag) has `atLeast`
 * (default 1) decor pieces of its first id (a decor id or a tag) within `within` tiles (default 3):
 * 'flower:apiary' is flowers by the hives, 'seat:town-hall' seats where folk gather.
 */
export function decorBy(
  state: WorldState,
  _bind: Binding,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const ids = pair(ref);
  if (!ids) return false;
  const [piece, host] = ids;
  const n = param(params, 'within', 3);
  const need = param(params, 'atLeast', 1);
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !hasTag(b, host)) continue;
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const rect = buildingRect(b, def);
    let found = 0;
    for (const d of decorInRect(state, expandRect(rect, n))) {
      if (d.def !== piece && !content.decorById.get(d.def)?.tags.includes(piece)) continue;
      if (within(tileGap2(decorTileX(d), decorTileZ(d), rect), n) && ++found >= need) return true;
    }
  }
  return false;
}

/** Some built building answering to `ref`'s second id wears the module of its first ('tower:town-hall'). */
export function fitted(
  state: WorldState,
  _bind: Binding,
  _params: readonly [string, number][],
  ref?: string,
): boolean {
  const ids = pair(ref);
  if (!ids) return false;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !hasTag(b, ids[1])) continue;
    for (const m of b.rt?.modules ?? []) if (m[1] === ids[0]) return true;
  }
  return false;
}

/** At least `atLeast` (default 1) story arcs are finished: their finale given. */
export function storiesFinished(
  state: WorldState,
  _bind: Binding,
  params: readonly [string, number][],
): boolean {
  let n = 0;
  for (const s of state.stories) {
    const arc = content.storyById.get(s.arc);
    if (arc && s.residentId !== 0 && s.step >= arc.steps.length) n++;
  }
  return n >= param(params, 'atLeast', 1);
}

/**
 * The arc `ref` is not waiting for a home: its character lives here, or its arrival does not hold
 * now. A later arc's arrival names the arcs it lets go first, so the one empty home is never fought
 * over (the stories pass walks the rows in arc id order). Never name an arc that names this one back.
 */
export function storySettled(
  state: WorldState,
  _bind: Binding,
  _params: readonly [string, number][],
  ref?: string,
): boolean {
  const arc = ref === undefined ? undefined : content.storyById.get(ref);
  if (!arc) return true;
  for (const s of state.stories) if (s.arc === arc.id && s.residentId !== 0) return true;
  return !evaluate(state, arc.arrival, {});
}
