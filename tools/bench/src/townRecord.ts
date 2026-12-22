// What a run did as a Town (docs/build/cycle-i4h-bench.md, tasks 6, 7 and 11): the claim, the trial, the
// era, the Merchants, the engines and their coal, the districts and restyles, the contracts, Port
// Amberly, the guests, the Town's pages and feats, and the coins each flow moved. Fed by the
// autoplayer's hooks (`onHour`, `onDay`), it only reads state; the outcomes, the targets, the report and
// the year view print from it.
import { content } from '@qoti/content';
import {
  creditLimit,
  loansOwed,
  LEDGER_CATEGORIES,
  PENNIES_PER_COIN,
  placesView,
  rankAtLeast,
  type AgreementStatus,
  type WorldState,
} from '@qoti/sim';
import { dayIndex, hourOf } from '../../../packages/sim/src/systems/economy/time';
import { smokeAt, STEAM_MILL } from '../../../packages/sim/src/systems/steam/api';
import { countOf, evaluate } from '../../../packages/sim/src/conditions';
import { hungryHouseholds, MEALS_HOUR } from '../../../packages/sim/src/view/health';
import { heldBack } from './heldBack';
import { S } from './town';

const FORFEITS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'forfeits');
/** The neighbor the Town's cart reaches on the coast. */
export const PORT = 'port-amberly';
const COAL = content.goodIndex.get('coal') ?? -1;

/** The pages the Pattern Book opens at Town rank, and Old Town, which the era opens. */
export const TOWN_PAGES: readonly string[] = [
  ...content.patterns.filter((p) => p.rank === 'town').map((p) => p.id),
  'old-town',
]
  .filter((id, i, all) => content.patternById.has(id) && all.indexOf(id) === i)
  .sort();

/** The Town's feats, by id (packages/content/src/townAchievements.ts). */
export const TOWN_FEATS: readonly string[] = [
  'a-town-now',
  'contract-kept',
  'fifteen-minute-town',
  'old-friends',
  'reformed',
].filter((id) => content.achievementById.has(id));

/** Pennies each of the wave's flows moved over a run: in counts for the town, out against it. */
export interface TownFlows {
  /** Contracts: paid for what was sent, and the fees for what was not. */
  contracts: number;
  forfeits: number;
  /** Port Amberly: sold to it, and bought from it other than coal. */
  portSold: number;
  portBought: number;
  /** Coal, whoever sold it. */
  coal: number;
  /** Rooms and Treats at the inn. */
  guests: number;
  /** Restyles paid for (the works, in coins; their goods are the stores'). */
  restyles: number;
}

export interface TownTrial {
  /** The run's day it was judged. */
  day: number;
  status: 'passed' | 'failed';
  stolen: number;
}

/** What the Town had for breakfast, read at 08:00 every morning from its claim. */
export interface TownMeals {
  /** Homes counted, a morning each, and those of them where somebody went without. */
  homes: number;
  hungry: number;
  /** Mornings on which a tenth of the homes or more went without. */
  bad: number;
  /** The worst morning: the run's day, and the homes that went without, percent. */
  worstDay: number;
  worst: number;
}

export interface TownRecord {
  /** Days as the run counts them (1 up); 0 is never. */
  claimDay: number;
  eraDay: number;
  /** Times the era changed. */
  eraTurns: number;
  trials: TownTrial[];
  merchantsDay: number;
  /** The most Merchants households at once, and the share of households they were then (percent). */
  merchantsBest: number;
  merchantsShare: number;
  engineDay: number;
  engines: number;
  /** Evening places with an engine's smoke over them on the last day. */
  smokyPlaces: number;
  districts: number;
  /** Policies in force on the last day, sorted. */
  policies: string[];
  restyled: number;
  /** Restyles that ran to their last building. */
  restylesDone: number;
  oldTownDay: number;
  kept: number;
  short: number;
  /** The most guests in one season, and whether any season had some. */
  guestsBest: number;
  /** The Town's pages found, sorted. */
  pages: string[];
  /** The Town's feats earned, and those whose count had moved off nothing by the end. */
  feats: string[];
  featsMoving: string[];
  /** Residents, coins owed and the credit line on the last day, and the worst share of the line owed. */
  residents: number;
  owed: number;
  creditLine: number;
  worstOfLine: number;
  flows: TownFlows;
  meals: TownMeals;
  /** What holds the Settlers households back on the last day, most common first. */
  heldBack: [reason: string, households: number][];
}

