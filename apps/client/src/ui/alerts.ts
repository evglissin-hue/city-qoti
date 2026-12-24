// Lens-filtered alerts for the left feed (docs/spec/16-coop.md, Lenses): the Ledger hears about
// shortages, idle buildings and lean times; the Hearth about new wishes, pattern hints and letters.
// Derived from the Mirror each time, so they clear themselves when the trouble does.
import { content } from '@qoti/content';
import {
  MAP_SIZE,
  BuildingStatus,
  calendar,
  type BuildingView,
  type DemandBarView,
  type DemandKind,
  methodOf,
  TICKS_PER_DAY,
  TIERS,
  type Lens,
  type LetterView,
  type WishView,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { goodName, placeName, pluralName, seatLabel } from './format';
import { editionFeedAlerts } from './eveningFeed';
import { gapAlerts } from './gaps';
import { loadSettings } from './settings';
import { readHands } from './hands';
import { readSites } from './sites';
import { coverDays, DEMAND_BAR } from './topbar/strip';
import { IDLE_BITS, statusWords, TIER_WORD } from './hamlet';
import { letterKey } from './letters';
import { materialsIn, stageGoods } from './panels/Projects';
import { askText } from './panels/Requests';
import type { Letter } from './state';
import { FAMILY_WORD, inPlay, LIFE_ICON, priceText } from './village';
import { seasonAlerts } from './seasonAlerts';
import { markAlerts } from './scars';
import { specializedLevelAlerts } from './specializedAlerts';
import { turnAlerts } from './wilds/news';

export type AlertAction =
  | { kind: 'building'; id: number }
  | { kind: 'wish'; id: number }
  | { kind: 'panel'; panel: string; page?: string }
  | { kind: 'place'; x: number; z: number }
  /** What happened there: goes to the spot and opens the place's card on its other side. */
  | { kind: 'memory'; x: number; z: number }
  | { kind: 'letter'; arc: string; step: number }
  | { kind: 'plan'; id: number }
  | { kind: 'request'; id: number }
  | { kind: 'market'; good: string }
  // A zone brush or another tool, as the top bar's demand bars open them.
  | { kind: 'tool'; tool: string; variant?: string };

/** Who is reading, for requests and plans addressed to them and letters already read. */
export interface AlertContext {
  seat: number;
  lettersRead?: ReadonlySet<string>;
  /** A solo valley: no line names a partner. */
  solo?: boolean;
}

/** The feed's line once every Charter goal is met: to the pair, or in a solo valley to the one founder. */
export function charterReadyLine(solo: boolean): string {
  return solo
    ? 'Every goal on the Charter is met. Claim it when you like.'
    : 'Every goal on the Charter is met. Claim it, ideally together.';
}

export interface Alert {
  /** Stable while the situation lasts, so a dismissal sticks. */
  key: string;
  lens: Lens;
  tone: 'warn' | 'news' | 'quiet';
  icon: string;
  text: string;
  /** The full words for the hover, when the line says it in fewer. */
  title?: string;
  /** The row's own short form (at most eight words), when the first sentence is too long. */
  short?: string;
  /** A second, muted line under the text (a gap says what would close it). */
  note?: string;
  action?: AlertAction;
  /**
   * News rather than a want: it happened, and nothing is asked (a family grew, a gap closed, a first
   * sighting). The feed lists what the town wants first and counts only that; news waits under it.
   */
  news?: true;
}

/** Lines the feed shows before "and N more" (the panel reads it; tests hold the order to it). */
export const FEED_SHOWN = 5;

/** Days of food in store below which the Ledger hears about it. */
const FOOD_DAYS_WARN = 2;
/** Days of food under which open food jobs are the town's trouble (the jobs pass's own three). */
const FOOD_HANDS_DAYS = 3;
/** Stone in store below which a waiting site raises the quarry alert. */
const STONE_LOW = 10;

export function computeAlerts(
  m: Mirror,
  letters: readonly Letter[] = [],
  who: AlertContext = { seat: 0 },
): Alert[] {
  const out: Alert[] = [];
  const now = m.tick.value;
  const budget = m.budget.value;
  const town = m.town.value;

  // Ledger
  if (budget?.leanTimes || town?.leanTimes) {
    out.push({
      key: 'lean',
      lens: 'ledger',
      tone: 'warn',
      icon: 'coin',
      text: 'Lean times. New building waits until the treasury is back above zero.',
      action: { kind: 'panel', panel: 'purse' },
    });
  }
  const stocks = m.stocks.value?.lines ?? [];
  const population = town?.population ?? m.residents.size;
  if (population > 0 && stocks.length) {
    let food = 0;
    for (const l of stocks) if (content.goodById.get(l.good)?.family === 'food') food += l.stock;
    // The top bar's Food chip reads the Balances line (its stock and its days of cover). Read
    // the same line here, so the feed never says "about a day" beside a chip that says three.
    const line = m.balances.value?.lines.find((l) => l.family === 'food');
    if (line) food = line.stock;
    const days = line ? coverDays(line) : food / population;
    // The hands spiral (too few hands, then too little food). With food jobs standing open the
    // line names the lever: hands come with homes (or, while homes wait on good evenings, places).
    const foodJobs = readHands(m).foodJobs;
    const lever =
      foodJobs > 0 && days < FOOD_HANDS_DAYS
        ? ` ${foodJobs === 1 ? 'A food job stands' : `${foodJobs} food jobs stand`} open: ${
            emptyHomesWait(m) ??
            (homesWaitOnEvenings(m)
              ? "newcomers want somewhere to go of an evening, and the Hearth's places bring them."
              : 'more Homes bring the hands.')
          }`
        : '';
    if (days < FOOD_DAYS_WARN) {
      const larder = larderLever(m);
      out.push({
        key: 'food-low',
        lens: 'ledger',
        tone: 'warn',
        icon: 'good:bread',
        text:
          // Under two days nobody moves in (ARRIVAL_FOOD_DAYS), so Homes are not the lever then.
          (food === 0
            ? 'The larders are empty. Bread, vegetables or fish, quickly please.'
            : `Food for about ${days < 2 ? 'a day' : `${Math.floor(days)} days`} in store.`) +
          ` Newcomers wait till there is enough to share; ${larder.lever}`,
        action: larder.action,
      });
    } else if (lever) {
      out.push({
        key: 'food-hands',
        lens: 'ledger',
        tone: 'warn',
        icon: 'people',
        text: `Food for about ${Math.floor(days)} days in store.${lever}`,
        action: { kind: 'panel', panel: 'balances', page: 'families' },
      });
    }
  }
  // Meals: households in work that cannot pay for tomorrow's breakfast while the stalls hold food.
  const unpaid = unpaidBreakfasts(m);
  if (unpaid > 0) {
    const text = fits(
      `${unpaid === 1 ? 'A working household' : `${unpaid} working households`} can't pay for tomorrow's breakfast. Wages buy too little.`,
      `${unpaid} ${unpaid === 1 ? 'household' : 'households'} can't pay for breakfast. Wages are too low.`,
    );
    out.push({
      key: 'meals-unpaid',
      lens: 'ledger',
      tone: 'warn',
      icon: 'good:bread',
      text,
      title: `${unpaid === 1 ? 'A household with a wage coming in' : `${unpaid} households with a wage coming in`} cannot pay for tomorrow's breakfast at the cheapest price on the shelf, so the stall puts it on the slate and the household goes short on its basket. Wages buy too little: the Wage level on the Purse page is the lever.`,
      action: { kind: 'panel', panel: 'purse' },
    });
  }
  const stockOf = new Map(stocks.map((l) => [l.good, l.stock]));
  // A building's own trouble is a sign over its roof (P4C draws it), not a line in the feed. Here
  // the buildings are only counted; three or more sharing one trouble make one town line below.
  const hands = readHands(m);
  const short = new Map<string, string[]>();
  const troubled = new Map<TroubleKind, BuildingView[]>();
  for (const b of m.buildings.values()) {
    const bits = b.rt?.status ?? 0;
    if (b.stage !== 'built' || !(bits & IDLE_BITS)) continue;
    // A business resting (out of season, or nothing to do) is not standing about: a winter
    // Village's cider makers, hives and orchards all called for fruit and hands till spring.
    if (bits & BuildingStatus.resting) continue;
    if (bits & BuildingStatus.missingInput) {
      for (const [good] of methodOf(b)?.inputs ?? []) {
        if ((stockOf.get(good) ?? 0) > 0) continue;
        const list = short.get(good) ?? [];
        list.push(placeName(b).toLowerCase());
        short.set(good, list);
      }
    }
    for (const t of TROUBLES) {
      if (!(bits & t.bit)) continue;
      troubled.set(t.kind, [...(troubled.get(t.kind) ?? []), b]);
    }
  }

  const sites = readSites(m);
  const materials = sitesMaterialsAlert(m, sites);
  out.push(...zoneAlerts(m, 'wanted'));
  out.push(...troubleAlerts(m, troubled, short, sites, materials, hands));

  // Playtest round six: a site waiting on stone, with the stone nearly gone, wants a quarry. P2-D:
  // the sites line says so itself when it names stone.
  if (
    stocks.length &&
    (stockOf.get('stone') ?? 0) < STONE_LOW &&
    !(materials && sites.waitingMaterials.length >= TOWN_TROUBLE_AT && materials.key.includes('stone'))
  ) {
    for (const b of m.buildings.values()) {
      if (b.stage !== 'construction') continue;
      if (!content.buildingById.get(b.def)?.cost?.goods?.some(([g]) => g === 'stone')) continue;
      out.push({
        key: 'stone-low',
        lens: 'ledger',
        tone: 'warn',
        icon: 'reports',
        text: 'Stone is running low. A quarry on a grey outcrop keeps it coming.',
        action: { kind: 'panel', panel: 'balances', page: 'families' },
      });
      break;
    }
  }
  // Gaps first (the town's own asks), in both lenses. The Hearth's came after the partner's
  // letters, plans and the wishes, so a busy morning pushed "Closed by" (what the other lane did
  // for this one) past the lines the feed shows.
  const gaps = gapAlerts(m, who);
  // The evening edition as a feed line, for a player who chose it over the card.
  const edition = editionFeedAlerts(m, loadSettings().editionInFeed);
  out.push(...edition);
  out.push(...gaps);
  out.push(...zoneAlerts(m, 'growth'));
  out.push(...specializedLevelAlerts(m));
  // A business that grew a level today is news, after the warnings so it never pushes them off.
  out.push(...businessGrewAlerts(m));

  out.push(...villageAlerts(m, who));
  out.push(...seasonAlerts(m));
  // A mark's anniversary, on its eve and its day.
  out.push(...markAlerts(m));
  // The one night of the year that is the valley's own, and the morning after it.
  out.push(...turnAlerts(m));
  // A project stage's materials are in and no work day is called: the Hearth's to call.
  const project = m.project.value;
  const stage = project ? content.projectById.get(project.def)?.stages[project.stage] : undefined;
  if (
    project &&
    stage &&
    project.workDay < 0 &&
    materialsIn(stageGoods(stage, m.buildings.get(project.siteId)))
  ) {
    out.push({
      key: `project-ready-${project.def}-${project.stage}`,
      lens: 'hearth',
      tone: 'news',
      icon: 'project',
      text: `The materials for ${stage.name.toLowerCase()} are in. Call a work day.`,
      action: { kind: 'panel', panel: 'projects' },
    });
  }

  // Hearth
  const fresh = [...m.wishes.values()]
    .filter((w) => now - w.createdTick < TICKS_PER_DAY)
    .sort((a, b) => b.createdTick - a.createdTick);
  for (const g of foldWishes(m, fresh)) {
    out.push({
      key: `wish-${g.ids.join('+')}`,
      lens: 'hearth',
      tone: 'news',
      icon: 'wishes',
      text: g.text,
      action: { kind: 'wish', id: g.ids[0]! },
    });
  }
  const hints = [...m.patterns.values()].filter((p) => p.hinted && !p.discovered).map((p) => p.id);
  if (hints.length === 1) {
    const def = content.patternById.get(hints[0]!);
    out.push({
      key: `hints-${hints[0]}`,
      lens: 'hearth',
      tone: 'quiet',
      icon: 'patterns',
      text: `A hint in the Pattern Book: ${def?.hint ?? 'something to build.'}`,
      action: { kind: 'panel', panel: 'patterns', page: hints[0]! },
    });
  } else if (hints.length > 1) {
    out.push({
      key: `hints-${[...hints].sort().join('+')}`,
      lens: 'hearth',
      tone: 'quiet',
      icon: 'patterns',
      text: `${hints.length} hints in the margins of the Pattern Book.`,
      short: `${hints.length} hints in the Pattern Book`,
      action: { kind: 'panel', panel: 'patterns' },
    });
  }
  for (const l of [...letters].reverse()) {
    if (now - l.tick > TICKS_PER_DAY) continue;
    out.push({
      key: `letter-${l.key}`,
      lens: 'hearth',
      tone: 'news',
      news: true,
      icon: l.kind.startsWith('life-')
        ? (LIFE_ICON[l.kind.slice(5)] ?? 'heart')
        : l.kind === 'festival' || l.kind === 'gathering'
          ? 'festival'
          : l.kind === 'shelf' || l.kind === 'bench' || l.kind === 'memory'
            ? 'decor'
            : l.kind === 'meeting'
              ? 'notes'
              : l.kind === 'riddle'
                ? 'eye'
                : 'letter',
      text: l.text,
      ...(l.at
        ? {
            action: {
              kind: l.kind === 'memory' ? ('memory' as const) : ('place' as const),
              x: l.at[0],
              z: l.at[1],
            },
          }
        : {}),
      // What the hall says opens the meeting, for as long as there is a petition to look at.
      ...(l.kind === 'meeting' && m.meeting.value?.now
        ? { action: { kind: 'panel' as const, panel: 'meeting' } }
        : {}),
      // What is asked about a riddle opens its board.
      ...(l.kind === 'riddle' && m.riddle.value?.now
        ? { action: { kind: 'panel' as const, panel: 'riddle' } }
        : {}),
      // A new piece on the decor shelf: the line picks it up.
      ...(l.piece ? { action: { kind: 'tool' as const, tool: 'decor', variant: l.piece } } : {}),
    });
  }
  return foldSame(out);
}

/**
 * Businesses that reached a level in the last day, from the Chronicle: one shows its own sentence
 * (click to the building), several fold into one counted line that opens the Businesses book.
 */
export function businessGrewAlerts(m: Mirror): Alert[] {
  const now = m.tick.value;
  const grew = m.chronicle.value.filter((e) => e.kind === 'business-grew' && now - e.tick < TICKS_PER_DAY);
  if (grew.length === 0) return [];
  if (grew.length === 1) {
    const e = grew[0]!;
    return [
      {
        key: `grew-${e.id}`,
        lens: 'ledger',
        tone: 'news',
        news: true,
        icon: 'chart',
        text: e.text,
        ...(e.refs[0] ? { action: { kind: 'building' as const, id: e.refs[0] } } : {}),
      },
    ];
  }
  return [
    {
      key: `grew-${grew.map((e) => e.id).join('+')}`,
      lens: 'ledger',
      tone: 'news',
      news: true,
      icon: 'chart',
      text: `${grew.length} businesses grew a level today. Business is good.`,
      action: { kind: 'panel', panel: 'businesses' },
    },
  ];
}

/**
 * The safety net for the whole class: two lines of one lens that read the same are one line (a
 * feed that says a thing twice reads like a bug). Counted lines are made at the source; this keeps
 * the first.
 */
export function foldSame(all: readonly Alert[]): Alert[] {
  const seen = new Set<string>();
  const out: Alert[] = [];
  for (const a of all) {
    const k = `${a.lens}|${a.text}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
}

export function alertsForLens(all: readonly Alert[], lens: Lens, dismissed: ReadonlySet<string>): Alert[] {
  return all.filter((a) => a.lens === lens && !dismissed.has(a.key));
}

/** Price alerts beyond this many are left for the market page. */
const MAX_PRICE_ALERTS = 2;

/**
 * The village's alerts. Ledger: steep or cheap prices, goods a tier cannot find. Both
 * lanes: story letters, requests and plans from the partner, an open Charter claim.
 */
function villageAlerts(m: Mirror, who: AlertContext): Alert[] {
  const out: Alert[] = [];
  const now = m.tick.value;
  const seats = m.seats.value;
  const both = (a: Omit<Alert, 'lens' | 'key'> & { key: string }): Alert[] => [
    { ...a, lens: 'hearth' },
    { ...a, lens: 'ledger' },
  ];

  // Prices that moved well away from the usual, dearest first.
  const market = m.market.value?.lines ?? [];
  const moved = market
    .filter((l) => inPlay(l) && l.demand > 0 && (l.price >= l.base * 1.5 || l.price <= l.base * 0.6))
    .sort((a, b) => b.price / b.base - a.price / a.base);
  for (const l of moved.slice(0, MAX_PRICE_ALERTS)) {
    const dear = l.price > l.base;
    const name = goodName(l.good);
    out.push({
      key: `price-${l.good}-${dear ? 'dear' : 'cheap'}`,
      lens: 'ledger',
      tone: dear ? 'warn' : 'quiet',
      icon: 'market',
      text: dear
        ? `${name} is dear at the stalls: ${priceText(l.price)} coins, usually ${priceText(l.base)}. More would help.`
        : `${name} is going cheap: ${priceText(l.price)} coins. A good week to sell some on.`,
      action: { kind: 'market', good: l.good },
    });
  }

  // Families a tier wants that nobody has any of (Settler food has its own alert). Only once
  // households have purses (from the Village charter: a Hamlet's baskets are free, as in I1), and
  // only for wants of some amount (Settlers want no Wares), or day one in a new valley said Settler
  // households could not find wares.
  const rank = m.charter.value?.rank ?? m.town.value?.rank;
  const tiers = rank === 'hamlet' ? [] : (m.town.value?.tiers ?? []);
  const stock = new Map((m.stocks.value?.lines ?? []).map((l) => [l.good, l.stock]));
  const season = calendar(now).season;
  for (let t = 0; t < TIERS.length; t++) {
    if (!(tiers[t] ?? 0)) continue;
    const tier = TIERS[t]!;
    const basket = content.basketByTier.get(tier);
    for (const w of basket?.wants ?? []) {
      if (w.season !== undefined && w.season !== season) continue;
      if (w.amount <= 0) continue;
      if (tier === 'settler' && w.family === 'food') continue;
      const goods = content.goods.filter((g) => g.family === w.family);
      if (goods.some((g) => (stock.get(g.id) ?? 0) > 0)) continue;
      out.push({
        key: `tier-short-${tier}-${w.family}`,
        lens: 'ledger',
        tone: 'warn',
        icon: 'people',
        text: `${TIER_WORD[tier] ?? tier} households can't find ${FAMILY_WORD[w.family].toLowerCase()} anywhere. Their baskets come home light.`,
        action: { kind: 'market', good: goods[0]?.id ?? w.family },
      });
    }
  }

  // Story letters that came this visit and are still sealed, one line per correspondent. By
  // sender, not by story: Pippa Quill's two stories read "Two letters from Pippa Quill." and "A
  // letter from Pippa Quill." side by side. The line opens the newest.
  const sealed = new Map<string, LetterView[]>();
  for (const l of m.letters.value) {
    if (who.lettersRead?.has(letterKey(l)) || now - l.tick > 2 * TICKS_PER_DAY) continue;
    sealed.set(l.from, [...(sealed.get(l.from) ?? []), l]);
  }
  for (const [from, list] of sealed) {
    const newest = list.reduce((a, b) => (b.tick >= a.tick ? b : a));
    const count =
      list.length === 1 ? 'A letter' : list.length === 2 ? 'Two letters' : `${list.length} letters`;
    out.push(
      ...both({
        key: `story-${from.toLowerCase().replace(/[^a-z]+/g, '-')}-${list.length}`,
        tone: 'news',
        icon: 'letter',
        text: `${count} from ${from}.`,
        action: { kind: 'letter', arc: newest.arc, step: newest.step },
      }),
    );
  }

  // The partner's requests from the last day: goods to the Ledger, charm to the Hearth, notes to both.
  for (const r of m.requests.values()) {
    if (r.status !== 'open' || r.from === who.seat || now - r.tick > TICKS_PER_DAY) continue;
    const text = `${seatLabel(seats, r.from, who.seat)} asks: ${askText(m, r.ask)}`;
    const a = {
      key: `request-${r.id}`,
      tone: 'news' as const,
      icon: 'requests',
      text,
      action: { kind: 'request' as const, id: r.id },
    };
    if (r.ask.kind === 'goods') out.push({ ...a, lens: 'ledger' });
    else if (r.ask.kind === 'charm') out.push({ ...a, lens: 'hearth' });
    else out.push(...both(a));
  }

  // Plans the partner drew that this seat has not opened.
  for (const p of m.plans.values()) {
    if (p.status !== 'open' || p.by === who.seat || p.seenBy.includes(who.seat as 0 | 1)) continue;
    out.push(
      ...both({
        key: `plan-${p.id}`,
        tone: 'news',
        icon: 'plan',
        text: `${seatLabel(seats, p.by, who.seat)} sketched a plan: ${p.name}.`,
        action: { kind: 'plan', id: p.id },
      }),
    );
  }

  // Every Charter goal met.
  const c = m.charter.value;
  if (c?.ready && c.next) {
    out.push(
      ...both({
        key: `charter-ready-${c.charter}`,
        tone: 'news',
        icon: 'charter',
        text: charterReadyLine(!!who.solo),
        action: { kind: 'panel', panel: 'charter' },
      }),
    );
  }
  return out;
}

