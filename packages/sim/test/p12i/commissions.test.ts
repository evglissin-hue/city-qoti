// P12I: commissions name the goods the town is asked for by name (docs/build/cycle-p12-one-valley.md,
// The trade page), and a valley with nothing asked for draws its commissions exactly as before.
import { content, type CommissionDef } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { cyrb128 } from '../../src/rng/cyrb128';
import { ASKED_FOR } from '../../src/systems/carrier/standing';
import { eligible, eligibleNamed, namesAskedFor, offerNeighbor } from '../../src/systems/commissions';
import { dayIndex } from '../../src/systems/economy/time';
import { createTickCtx } from '../../src/turn';
import { tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { good } from '../ledger/helpers';

function town(): WorldState {
  const { state } = villageFixture();
  // Every good made once, so every goods ask is one the town could meet.
  state.economy.everProduced = state.economy.everProduced.map(() => 1);
  return state;
}

/** The pick as it stood before P12I: the eligible list in content order, by the hash's first word. */
function oldPick(state: WorldState, list: readonly CommissionDef[]): string | undefined {
  if (list.length === 0) return undefined;
  const h = cyrb128(`${state.seed}:commission:${dayIndex(state.tick)}:1`)[0];
  return list[(h >>> 0) % list.length]!.id;
}

describe('P12I: commissions and goods asked for by name', () => {
  it('holds back the asked-for asks until their good is asked for', () => {
    const state = town();
    expect(eligibleNamed(state)).toEqual([]);
    state.carrier.shipped[good('cheese')] = ASKED_FOR;
    expect(eligibleNamed(state).map((d) => d.id)).toEqual(['stonecross-cheese']);
    expect(namesAskedFor(state, content.commissionById.get('stonecross-cheese')!)).toBe(true);
    // The ordinary list never holds one, asked for or not.
    for (const d of eligible(state, 'neighbor')) expect(d.askedFor).toBeFalsy();
  });

  it('draws the ordinary asks as before over a year of offer days, asked for or not', () => {
    for (const asked of [false, true]) {
      for (let season = 0; season < 4; season++) {
        for (const day of [1, 4]) {
          const state = town();
          if (asked) state.carrier.shipped[good('cheese')] = ASKED_FOR;
          state.tick = tickAt(0, season, day, 9);
          // The list as it was: content's asks without the asked-for ones, in content order.
          const before = content.commissions.filter((d) => d.from !== 'visitor' && !d.askedFor);
          const expected = oldPick(state, before);
          offerNeighbor(state, createTickCtx(state));
          const ordinary = state.commissions.list.filter((c) => !content.commissionById.get(c.def)?.askedFor);
          expect(ordinary.map((c) => c.def)).toEqual([expected]);
        }
      }
    }
  });

  it('names an asked-for good on about one offer day in two, on top of the ordinary ask', () => {
    let named = 0;
    let days = 0;
    for (let year = 0; year < 3; year++) {
      for (let season = 0; season < 4; season++) {
        for (const day of [1, 4]) {
          const state = town();
          state.carrier.shipped[good('cheese')] = ASKED_FOR;
          state.tick = tickAt(year, season, day, 9);
          offerNeighbor(state, createTickCtx(state));
          days++;
          const got = state.commissions.list.map((c) => c.def);
          if (got.includes('stonecross-cheese')) {
            named++;
            expect(got).toHaveLength(2);
          } else expect(got).toHaveLength(1);
        }
      }
    }
    expect(named).toBeGreaterThan(days / 4);
    expect(named).toBeLessThan((days * 3) / 4);
  });

  it('keeps one named ask open at a time, and never holds up the ordinary asks', () => {
    const state = town();
    state.carrier.shipped[good('cheese')] = ASKED_FOR;
    state.carrier.shipped[good('honey')] = ASKED_FOR;
    let namedOpen = 0;
    for (let season = 0; season < 4 && namedOpen === 0; season++) {
      for (const day of [1, 4]) {
        state.tick = tickAt(0, season, day, 9);
        offerNeighbor(state, createTickCtx(state));
        namedOpen = state.commissions.list.filter((c) => content.commissionById.get(c.def)?.askedFor).length;
        if (namedOpen > 0) break;
      }
    }
    expect(namedOpen).toBe(1);
    // A year more of offer days: the named ask stays the only one while it is open.
    for (let season = 0; season < 4; season++) {
      for (const day of [1, 4]) {
        state.tick = tickAt(1, season, day, 9);
        offerNeighbor(state, createTickCtx(state));
      }
    }
    const open = state.commissions.list.filter((c) => c.status === 'offered' || c.status === 'accepted');
    expect(open.filter((c) => content.commissionById.get(c.def)?.askedFor)).toHaveLength(1);
    expect(open.filter((c) => !content.commissionById.get(c.def)?.askedFor)).toHaveLength(2);
  });

  it('writes every asked-for ask for a good some neighbor buys, from a neighbor that buys it', () => {
    for (const d of content.commissions) {
      if (!d.askedFor) continue;
      expect('goods' in d.ask).toBe(true);
      if (!('goods' in d.ask)) continue;
      for (const [g] of d.ask.goods) {
        expect(
          content.neighborById.get(d.from)?.buys.some(([b]) => b === g),
          `${d.id} names ${g}`,
        ).toBe(true);
      }
    }
  });
});
