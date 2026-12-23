// What a client is shown of the hand (docs/spec/23-two-at-the-table.md, 6): every card printed for this
// town, the day's card speaking of it, the season report saying how it ended, and all of it the same after
// a save.
import { handWords, undertakingById, undertakings } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { SeatId, WorldState } from '../../src/contracts';
import { deserialize, serialize } from '../../src/state/serialize';
import { openDraft } from '../../src/systems/hand/draft';
import { recount, undertake as undertakeBoth } from '../../src/systems/hand/season';
import { handAsks, shortened } from '../../src/systems/table/asks/hand';
import { createTickCtx, runTick } from '../../src/turn';
import { cardFace, handView } from '../../src/view/hand';
import { handLines } from '../../src/view/season/hand';
import { atHour, grown, judged, lastDay, play, turnTo, undertake, type Under } from './kit';

/** Every card this village can be asked for, in the first of its seasons that asks it, in force. */
const inForce: Under[] = [];
for (const season of [0, 1, 2, 3])
  for (const def of undertakings) {
    if (!def.seasons.includes(season as 0) || inForce.some((x) => x.def.id === def.id)) continue;
    const s = turnTo(grown(), season);
    s.economy.treasury = 400_00;
    try {
      inForce.push(undertake(s, def.id));
    } catch {
      // No card for this town in this season.
    }
  }

function atTheTable(seats: readonly SeatId[] = [0, 1]): WorldState {
  const s = turnTo(grown(seats), 1);
  openDraft(s, createTickCtx(s));
  return s;
}

describe('a card printed for this town', () => {
  it('can be printed for most of the deck in the village the tests keep', () => {
    expect(inForce.length).toBeGreaterThan(undertakings.length - 8);
  });

  it.each(inForce.map((x) => [x.def.name, x] as const))('%s: no gap left open in any line', (_name, x) => {
    const face = cardFace(x.s, x.u, x.def);
    const view = handView(x.s).season!.cards[0]!;
    for (const line of [face.says, face.edge, face.snag, face.ask, face.left, view.count, view.how]) {
      expect(line).not.toMatch(/[{}]|undefined|NaN/);
      expect(line).toMatch(/^[A-Z0-9]/);
    }
    // Short enough for the card, whatever this town's own names and numbers come to.
    expect(face.ask.length).toBeLessThanOrEqual(96);
    expect(face.says.length).toBeLessThanOrEqual(110);
  });

  it.each(inForce.map((x) => [x.def.name, x] as const))("%s: the day's card has room for it", (_name, x) => {
    recount(x.s);
    const [ask] = handAsks.asks(x.s);
    // One that would be brought off as it stands asks for nothing.
    if (!ask) return;
    expect(ask.text).toContain(x.def.name);
    expect(ask.closes!.length).toBeLessThanOrEqual(95);
    expect(ask.closes).toMatch(/[.?]$/);
  });
});

describe("the day's card", () => {
  it('speaks of the cards while they are on the table, and never of a second player to one', () => {
    const [two] = handAsks.asks(atTheTable());
    expect(two).toMatchObject({ lane: 'both', ref: { kind: 'panel', panel: 'hand' } });
    const [one] = handAsks.asks(atTheTable([0]));
    expect(one!.text).not.toBe(two!.text);
    expect(`${one!.text} ${one!.closes}`).not.toMatch(/\b(both|two of you|partner|other of you)\b/i);
  });

  it('is done with the table once both are laid, and credits whoever sat at it', () => {
    const s = atTheTable();
    const [ask] = handAsks.asks(s);
    expect(handAsks.look(s, ask!.key)).toEqual({ standing: 'open' });
    for (let round = 1; round <= 4; round++)
      for (const seat of [0, 1] as const) {
        const d = s.hand.draft!;
        const card = round === 4 ? d.kept[seat][0]! : d.hands[seat][0]!;
        play(s, seat, { t: round === 4 ? 'hand.lay' : 'hand.keep', card });
      }
    expect(s.hand.season?.cards).toHaveLength(2);
    expect(handAsks.look(s, ask!.key)).toEqual({ standing: 'done', by: [0, 1] });
  });

  it('asks after an undertaking until it is brought off, more by the day', () => {
    const x = undertake(turnTo(grown(), 0), 'wet-paint');
    const [first] = handAsks.asks(x.s);
    atHour(x, 8, lastDay(x.s));
    const [last] = handAsks.asks(x.s);
    expect(last!.weight).toBeGreaterThan(first!.weight);
    expect(handAsks.look(x.s, first!.key).standing).toBe('open');
    x.u.kept = true;
    expect(handAsks.asks(x.s)).toEqual([]);
    expect(handAsks.look(x.s, first!.key).standing).toBe('done');
    x.u.kept = false;
    expect(handAsks.look(x.s, first!.key).standing).toBe('gone');
  });

  it('says as much of a line as there is room for, and never half a sentence', () => {
    expect(shortened('One. Two. Three.', 9)).toBe('One. Two.');
    expect(shortened('A first sentence longer than the room there is. Two.', 9)).toBe(
      'A first sentence longer than the room there is.',
    );
  });
});

describe('the season report', () => {
  it('says how each ended, by name, and what was left behind', () => {
    const x = undertake(turnTo(grown(), 0), 'old-debt', { target: 50, data: [] });
    expect(handLines(x.s)).toEqual([]);
    x.u.value = 50;
    judged(x);
    expect(x.u.kept).toBe(true);
    const [kept] = handLines(x.s);
    expect(kept).toMatchObject({ track: 'hand', seats: [0] });
    expect(kept!.text).toContain(x.def.name);
    expect(kept!.text).not.toMatch(/[{}]|\.\./);

    const y = undertake(turnTo(grown(), 0), 'old-debt', { target: 50, data: [] });
    judged(y);
    expect(y.u.kept).toBe(false);
    const [missed] = handLines(y.s);
    expect(missed!.text).toContain(y.def.name);
    expect(missed!.text).not.toBe(kept!.text);
  });
});

describe('a save in the middle of a season', () => {
  it('goes on exactly as it would have', () => {
    const s = turnTo(grown(), 1, 1, 16);
    const ctx = createTickCtx(s);
    expect(undertakeBoth(s, ctx, ['goose', 'marrow'])).toBe(true);
    for (let k = 0; k < 150; k++) runTick(s, ctx);
    const again = deserialize(serialize(s));
    expect(handView(again)).toEqual(handView(s));
    const ctx2 = createTickCtx(again);
    // An evening of it, to past the hour both of them count.
    for (let k = 0; k < 1300; k++) {
      runTick(s, ctx);
      runTick(again, ctx2);
    }
    expect(again.hand).toEqual(s.hand);
    expect(again.economy.treasury).toBe(s.economy.treasury);
    expect(again.residents.map((r) => r.mood)).toEqual(s.residents.map((r) => r.mood));
  });

  it('keeps the names of the seasons gone by, and what became of each card', () => {
    const s = turnTo(grown(), 1);
    s.hand.past = [{ season: 4, name: 'The Goose’s Spring by the Water', cards: [['goose', true]] }];
    const [past] = handView(deserialize(serialize(s))).past;
    expect(past).toEqual(s.hand.past[0]);
    expect(undertakingById.has(past!.cards[0]![0])).toBe(true);
  });
});

describe('the words round the table', () => {
  it('never use an em dash or an exclamation mark', () => {
    expect(JSON.stringify(handWords)).not.toMatch(/[\u2013\u2014!]/);
  });
});
