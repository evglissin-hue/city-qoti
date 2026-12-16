// P12I: the steward's words on the trade page, one case for each kind of row and for the head.
import type { BalanceLine, TradeGoodView, TradePageView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  daysText,
  headLines,
  leadNumber,
  refusalText,
  rowSentence,
  standingSentence,
  type TradeWordsCtx,
} from './tradeWords';

function line(family: BalanceLine['family'], patch: Partial<BalanceLine> = {}): BalanceLine {
  return {
    family,
    stock: 0,
    use: 10,
    cover: 0,
    flavors: [],
    price: 0,
    carriedIn: 0,
    carriedOut: 0,
    carriedInYesterday: 0,
    carriedOutYesterday: 0,
    rule: 'always',
    reserve: 3,
    sell: true,
    mark: null,
    history: [],
    ...patch,
  };
}

const LINES: BalanceLine[] = [
  line('food'),
  line('fuel', { sell: false }),
  line('materials', { rule: 'essentials', reserve: 20, sell: false }),
  line('wares', { reserve: 1 }),
  line('treats', { reserve: 3 }),
];

function good(patch: Partial<TradeGoodView>): TradeGoodView {
  return {
    good: 'cider',
    list: 'sell',
    sold: 0,
    soldPennies: 0,
    bought: 0,
    boughtPennies: 0,
    stock: 0,
    over: 0,
    price: 400,
    shipped: 0,
    standing: 0,
    factor: 1,
    lean: false,
    master: false,
    asked: false,
    known: false,
    made: true,
    first: -1,
    refusal: null,
    ...patch,
  };
}

function page(goods: TradeGoodView[], patch: Partial<TradePageView> = {}): TradePageView {
  return {
    goods,
    out: 40,
    room: 40,
    cartRoom: 40,
    boat: false,
    post: true,
    nextCart: 16,
    rank: 'village',
    buyer: null,
    firstLimit: 2,
    askedAt: 150,
    knownAt: 600,
    leanGoods: [],
    masterHints: [],
    ...patch,
  };
}

function ctx(goods: TradeGoodView[], patch: Partial<TradePageView> = {}): TradeWordsCtx {
  return { lines: LINES, page: page(goods, patch), when: 'today', passClosed: false };
}

const BAD = /\u2014|!|\bcolour|\bfavour|\bpartner|both of you/i;

function clean(s: string | null): string | null {
  if (s !== null) expect(s, s).not.toMatch(BAD);
  return s;
}

