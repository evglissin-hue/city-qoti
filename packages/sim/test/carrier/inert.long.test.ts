// Inert on empty (docs/build/cycle-p12-one-valley.md, The trade page; the master's call 1). With
// nothing put first and every standing under 150, a season of a grown Village hashes day by day as it
// did on the build before P12I, sales, prices, commissions and every RNG draw included. Re-recorded for
// save version 14 (the hash covers the Town's slices, and every per-good array has three more goods):
// the season's sales on the twenty-five goods were the same, the three new goods unsold.
// Re-recorded again for the Town's evenings (Rulings 40 and 41): every valley has the captain's story
// row, and willow's Juniper Reed, her arc done, is named the bandstand's master on the first night (a
// flag, the masters' count, a Chronicle line). The carrier's sales, pinned beside the hashes, did not move.
import { describe, expect, it } from 'vitest';
import { askedFor } from '../../src/systems/carrier/standing';
import pinned from './inert.snapshot.json';
import { inertRun, INERT_DAYS } from './inert';

describe('P12I: the trade page is inert on empty', () => {
  it('runs a season of a stocked Village exactly as before', { timeout: 300_000 }, () => {
    const run = inertRun();
    expect(run.sold).toEqual(pinned.sold);
    expect(run.hashes).toEqual(pinned.hashes);
    expect(run.hashes).toHaveLength(INERT_DAYS);
    // The run did ship goods, and none reached the asked-for line (else the test would prove nothing).
    expect(run.shipped.reduce((a, b) => a + b, 0)).toBeGreaterThan(40);
    expect(run.shipped.some((_, g) => askedFor(run.state, g))).toBe(false);
  });
});