export const NO_FLOWS: TownFlows = {
  contracts: 0,
  forfeits: 0,
  portSold: 0,
  portBought: 0,
  coal: 0,
  guests: 0,
  restyles: 0,
};

export const NO_MEALS: TownMeals = { homes: 0, hungry: 0, bad: 0, worstDay: 0, worst: 0 };

export const NO_TOWN: TownRecord = {
  claimDay: 0,
  eraDay: 0,
  eraTurns: 0,
  trials: [],
  merchantsDay: 0,
  merchantsBest: 0,
  merchantsShare: 0,
  engineDay: 0,
  engines: 0,
  smokyPlaces: 0,
  districts: 0,
  policies: [],
  restyled: 0,
  restylesDone: 0,
  oldTownDay: 0,
  kept: 0,
  short: 0,
  guestsBest: 0,
  pages: [],
  feats: [],
  featsMoving: [],
  residents: 0,
  owed: 0,
  creditLine: 0,
  worstOfLine: 0,
  flows: NO_FLOWS,
  meals: NO_MEALS,
  heldBack: [],
};

/** True when a feat has got somewhere: earned, or its count is off nothing. */
export function featMoves(w: WorldState, id: string): boolean {
  const def = content.achievementById.get(id);
  if (!def) return false;
  if (w.achievements.some((a) => a.id === id)) return true;
  const c = def.condition;
  if ('count' in c) return countOf(w, c.count.what, c.count.ref) > 0;
  return evaluate(w, c);
}

/** Places whose anchor lies under an engine's smoke now. */
export function placesUnderSmoke(w: WorldState): number {
  let n = 0;
  for (const p of placesView(w).places) if (smokeAt(w, p.tile % S, Math.floor(p.tile / S)) > 0) n++;
  return n;
}

const trialKey = (t: { year: number; season: number }): string => `${t.year}/${t.season}`;

/** Reads one run hour by hour. Give its `onHour` and `onDay` to the autoplayer. */
export class TownWatcher {
  readonly rec: TownRecord = {
    ...NO_TOWN,
    trials: [],
    flows: { ...NO_FLOWS },
    meals: { ...NO_MEALS },
    pages: [],
  };
  private era: string | null = null;
  private judged = '';
  /** Trade log entries already counted: the tick of the last one and how many shared it. */
  private logged = { tick: -1, same: 0 };
  /** Units already counted as sent, and the state last seen, by contract. */
  private readonly sent = new Map<number, { delivered: number; status: AgreementStatus }>();
  private readonly restyling = new Set<number>();
  private takings = 0;
  /** Buildings whose restyle has been counted (one turned twice counts once). */
  private readonly painted = new Set<number>();
  /** Contracts judged before the run began. */
  private readonly before = { kept: 0, short: 0 };

  /** `from`: the valley a resumed run plays on, so that what it did before is not counted as the run's. */
  constructor(from?: WorldState) {
    if (!from) return;
    const claimed = from.charter.history.find((h) => h.rank === 'town');
    if (claimed) this.rec.claimDay = dayIndex(claimed.tick) + 1;
    if (from.era.now === 'steam') this.rec.eraDay = from.era.since;
    this.era = from.era.now;
    if (from.trial?.status === 'passed' || from.trial?.status === 'failed')
      this.judged = trialKey(from.trial);
    const log = from.trade.log;
    const tick = log[log.length - 1]?.tick ?? -1;
    this.logged = { tick, same: log.filter((e) => e.tick === tick).length };
    this.takings = from.tourism.season.pennies;
    for (const b of from.buildings) if (b.restyled) this.painted.add(b.id);
    for (const a of from.agreements.list) this.sent.set(a.id, { delivered: a.delivered, status: a.status });
    this.before.kept = from.agreements.kept;
    this.before.short = from.agreements.short;
  }

