// What the build and decor pickers offer in this valley: buildings its mode allows (grouped for the
// picker), decor with its Pattern Book lock, and the client-side cost check that explains a refusal
// before the sim has to.
import {
  content,
  festivalTuning,
  type BuildingDef,
  type Cost,
  type DecorDef,
  type Era,
  type ValleyMode,
} from '@qoti/content';
import {
  aTrade,
  countsAsBuilt,
  ERA_ORDER,
  eraIndex,
  LEVEL_UP_DAYS,
  PENNIES_PER_COIN,
  TRADE_DAY_HOURS,
  TRADE_PIECES_LEVEL,
  type BusinessView,
  type Lens,
  type RejectReason,
} from '@qoti/sim';
import type { TradeDef } from '@qoti/content';
import type { Mirror } from '../state/mirror';
import { currentFestivalPlan } from '../ui/seasons';
import { RANK_WORD, rankAtLeast } from '../ui/village';

export type BuildingGroup = 'homes' | 'specialized' | 'services' | 'places' | 'byhand';

export const GROUP_LABEL: Record<BuildingGroup, string> = {
  homes: 'Homes',
  specialized: 'Specialized',
  services: 'Services',
  places: 'Places',
  byhand: 'By hand',
};

/** The Hearth's two groups in a standard valley (the other groups are the creative valley's). */
const HEARTH_GROUP_ORDER: BuildingGroup[] = ['places', 'byhand'];

/** The line under the Hearth's By hand group, and the Cottage's reason to be there. */
export const BY_HAND_LINE = "A home set exactly where you want it. The Ledger's Homes zone raises the rest.";

/** One line at the head of each lens's picker in a standard valley: who builds what. */
export const PICKER_HEAD: Record<Lens, string> = {
  hearth: "Homes, shops and workshops grow on the Ledger's zones.",
  ledger: "Wells, gardens and the pretty things are the Hearth's.",
};

/** The Ledger takes shared defs of these categories; the Hearth takes the shared services and landmarks. */
const LEDGER_SHARED_CATEGORIES: readonly string[] = ['storage', 'defense', 'civic'];

/**
 * The one lens whose picker offers a building in a standard valley. The Ledger has the defs of
 * its own lane and the shared ones that are specialized, storage, defense or civic; the Hearth has
 * its own lane and the shared services and landmarks. A shared def that fits neither rule goes to
 * the Ledger. Pure, so a test can walk every def.
 */
export function lensOffering(def: BuildingDef): Lens {
  if (def.lane === 'ledger') return 'ledger';
  if (def.lane === 'hearth') return 'hearth';
  if (def.specialized || LEDGER_SHARED_CATEGORIES.includes(def.category)) return 'ledger';
  return def.category === 'service' || def.category === 'landmark' ? 'hearth' : 'ledger';
}

/** The Hearth's group for a building in a standard valley: homes by hand last, the rest as places. */
export function hearthGroup(def: BuildingDef): BuildingGroup {
  return def.category === 'home' ? 'byhand' : 'places';
}

/** The group a picker files a building under: the standard valley's two (Hearth), or today's three. */
export function pickerGroup(def: BuildingDef, mode: ValleyMode): BuildingGroup {
  return mode === 'standard' ? hearthGroup(def) : buildingGroup(def);
}

const GROUP_ORDER: BuildingGroup[] = ['homes', 'specialized', 'services'];

/** Makes goods (or fells the trees): the apiary and the specialized buildings that make something. */
function isProducer(def: BuildingDef): boolean {
  return (def.methods ?? []).some((m) => m.outputs.length > 0 || m.kind === 'fell' || m.kind === 'plant');
}

/**
 * The Hearth's picker groups: homes, the specialized pieces (with the apiary, which makes honey),
 * then everything that serves. The Ledger's three shelves are `ledgerShelf` below.
 */
export function buildingGroup(def: BuildingDef): BuildingGroup {
  if (def.category === 'home') return 'homes';
  if (def.specialized || isProducer(def)) return 'specialized';
  return 'services';
}

