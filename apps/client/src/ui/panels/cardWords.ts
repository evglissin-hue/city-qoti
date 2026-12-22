// The short forms the schematic cards use. A status sentence becomes a chip of a short clause
// (the sentence stays as the chip's tooltip), and a building's kind becomes a glyph (the
// kind's word stays as the glyph's tooltip). Pure, so the card, the peek and the tests share them.
import type { BuildingDef } from '@qoti/content';
import type { PlaceKind } from '@qoti/sim';

export type ChipTone = 'ok' | 'quiet' | 'trouble';

// The owner's word ("we don't have to cut every single word"): the chip says the state and
// why, in a short clause, not three words of shorthand. A long sentence keeps its first clause;
// only the few that run long are rewritten.
const SHORT: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^waiting at the edge of an evening street/i, 'Waiting till 21:00'],
  [/^waiting till 21:00/i, 'Waiting till 21:00'],
  [/^resting: the fields lie ready for spring/i, 'Resting: fields ready for spring'],
  [/^fields lie ready for spring/i, 'Fields ready for spring'],
  // A store it waits for is the news, not that it waits.
  [
    /^output is piling up: (no|every) (.+?)(;|$)/i,
    (m) => `${m[1]!.toLowerCase() === 'no' ? 'No' : 'Every'} ${m[2]!}`,
  ],
  [/^output is piling up/i, 'Output piling up'],
  [/^waiting for inputs/i, 'Waiting for supplies'],
];

/** The longest chip, in words; past it the clause is cut at a word and given an ellipsis. */
export const CHIP_MAX_WORDS = 7;

/** The chip's words: the state and why, as a short clause ("Resting: no fruit"). */
export function chipWords(sentence: string): string {
  const s = sentence.trim().replace(/[.]+$/, '');
  for (const [re, to] of SHORT) {
    const m = s.match(re);
    if (m) return typeof to === 'string' ? to : to(m);
  }
  // The first clause: up to a semicolon, a ", and", or a full stop between sentences.
  const clause = s.split(/;|, and |\. /)[0]!.trim();
  const words = clause.split(/\s+/);
  return words.length > CHIP_MAX_WORDS ? `${words.slice(0, CHIP_MAX_WORDS - 1).join(' ')}\u2026` : clause;
}

/** Quiet for a plain rest or a pause; trouble when something is missing; ok otherwise. */
export function chipTone(sentence: string, trouble: boolean): ChipTone {
  if (
    /^(paused|resting( till spring)?\.?$|shut for the night|hands out on errands|all in order|standing)/i.test(
      sentence.trim(),
    )
  )
    return 'quiet';
  return trouble ? 'trouble' : 'ok';
}

/** The glyph for what a building is: a home, a store, a business, a market, or by its category. */
export function kindGlyph(def: BuildingDef | undefined, trade?: string | null): string {
  if (!def) return 'building';
  if (def.housing) return 'home';
  if (def.storage) return 'stores';
  if (trade) return 'trade';
  if (def.tags?.includes('outlet')) return 'market';
  switch (def.category) {
    case 'home':
      return 'home';
    case 'production':
      return 'trade';
    case 'storage':
      return 'stores';
    case 'service':
      return 'people';
    case 'civic':
      return 'town';
    case 'landmark':
      return 'compass';
    case 'defense':
      return 'guard';
    default:
      return 'building';
  }
}

/** A place's glyph by its first kind. */
export function placeGlyph(kinds: readonly PlaceKind[]): string {
  switch (kinds[0]) {
    case 'eat':
      return 'good:bread';
    case 'view':
      return 'flowers';
    case 'play':
      return 'play';
    case 'meet':
      return 'people';
    case 'walk':
      return 'path';
    default:
      return 'lantern';
  }
}

/** A glyph for a gap the place still has ("a stall would sell to the 14 who come"), by what it is about. */
export function wantGlyph(want: string): string {
  if (/stall|shop|treat|sell/i.test(want)) return 'market';
  if (/seat|bench|sit\b/i.test(want)) return 'people';
  if (/lantern|light|candle/i.test(want)) return 'lantern';
  if (/water|well|fountain/i.test(want)) return 'pond';
  if (/flower|garden|tree|green/i.test(want)) return 'flowers';
  if (/roof|shelter|porch/i.test(want)) return 'home';
  return 'bell';
}
