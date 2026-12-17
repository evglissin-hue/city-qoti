// P12I: the steward's words on the trade page (docs/build/cycle-p12-one-valley.md, The trade page).
// One sentence a row for what the carrier does with a good, one for its standing, and the head's
// lines for the cart, the buyer's cart, the lean and put first. Numbers live in the sentences, never
// a bare grid; a number that starts a sentence is spelled out up to twenty. No line names a partner.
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
  /** Snow shut the pass at the last visit. */
  passClosed: boolean;
}

const lower = (id: string) => goodName(id).toLowerCase();

function cap(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/** A number that starts a sentence: "Twelve", "140". */
export function leadNumber(n: number): string {
  return n <= 20 && n >= 0 ? cap(countWord(n)) : String(n);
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

function familyOf(good: string): GoodFamily {
  return content.goodById.get(good)!.family;
}

function lineOf(ctx: TradeWordsCtx, good: string): BalanceLine | undefined {
  const f = familyOf(good);
  return ctx.lines.find((l) => l.family === f);
}

/** What a family keeps back from the cart, as "six days of Treats" (twice the reserve, or the mark). */
function keepText(line: BalanceLine): string | null {
  const fam = FAMILY_WORD[line.family];
  if (line.family === 'materials') {
    return line.reserve > 0
      ? `twice what sites need and ${line.reserve} more of ${fam}`
      : `twice what sites need of ${fam}`;
  }
  const days = Math.max(2 * line.reserve, line.mark ?? 0);
  return days > 0 ? `${daysText(days)} of ${fam}` : null;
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

/** A bought good's last words: made here, or who would make it and what that would save. */
function madeText(row: TradeGoodView): string {
  if (row.made) return ' Made here too, just not enough.';
  const maker = makerName(row.good);
  if (maker && row.boughtPennies >= PENNIES_PER_COIN)
    return ` ${aName(maker)} here would save about ${coins(row.boughtPennies)} a day.`;
  return ' Nobody makes it here yet.';
}

/** The first sentence of a row: what the carrier does with the good, and what it did at the last visit. */
export function rowSentence(row: TradeGoodView, ctx: TradeWordsCtx): string {
  const name = goodName(row.good);
  const line = lineOf(ctx, row.good);
  const fam = FAMILY_WORD[familyOf(row.good)];
  const when = ctx.when;
  if (row.list === 'keep') {
    switch (row.kept) {
      case 'switch':
        return `${name}: kept. Selling ${fam} is off.`;
      case 'never':
        return `${name}: kept. The carrier's rule for ${fam} is Never.`;
      case 'input':
        return `${name}: kept for the town's own makers. It never goes on the cart.`;
      default:
        return `${name}: kept. No neighbor buys ${lower(row.good)}.`;
    }
  }
  if (row.list === 'buy') {
    let rule = 'buying it when the town would go without';
    if (line?.rule === 'always') {
      rule =
        line.family === 'materials'
          ? `buying what sites need${line.reserve > 0 ? ` and ${line.reserve} more` : ''}`
          : `buying up to ${daysText(Math.max(line.reserve, line.mark ?? 0))} of ${fam}`;
    } else if (line?.rule === 'essentials') {
      rule = 'buying only what the town would otherwise go without';
    }
    const came =
      row.bought > 0
        ? `${leadNumber(row.bought)} came ${when} for ${coins(row.boughtPennies)}.`
        : `None came ${when}.`;
    return `${name}: ${rule}. ${came}${madeText(row)}`;
  }
  // On sale.
  const keep = line ? keepText(line) : null;
  const rule = keep ? `selling what is over ${keep}` : 'selling all it can spare';
  let today: string;
  if (row.sold > 0) {
    today = `${leadNumber(row.sold)} went ${when} for ${coins(row.soldPennies)}.`;
    if (row.over > 0) today += ` ${leadNumber(row.over)} stayed behind.`;
  } else if (ctx.passClosed) {
    today = 'Snow has shut the pass, so it waits.';
  } else if (row.over > 0) {
    today = `${leadNumber(row.over)} stayed behind for want of room.`;
  } else if (row.stock > 0) {
    today = 'Nothing over yet.';
  } else {
    today = 'None in store.';
  }
  return `${name}: ${rule}. ${today}`;
}

/** How a unit shipped counts, as a clause: ", counted double for the valley's lean". */
function factorText(row: TradeGoodView): string {
  if (row.factor >= 4) return ", counted four times: a master's good the valley leans to";
  if (row.lean) return ", counted double for the valley's lean";
  if (row.master) return ", counted double as a master's good";
  return '';
}

/** Units more to ship for a standing, at the row's factor. */
function toGo(row: TradeGoodView, at: number): number {
  return Math.max(1, Math.ceil((at - row.standing) / Math.max(1, row.factor)));
}

/** The second sentence of a row: its standing in words. Null for a good never shipped. */
export function standingSentence(row: TradeGoodView, ctx: TradeWordsCtx): string | null {
  const page = ctx.page;
  if (row.shipped <= 0 && !row.asked) return null;
  const head = `${leadNumber(row.shipped)} shipped${factorText(row)}`;
  if (row.known) {
    const buyer = page.buyer;
    let tail: string;
    if (!page.post) tail = "A Trading Post would bring a buyer's cart for it.";
    else if (buyer && buyer.lively && buyer.place)
      tail = `The buyer's cart takes ${buyer.units} a day: last evening drew ${buyer.folk} to ${buyer.place}, by the Trading Post.`;
    else if (buyer)
      tail = `The buyer's cart takes ${buyer.units} a day. A lively place by the Trading Post would make it ${buyer.livelyUnits}.`;
    else tail = '';
    return `${head}, and the town is known for it.${tail ? ` ${tail}` : ''}`;
  }
  if (row.asked) {
    const known = page.goods.filter((g) => g.known);
    if (row.standing >= page.knownAt && known.length >= 2) {
      return `${head}, asked for by name. The town is known for ${goodsList(known.map((g) => g.good))} first.`;
    }
    return `${head}, asked for by name. ${leadNumber(toGo(row, page.knownAt))} more and the town is known for it.`;
  }
  return `${head}. ${leadNumber(toGo(row, page.askedAt))} more and the neighbors ask for it by name.`;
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

/** The head's lines: the cart's room, what stayed behind and what would carry it, the buyer, the lean, put first. */
export function headLines(ctx: TradeWordsCtx): string[] {
  const page = ctx.page;
  const lines: string[] = [];
  const shippedEver = page.goods.reduce((a, g) => a + g.shipped, 0);
  const selling = page.goods.filter((g) => g.list === 'sell');
  if (page.out === 0 && shippedEver === 0) {
    if (page.post)
      lines.push('Nothing has left the valley yet. The cart goes out as full as the town can fill it.');
    else if (page.rank === 'hamlet')
      lines.push(
        'Nothing leaves the valley yet. The peddler takes what is spare; a Trading Post, from Village rank, takes more.',
      );
    else lines.push('Nothing leaves the valley yet. A Trading Post by the valley road is where it starts.');
  } else if (ctx.passClosed) {
    lines.push('Snow has shut the pass: nothing went out, and nothing came in.');
  } else {
    const boat = page.boat ? ", the boat's included" : '';
    const stayed = selling.filter((g) => g.over > 0).sort((a, b) => b.over - a.over);
    if (page.out >= page.room && stayed.length > 0) {
      const first = stayed[0]!;
      const more =
        stayed.length > 1 ? `, and ${stayed.length === 2 ? lower(stayed[1]!.good) : 'more'} besides` : '';
      let remedy = '';
      if (page.nextCart > 0) remedy = `; another cart adds ${page.nextCart}`;
      else if (!page.post) remedy = '; a Trading Post would carry more';
      else if (page.firstLimit > 0) remedy = '; put first decides what goes';
      lines.push(
        `Out ${page.out} of ${page.room}${boat}. ${leadNumber(first.over)} ${lower(first.good)} stayed behind${more}${remedy}.`,
      );
    } else if (page.out >= page.room) {
      lines.push(`Out ${page.out} of ${page.room}${boat}: a full load.`);
    } else {
      lines.push(`Out ${page.out} of ${page.room}${boat}, with room to spare.`);
    }
  }
  const known = page.goods.filter((g) => g.known).map((g) => g.good);
  const buyer = page.buyer;
  if (buyer && known.length > 0) {
    lines.push(
      `The buyer's cart takes ${buyer.units} a day of the town's ${goodsList(known)}, outside the cart's room.`,
    );
  } else if (known.length > 0 && !page.post) {
    lines.push(
      `The town is known for its ${goodsList(known)}. A Trading Post would bring a buyer's cart for them.`,
    );
  }
  if (page.leanGoods.length > 0) {
    lines.push(
      `The valley leans to ${goodsList(page.leanGoods)}: each one shipped counts double toward its standing.`,
    );
    for (const hint of page.masterHints) {
      const from = hint.from ? `, from the town's ${lower(hint.from)},` : '';
      lines.push(
        `${aName(hint.title)} would make ${lower(hint.good)}${from} and that counts four times. The evenings give folk the four hearts a master needs.`,
      );
    }
  }
  if (page.firstLimit > 0) {
    const first = page.goods.filter((g) => g.first >= 0).sort((a, b) => a.first - b.first);
    lines.push(
      first.length > 0
        ? `Put first: ${goodsList(first.map((g) => g.good))}, before the rest when the cart runs short.`
        : `Up to ${countWord(page.firstLimit)} goods can go first when the cart runs short. Otherwise the steward picks.`,
    );
  }
  return lines;
}
