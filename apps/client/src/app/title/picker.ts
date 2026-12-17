// P12H: the three valleys on offer at New Valley (docs/build/cycle-p12-one-valley.md, P12H). Each is a
// seed and a lean, dealt here on the main thread (cheap: no generation), with its name from the seed
// and its lean's line; the painted map comes later from the card worker (valleyCards.ts). The three
// dealt always differ in lean.
import { content } from '@qoti/content';
import { LEAN_IDS, valleyNameFor, type LeanId } from '@qoti/sim';

/** How many valleys a deal offers. */
export const OFFERED = 3;

export interface ValleyOffer {
  seed: string;
  lean: LeanId;
  /** The valley's name, as the sim will give it (valleyNameFor). */
  name: string;
  /** The lean's one line with the name in it ("Hazelmere: a broad, slow river, ..."). */
  line: string;
  /** The lean's name ("River"). */
  leanName: string;
  /** The goods it is known for, by name. */
  goods: string[];
}

/** One valley offer for a seed and a lean. */
export function offerFor(seed: string, lean: LeanId): ValleyOffer {
  const def = content.leanById.get(lean)!;
  const name = valleyNameFor(seed);
  return {
    seed,
    lean,
    name,
    line: def.line.replace('{valley}', name),
    leanName: def.name,
    goods: def.goods.map((g) => content.goodById.get(g)?.name ?? g),
  };
}

/**
 * Three valleys, each a fresh seed from `seedOf` and a different lean, picked with `rand` (0 to 1;
 * Math.random in the game, a fixed sequence in tests).
 */
export function dealValleys(seedOf: () => string, rand: () => number = Math.random): ValleyOffer[] {
  const leans = [...LEAN_IDS] as LeanId[];
  // A Fisher-Yates shuffle, then the first three.
  for (let i = leans.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [leans[i], leans[j]] = [leans[j]!, leans[i]!];
  }
  return leans.slice(0, OFFERED).map((lean) => offerFor(seedOf(), lean));
}

/** A deal that keeps the offer already picked (back on the step after leaving it) first. */
export function dealAround(
  picked: { seed: string; lean: LeanId } | null,
  seedOf: () => string,
  rand: () => number = Math.random,
): ValleyOffer[] {
  if (!picked) return dealValleys(seedOf, rand);
  const others = dealValleys(seedOf, rand).filter((o) => o.lean !== picked.lean);
  return [offerFor(picked.seed, picked.lean), ...others].slice(0, OFFERED);
}
