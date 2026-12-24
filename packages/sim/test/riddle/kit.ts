// Grown towns to be puzzled in, and what a test of the riddle needs of them: seats at the table (or one, or one
// away), the riddle opened, and the clock played on hour by hour.
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Command, Lens, Riddle, SeatId, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import { dayIndex, hourOf } from '../../src/systems/economy/time';
import { deal, open, pick } from '../../src/systems/riddle/course';
import { createTickCtx, runTick, type SimCtx } from '../../src/turn';
import v14 from '../golden/v14-grown-village.json';
import v8 from '../golden/v8-willow-day70.json';
import v9 from '../golden/v9-ember-day84.json';
import { run } from '../helpers';

export const TOWNS = { ember: v9.save, village: v14.save, willow: v8.save } as const;
export type TownName = keyof typeof TOWNS;
export const TOWN_NAMES: readonly TownName[] = ['ember', 'village', 'willow'];

export type Seats = readonly { name: string; lens: Lens; here?: boolean }[];
export const PAIR: Seats = [
  { name: 'Ada', lens: 'hearth' },
  { name: 'Bo', lens: 'ledger' },
];
export const AWAY: Seats = [
  { name: 'Ada', lens: 'hearth' },
  { name: 'Bo', lens: 'ledger', here: false },
];
export const SOLO: Seats = [{ name: 'Ada', lens: 'hearth' }];

/** The tick of `hour`:00 on a day index. */
export function tickOf(day: number, hour: number): number {
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** A grown town with these seats at the table and the riddle open to it. */
export function town(name: TownName = 'village', seats: Seats = PAIR): WorldState {
  const s = deserialize(base64ToBytes(TOWNS[name]));
  s.seats = seats.map((x, i) => ({
    seat: i as SeatId,
    name: x.name,
    color: 0xd9822b,
    lens: x.lens,
    lastSeenTick: s.tick,
  }));
  s.time.connected = seats.flatMap((x, i) => (x.here === false ? [] : [i as SeatId]));
  s.time.desired = [0, 0, 0, 0];
  s.table.opened = [
    ['hand', 0],
    ['meeting', 0],
    ['riddle', 0],
  ];
  return s;
}

/** The first evening from now that a riddle may be picked on: the last of a season, at nine. */
export function pickEvening(s: WorldState): number {
  let day = dayIndex(s.tick);
  while (day % DAYS_PER_SEASON !== DAYS_PER_SEASON - 1) day += 1;
  return day;
}

/** Runs the whole town on to `hour`:00 of a day, collecting what was said. */
export function playTo(s: WorldState, day: number, hour: number): SimCtx {
  const ctx = createTickCtx(s);
  const all = ctx.events;
  const to = tickOf(day, hour);
  while (s.tick < to) runTick(s, ctx);
  ctx.events = all;
  return ctx;
}

/** A seat's command, clock stopped. */
export function act(s: WorldState, seat: SeatId, cmd: Command): SimCtx {
  return run(s, cmd, seat, s.lastTurn + 1);
}

/** A riddle with its question up on the first morning of a season, its first night already done. */
export function riddleOn(s: WorldState, only?: string): Riddle {
  const day = pickEvening(s);
  s.tick = tickOf(day, 21);
  if (!pick(s, day, only)) throw new Error('nobody in this town for it');
  const r = s.riddle.now!;
  s.tick = tickOf(day + 1, 6);
  const at = smallHours(day, 4);
  r.been.push({ night: day, out: at - 60, did: at, home: at + 60 });
  open(s, createTickCtx(s), day + 1);
  if (!s.riddle.now || s.riddle.now.opened < 0) throw new Error('it did not open');
  return r;
}

/** The tick of an hour in the small hours after an evening. */
export function smallHours(night: number, hour: number): number {
  return tickOf(night + 1, hour);
}

/** Moves the clock on to an hour of a day of the riddle's season without playing it, dealing each morning. */
export function morningOf(s: WorldState, day: number, hour = 6): void {
  while (dayIndex(s.tick) < day || hourOf(s.tick) < hour) {
    s.tick += TICKS_PER_HOUR;
    if (hourOf(s.tick) === 6) deal(s, createTickCtx(s), dayIndex(s.tick));
  }
}

/** Who stands after every clue dealt so far, and every answer. */
export function standing(r: Riddle): number[] {
  return r.suspects.filter(
    (id) =>
      r.clues.every((c) => c.text === '' || c.leaves.includes(id)) &&
      r.asked.every((a) => a.leaves.includes(id)),
  );
}

/** Candles and bread in the first storehouse, for a town saved with none. */
export function stock(s: WorldState): void {
  const at = s.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt)!;
  for (const good of ['candles', 'bread']) at.rt!.store[content.goodIndex.get(good)!] = 12;
}
