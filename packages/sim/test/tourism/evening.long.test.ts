// The guests' evening end to end, every system running (docs/build/i4-wave-notes.md, Rulings 38 and
// 39): a full house on a summer evening takes no resident's seat and leaves the residents' tally as it
// would have been; a seat joining at half past six reads its partner's guests hour by hour; and a
// year with guests coming and going hashes the same twice, with the money invariant intact.
import { describe, expect, it } from 'vitest';
import {
  AGENT_STRIDE,
  AgentFlags,
  DAYS_PER_SEASON,
  LEDGER_CATEGORIES,
  RoundFlags,
} from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { withoutSystems } from '../../src/systems';
import { placeById } from '../../src/systems/places/api';
import { plannedCounts } from '../../src/systems/residents/round';
import { roomLeft } from '../../src/systems/tourism/plan';
import { createTickCtx } from '../../src/turn';
import { agentFrame } from '../../src/view/agents';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { at, H, lodge, runTo, SPOTS, town } from './kit';

const VISITORS = LEDGER_CATEGORIES.findIndex((c) => c.id === 'visitors');
/** The kit's benches, and one by the inn's door that its jug serves. */
const BY_THE_INN: readonly [number, number][] = [...SPOTS, [47, 57]];
/** The third day of summer, a fair evening in the fixture's valley (the tests say so if that moves). */
const DAY = DAYS_PER_SEASON + 2;

const rounds = (s: WorldState) => JSON.stringify(s.residents.map((r) => [r.id, r.roundEvening, r.round]));
const visitors = (s: WorldState) => JSON.stringify(s.places.map((r) => [r.id, r.visitors]));
const guestsOut = (s: WorldState) => s.places.reduce((n, r) => n + (r.guests?.at(-1) ?? 0), 0);

function guestRows(s: WorldState): number[] {
  const frame = agentFrame(s);
  const out: number[] = [];
  for (let o = 0; o < frame.length; o += AGENT_STRIDE)
    if (frame[o + 7]! & AgentFlags.guest) out.push(...frame.slice(o, o + AGENT_STRIDE));
  return out;
}