// --- What the town is waiting for ---------------------------------------------------------

const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const aOrAn = (word: string): string => (/^[aeiou]/i.test(word) ? `An ${word}` : `A ${word}`);

/** "timber", "timber and stone", "timber, stone and clay". */
function list(words: readonly string[]): string {
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** What a maker's verb is for a good ("cuts timber"), else "makes". */
const MAKER_VERB: Record<string, string> = { stone: 'digs', timber: 'cuts' };

/** The plainest building that makes a good here, as the inspector names it, or null. */
function makerOf(m: Mirror, good: string): string | null {
  const mode = m.settings.value.mode;
  const cost = (d: { cost?: { goods?: readonly (readonly [string, number])[] } }) =>
    (d.cost?.goods ?? []).reduce((n, [, q]) => n + q, 0);
  const maker = content.buildings
    .filter(
      (d) =>
        d.methods?.some((x) => x.outputs.some(([o]) => o === good)) &&
        (!d.modes || d.modes.includes(mode)) &&
        (!d.grows || d.grows.handPlaced),
    )
    .sort((a, b) => Number(!!a.requires) - Number(!!b.requires) || cost(a) - cost(b))[0];
  return maker?.name ?? null;
}

/**
 * The feed's text clamps at three lines of a 270px panel, about this many characters. A line is
 * told in its richest wording that fits, and falls back to a shorter one (the full text is also the
 * tooltip), so nothing is ever cut mid-sentence.
 */
export const FEED_FIT = 88;
const fits = (...options: string[]): string =>
  options.find((t) => t.length <= FEED_FIT) ?? options[options.length - 1]!;

/**
 * Meals: households with somebody in work whose pantry does not cover tomorrow's breakfast and
 * whose purse cannot pay the cheapest food on a shelf for what is missing, with food in the stalls (at
 * Village rank, when purses matter). The stall puts it on the slate; the line says why it had to.
 */
export function unpaidBreakfasts(m: Mirror): number {
  const rank = m.charter.value?.rank ?? m.town.value?.rank;
  if (rank === undefined || rank === 'hamlet') return 0;
  const stocked = new Map((m.stocks.value?.lines ?? []).map((l) => [l.good, l.stock]));
  let cheapest = Infinity;
  for (const l of m.market.value?.lines ?? [])
    if (content.goodById.get(l.good)?.family === 'food' && (stocked.get(l.good) ?? 0) > 0)
      cheapest = Math.min(cheapest, l.cap > 0 && l.price > l.cap ? l.cap : l.price);
  if (cheapest === Infinity) return 0;
  const working = new Set<number>();
  for (const r of m.residents.values()) if (r.jobId) working.add(r.householdId);
  let n = 0;
  for (const h of m.households.values()) {
    if (!working.has(h.id) || h.savings === undefined) continue;
    const short = h.members.length - h.pantryFood;
    if (short > 0 && h.savings < short * cheapest) n++;
  }
  return n;
}

/** Food makers standing full at which a hungry town wants porters before another fishery. */
const FULL_DOORS = 2;

/**
 * What fills a short larder, and where a click on the line goes. A fishery or more Farmland, unless
 * food already stands at full doors: a Town that answered the old line put up its fourteenth fishery
 * beside thirteen nobody could empty. With no granary in the porters' reach that comes first, and the
 * line opens the door in question.
 */
function larderLever(m: Mirror): { lever: string; action: AlertAction } {
  const at = m.stocks.value?.foodAtDoors;
  const far = at?.noStore ?? [];
  const book: AlertAction = { kind: 'panel', panel: 'balances', page: 'families' };
  if (far.length > 0)
    return {
      lever: `food stands at ${far.length === 1 ? 'a full door' : `${far.length} full doors`} with no granary in reach, so build one out there.`,
      action: { kind: 'building', id: far[0]! },
    };
  if (at && at.full >= FULL_DOORS)
    return {
      lever: `food stands at ${at.full} full doors, so porters come before another fishery.`,
      action: book,
    };
  return { lever: 'a fishery or more Farmland fills the larder.', action: book };
}

/**
 * The troubles that belong to one building (P4C draws them as signs over its roof, so the feed no
 * longer carries a line for each), the status bit that names each, and how a town line says it.
 */
export type TroubleKind = 'hands' | 'input' | 'full' | 'road' | 'porters' | 'trees' | 'fields';

export const TROUBLES: readonly {
  kind: TroubleKind;
  bit: number;
  icon: string;
  tone: Alert['tone'];
  says: string;
}[] = [
  { kind: 'hands', bit: BuildingStatus.noWorkers, icon: 'people', tone: 'quiet', says: 'want hands' },
  { kind: 'input', bit: BuildingStatus.missingInput, icon: 'status', tone: 'warn', says: 'wait on inputs' },
  { kind: 'full', bit: BuildingStatus.outputFull, icon: 'stores', tone: 'quiet', says: 'have full shelves' },
  { kind: 'road', bit: BuildingStatus.noRoad, icon: 'road', tone: 'quiet', says: 'have no road' },
  { kind: 'porters', bit: BuildingStatus.noPorters, icon: 'cart', tone: 'quiet', says: 'have no porters' },
  { kind: 'trees', bit: BuildingStatus.noTrees, icon: 'tree', tone: 'quiet', says: 'find no trees' },
  { kind: 'fields', bit: BuildingStatus.noFields, icon: 'field', tone: 'quiet', says: 'have no fields' },
];

/** Buildings (or sites) sharing one trouble before the town hears of it as one line. */
export const TOWN_TROUBLE_AT = 3;

/**
 * The town lines for buildings in trouble. One building's trouble is its own sign; when three or
 * more share one, one line stays ("4 workshops want hands"), a click away from the first. The long
 * sentence is in the tooltip.
 */
function troubleAlerts(
  m: Mirror,
  troubled: ReadonlyMap<TroubleKind, readonly BuildingView[]>,
  short: ReadonlyMap<string, readonly string[]>,
  sites: ReturnType<typeof readSites>,
  materials: Alert | null,
  hands: ReturnType<typeof readHands>,
): Alert[] {
  const out: Alert[] = [];
  for (const t of TROUBLES) {
    const list = troubled.get(t.kind) ?? [];
    if (list.length < TOWN_TROUBLE_AT) continue;
    const names = [...new Set(list.map((b) => placeName(b)))];
    const noun = names.length === 1 ? pluralName(names[0]!).toLowerCase() : 'workplaces';
    const text = `${list.length} ${noun} ${t.says}`;
    let title = `${text}. ${statusWords(t.bit)[0] ?? ''}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' and more' : ''}.`;
    let action: AlertAction = { kind: 'building', id: list[0]!.id };
    if (t.kind === 'hands') {
      const full = handsLine(m, hands);
      title = full?.title ?? full?.text ?? title;
      // While homes wait on good evenings the line points at the gap, not at a building.
      if (full?.action?.kind === 'place') action = full.action;
    }
    if (t.kind === 'full') {
      // Porters take food to a granary and never to a storehouse, so these wait for more than a porter.
      const noStore = new Set(m.stocks.value?.foodAtDoors?.noStore ?? []);
      const far = list.filter((b) => noStore.has(b.id));
      if (far.length > 0) {
        title += ` ${far.length === 1 ? 'One has' : `${far.length} have`} no granary in reach, and a storehouse keeps no food.`;
        action = { kind: 'building', id: far[0]!.id };
      }
    }
    if (t.kind === 'input' && short.size > 0) {
      title = [...short]
        .map(
          ([good, who]) =>
            `No ${goodName(good).toLowerCase()} in store. The ${[...new Set(who)]
              .map((n) => (who.filter((x) => x === n).length > 1 ? `${n}s` : n))
              .join(' and the ')} ${who.length === 1 ? 'is' : 'are'} waiting.`,
        )
        .join('\n');
    }
    out.push({
      key: `trouble-${t.kind}`,
      lens: 'ledger',
      tone: t.tone,
      icon: t.icon,
      text,
      short: text,
      title,
      action,
    });
  }
  const n = sites.waitingMaterials.length;
  if (materials && n >= TOWN_TROUBLE_AT) {
    out.push({
      ...materials,
      text: `${n} sites wait for materials`,
      short: `${n} sites wait for materials`,
      title: materials.text,
    });
  }
  const builders = sitesBuildersAlert(m, sites);
  if (builders && sites.waitingBuilders.length >= TOWN_TROUBLE_AT) {
    const text = `${sites.waitingBuilders.length} sites wait for a builder`;
    out.push({ ...builders, text, short: text, title: builders.text });
  }
  return out;
}

/** Ledger: open sites that wait on goods the stores cannot cover, and what to do about it. */
function sitesMaterialsAlert(m: Mirror, sites: ReturnType<typeof readSites>): Alert | null {
  const first = sites.waitingMaterials[0];
  const short = sites.goods.filter((g) => g.need > g.stock);
  if (first === undefined || !short.length) return null;
  const n = sites.waitingMaterials.length;
  const names = short.map((g) => goodName(g.good).toLowerCase());
  const hold = list(short.map((g) => String(g.stock)));
  const worst = short[0]!.good;
  const one = short.length === 1;
  const needs = one ? `${short[0]!.need} more` : `${list(short.map((g, i) => `${g.need} ${names[i]}`))} more`;
  const sites1 = n === 1;
  const heads = one
    ? [
        `${sites1 ? 'A site is' : `${n} sites are`} waiting for ${names[0]}: ${sites1 ? 'it needs' : 'they need'} ${needs} and the stores hold ${hold}.`,
        `${sites1 ? 'A site needs' : `${n} sites need`} ${short[0]!.need} more ${names[0]}; the stores hold ${hold}.`,
        `${sites1 ? 'A site needs' : `${n} sites need`} ${short[0]!.need} more ${names[0]}; ${hold} in store.`,
      ]
    : [
        `${sites1 ? 'A site is' : `${n} sites are`} waiting for ${list(names)}: ${sites1 ? 'it needs' : 'they need'} ${needs}, and the stores hold ${hold}.`,
        `${sites1 ? 'A site needs' : `${n} sites need`} ${list(short.map((g, i) => `${g.need} ${names[i]}`))}; the stores hold ${hold}.`,
        `${sites1 ? 'A site needs' : `${n} sites need`} ${short.map((g, i) => `${g.need} ${names[i]}`).join(', ')}; ${hold} in store.`,
      ];
  const treasury = m.town.value?.treasury ?? 1;
  const rule = m.balances.value?.lines.find((l) => l.family === 'materials')?.rule;
  const maker = makerOf(m, worst);
  const makes = maker ? `${aOrAn(maker)} ${MAKER_VERB[worst] ?? 'makes'} ${names[0]}` : '';
  // What can be done about it, richest first: a blocked carrier is the news; else who makes it.
  const remedies: string[] =
    treasury <= 0
      ? [
          'The carrier buys none while the treasury is empty.',
          'The carrier buys none: the purse is empty.',
          'The carrier has no coin to buy.',
        ]
      : rule === 'never'
        ? ['The carrier is told never to buy materials.', 'The carrier is told to buy none.']
        : maker
          ? [`${makes} here; the carrier brings some at ten.`, `${makes}.`, 'The carrier brings some at ten.']
          : ['The carrier brings some at ten.'];
  let text = '';
  for (const r of remedies) {
    text = heads.map((h) => `${h} ${r}`).find((t) => t.length <= FEED_FIT) ?? '';
    if (text) break;
  }
  if (!text) text = fits(...heads);
  return {
    key: `sites-materials-${short
      .map((g) => g.good)
      .sort()
      .join('+')}`,
    lens: 'ledger',
    tone: 'warn',
    icon: `good:${worst}`,
    text,
    action: { kind: 'building', id: first },
  };
}

/** Ledger, by day: sites with their materials but no builder at work. */
function sitesBuildersAlert(m: Mirror, sites: ReturnType<typeof readSites>): Alert | null {
  const first = sites.waitingBuilders[0];
  const hour = m.clock.value.hour;
  if (first === undefined || hour < 8 || hour >= 19) return null;
  const n = sites.waitingBuilders.length;
  return {
    key: 'sites-builders',
    lens: 'ledger',
    tone: 'quiet',
    icon: 'apprentice',
    text: `${n === 1 ? 'A site is' : `${n} sites are`} waiting for a builder. A Builder's Yard adds more of them.`,
    action: { kind: 'building', id: first },
  };
}

/** Verbs after a name that read the same for two or more ("Paprika and Bluebell would like ..."). */
const PLURAL_SAFE = new Set(['would', 'cannot', 'reached', 'could', 'might']);

/**
 * The same wish from several residents is one line (the master's read of the feed: Paprika's and
 * Bluebell's benches, word for word, back to back). Wishes fold when their template and their words
 * match once each wisher's name is set aside: "Paprika and Bluebell would like a bench near home.",
 * or, where the verb would need changing, the first wish with "Bluebell too." after it.
 */
export function foldWishes(m: Mirror, wishes: readonly WishView[]): { ids: number[]; text: string }[] {
  const groups = new Map<string, { ids: number[]; names: string[]; first: WishView; shape: string }>();
  const out: { ids: number[]; names: string[]; first: WishView; shape: string }[] = [];
  for (const w of wishes) {
    const name = m.residents.get(w.residentId)?.given ?? '';
    const once =
      name.length > 0 && w.text.indexOf(name) >= 0 && w.text.indexOf(name) === w.text.lastIndexOf(name);
    const shape = once ? w.text.replace(name, '{name}') : `#${w.id}`;
    const key = `${w.template}|${shape}`;
    const g = groups.get(key);
    if (g) {
      g.ids.push(w.id);
      g.names.push(name);
    } else {
      const fresh = { ids: [w.id], names: [name], first: w, shape };
      groups.set(key, fresh);
      out.push(fresh);
    }
  }
  return out.map((g) => {
    if (g.ids.length === 1) return { ids: g.ids, text: g.first.text };
    const names = [...new Set(g.names)];
    const after = g.shape.split('{name}')[1] ?? '';
    const verb = after.trimStart().split(' ')[0] ?? '';
    if (g.shape.startsWith('{name} ') && PLURAL_SAFE.has(verb))
      return { ids: g.ids, text: `${list(names)}${after}` };
    const others = names.slice(1);
    return { ids: g.ids, text: `${g.first.text} ${list(others)} too.` };
  });
}

/** Ledger: built workplaces with nobody at all, as one line. */
function handsLine(m: Mirror, hands: ReturnType<typeof readHands>): Alert | null {
  const first = hands.empty[0];
  if (first === undefined) return null;
  const names = hands.empty.map((id) => {
    const b = m.buildings.get(id);
    return b ? placeName(b) : 'workplace';
  });
  // "nobody works here yet. 0 jobs are open" read as a contradiction.
  const open = hands.openJobs === 1 ? '1 job is open' : `${hands.openJobs} jobs are open`;
  // While homes stand empty, or wait on good evenings, more Homes would not help.
  const quiet = homesWaitOnEvenings(m);
  const remedy =
    emptyHomesWait(m) ??
    (quiet
      ? "newcomers want somewhere to go of an evening first; the Hearth's places bring them."
      : 'more Homes bring more folk.');
  const jobs = hands.openJobs > 0 ? `${open}; ${remedy}` : upperFirst(remedy);
  const text =
    names.length === 1
      ? `${names[0]}: nobody works here yet. ${jobs}`
      : `${names.length} workplaces have nobody yet. ${jobs}`;
  const shown = names.slice(0, 3).map((n) => `the ${n}`);
  const rest = names.length - shown.length;
  const title =
    names.length === 1
      ? undefined
      : `Nobody works at ${list(rest > 0 ? [...shown, `${rest} more`] : shown)} yet. ${hands.openJobs > 0 ? `${open} in town; ${remedy}` : upperFirst(remedy)}`;
  // The open nowhere-to-go gap says where folk stay in; the line points at it.
  const gap = quiet ? m.gaps.value?.open.find((g) => g.kind === 'nowhereToGo') : undefined;
  return {
    key: 'hands-empty',
    lens: 'ledger',
    tone: 'quiet',
    icon: 'people',
    text,
    ...(title ? { title } : {}),
    action: gap
      ? { kind: 'place', x: gap.tile % MAP_SIZE, z: Math.floor(gap.tile / MAP_SIZE) }
      : { kind: 'building', id: first },
  };
}

/** True when the Homes bar's last reason is quietEvenings (homes wait on good evenings). */
export function homesWaitOnEvenings(m: Mirror): boolean {
  const homes = m.demand.value?.bars.find((b) => b.kind === 'homes');
  const last = homes?.reasons[homes.reasons.length - 1];
  return last?.code === 'quietEvenings';
}

/** What families wait for while homes stand empty, by the Homes bar's `emptyHomes` reason. */
const EMPTY_WAIT: Record<string, string> = {
  food: 'homes stand empty till there is food enough to share.',
  larder: 'homes stand empty till the larder could see one more to the thaw.',
  pull: 'homes stand empty till the valley is more inviting.',
};

/** Why more Homes would bring nobody while some stand empty, as the end of a sentence, or null. */
export function emptyHomesWait(m: Pick<Mirror, 'demand'>): string | null {
  const homes = m.demand.value?.bars.find((b) => b.kind === 'homes');
  const empty = homes?.reasons.find((r) => r.code === 'emptyHomes');
  return empty ? (EMPTY_WAIT[empty.want ?? ''] ?? null) : null;
}

export function upperFirst(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The icon of each demand bar's zone. */
const ZONE_ICON: Record<DemandKind, string> = {
  farmland: 'field',
  homes: 'home',
  shops: 'market',
  workshops: 'building',
};

/** Shorter wordings for the sim's longest reasons, when one will not fit the feed. */
const SHORT_WHY: Record<string, (zone: string) => string[]> = {
  noRoad: (z) => [`${z}: zoned, but no street runs along it. Lots are cut along streets.`],
  outOfReach: (z) => [
    `${z}: free lots lie beyond the porters' reach. Zone nearer, or add a storehouse.`,
    `${z}: free lots lie beyond the porters' reach. Zone nearer.`,
  ],
  materials: (z) => [`${z}: a lot waits, but the stores are too short to start on it.`],
};

const WANTED_CODES = new Set(['needsLand', 'noRoad', 'outOfReach', 'unsuitable', 'marketStall']);
const GROWTH_CODES = new Set(['lotWaiting', 'materials', 'sitesBusy']);

/** The reason that says where a bar stands: the last one, when it is one of the standing codes. */
function standing(bar: DemandBarView, codes: Set<string>): { code: string; why: string } | null {
  const i = bar.reasons.length - 1;
  const r = bar.reasons[i];
  if (!r || !codes.has(r.code)) return null;
  if (r.code === 'lotWaiting' && r.value === undefined) return null;
  return { code: r.code, why: bar.why[i] ?? '' };
}

/**
 * Ledger: one line per lit bar ('wanted': zone more land, a street, a storehouse), or per quiet bar
 * with growth on its way or held ('growth'). The words are the sim's own, led by the zone's name.
 */
function zoneAlerts(m: Mirror, which: 'wanted' | 'growth'): Alert[] {
  const out: Alert[] = [];
  for (const bar of m.demand.value?.bars ?? []) {
    const info = DEMAND_BAR[bar.kind];
    const zone = info.label;
    const icon = ZONE_ICON[bar.kind];
    if (which === 'wanted') {
      if (!bar.lit) continue;
      const s = standing(bar, WANTED_CODES) ?? { code: 'needsLand', why: '' };
      let text: string;
      let action: AlertAction = { kind: 'tool', tool: 'zone', variant: info.zone };
      if (s.code === 'needsLand') {
        text = fits(
          `The town wants more ${zone} zoned. ${bar.why[0] ?? ''}`.trim(),
          `Zone more ${zone}. ${bar.why[0] ?? ''}`.trim(),
        );
      } else if (s.code === 'marketStall') {
        // The sim's sentence opens with the zone's own name, so it needs no second one.
        text = `Shops wait for the Village charter. Until then, a Market Stall does the job.`;
        action = { kind: 'tool', tool: 'zone' };
      } else {
        text = fits(`${zone}: ${lower(s.why)}`, ...(SHORT_WHY[s.code]?.(zone) ?? []));
        if (s.code === 'noRoad') action = { kind: 'tool', tool: 'street' };
      }
      out.push({ key: `zone-${bar.kind}-${s.code}`, lens: 'ledger', tone: 'warn', icon, text, action });
    } else {
      // Newcomers follow good evenings: the Ledger hears when the Hearth's places hold homes back.
      const quiet = bar.reasons.findIndex((r) => r.code === 'quietEvenings');
      if (quiet >= 0) {
        out.push({
          key: `growth-${bar.kind}-quietEvenings`,
          lens: 'ledger',
          tone: 'quiet',
          icon: 'people',
          text: fits(
            `${zone}: ${lower(bar.why[quiet] ?? '')}`,
            `${zone}: newcomers wait for somewhere to go of an evening.`,
          ),
        });
      }
      if (bar.lit || !(bar.value > 0)) continue;
      const s = standing(bar, GROWTH_CODES);
      if (!s) continue;
      out.push({
        key: `growth-${bar.kind}-${s.code}`,
        lens: 'ledger',
        tone: s.code === 'materials' ? 'warn' : 'quiet',
        icon,
        text: fits(`${zone}: ${lower(s.why)}`, ...(SHORT_WHY[s.code]?.(zone) ?? [])),
        action: { kind: 'tool', tool: 'zone', variant: info.zone },
      });
    }
  }
  return out;
}
