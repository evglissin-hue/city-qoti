// How the town did, a line a day and a row a season, so that a town two people play all of it in can be
// laid beside the same town with nobody at the table: folk, coins, mood, evenings, hearts, hunger, who left.
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, loansOwed, PENNIES_PER_COIN, townStock, type WorldState } from '@qoti/sim';
import { coldHomes, hungryHomes } from '../../../../packages/sim/src/systems/hand/rules/pass-closed';

export interface TownDay {
  day: number;
  people: number;
  homes: number;
  /** Coins in the treasury less what is owed, and what folk have put by. */
  coins: number;
  savings: number;
  mood: number;
  /** Of a hundred grown-ups, how many were out last evening, and how good it was (0 to 100). */
  out: number;
  score: number;
  friends: number;
  /** Hearts a resident has for the town, in hundredths. */
  hearts: number;
  hungry: number;
  cold: number;
  /** Firewood in the stores, and what was cut, burned and bought in the day before. */
  wood: number;
  cut: number;
  burned: number;
  bought: number;
  gone: number;
  rank: string;
}

const WOOD = content.goodIndex.get('firewood')!;

const mean = (list: readonly number[]): number =>
  list.length === 0 ? 0 : list.reduce((a, b) => a + b, 0) / list.length;
const tenth = (n: number): number => Math.round(n * 10) / 10;

/** The town as it stands at eleven of an evening. */
export function townDay(w: WorldState, day: number): TownDay {
  const t = w.evenings.tonight;
  const grown = Math.max(1, t.grownups);
  return {
    day,
    people: w.residents.length,
    homes: w.households.length,
    coins: Math.round((w.economy.treasury - loansOwed(w)) / PENNIES_PER_COIN),
    savings: Math.round(w.households.reduce((n, h) => n + h.savings, 0) / PENNIES_PER_COIN),
    mood: tenth(mean(w.residents.map((r) => r.mood))),
    out: Math.round((100 * t.out) / grown),
    score: tenth(t.scoreSum / grown),
    friends: t.friendships,
    hearts: Math.round(100 * mean(w.residents.map((r) => r.bond))),
    hungry: hungryHomes(w),
    cold: coldHomes(w),
    wood: townStock(w)[WOOD]!,
    cut: w.economy.yesterday.produced[WOOD] ?? 0,
    burned: w.economy.yesterday.consumed[WOOD] ?? 0,
    bought: w.carrier.bought[w.carrier.bought.length - 1]?.[WOOD] ?? 0,
    gone: w.stats.departures,
    rank: w.charter.rank,
  };
}

/** A season of days: means of what is a level, sums of what is a count, and the town at its end. */
export function townSeasons(days: readonly TownDay[]): Record<string, number | string>[] {
  const out: Record<string, number | string>[] = [];
  for (let i = 0; i < days.length; i += DAYS_PER_SEASON) {
    const part = days.slice(i, i + DAYS_PER_SEASON);
    const last = part[part.length - 1]!;
    const before = days[i - 1];
    out.push({
      season: i / DAYS_PER_SEASON + 1,
      people: last.people,
      coins: last.coins,
      savings: last.savings,
      mood: tenth(mean(part.map((d) => d.mood))),
      out: Math.round(mean(part.map((d) => d.out))),
      score: tenth(mean(part.map((d) => d.score))),
      friends: part.reduce((n, d) => n + d.friends, 0),
      hearts: last.hearts,
      hungry: part.reduce((n, d) => n + d.hungry, 0),
      cold: part.reduce((n, d) => n + d.cold, 0),
      wood: last.wood,
      cut: part.reduce((n, d) => n + d.cut, 0),
      burned: part.reduce((n, d) => n + d.burned, 0),
      bought: part.reduce((n, d) => n + d.bought, 0),
      gone: last.gone - (before?.gone ?? 0),
      rank: last.rank,
    });
  }
  return out;
}
