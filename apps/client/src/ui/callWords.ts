// P12G: a place calls a trade, in words (docs/build/cycle-p12-one-valley.md, P12G, "Clear to the
// player" 3). Before: a free lot near a calling place, and the place's card, say "Calls: a cider
// maker" (the sim's DemandView.calls, so a place never calls what the town has no use for). After: the
// business's card says "By the Orchard Path, which suits it.", read from state while the lot is still
// in reach of the site, so the line goes when the place does. Pure functions of the Mirror.
import { content } from '@qoti/content';
import { aTrade, MAP_SIZE, patternsCalling, siteNearLot, type EntityId, type TradeCallView } from '@qoti/sim';
import type { Mirror } from '../state/mirror';

/** "a cider maker", "a cider maker and an orchard". */
function tradesText(trades: readonly string[]): string {
  const words = trades.map((id) => aTrade(content.tradeById.get(id)?.name ?? id));
  if (words.length < 2) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The trades called, each once, in the calls' order. */
function tradesOf(calls: readonly TradeCallView[]): string[] {
  const out: string[] = [];
  for (const c of calls) if (!out.includes(c.trade)) out.push(c.trade);
  return out;
}

/** The calls standing tonight (none outside standard valleys, or before the first growth pass). */
export function standingCalls(m: Pick<Mirror, 'demand'>): readonly TradeCallView[] {
  return m.demand.value?.calls ?? [];
}

/** The calls a place makes (its place id), in the sim's order. */
export function placeCalls(m: Pick<Mirror, 'demand'>, place: string): TradeCallView[] {
  return standingCalls(m).filter((c) => c.place === place);
}

/** The calls that name a free lot, in the sim's order. */
export function lotCalls(m: Pick<Mirror, 'demand'>, lot: EntityId): TradeCallView[] {
  return standingCalls(m).filter((c) => c.lots.includes(lot));
}

/** "Calls: a cider maker." for a lot's peek or a place's card; null when nothing is called. */
export function callsLine(calls: readonly TradeCallView[]): string | null {
  const trades = tradesOf(calls);
  return trades.length > 0 ? `Calls: ${tradesText(trades)}.` : null;
}

/**
 * The place's card: what it calls, and where. "Calls: a cider maker." then "The free lot beside it
 * leans that way." (the trade's score is a quarter more there), or, with no lot free that suits it,
 * "Zone Workshops beside it.".
 */
export function placeCallLines(m: Pick<Mirror, 'demand'>, place: string): string[] {
  const calls = placeCalls(m, place);
  const head = callsLine(calls);
  if (!head) return [];
  const zones: string[] = [];
  let free = false;
  for (const c of calls) {
    if (c.lots.length > 0) free = true;
    const zone = content.zoneById.get(content.tradeById.get(c.trade)?.zone ?? '')?.name;
    if (zone && !zones.includes(zone)) zones.push(zone);
  }
  if (free) return [head, 'The free lot beside it leans that way.'];
  return [head, `Zone ${zones.join(' or ')} beside it.`];
}

/** A pattern's name as the town says it ("the Orchard Path"). */
export function patternName(pattern: string): string {
  return `the ${content.patternById.get(pattern)?.name ?? pattern}`;
}

/**
 * The pattern a business stands by that calls its trade, read from the Mirror's sites (the sim's
 * calledSiteOf): its lot within PLACE_CALL_TILES of a site whose pattern pairs with its good.
 */
export function calledBy(
  m: Pick<Mirror, 'buildings' | 'lots' | 'patterns'>,
  building: EntityId,
): string | null {
  const b = m.buildings.get(building);
  const lot = b?.lot ? m.lots.get(b.lot) : undefined;
  if (!b?.trade || !lot) return null;
  for (const pattern of patternsCalling(b.trade)) {
    const view = m.patterns.get(pattern);
    for (const site of view?.sites ?? [])
      if (siteNearLot({ anchor: site.z * MAP_SIZE + site.x, tiles: site.tiles }, lot)) return pattern;
  }
  return null;
}

/** "By the Orchard Path, which suits it." for a business's card, or null. */
export function calledByLine(
  m: Pick<Mirror, 'buildings' | 'lots' | 'patterns'>,
  building: EntityId,
): string | null {
  const pattern = calledBy(m, building);
  return pattern ? `By ${patternName(pattern)}, which suits it.` : null;
}