  readonly onHour = (w: WorldState): void => {
    const day = dayIndex(w.tick) + 1;
    const r = this.rec;
    if (r.claimDay === 0 && rankAtLeast(w, 'town')) r.claimDay = day;
    if (r.claimDay > 0 && hourOf(w.tick) === MEALS_HOUR) this.breakfast(w, day);
    if (this.era !== null && this.era !== w.era.now) {
      r.eraTurns++;
      r.eraDay = day;
    }
    this.era = w.era.now;
    const t = w.trial;
    if (t && t.kind === 'raid' && (t.status === 'passed' || t.status === 'failed')) {
      const key = trialKey(t);
      if (key !== this.judged) {
        this.judged = key;
        const raid = w.threats.history[w.threats.history.length - 1];
        r.trials.push({ day, status: t.status, stolen: raid?.stolen ?? 0 });
      }
    }
    this.trade(w);
    // The season's takings start again at nothing each season.
    const takings = w.tourism.season.pennies;
    r.flows.guests += takings >= this.takings ? takings - this.takings : takings;
    this.takings = takings;
    for (const b of w.buildings) {
      if (!b.restyled || this.painted.has(b.id)) continue;
      this.painted.add(b.id);
      const [x, z] = content.buildingById.get(b.def)!.size;
      r.flows.restyles += content.districts.paintCoins * x * z * PENNIES_PER_COIN;
    }
    for (const a of w.agreements.list) {
      const seen = this.sent.get(a.id);
      r.flows.contracts += (a.delivered - (seen?.delivered ?? 0)) * a.price;
      this.sent.set(a.id, { delivered: a.delivered, status: a.status });
    }
    for (const d of w.districts.list) {
      if (d.restyle) this.restyling.add(d.id);
      else if (this.restyling.delete(d.id)) r.restylesDone++;
    }
    if (r.oldTownDay === 0 && w.hearth.sites.some((s) => s.pattern === 'old-town')) r.oldTownDay = day;
  };

  private breakfast(w: WorldState, day: number): void {
    const m = this.rec.meals;
    const homes = w.households.filter((h) => h.homeId).length;
    const hungry = hungryHouseholds(w).size;
    if (homes === 0) return;
    const share = Math.round((hungry * 100) / homes);
    m.homes += homes;
    m.hungry += hungry;
    if (hungry * 10 >= homes) m.bad++;
    if (share > m.worst) {
      m.worst = share;
      m.worstDay = day;
    }
  }

  /** The day's end (23:00): the books are still today's. */
  readonly onDay = (w: WorldState, line: { day: number }): void => {
    const r = this.rec;
    const money = w.economy.today.money;
    r.flows.forfeits += money[FORFEITS] ?? 0;
    r.guestsBest = Math.max(r.guestsBest, w.tourism.season.guests);
    const merchants = w.households.filter((h) => h.tier === 'merchant').length;
    if (merchants > 0 && r.merchantsDay === 0) r.merchantsDay = line.day;
    if (merchants > r.merchantsBest) {
      r.merchantsBest = merchants;
      r.merchantsShare = Math.round((merchants / Math.max(1, w.households.length)) * 100);
    }
    r.engines = w.buildings.filter((b) => b.def === STEAM_MILL && b.stage === 'built').length;
    if (r.engines > 0 && r.engineDay === 0) r.engineDay = line.day;
    r.districts = w.districts.list.length;
    r.policies = [...new Set(w.districts.list.flatMap((d) => (d.policy ? [d.policy] : [])))].sort();
    r.restyled = w.buildings.filter((b) => b.restyled).length;
    r.kept = w.agreements.kept - this.before.kept;
    r.short = w.agreements.short - this.before.short;
    const found = new Set(w.hearth.discovered.map((d) => d.pattern));
    r.pages = TOWN_PAGES.filter((p) => found.has(p));
    r.feats = TOWN_FEATS.filter((id) => w.achievements.some((a) => a.id === id));
    r.residents = w.residents.length;
    r.owed = Math.round(loansOwed(w) / PENNIES_PER_COIN);
    r.creditLine = Math.round(creditLimit(w) / PENNIES_PER_COIN);
    if (r.creditLine > 0) r.worstOfLine = Math.max(r.worstOfLine, r.owed / r.creditLine);
  };

  /** What is read once, from the valley the run ended with. */
  finish(w: WorldState): TownRecord {
    this.rec.featsMoving = TOWN_FEATS.filter((id) => featMoves(w, id));
    this.rec.smokyPlaces = placesUnderSmoke(w);
    this.rec.heldBack = heldBack(w);
    return this.rec;
  }

