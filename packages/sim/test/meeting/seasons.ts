// Grown towns that play whole seasons of meetings: three saved valleys, none of them made for it, with
// somebody at the table every season who lays both hands on one side. What a town looks like at the end of
// each season is written down, so a test can hold a town that settles things against the same town left be.
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { SeatId, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import { hungryHouseholds } from '../../src/view/health';
import { createTickCtx, runTick } from '../../src/turn';
import { run } from '../helpers';
import { PAIR } from './kit';
import v14 from '../golden/v14-grown-village.json';
import v8 from '../golden/v8-willow-day70.json';
import v9 from '../golden/v9-ember-day84.json';

export const GROWN = { ember: v9.save, village: v14.save, willow: v8.save } as const;
export type Grown = keyof typeof GROWN;

/** A grown town with two seats in it, one in each lens, and the meeting open or never to open. */
export function grownTown(name: Grown, meetings: boolean): WorldState {
  const state = deserialize(base64ToBytes(GROWN[name]));
  state.seats = PAIR.map((s, i) => ({
    seat: i as SeatId,
    name: s.name,
    color: 0xd9822b,
    lens: s.lens,
    lastSeenTick: state.tick,
  }));
  state.time.connected = [0, 1];
  if (meetings) state.table.opened = [...state.table.opened, ['meeting', 0]];
  return state;
}

/** One season of a town, as it stood at the end of it. */
export interface SeasonLook {
  people: number;
  /** Who left in it. */
  left: number;
  /** Mornings of it on which a third of the homes or more went without breakfast. */
  thin: number;
  mood: number;
}

/** The side both hands go down on: by petition, season and town. */
export type Pick = (petition: string, season: number) => 0 | 1;

const DAWN = 9;
/** The share of homes without breakfast that makes a morning a thin one. */
const THIN = 1 / 3;

/** Plays `seasons` of a town, settling whatever is on the board on the fourth day of each. */
export function playSeasons(state: WorldState, seasons: number, pick: Pick): SeasonLook[] {
  const ctx = createTickCtx(state);
  const out: SeasonLook[] = [];
  const day = (): number => Math.floor((state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  const last = Math.floor(day() / 6) + seasons;
  let left = state.stats.departures;
  let thin = 0;
  for (;;) {
    runTick(state, ctx);
    ctx.events.length = 0;
    const hour = ((state.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR;
    if (hour === DAWN && hungryHouseholds(state).size >= state.households.length * THIN) thin++;
    const m = state.meeting.now;
    if (hour === 15 && m && day() % 6 === 3) {
      const side = pick(m.petition, m.season);
      for (const seat of [0, 1] as const) run(state, { t: 'meeting.hand', side }, seat, state.lastTurn + 1);
    }
    // Midnight of a season's last day.
    if (hour !== 0 || day() % 6 !== 0) continue;
    out.push({
      people: state.residents.length,
      left: state.stats.departures - left,
      thin,
      mood: state.residents.reduce((t, r) => t + r.mood, 0) / Math.max(1, state.residents.length),
    });
    left = state.stats.departures;
    thin = 0;
    if (day() / 6 >= last) return out;
  }
}