describe('a summer evening with a full inn', { timeout: 240_000 }, () => {
  it('guests take no resident’s seat, and the residents’ tally is the same with guests on and off', () => {
    // Two towns the same until the morning: no guest has ever come to either.
    const on = town({ spots: BY_THE_INN, cider: 400 });
    const off = town({ spots: BY_THE_INN, cider: 400 });
    for (const w of [on, off]) withoutSystems(['tourism'], () => runTo(w.s, w.ctx, at(DAY, 10)));
    expect(hashState(on.s)).toBe(hashState(off.s));
    expect(on.s.weather.today, 'a fair day for the comparison').toBe('clear');
    const guests = lodge(on.s, on.inn, 8, DAY, 1);
    const money = moneySnapshot(on.s);
    runTo(on.s, on.ctx, at(DAY, 22));
    withoutSystems(['tourism'], () => runTo(off.s, off.ctx, at(DAY, 22)));

    // The guests were out: stops planned, counted on the rows, Treats bought, rooms paid.
    const planned = guests.reduce((n, g) => n + g.stops.length, 0);
    expect(planned).toBeGreaterThanOrEqual(8);
    expect(guestsOut(on.s)).toBe(planned);
    expect(on.s.tourism.season.pennies).toBeGreaterThan(8 * 150);
    expect(on.s.economy.today.money[VISITORS]).toBe(on.s.tourism.season.pennies);
    expect(on.s.economy.treasury - off.s.economy.treasury).toBe(on.s.tourism.season.pennies);
    expectMoneyInvariant(money, on.s);

    // What the guests planned on is what `plannedCounts` says the residents left.
    const counts = plannedCounts(on.s);
    for (const [id, hours] of roomLeft(on.s)) {
      const p = placeById(on.s, id)!;
      for (const [hour, left] of hours)
        expect(left, `${id} at ${hour}`).toBe(
          p.seats - p.childSeats + p.standing - (counts.get(id)?.[hour] ?? 0),
        );
    }
    expect(roomLeft(on.s).size).toBeGreaterThan(3);

    // The town's own evening is what it would have been: every plan, seat and count.
    const t = on.s.evenings.tonight;
    expect(t.grownups).toBeGreaterThan(30);
    expect(t.out).toBeGreaterThan(0);
    expect(t).toEqual(off.s.evenings.tonight);
    expect(rounds(on.s)).toBe(rounds(off.s));
    expect(visitors(on.s)).toBe(visitors(off.s));
    expect(on.s.households.map((h) => h.savings)).toEqual(off.s.households.map((h) => h.savings));
    const turnedAway = (s: WorldState) =>
      s.residents.reduce(
        (n, r) => n + (r.round ?? []).filter((x) => x.flags & RoundFlags.turnedAway).length,
        0,
      );
    expect(turnedAway(on.s)).toBe(turnedAway(off.s));

    // And in the morning they are gone by the gate.
    runTo(on.s, on.ctx, at(DAY + 1, 9) + 1);
    expect(on.s.tourism.guests.filter((g) => guests.includes(g))).toEqual([]);
  });

  it('a seat joining at half past six reads its partner’s guests and stops, hour by hour to nine', () => {
    const a = town({ spots: BY_THE_INN, cider: 400 });
    runTo(a.s, a.ctx, at(DAY, 10));
    lodge(a.s, a.inn, 8, DAY, 2);
    runTo(a.s, a.ctx, at(DAY, 18, H / 2));
    expect(a.s.tourism.guests.some((g) => g.stops.length > 0)).toBe(true);
    const b = deserialize(serialize(a.s));
    const ctx = createTickCtx(b);
    expect(b.tourism).toEqual(a.s.tourism);
    expect(guestRows(b)).toEqual(guestRows(a.s));
    for (const hour of [19, 20, 21]) {
      for (const extra of [0, 1, H / 2]) {
        const tick = at(DAY, hour, extra);
        runTo(a.s, a.ctx, tick);
        runTo(b, ctx, tick);
        expect(hashState(b), `${hour}:00 +${extra}`).toBe(hashState(a.s));
        expect(b.tourism).toEqual(a.s.tourism);
        expect(guestRows(b)).toEqual(guestRows(a.s));
      }
    }
    expect(guestsOut(a.s)).toBeGreaterThan(0);
    expect(JSON.stringify(b.places.map((r) => r.guests ?? null))).toBe(
      JSON.stringify(a.s.places.map((r) => r.guests ?? null)),
    );
  });
});

describe('a year of guests', { timeout: 480_000 }, () => {
  it('hashes the same twice, guests come in every season, and no money is made or lost', () => {
    const year = () => {
      const w = town({ spots: BY_THE_INN, cider: 400 });
      const money = moneySnapshot(w.s);
      const came: number[] = [];
      let pennies = 0;
      for (let season = 0; season < 4; season++) {
        // The last hour of the season, before the count starts again.
        runTo(w.s, w.ctx, at((season + 1) * DAYS_PER_SEASON - 1, 23, 1));
        came.push(w.s.tourism.season.guests);
        pennies += w.s.tourism.season.pennies;
        expectMoneyInvariant(money, w.s);
      }
      runTo(w.s, w.ctx, at(4 * DAYS_PER_SEASON, 6));
      return { hash: hashState(w.s), came, pennies };
    };
    const first = year();
    const second = year();
    expect(second).toEqual(first);
    // Renown 3: guests in every season the road is open, summer the most.
    expect(first.came[1]).toBeGreaterThan(first.came[0]!);
    expect(first.came[1]).toBeGreaterThan(first.came[3]!);
    expect(first.came.reduce((a, b) => a + b, 0)).toBeGreaterThan(20);
    expect(first.pennies).toBeGreaterThan(0);
  });
});