/** The Ledger's Build picker has three shelves (docs/spec/17-presentation.md, The Build picker). */
export type LedgerShelf = 'zones' | 'specialized' | 'services';

export const SHELF_LABEL: Record<LedgerShelf, string> = {
  zones: 'Zones',
  specialized: 'Specialized',
  services: 'Services',
};

/**
 * The shelf a hand-placed building stands on in the Ledger: every specialized def on Specialized,
 * everything else (services, defenses, and the homes set by hand) on Services. Zones holds brushes,
 * not buildings.
 */
export function ledgerShelf(def: BuildingDef): Exclude<LedgerShelf, 'zones'> {
  return def.specialized ? 'specialized' : 'services';
}

/** The shelves the Ledger's picker shows: Zones only where zoning exists (standard valleys). */
export function ledgerShelves(mode: ValleyMode): LedgerShelf[] {
  return mode === 'standard' ? ['zones', 'specialized', 'services'] : ['specialized', 'services'];
}

/** The four zone brushes, in demand order (DEMAND_KINDS): the zone each paints, and Homes' denser one. */
export interface Brush {
  kind: 'homes' | 'shops' | 'workshops' | 'farmland';
  zone: string;
  dense?: string;
}

export const BRUSHES: readonly Brush[] = [
  { kind: 'homes', zone: 'homes-low', dense: 'homes-medium' },
  { kind: 'shops', zone: 'shops' },
  { kind: 'workshops', zone: 'crafts' },
  { kind: 'farmland', zone: 'farms' },
];

/** The brush a zone belongs to (so a demand bar and a zone id find each other). */
export function brushOfZone(zone: string): Brush | undefined {
  return BRUSHES.find((b) => b.zone === zone || b.dense === zone);
}

/** The Market Stall: what the Shops card sets by hand until the Shops zone opens. */
export const SHOPS_STAND_IN = 'market-stall';

/**
 * True when a standard valley has lost its town hall (saves from before the hall was
 * kept), so the picker offers a replacement the townsfolk raise at once.
 */
export function lostTownHall(m: Pick<Mirror, 'buildings' | 'settings'>): boolean {
  if (m.settings.value.mode !== 'standard') return false;
  for (const b of m.buildings.values()) if (b.def === 'town-hall') return false;
  return true;
}

/** The valley's era as the Mirror holds it: no view yet reads the Old Age. */
export function mirrorEra(m: Pick<Mirror, 'era'>): Era {
  return m.era.value?.era ?? 'old';
}

/**
 * The sim's era gate (`eraOpen`), mirrored: a def that lists `eras` waits for the earliest of them,
 * one without is open in every era. Older pieces stay: the era only ever moves forward, so a
 * piece offered in the Old Age is offered in every later one.
 */
export function eraReached(era: Era, eras: readonly Era[] | undefined): boolean {
  if (!eras || eras.length === 0) return true;
  let first = ERA_ORDER.length;
  for (const e of eras) first = Math.min(first, eraIndex(e));
  return eraIndex(era) >= first;
}

/** The earliest era a def lists, or undefined when it is open in every era. */
function earliestEra(eras: readonly Era[] | undefined): Era | undefined {
  if (!eras || eras.length === 0) return undefined;
  return [...eras].sort((a, b) => eraIndex(a) - eraIndex(b))[0];
}

/** The little mark on a card of a piece from a later era: the era's short name, and a hover line. */
export interface EraMark {
  short: string;
  title: string;
}

/** The era mark of a def, or null when it is from the Old Age (or older still): the words come from content. */
export function eraMark(def: { eras?: Era[] }): EraMark | null {
  const first = earliestEra(def.eras);
  if (!first || eraIndex(first) <= 0) return null;
  const name = content.era.eras.find((e) => e.id === first)?.name ?? first;
  return {
    short: name.replace(/^The (Age of )?/, ''),
    title: `Of ${name.replace(/^The /, 'the ')}`,
  };
}

