// `npm run road -w @qoti/bench [seed ...]`: what lies between a Village and its Town, for tuning the
// Charter, and what the Town makes of itself after. Each bench seed and profile is played as a child
// process and gives four tables:
//
//   goals    the Town Charter's goals still open on days 60, 90 and 120, and the last one to be met
//   towns    for a claimed Town, how its trials went, its first Merchants household, contracts kept and
//            missed, engines, guests, pages, feats, what it owes a resident and the coins of each flow
//   settlers each day's Settlers households that miss only savings, only good evenings, only those two,
//            or something else as well
//   books    for a claimed Town, each season's money line by line, and what its upkeep pays for
//
// ROAD_DAYS (default 120) and ROAD_JOBS (default 4) as the report's; ROAD_JSON=<file> writes every day.
// ROAD_THREAT (default standard, the dial the lanes test plays on) sets the threat dial: on `peaceful`,
// where a valley starts, no raid carries goods off and the Town's trial is a muster.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { content } from '@qoti/content';
import {
  charterView,
  LEDGER_CATEGORIES,
  PENNIES_PER_COIN,
  tierProgress,
  type ValleySettings,
  type WorldState,
} from '@qoti/sim';
import { DAYS_PER_SEASON } from '../../../packages/sim/src/constants';
import { DEFAULT_SEEDS } from './audit';
import { autoplay } from './autoplay';
import { childJson, runPool } from './eveningOutcomes';
import { DECISIONS_DAYS, tallyDecisions } from './decisions';
import { profileOptions, PROFILES, seedLabel, type Profile } from './profile';
import { mealsWords, TownWatcher, type TownRecord } from './townRecord';

export const LOOK_DAYS = [60, 90, 120] as const;
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
const SAVINGS = 'a little more put by';
const EVENINGS = 'good evenings out';

/** One goal on one day. */
export interface GoalAt {
  id: string;
  value: number;
  target: number;
}

/** A day's Settlers households by what alone keeps them back. */
export interface SettlersDay {
  day: number;
  savings: number;
  evenings: number;
  both: number;
  other: number;
  /** The reasons among `other`, by household, most common first. */
  why: [reason: string, households: number][];
  /** Households that fell from Craftsfolk back to Settlers since the day before. */
  fell: number;
}

/** A season's books: coins by ledger line, and the day's upkeep in coins by building at its end. */
export interface SeasonBooks {
  endDay: number;
  lines: [id: string, coins: number][];
  upkeep: [def: string, coins: number][];
}

export interface RoadRow {
  seed: string;
  profile: Profile;
  /** The day the Town was claimed (0: not in the run). */
  claimDay: number;
  /** The Charter's goals by day, from the day its board opened. */
  goals: { day: number; goals: GoalAt[] }[];
  settlers: SettlersDay[];
  books: SeasonBooks[];
  /** The run as a Town. */
  town: TownRecord;
  /** The Ledger's commands over the decisions count's days (`decisions.ts`). */
  decisions: number;
}

export const openGoals = (goals: readonly GoalAt[]): GoalAt[] => goals.filter((g) => g.value < g.target);

/**
 * The goal that held the claim: the one that was met last and stayed met to the end, or with goals still
 * open at the end, the one furthest from its target by share. Null before the board opens.
 */
export function lastGoal(days: RoadRow['goals']): GoalAt | null {
  const end = days[days.length - 1];
  if (!end) return null;
  const open = openGoals(end.goals);
  if (open.length > 0) return open.reduce((a, b) => (b.value / b.target < a.value / a.target ? b : a));
  for (let i = days.length - 1; i >= 0; i--) {
    const was = openGoals(days[i]!.goals);
    if (was.length > 0) return was.reduce((a, b) => (b.value / b.target < a.value / a.target ? b : a));
  }
  return null;
}

/** Sorts one household's missing reasons into the four columns. */
export function settlersColumn(missing: readonly string[]): 'savings' | 'evenings' | 'both' | 'other' {
  if (missing.some((m) => m !== SAVINGS && m !== EVENINGS)) return 'other';
  const savings = missing.includes(SAVINGS);
  const evenings = missing.includes(EVENINGS);
  return savings && evenings ? 'both' : savings ? 'savings' : evenings ? 'evenings' : 'other';
}

