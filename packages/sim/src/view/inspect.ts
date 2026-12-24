// Inspect request builders (C3.0 contract): full detail on demand for the inspectors and the
// while-you-were-away letter. Baselines here; C3A enriches residents, C3C buildings, C3B the letter.
import { buildingSupplies } from './supplies';
import { buildingMastery } from './masters';
import { chroniclePhrases, content, type BuildingDef } from '@qoti/content';
import { BuildingStatus, TICKS_PER_DAY } from '../constants';
import type {
  AwayLetter,
  Building,
  BuildingDetail,
  EntityId,
  ProgressList,
  ResidentDetail,
  SeatId,
  WorldState,
} from '../contracts';
import { findById } from '../state/entities';
import { atLevel, methodOf } from '../state/zones';
import { seasonAt } from '../state/seasons';
import { townReachesDoor } from '../state/reach';
import { passBarred, passClosed } from '../systems/carrier/api';
import { isBuildTime } from '../systems/economy/time';
import { ARRIVAL_FOOD_DAYS, arrivalsHeld } from '../systems/residents/lifecycle';
import { meetsRequires } from '../systems/innovations/api';
import { woodsThin } from '../systems/production/forestry';
import { seasonTerm } from '../systems/hand/api';
import { allowedWork } from '../systems/production/status';
import { kitchenGardenMissing } from '../systems/hearth/patterns/detectors/kitchenGarden';
import { patternProgress } from '../systems/hearth/patterns/progress';
import { wishProgress } from '../systems/hearth/wishes/progress';
import { porterServed, storehouseReach } from '../systems/logistics/range';
import { doorTile } from '../systems/movement/api';
import { HARVEST_MIN } from '../systems/production/fields';
import { WORN_CONDITION } from '../systems/production/produce';
import { dailyRates } from '../systems/production/rates';
import { fullWords } from './fullDoors';
import { buildingView, noteView } from './index';
import { chronicleView, fillText, goodPairs, nameOf, townStock } from './hamlet';
import { residentDetail } from './residentDetail';
import { lotView } from './village';
import { buildingProfit } from '../systems/market/profit';
import { siteFits, tradesOf } from '../systems/growth';
import { servedBy } from '../systems/services/coverage';
import { capacityOf, served, specializedReach } from '../systems/specialized/api';
import { specializedClimb } from '../systems/levels/specialized';
import type { ServiceKind } from '../systems/services/weights';
import { bankDetail } from './bank';
import { buildingMarkDetail } from './marks';
import { steamDetail } from './steam';

export { residentDetail };

/** Playtest round six adds 'progress': closest attempts at pages and what wishes want (id ignored). */
export type InspectKind = 'resident' | 'building' | 'away' | 'progress';
export type InspectResult = ResidentDetail | BuildingDetail | AwayLetter | ProgressList | null;

export function inspect(state: WorldState, kind: InspectKind, id: number): InspectResult {
  switch (kind) {
    case 'resident':
      return residentDetail(state, id);
    case 'building':
      return buildingDetail(state, id);
    case 'away':
      return awayLetter(state, id as SeatId);
    case 'progress':
      return { patterns: patternProgress(state), wishes: wishProgress(state) };
  }
}

/**
 * Playtest round five: beyond every staffed storehouse's range, where the nearest one's porters
 * still come (adoptStrays), slowly. Only for buildings that wait on porters.
 */
function farFromStores(state: WorldState, b: Building, def: BuildingDef | undefined): boolean {
  const rt = b.rt;
  if (!rt || !def) return false;
  const method = methodOf(b);
  const waits =
    b.stage === 'construction'
      ? !!rt.construction && rt.construction.needs.some((n) => n > 0)
      : !!method && (method.inputs.length > 0 || method.outputs.length > 0);
  return waits && !porterServed(storehouseReach(state), doorTile(b, def));
}

