// Helpers for the town meeting's tests: a village the meeting has opened in, and its clock. Only the
// meeting's own pass runs as the hours go by, so a season takes no longer than the rules need.
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Lens, SeatId, WorldState } from '../../src/contracts';
import { meeting } from '../../src/systems/meeting';
import { refreshRows } from '../../src/systems/places/rows';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { place } from '../village/helpers';
import { villageFixture } from '../fixtures/village';
import { run } from '../helpers';

export type Seats = readonly { name: string; lens: Lens }[];
export const PAIR: Seats = [
  { name: 'Ada', lens: 'hearth' },
  { name: 'Bo', lens: 'ledger' },
];
export const SOLO: Seats = [{ name: 'Ada', lens: 'hearth' }];

/** A village with a tavern, farms and a gate, on the first morning of a season, with the meeting open or not. */
export function meetingVillage(seats: Seats = PAIR, open = true): WorldState {
  const { state } = villageFixture();
  place(state, 'tavern', 70, 40);
  const farm = place(state, 'farmstead', 80, 30, 0, 'market-garden');
  const dairy = place(state, 'farmstead', 90, 30, 0, 'dairy');
  const idle = state.residents.filter((r) => r.stage === 'adult' && r.jobId === 0);
  for (const [i, b] of [farm, farm, dairy, dairy].entries()) {
    const r = idle[i];
    if (!r) break;
    r.jobId = b.id;
    b.rt!.workers.push(r.id);
  }
  for (const r of state.residents) r.bond = 3;
  state.seats = seats.map((s, i) => ({
    seat: i as SeatId,
    name: s.name,
    color: 0xd9822b,
    lens: s.lens,
    lastSeenTick: 0,
  }));
  state.time.connected = state.seats.map((s) => s.seat);
  state.time.desired = [0, 0, 0, 0];
  state.tick = at(DAYS_PER_SEASON, 6);
  if (open) state.table.opened = [['meeting', 0]];
  refreshRows(state, createTickCtx(state));
  return state;
}

/** The tick of `hour`:00 on a day index. */
export function at(day: number, hour: number): number {
  return day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;
}

/** Lets the hours go by to `hour`:00 on `day`, the meeting's pass on each; returns what it said. */
export function passTo(state: WorldState, day: number, hour: number): SimCtx {
  const ctx = createTickCtx(state);
  const to = at(day, hour);
  while (state.tick < to) {
    state.tick += TICKS_PER_HOUR;
    meeting.tick(state, ctx);
  }
  return ctx;
}

/** The meeting's pass, now. */
export function pass(state: WorldState): SimCtx {
  const ctx = createTickCtx(state);
  meeting.tick(state, ctx);
  return ctx;
}

/** A seat lays a hand, clock stopped. */
export function lay(state: WorldState, seat: SeatId, side: 0 | 1 | null): SimCtx {
  return run(state, { t: 'meeting.hand', side }, seat, state.lastTurn + 1);
}

/** What the feed and the letters said. */
export function said(ctx: SimCtx, kind?: string): string[] {
  return ctx.events.flatMap((e) => (e.e === 'notify' && (!kind || e.kind === kind) ? [e.text] : []));
}