/**
 * Buildings the picker offers: the valley mode's, and in the Hearth lens only the homely ones.
 * `raiseHall` adds the town hall to a standard valley that has lost its own. A standard valley
 * offers a def that lists `eras` only once its `era` arrives (never greyed, never teased); leave
 * `era` out and the era does not filter, as in a sandbox valley, where the sim has no era gate.
 */
export function buildingChoices(mode: ValleyMode, lens: Lens, raiseHall = false, era?: Era): BuildingDef[] {
  return (
    content.buildings
      .filter((d) => !d.modes || d.modes.includes(mode) || (raiseHall && d.id === 'town-hall'))
      .filter((d) => mode !== 'standard' || era === undefined || eraReached(era, d.eras))
      // Grown-only defs (shops, workshops, farmsteads, townhouses) come up on lots.
      .filter((d) => mode !== 'standard' || !d.grows || !!d.grows.handPlaced)
      .filter((d) =>
        mode === 'standard' ? lensOffering(d) === lens : lens === 'ledger' || d.lane !== 'ledger',
      )
      .sort(
        (a, b) =>
          groupRank(pickerGroup(a, mode)) - groupRank(pickerGroup(b, mode)) ||
          (a.cost?.coins ?? 0) - (b.cost?.coins ?? 0) ||
          a.name.localeCompare(b.name),
      )
  );
}

function groupRank(g: BuildingGroup): number {
  const i = [...GROUP_ORDER, ...HEARTH_GROUP_ORDER].indexOf(g);
  return i < 0 ? 99 : i;
}

/** The picker's groups for these buildings, in order: Places then By hand in a standard valley. */
export function groupsOf(defs: readonly BuildingDef[], mode: ValleyMode = 'sandbox'): BuildingGroup[] {
  return (mode === 'standard' ? HEARTH_GROUP_ORDER : GROUP_ORDER).filter((g) =>
    defs.some((d) => pickerGroup(d, mode) === g),
  );
}

/** True while this season's festival has a plan (the sim's currentPlan). */
export function festivalPlanned(m: Mirror): boolean {
  return currentFestivalPlan(m.festival.value, m.tick.value) !== null;
}

/** Unlocked content ids (town view), plus everything when the valley is creative. */
export function unlockedIds(m: Mirror): ReadonlySet<string> {
  return new Set(m.town.value?.unlocked ?? []);
}

export type DecorGroup = 'festival' | 'seats' | 'lights' | 'greenery' | 'water' | 'odds' | 'trade';

export const DECOR_GROUP_LABEL: Record<DecorGroup, string> = {
  festival: 'Festival',
  seats: 'Seats',
  lights: 'Lights',
  greenery: 'Greenery',
  water: 'By the water',
  odds: 'Odds and ends',
  trade: 'With a trade',
};

const DECOR_GROUP_ORDER: DecorGroup[] = ['festival', 'seats', 'lights', 'greenery', 'water', 'odds', 'trade'];

/** The trade that makes a piece (`TradeDef.unlocks`), if any. */
export function tradeOfPiece(id: string): TradeDef | undefined {
  return content.trades.find((t) => t.unlocks?.includes(id));
}

export function decorGroup(def: DecorDef): DecorGroup {
  // A trade's pieces keep a shelf of their own, locked or open, so the first meeting shows them.
  if (tradeOfPiece(def.id)) return 'trade';
  const t = def.tags;
  if (t.includes('seat') && !t.includes('wall')) return 'seats';
  if (t.includes('light')) return 'lights';
  if (t.includes('water-feature') || t.includes('mooring')) return 'water';
  if (['tree', 'flower', 'planter', 'hedge', 'verge', 'herb'].some((x) => t.includes(x))) return 'greenery';
  return 'odds';
}

/** The picker group of a choice: festival pieces on offer for this season's plan go in their own. */
export function choiceGroup(c: DecorChoice): DecorGroup {
  return c.festival ? 'festival' : decorGroup(c.def);
}

export function decorGroupsOf(choices: readonly DecorChoice[]): DecorGroup[] {
  return DECOR_GROUP_ORDER.filter((g) => choices.some((c) => choiceGroup(c) === g));
}

