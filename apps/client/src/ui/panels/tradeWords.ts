// The trade page's words (docs/spec/13-ledger.md, The trade page). The numbers sit in rows, one good a
// row: what moved at the last visit and what it fetched. A family's rule on the cart is said once,
// above its goods, and the reasons goods stay home once each. What is left to say, how the cart did
// and what would help, is the steward's note, in the steward's own voice. No line names a partner.
import { content } from '@qoti/content';
import {
  PENNIES_PER_COIN,
  type BalanceLine,
  type GoodFamily,
  type TradeGoodView,
  type TradePageView,
} from '@qoti/sim';
import { coins, goodName } from '../format';
import { countWord } from '../turnOutWords';
import { FAMILY_WORD } from '../village';

/** When the last visit was, as the sentences say it. */
export type VisitWhen = 'today' | 'yesterday';

/** What a row's words read besides the row itself: its family's terms and the page. */
export interface TradeWordsCtx {
  /** The carrier's terms by family (the Balances view's lines). */
  lines: readonly BalanceLine[];
  page: TradePageView;
  when: VisitWhen;
  /** Snow shut the pass at the last visit, or the town did, by choice. */
  passClosed: boolean;
  passBarred?: true;
}

const lower = (id: string) => goodName(id).toLowerCase();

function cap(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** "3 days", "a day": days of cover as the steward says them. */
export function daysText(n: number): string {
  if (n === 1) return 'a day';
  return `${n < 20 ? countWord(n) : String(n)} days`;
}

/** "cider", "cider and cloth", "cider, cloth and candles". */
export function goodsList(ids: readonly string[]): string {
  const names = ids.map(lower);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** A good's family (the rule a row reads is its family's). */
export function familyOf(good: string): GoodFamily {
  return content.goodById.get(good)!.family;
}

/** The business or building that makes a good here, by name ("baker", "grain farm"), or null. */
function makerName(good: string): string | null {
  const trade = content.trades.find((t) => t.makes === good);
  if (trade) return trade.name.toLowerCase();
  for (const def of content.buildingById.values()) {
    if (def.specialized && def.methods?.some((m) => m.outputs.some(([g]) => g === good)))
      return def.name.toLowerCase();
  }
  return null;
}

function aName(name: string): string {
  if (name.endsWith('s')) return cap(name);
  return `${/^[aeiou]/.test(name) ? 'An' : 'A'} ${name}`;
}

/** What a bought good's row adds: made here, who would make it and what that would save, or nobody. */
export function buyNote(row: TradeGoodView): string {
  if (row.made) return 'made here, not enough';
  const maker = makerName(row.good);
  if (maker && row.boughtPennies >= PENNIES_PER_COIN)
    return `${aName(maker).toLowerCase()} here would save ${coins(row.boughtPennies)} a day`;
  return 'nobody makes it here';
}

/** A family's rule for what goes on the cart, said once above its goods: "keeps six days, sells the rest". */
export function sellRule(ctx: TradeWordsCtx, family: GoodFamily): string {
  const line = ctx.lines.find((l) => l.family === family);
  if (!line) return 'sells all it can spare';
  if (line.family === 'materials') {
    return line.reserve > 0
      ? `keeps twice what sites need and ${line.reserve} more, sells the rest`
      : 'keeps twice what sites need, sells the rest';
  }
  const days = Math.max(2 * line.reserve, line.mark ?? 0);
  return days > 0 ? `keeps ${daysText(days)}, sells the rest` : 'sells all it can spare';
}

/** A family's rule for what the carrier brings, said once above its goods: "buys up to three days". */
export function buyRule(ctx: TradeWordsCtx, family: GoodFamily): string {
  const line = ctx.lines.find((l) => l.family === family);
  if (line?.rule === 'always') {
    return line.family === 'materials'
      ? `buys what sites need${line.reserve > 0 ? ` and ${line.reserve} more` : ''}`
      : `buys up to ${daysText(Math.max(line.reserve, line.mark ?? 0))}`;
  }
  if (line?.rule === 'essentials') return 'buys only what the town would otherwise go without';
  return 'buys when the town would go without';
}

/** Units more to ship for a standing, at the row's factor. */
function toGo(row: TradeGoodView, at: number): number {
  return Math.max(1, Math.ceil((at - row.standing) / Math.max(1, row.factor)));
}

/**
 * What an on-sale row adds under its name: what is waiting for the cart, and how far the good is from
 * being asked for, or known for, by name. Empty when there is nothing worth a word.
 */
export function sellNote(row: TradeGoodView, ctx: TradeWordsCtx): string {
  const parts: string[] = [];
  if (row.over > 0) parts.push(`${row.over} waiting for room`);
  else if (row.sold === 0 && ctx.passClosed) parts.push('waiting on the pass');
  else if (row.sold === 0 && row.stock === 0) parts.push('none in store');
  if (!row.known) {
    if (row.asked) parts.push(`${toGo(row, ctx.page.knownAt)} more to be known for it`);
    else if (row.shipped > 0) parts.push(`${toGo(row, ctx.page.askedAt)} more to be asked for by name`);
  }
  return parts.join(' · ');
}

/** Why a shipped unit of this good counts for more, as the hint on its mark, or null for a plain good. */
export function factorTitle(row: TradeGoodView): string | null {
  if (row.factor >= 4) return "Counts four times with the neighbors: a master's good the valley leans to.";
  if (row.lean) return 'Counts double with the neighbors: the valley leans to it.';
  if (row.master) return "Counts double with the neighbors: a master's good.";
  return null;
}

/** The reasons goods stay home, each said once with its goods: "Selling Materials is off: timber and stone." */
export function keptLines(ctx: TradeWordsCtx): { key: string; text: string; goods: string[] }[] {
  const groups = new Map<string, { text: string; goods: string[] }>();
  for (const row of ctx.page.goods) {
    if (row.list !== 'keep') continue;
    const fam = FAMILY_WORD[familyOf(row.good)];
    let key: string;
    let text: string;
    switch (row.kept) {
      case 'switch':
        key = `switch:${fam}`;
        text = `Selling ${fam} is off`;
        break;
      case 'never':
        key = `never:${fam}`;
        text = `The carrier's rule for ${fam} is Never`;
        break;
      case 'input':
        key = 'input';
        text = "For the town's own makers, never the cart";
        break;
      default:
        key = 'nobody';
        text = 'No neighbor buys';
    }
    const g = groups.get(key) ?? { text, goods: [] };
    g.goods.push(row.good);
    groups.set(key, g);
  }
  return [...groups].map(([key, g]) => ({ key, text: `${g.text}: ${goodsList(g.goods)}.`, goods: g.goods }));
}

/** Why a row cannot be put first, as the toggle's hint. */
export function refusalText(row: TradeGoodView, page: TradePageView): string | null {
  switch (row.refusal) {
    case 'hamlet':
      return 'A Hamlet has no say in what goes first. Village rank does.';
    case 'notSold':
      return 'The carrier does not sell it, so it cannot go first.';
    case 'full':
      return `${cap(countWord(page.firstLimit))} goods go first at this rank. Take one off to put this one on.`;
    default:
      return null;
  }
}

/** The head's figures: what went out of the room it had, the buyer's cart, and what goes first. */
export function headFacts(ctx: TradeWordsCtx): [label: string, value: string][] {
  const page = ctx.page;
  const facts: [string, string][] = [];
  const shippedEver = page.goods.reduce((a, g) => a + g.shipped, 0);
  if (page.out > 0 || shippedEver > 0) {
    facts.push([page.boat ? 'Cart and boat' : 'Cart', `${page.out} of ${page.room} out`]);
  }
  if (page.buyer && page.goods.some((g) => g.known))
    facts.push(["Buyer's cart", `${page.buyer.units} a day`]);
  if (page.firstLimit > 0) {
    const first = page.goods.filter((g) => g.first >= 0).sort((a, b) => a.first - b.first);
    facts.push(['Put first', first.length > 0 ? goodsList(first.map((g) => g.good)) : 'nothing yet']);
  }
  return facts;
}

/**
 * The steward's note: how the cart did at the last visit and what would help, in the steward's own
 * voice (the page's lists say "we"; the steward says "I" only for the steward's own choices).
 */
export function stewardNote(ctx: TradeWordsCtx): string[] {
  const page = ctx.page;
  const lines: string[] = [];
  const shippedEver = page.goods.reduce((a, g) => a + g.shipped, 0);
  const selling = page.goods.filter((g) => g.list === 'sell');
  if (page.out === 0 && shippedEver === 0) {
    if (page.post)
      lines.push('Nothing has left the valley yet. The cart will go out as full as we can fill it.');
    else if (page.rank === 'hamlet')
      lines.push(
        'Nothing leaves the valley yet. The peddler takes what we can spare; a Trading Post, once we are a Village, takes a good deal more.',
      );
    else
      lines.push('Nothing leaves the valley yet. A Trading Post by the valley road is where trade starts.');
  } else if (ctx.passClosed) {
    lines.push(
      ctx.passBarred
        ? 'The bar is across the pass. Nothing goes out and nothing comes in till spring, which was the idea.'
        : 'Snow has shut the pass. Nothing went out and nothing came in, which at least keeps the books tidy.',
    );
  } else {
    const stayed = selling.filter((g) => g.over > 0).sort((a, b) => b.over - a.over);
    if (page.out >= page.room && stayed.length > 0) {
      const first = stayed[0]!;
      const more =
        stayed.length > 1 ? `, and ${stayed.length === 2 ? lower(stayed[1]!.good) : 'more'} besides` : '';
      let remedy = '';
      if (page.nextCart > 0) remedy = ` Another cart would carry ${page.nextCart} more.`;
      else if (!page.post) remedy = ' A Trading Post would carry more.';
      else if (page.firstLimit > 0) remedy = ' When it is this tight, what goes first is up to you.';
      lines.push(
        `The cart went out full, and ${first.over} ${lower(first.good)} stayed behind${more}.${remedy}`,
      );
    } else if (page.out >= page.room) {
      lines.push('The cart went out full, which is how I like it.');
    } else {
      lines.push('Room to spare on the cart. Whatever we make more of, it will carry.');
    }
  }
  const known = page.goods.filter((g) => g.known).map((g) => g.good);
  const buyer = page.buyer;
  if (buyer && known.length > 0) {
    lines.push(
      buyer.lively && buyer.place
        ? `The buyer's cart comes for our ${goodsList(known)}, outside the cart's room. Last evening drew ${buyer.folk} to ${buyer.place}, by the Trading Post, and buyers notice a lively place.`
        : `The buyer's cart comes for our ${goodsList(known)}, outside the cart's room. A lively place by the Trading Post would bring it back for ${buyer.livelyUnits} a day.`,
    );
  } else if (known.length > 0 && !page.post) {
    lines.push(
      `We are known for our ${goodsList(known)}. A Trading Post would bring a buyer's cart for them.`,
    );
  }
  if (page.leanGoods.length > 0) {
    lines.push(
      `The valley leans to ${goodsList(page.leanGoods)}, so each one shipped counts double with the neighbors.`,
    );
    for (const hint of page.masterHints) {
      const from = hint.from ? ` from our ${lower(hint.from)}` : '';
      lines.push(
        `${aName(hint.title)} would make ${lower(hint.good)}${from}, and that counts four times. Masters come from folk with four hearts, and the evenings are where hearts are won.`,
      );
    }
  }
  if (page.firstLimit > 0 && !page.goods.some((g) => g.first >= 0)) {
    lines.push(
      `Up to ${countWord(page.firstLimit)} goods can go first when the cart runs short. Otherwise I pick, and I am partial to whatever pays.`,
    );
  }
  return lines;
}