/** Readable lines for each status bit; some name what is missing. */
function statusLines(state: WorldState, b: Building, def: BuildingDef | undefined): string[] {
  const rt = b.rt;
  if (!rt) return [];
  const s = rt.status;
  const out: string[] = [];
  const method = methodOf(b);
  const has = (bit: number) => (s & bit) !== 0;
  if (has(BuildingStatus.paused)) out.push('Paused by the Ledger');
  if (b.stage === 'construction' && rt.construction) {
    const due = goodsText(rt.construction.needs);
    // Playtest round three: say why a site waits, and what would get it going.
    if (!townReachesDoor(state, b)) {
      out.push(
        'Nobody from the town can walk to its door: a cliff or water is in the way. Join it with a path, or move it',
      );
    }
    if (has(BuildingStatus.waitingMaterials)) {
      // The carrier buys Materials an open site waits for, unless its rule says never. And
      // only with coins in hand and an open pass (carrier/index.ts, settle), so the line says which.
      const buys =
        state.carrier.families[2]?.rule !== 'never' &&
        rt.construction.needs.some((n, g) => n > 0 && content.goods[g]?.family === 'materials');
      const carrier = !buys
        ? ''
        : passClosed(state)
          ? passBarred(state)
            ? '; the carrier cannot come while the bar is across the pass'
            : '; the carrier cannot come while snow closes the pass'
          : state.economy.treasury <= 0
            ? '; the carrier buys none while the treasury is empty'
            : '; the carrier brings some at ten';
      out.push(due ? `Waiting for ${due}${carrier}` : 'Waiting for materials');
      out.push(...materialAdvice(state, b));
    } else if (due) out.push(`Still to come: ${due}`);
    if (has(BuildingStatus.waitingBuilders)) out.push(builderAdvice(state, b));
    if (rt.construction.priority) out.push('Raised to the front of the queue');
  }
  // Playtest round three: an empty home says when a family will come ("they're not using it").
  if (b.stage === 'built' && def?.housing && !state.households.some((h) => h.homeId === b.id)) {
    const held = arrivalsHeld(state);
    out.push(
      held === 'pull'
        ? 'Empty for now: families will come once the valley is a little more inviting (food in store, work going, a bit of charm)'
        : held === 'larder'
          ? 'Empty for now: families wait until the larder could feed one more mouth to the thaw'
          : held === 'food'
            ? `Empty for now: families wait until the town has ${ARRIVAL_FOOD_DAYS} days of food in hand for everybody, them included`
            : 'Empty for now: new families walk in from the valley gate every two hours between 8:00 and 16:00',
    );
  }
  // Playtest round five: two plots and no pattern; say what the Kitchen Garden still wants. The card's
  // chip shows a status up to its first semicolon or ", and", so the news comes before it.
  if (b.stage === 'built') {
    const missing = kitchenGardenMissing(state, b);
    if (missing === 'fence') {
      out.push('Nearly a Kitchen Garden; a bit of fence or hedge along the plots would do it');
    } else if (missing === 'plot') {
      out.push(
        'Nearly a Kitchen Garden; a second plot at the door, and a bit of fence or hedge, would do it',
      );
    }
  }
  if (has(BuildingStatus.noWorkers)) out.push('Nobody works here yet');
  if (has(BuildingStatus.missingInput) && method) {
    const short = method.inputs.filter(([g, q]) => (rt.input[content.goodIndex.get(g) ?? -1] ?? 0) < q);
    const names = short.map(([g]) => goodName(g)).join(' and ') || 'inputs';
    const grain = short.some(([g]) => g === 'grain') && !anyGoldenWheat(state);
    out.push(
      grain
        ? `Waiting for ${names}: the first of it ripens in summer, so the ovens rest until then`
        : `Waiting for ${names}`,
    );
  }
  if (has(BuildingStatus.outputFull)) out.push(fullWords(state, b));
  if (method?.kind === 'fell' && b.stage === 'built' && def) {
    const within = `within ${atLevel(b, 'reach', method.range ?? 8)} tiles`;
    const thin = woodsThin(state, b, def);
    if (has(BuildingStatus.noTrees))
      out.push(
        thin ? `Too few trees ${within} to fell, and no ground to plant more` : `No mature trees ${within}`,
      );
    else if (seasonTerm(state, 'axes-hung-up'))
      out.push('The axes are hung up for the season: it plants, and fells nothing');
    else if (thin) out.push('Planting its woods back before it fells any more');
  }
  if (has(BuildingStatus.noFields)) out.push('No fields painted yet');
  if (has(BuildingStatus.fallow)) {
    out.push(
      seasonAt(state.tick).season === 3
        ? 'The fields lie ready: grain is sown from spring to early summer'
        : 'Grain is sown from spring to early summer and cut as soon as it ripens; until then the fields grow vegetables',
    );
  }
  if (has(BuildingStatus.noRoad)) out.push('No road at the door');
  if (has(BuildingStatus.noPorters)) out.push('Nobody carries goods yet: a storehouse needs porters');
  else if (farFromStores(state, b, def)) {
    out.push('Far from every storehouse: porters make the long walk, so deliveries come slowly');
  }
  if (has(BuildingStatus.upgrading) && rt.upgrade) {
    const to =
      content.buildingById.get(def?.upgradesTo?.def ?? '')?.name.toLowerCase() ?? 'something grander';
    const due = goodsText(rt.upgrade);
    out.push(due ? `Becoming a ${to}: waiting for ${due}` : `Becoming a ${to}`);
  }
  if (has(BuildingStatus.noCartRoad)) out.push('No lane or street at the door for the cart');
  if (has(BuildingStatus.eveningStreet)) out.push('On an evening street: no deliveries from 17:00 to 21:00');
  if (has(BuildingStatus.eveningWait)) out.push('Waiting at the edge of an evening street until 21:00');
  if (has(BuildingStatus.disrepair)) out.push(`In disrepair (${rt.condition}%)`);
  else if (rt.condition < WORN_CONDITION) out.push(`A little worn (${rt.condition}%)`);
  return out;
}

