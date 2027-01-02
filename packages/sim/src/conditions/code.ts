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
import { fifteenMinuteTown, marketDay, oldFriends, porridgeNoMore, reformedAtBond } from './feats';
import { ERA_ORDER, eraAtLeast, eraIndex } from '../systems/era/api';
import { innByRiver, innEvening, innPours } from '../systems/tourism/api';
import { findRoute } from './route';
// The innovations' predicates live with their measures.
import {
  brickSinceEra,
  lodgeByRiver,
  portersBusy,
  quarryWorked,
  rankAtLeastCode,
  stoneRate,
  storyStep,
  timberRate,
} from '../systems/innovations/measures';
// The festival twists' goals.
import { festivalByWater, festivalMenu, festivalPieces, riverFrozen } from '../systems/festivals/predicates';
// Barnaby Ashcombe's arc.
import { bridgeBuilt, dressedWall, raidSeen, watchPosted } from '../systems/threats/conditions';
// The first days guide's goals.
import {
  guideAsked,
  guideDecorAt,
  guideEvening,
  guideFarmland,
  guideFarmWorked,
  guideFoodWorked,
  guideHomes,
  guideInBlack,
  guideLane,
  guidePath,
  guidePathTo,
  guidePlanted,
  guidePond,
  guideWorkshop,
  worksAtOwn,
} from '../systems/guide/goals';
// The story arcs' goals.
import { seasonDeal, stallFlavors } from '../systems/stories/predicates';
// The clockmaker's and the beekeeper's goals and their staged arrivals.
import { decorBy, fitted, storiesFinished, storySettled } from '../systems/stories/predicates';
// Wishes that name a trade or a good on a shelf.
import {
  benchByPond,
  pantryHolds,
  pondCouldBeDug,
  pondNear,
  shelfInReach,
  tradeCouldOpen,
} from '../systems/hearth/wishes/predicates';
// Water wishes ask what the water need itself measures.
import { waterServedCode, wellInReach } from '../systems/residents/needs';

export type CodePredicate = (
  state: WorldState,
  bind: Binding,
  params: readonly [string, number][],
  /** The condition's `ref` (a content id), when it has one. */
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
 * At least `tiles` (default 12) path tiles laid where residents had already worn a
 * desire path into the grass (the Desire Lines achievement).
 */
export function desireLines(state: WorldState, _bind: Binding, params: readonly [string, number][]): boolean {
  return pavedDesireTiles(state) >= param(params, 'tiles', 12);
}

/** The season now is `index` (0 spring to 3 winter); stories time their arrivals by it. */
export function seasonIs(state: WorldState, _bind: Binding, params: readonly [string, number][]): boolean {
  return seasonAt(state.tick).season === param(params, 'index', 0);
}

/** A road route from home to work: door to door without setting foot on grass. */
export function pathRoute(state: WorldState, bind: Binding): boolean {
  return commute(state, bind, true) !== null;
}

/**
 * Playtest item 13: the First Winter trial of the Charter named by `ref` (a Charter id) has
 * been weathered. The trial stays "passed" for good, so the plaque's condition keeps holding.
 */
export function trialPassed(
  state: WorldState,
  _bind: Binding,
  _params: readonly [string, number][],
  ref?: string,
): boolean {
  if (ref !== undefined && state.charter.sealed?.includes(ref)) return true;
  return state.trial?.status === 'passed' && state.trial.charter === ref;
}

/**
 * The valley's era is `ref` (an era id: 'steam') or later; without a ref, `era` (0 the Old Age, 1
 * steam, 2 bright). An unknown era never holds.
 */
export function eraAtLeastCode(
  state: WorldState,
  _bind: Binding,
  params: readonly [string, number][],
  ref?: string,
): boolean {
  const era = ref !== undefined ? ERA_ORDER[eraIndex(ref)] : ERA_ORDER[param(params, 'era', 0)];
  return era !== undefined && eraAtLeast(state, era);
}

// Registry: one line per predicate, alphabetical.
// prettier-ignore
export const codePredicates: ReadonlyMap<string, CodePredicate> = new Map<string, CodePredicate>([
  ['benchByPond', benchByPond],
  ['brickSinceEra', brickSinceEra],
  ['bridgeBuilt', bridgeBuilt],
  ['decorBy', decorBy],
  ['desireLines', desireLines],
  ['dressedWall', dressedWall],
  ['eraAtLeast', eraAtLeastCode],
  ['festivalByWater', festivalByWater],
  ['fitted', fitted],
  ['festivalMenu', festivalMenu],
  ['festivalPieces', festivalPieces],
  ['fifteenMinuteTown', fifteenMinuteTown],
  ['guideAsked', guideAsked],
  ['guideDecorAt', guideDecorAt],
  ['guideEvening', guideEvening],
  ['guideFarmland', guideFarmland],
  ['guideFarmWorked', guideFarmWorked],
  ['guideFoodWorked', guideFoodWorked],
  ['guideHomes', guideHomes],
  ['guideInBlack', guideInBlack],
  ['guideLane', guideLane],
  ['guidePath', guidePath],
  ['guidePathTo', guidePathTo],
  ['guidePlanted', guidePlanted],
  ['guidePond', guidePond],
  ['guideWorkshop', guideWorkshop],
  ['innByRiver', innByRiver],
  ['innEvening', innEvening],
  ['innPours', innPours],
  ['lanternRoute', lanternRoute],
  ['lodgeByRiver', lodgeByRiver],
  ['marketDay', marketDay],
  ['oldFriends', oldFriends],
  ['pantryHolds', pantryHolds],
  ['pathRoute', pathRoute],
  ['pondCouldBeDug', pondCouldBeDug],
  ['pondNear', pondNear],
  ['porridgeNoMore', porridgeNoMore],
  ['portersBusy', portersBusy],
  ['quarryWorked', quarryWorked],
  ['raidSeen', raidSeen],
  ['rankAtLeast', rankAtLeastCode],
  ['reformedAtBond', reformedAtBond],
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
  ['worksAtOwn', worksAtOwn],
]);
