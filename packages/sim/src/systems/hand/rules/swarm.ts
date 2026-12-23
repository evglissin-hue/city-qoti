// A Swarm in Town: every morning they go to the thickest flowers in reach that they are not already in, so
// they can be led; and until they are home nobody sits near them.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../../contracts';
import { methodOf } from '../../../state/zones';
import { doorOf } from '../../residents/places';
import { roll } from '../../../rng/roll';
import { chebyshev, manhattan, openPlaces, pieceTile, placeName, seasonNow, tagged } from '../measure';
import { drawAt } from './crowd';
import type { CardRule } from './rule';

/** `data`: where they are, the door of where they should be, and 1 once they are home. */
const AT = 0;
const HOME = 1;
const SETTLED = 2;
/** The hour they are up. */
const MOVES = 6;
/** How far round a flower the others count toward how thick they are there. */
const THICK = 2;

/** Where bees are wanted: at the hives, and in an orchard. */
function wantsBees(b: Building): boolean {
  if (b.stage !== 'built') return false;
  return methodOf(b)?.outputs.some(([g]) => g === 'honey' || g === 'fruit') ?? false;
}

/** "the orchard", "the hives": what it is, rather than what it was built as. */
function calledBy(b: Building | undefined): string {
  const name = b && (content.tradeById.get(b.trade ?? '')?.name ?? content.buildingById.get(b.def)?.name);
  return `the ${(name ?? 'orchard').toLowerCase()}`;
}

function flowers(state: WorldState): number[] {
  return state.decor.filter((d) => tagged(d.def, 'flower')).map(pieceTile);
}

/** How thick the flowers are round a tile. */
function thickness(all: readonly number[], tile: number): number {
  let n = 0;
  for (const t of all) if (chebyshev(t, tile) <= THICK) n++;
  return n;
}

/** Where they go tomorrow from `at`: the thickest flowers within `reach` steps, not within `drift` of here. */
export function nextFlowers(all: readonly number[], at: number, reach: number, drift: number): number {
  let best = at;
  let most = 0;
  for (const t of all) {
    const d = manhattan(t, at);
    if (d > reach || d <= drift) continue;
    const n = thickness(all, t);
    if (n > most || (n === most && t < best)) {
      most = n;
      best = t;
    }
  }
  return best;
}

/** What is near where they have settled, by name. */
function whereabouts(state: WorldState, tile: number): string {
  let best = '';
  let least = Infinity;
  for (const p of openPlaces(state)) {
    const d = manhattan(p.tile, tile);
    if (d < least) {
      least = d;
      best = p.id;
    }
  }
  return placeName(state, best || undefined);
}

export const swarm: CardRule = {
  ask(state, def) {
    const all = flowers(state);
    const homes = state.buildings.filter(wantsBees).map((b) => doorOf(state, b.id));
    const { index } = seasonNow(state);
    let best: { at: number; home: number } | undefined;
    let most = -1;
    for (const at of all) {
      for (const home of homes) {
        if (home < 0) continue;
        const d = manhattan(at, home);
        // Far enough to be a season's work, near enough to be done in it, and no nearer home than that.
        if (d < def.n.start! || d > def.n.far!) continue;
        if (homes.some((h) => h >= 0 && manhattan(at, h) < def.n.start!)) continue;
        const n = thickness(all, at) * 100 + roll(state, 'swarm', 100, index, at);
        if (n > most) {
          most = n;
          best = { at, home };
        }
      }
    }
    return best ? { target: def.n.close!, data: [best.at, best.home, 0] } : null;
  },
  hour(state, _ctx, u, def, hour) {
    if (hour !== MOVES || u.data[SETTLED] || state.hand.season?.laid === seasonNow(state).today) return;
    u.data[AT] = nextFlowers(flowers(state), u.data[AT]!, def.n.reach!, def.n.drift!);
    if (manhattan(u.data[AT]!, u.data[HOME]!) <= def.n.close!) u.data[SETTLED] = 1;
  },
  count: (_state, u) => manhattan(u.data[AT]!, u.data[HOME]!),
  bends(state, u, def) {
    if (u.data[SETTLED]) return [];
    return drawAt(
      openPlaces(state).filter((p) => manhattan(p.tile, u.data[AT]!) <= def.n.near!),
      def.n.sting!,
    );
  },
  words(state, u, def) {
    const home = state.buildings.find((b) => wantsBees(b) && doorOf(state, b.id) === u.data[HOME]);
    const next = nextFlowers(flowers(state), u.data[AT]!, def.n.reach!, def.n.drift!);
    return [
      ['place', whereabouts(state, u.data[AT]!)],
      ['near', String(def.n.near)],
      ['reach', String(def.n.reach)],
      ['home', calledBy(home)],
      ['next', String(manhattan(next, u.data[HOME]!))],
    ];
  },
};