/** Sites served before this one: rushed sites first, then in the order they were placed. */
function sitesAhead(state: WorldState, b: Building): Building[] {
  const mine = b.rt!.construction!;
  return state.buildings.filter((s) => {
    const c = s.stage === 'construction' ? s.rt?.construction : null;
    if (!c || s.id === b.id) return false;
    if (c.priority !== mine.priority) return c.priority;
    return s.id < b.id;
  });
}

/** For each good a site waits on: does the town have it, do sites ahead want it, does anything make it. */
function materialAdvice(state: WorldState, b: Building): string[] {
  const c = b.rt!.construction!;
  const stock = townStock(state);
  const ahead = sitesAhead(state, b);
  const out: string[] = [];
  c.needs.forEach((need, g) => {
    if (need <= 0) return;
    const good = content.goods[g]!;
    const name = good.name.toLowerCase();
    const have = stock[g] ?? 0;
    const wanted = ahead.reduce((n, s) => n + (s.rt!.construction!.needs[g] ?? 0), 0);
    const how = makerHint(state, good.id, stock);
    if (have === 0 && !working(state, good.id)) {
      out.push(`The town has no ${name} and nothing is making any${how ? `: ${how}` : ''}`);
    } else if (have === 0) out.push(`The town is out of ${name}; more is on the way`);
    else if (have <= wanted)
      out.push(
        `Sites ahead in the queue take the town's ${have} ${name} first. Rush this one to put it at the front`,
      );
  });
  return out;
}

/** Defs that make a good, the plainest the players can place now first. */
function makersOf(state: WorldState, good: string): BuildingDef[] {
  return content.buildings
    .filter(
      (d) =>
        d.methods?.some((m) => m.outputs.some(([o]) => o === good)) &&
        (!d.modes || d.modes.includes(state.settings.mode)) &&
        (!d.grows || d.grows.handPlaced) &&
        meetsRequires(state, d.requires, d.id),
    )
    .sort((a, b) => Number(!!a.requires) - Number(!!b.requires) || costSize(a) - costSize(b));
}

function costSize(d: BuildingDef): number {
  return (d.cost?.goods ?? []).reduce((n, [, q]) => n + q, 0);
}

