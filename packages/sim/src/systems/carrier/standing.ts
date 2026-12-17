// P12I: a good's standing (docs/build/cycle-p12-one-valley.md, The trade page). Each good counts the
// units the town ever shipped out of the valley (`carrier.shipped`: the cart's, the boat's and the
// buyer's cart's sales alike), and its standing is that count, doubled for a good the valley leans to
// and doubled again for a master's good, read whenever it is asked (never saved, never fading):
//
// - At ASKED_FOR a good is **asked for** by name: the cart sells it at the neighbor's full price (the
//   specialties' rule, widened: `cartPercent`), and the neighbors' commissions may name it.
// - At KNOWN_FOR the town's top two goods (by standing, ties to the lower good index) are what it is
//   **known for**: with a Trading Post, a buyer's cart takes BUYER_UNITS a day of them outside the
//   cart's room, BUYER_LIVELY_UNITS when the last closed evening drew BUYER_LIVELY_FOLK folk to a
//   place within BUYER_LIVELY_REACH tiles of the post.
//
// The multipliers apply at read time to the whole count, from what the good is (a lean good, a
// master's good), not from who made each unit: a valley's standing is a pure function of `shipped`
// and its lean, so a seat that joins reads the same page.
import { content } from '@qoti/content';
import { RANKS } from '../../constants';
import type { WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { leanDef } from '../../state/lean';
import { isMasterGood } from '../../state/masters';

/** Standing at which a good is asked for by name _(tune)_. */
export const ASKED_FOR = 150;
/** Standing at which a good can be one the town is known for _(tune)_. */
export const KNOWN_FOR = 600;
/** Goods the town can be known for at once. */
export const KNOWN_MAX = 2;
/** A unit of a good the valley leans to counts this many times, and a master's good this many again _(tune)_. */
export const LEAN_FACTOR = 2;
export const MASTER_FACTOR = 2;
/** The buyer's cart: units a day, and with a lively place by the Trading Post _(tune)_. */
export const BUYER_UNITS = 8;
export const BUYER_LIVELY_UNITS = 16;
/** Folk the last closed evening drew to one place, and the tiles from the post it may stand in _(tune)_. */
export const BUYER_LIVELY_FOLK = 20;
export const BUYER_LIVELY_REACH = 6;
// (The buyer's reading of the evening is in buyer.ts: it reads the place index, which this light
// module, read by the cart's prices, must not pull in.)
/** Goods that may be put first, by rank in RANKS order (none in a Hamlet) _(tune)_. */
export const FIRST_BY_RANK = [0, 2, 3, 3, 3] as const;

/** The valley's lean goods as a flag a good (memoized by lean id: content is fixed). */
const LEAN_FLAGS = new Map<string, boolean[]>();

function leanFlags(state: WorldState): boolean[] | null {
  const def = leanDef(state);
  if (!def) return null;
  let flags = LEAN_FLAGS.get(def.id);
  if (!flags) {
    flags = content.goods.map((g) => def.goods.includes(g.id));
    LEAN_FLAGS.set(def.id, flags);
  }
  return flags;
}

/** True for a good the valley leans to. */
export function isLeanGood(state: WorldState, good: number): boolean {
  return leanFlags(state)?.[good] === true;
}

/** What one unit of a good shipped counts for: 1, doubled for a lean good, doubled again for a master's. */
export function standingFactor(state: WorldState, good: number): number {
  return (isLeanGood(state, good) ? LEAN_FACTOR : 1) * (isMasterGood(good) ? MASTER_FACTOR : 1);
}

/** A good's standing from a count of units shipped (the saved one unless `shipped` is given). */
export function standingOf(state: WorldState, good: number, shipped?: readonly number[]): number {
  const n = (shipped ?? state.carrier.shipped)[good] ?? 0;
  return n > 0 ? n * standingFactor(state, good) : 0;
}

/** The good is asked for by name: its standing is at ASKED_FOR or more. */
export function askedFor(state: WorldState, good: number, shipped?: readonly number[]): boolean {
  const n = (shipped ?? state.carrier.shipped)[good] ?? 0;
  // Cheap first: most goods have shipped too little to be asked for at any factor.
  if (n * LEAN_FACTOR * MASTER_FACTOR < ASKED_FOR) return false;
  return standingOf(state, good, shipped) >= ASKED_FOR;
}

/**
 * The goods the town is known for: the top KNOWN_MAX at KNOWN_FOR or more, richest standing first,
 * ties to the lower good index. Empty for most valleys.
 */
export function knownFor(state: WorldState, shipped?: readonly number[]): number[] {
  const row = shipped ?? state.carrier.shipped;
  const out: [good: number, standing: number][] = [];
  for (let g = 0; g < row.length; g++) {
    if ((row[g] ?? 0) * LEAN_FACTOR * MASTER_FACTOR < KNOWN_FOR) continue;
    const s = standingOf(state, g, row);
    if (s >= KNOWN_FOR) out.push([g, s]);
  }
  out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return out.slice(0, KNOWN_MAX).map(([g]) => g);
}

/** Goods that may be put first at the valley's rank (0 in a Hamlet or a creative valley). */
export function firstLimit(state: WorldState): number {
  if (!isStandard(state)) return 0;
  return FIRST_BY_RANK[Math.max(0, RANKS.indexOf(state.charter.rank))] ?? 0;
}
