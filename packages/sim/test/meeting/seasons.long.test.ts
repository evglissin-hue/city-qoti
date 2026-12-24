// Forty seasons of meetings: three grown towns, none of them made for it, settle whatever is on the board
// every season with nobody else at the table, whichever way a roll of the season says. A town may become
// what it argues itself into, and it must still be a town: every penny accounted for, breakfast on the
// table, and nobody packing.
import { customById, petitions } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { rollBits } from '../../src/rng/roll';
import type { WorldState } from '../../src/contracts';
import { readTown } from '../../src/systems/meeting/town';
import { ready } from '../../src/systems/meeting/choose';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { placeAnywhere } from '../agreements/helpers';
import { type Grown, grownTown, playSeasons } from './seasons';

const TOWNS: readonly [name: Grown, seasons: number][] = [
  ['ember', 13],
  ['village', 13],
  ['willow', 14],
];

describe('forty seasons of meetings', () => {
  it.each(TOWNS)(
    '%s settles its customs one a season for %i of them, and is none the worse for any',
    { timeout: 1_800_000 },
    (name, seasons) => {
      const state = grownTown(name, true);
      const before = moneySnapshot(state);
      const people = state.residents.length;
      const looks = playSeasons(
        state,
        seasons,
        (petition, season) => (rollBits({ seed: state.seed }, `side-${petition}`, season) & 1) as 0 | 1,
      );
      expectMoneyInvariant(before, state);
      // One a season from the first it can be heard in, none twice, and every one a custom there is.
      const settled = state.meeting.settled;
      expect(settled.length).toBeGreaterThanOrEqual(seasons - 2);
      expect(new Set(settled.map((c) => c.petition)).size).toBe(settled.length);
      for (const c of settled) expect(customById.has(c.id), c.id).toBe(true);
      for (const [i, s] of looks.entries()) {
        const season = `${name}, season ${i + 1}`;
        // No wave of departures: a family in a season is life, and a street of them is not.
        expect(s.left, `${season}: left`).toBeLessThanOrEqual(Math.ceil(s.people * 0.03));
        // No famine: a thin morning happens to a town nobody is minding, three together must not.
        expect(s.thin, `${season}: thin mornings`).toBeLessThan(3);
        expect(s.mood, `${season}: mood`).toBeGreaterThan(65);
      }
      expect(state.residents.length).toBeGreaterThanOrEqual(people);
    },
  );
});

describe('every custom', () => {
  /** A town with everything any petition is about: a baker and an inn, besides what a village has. */
  function town(): WorldState {
    const state = grownTown('village', true);
    state.charter.rank = 'town';
    placeAnywhere(state, 'inn');
    const shop = state.buildings.find((b) => b.trade && b.def !== 'farmstead' && b.stage === 'built')!;
    shop.trade = 'baker';
    return state;
  }

  it('can be reached: each petition is ready to go up in some season of a town that has what it is about', () => {
    const state = town();
    const heard = new Set<string>();
    for (let season = 0; season < 4; season++) {
      state.tick = (52 + season * 6) * 4800;
      const t = readTown(state);
      for (const p of petitions) {
        const c = ready(t, p);
        if (!c) continue;
        heard.add(p.id);
        expect(
          c.briefs.map((b) => b.length),
          `${p.id}: a brief a side`,
        ).toEqual([3, 3]);
      }
    }
    expect([...heard].sort()).toEqual(petitions.map((p) => p.id).sort());
  });
});
