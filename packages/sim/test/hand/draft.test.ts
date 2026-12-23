// The draft (docs/spec/23-two-at-the-table.md, 6): keep one, pass the rest, three times round, lay one down,
// turn them over. Two screens may click in any order, a seat may not be there at all, and somebody may
// close the lid in the middle of it.
import { HAND, undertakingById, undertakings } from '@qoti/content';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DealtCard, SeatId, WorldState } from '../../src/contracts';
import { deserialize, serialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { dealable, drawCards, openDraft, waitAtTable } from '../../src/systems/hand/draft';
import { handHour } from '../../src/systems/hand';
import { pairingOf } from '../../src/systems/hand/names';
import { rules } from '../../src/systems/hand/rules';
import { sideOf } from '../../src/systems/hand/sides';
import { prefers } from '../../src/systems/hand/taste';
import { rollOrder } from '../../src/rng/roll';
import { createTickCtx } from '../../src/turn';
import { rejection } from '../helpers';
import { grown, hourOn, play, tickOf, turnTo } from './kit';

/** A deal on the first morning of summer: one village for all of them, with a fresh table every time. */
const tables = new Map<string, { s: WorldState; hand: string; tick: number }>();
function dealt(seats: readonly SeatId[] = [0, 1]): WorldState {
  let t = tables.get(seats.join());
  if (!t) {
    const s = turnTo(grown(seats), 1);
    expect(openDraft(s, createTickCtx(s))).toBe(true);
    t = { s, hand: JSON.stringify(s.hand), tick: s.tick };
    tables.set(seats.join(), t);
  }
  t.s.hand = JSON.parse(t.hand);
  t.s.tick = t.tick;
  t.s.time.connected = [...seats];
  return t.s;
}

const other = (seat: SeatId): SeatId => (seat === 0 ? 1 : 0);

/** The first card of a seat's hand, or of what it has kept when it is time to lay one. */
function first(s: WorldState, seat: SeatId): string {
  const d = s.hand.draft!;
  const side = sideOf(d, seat) as 0 | 1;
  return d.round === 4 ? d.kept[side][0]! : d.hands[side][0]!;
}

function choose(s: WorldState, seat: SeatId, card = first(s, seat)): string | undefined {
  const round = s.hand.draft?.round;
  return rejection(play(s, seat, { t: round === 4 ? 'hand.lay' : 'hand.keep', card }));
}

describe('the deal', () => {
  let village: WorldState;
  beforeAll(() => {
    village = turnTo(grown(), 1);
  });

  it('is four each, eight different cards of the season, with something for either lane in both hands', () => {
    const s = dealt();
    const d = s.hand.draft!;
    expect(d.round).toBe(1);
    expect(d.hands.map((h) => h.length)).toEqual([HAND.cards, HAND.cards]);
    expect(new Set(d.hands.flat()).size).toBe(2 * HAND.cards);
    expect(d.dealt.map((c) => c.card)).toEqual([...d.hands.flat()].sort());
    for (const hand of d.hands) {
      const lanes = hand.map((id) => undertakingById.get(id)!.lane);
      expect(lanes).toContain('hearth');
      expect(lanes).toContain('ledger');
      for (const id of hand) expect(undertakingById.get(id)!.seasons).toContain(1);
    }
  });

  it('is fair over a thousand mornings: every card, on either side, about as often as another', () => {
    const cards = dealable(village);
    const sides = new Map<string, [number, number]>(cards.map((c) => [c.card, [0, 0]]));
    const pairs = [0, 0];
    const mornings = 1000;
    for (let k = 0; k < mornings; k++) {
      const drawn = drawCards({ ...village, seed: `morning-${k}` } as WorldState, cards);
      expect(drawn).toHaveLength(2 * HAND.cards);
      const hands: [DealtCard[], DealtCard[]] = [[], []];
      drawn.forEach((c, i) => hands[(i % 2) as 0 | 1].push(c));
      hands.forEach((hand, side) => {
        const lanes = hand.map((c) => undertakingById.get(c.card)!.lane);
        expect(lanes.includes('hearth') && lanes.includes('ledger')).toBe(true);
        for (const c of hand) sides.get(c.card)![side]! += 1;
        for (let i = 0; i < hand.length; i++)
          for (let j = 0; j < i; j++)
            if (pairingOf(undertakingById.get(hand[i]!.card)!, undertakingById.get(hand[j]!.card)!))
              pairs[side]! += 1;
      });
    }
    // Eight of so many cards: each comes up at its share, within what a thousand rolls stray (a lane with
    // few cards in it comes up more, so by lane), and as often to one side as to the other.
    for (const lane of ['hearth', 'ledger', 'both'] as const) {
      const of = cards.filter((c) => undertakingById.get(c.card)!.lane === lane);
      const counts = of.map((c) => sides.get(c.card)![0] + sides.get(c.card)![1]);
      const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
      for (const n of counts) expect(Math.abs(n - mean) / mean).toBeLessThan(0.25);
    }
    for (const [card, [a, b]] of sides) expect(Math.abs(a - b) / (a + b), card).toBeLessThan(0.2);
    expect(Math.abs(pairs[0]! - pairs[1]!) / (pairs[0]! + pairs[1]!)).toBeLessThan(0.05);
  });

  it('leaves in the drawer what was played in the last four seasons, and what was on the table last time', () => {
    const now = Math.floor(dayIndex(village.tick) / 6);
    const s = { ...village, hand: { ...village.hand } } as WorldState;
    const cards = dealable(village);
    const ids = cards.map((c) => c.card);
    s.hand = {
      draft: null,
      season: null,
      past: [
        {
          season: now - 1,
          name: '',
          cards: [
            [ids[0]!, true],
            [ids[1]!, false],
          ],
        },
        {
          season: now - 4,
          name: '',
          cards: [
            [ids[2]!, true],
            [ids[3]!, true],
          ],
        },
        {
          season: now - 5,
          name: '',
          cards: [
            [ids[4]!, true],
            [ids[5]!, true],
          ],
        },
      ],
      seen: ids.slice(6, 12),
    };
    const seen = new Set<string>();
    for (let k = 0; k < 200; k++)
      for (const c of drawCards({ ...s, seed: `rest-${k}` } as WorldState, cards)) seen.add(c.card);
    for (const id of ids.slice(0, 4)) expect(seen.has(id), id).toBe(false);
    for (const id of ids.slice(6, 12)) expect(seen.has(id), id).toBe(false);
    expect(seen.has(ids[4]!) && seen.has(ids[5]!)).toBe(true);
  });

  it('brings a card back early rather than deal a short hand', () => {
    const now = Math.floor(dayIndex(village.tick) / 6);
    const cards = dealable(village).slice(0, 9);
    const s = {
      ...village,
      hand: {
        draft: null,
        season: null,
        past: [{ season: now - 1, name: '', cards: cards.slice(0, 2).map((c) => [c.card, true]) }],
        seen: cards.slice(2, 6).map((c) => c.card),
      },
    } as unknown as WorldState;
    expect(drawCards(s, cards)).toHaveLength(8);
  });
});

describe('keep one, pass the rest', () => {
  it('passes what neither kept across, three times round, and the last card goes in the drawer', () => {
    const s = dealt();
    for (const left of [3, 2, 0]) {
      const d = s.hand.draft!;
      const [mine, theirs] = [[...d.hands[0]], [...d.hands[1]]];
      const keep = [mine[1]!, theirs[0]!] as const;
      choose(s, 0, keep[0]);
      expect(s.hand.draft!.picked).toEqual([keep[0], null]);
      choose(s, 1, keep[1]);
      const now = s.hand.draft!;
      expect(now.picked).toEqual([null, null]);
      if (left > 0) {
        expect(now.hands[0]).toEqual(theirs.filter((c) => c !== keep[1]));
        expect(now.hands[1]).toEqual(mine.filter((c) => c !== keep[0]));
      } else expect(now.hands).toEqual([[], []]);
      expect(now.hands[0]).toHaveLength(left);
    }
    const d = s.hand.draft!;
    expect(d.round).toBe(4);
    expect(d.kept.map((k) => k.length)).toEqual([3, 3]);
    expect(new Set(d.kept.flat()).size).toBe(6);
  });

  it('comes to the same table whoever clicks first, in every order there is', () => {
    const seen = new Set<string>();
    // Four rounds, either seat first in each: sixteen orders. Each seat always wants the same cards.
    for (let order = 0; order < 16; order++) {
      const s = dealt();
      for (let round = 0; round < 4; round++) {
        const seat: SeatId = (order >> round) & 1 ? 1 : 0;
        const wants = [first(s, 0), first(s, 1)];
        expect(choose(s, seat, wants[seat])).toBeUndefined();
        expect(choose(s, other(seat), wants[other(seat)])).toBeUndefined();
      }
      expect(s.hand.draft).toBeNull();
      expect(s.hand.season!.cards.map((u) => u.by)).toEqual([0, 1]);
      seen.add(JSON.stringify(s.hand.season));
    }
    expect(seen.size).toBe(1);
  });

  it('lets a seat change its mind until the other has chosen, and not after', () => {
    const s = dealt();
    const [a, b] = s.hand.draft!.hands[0] as [string, string];
    choose(s, 0, a);
    choose(s, 0, b);
    expect(s.hand.draft!.picked[0]).toBe(b);
    choose(s, 1);
    expect(s.hand.draft!.kept[0]).toEqual([b]);
    // The card it let go is across the table now.
    expect(choose(s, 0, a)).toBe('NOT_FOUND');
  });

  it('refuses a card that is not in the hand, a card laid too soon and a seat with no chair', () => {
    const s = dealt();
    const theirs = s.hand.draft!.hands[1][0]!;
    expect(rejection(play(s, 0, { t: 'hand.keep', card: theirs }))).toBe('NOT_FOUND');
    expect(rejection(play(s, 0, { t: 'hand.lay', card: s.hand.draft!.hands[0][0]! }))).toBe('NOT_READY');
    expect(rejection(play(s, 2, { t: 'hand.keep', card: theirs }))).toBe('NOT_ALLOWED');
    expect(rejection(play(s, 0, { t: 'hand.keep', card: 7 as unknown as string }))).toBe('INVALID');
    const none = grown();
    expect(rejection(play(none, 0, { t: 'hand.keep', card: theirs }))).toBe('TOO_LATE');
  });

  it('goes on from where it was when somebody closes the lid in the middle', () => {
    const through = (s: WorldState, step: (s: WorldState) => WorldState): string => {
      while (s.hand.draft) {
        choose(s, 1);
        s = step(s);
        if (s.hand.draft) choose(s, 0);
      }
      return JSON.stringify(s.hand);
    };
    const reload = (s: WorldState) => deserialize(serialize(s));
    expect(through(dealt(), reload)).toBe(through(dealt(), (s) => s));
  });
});

describe('turned over together', () => {
  it('lays both face down and turns them over in the command that lays the second, with the clock stopped', () => {
    const s = dealt();
    for (let k = 0; k < 3; k++) for (const seat of [0, 1] as const) choose(s, seat);
    const tick = s.tick;
    choose(s, 1);
    expect(s.hand.season).toBeNull();
    const [card] = s.hand.draft!.picked.filter((c) => c !== null);
    expect(card).toBeDefined();
    const ctx = play(s, 0, { t: 'hand.lay', card: s.hand.draft!.kept[0][2]! });
    expect(s.tick).toBe(tick);
    expect(s.hand.draft).toBeNull();
    const season = s.hand.season!;
    expect(season.cards).toHaveLength(2);
    expect(season.name).toMatch(/Summer/);
    expect(ctx.events.some((e) => e.e === 'hand.updated' && e.h.season?.name === season.name)).toBe(true);
    const page = s.chronicle[s.chronicle.length - 1]!;
    expect(page.kind).toBe('season-named');
    expect(page.text).toContain(season.name);
  });
});

describe('an empty chair', () => {
  it('waits for the second morning, then somebody sits down in it, and gets up again when its owner comes', () => {
    const s = dealt();
    s.time.connected = [0];
    choose(s, 0);
    const ctx = createTickCtx(s);
    const opened = s.hand.draft!.opened;
    for (const [day, hour] of [
      [0, 12],
      [0, 23],
      [1, 5],
    ] as const) {
      hourOn(s, hour, opened + day);
      waitAtTable(s, ctx);
      expect(s.hand.draft!.round).toBe(1);
    }
    hourOn(s, 6, opened + 1);
    waitAtTable(s, ctx);
    expect(s.hand.draft!.lent).toEqual([1]);
    expect(s.hand.draft!.round).toBe(2);
    // The one who is here plays on, and is never kept waiting.
    choose(s, 0);
    expect(s.hand.draft!.round).toBe(3);
    // Bo comes in, and it is Bo's hand.
    s.time.connected = [0, 1];
    choose(s, 1, s.hand.draft!.hands[1][1]!);
    expect(s.hand.draft!.lent).toEqual([]);
    choose(s, 0);
    expect(s.hand.draft!.round).toBe(4);
    choose(s, 0);
    expect(s.hand.draft!.round).toBe(4);
    choose(s, 1);
    expect(s.hand.season!.cards.map((u) => u.by)).toEqual([0, 1]);
    expect(s.hand.season!.helper).toBeUndefined();
  });

  it('is sat in at once if whoever is here would rather not wait, but never with its owner in the room', () => {
    const s = dealt();
    expect(rejection(play(s, 0, { t: 'hand.sit' }))).toBe('NOT_ALLOWED');
    s.time.connected = [0];
    expect(rejection(play(s, 0, { t: 'hand.sit' }))).toBeUndefined();
    expect(rejection(play(s, 0, { t: 'hand.sit' }))).toBe('ALREADY_SET');
    while (s.hand.draft) choose(s, 0);
    expect(s.hand.season!.cards.map((u) => u.by)).toEqual([0, -1]);
    expect(s.hand.season!.helper).toMatch(/^\S+ \S+/);
  });

  it('never holds the season up: by noon of the second day what is not played has been', () => {
    for (const connected of [[0, 1], [1]] as SeatId[][]) {
      const s = dealt();
      s.time.connected = connected;
      const opened = s.hand.draft!.opened;
      const ctx = createTickCtx(s);
      hourOn(s, 11, opened + 1);
      waitAtTable(s, ctx);
      expect(s.hand.draft).not.toBeNull();
      hourOn(s, 12, opened + 1);
      waitAtTable(s, ctx);
      expect(s.hand.draft).toBeNull();
      expect(s.hand.season!.cards.map((u) => u.by)).toEqual([-1, -1]);
    }
  });

  it('is played gently: nobody lays what would be hard on a town that is not looking', () => {
    const rough = new Set<string>();
    const s = dealt();
    const cards = s.hand.draft!.dealt;
    const base = JSON.stringify(s.hand.draft);
    for (let k = 0; k < 60; k++) {
      s.seed = `gentle-${k}`;
      s.hand = { draft: JSON.parse(base), season: null, past: [], seen: [] };
      hourOn(s, 12, s.hand.draft!.opened + 1);
      waitAtTable(s, createTickCtx(s));
      for (const u of s.hand.season!.cards) if (undertakingById.get(u.card)!.rough) rough.add(u.card);
    }
    // Three of a hand of rough ones would have to be laid; this deal has gentler cards enough.
    expect(cards.filter((c) => !undertakingById.get(c.card)!.rough).length).toBeGreaterThan(2);
    expect([...rough]).toEqual([]);
  });
});

describe('a founder on their own', () => {
  it('has a neighbor across the table who has already chosen, and says why they passed what they passed', () => {
    const s = dealt([0]);
    const d = s.hand.draft!;
    expect(d.sits).toEqual([0, -1]);
    expect(s.residents.some((r) => r.id === d.helper)).toBe(true);
    expect(d.picked[1]).not.toBeNull();
    const passing = d.hands[1].filter((c) => c !== d.picked[1]);
    const ctx = play(s, 0, { t: 'hand.keep', card: d.hands[0][0]! });
    const now = s.hand.draft!;
    expect(now.round).toBe(2);
    expect(now.hands[0]).toEqual(passing);
    expect(now.hands[0]).toContain(now.says);
    const e = ctx.events.find((x) => x.e === 'hand.updated');
    const said = e && e.e === 'hand.updated' ? e.h.draft!.helper!.says : undefined;
    expect(undertakingById.get(now.says!)!.passed).toContain(said);
    while (s.hand.draft) choose(s, 0);
    expect(s.hand.season!.cards.map((u) => u.by)).toEqual([0, -1]);
  });

  it('plays to a taste of its own', () => {
    const s = dealt([0]);
    const ids = undertakings.map((u) => u.id);
    /** The suits somebody with these traits keeps out of eighty hands of four. */
    const kept = (traits: string[]): Record<string, number> => {
      const suits: Record<string, number> = {};
      for (let k = 0; k < 80; k++) {
        const hand = rollOrder(s, 'some-hand', ids, k).slice(0, 4);
        const card = prefers(s, { ...s.residents[0]!, traits }, hand, [], k, false);
        expect(hand).toContain(card);
        for (const suit of undertakingById.get(card)!.suits) suits[suit] = (suits[suit] ?? 0) + 1;
      }
      return suits;
    };
    const thrifty = kept(['thrifty', 'practical']);
    const romantic = kept(['romantic', 'night-owl']);
    expect(thrifty.penny ?? 0).toBeGreaterThan(2 * (romantic.penny ?? 0));
    expect(romantic.moon ?? 0).toBeGreaterThan(2 * (thrifty.moon ?? 0));
  });
});

describe('when it is dealt', () => {
  it('waits for a first morning after the hand has opened, and comes with a letter the first time', () => {
    const s = turnTo(grown(), 1, 1, 6);
    s.table.opened = [];
    const ctx = createTickCtx(s);
    s.tick += 1;
    handHour(s, ctx);
    expect(s.hand.draft).toBeNull();
    s.table.opened = [['hand', dayIndex(s.tick)]];
    hourOn(s, 7);
    handHour(s, ctx);
    expect(s.hand.draft).toBeNull();
    turnTo(s, 2, 1, 6);
    s.tick += 1;
    handHour(s, ctx);
    expect(s.hand.draft).not.toBeNull();
    const letters = ctx.events.filter((e) => e.e === 'notify' && e.kind === 'letter');
    expect(letters).toHaveLength(1);
    expect(JSON.stringify(letters[0])).toContain('four each');
    // The next one comes without.
    s.hand = { draft: null, season: null, past: [], seen: s.hand.seen };
    turnTo(s, 3, 1, 6);
    s.tick += 1;
    handHour(s, ctx);
    expect(ctx.events.filter((e) => e.e === 'notify' && e.kind === 'letter')).toHaveLength(1);
  });

  it('says nothing of a second player to a founder on their own', () => {
    const s = turnTo(grown([0]), 2);
    const ctx = createTickCtx(s);
    s.tick += 1;
    handHour(s, ctx);
    const e = ctx.events.find((x) => x.e === 'notify' && x.kind === 'letter');
    expect(e && e.e === 'notify' ? e.text : '').toMatch(/so am I/);
  });

  it('puts a hand left over from a season gone by back in the drawer', () => {
    const s = dealt();
    s.tick = tickOf(s.hand.draft!.opened + 6, 0) + 1;
    handHour(s, createTickCtx(s));
    expect(s.hand.draft).toBeNull();
  });
});

it('has a rule for every card and a card for every rule', () => {
  expect([...rules.keys()]).toEqual(undertakings.map((u) => u.id));
});
