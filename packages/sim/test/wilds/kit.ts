// Grown towns for the valley to take its turn in, and the hours of its year: three saved valleys and the
// client's village on the river, none of them made for it.
import { wildTurnById } from '@qoti/content';
import { DAYS_PER_YEAR, MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { SeatId, WildMove, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { dueOn, groundFor, yearOf } from '../../src/systems/wilds/foretell';
import { readLand } from '../../src/systems/wilds/land';
import { createTickCtx, runTick, type SimCtx } from '../../src/turn';
import v13 from '../golden/v13-willow-day60.json';
import v14 from '../golden/v14-grown-village.json';
import v8 from '../golden/v8-willow-day70.json';
import v9 from '../golden/v9-ember-day84.json';

export const S = MAP_SIZE;

export const TOWNS = { ember: v9.save, oldWillow: v8.save, village: v14.save, willow: v13.save } as const;
export type Town = keyof typeof TOWNS;
export const TOWN_NAMES: readonly Town[] = ['ember', 'oldWillow', 'village', 'willow'];

/** A saved town with these seats at the table. */
export function town(name: Town, seats: readonly SeatId[] = [0, 1]): WorldState {
  const s = deserialize(base64ToBytes(TOWNS[name]));
  s.seats = seats.map((seat) => ({
    seat,
    name: seat === 0 ? 'Ada' : 'Bo',
    color: 0xd9822b,
    lens: seat === 0 ? ('hearth' as const) : ('ledger' as const),
    lastSeenTick: s.tick,
  }));
  s.time.connected = [...seats];
  return s;
}

/** The tick an hour of a day index begins at. */
export function tickOf(day: number, hour = 0): number {
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** The first day index of a season (0 spring to 3 winter) that is still to come. */
export function comingDay(s: WorldState, season: number, day: number): number {
  const year = Math.floor(dayIndex(s.tick) / DAYS_PER_YEAR);
  const at = year * DAYS_PER_YEAR + season * 6 + day - 1;
  return at > dayIndex(s.tick) ? at : at + DAYS_PER_YEAR;
}

/** Runs the town to an hour of a day, whole ticks, with nothing left out. */
export function playTo(s: WorldState, ctx: SimCtx, day: number, hour: number, each?: () => void): void {
  const to = tickOf(day, hour);
  while (s.tick < to) {
    runTick(s, ctx);
    each?.();
    ctx.events.length = 0;
  }
}

export function ctxOf(s: WorldState): SimCtx {
  return createTickCtx(s);
}

export function at(tile: number): [number, number] {
  return [tile % S, Math.floor(tile / S)];
}

/** A move of one kind on the best ground for it, or null where a town has none. */
export function foretold(s: WorldState, id: string): WildMove | null {
  const def = wildTurnById.get(id)!;
  const year = yearOf(dayIndex(s.tick));
  const g = groundFor(readLand(s), def, year, []);
  if (!g) return null;
  return {
    power: def.power,
    turn: id,
    tiles: g.tiles,
    parts: g.parts,
    tile: g.tile,
    told: dayIndex(s.tick),
    due: dueOn(year),
    standing: 'foretold',
    gift: def.gift,
    answered: false,
    count: [0, 0, def.want],
  };
}

/** Ten in the evening before a night of theirs, three moves told: for the nights that are played with the whole town running. */
export function eve(name: Town, ids: readonly string[]): { s: WorldState; due: number } {
  const s = town(name);
  const due = comingDay(s, 3, 4);
  s.tick = tickOf(due - 1, 21);
  s.wilds.past = [
    { year: -9, power: 'wood', turn: 'none', tile: 40 * 192 + 40, standing: 'made', name: 'Long Ago' },
  ];
  s.wilds.moves = ids.map((id) => ({ ...foretold(s, id)!, due }));
  const ctx = ctxOf(s);
  playTo(s, ctx, due - 1, 22);
  return { s, due };
}
