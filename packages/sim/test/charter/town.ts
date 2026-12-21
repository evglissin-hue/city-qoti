// A Village on the way to Town, for the Town Charter's tests: the threat fixture (a palisade round
// storehouse A, a watchtower, a Watch House, lanterns along lane A, a Watch of five, the dial on
// Standard) on Spring day 2 of year 2, its First Winter weathered and the Village Charter sealed, no
// raid booked. `meetTownGoals` makes every goal on the Town Charter hold; `claimTown` claims it.
import { content } from '@qoti/content';
import { ResidentFlags } from '../../src/constants';
import type { Resident, WorldState } from '../../src/contracts';
import { openSealedCharter, refreshCharter } from '../../src/systems/charter';
import type { SimCtx } from '../../src/turn';
import { offerGoods } from '../market/helpers';
import { tickAt } from '../fixtures/seasonsPlace';
import { threatFixture, type ThreatFixture } from '../fixtures/threat';
import { run } from '../helpers';

/** The Village sealed, the Town Charter not yet on the board (the hourly pass or `openTown` pins it). */
export function sealedVillage(season = 0, day = 2, hour = 10): ThreatFixture {
  const f = threatFixture();
  const s = f.state;
  s.tick = tickAt(1, season, day, hour);
  s.trial = { kind: 'winter', charter: 'village', season: 3, year: 0, status: 'passed', measured: [] };
  s.charter.sealed = ['village'];
  s.threats.scheduled = null;
  s.threats.pressure = 0;
  return f;
}

/** The Town Charter pinned to the board, as the morning after the seal. */
export function openTown(state: WorldState): void {
  openSealedCharter(state, null);
}

/** The Town Charter's goal ids, in order. */
export const TOWN_GOALS = content.charterById.get('town')!.goals.map((g) => g.id);

/**
 * Makes every goal of the Town Charter hold, by the counts the goals read; `except` names one goal
 * to leave short. Residents are counted, not simulated: use this with the board's own passes, not
 * with a played day.
 */
export function meetTownGoals(state: WorldState, except?: string): void {
  const goal = (id: string) => content.charterById.get('town')!.goals.find((g) => g.id === id)!.target;
  const want = (id: string) => (id === except ? 0 : goal(id));
  // 120 residents, 40 of them Craftsfolk: the fixture's sixty, and copies of them to count.
  const base = [...state.residents];
  const total = except === 'residents' ? base.length : goal('residents');
  for (let i = 0; state.residents.length < total; i++)
    state.residents.push({ ...base[i % base.length]!, id: state.nextId++ } as Resident);
  let crafts = 0;
  for (const r of state.residents) {
    r.tier = crafts < want('craftsfolk') ? 'craftsfolk' : 'settler';
    crafts++;
  }
  state.hearth.discovered = content.patterns.slice(0, want('patterns')).map((p, i) => ({
    pattern: p.id,
    tick: i,
    seat: 0,
    together: false,
    anchor: 0,
  }));
  state.seasons.bestStars = want('festival');
  const food = ['bread', 'vegetables', 'fruit', 'fish', 'cheese'].slice(0, want('food'));
  const wares = ['cloth', 'candles'].slice(0, want('wares'));
  for (const h of state.households) h.seen = new Array<number>(content.goods.length).fill(-1);
  offerGoods(state, [...food, ...wares]);
  const adults = state.residents.filter((r) => r.stage === 'adult' && !state.watch.members.includes(r.id));
  while (state.watch.members.length < want('watch')) state.watch.members.push(adults.shift()!.id);
  state.watch.members.sort((a, b) => a - b);
  if (except === 'watch') state.watch.members = state.watch.members.slice(0, goal('watch') - 1);
  const master = content.masters[0]!;
  for (const r of state.residents) delete r.mastery;
  if (except !== 'master') {
    const r = state.residents.find((x) => x.stage === 'adult')!;
    r.mastery = master.of;
    r.flags |= ResidentFlags.master;
  }
  state.townBook.pages = Array.from({ length: want('pages') }, (_, i) => ({
    id: state.nextId++,
    kind: 'specialty' as const,
    def: `page-${i}`,
    place: '' as never,
    name: `Page ${i}`,
    day: 0,
    seats: [0 as const],
    leaning: 'hearth' as never,
  })) as never;
  // What is on offer is worked out once a tick (the market's memo): the board reads it a tick on.
  state.tick += 1;
  refreshCharter(state, null);
}

/** Every goal met and the Town claimed by seat 0; returns the claim's events. */
export function claimTown(state: WorldState): SimCtx {
  if (state.charter.charter !== 'town') openTown(state);
  meetTownGoals(state);
  return run(state, { t: 'charter.claim' });
}
