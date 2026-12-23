// Wet Paint: a run of homes side by side with walls somebody chose, no two neighbors alike.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../../contracts';
import { buildingRect } from '../../../conditions/geo';
import { homes } from '../measure';
import type { CardRule } from './rule';

/** A home as a street has it: which way it faces, where its front is, and where it starts and ends along it. */
interface Front {
  b: Building;
  rot: number;
  front: number;
  from: number;
  to: number;
}

function frontOf(b: Building): Front {
  const [x0, z0, x1, z1] = buildingRect(b, content.buildingById.get(b.def));
  // Even turns face along z, odd ones along x: neighbors stand along the other.
  const sideways = b.rot % 2 === 0;
  const front = b.rot === 0 ? z1 : b.rot === 2 ? z0 : b.rot === 1 ? x1 : x0;
  return { b, rot: b.rot, front, from: sideways ? x0 : z0, to: sideways ? x1 : z1 };
}

function wall(b: Building): string | undefined {
  const w = b.custom?.wall;
  return typeof w === 'string' ? w : undefined;
}

/**
 * The longest run of homes side by side, first to last, of those that will do and with neighbors that may
 * stand together: the same way round, fronts in line, and no more than `gap` between them.
 */
function longest(
  state: WorldState,
  gap: number,
  does: (b: Building) => boolean,
  together: (a: Building, b: Building) => boolean,
): Building[] {
  const all = homes(state)
    .filter(({ b }) => does(b))
    .map(({ b }) => frontOf(b))
    .sort((a, b) => a.rot - b.rot || a.from - b.from || a.b.id - b.b.id);
  // The run that ends at each home: one more than the longest that ends at a neighbor before it.
  const runs = new Array<number>(all.length).fill(1);
  const before = new Array<number>(all.length).fill(-1);
  let end = -1;
  for (let i = 0; i < all.length; i++) {
    const f = all[i]!;
    for (let j = 0; j < i; j++) {
      const e = all[j]!;
      if (e.rot !== f.rot || Math.abs(e.front - f.front) > 1 || runs[j]! < runs[i]!) continue;
      const between = f.from - e.to - 1;
      if (between < 0 || between > gap || !together(e.b, f.b)) continue;
      runs[i] = runs[j]! + 1;
      before[i] = j;
    }
    if (end < 0 || runs[i]! > runs[end]!) end = i;
  }
  const out: Building[] = [];
  for (let i = end; i >= 0; i = before[i]!) out.unshift(all[i]!.b);
  return out;
}

/** The longest run of painted homes, no two neighbors alike. */
export function paintedRow(state: WorldState, gap: number): Building[] {
  return longest(
    state,
    gap,
    (b) => wall(b) !== undefined,
    (a, b) => wall(a) !== wall(b),
  );
}

/** The longest row there could be here, whatever its colors. */
export function longestRow(state: WorldState, gap: number): Building[] {
  return longest(
    state,
    gap,
    () => true,
    () => true,
  );
}

export const wetPaint: CardRule = {
  ask(state, def) {
    const target = Math.max(def.n.homes!, paintedRow(state, def.n.gap!).length + 2);
    const row = longestRow(state, def.n.gap!);
    if (row.length < target) return null;
    // Somebody who lives in the middle of the likeliest street, for whoever asks to be shown it.
    const middle = row[row.length >> 1]!.id;
    const home = state.households.find((h) => h.homeId === middle && h.members.length > 0);
    return { target, data: [], ...(home && { who: [home.members[0]!] }) };
  },
  count: (state, _u, def) => paintedRow(state, def.n.gap!).length,
  live: true,
};
