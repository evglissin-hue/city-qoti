// The three valleys on offer at New Valley (docs/build/cycle-p12-one-valley.md, P12H). Each is a
// seed and a lean, dealt here on the main thread (cheap: no generation), with its name from the seed
// and its lean's line; the painted map comes later from the card worker (valleyCards.ts). The three
// dealt always differ in lean.
import { content } from '@qoti/content';
import { LEAN_IDS, valleyNameFor, type LeanId } from '@qoti/sim';
import { leanCopy } from './leanCopy';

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
  /** What is easy here, and what has to be minded. */
  good: string;
  mind: string;
  /** The first few things there are to do in a valley of its kind, as the first days have them. */
  first: string[];
}

/** What the sheet under the cards says of a valley: a card's, or one with no lean. */
export type ValleyWords = Pick<ValleyOffer, 'good' | 'mind' | 'first'> & { lean?: LeanId; kind: string };

/** How many of the first things a valley on offer names. */
const FIRST_NAMED = 3;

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
    good: def.good,
    mind: def.mind,
    first: firstThings(lean),
  };
}

/** The sheet's words for a card, or for the ordinary valley that stands until one is picked. */
export function wordsFor(offer: ValleyOffer | null): ValleyWords {
  if (offer) return { ...offer, kind: leanCopy.kinds[offer.lean] };
  const { kind, good, mind } = leanCopy.ordinary;
  return { kind, good, mind, first: firstThings('ordinary') };
}

/**
 * The titles of the first tasks in a valley of this kind (`content.guide.lists`), less the one they all begin with:
 * what the first family asks for is theirs to say, as they come in.
 */
function firstThings(kind: LeanId | 'ordinary'): string[] {
  const { lists, steps } = content.guide;
  return (lists?.[kind] ?? [])
    .filter((id) => id !== 'first-wish')
    .slice(0, FIRST_NAMED)
    .map((id) => steps.find((s) => s.id === id)?.title ?? '')
    .filter(Boolean);
}

/** Seeds tried for a valley whose name another on the table already has. */
const RENAMES = 12;

/** A valley of this lean whose name none of `beside` has: two Mossdales side by side are one too many. */
function offerBeside(beside: readonly ValleyOffer[], seedOf: () => string, lean: LeanId): ValleyOffer {
  let offer = offerFor(seedOf(), lean);
  for (let n = 0; n < RENAMES && beside.some((o) => o.name === offer.name); n++)
    offer = offerFor(seedOf(), lean);
  return offer;
}

/**
 * Three valleys, each a fresh seed from `seedOf` and a different lean, picked with `rand` (0 to 1;
 * Math.random in the game, a fixed sequence in tests). None shares its name or its lean with another, or with `kept`.
 */
export function dealValleys(
  seedOf: () => string,
  rand: () => number = Math.random,
  kept: readonly ValleyOffer[] = [],
): ValleyOffer[] {
  const leans = [...LEAN_IDS] as LeanId[];
  // A Fisher-Yates shuffle, then the first three.
  for (let i = leans.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [leans[i], leans[j]] = [leans[j]!, leans[i]!];
  }
  const offers = [...kept];
  for (const lean of leans) {
    if (offers.length >= OFFERED) break;
    if (!offers.some((o) => o.lean === lean)) offers.push(offerBeside(offers, seedOf, lean));
  }
  return offers;
}

/** A deal that keeps the offer already picked (back on the step after leaving it) first. */
export function dealAround(
  picked: { seed: string; lean: LeanId } | null,
  seedOf: () => string,
  rand: () => number = Math.random,
): ValleyOffer[] {
  return dealValleys(seedOf, rand, picked ? [offerFor(picked.seed, picked.lean)] : []);
}
