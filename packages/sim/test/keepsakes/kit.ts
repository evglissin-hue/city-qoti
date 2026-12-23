// Helpers for the tests of places that remember: a village in its second year with benches of its own on
// open ground, and its clock. The hours go by with the place pass and the keepsakes' own pass alone, so a
// day costs what the rules cost and nothing else moves.
import { RoundFlags, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import type { EntityId, Lens, PlaceState, SeatId, WorldState } from '../../src/contracts';
import { placeState } from '../../src/state/evenings';
import { patterns, PATTERNS_OFFSET } from '../../src/systems/hearth/patterns';
import { keepsakes } from '../../src/systems/keepsakes';
import { remember, type MemoryWords } from '../../src/systems/keepsakes/api';
import { placeIndex, places } from '../../src/systems/places';
import { dayIndex } from '../../src/systems/residents/time';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';
import { run } from '../helpers';

/** A tile's middle, in the fixed point decor stands on. */
export const fp = (t: number) => t * TILE_FP + TILE_FP / 2;

/** The tick of `hour`:00 on a day index, just as the hour's pass is about to run. */
export function at(day: number, hour: number): number {
  return day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR + PATTERNS_OFFSET;
}

/** Autumn of the second year. */
export const DAY = 24 + 13;

export function rememberingVillage(names: readonly string[] = ['Ada', 'Bo']): WorldState {
  const { state } = villageFixture();
  state.seats = names.map((name, i) => ({
    seat: i as SeatId,
    name,
    color: 0xd9822b,
    lens: (i === 0 ? 'hearth' : 'ledger') as Lens,
    lastSeenTick: 0,
  }));
  state.time.connected = state.seats.map((s) => s.seat);
  state.time.desired = [0, 0, 0, 0];
  // Tests put down more than a village could pay for in an evening.
  state.economy.treasury = 10_000_000;
  state.hearth.unlocked.push('brazier', 'bonfire');
  state.tick = at(DAY, 12);
  hourPass(state);
  return state;
}

/** The passes of one hour that have to do with places. */
export function hourPass(state: WorldState): SimCtx {
  const ctx = createTickCtx(state);
  patterns.tick(state, ctx);
  places.tick(state, ctx);
  keepsakes.tick(state, ctx);
  return ctx;
}

/** Lets the hours go by to `hour`:00 on `day`. */
export function passTo(state: WorldState, day: number, hour: number): void {
  const to = at(day, hour);
  while (state.tick < to) {
    state.tick += TICKS_PER_HOUR;
    hourPass(state);
  }
}

/** Puts a piece down by command and returns its id. */
export function put(state: WorldState, def: string, x: number, z: number, seat: SeatId = 0): EntityId {
  const n = state.decor.length;
  const ctx = run(state, { t: 'decor.place', def, fx: fp(x), fz: fp(z), rot: 0 }, seat, state.lastTurn + 1);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  if (state.decor.length !== n + 1) throw new Error(`${def} at ${x},${z}: ${JSON.stringify(no)}`);
  return state.decor[state.decor.length - 1]!.id;
}

/** A bench with its place found and named. */
export function bench(state: WorldState, x: number, z: number, seat: SeatId = 0): EntityId {
  const id = put(state, 'bench', x, z, seat);
  hourPass(state);
  return id;
}

export const benchPlace = (id: EntityId) => `seats:${id}`;

/** Something happened there. Throws unless it was written down. */
export function happened(
  state: WorldState,
  where: string | number,
  kind = 'picnic',
  who: readonly EntityId[] = [],
  words: MemoryWords = { n: 7 },
): void {
  if (!remember(state, createTickCtx(state), where, kind, who, words))
    throw new Error(`${kind} was not kept at ${where}`);
}

/** What a place remembers, by kind, oldest first. */
export function kinds(state: WorldState, id: string): string[] {
  return (placeState(state, id)?.memories ?? []).map((m) => m.kind);
}

export function rowOf(state: WorldState, id: string): PlaceState {
  const row = placeState(state, id);
  if (!row) throw new Error(`no row for ${id}`);
  return row;
}

/** Every memory in town, on a row or waiting. */
export function everywhere(state: WorldState): { kept: string[]; waiting: string[] } {
  return {
    kept: state.places.flatMap((p) => (p.memories ?? []).map((m) => `${p.id} ${m.kind}`)),
    waiting: state.keepsakes.orphans.flatMap((o) => o.memories.map((m) => `${o.tile} ${m.kind}`)),
  };
}

export function placeIds(state: WorldState): string[] {
  return placeIndex(state).places.map((p) => p.id);
}

/** Sits people down at a place now, as an evening's round would. */
export function sit(state: WorldState, placeId: string, ids: readonly EntityId[]): void {
  const place = placeIndex(state).byId.get(placeId)!;
  for (const id of ids) {
    const r = state.residents.find((x) => x.id === id)!;
    r.roundDay = dayIndex(state.tick);
    r.roundEvening = 0;
    r.round = [
      { place: placeId, kind: 'sit', tile: place.tile, draw: 50, flags: SEATED, arrived: state.tick - 10 },
    ];
    r.activity = { kind: 'leisure', tile: place.tile };
    r.tile = place.tile;
    r.move = null;
    r.inside = 0;
  }
}

const SEATED = RoundFlags.seated | RoundFlags.arrived;
