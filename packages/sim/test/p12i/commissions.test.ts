// P12I: commissions name the goods the town is asked for by name (docs/build/cycle-p12-one-valley.md,
// The trade page), and a valley with nothing asked for draws its commissions exactly as before.
import { content, type CommissionDef } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { cyrb128 } from '../../src/rng/cyrb128';
import { ASKED_FOR } from '../../src/systems/carrier/standing';
import { eligible, namesAskedFor, offerNeighbor } from '../../src/systems/commissions';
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
    const ids = eligible(state, 'neighbor').map((d) => d.id);
    for (const d of content.commissions) if (d.askedFor) expect(ids).not.toContain(d.id);
    state.carrier.shipped[good('cheese')] = ASKED_FOR;
    expect(eligible(state, 'neighbor').map((d) => d.id)).toContain('stonecross-cheese');
    expect(namesAskedFor(state, content.commissionById.get('stonecross-cheese')!)).toBe(true);
  });

  it('draws as before over a year of offer days while nothing is asked for', () => {
    for (let season = 0; season < 4; season++) {
      for (const day of [1, 4]) {
        const state = town();
        state.tick = tickAt(0, season, day, 9);
        // The list as it was: content's asks without the asked-for ones, in content order.
        const before = content.commissions.filter((d) => d.from !== 'visitor' && !d.askedFor);
        const expected = oldPick(state, before);
        const c = offerNeighbor(state, createTickCtx(state));
        expect(c?.def).toBe(expected);
      }
    }
  });

  it('names an asked-for good on about one offer day in three', () => {
    let named = 0;
    let days = 0;
    for (let year = 0; year < 3; year++) {
      for (let season = 0; season < 4; season++) {
        for (const day of [1, 4]) {
          const state = town();
          state.carrier.shipped[good('cheese')] = ASKED_FOR;
          state.tick = tickAt(year, season, day, 9);
          const c = offerNeighbor(state, createTickCtx(state))!;
          days++;
          if (c.def === 'stonecross-cheese') named++;
        }
      }
    }
    // One draw in three by the hash, plus the plain draw's own chance: about 9 of 24, where the
    // plain draw alone would land on it once or twice.
    expect(named).toBeGreaterThan(days / 4);
    expect(named).toBeLessThan((days * 2) / 3);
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
