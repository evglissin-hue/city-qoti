// Helpers for the evening walk's tests: the test village of an evening, two seats at the table or one, and
// turns that run the whole town, so what a walk does is seen among everything else that goes on.
import type { Command, Lens, SeatId, SimEvent, WorldState } from '../../src/contracts';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import { MAP_SIZE } from '../../src/constants';
import { content } from '@qoti/content';
import { recheckPlaces } from '../../src/systems/places';
import { refreshRows } from '../../src/systems/places/rows';
import { applyTurn, createTickCtx, type SimCtx } from '../../src/turn';
import { villageFixture, type VillageFixture } from '../fixtures/village';

export type Seats = readonly { name: string; lens: Lens }[];
export const PAIR: Seats = [
  { name: 'Ada', lens: 'hearth' },
  { name: 'Bo', lens: 'ledger' },
];
export const SOLO: Seats = [{ name: 'Ada', lens: 'hearth' }];

/** The day the tests' evenings fall on: a fair one in the second spring of the village. */
export const DAY = 3;

/** The tick of an hour (parts of one allowed) on a day index. */
export function at(day: number, hour: number): number {
  return Math.round((day + (hour - 6) / 24) * TICKS_PER_DAY);
}

export function tileOf(x: number, z: number): number {
  return z * MAP_SIZE + x;
}

export interface Evening extends VillageFixture {
  state: WorldState;
}

/** The test village at an hour of its evening, with everybody at the table and the guide long over. */
export function evening(hour = 17, seats: Seats = PAIR, day = DAY): Evening {
  const v = villageFixture();
  const s = v.state;
  s.seats = seats.map((x, i) => ({
    seat: i as SeatId,
    name: x.name,
    color: 0xd9822b,
    lens: x.lens,
    lastSeenTick: 0,
  }));
  s.time.connected = s.seats.map((x) => x.seat);
  s.time.desired = [1, 1, 1, 1];
  s.guide.over = true;
  s.tick = at(day, hour);
  s.weather.today = 'clear';
  s.economy.treasury = 100_000;
  refreshRows(s, createTickCtx(s));
  return v;
}

/** One command, on a turn of its own; the reason it was refused, or null. */
export function go(state: WorldState, cmd: Command, seat: SeatId = 0): string | null {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  return no && no.e === 'command.rejected' ? no.reason : null;
}

/** Lets the town run until `n` more ticks have gone by; what it said meanwhile. */
export function pass(state: WorldState, n: number): SimEvent[] {
  const ctx: SimCtx = createTickCtx(state);
  const to = state.tick + n;
  for (let i = 0; state.tick < to; i++) {
    if (i > n * 12) throw new Error(`the clock stands still at ${state.tick}`);
    applyTurn(state, { t: state.lastTurn + 1, cmds: [] }, ctx);
  }
  return ctx.events;
}

/** Turns of the relay, whatever the clock does with them. */
export function turns(state: WorldState, n: number): SimEvent[] {
  const ctx = createTickCtx(state);
  for (let i = 0; i < n; i++) applyTurn(state, { t: state.lastTurn + 1, cmds: [] }, ctx);
  return ctx.events;
}

/** Puts a piece down at a tile, by a seat. */
export function piece(state: WorldState, def: string, x: number, z: number, seat: SeatId = 0): number {
  const id = state.nextId++;
  const fp = (n: number): number => n * TILE_FP + TILE_FP / 2;
  state.decor.push({ id, def, fx: fp(x), fz: fp(z), rot: 0, builtBy: seat });
  if (!content.decorById.has(def)) throw new Error(`no piece ${def}`);
  recheckPlaces(state);
  refreshRows(state, createTickCtx(state));
  return id;
}

export const HOUR = TICKS_PER_HOUR;