export interface DecorChoice {
  def: DecorDef;
  locked: boolean;
  /** Why it is locked: the hint of the pattern that unlocks it, when that hint is showing. */
  hint: string;
  /** A festival piece on offer because this season's festival is planned (the sim's rule). */
  festival?: boolean;
  /** So many of it were lifted off ground the valley took, and go down again free. */
  laid?: number;
}

/** Of a piece, how many are laid by (the valley's turn): the first that many of it cost nothing. */
export function laidByOf(m: Pick<Mirror, 'wilds'>, def: string): number {
  return m.wilds.value?.laidBy.find(([d]) => d === def)?.[1] ?? 0;
}

/** Decor the picker offers: Pattern Book pieces stay locked in standard valleys until found. */
export function decorChoices(m: Mirror, lens: Lens, linear: boolean): DecorChoice[] {
  const standard = m.settings.value.mode === 'standard';
  const unlocked = unlockedIds(m);
  const planned = festivalPlanned(m);
  const era = mirrorEra(m);
  return (
    content.decor
      .filter((d) => !!d.linear === linear)
      // The era's pieces wait for their era, hidden until then (the sim's lockedReason).
      .filter((d) => !standard || eraReached(era, d.eras))
      .filter((d) => lens === 'hearth' || d.lane !== 'hearth' || linear)
      // A lean's landmark comes with the valley; nobody places one. What the river, the wood and the hill leave
      // is nobody's to place either, but for one that a later winter has moved.
      .filter((d) => !d.tags.includes('lean-landmark'))
      // Nor a plate for something the two of you did: the town puts it up.
      .filter((d) => !d.tags.includes('plaque'))
      .filter((d) => !d.tags.includes('valley-own') || laidByOf(m, d.id) > 0)
      .map((def): DecorChoice => {
        // The sim's rule (commands/decor.ts lockedReason): festival pieces are open while this
        // season's festival is planned.
        const festival = standard && !!def.festival && planned;
        const laid = laidByOf(m, def.id);
        const locked = standard && !!def.locked && !unlocked.has(def.id) && !festival && laid === 0;
        const hint = !locked ? '' : def.festival ? FESTIVAL_LOCK : earnHow(m, def).line;
        return { def, locked, hint, ...(festival && { festival }), ...(laid > 0 && { laid }) };
      })
      .sort((a, b) => Number(a.locked) - Number(b.locked) || Number(!!b.laid) - Number(!!a.laid))
  );
}

/** Festival pieces come out with a festival plan, not from the Pattern Book. */
export const FESTIVAL_LOCK =
  'Out for festivals: plan one in the Festival book and these come out of the shed.';

/**
 * How a locked piece is earned, in a few words for its card ("A feat: Five Stars") and one warm
 * line for the hover and the toast (the piece's own `earn`, else the path's words). The paths are
 * the ones the sim opens hearth.unlocked from: a feat's rewards, a Pattern Book page, the Charter, a
 * master, a calling, a story's reward, a commission, a festival's renown.
 */
export interface EarnHow {
  /** The card's short line. */
  label: string;
  /** The hover's (and toast's) one line. */
  line: string;
}

