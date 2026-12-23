// A grown village to play the hand in, and the little a test of it needs: the first morning of a season,
// two seats at the table (or one), one undertaking in force, and an evening's crowds written by hand.
import { type UndertakingDef, undertakingById } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
} from '../../src/constants';
import type { Asked, Command, Decor, PlaceState, SeatId, Undertaken, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { byPlaceId, emptyTally, newPlaceState, placeState } from '../../src/state/evenings';
import { deserialize } from '../../src/state/serialize';
import { worldIndex } from '../../src/state/worldIndex';
import { dayIndex } from '../../src/systems/economy/time';
import { ruleOf } from '../../src/systems/hand/rules';
import type { CardRule } from '../../src/systems/hand/rules/rule';
import { recount, seasonHour } from '../../src/systems/hand/season';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { createTickCtx, type SimCtx } from '../../src/turn';
import v14 from '../golden/v14-grown-village.json';
import { run } from '../helpers';

/** The client's grown village on the river, as the migration tests keep it. */
const GROWN = base64ToBytes(v14.save);

/** The tick an hour of a day index begins at. */
export function tickOf(day: number, hour = 0): number {
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** A Village of 167 on the river, the clock stopped, with these seats at the table. */
export function grown(seats: readonly SeatId[] = [0, 1]): WorldState {
  const s = deserialize(GROWN);
  s.seats = seats.map((seat) => ({
    seat,
    name: seat === 0 ? 'Ada' : 'Bo',
    color: 0xd9822b,
    lens: seat === 0 ? ('hearth' as const) : ('ledger' as const),
    lastSeenTick: s.tick,
  }));
  s.time.connected = [...seats];
  s.time.desired = [0, 0, 0, 0];
  s.table.opened = [['hand', dayIndex(s.tick)]];
  return s;
}

/** Moves the calendar on to an hour of a day of the next season of its kind (0 spring to 3 winter). */
export function turnTo(s: WorldState, season: number, day = 1, hour = 6): WorldState {
  let index = Math.floor(dayIndex(s.tick) / DAYS_PER_SEASON);
  while (index % 4 !== season) index++;
  s.tick = tickOf(index * DAYS_PER_SEASON + day - 1, hour);
  s.weather.today = 'clear';
  return s;
}

export function hourOn(s: WorldState, hour: number, day = dayIndex(s.tick)): void {
  s.tick = tickOf(day, hour) + 1;
}

export function play(s: WorldState, seat: SeatId, cmd: Command): SimCtx {
  return run(s, cmd, seat);
}

/** A piece put on a tile by nobody's rules, by id. */
export function lend(s: WorldState, def: string, tile: number): number {
  const id = s.nextId++;
  const at = (v: number): number => v * TILE_FP + (TILE_FP >> 1);
  const d = {
    id,
    def,
    fx: at(tile % MAP_SIZE),
    fz: at(Math.floor(tile / MAP_SIZE)),
    rot: 0,
    builtBy: 0,
  } as Decor;
  s.decor.push(d);
  worldIndex(s).decorGrid.add(d);
  bumpPlaceInputs(s);
  return id;
}

// --- One undertaking in force -------------------------------------------------------------------------

export interface Under {
  s: WorldState;
  ctx: SimCtx;
  u: Undertaken;
  def: UndertakingDef;
  rule: CardRule;
}

/** One card in force on its own in a town that can be asked for it (`asked` where the test says what for). */
export function undertake(s: WorldState, card: string, asked?: Asked): Under {
  const def = undertakingById.get(card)!;
  const rule = ruleOf(card)!;
  const what = asked ?? rule.ask(s, def);
  if (!what) throw new Error(`${card} is no card for this town`);
  const u: Undertaken = { card, by: 0, value: 0, ...what };
  s.hand.season = {
    season: Math.floor(dayIndex(s.tick) / DAYS_PER_SEASON),
    laid: dayIndex(s.tick),
    name: 'The Season',
    cards: [u],
    force: [],
    terms: [],
  };
  const ctx = createTickCtx(s);
  rule.begin?.(s, ctx, u, def);
  recount(s);
  return { s, ctx, u, def, rule };
}

/** The hand's own hour, at an hour of a day, with nothing else of the town run. */
export function atHour({ s, ctx }: Under, hour: number, day = dayIndex(s.tick)): void {
  hourOn(s, hour, day);
  seasonHour(s, ctx, hour);
}

// --- Evenings -----------------------------------------------------------------------------------------

/** Begins this evening: nobody out yet, and these places with so many visitors. */
export function evening(
  s: WorldState,
  day: number,
  crowds: readonly (readonly [place: string, folk: number])[] = [],
  out: readonly [out: number, grownups: number] = [60, 100],
): void {
  hourOn(s, 17, day);
  s.evenings.tonight = { ...emptyTally(day), out: out[0], grownups: out[1] };
  for (const row of s.places) {
    row.visitors.push(0);
    row.sold.push(0);
    if (row.visitors.length > 6) {
      row.visitors.shift();
      row.sold.shift();
    }
  }
  for (const [id, n] of crowds) {
    const row = rowOf(s, id);
    row.visitors[row.visitors.length - 1] = n;
  }
}

/** A place's saved row, made if the pass has not been round since the place was. */
export function rowOf(s: WorldState, id: string): PlaceState {
  const row = placeState(s, id);
  if (row) return row;
  const made = newPlaceState(id, `the ${id.split(':')[0]}`, dayIndex(s.tick));
  s.places.push(made);
  s.places.sort(byPlaceId);
  return made;
}

/** The last day of the season, as a day index. */
export function lastDay(s: WorldState): number {
  return s.hand.season!.season * DAYS_PER_SEASON + DAYS_PER_SEASON - 1;
}

/** Eleven o'clock on the last evening: judged. */
export function judged(under: Under): Undertaken {
  atHour(under, 23, lastDay(under.s));
  return under.u;
}