/** True when a built, staffed building (a business by its trade) makes the good. */
function working(state: WorldState, good: string): boolean {
  return state.buildings.some(
    (x) =>
      x.stage === 'built' &&
      x.rt &&
      x.rt.workers.length > 0 &&
      !!methodOf(x)?.outputs.some(([o]) => o === good),
  );
}

/** A trade that makes the good, as a hint: "a market garden may set up on Farmland". */
function tradeHint(good: string): string {
  const t = content.trades.find((x) => x.makes === good);
  if (!t) return '';
  const zone = content.zoneById.get(t.zone)?.name ?? t.zone;
  return `${aOrAn(t.name.toLowerCase())} may set up on ${zone} land`;
}

/** "a quarry makes stone", or a trade that may set up for it: one step down the chain. */
function makerHint(state: WorldState, good: string, stock: readonly number[]): string {
  const maker = makersOf(state, good)[0];
  if (!maker) return tradeHint(good);
  const inputs = maker.methods?.find((m) => m.outputs.some(([o]) => o === good))?.inputs ?? [];
  let text = `${aOrAn(maker.name.toLowerCase())} makes ${goodName(good)}`;
  if (inputs.length) text += ` from ${inputs.map(([i]) => goodName(i)).join(' and ')}`;
  for (const [i] of inputs) {
    const gi = content.goodIndex.get(i) ?? -1;
    if ((stock[gi] ?? 0) > 0 || working(state, i)) continue;
    const next = makersOf(state, i)[0];
    if (next) text += `, and ${aOrAn(next.name.toLowerCase())} brings ${goodName(i)}`;
  }
  return text;
}