export function earnHow(m: Mirror, def: DecorDef): EarnHow {
  const own = def.earn;
  // A trade's piece says who makes it and the next step, from the town as it stands.
  const trade = tradeOfPiece(def.id);
  if (trade) return { label: 'With a trade', line: own ?? tradePieceLine(m, trade) };
  const feat = content.achievements.find((a) => a.rewards?.includes(def.id));
  if (feat) return { label: `A feat: ${feat.name}`, line: own ?? `Earned with the feat ${feat.name}.` };
  if (content.patterns.some((p) => p.unlocks.includes(def.id)))
    return { label: 'In the Pattern Book', line: own ?? lockHint(m, def.id) };
  const charter = content.charters.find((c) => c.unlocks.includes(def.id));
  if (charter)
    return {
      label: `With the ${RANK_WORD[charter.rank]} Charter`,
      line: own ?? `Comes with the ${RANK_WORD[charter.rank]} Charter.`,
    };
  const master = content.masters.find((x) => x.unlocks?.includes(def.id));
  if (master)
    return { label: 'With a master', line: own ?? `A ${master.title} brings it to town. Ask nicely.` };
  if (content.callings.some((c) => c.signature === def.id))
    return {
      label: 'With a calling',
      line: own ?? 'Comes with a calling, once the Town Book has pages enough.',
    };
  if (festivalTuning.unlocks.some(([, ids]) => ids.includes(def.id)))
    return {
      label: 'Festival renown',
      line: own ?? 'Comes with renown: hold festivals the County talks about.',
    };
  if (content.commissions.some((c) => c.reward.unlock?.includes(def.id)))
    return { label: 'A commission', line: own ?? 'A commission pays in this, once it is done.' };
  if (
    content.stories.some(
      (a) => a.finale.unlock?.includes(def.id) || a.steps.some((st) => st.reward.unlock?.includes(def.id)),
    )
  )
    return { label: "A story's gift", line: own ?? 'Somebody in a story will want to give you this.' };
  // The County Show's Best Village prizes.
  if (content.show?.prizes.includes(def.id))
    return { label: 'The County Show', line: own ?? 'Win Best Village at the County Show.' };
  // A memorial comes with the trouble that leaves its mark (systems/marks in the sim).
  if (def.tags.includes('memorial'))
    return { label: 'Left by trouble', line: own ?? 'Comes after a hard night the town remembers.' };
  return { label: 'In time', line: own ?? lockHint(m, def.id) };
}

/** "a sawmill", "an apiary". */
function withArticle(name: string): string {
  const lower = name.toLowerCase();
  return /^[aeiou]/.test(lower) ? `an ${lower}` : `a ${lower}`;
}

/**
 * Where a trade grows, from its own content (its zone and what its lot must offer, else the
 * raw goods it takes), never a sentence written for one trade: "Zone Workshops in reach of a sawmill."
 */
export function tradeGrowsWhere(t: TradeDef): string {
  const zone = content.zoneById.get(t.zone)?.name ?? t.zone;
  const w = t.wants;
  const where: string[] = [];
  if (w.reach) where.push(`in reach of ${withArticle(content.buildingById.get(w.reach)?.name ?? w.reach)}`);
  if (w.households) where.push('near homes');
  if (w.fertility) where.push('on good soil');
  if (w.pollinators) where.push('among the flowers');
  if (where.length === 0 && t.from.length > 0) {
    const goods = t.from.map((g) => (content.goodById.get(g)?.name ?? g).toLowerCase());
    where.push(`with ${goods.join(' and ')} coming in`);
  }
  const tail =
    where.length === 0 ? '' : where[0]!.startsWith('with') ? `, ${where[0]}` : ` ${where.join(' and ')}`;
  return `Zone ${zone}${tail}.`;
}

/**
 * The step before the step. A trade that grows in reach of a building the town has none of yet
 * says so, and what that building waits on: " No sawmill stands yet: it needs the Water Wheel
 * innovation." Empty when one stands, or the trade wants no building.
 */
export function reachFirst(m: Mirror, t: TradeDef): string {
  const def = t.wants.reach ? content.buildingById.get(t.wants.reach) : undefined;
  if (!def || builtCount(m, def.id) > 0) return '';
  const lock = buildingLock(m, def);
  const name = def.name.toLowerCase();
  if (!lock) return ` No ${name} stands yet.`;
  const text = `${lock.text.charAt(0).toLowerCase()}${lock.text.slice(1)}`;
  const why = text.startsWith('needs ')
    ? `it ${text}`
    : text.startsWith('at ') || text.startsWith('after ')
      ? `it comes ${text}`
      : text;
  return ` No ${name} stands yet: ${why}.`;
}

