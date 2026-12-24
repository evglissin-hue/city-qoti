// A Swarm in Town: every morning they go to the thickest flowers in reach that they are not already in, so
// they can be led; and until they are home nobody sits near them.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../../contracts';
import { MAP_SIZE } from '../../../constants';
import { methodOf } from '../../../state/zones';
import { doorOf } from '../../residents/places';
import { roll } from '../../../rng/roll';
import { manhattan, openPlaces, pieceTile, placeName, seasonNow, tagged } from '../measure';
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

/** How many flowers stand on each tile, in the order they were first come to. */
function byTile(all: readonly number[]): Map<number, number> {
  const on = new Map<number, number>();
  for (const t of all) on.set(t, (on.get(t) ?? 0) + 1);
  return on;
}

/** How thick the flowers are round a tile. */
function thickness(on: ReadonlyMap<number, number>, tile: number): number {
  const x = tile % MAP_SIZE;
  let n = 0;
  for (let dx = Math.max(-THICK, -x); dx <= THICK && x + dx < MAP_SIZE; dx++)
    for (let dz = -THICK; dz <= THICK; dz++) n += on.get(tile + dx + dz * MAP_SIZE) ?? 0;
  return n;
}

/** Where they go tomorrow from `at`: the thickest flowers within `reach` steps, not within `drift` of here. */
export function nextFlowers(all: readonly number[], at: number, reach: number, drift: number): number {
  const on = byTile(all);
  let best = at;
  let most = 0;
  for (const t of on.keys()) {
    const d = manhattan(t, at);
    if (d > reach || d <= drift) continue;
    const n = thickness(on, t);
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
    const on = byTile(flowers(state));
    const homes = state.buildings
      .filter(wantsBees)
      .map((b) => doorOf(state, b.id))
      .filter((d) => d >= 0);
    const { index } = seasonNow(state);
    let best: { at: number; home: number } | undefined;
    let most = -1;
    for (const at of on.keys()) {
      // Far enough to be a season's work, near enough to be done in it, and no nearer any home than that.
      if (homes.some((h) => manhattan(at, h) < def.n.start!)) continue;
      const home = homes.find((h) => manhattan(at, h) <= def.n.far!);
      if (home === undefined) continue;
      const n = thickness(on, at) * 100 + roll(state, 'swarm', 100, index, at);
      if (n > most) {
        most = n;
        best = { at, home };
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
      ['next', String(Math.max(0, manhattan(next, u.data[HOME]!) - def.n.close!))],
    ];
  },
};