function settlersDay(w: WorldState, day: number, above: Set<number>): SettlersDay {
  const out: SettlersDay = { day, savings: 0, evenings: 0, both: 0, other: 0, why: [], fell: 0 };
  const why = new Map<string, number>();
  for (const h of w.households) {
    if (h.tier !== 'settler') {
      above.add(h.id);
      continue;
    }
    if (above.delete(h.id)) out.fell++;
    const missing = tierProgress(w, h)?.missing ?? [];
    if (missing.length === 0) continue;
    const column = settlersColumn(missing);
    out[column]++;
    if (column !== 'other') continue;
    for (const m of missing) {
      if (m === SAVINGS || m === EVENINGS) continue;
      const key = m.replace(/\d+/g, '#');
      why.set(key, (why.get(key) ?? 0) + 1);
    }
  }
  out.why = [...why].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return out;
}

const coins = (pennies: number): number => Math.round(pennies / PENNIES_PER_COIN);

/** Coins a day of upkeep by building def, dearest first (before the pressure dial). */
function upkeepBy(w: WorldState): [string, number][] {
  const by = new Map<string, number>();
  for (const b of w.buildings) {
    const def = content.buildingById.get(b.def);
    if (b.stage !== 'built' || !def?.upkeep) continue;
    by.set(b.def, (by.get(b.def) ?? 0) + def.upkeep);
  }
  return [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

export function playRoad(
  seed: string,
  profile: Profile,
  days: number,
  threat: ValleySettings['threat'] = 'standard',
): RoadRow {
  const row: Omit<RoadRow, 'town' | 'decisions'> = {
    seed,
    profile,
    claimDay: 0,
    goals: [],
    settlers: [],
    books: [],
  };
  const above = new Set<number>();
  const town = new TownWatcher();
  const run = autoplay(seed, days, {
    village: true,
    threat,
    ...profileOptions(profile),
    onHour: town.onHour,
    onDay: (w, line) => {
      town.onDay(w, line);
      const view = charterView(w);
      if (view.charter === 'town')
        row.goals.push({
          day: line.day,
          goals: view.goals.map(({ id, value, target }) => ({ id, value, target })),
        });
      if (row.claimDay === 0 && w.charter.rank === 'town') row.claimDay = line.day;
      row.settlers.push(settlersDay(w, line.day, above));
      // The last evening of a season: its books are whole but for the night's own lines.
      if (row.claimDay > 0 && line.day % DAYS_PER_SEASON === 0)
        row.books.push({
          endDay: line.day,
          lines: LEDGER_CATEGORIES.flatMap((c, i): [string, number][] => {
            const n = coins(w.economy.season.money[i] ?? 0);
            return n === 0 ? [] : [[c.id, c.kind === 'income' ? n : -n]];
          }),
          upkeep: upkeepBy(w),
        });
    },
  });
  return {
    ...row,
    town: town.finish(run.hamlet.world),
    decisions: tallyDecisions(run.decisions, DECISIONS_DAYS).ledger,
  };
}

const goalText = (g: GoalAt): string => `${g.id} ${g.value}/${g.target}`;

/** The goals open on one of the look days, in words. */
export function goalsOn(row: RoadRow, day: number): string {
  if (row.claimDay > 0 && row.claimDay <= day) return 'claimed';
  const at = row.goals.find((g) => g.day === day);
  if (!at) return 'no board';
  return openGoals(at.goals).map(goalText).join(', ') || 'all met';
}

/** What a claimed Town made of itself, in a line; null for one never claimed. */
export function townWords(r: Pick<RoadRow, 'town'>): string | null {
  const t = r.town;
  if (t.claimDay === 0) return null;
  const f = t.flows;
  const flows = [
    ['contracts', f.contracts],
    ['forfeits', -f.forfeits],
    ['the port', f.portSold - f.portBought],
    ['guests', f.guests],
    ['coal', -f.coal],
    ['restyles', -f.restyles],
  ] as const;
  return [
    `trials ${t.trials.map((x) => `d${x.day} ${x.status}${x.stolen > 0 ? ` (${x.stolen} stolen)` : ''}`).join(', ') || 'none by raid yet'}`,
    t.merchantsDay > 0 ? `Merchants d${t.merchantsDay} (${t.merchantsBest} at best)` : 'no Merchants',
    `contracts ${t.kept} kept, ${t.short} missed`,
    t.engineDay > 0 ? `engine d${t.engineDay}` : 'no engine',
    `guests ${t.guestsBest} in the best season`,
    `pages ${t.pages.join(' ') || 'none'}`,
    `feats ${t.feats.join(' ') || 'none'}`,
    mealsWords(t.meals),
    `${t.residents} folk owe ${(t.owed / Math.max(1, t.residents)).toFixed(1)} each`,
    ...flows.filter(([, p]) => p !== 0).map(([id, p]) => `${id} ${p > 0 ? '+' : ''}${coins(p)}`),
  ].join('; ');
}

export function formatRoad(rows: readonly RoadRow[]): string {
  const out = ['The Town Charter: goals still open, and the last one met (or the furthest off)'];
  for (const r of rows) {
    const last = lastGoal(r.goals);
    out.push(
      `${seedLabel(r.seed, r.profile).padEnd(16)} claimed ${r.claimDay || '-'}; last ${last ? goalText(last) : '-'}`,
      ...LOOK_DAYS.map((d) => `    day ${String(d).padEnd(3)} ${goalsOn(r, d)}`),
    );
  }
  out.push('', `The Town they made, and the Ledger's commands in ${DECISIONS_DAYS} days`);
  for (const r of rows)
    out.push(
      `${seedLabel(r.seed, r.profile).padEnd(16)} ${r.decisions} commands`,
      `    ${townWords(r) ?? 'never a Town'}`,
    );
  out.push(
    '',
    'Settlers households kept back by savings alone / evenings alone / those two / something else',
  );
  for (const r of rows) {
    out.push(seedLabel(r.seed, r.profile));
    const from = r.settlers.filter((s) => s.day >= 30);
    for (let i = 0; i < from.length; i += 10)
      out.push(
        `    ${from
          .slice(i, i + 10)
          .map((s) => `d${s.day} ${s.savings}/${s.evenings}/${s.both}/${s.other}`)
          .join('  ')}`,
      );
    // Household days by reason, by season: a reason that comes and goes with the year shows as one.
    const seasons = new Map<number, { fell: number; why: Map<string, number> }>();
    for (const s of from) {
      const k = Math.floor((s.day - 1) / DAYS_PER_SEASON);
      const at = seasons.get(k) ?? { fell: 0, why: new Map<string, number>() };
      at.fell += s.fell;
      for (const [m, n] of s.why) at.why.set(m, (at.why.get(m) ?? 0) + n);
      seasons.set(k, at);
    }
    for (const [k, at] of seasons)
      out.push(
        `    ${SEASONS[k % 4]} (to day ${(k + 1) * DAYS_PER_SEASON}): ${at.fell} fell back; something else: ${
          [...at.why]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([m, n]) => `${m} ${n}`)
            .join(', ') || '-'
        }`,
      );
  }
  out.push('', 'A claimed Town by season: coins in and out, then coins a day of upkeep by building');
  for (const r of rows)
    for (const b of r.books)
      out.push(
        `${seedLabel(r.seed, r.profile)} to day ${b.endDay}: ${b.lines.map(([id, n]) => `${id} ${n > 0 ? '+' : ''}${n}`).join(', ')}`,
        `    upkeep: ${b.upkeep.map(([def, n]) => `${def} ${Math.round(n * 10) / 10}`).join(', ')}`,
      );
  return out.join('\n');
}

export async function main(argv: readonly string[], env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const list = argv.length ? argv : DEFAULT_SEEDS;
  const days = Number(env.ROAD_DAYS ?? 120) || 120;
  const script = fileURLToPath(import.meta.url);
  const todo = list.flatMap((seed) =>
    PROFILES.map(
      (profile) => () =>
        childJson<RoadRow>(script, [seed, profile], { ROAD_DAYS: String(days) }).then((r) => {
          console.error(`done ${seedLabel(seed, profile)}`);
          return r;
        }),
    ),
  );
  const rows = await runPool(todo, Math.max(1, Number(env.ROAD_JOBS ?? 4)));
  console.log(formatRoad(rows));
  if (env.ROAD_JSON) writeFileSync(env.ROAD_JSON, `${JSON.stringify(rows, null, 2)}\n`);
  return 0;
}

if (/townRoad\.(ts|js)$/.test(process.argv[1] ?? '')) {
  if (process.argv[2] === '--one') {
    const days = Number(process.env.ROAD_DAYS ?? 120) || 120;
    const threat = (process.env.ROAD_THREAT || 'standard') as ValleySettings['threat'];
    console.log(JSON.stringify(playRoad(process.argv[3]!, process.argv[4] as Profile, days, threat)));
  } else void main(process.argv.slice(2)).then((code) => process.exit(code));
}