function aOrAn(word: string): string {
  return /^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`;
}

/** Why no builder has come: night, the queue ahead, or nobody in the builder jobs. */
function builderAdvice(state: WorldState, b: Building): string {
  let builders = 0;
  for (const x of state.buildings) {
    if (x.stage === 'built' && x.rt && content.buildingById.get(x.def)?.jobs?.role === 'builder')
      builders += x.rt.workers.length;
  }
  if (builders === 0)
    return 'Waiting for a builder: nobody has taken the builder jobs yet (the town hall has them)';
  if (!isBuildTime(state.tick)) return 'Waiting for a builder: they work from 8:00 to 19:00';
  const ahead = sitesAhead(state, b).filter((s) => s.rt!.construction!.workDone < allowedWork(s.rt!)).length;
  const crew = `${builders} builder${builders === 1 ? '' : 's'}`;
  if (ahead === 0) return `Waiting for a builder to come by (the town has ${crew})`;
  return `Waiting for a builder: ${ahead} site${ahead === 1 ? ' is' : 's are'} ahead in the queue for the town's ${crew}. A builder's yard adds more, or rush this one`;
}

function goodName(id: string): string {
  return content.goodById.get(id)?.name.toLowerCase() ?? id;
}

/** "12 planks and 4 stone" from a per-good array; '' when empty. */
function goodsText(values: readonly number[]): string {
  const parts = goodPairs(values).map(([g, n]) => `${n} ${goodName(g)}`);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** Residents whose home lies within a coverage radius of the building (straight line). */
function residentsWithin(state: WorldState, b: Building, radius: number): number {
  let n = 0;
  for (const h of state.households) {
    const home = findById(state.buildings, h.homeId);
    if (!home) continue;
    const dx = home.x - b.x;
    const dz = home.z - b.z;
    if (dx * dx + dz * dz <= radius * radius) n += h.members.length;
  }
  return n;
}

export function buildingDetail(state: WorldState, id: EntityId): BuildingDetail | null {
  const b = findById(state.buildings, id);
  if (!b) return null;
  const def = content.buildingById.get(b.def);
  const rt = b.rt;
  const detail: BuildingDetail = {
    b: buildingView(b),
    workers: (rt?.workers ?? []).map((w) => {
      const r = findById(state.residents, w);
      // Porters and builders out on a task for their workplace count as at work.
      const present = !!r && (r.inside === b.id || (r.activity.kind === 'task' && r.jobId === b.id));
      return { id: w, name: nameOf(state, w), present };
    }),
    status: statusLines(state, b, def),
  };
  const method = methodOf(b);
  if (method) detail.method = { name: method.name, hours: method.hours };
  const h = state.households.find((x) => x.homeId === b.id);
  if (h) {
    detail.household = {
      id: h.id,
      family: h.family,
      members: h.members.map((m) => ({ id: m, name: nameOf(state, m) })),
    };
  }
  const cover = def?.coverage?.find((c) => c.kind === 'water' || c.kind === 'food');
  if (cover && b.stage === 'built') {
    const residents = residentsWithin(state, b, cover.radius);
    detail.served = { residents, capacity: cover.capacity ?? residents };
  }
  // The school, tavern and herbalist count the residents they cover.
  const service = def?.coverage?.find(
    (c) => c.kind === 'social' || c.kind === 'health' || c.kind === 'education',
  );
  if (service && b.stage === 'built') {
    const kind = service.kind as ServiceKind;
    detail.served = { residents: servedBy(state, b, kind), capacity: service.capacity ?? 0 };
  }
  if (def && rt && b.stage === 'built') {
    const rates = dailyRates(state, b, def);
    if (rates && (rates.inputs.length > 0 || rates.outputs.length > 0)) detail.rates = rates;
    const made = goodPairs(rt.producedToday);
    if (method) detail.producedToday = made;
  }
  if (def && rt) addVillageDetail(state, b, def, detail);
  // Masters, the lamplighter and a home's candle.
  Object.assign(detail, buildingMastery(state, b), buildingSupplies(state, b));
  // A building on the floodplain, what keeps a flood off it.
  Object.assign(detail, bankDetail(state, b));
  // The mark a trouble left on it, and its anniversary's standing.
  Object.assign(detail, buildingMarkDetail(state, b));
  // A steam mill's coal, smoke and mill; a mill's engine.
  Object.assign(detail, steamDetail(state, b));
  return detail;
}

/**
 * The trades to pin (its zone's trades its site allows), the reach of a specialized
 * building, the lot, the tier and an upgrade, and profit per work day: output
 * at market price minus wages, upkeep and inputs at market price (systems/market/profit.ts).
 */
function addVillageDetail(state: WorldState, b: Building, def: BuildingDef, detail: BuildingDetail): void {
  const rt = b.rt!;
  const trade = b.trade ? content.tradeById.get(b.trade) : undefined;
  const lot = b.lot ? findById(state.lots, b.lot) : undefined;
  if (trade) {
    // Its zone's trades the valley allows whose site wants its lot meets (its own always).
    detail.trades = tradesOf(state, trade.zone)
      .filter((t) => t.building === trade.building)
      .filter((t) => t.id === trade.id || !lot || siteFits(state, lot, t, b.id))
      .map((t) => ({ id: t.id, name: t.name }));
    if (b.pinned) detail.pinned = true;
  }
  // A specialized building's reach, who it serves and how many it may (at its level).
  if (def.specialized && def.reach) {
    detail.reach = { tiles: specializedReach(b), served: served(state, b), capacity: capacityOf(state, b) };
  }
  // A specialized building's climb (the level line).
  if (def.levels && b.stage === 'built') {
    const climb = specializedClimb(state, b);
    if (climb) detail.climb = climb;
  }
  if (lot) detail.lot = lotView(lot, state);
  if (rt.tier) detail.tier = rt.tier;
  if (rt.upgrade && def.upgradesTo)
    detail.upgrade = { to: def.upgradesTo.def, waiting: goodPairs(rt.upgrade) };
  // Modules fitted, and one under way with what it still waits for.
  if (rt.modules?.length) detail.modules = rt.modules.map(([s, m]) => [s, m]);
  if (rt.moduleNext && rt.moduleWork)
    detail.moduleWork = {
      slot: rt.moduleNext[0],
      module: rt.moduleNext[1],
      waiting: goodPairs(rt.moduleWork),
    };
  const profit = buildingProfit(state, b, def);
  if (profit) detail.profit = profit;
}

/** Most recent notable entries the letter lists; older ones are counted in `more`. */
export const AWAY_ENTRIES = 12;

function phrase(list: readonly string[], key: number): string {
  return list[((key % list.length) + list.length) % list.length] ?? '';
}

/** "one household moved in" or "3 households moved in", from a [singular, plural] pair. */
function counted(pair: readonly string[], n: number): string {
  return n === 1 ? pair[0]! : fillText(pair[1]!, [['n', numberWord(n)]]);
}

function numberWord(n: number): string {
  return chroniclePhrases.numbers[n] ?? String(n);
}

function listJoin(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * The while-you-were-away letter (docs/spec/16-coop.md): the notable Chronicle entries since the
 * seat last left (newest AWAY_ENTRIES), stat changes, notes left by others, and an opening that
 * sums it up in a few warm lines. Pure: phrase choices are keyed on the seat and the day count.
 */
export function awayLetter(state: WorldState, seat: SeatId): AwayLetter | null {
  const s = state.seats.find((x) => x.seat === seat);
  if (!s) return null;
  const since = s.seen?.tick ?? s.lastSeenTick;
  const seen = s.seen;
  const days = Math.floor((state.tick - since) / TICKS_PER_DAY);
  const notable = state.chronicle.filter(
    (c) => c.tick > since && content.chronicleByKind.get(c.kind)?.notable,
  );
  const entries = notable.slice(-AWAY_ENTRIES).map(chronicleView);

  const P = chroniclePhrases;
  const key = seat + days;
  const count = (kind: string) => notable.filter((c) => c.kind === kind).length;
  const news: string[] = [];
  const arrived = count('household-arrived');
  const left = count('household-left');
  const patterns = seen ? state.hearth.discovered.length - seen.patterns : count('pattern-discovered');
  const wishes = seen ? state.stats.wishesGranted - seen.wishesGranted : 0;
  const plaques = count('achievement');
  if (arrived > 0) news.push(counted(P.awayArrived, arrived));
  if (left > 0) news.push(counted(P.awayLeft, left));
  if (patterns > 0) news.push(counted(P.awayPatterns, patterns));
  if (wishes > 0) news.push(counted(P.awayWishes, wishes));
  if (plaques > 0) news.push(counted(P.awayAchievements, plaques));
  const lines = [fillText(phrase(P.awayGreeting, key), [['seat', s.name]])];
  const dayText = days === 1 ? 'a day' : `${numberWord(days)} days`;
  let second = fillText(phrase(P.awayDays, key), [['days', dayText]]);
  second = second.charAt(0).toUpperCase() + second.slice(1);
  second +=
    ' ' +
    (news.length ? fillText(phrase(P.awayNews, key), [['news', listJoin(news)]]) : phrase(P.awayQuiet, key));
  const partner = state.seats.find((x) => x.seat !== seat && state.time.connected.includes(x.seat));
  if (partner) second += ' ' + fillText(phrase(P.awayPartner, key), [['partner', partner.name]]);
  lines.push(second);

  return {
    seat,
    since,
    days,
    entries,
    stats: seen
      ? [
          ['Residents', seen.population, state.residents.length],
          ['Coins', Math.floor(seen.treasury / 100), Math.floor(state.economy.treasury / 100)],
          ['Patterns', seen.patterns, state.hearth.discovered.length],
          ['Wishes granted', seen.wishesGranted, state.stats.wishesGranted],
        ]
      : [],
    notes: state.notes.filter((n) => n.tick > since && n.by !== seat).map(noteView),
    opening: lines.join('\n'),
    more: notable.length - entries.length,
  };
}

/** True when any painted field tile stands golden, ready for the sickle. */
function anyGoldenWheat(state: WorldState): boolean {
  const m = state.map;
  for (let i = 0; i < m.crop.length; i++) if (m.fieldOwner[i] && m.crop[i]! >= HARVEST_MIN) return true;
  return false;
}
