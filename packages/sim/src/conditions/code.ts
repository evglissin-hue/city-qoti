// Named code predicates for the Condition DSL's escape hatch ({ code: 'lanternRoute' }), for the
// rules a JSON condition cannot say well: anything about the route a resident actually walks.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../constants';
import type { Rect, WorldState } from '../contracts';
import { seasonAt } from '../state/seasons';
import { doorTileOf } from '../systems/movement/api';
import { pavedDesireTiles } from '../systems/traffic/wear';
import { decorInRect, decorTileX, decorTileZ, expandRect } from './geo';
import type { Binding } from './index';
import { marketDay, porridgeNoMore } from './feats';
import { findRoute } from './route';
// I2 (C4C): the innovations' predicates live with their measures.
import {
  lodgeByRiver,
  portersBusy,
  quarryWorked,
  rankAtLeastCode,
  stoneRate,
  storyStep,
  timberRate,
} from '../systems/innovations/measures';
// I3 (C5B): the festival twists' goals.
import { festivalByWater, festivalMenu, festivalPieces, riverFrozen } from '../systems/festivals/predicates';
// I3 (C5D): Barnaby Ashcombe's arc.
import { bridgeBuilt, dressedWall, raidSeen, watchPosted } from '../systems/threats/conditions';
// I3 (C5H): the first days guide's goals.
import {
  guideFarmland,
  guideFoodWorked,
  guideHomes,
  guideInBlack,
  guideLane,
  guidePath,
  guidePond,
} from '../systems/guide/goals';
// R1 (R1D): the story arcs' goals.
import { seasonDeal, stallFlavors } from '../systems/stories/predicates';
// P7 (P7H): the clockmaker's and the beekeeper's goals and their staged arrivals.
import { decorBy, fitted, storiesFinished, storySettled } from '../systems/stories/predicates';
// R1 (R1D): wishes that name a trade or a good on a shelf.
import {
  benchByPond,
  pantryHolds,
  pondCouldBeDug,
  pondNear,
  shelfInReach,
  tradeCouldOpen,
} from '../systems/hearth/wishes/predicates';
// P1 (playtest): water wishes ask what the water need itself measures.
import { waterServedCode, wellInReach } from '../systems/residents/needs';

export type CodePredicate = (
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
  /** I3 (C5.0): the condition's `ref` (a content id), when it has one. */
  ref?: string,
) => boolean;

function param(params: readonly [string, number][], name: string, fallback: number): number {
  for (const [k, v] of params) if (k === name) return v;
  return fallback;
}

/** The walk from work to home, door to door, or null when either is missing or unreachable. */
function commute(state: WorldState, bind: Binding, roadsOnly: boolean): number[] | null {
  if (!bind.home || !bind.work) return null;
  const from = doorTileOf(state, bind.work);
  const to = doorTileOf(state, bind.home);
  if (from < 0 || to < 0) return null;
  return findRoute(state, from, to, roadsOnly);
}

/**
 * Lanterns along `share` percent (default 50) of the route home from work: a route tile is lit
 * when a lantern stands on it or on one of its eight neighbors.
 */
export function lanternRoute(state: WorldState, bind: Binding, params: readonly [string, number][]): boolean {
  const route = commute(state, bind, false);
  if (!route || route.length === 0) return false;
  let rect: Rect = [MAP_SIZE, MAP_SIZE, -1, -1];
  for (const i of route) {
    const x = i % MAP_SIZE;
    const z = (i - x) / MAP_SIZE;
    rect = [Math.min(rect[0], x), Math.min(rect[1], z), Math.max(rect[2], x), Math.max(rect[3], z)];
  }
  const lit = new Set<number>();
  for (const d of decorInRect(state, expandRect(rect, 1))) {
    if (!content.decorById.get(d.def)?.tags.includes('lantern')) continue;
    const x = decorTileX(d);
    const z = decorTileZ(d);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) lit.add((z + dz) * MAP_SIZE + x + dx);
  }
  let n = 0;
  for (const i of route) if (lit.has(i)) n++;
  return n * 100 >= param(params, 'share', 50) * route.length;
}

/**
 * I2 (C4B): at least `tiles` (default 12) path tiles laid where residents had already worn a
 * desire path into the grass (the Desire Lines achievement).
 */
export function desireLines(state: WorldState, _bind: Binding, params: readonly [string, number][]): boolean {
  return pavedDesireTiles(state) >= param(params, 'tiles', 12);
}

/** I3 (C5A): the season now is `index` (0 spring to 3 winter); stories time their arrivals by it. */
export function seasonIs(state: WorldState, _bind: Binding, params: readonly [string, number][]): boolean {
  return seasonAt(state.tick).season === param(params, 'index', 0);
}

/** A road route from home to work: door to door without setting foot on grass. */
export function pathRoute(state: WorldState, bind: Binding): boolean {
  return commute(state, bind, true) !== null;
}

/**
 * P1 (playtest item 13): the First Winter trial of the Charter named by `ref` (a Charter id) has
 * been weathered. The trial stays "passed" for good, so the plaque's condition keeps holding.
 */
export function trialPassed(
  state: WorldState,
  _bind: Binding,
  _params: readonly [string, number][],
  ref?: string,
): boolean {
  return state.trial?.status === 'passed' && state.trial.charter === ref;
}

// Registry: one line per predicate, alphabetical.
// prettier-ignore
export const codePredicates: ReadonlyMap<string, CodePredicate> = new Map<string, CodePredicate>([
  ['benchByPond', benchByPond],
  ['bridgeBuilt', bridgeBuilt],
  ['decorBy', decorBy],
  ['desireLines', desireLines],
  ['dressedWall', dressedWall],
  ['festivalByWater', festivalByWater],
  ['fitted', fitted],
  ['festivalMenu', festivalMenu],
  ['festivalPieces', festivalPieces],
  ['guideFarmland', guideFarmland],
  ['guideFoodWorked', guideFoodWorked],
  ['guideHomes', guideHomes],
  ['guideInBlack', guideInBlack],
  ['guideLane', guideLane],
  ['guidePath', guidePath],
  ['guidePond', guidePond],
  ['lanternRoute', lanternRoute],
  ['lodgeByRiver', lodgeByRiver],
  ['marketDay', marketDay],
  ['pantryHolds', pantryHolds],
  ['pathRoute', pathRoute],
  ['pondCouldBeDug', pondCouldBeDug],
  ['pondNear', pondNear],
  ['porridgeNoMore', porridgeNoMore],
  ['portersBusy', portersBusy],
  ['quarryWorked', quarryWorked],
  ['raidSeen', raidSeen],
  ['rankAtLeast', rankAtLeastCode],
  ['riverFrozen', riverFrozen],
  ['seasonDeal', seasonDeal],
  ['seasonIs', seasonIs],
  ['shelfInReach', shelfInReach],
  ['stallFlavors', stallFlavors],
  ['stoneRate', stoneRate],
  ['storiesFinished', storiesFinished],
  ['storySettled', storySettled],
  ['storyStep', storyStep],
  ['timberRate', timberRate],
  ['tradeCouldOpen', tradeCouldOpen],
  ['trialPassed', trialPassed],
  ['watchPosted', watchPosted],
  ['waterServed', waterServedCode],
  ['wellInReach', wellInReach],
]);