/** The business of the trade furthest along: the highest level, then the most good days, then the lowest id. */
function leadingBusiness(m: Pick<Mirror, 'businesses'>, t: TradeDef): BusinessView | undefined {
  let best: BusinessView | undefined;
  for (const b of m.businesses.values()) {
    if (b.trade !== t.id) continue;
    if (
      !best ||
      b.level > best.level ||
      (b.level === best.level && b.levelDays > best.levelDays) ||
      (b.level === best.level && b.levelDays === best.levelDays && b.id < best.id)
    )
      best = b;
  }
  return best;
}

/**
 * A locked trade piece's hover line, true of the town as it stands: no business of the trade
 * yet (and where one grows), one going up, one on its way to level 2 (its good days and what a good
 * day asks), or one at level 2 already (open at the day's end).
 */
export function tradePieceLine(m: Mirror, t: TradeDef): string {
  const name = t.name.toLowerCase();
  const lead = leadingBusiness(m, t);
  const built = lead ? m.buildings.get(lead.id)?.stage !== 'construction' : false;
  if (!lead) return `No ${name} yet. ${tradeGrowsWhere(t)}${reachFirst(m, t)}`;
  if (!built)
    return `${capitalFirst(aTrade(t.name))} is going up. At level ${TRADE_PIECES_LEVEL} it makes these.`;
  const family = lead.keeperId ? m.residents.get(lead.keeperId)?.family : undefined;
  const who = family ? `The ${family} ${name}` : `The ${name}`;
  if (lead.level >= TRADE_PIECES_LEVEL)
    return `${who} is at level ${lead.level}. These open at the day's end.`;
  if (lead.levelDays < 0)
    return `${who} is at level ${lead.level} and having a poor run: a good day sells four fifths of what it makes${
      t.from.length
        ? `, never short of ${t.from.map((g) => (content.goodById.get(g)?.name ?? g).toLowerCase()).join(' or ')}`
        : ''
    }.`;
  const days = Math.max(0, lead.levelDays);
  const hands = t.crew[TRADE_PIECES_LEVEL - 1] ?? 0;
  return `${who} is at level ${lead.level}, ${days} of ${LEVEL_UP_DAYS} good days toward level ${TRADE_PIECES_LEVEL}. It wants steady custom and a lane at the door, then ${hands} at the bench make these.`;
}

function capitalFirst(text: string): string {
  return text.length > 0 ? text[0]!.toUpperCase() + text.slice(1) : text;
}

/**
 * Why a trade piece cannot be paid for, or null: the trade's good is not in the town's stores
 * (standard valleys only). "No furniture in the stores. The carpenter makes two a day."
 */
export function tradePieceShort(m: Pick<Mirror, 'settings' | 'stocks'>, def: DecorDef, n = 1): string | null {
  if (m.settings.value.mode !== 'standard') return null;
  const t = tradeOfPiece(def.id);
  if (!t) return null;
  for (const [good, per] of def.cost?.goods ?? []) {
    const have = m.stocks.value?.lines.find((l) => l.good === good)?.stock;
    if (have === undefined || have >= per * n) continue;
    const word = (content.goodById.get(good)?.name ?? good).toLowerCase();
    const day = madeADay(t);
    const makes = day > 0 ? ` The ${t.name.toLowerCase()} makes ${countWord(day)} a day.` : '';
    return `No ${word} in the stores.${makes}`;
  }
  return null;
}

/** What one hand at a business of the trade makes in a working day (the sim's TRADE_DAY_HOURS), from its method. */
export function madeADay(t: TradeDef): number {
  const m = t.method;
  if (!m) return 0;
  const out = m.outputs.find(([g]) => g === t.makes)?.[1] ?? 0;
  return out * Math.floor(TRADE_DAY_HOURS / Math.max(1, m.hours));
}

const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];

function countWord(n: number): string {
  return WORDS[n] ?? String(n);
}

/**
 * The locked pieces a valley has opened (`unlocked`, hearth.unlocked through the town view), and
 * those among them that `before` did not have (none when there was no `before`: the first look only
 * takes stock). The session turns the fresh ones into a line in the Hearth's news.
 */
