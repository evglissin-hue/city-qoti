// P12E test helpers: a Village with a flood that reaches its stores, a bench to gather at, a memorial
// placed by command, and the clock walked to a mark's anniversary.
import { content } from '@qoti/content';
import { DAYS_PER_YEAR, MAP_SIZE, TILE_FP } from '../../src/constants';
import { dayIndex } from '../../src/systems/economy/time';
import { refreshRows } from '../../src/systems/places/rows';
import type { Command, Mark, SeatId, SimEvent, WorldState } from '../../src/contracts';
import { placeState } from '../../src/state/evenings';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { placeIndex } from '../../src/systems/places';
import { tickOn } from '../../src/systems/threats/api';
import { flood } from '../../src/systems/weather';
import { createTickCtx } from '../../src/turn';
import { rejection, run } from '../helpers';
import { floodTown } from '../projects/forecasts';
import { addDecorAt } from '../fixtures/seasonsPlace';

export const S = MAP_SIZE;

/** The flood town's flood, now: returns the events it sent. */
export function floodNow(state: WorldState): SimEvent[] {
  const v = state.weather.events.find((e) => e.event === 'flood')!;
  const ctx = createTickCtx(state);
  flood(state, ctx, v);
  return ctx.events;
}

/** The P12D flood town with its flood come: one flood mark on its richest store. */
export function markedTown(): { state: WorldState; mark: Mark } {
  const { state } = floodTown();
  floodNow(state);
  return { state, mark: state.marks[0]! };
}

/** Places a decor piece by command at tile (x, z)'s middle; the reject reason, or undefined. */
export function placePiece(
  state: WorldState,
  def: string,
  tile: number,
  seat: SeatId = 0,
): string | undefined {
  const cmd: Command = {
    t: 'decor.place',
    def,
    fx: (tile % S) * TILE_FP + (TILE_FP >> 1),
    fz: Math.floor(tile / S) * TILE_FP + (TILE_FP >> 1),
    rot: 0,
  };
  return rejection(run(state, cmd, seat));
}

/** Tiles at exactly `d` tiles (the larger axis) from `tile`, in tile order. */
export function ring(tile: number, d: number): number[] {
  const x0 = tile % S;
  const z0 = Math.floor(tile / S);
  const out: number[] = [];
  for (let z = z0 - d; z <= z0 + d; z++)
    for (let x = x0 - d; x <= x0 + d; x++)
      if (Math.max(Math.abs(x - x0), Math.abs(z - z0)) === d) out.push(z * S + x);
  return out;
}

/** Places a piece by command on the first free tile at exactly `d` from `tile`; its decor id. */
export function placeAt(state: WorldState, def: string, tile: number, d: number, seat: SeatId = 0): number {
  for (const t of ring(tile, d)) {
    if (placePiece(state, def, t, seat) === undefined) return state.decor[state.decor.length - 1]!.id;
  }
  throw new Error(`no room for ${def} at ${d} tiles`);
}

/** A bench (a place: seats) set beside a tile, the place index refreshed; the place's id. */
export function benchBy(state: WorldState, tile: number): string {
  const x = tile % S;
  const z = Math.floor(tile / S);
  const before = new Set(placeIndex(state).places.map((p) => p.id));
  for (const [dx, dz] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [2, 0],
    [0, 2],
  ] as const) {
    addDecorAt(state, 'bench', x + dx + 0.5, z + dz + 0.5);
    bumpPlaceInputs(state);
    const fresh = placeIndex(state).places.find((p) => !before.has(p.id) && p.household === undefined);
    if (fresh) {
      refreshRows(state, createTickCtx(state));
      return fresh.id;
    }
  }
  throw new Error('no place formed');
}

/** The clock at `hour` on the mark's anniversary `years` on. */
export function anniversaryTick(mark: Mark, years: number, hour: number): number {
  return tickOn(mark.lines[0]!.day + years * DAYS_PER_YEAR, hour);
}

/** Sets tonight's evening as held today with `n` visitors at the place (the close's tally). */
export function eveningWith(state: WorldState, placeId: string, n: number): void {
  state.evenings.tonight.day = dayIndex(state.tick);
  const row = placeState(state, placeId);
  if (!row) throw new Error(`no row for ${placeId}`);
  row.visitors.push(n);
}

export const PIECES = {
  flood: 'high-water-post',
  raid: 'gate-plaque',
  wolves: 'wolf-stone',
} as const;

export function decorDef(id: string) {
  return content.decorById.get(id)!;
}
