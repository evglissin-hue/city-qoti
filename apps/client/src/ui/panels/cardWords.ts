// P4A: the short forms the schematic cards use. A status sentence becomes a chip of at most three
// words (the sentence stays as the chip's tooltip), and a building's kind becomes a glyph (the
// kind's word stays as the glyph's tooltip). Pure, so the card, the peek and the tests share them.
import type { BuildingDef } from '@qoti/content';
import type { PlaceKind } from '@qoti/sim';

export type ChipTone = 'ok' | 'quiet' | 'trouble';

const SHORT: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^nobody works here yet/i, 'No hands'],
  [/^waiting for hands/i, 'No hands'],
  [/^waiting for inputs/i, 'Needs inputs'],
  [/^output is piling up/i, 'Shelves full'],
  [/^no road at the door/i, 'No road'],
  [/^no porters yet/i, 'No porters'],
  [/^in disrepair/i, 'Needs repair'],
  [/^waiting for materials/i, 'Needs materials'],
  [/^waiting for builders/i, 'Needs builders'],
  [/^no mature trees/i, 'No trees'],
  [/^no fields to tend/i, 'No fields'],
  [/^fields lie ready/i, 'Fields resting'],
  [/^coming along nicely/i, 'Coming along'],
  [/^going up/i, 'Going up'],
  [/^resting: the shelves are full/i, 'Shelves full'],
  [/^resting: the fields lie/i, 'Fields resting'],
  [/^resting: no fields/i, 'No fields'],
  [/^resting till spring/i, 'Resting'],
  [/^resting: no ([a-z]+(?: [a-z]+)?)(?: this season|;|,|\.|$)/i, (m) => `Needs ${m[1]!.toLowerCase()}`],
  [/^waiting for a builder/i, 'Needs builders'],
  [/^waiting for (?:\d+ )?(?:more )?([a-z]+(?: [a-z]+)?)(?=[.;:]|$)/i, (m) => `Needs ${m[1]!.toLowerCase()}`],
  [/^waiting at the edge of an evening street/i, 'Waits till 21:00'],
  [/^waiting till 21:00/i, 'Waits till 21:00'],
];

/** The chip's words: a known sentence in its short form, else its first three words. */
export function chipWords(sentence: string): string {
  const s = sentence.trim();
  for (const [re, to] of SHORT) {
    const m = s.match(re);
    if (m) return typeof to === 'string' ? to : to(m);
  }
  return s
    .replace(/[.:]+$/, '')
    .split(/\s+/)
    .slice(0, 3)
    .join(' ');
}

/** Quiet for a plain rest or a pause; trouble when something is missing; ok otherwise. */
export function chipTone(sentence: string, trouble: boolean): ChipTone {
  if (/^(paused|resting( till spring)?\.?$|all in order|standing)/i.test(sentence.trim())) return 'quiet';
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
      return 'hearth';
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
      return 'hearth';
  }
}

/** A glyph for a gap the place still has ("a stall would sell to the 14 who come"), by what it is about. */
export function wantGlyph(want: string): string {
  if (/stall|shop|treat|sell/i.test(want)) return 'market';
  if (/seat|bench|sit\b/i.test(want)) return 'hearth';
  if (/lantern|light|candle/i.test(want)) return 'lantern';
  if (/water|well|fountain/i.test(want)) return 'pond';
  if (/flower|garden|tree|green/i.test(want)) return 'flowers';
  if (/roof|shelter|porch/i.test(want)) return 'home';
  return 'bell';
}
