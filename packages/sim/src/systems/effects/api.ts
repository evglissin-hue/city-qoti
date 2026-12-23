// What bends the town's rules (docs/spec/23-two-at-the-table.md, Shared machinery): the customs settled
// at the meeting, the season's undertakings and the valley's turn, added up by key. A rule reads its own
// key here, once (`100 + townEffect(state, 'crops')` percent), and never learns whose doing it is.
// Pure readers of the saved state; the sum is kept a tick, since a busy rule asks thousands of times.
import { EFFECTS, PERCENT_EFFECTS, type TownEffect, type TownEffectKey } from '@qoti/content';
import type { Place, WorldState } from '../../contracts';
import { sources } from './sources';

interface Sum {
  tick: number;
  turn: number;
  /** Town-wide effects by key; those with a `where` are kept apart for the places. */
  town: Map<TownEffectKey, number>;
  local: TownEffect[];
}

const sums = new WeakMap<WorldState, Sum>();
const PERCENT: ReadonlySet<TownEffectKey> = new Set(PERCENT_EFFECTS);
const NONE: readonly TownEffect[] = [];

function clamp(key: TownEffectKey, n: number): number {
  const most = PERCENT.has(key) ? EFFECTS.percentMost : EFFECTS.pointsMost;
  return n > most ? most : n < -most ? -most : n;
}

function sumOf(state: WorldState): Sum {
  let sum = sums.get(state);
  // A command can seal a custom or turn over a card between two ticks: the turn is part of the key.
  if (sum && sum.tick === state.tick && sum.turn === state.lastTurn) return sum;
  const town = new Map<TownEffectKey, number>();
  let local: TownEffect[] | null = null;
  for (const source of sources) {
    for (const e of source.effects(state)) {
      if (e.where) (local ??= []).push(e);
      else town.set(e.key, (town.get(e.key) ?? 0) + e.n);
    }
  }
  sum = { tick: state.tick, turn: state.lastTurn, town, local: local ?? (NONE as TownEffect[]) };
  sums.set(state, sum);
  return sum;
}

/** Forgets the sum (a command that changes what is in force calls it, so the same turn reads the new one). */
export function effectsChanged(state: WorldState): void {
  sums.delete(state);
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

/** Points of draw in force at a place: the town-wide ones and those whose `where` it meets. */
export function placeEffect(state: WorldState, place: Place): number {
  const sum = sumOf(state);
  let n = sum.town.get('draw') ?? 0;
  for (const e of sum.local) if (e.key === 'draw' && meets(state, place, e)) n += e.n;
  return n === 0 ? 0 : clamp('draw', n);
}

function meets(state: WorldState, place: Place, e: TownEffect): boolean {
  const w = e.where!;
  if (w.host !== undefined && !(place.hosts?.includes(w.host) ?? false)) return false;
  if (w.kind !== undefined && !place.kinds.some((k) => k === w.kind)) return false;
  if (w.tile !== undefined && !place.tiles.includes(w.tile)) return false;
  if (w.by === 'water' && place.parts.water === 0) return false;
  if (w.by === 'tree' && !place.tiles.some((t) => state.map.tree[t]! !== 0)) return false;
  return true;
}
