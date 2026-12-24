// `npm run undertakings -w @qoti/bench -- <village.qoti> [card ...]`: what each undertaking of the season
// does to a grown village that does nothing about it. The village (a TUNE_SAVE of an autoplayer's run) is
// walked on to the first morning of its next season; then, for each card it can be asked for and once for
// no card at all, the same morning is played through to the last evening with nobody touching anything.
// A row each: how the card stood at the end and whether it was brought off by itself, and what the season
// was worth against the one with no card: coins, mood, evenings out and how good they were, friendships,
// residents, the larder, hungry breakfasts, cold homes. UNDERTAKINGS_JSON=<file> appends each row as a line
// of JSON, UNDERTAKINGS_PAIR=1 plays the cards given together as one season, and UNDERTAKINGS_HELP=1 gives
// each card a plain pair of hands (undertakingsHands.ts) that has read it and does what it says.
// UNDERTAKINGS_PURSE=<coins> starts every season with at least so many in the treasury (an autoplayer's
// village has usually spent the lot, and nobody can lay a bench on credit).
import { appendFileSync, readFileSync } from 'node:fs';
import { undertakingById, undertakings } from '@qoti/content';
import {
  coldHomes,
  createTickCtx,
  deserialize,
  hungryHomes,
  isMet,
  larderDays,
  moneyBalance,
  PENNIES_PER_COIN,
  runTick,
  serialize,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  undertake,
  type WorldState,
} from '@qoti/sim';
import { resumedTown } from './hamlet';
import { Hands } from './undertakingsHands';

const START_HOUR = 6;
const DAYS = 6;
/** The hours somebody who is helping looks in. */
const VISITS = [7, 15];

