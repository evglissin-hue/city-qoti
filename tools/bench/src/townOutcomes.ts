// The Town's outcomes (docs/build/cycle-i4h-bench.md, task 6), the last rows of `npm run outcomes`: what
// the wave promises, measured. Three sources, named in the seed column:
//   willow, willow/newcomer ...   each bench seed's own run, both profiles, from founding
//   town                          the Town fixture played on for a year (apps/client/.../town.qoti)
//   scene                         the scripted scenes (`townScenes.ts`), for what no run can promise
// Each row names the cycle whose code its number depends on; against a stand-in it reads MISS or N/A
// with what it measured.
import { content } from '@qoti/content';
import { YEAR_DAYS } from './audit';
import type { OutcomeRow } from './outcomes';
import { recordRunWith } from './outcomes';
import { fixtureTown } from './townFixture';
import type { SceneRow } from './townScenes';
import { mealsWords, NO_TOWN, TOWN_FEATS, TOWN_PAGES, type TownRecord } from './townRecord';

/** The Town played on for a year by both lanes. */
export function playTownYear(days = YEAR_DAYS): TownRecord {
  const from = fixtureTown();
  return recordRunWith(from.seed, days, { from, threat: 'standard' }).rec.town ?? NO_TOWN;
}

const coins = (pennies: number): string => (pennies / 100).toFixed(0);

function row(
  seed: string,
  outcome: string,
  measured: string,
  target: string,
  ok: boolean | null,
  needs: string,
): OutcomeRow {
  return { outcome, seed, measured, target, verdict: ok === null ? 'N/A' : ok ? 'PASS' : 'MISS', needs };
}

/** What holds the Settlers back, in a few words: the three most common reasons. */
export function heldBackWords(r: Pick<TownRecord, 'heldBack'>): string {
  return r.heldBack
    .slice(0, 3)
    .map(([why, n]) => `${why} ${n}`)
    .join(', ');
}

/** A seed's own run: the day it claims the Town, or what keeps it from it. Reported, never failed: 70 days is young for a Town. */
export function rowClaimDay(seed: string, r: TownRecord, days: number): OutcomeRow {
  return row(
    seed,
    'Town claimed',
    r.claimDay > 0 ? `day ${r.claimDay}` : `not in ${days} days: ${heldBackWords(r) || 'nothing wanted'}`,
    'the day, or what holds it back',
    r.claimDay > 0 ? true : null,
    'I4A',
  );
}

/** Debt per resident, and each flow's coins (task 7). A Town past its credit line is a miss. */
export function rowMoney(seed: string, r: TownRecord): OutcomeRow {
  const f = r.flows;
  const parts = [
    ['contracts', f.contracts],
    ['forfeits', -f.forfeits],
    ['the port', f.portSold - f.portBought],
    ['guests', f.guests],
    ['coal', -f.coal],
    ['restyles', -f.restyles],
  ] as const;
  const moved = parts.filter(([, p]) => p !== 0).map(([name, p]) => `${name} ${p > 0 ? '+' : ''}${coins(p)}`);
  return row(
    seed,
    'Debt a resident',
    `${(r.owed / Math.max(1, r.residents)).toFixed(1)} (${r.owed} of ${r.creditLine})${moved.length ? `; ${moved.join(', ')}` : ''}`,
    'inside the credit line',
    r.owed <= r.creditLine,
    'I4D, I4E, I4B, I4C',
  );
}

/**
 * A Town eats its breakfast: no morning from its claim on which a tenth of the homes went without. The
 * Village's own line (docs/spec/13-ledger.md, What holds, Hands and food) stops at day 70, so a Town that
 * starved every spring passed every row there was.
 */
export function rowMeals(seed: string, r: TownRecord): OutcomeRow {
  return row(
    seed,
    "The Town's breakfast",
    r.claimDay > 0 ? mealsWords(r.meals) : 'no Town',
    'no morning with a tenth of the homes without',
    r.claimDay > 0 ? r.meals.bad === 0 : null,
    'the Ledger',
  );
}

/** A seed's Town rows. */
export function townSeedRows(seed: string, r: TownRecord, days: number): OutcomeRow[] {
  return [rowClaimDay(seed, r, days), rowMeals(seed, r), rowMoney(seed, r)];
}

/** The Town fixture's own year: what a standing Town goes on to do. */
export function townRows(r: TownRecord): OutcomeRow[] {
  const at = (outcome: string, measured: string, target: string, ok: boolean | null, needs: string) =>
    row('town', outcome, measured, target, ok, needs);
  return [
    at('The era turns once', `${r.eraTurns} more times in the year`, 'never again', r.eraTurns === 0, 'I4A'),
    at(
      'Merchants households',
      r.merchantsBest > 0
        ? `${r.merchantsBest} at once, ${r.merchantsShare}% of households`
        : `none: ${heldBackWords(r)}`,
      'at least one',
      r.merchantsBest > 0,
      'I4A',
    ),
    at(
      'Engines at work',
      `${r.engines} standing, ${coins(r.flows.coal)} coins of coal, smoke over ${r.smokyPlaces} places`,
      'at least one',
      r.engines > 0,
      'I4B',
    ),
    at(
      'Quarters drawn',
      `${r.districts} (${r.policies.join(', ') || 'no policy'}), ${r.restyled} buildings restyled`,
      'at least two',
      r.districts >= 2,
      'I4C',
    ),
    at(
      'Contracts in play',
      `${r.kept} kept, ${r.short} missed`,
      'more kept than missed',
      r.kept > r.short,
      'I4D',
    ),
    at('Guests in a season', `${r.guestsBest} at best`, 'some', r.guestsBest > 0, 'I4E'),
    rowMeals('town', r),
    rowMoney('town', r),
  ];
}

/** Every Town page found by some run, and every Town feat's count off nothing in one. */
export function unionRows(runs: readonly TownRecord[]): OutcomeRow[] {
  const pages = new Set(runs.flatMap((r) => r.pages));
  const feats = new Set(runs.flatMap((r) => r.featsMoving));
  const words = (all: readonly string[], got: ReadonlySet<string>, name: (id: string) => string) => {
    const missing = all.filter((id) => !got.has(id)).map(name);
    return `${all.length - missing.length} of ${all.length}${missing.length ? `; not yet ${missing.join(', ')}` : ''}`;
  };
  return [
    row(
      'every run',
      "The Town's pages found",
      words(TOWN_PAGES, pages, (id) => content.patternById.get(id)!.name),
      'each somewhere',
      TOWN_PAGES.every((id) => pages.has(id)),
      'I4F, I4C',
    ),
    row(
      'every run',
      "The Town's feats moving",
      words(TOWN_FEATS, feats, (id) => content.achievementById.get(id)!.name),
      'each somewhere',
      TOWN_FEATS.every((id) => feats.has(id)),
      'I4F',
    ),
  ];
}

export function sceneRows(rows: readonly SceneRow[]): OutcomeRow[] {
  return rows.map((r) => row('scene', r.outcome, r.measured, r.target, r.ok, r.needs));
}
