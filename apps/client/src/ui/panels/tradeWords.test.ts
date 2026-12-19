// The trade page's words: a family's rule said once, each kind of row's note, the reasons goods stay
// home, the head's figures and the steward's note.
import type { BalanceLine, TradeGoodView, TradePageView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  buyNote,
  buyRule,
  daysText,
  factorTitle,
  headFacts,
  keptLines,
  refusalText,
  sellNote,
  sellRule,
  stewardNote,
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
  it('says days as the steward says them', () => {
    expect(daysText(1)).toBe('a day');
    expect(daysText(6)).toBe('six days');
    expect(daysText(24)).toBe('24 days');
  });

  it("states a family's rule once, for the cart and for the carrier", () => {
    const c = ctx([]);
    expect(sellRule(c, 'treats')).toBe('keeps six days, sells the rest');
    expect(sellRule(c, 'materials')).toBe('keeps twice what sites need and 20 more, sells the rest');
    expect(buyRule(c, 'food')).toBe('buys up to three days');
    expect(buyRule(c, 'materials')).toBe('buys only what the town would otherwise go without');
  });

  it('an on-sale row notes what waits for room and how far it is from a name', () => {
    expect(sellNote(good({ sold: 14, soldPennies: 2100, stock: 30 }), ctx([]))).toBe('');
    expect(sellNote(good({ over: 12, stock: 40 }), ctx([]))).toBe('12 waiting for room');
    expect(sellNote(good({ stock: 0 }), ctx([]))).toBe('none in store');
    expect(sellNote(good({ stock: 4 }), { ...ctx([]), passClosed: true })).toBe('waiting on the pass');
    expect(sellNote(good({ shipped: 40, standing: 40, stock: 5 }), ctx([]))).toBe(
      '110 more to be asked for by name',
    );
    expect(sellNote(good({ shipped: 212, standing: 212, asked: true, stock: 5 }), ctx([]))).toBe(
      '388 more to be known for it',
    );
    const lean = good({
      shipped: 38,
      standing: 152,
      factor: 4,
      lean: true,
      master: true,
      asked: true,
      stock: 5,
    });
    expect(sellNote(lean, ctx([]))).toBe('112 more to be known for it');
    expect(factorTitle(lean)).toContain('four times');
    expect(factorTitle(good({}))).toBeNull();
    expect(sellNote(good({ shipped: 700, standing: 700, asked: true, known: true, stock: 5 }), ctx([]))).toBe(
      '',
    );
  });

  it('a bought row says who would make it here and what that would save', () => {
    expect(buyNote(good({ good: 'bread', list: 'buy', bought: 12, boughtPennies: 600, made: false }))).toBe(
      'a baker here would save 6 coins a day',
    );
    expect(buyNote(good({ good: 'bread', list: 'buy', bought: 2, boughtPennies: 100, made: true }))).toBe(
      'made here, not enough',
    );
  });

  it('says each reason a good stays home once, with its goods', () => {
    const rows = [
      good({ good: 'timber', list: 'keep', kept: 'switch' }),
      good({ good: 'stone', list: 'keep', kept: 'switch' }),
      good({ good: 'grain', list: 'keep', kept: 'never' }),
      good({ good: 'firewood', list: 'keep', kept: 'nobody' }),
      good({ good: 'wool', list: 'keep', kept: 'input' }),
    ];
    const lines = keptLines(ctx(rows)).map((l) => clean(l.text));
    expect(lines).toEqual([
      'Selling Materials is off: timber and stone.',
      "The carrier's rule for Food is Never: grain.",
      'No neighbor buys: firewood.',
      "For the town's own makers, never the cart: wool.",
    ]);
  });

  it("the head's figures: the cart, the buyer's cart and what goes first", () => {
    const cider = good({ first: 0, sold: 10, shipped: 10 });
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
    expect(headFacts(ctx([cider, known], { out: 20, buyer }))).toEqual([
      ['Cart', '20 of 40 out'],
      ["Buyer's cart", '8 a day'],
      ['Put first', 'cider'],
    ]);
    expect(headFacts(ctx([], { out: 0, post: false, rank: 'hamlet', firstLimit: 0 }))).toEqual([]);
  });

  it("the steward's note: the cart, what stayed behind and what would carry it", () => {
    const cider = good({ over: 12, sold: 40, soldPennies: 4000, first: 0 });
    expect(clean(stewardNote(ctx([cider]))[0]!)).toBe(
      'The cart went out full, and 12 cider stayed behind. Another cart would carry 16 more.',
    );
    expect(stewardNote(ctx([cider], { post: false, nextCart: 0, out: 20, room: 20 }))[0]).toBe(
      'The cart went out full, and 12 cider stayed behind. A Trading Post would carry more.',
    );
    expect(stewardNote(ctx([good({ sold: 12, first: 0 })], { out: 12 }))[0]).toBe(
      'Room to spare on the cart. Whatever we make more of, it will carry.',
    );
  });

  it("the steward's note of an empty valley says where trade starts", () => {
    expect(stewardNote(ctx([], { out: 0, post: false, rank: 'hamlet', firstLimit: 0 }))).toEqual([
      'Nothing leaves the valley yet. The peddler takes what we can spare; a Trading Post, once we are a Village, takes a good deal more.',
    ]);
    expect(stewardNote(ctx([], { out: 0, post: false, firstLimit: 2 }))[0]).toBe(
      'Nothing leaves the valley yet. A Trading Post by the valley road is where trade starts.',
    );
  });

  it("the steward's note: the buyer, the lean, the master it wants, and put first", () => {
    const cider = good({ sold: 10 });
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
    const lines = stewardNote(
      ctx([cider, known], {
        out: 20,
        buyer,
        leanGoods: ['fish', 'smoked-fish'],
        masterHints: [{ good: 'smoked-fish', title: 'master fisher', from: 'fish' }],
      }),
    );
    for (const l of lines) clean(l);
    expect(lines).toContain(
      "The buyer's cart comes for our cloth, outside the cart's room. A lively place by the Trading Post would bring it back for 16 a day.",
    );
    expect(lines).toContain(
      'The valley leans to fish and smoked fish, so each one shipped counts double with the neighbors.',
    );
    expect(lines).toContain(
      'A master fisher would make smoked fish from our fish, and that counts four times. Masters come from folk with four hearts, and the evenings are where hearts are won.',
    );
    expect(lines).toContain(
      'Up to two goods can go first when the cart runs short. Otherwise I pick, and I am partial to whatever pays.',
    );
    const lively = { ...buyer, units: 16, lively: true, place: 'The Lamplit Bench', folk: 24 };
    expect(stewardNote(ctx([known], { buyer: lively }))).toContain(
      "The buyer's cart comes for our cloth, outside the cart's room. Last evening drew 24 to The Lamplit Bench, by the Trading Post, and buyers notice a lively place.",
    );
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