  /** The trade log's new entries: Port Amberly's and the coal's. */
  private trade(w: WorldState): void {
    const log = w.trade.log;
    let from = log.length;
    while (from > 0 && log[from - 1]!.tick >= this.logged.tick) from--;
    let skip = this.logged.same;
    const f = this.rec.flows;
    for (let i = from; i < log.length; i++) {
      const e = log[i]!;
      if (e.tick === this.logged.tick) {
        if (skip > 0) {
          skip--;
          continue;
        }
        this.logged.same++;
      } else this.logged = { tick: e.tick, same: 1 };
      if (e.good === COAL) f.coal += Math.abs(e.pennies);
      else if (e.neighbor === PORT && e.qty < 0) f.portSold += Math.abs(e.pennies);
      else if (e.neighbor === PORT) f.portBought += Math.abs(e.pennies);
    }
  }
}

/** A Town column of the report and the targets: a head and what it prints ('-' while there is nothing). */
export interface TownColumn {
  head: string;
  width: number;
  get: (r: TownRecord) => string;
}

const some = (n: number): string => (n > 0 ? String(n) : '-');

/** "99.2% of breakfasts eaten, 2 bad mornings (worst day 73, 14% of homes)". */
export function mealsWords(m: TownMeals): string {
  if (m.homes === 0) return 'no breakfast read';
  const eaten = `${(100 - (m.hungry * 100) / m.homes).toFixed(1)}% of breakfasts eaten`;
  const worst = m.worst > 0 ? ` (worst day ${m.worstDay}, ${m.worst}% of homes without)` : '';
  return `${eaten}, ${m.bad === 0 ? 'no bad morning' : `${m.bad} bad morning${m.bad === 1 ? '' : 's'}`}${worst}`;
}
const inCoins = (pennies: number): string => String(Math.round(pennies / PENNIES_PER_COIN));

const mealsColumn = (m: TownMeals): string =>
  m.homes === 0 ? '-' : `${((m.hungry * 100) / m.homes).toFixed(1)}/${m.bad}`;

/** The Town's columns, in both tables: the legend is `TOWN_LEGEND`. */
export const TOWN_COLUMNS: readonly TownColumn[] = [
  { head: 'town', width: 4, get: (r) => some(r.claimDay) },
  {
    head: 'trial',
    width: 5,
    get: (r) => r.trials.map((t) => `${t.status === 'passed' ? 'P' : 'F'}${t.day}`).join(',') || '-',
  },
  { head: 'era', width: 3, get: (r) => some(r.eraDay) },
  { head: 'hgr%/bad', width: 8, get: (r) => mealsColumn(r.meals) },
  { head: 'mer%', width: 4, get: (r) => some(r.merchantsShare) },
  { head: 'eng/coal/smk', width: 12, get: (r) => `${r.engines}/${inCoins(r.flows.coal)}/${r.smokyPlaces}` },
  { head: 'qtr/pol/rst', width: 11, get: (r) => `${r.districts}/${r.policies.length}/${r.restyled}` },
  { head: 'kept/mis', width: 8, get: (r) => `${r.kept}/${r.short}` },
  { head: 'port s/b', width: 9, get: (r) => `${inCoins(r.flows.portSold)}/${inCoins(r.flows.portBought)}` },
  { head: 'guest', width: 5, get: (r) => some(r.guestsBest) },
  { head: 'tpg', width: 3, get: (r) => some(r.pages.length) },
  { head: 'feat', width: 4, get: (r) => some(r.feats.length) },
];

export const TOWN_LEGEND: readonly string[] = [
  'town      the day the Town was claimed; trial = each judged, P passed or F failed and its day; era = the day it turned',
  'hgr%/bad  breakfasts missed since the claim, of all homes and mornings; mornings a tenth of the homes went without',
  'mer%      the most Merchants households at once, of all; eng/coal/smk = engines, coins of coal, places under smoke',
  'qtr/pol   districts, policies and buildings restyled; kept/mis = contracts; port = coins sold to and bought from it',
  "guest     the most guests in a season; tpg = the Town's pages found; feat = its feats earned",
];