describe('the trade page words', () => {
  it('spells a number that starts a sentence up to twenty, and days as the steward says them', () => {
    expect(leadNumber(12)).toBe('Twelve');
    expect(leadNumber(20)).toBe('Twenty');
    expect(leadNumber(140)).toBe('140');
    expect(daysText(1)).toBe('a day');
    expect(daysText(6)).toBe('six days');
  });

  it('a good on sale: over twice the reserve, what went and for how much', () => {
    const row = good({ sold: 14, soldPennies: 2100, stock: 30 });
    expect(clean(rowSentence(row, ctx([row])))).toBe(
      'Cider: selling what is over six days of Treats. Fourteen went today for 21 coins.',
    );
  });

  it('a good on sale that stayed behind, and one with nothing over', () => {
    const left = good({ over: 12, stock: 40 });
    expect(clean(rowSentence(left, ctx([left])))).toBe(
      'Cider: selling what is over six days of Treats. Twelve stayed behind for want of room.',
    );
    const both = good({ sold: 3, soldPennies: 300, over: 5, stock: 40 });
    expect(rowSentence(both, ctx([both]))).toBe(
      'Cider: selling what is over six days of Treats. Three went today for 3 coins. Five stayed behind.',
    );
    const none = good({ stock: 4 });
    expect(rowSentence(none, ctx([none]))).toBe(
      'Cider: selling what is over six days of Treats. Nothing over yet.',
    );
  });

  it('a good bought: up to the reserve, what came, and the trade that would save it', () => {
    const bread = good({ good: 'bread', list: 'buy', bought: 12, boughtPennies: 600, made: false });
    expect(clean(rowSentence(bread, ctx([bread])))).toBe(
      'Bread: buying up to three days of Food. Twelve came today for 6 coins. A baker here would save about 6 coins a day.',
    );
    const made = good({ good: 'bread', list: 'buy', bought: 2, boughtPennies: 100, made: true });
    expect(rowSentence(made, ctx([made]))).toBe(
      'Bread: buying up to three days of Food. Two came today for 1 coin. Made here too, just not enough.',
    );
  });

  it("a good kept: the switch, the rule, nobody buying, a maker's raw good", () => {
    const timber = good({ good: 'timber', list: 'keep', kept: 'switch' });
    expect(clean(rowSentence(timber, ctx([timber])))).toBe('Timber: kept. Selling Materials is off.');
    const never = good({ good: 'grain', list: 'keep', kept: 'never' });
    expect(rowSentence(never, ctx([never]))).toBe("Grain: kept. The carrier's rule for Food is Never.");
    const nobody = good({ good: 'firewood', list: 'keep', kept: 'nobody' });
    expect(rowSentence(nobody, ctx([nobody]))).toBe('Firewood: kept. No neighbor buys firewood.');
    const wool = good({ good: 'wool', list: 'keep', kept: 'input' });
    expect(rowSentence(wool, ctx([wool]))).toBe(
      "Wool: kept for the town's own makers. It never goes on the cart.",
    );
  });

  it('standing: on its way, asked for by name, known for with the buyer, lively or not', () => {
    const young = good({ shipped: 40, standing: 40 });
    expect(clean(standingSentence(young, ctx([young])))).toBe(
      '40 shipped. 110 more and the neighbors ask for it by name.',
    );
    const asked = good({ shipped: 212, standing: 212, asked: true });
    expect(clean(standingSentence(asked, ctx([asked])))).toBe(
      '212 shipped, asked for by name. 388 more and the town is known for it.',
    );
    const lean = good({
      good: 'smoked-fish',
      shipped: 38,
      standing: 152,
      factor: 4,
      lean: true,
      master: true,
      asked: true,
    });
    expect(standingSentence(lean, ctx([lean]))).toBe(
      "38 shipped, counted four times: a master's good the valley leans to, asked for by name. 112 more and the town is known for it.",
    );
    const known = good({ shipped: 700, standing: 700, asked: true, known: true });
    const buyer = {
      units: 8,
      livelyUnits: 16,
      lively: false,
      place: null,
      folk: 0,
      livelyFolk: 20,
      reach: 6,
    };
    expect(clean(standingSentence(known, ctx([known], { buyer })))).toBe(
      "700 shipped, and the town is known for it. The buyer's cart takes 8 a day. A lively place by the Trading Post would make it 16.",
    );
    const lively = { ...buyer, units: 16, lively: true, place: 'The Lamplit Bench', folk: 24 };
    expect(standingSentence(known, ctx([known], { buyer: lively }))).toBe(
      "700 shipped, and the town is known for it. The buyer's cart takes 16 a day: last evening drew 24 to The Lamplit Bench, by the Trading Post.",
    );
    expect(standingSentence(known, ctx([known], { post: false }))).toBe(
      "700 shipped, and the town is known for it. A Trading Post would bring a buyer's cart for it.",
    );
    expect(standingSentence(good({}), ctx([]))).toBeNull();
  });

  it('the head: the cart, what stayed behind and what would carry it', () => {
    const cider = good({ over: 12, sold: 40, soldPennies: 4000 });
    expect(clean(headLines(ctx([cider]))[0]!)).toBe(
      'Out 40 of 40. Twelve cider stayed behind; another cart adds 16.',
    );
    expect(headLines(ctx([cider], { post: false, nextCart: 0, out: 20, room: 20 }))[0]).toBe(
      'Out 20 of 20. Twelve cider stayed behind; a Trading Post would carry more.',
    );
    expect(headLines(ctx([good({ sold: 12 })], { out: 12 }))[0]).toBe('Out 12 of 40, with room to spare.');
  });

  it('the head of an empty valley says where trade starts', () => {
    expect(headLines(ctx([], { out: 0, post: false, rank: 'hamlet', firstLimit: 0 }))).toEqual([
      'Nothing leaves the valley yet. The peddler takes what is spare; a Trading Post, from Village rank, takes more.',
    ]);
    expect(headLines(ctx([], { out: 0, post: false, firstLimit: 2 }))[0]).toBe(
      'Nothing leaves the valley yet. A Trading Post by the valley road is where it starts.',
    );
  });

  it('the head: put first, the buyer, the lean and the master it wants', () => {
    const cider = good({ first: 0, sold: 10 });
    const known = good({ good: 'cloth', known: true, asked: true, shipped: 700, standing: 700, sold: 10 });
    const buyer = {
      units: 8,
      livelyUnits: 16,
      lively: false,
      place: null,
      folk: 0,
      livelyFolk: 20,
      reach: 6,
    };
    const lines = headLines(
      ctx([cider, known], {
        out: 20,
        buyer,
        leanGoods: ['fish', 'smoked-fish'],
        masterHints: [{ good: 'smoked-fish', title: 'master fisher', from: 'fish' }],
      }),
    );
    for (const l of lines) clean(l);
    expect(lines).toContain("The buyer's cart takes 8 a day of the town's cloth, outside the cart's room.");
    expect(lines).toContain(
      'The valley leans to fish and smoked fish: each one shipped counts double toward its standing.',
    );
    expect(lines).toContain(
      "A master fisher would make smoked fish, from the town's fish, and that counts four times. The evenings give folk the four hearts a master needs.",
    );
    expect(lines).toContain('Put first: cider, before the rest when the cart runs short.');
  });

  it('says why a good cannot go first', () => {
    const p = page([]);
    expect(refusalText(good({ refusal: 'full' }), p)).toBe(
      'Two goods go first at this rank. Take one off to put this one on.',
    );
    expect(refusalText(good({ refusal: 'notSold' }), p)).toBe(
      'The carrier does not sell it, so it cannot go first.',
    );
    expect(refusalText(good({ refusal: null }), p)).toBeNull();
  });
});