const dayOf = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
const hourOf = (tick: number): number =>
  Math.floor(((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR);
const tickAt = (day: number, hour: number): number =>
  day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;

/** What a season came to. */
export interface SeasonRow {
  village: string;
  season: number;
  card: string;
  value: string;
  kept: boolean | null;
  coins: number;
  mood: number;
  out: number;
  score: number;
  friends: number;
  folk: number;
  gone: number;
  larder: number;
  hungry: number;
  cold: number;
}

/** The first morning of the next season, six o'clock struck, with two at the table. */
export function firstMorning(bytes: Uint8Array): WorldState {
  const s = deserialize(bytes);
  s.seats = ([0, 1] as const).map((seat) => ({
    seat,
    name: seat === 0 ? 'Ada' : 'Bo',
    color: 0xd9822b,
    lens: seat === 0 ? ('hearth' as const) : ('ledger' as const),
    lastSeenTick: s.tick,
  }));
  s.time.connected = [0, 1];
  const ctx = createTickCtx(s);
  const to = tickAt((Math.floor(dayOf(s.tick) / DAYS) + 1) * DAYS, START_HOUR) + 1;
  while (s.tick < to) {
    runTick(s, ctx);
    ctx.events.length = 0;
  }
  return s;
}

/**
 * Plays the season through, with nobody touching it or with somebody who does what the cards say. `evening`
 * is handed the town at ten every evening, for whoever asks how near it came.
 */
export function playSeason(
  village: string,
  morning: Uint8Array,
  cards: readonly string[],
  helped = false,
  evening?: (s: WorldState) => void,
): SeasonRow | null {
  const h = resumedTown(deserialize(morning));
  const s = h.world;
  const ctx = h.ctx;
  s.time.connected = [0, 1];
  const hands = helped ? new Hands(h) : null;
  const books = moneyBalance(s);
  const before = { coins: s.economy.treasury, folk: new Set(s.residents.map((r) => r.id)) };
  // (The season's own hand is dealt that same morning: with no card asked for, it is left in the drawer.)
  if (cards.length === 0) s.hand.draft = null;
  else if (!undertake(s, ctx, cards)) return null;
  const end = tickAt((Math.floor(dayOf(s.tick) / DAYS) + 1) * DAYS - 1, 23) + 1;
  let [moods, evenings, out, score, friends, hungry, cold] = [0, 0, 0, 0, 0, 0, 0];
  while (s.tick < end) {
    const hour = hourOf(s.tick);
    runTick(s, ctx);
    ctx.events.length = 0;
    if (hourOf(s.tick) === hour) continue;
    if (hands && VISITS.includes(hourOf(s.tick)))
      for (const u of s.hand.season?.cards ?? [])
        hands.help(u, (dayOf(s.tick) % DAYS) + 1, hourOf(s.tick) > 12);
    if (hourOf(s.tick) === 8) {
      hungry += hungryHomes(s);
      cold += coldHomes(s);
    }
    if (hourOf(s.tick) !== 22) continue;
    evening?.(s);
    const t = s.evenings.tonight;
    evenings++;
    moods += s.residents.reduce((n, r) => n + r.mood, 0) / Math.max(1, s.residents.length);
    out += t.out / Math.max(1, t.grownups);
    score += t.scoreSum / Math.max(1, t.grownups);
    friends += t.friendships;
  }
  if (moneyBalance(s) !== books) throw new Error(`${cards.join('+')}: the books do not balance`);
  const here = new Set(s.residents.map((r) => r.id));
  const season = s.hand.season;
  return {
    village,
    season: Math.floor(dayOf(s.tick) / DAYS) % 4,
    card: cards.join('+') || 'none',
    value: season
      ? season.cards.map((u) => `${u.value}/${u.target}${u.broken ? ' broken' : ''}`).join(', ')
      : '',
    kept: season ? season.cards.every((u) => isMet(s, u)) : null,
    coins: Math.round((s.economy.treasury - before.coins) / PENNIES_PER_COIN),
    mood: round(moods / evenings),
    out: Math.round((100 * out) / evenings),
    score: round(score / evenings),
    friends,
    folk: s.residents.length,
    gone: [...before.folk].filter((id) => !here.has(id)).length,
    larder: round(larderDays(s) / 100),
    hungry,
    cold,
  };
}

const round = (n: number): number => Math.round(n * 10) / 10;

const HEAD =
  'card                    kept  count          coins   mood   out  score  fr  folk gone larder hungry cold';

function line(r: SeasonRow, none?: SeasonRow): string {
  const d = (n: number, base: number | undefined, w: number): string => {
    if (base === undefined) return String(n).padStart(w);
    const by = round(n - base);
    return (by > 0 ? `+${by}` : String(by)).padStart(w);
  };
  return [
    r.card.padEnd(23),
    (r.kept === null ? '' : r.kept ? 'yes' : 'no').padEnd(5),
    r.value.padEnd(13),
    d(r.coins, none?.coins, 6),
    d(r.mood, none?.mood, 6),
    d(r.out, none?.out, 5),
    d(r.score, none?.score, 6),
    d(r.friends, none?.friends, 3),
    d(r.folk, none?.folk, 5),
    d(r.gone, none?.gone, 4),
    d(r.larder, none?.larder, 6),
    d(r.hungry, none?.hungry, 6),
    d(r.cold, none?.cold, 4),
  ].join(' ');
}

if (process.argv[1]?.endsWith('undertakings.ts')) {
  const [file, ...asked] = process.argv.slice(2);
  if (!file) throw new Error('which village? A .qoti file, the season before the one to play');
  const start = firstMorning(readFileSync(file));
  start.economy.treasury = Math.max(
    start.economy.treasury,
    Number(process.env.UNDERTAKINGS_PURSE ?? 0) * PENNIES_PER_COIN || -Infinity,
  );
  const season = Math.floor(dayOf(start.tick) / DAYS) % 4;
  const morning = serialize(start);
  const village = file.split('/').pop()!.replace('.qoti', '');
  const save = (r: SeasonRow): void => {
    if (process.env.UNDERTAKINGS_JSON)
      appendFileSync(process.env.UNDERTAKINGS_JSON, `${JSON.stringify(r)}\n`);
  };
  const none = playSeason(village, morning, [])!;
  console.log(
    `${village}, season ${season}, ${start.residents.length} residents, ${none.coins} coins a season\n${HEAD}\n${line(none)}`,
  );
  save(none);
  const helped = !!process.env.UNDERTAKINGS_HELP;
  const list = asked.length > 0 ? asked : undertakings.map((u) => u.id);
  const seasons = process.env.UNDERTAKINGS_PAIR ? [list] : list.map((id) => [id]);
  for (const cards of seasons) {
    if (cards.some((id) => !undertakingById.get(id)?.seasons.includes(season as 0 | 1 | 2 | 3))) continue;
    const row = playSeason(village, morning, cards, helped);
    console.log(row ? line(row, none) : `${cards.join('+').padEnd(23)} not for this town`);
    if (row) save(row);
  }
}
