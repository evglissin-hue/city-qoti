// The three contract fields the sim's trade work adds to its views: `AgreementView.winter`,
// `TradeGoodView.contract` and `TradePageView.contracts`. They are read here, through one cast each,
// until the hub's views carry them; then these become direct reads and this file goes.
import type { AgreementView, TradeGoodView, TradePageView } from '@qoti/sim';

/** A contract under way as the trade page lists it (the sim's `TradeContractView`). */
export interface TradeContractRow {
  id: number;
  neighborName: string;
  /** A content good id. */
  good: string;
  amount: number;
  delivered: number;
  left: number;
  price: number;
  fee: number;
  deadline: number;
  holds: number;
  winter: boolean;
}

/** The deadline falls in winter, when snow may shut the pass. */
export function contractWinter(a: AgreementView): boolean {
  return (a as AgreementView & { winter?: boolean }).winter === true;
}

/** Units of this good still owed on contracts taken on (0 with none). */
export function contractOwed(row: TradeGoodView): number {
  return (row as TradeGoodView & { contract?: number }).contract ?? 0;
}

/** The contracts under way, oldest first (none when the page does not carry them). */
export function pageContracts(page: TradePageView): TradeContractRow[] {
  return (page as TradePageView & { contracts?: TradeContractRow[] }).contracts ?? [];
}

/** The neighbors a good's owed units go to, from the page's contract list. */
export function owedTo(page: TradePageView, good: string): string[] {
  const names: string[] = [];
  for (const c of pageContracts(page))
    if (c.good === good && !names.includes(c.neighborName)) names.push(c.neighborName);
  return names;
}