export function shelfNews(
  before: ReadonlySet<string> | null,
  unlocked: readonly string[],
): { open: Set<string>; fresh: DecorDef[] } {
  const ids = new Set(unlocked);
  const open = new Set(content.decor.filter((d) => d.locked && ids.has(d.id)).map((d) => d.id));
  const fresh = before ? content.decor.filter((d) => open.has(d.id) && !before.has(d.id)) : [];
  return { open, fresh };
}

/** "Found in the Pattern Book: <hint>" for a locked piece. */
export function lockHint(m: Mirror, id: string): string {
  const pattern = content.patterns.find((p) => p.unlocks.includes(id));
  if (!pattern) return 'Unlocked by something in the valley, in time.';
  const view = m.patterns.get(pattern.id);
  if (view?.hinted) return `Unlocks with a page of the Pattern Book. Hint: ${pattern.hint}`;
  return 'Unlocks with a page of the Pattern Book nobody has a hint for yet.';
}

/**
 * Standard valleys only: LEAN_TIMES while the treasury is below zero, CANNOT_AFFORD when the coins
 * are not there. Materials are requested after placement, so they never block it.
 */
export function costBlock(m: Mirror, cost: Cost | undefined): RejectReason | null {
  if (m.settings.value.mode !== 'standard') return null;
  const treasury = m.budget.value?.treasury ?? m.town.value?.treasury;
  if (treasury === undefined) return null;
  if (treasury < 0 || m.budget.value?.leanTimes) return 'LEAN_TIMES';
  if ((cost?.coins ?? 0) * PENNIES_PER_COIN > treasury) return 'CANNOT_AFFORD';
  return null;
}

/**
 * Playtest round six: why a building cannot be placed yet, or null when it can. `rank` locks hide
 * the building from the picker (it waits for a later rank); `built` and `innovation` locks show it
 * greyed with the reason, so the next step of a chain is in sight.
 */
export interface BuildingLock {
  kind: 'rank' | 'innovation' | 'built';
  text: string;
}

/** Built buildings of a def in the valley, upgrades included (sites do not count), as the sim counts them. */
export function builtCount(m: Mirror, def: string): number {
  let n = 0;
  for (const b of m.buildings.values()) if (b.stage === 'built' && countsAsBuilt(b.def, def)) n++;
  return n;
}

/**
 * Playtest item 13: the buildings the picker may tease as "At Town rank: ...". A rank whose
 * Charter does not exist in content (Town, for now) is a dead end for players, so it is not teased.
 */
export function teasableLater(defs: readonly BuildingDef[]): BuildingDef[] {
  return defs.filter((d) => d.requires?.rank && content.charters.some((c) => c.rank === d.requires!.rank));
}

export function buildingLock(m: Mirror, def: BuildingDef): BuildingLock | null {
  const req = def.requires;
  if (!req || m.settings.value.mode !== 'standard') return null;
  const rank = m.town.value?.rank;
  if (req.rank && !rankAtLeast(rank, req.rank))
    return { kind: 'rank', text: `At ${RANK_WORD[req.rank]} rank` };
  if (req.innovation && !m.innovations.get(req.innovation)?.unlocked && !unlockedIds(m).has(def.id)) {
    const name = m.innovations.get(req.innovation)?.name ?? content.innovationById.get(req.innovation)?.name;
    return { kind: 'innovation', text: `Needs the ${name ?? req.innovation} innovation` };
  }
  // A story's reward (Mother Thornbury's cottage).
  if (req.story && !unlockedIds(m).has(def.id)) return { kind: 'innovation', text: 'A story will unlock it' };
  const missing: string[] = [];
  for (const [id, count] of req.built ?? []) {
    const have = builtCount(m, id);
    if (have >= count) continue;
    const name = (content.buildingById.get(id)?.name ?? id).toLowerCase();
    missing.push(count === 1 ? `a ${name}` : `${count} ${name}s (${have} so far)`);
  }
  return missing.length ? { kind: 'built', text: `After ${missing.join(' and ')}` } : null;
}
