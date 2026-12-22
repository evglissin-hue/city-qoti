// A place calls a trade (docs/build/cycle-p12-one-valley.md, P12G). A pattern site a Town
// Book specialty pairs with a good a trade or its master makes calls that trade to the free lots near
// it (the trade score's `place` term, ./trades). What the players see of it, all read from saved
// state: the calls before (`tradeCalls`, the Zones overlay's glyph, a lot's peek, a place's card),
// and after (`calledSiteOf`, the business's card; the Chronicle's and the evening edition's line,
// written once when the business opens).
import { content, type TradeDef } from '@qoti/content';
import { TRADE_CALLED_KIND, Zone } from '../../constants';
import type { Building, EntityId, PatternSite, TickCtx, TradeCallView, WorldState } from '../../contracts';
import { findById } from '../../state/entities';
import { sitePlaceId } from '../../state/evenings';
import { isStandard } from '../../state/hamlet';
import { hasInnovation, rankAtLeast } from '../../state/village';
import { chronicle } from '../chronicle/api';
import { listJoin } from '../chronicle/text';
import { policyAllows } from '../districts/api';
import { SiteCache, siteMeets } from './site';
import {
  callingSiteNear,
  callingSites,
  NEED_FULL,
  needOf,
  siteNearLot,
  supplyOf,
  townNeeds,
  tradeGoods,
} from './trades';

/** "a cider maker", "an orchard", "a row of hives": a trade as one of it, for sentences. */
export function aTrade(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('s') && !lower.endsWith('ss')) return `a row of ${lower}`;
  return /^[aeiou]/.test(lower) ? `an ${lower}` : `a ${lower}`;
}

/** The last word of a pattern's name, for "the path asked for one" ("Promenade by the Water": promenade). */
export function patternNoun(name: string): string {
  const head = name.split(' by ')[0]!.trim();
  const words = head.split(' ');
  return words[words.length - 1]!.toLowerCase();
}

/** True when the valley allows the trade to grow now (its rank and innovation). */
function allowed(state: WorldState, t: TradeDef): boolean {
  if (t.requires?.rank && !rankAtLeast(state, t.requires.rank)) return false;
  return !t.requires?.innovation || hasInnovation(state, t.requires.innovation);
}

/** The good of the trade's the specialty pairs the pattern with (its own first), or the trade's own. */
function pairedGood(t: TradeDef, pattern: string): string {
  const goods = tradeGoods(t);
  for (const g of goods)
    if (content.specialties.some((sp) => sp.pattern === pattern && sp.good === g)) return g;
  return goods[0] ?? '';
}

/**
 * The calls standing tonight: each pattern site that calls a trade the town needs (need x supply above
 * zero, the score's own first two terms), with the free lots of the trade's zone near it whose ground
 * suits the trade. Sorted by place, then trade in content order. Empty outside standard valleys, and
 * cheap while no site calls anything (the needs are read only when one does).
 */
export function tradeCalls(state: WorldState): TradeCallView[] {
  if (!isStandard(state) || state.hearth.sites.length === 0) return [];
  const callers: [TradeDef, PatternSite[]][] = [];
  for (const t of content.trades) {
    if (!allowed(state, t)) continue;
    const sites = callingSites(state, t);
    if (sites.length > 0) callers.push([t, sites]);
  }
  if (callers.length === 0) return [];
  const needs = townNeeds(state);
  let cache: SiteCache | null = null;
  const out: TradeCallView[] = [];
  for (const [t, sites] of callers) {
    if (Math.floor((needOf(state, t, needs).need * supplyOf(state, t, needs)) / NEED_FULL) <= 0) continue;
    const zone = content.zoneById.get(t.zone)?.layerValue ?? Zone.none;
    for (const site of sites) {
      const lots: EntityId[] = [];
      for (const lot of state.lots) {
        if (lot.zone !== zone || lot.kind === 'garden' || lot.buildingId || !siteNearLot(site, lot)) continue;
        // A lot whose district refuses the trade (a garden quarter's Workshops lot) is not on offer.
        if (!policyAllows(state, lot, t.id)) continue;
        cache ??= new SiteCache(state);
        if (siteMeets(cache, lot, t)) lots.push(lot.id);
      }
      out.push({
        place: sitePlaceId(site.pattern, site.anchor),
        pattern: site.pattern,
        anchor: site.anchor,
        trade: t.id,
        good: pairedGood(t, site.pattern),
        lots: lots.sort((a, b) => a - b),
      });
    }
  }
  const order = new Map(content.trades.map((t, i) => [t.id, i]));
  return out.sort(
    (a, b) =>
      (a.place < b.place ? -1 : a.place > b.place ? 1 : 0) ||
      (order.get(a.trade) ?? 0) - (order.get(b.trade) ?? 0),
  );
}

/** The pattern site a business stands by that calls its trade (its lot within reach of one), if any. */
export function calledSiteOf(state: WorldState, b: Building): PatternSite | undefined {
  const t = b.trade ? content.tradeById.get(b.trade) : undefined;
  const lot = b.lot ? findById(state.lots, b.lot) : undefined;
  if (!t || !lot) return undefined;
  return callingSiteNear(callingSites(state, t), lot);
}

/**
 * A business opened by a site that called its trade: the Chronicle says so, crediting the seats that
 * laid the site, and the evening edition reads it from there (view/evening.ts). Called once, when the
 * business's building is finished.
 */
export function announceCalled(state: WorldState, ctx: TickCtx, b: Building): void {
  if (!isStandard(state)) return;
  const site = calledSiteOf(state, b);
  const t = b.trade ? content.tradeById.get(b.trade) : undefined;
  if (!site || !t) return;
  const name = content.patternById.get(site.pattern)?.name ?? site.pattern;
  const seats = [...site.seats].sort((a, c) => a - c);
  const names = seats.map((s) => state.seats.find((x) => x.seat === s)?.name ?? '').filter((n) => n);
  const path = names.length > 0 ? `${listJoin(names)}'s ${name}` : `the ${name}`;
  const trade = aTrade(t.name);
  let before = 0;
  for (const e of state.chronicle) if (e.kind === TRADE_CALLED_KIND) before++;
  chronicle(state, ctx, TRADE_CALLED_KIND, {
    text: [
      ['business', trade],
      ['trade', trade],
      ['path', path],
      ['noun', patternNoun(name)],
    ],
    refs: [b.id],
    seats: names.length > 0 ? seats : [],
    variant: before,
  });
}
