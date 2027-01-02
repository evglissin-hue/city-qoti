// Inert on empty (docs/build/cycle-p12-one-valley.md, The trade page; the master's call 1). With
// nothing put first and every standing under 150, a season of a grown Village hashes day by day as it
// did on the build before P12I, sales, prices, commissions and every RNG draw included. Re-recorded for
// save version 14 (the hash covers the Town's slices, and every per-good array has three more goods):
// the season's sales on the twenty-five goods were the same, the three new goods unsold. Re-recorded
// again for two rules of the Town, the sales unmoved: the Town Charter goes up on a sealed Village's
// board (this valley's First Winter is weathered), and the stories list gained the captain's arc, so
// every valley has its story row. With the board bare and that row out before hashing, the six hashes
// were the old ones. And again for two rules of a sealed Village, the sales unmoved: a finished
// building's coins are the households' pay (from the first day), and a Lodge counts its woods over
// the ground its level reaches (from the third). With both undone the six hashes were the old ones. And
// once for a rule that moves the sales too, from the second day: a Lodge plants a thin wood back on the
// last ground it has, where its random throws miss, and never fells it out (this valley's first Lodge
// had one such tile, and with its wood whole again the hands went elsewhere: more candles, less cloth).
// With that undone the hashes and the sales were the old ones.
// And once for five rules of a town that eats what it grows, each of which moves it alone (the run starts on
// Winter day 4): a home burns one firewood a winter day, not two; the sheaves an unfinished harvest left come
// in through winter; a hungry town's porters come before its fishers; Farmland asks after its own hands and
// counts the winter in; and porters cross the town to a shelf nobody near can fill. With all five undone the
// hashes and the sales were the old ones.
// And for one more of them, the sales unmoved: past sixty folk a few open food jobs no longer put homes
// before every farm (the sixth day). With that undone the hashes were the old ones.
// And for two rules of the winter harvest: the hands go to the sheaves wherever in the field they stand, and
// a farm's crew stays while its full door is cleared. With both undone the hashes and sales were the old ones.
// And for save version 15, the sales unmoved: the hash covers the eight slices of two at the table. With
// them out of the hash (and the version at 14) the six hashes were the old ones. They are read as empty here
// (`hashOfTheTown`), so what is dealt, petitioned and drafted on that table does not show.
// And for places that remember, the sales unmoved: what has happened at a place and who comes there often
// stand on its row, folk go where something has happened (`KEEPSAKES.draw`), and tell each other of it of an
// evening (`tellHours`). With those two out of the hash and both of those undone the six hashes were the old
// ones: nothing else that lies on the table reaches a town that lets it lie.
// And for save version 16, the sales unmoved: the hash covers what the founding families asked for on the way in and
// the hours a species could have been seen in and was not, both empty in this valley. With those two out of the hash
// (and the version at 15) the six hashes were the old ones.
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
