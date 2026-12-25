// Debug only (`?debug&fixture=grown&memories=<spec>`): the grown village with things to remember, for shots
// and for the tests that move a bench. They are written by the sim's own `remember`, with this village's
// people, on days gone by. Parts of a spec are joined with a plus:
//   town          what a village has after two years: a dozen places, most of them with one thing
//   full          the best loved place with five, and with regulars to tell them
//   each          every kind of memory there is, a place to each while there are places
//   bench         two things at the first bench that stands alone, and nothing anywhere else
//   at:<hour>     played on to that hour first
import { KEEPSAKES, memoryKinds } from '@qoti/content';
import {
  createTickCtx,
  remember,
  residentName,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Place,
  type Resident,
  type WorldState,
} from '@qoti/sim';
import { holds, lasts } from '../../../../packages/sim/src/systems/keepsakes/spots';
import { placeIndex } from '../../../../packages/sim/src/systems/places';

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

const TOWN: readonly (readonly [kind: string, place: number])[] = [
  ['newcomers', 0],
  ['first-friend', 0],
  ['proposal', 1],
  ['raid-turned', 2],
  ['festival', 3],
  ['first-evening', 4],
  ['wish', 5],
  ['picnic', 3],
  ['first-sighting', 6],
  ['last-day-of-work', 7],
  ['high-water', 8],
  ['meeting', 9],
  ['tea', 10],
  ['wedding', 1],
  ['captive-taken', 11],
  ['circus', 3],
];
const FULL = ['newcomers', 'first-evening', 'proposal', 'raid-turned', 'wedding'];

export function memoriesFixture(state: WorldState, spec: string): void {
  const parts = spec.split(/[ +]/);
  const ctx = createTickCtx(state);
  const hour = parts.find((p) => p.startsWith('at:'))?.slice(3);
  if (hour) {
    const now = (state.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY;
    let n = (Number(hour) * TICKS_PER_HOUR - now + TICKS_PER_DAY) % TICKS_PER_DAY;
    for (; n > 0; n--) runTick(state, ctx);
  }
  const loved = placeIndex(state)
    .places.filter((p) => p.household === undefined && p.seats > 0 && lasts(state, p))
    .sort((a, b) => b.seats + b.draw - (a.seats + a.draw) || (a.id < b.id ? -1 : 1));
  const grown = state.residents.filter((r) => r.stage !== 'child');
  const today = dayOf(state);
  let turn = 0;
  const near = (p: Place): Resident[] => {
    const at = (r: Resident) => Math.abs((r.tile % 192) - (p.tile % 192)) + Math.abs((r.tile - p.tile) / 192);
    return [...grown].sort((a, b) => at(a) - at(b) || a.id - b.id);
  };
  const write = (kind: string, place: Place, ago: number) => {
    const [a, b] = near(place).slice((turn++ * 2) % 9);
    if (!a || !b) return;
    state.keepsakes.lately = state.keepsakes.lately.map(([k, , times]) => [k, -100, times]);
    const thing = { newcomers: a.family, festival: 'Harvest Supper', wish: 'somewhere to sit' }[kind];
    const words = {
      who: residentName(a),
      other: residentName(b),
      thing:
        thing ??
        { 'first-sighting': 'kingfisher', 'last-day-of-work': 'the sawmill', meeting: 'the bell at ten' }[
          kind
        ] ??
        'the long dry summer',
      n: 6 + (turn % 9),
    };
    remember(state, ctx, place.id, kind, [a.id, b.id], words, { day: Math.max(0, today - ago) });
    const row = state.places.find((r) => r.id === place.id);
    if (row?.memories && !row.regulars)
      row.regulars = near(place)
        .slice(2, 6)
        .map((r, i) => [r.id, 14 - 3 * i]);
  };
  if (parts.includes('town')) for (const [i, [kind, p]] of TOWN.entries()) write(kind, loved[p]!, 44 - 2 * i);
  if (parts.includes('full')) for (const [i, kind] of FULL.entries()) write(kind, loved[0]!, 34 - 7 * i);
  if (parts.includes('each'))
    for (const [i, k] of memoryKinds.entries()) write(k.kind, loved[i % loved.length]!, 3 + i);
  if (parts.includes('bench')) {
    // One that nothing else to sit at stands near enough to take it on.
    const others = (p: Place) =>
      placeIndex(state).places.some((q) => {
        const { tiles, bare } = holds(state, q, p.tile);
        return q.id !== p.id && q.household === undefined && !bare && tiles <= KEEPSAKES.hold;
      });
    const bench = loved.find((p) => p.source === 'seats' && p.def === 'bench' && !others(p));
    if (bench) for (const kind of ['first-evening', 'picnic']) write(kind, bench, 9);
  }
}
