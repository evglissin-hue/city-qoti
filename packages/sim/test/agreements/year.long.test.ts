// A Town's year with trade contracts and Port Amberly: the grown willow Village, its stores stocked as
// the carrier's inert run has them (so it has goods to spare and is offered contracts it can meet),
// raised to Town rank with a post office and three contracts taken on (takeOnContracts), taking every
// contract offered besides, plays a year. Played twice it hashes the same
// (offers by hash, no RNG stream), and the money invariant holds across it.
import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { runDays, stockedWillow } from '../carrier/inert';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { run } from '../helpers';
import { placeAnywhere, takeOnContracts } from './helpers';

function townYear(): { state: WorldState; hash: string; offered: number } {
  const state = stockedWillow();
  state.charter.rank = 'town';
  placeAnywhere(state, 'post-office');
  takeOnContracts(state);
  let offered = 0;
  const seen = new Set<number>();
  runDays(state, DAYS_PER_YEAR, (s) => {
    for (const a of s.agreements.list) {
      if (a.status !== 'offered' || seen.has(a.id)) continue;
      seen.add(a.id);
      offered++;
      run(s, { t: 'agreement.accept', id: a.id });
    }
  });
  return { state, hash: hashState(state), offered };
}

describe('a Town year with contracts', () => {
  it('hashes the same twice and keeps the money invariant', { timeout: 900_000 }, () => {
    const before = moneySnapshot(stockedWillow());
    const a = townYear();
    const b = townYear();
    expect(a.hash).toBe(b.hash);
    const { kept, short } = a.state.agreements;
    expect(kept).toBeGreaterThan(0);
    expect(short).toBeGreaterThan(0);
    expectMoneyInvariant(before, a.state);
  });
});
