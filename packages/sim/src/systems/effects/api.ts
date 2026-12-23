// What bends the town's rules (docs/spec/23-two-at-the-table.md, Shared machinery): the customs settled
// at the meeting, the season's undertakings and the valley's turn, added up by key. A rule reads its own
// key here, once (`100 + townEffect(state, 'crops')` percent), and never learns whose doing it is.
// Pure readers of the saved state; the sum is kept a tick, since a busy rule asks thousands of times.
import { EFFECTS, PERCENT_EFFECTS, type TownEffect, type TownEffectKey } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { Place, WorldState } from '../../contracts';
import { TREE_MATURE, treeStage } from '../../map/layers';
import { roll } from '../../rng/roll';
import { isStandard } from '../../state/hamlet';
import { markCharmDirty } from '../hearth/charm/dirty';
import { bumpPlaceInputs } from '../places/inputs';
import { sources } from './sources';

interface Sum {
  tick: number;
  turn: number;
  /** What each source answered: while every one answers the same list, the sum stands. */
  lists: (readonly TownEffect[])[];
  /** Town-wide effects by key; those with a `where` are kept apart for the places. */
  town: Map<TownEffectKey, number>;
  local: readonly TownEffect[];
}

const sums = new WeakMap<WorldState, Sum>();
const PERCENT: ReadonlySet<TownEffectKey> = new Set(PERCENT_EFFECTS);
const NONE: readonly TownEffect[] = [];

let extra: readonly TownEffect[] = NONE;

/** Tests only: runs `fn` with these in force beside whatever else is. */
export function withEffects<T>(list: readonly TownEffect[], fn: () => T): T {
  const before = extra;
  extra = [...before, ...list];
  try {
    return fn();
  } finally {
    extra = before;
  }
}

function clamp(key: TownEffectKey, n: number): number {
  const most = PERCENT.has(key) ? EFFECTS.percentMost : EFFECTS.pointsMost;
  return n > most ? most : n < -most ? -most : n;
}

/** True when every source answers the list the sum was made from (they keep one while nothing changes). */
function stands(state: WorldState, sum: Sum): boolean {
  if (sum.lists[sources.length] !== extra) return false;
  for (let i = 0; i < sources.length; i++) if (sources[i]!.effects(state) !== sum.lists[i]) return false;
  return true;
}

function sumOf(state: WorldState): Sum {
  let sum = sums.get(state);
  // A command can seal a custom or turn over a card between two ticks: the turn is part of the key.
  if (sum && sum.tick === state.tick && sum.turn === state.lastTurn && sum.lists[sources.length] === extra)
    return sum;
  if (sum && stands(state, sum)) {
    sum.tick = state.tick;
    sum.turn = state.lastTurn;
    return sum;
  }
  const lists = sources.map((source) => source.effects(state));
  lists.push(extra);
  const town = new Map<TownEffectKey, number>();
  let local: TownEffect[] | null = null;
  for (const list of lists) {
    for (const e of list) {
      if (e.where) (local ??= []).push(e);
      else town.set(e.key, (town.get(e.key) ?? 0) + e.n);
    }
  }
  sum = { tick: state.tick, turn: state.lastTurn, lists, town, local: local ?? NONE };
  sums.set(state, sum);
  return sum;
}

/**
 * Call it from the command or the system that puts something in force or takes it out: the sum is made
 * afresh, and places draw by the new rules from their next read. `moved` is what came or went. Noise is
 * written into the charm layers, so when it is among them the map's charm is done again (with nothing
 * said, it is taken to be).
 */
export function effectsChanged(state: WorldState, moved?: readonly TownEffect[]): void {
  sums.delete(state);
  if (!isStandard(state)) return;
  bumpPlaceInputs(state);
  if (!moved || moved.some((e) => e.key === 'noise'))
    markCharmDirty(state, [0, 0, MAP_SIZE - 1, MAP_SIZE - 1]);
}

/** What is in force on a town-wide rule: percent or points, by the key. 0 with nothing in force. */
export function townEffect(state: WorldState, key: TownEffectKey): number {
  const n = sumOf(state).town.get(key);
  return n === undefined ? 0 : clamp(key, n);
}

/** `n` with a percent effect on it, rounded to a whole number; exactly `n` with nothing in force. */
export function bend(state: WorldState, key: TownEffectKey, n: number): number {
  const e = townEffect(state, key);
  return e === 0 ? n : Math.round((n * (100 + e)) / 100);
}

/**
 * `bend` for an amount too small to round: a point of friendship, a family at the gate, a sapling's
 * stage. The part of one left over comes now and then, by a roll of the seed on `a`, `b` and `c` (a day,
 * a tile, an id), so over many it comes out at the percent. Exactly `n` with nothing in force.
 */
export function bendSmall(state: WorldState, key: TownEffectKey, n: number, a = 0, b = 0, c = 0): number {
  const e = townEffect(state, key);
  if (e === 0) return n;
  const hundredths = n * (100 + e);
  const whole = Math.floor(hundredths / 100);
  const rest = hundredths - whole * 100;
  return whole + (rest > 0 && roll(state, key, 100, a, b, c) < rest ? 1 : 0);
}

/** Points of draw in force at a place: the town-wide ones and those whose `where` it meets. */
export function placeEffect(state: WorldState, place: Place): number {
  const sum = sumOf(state);
  let n = sum.town.get('draw') ?? 0;
  for (const e of sum.local) if (e.key === 'draw' && meets(state, place, e)) n += e.n;
  return n === 0 ? 0 : clamp('draw', n);
}

function grownTree(v: number): boolean {
  return v !== 0 && treeStage(v) >= TREE_MATURE;
}

function meets(state: WorldState, place: Place, e: TownEffect): boolean {
  const w = e.where!;
  if (w.host !== undefined && !(place.hosts?.includes(w.host) ?? false)) return false;
  if (w.kind !== undefined && !place.kinds.some((k) => k === w.kind)) return false;
  if (w.tile !== undefined && !place.tiles.includes(w.tile)) return false;
  if (w.by === 'water' && place.parts.water === 0) return false;
  if (w.by === 'tree' && !place.tiles.some((t) => grownTree(state.map.tree[t]!))) return false;
  return true;
}
