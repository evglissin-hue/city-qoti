// Who a villager looks like (docs/spec/17-presentation.md, Residents on screen). The villagers
// are people: skin, hair color and hair style come from a hash of the household's family name with a
// small step per person, so kin look alike; build, height, a beard and the rest come from the
// person's own id. Pure numbers and words (no three.js), so the figure in the valley and the portrait
// in the interface read the same function and can never disagree.

/** The six heads of hair the figure is made with (a thinning crown is `bald` on a short style). */
import type { FigureShape } from '../figureShape';

export type HairStyle = 'bob' | 'braid' | 'bun' | 'crop' | 'curls' | 'part';
export const HAIR_STYLES: readonly HairStyle[] = ['bob', 'braid', 'bun', 'crop', 'curls', 'part'];
export type Build = 'slight' | 'middling' | 'stout';
/** What a person's build and years make of the body (figureShape.ts), before their own small differences. */
const BUILD_SHAPE: Record<Build, Pick<FigureShape, 'shoulders' | 'waist' | 'hips' | 'limbs' | 'belly'>> = {
  slight: { shoulders: -0.25, waist: -0.35, hips: -0.3, limbs: -0.4, belly: 0 },
  middling: { shoulders: 0, waist: 0, hips: 0, limbs: 0, belly: 0.1 },
  stout: { shoulders: 0.3, waist: 0.75, hips: 0.4, limbs: 0.5, belly: 0.75 },
};
export type Beard = 'none' | 'mustache' | 'beard';

/** Skin tones, light to deep (sRGB hex): painted figurine skin, warm and matte. */
export const SKIN_TONES: readonly number[] = [0xf2d2ba, 0xe8bf9f, 0xd9a47c, 0xc0895c, 0x9a6844, 0x70492f];
/** Hair colors, dark to fair (sRGB hex): black, dark brown, brown, chestnut, auburn, ginger, dark blond, blond. */
export const HAIR_COLORS: readonly number[] = [
  0x221c19, 0x3b2a20, 0x5b3e29, 0x7b4b2b, 0x91492a, 0xb66430, 0xa5824f, 0xd0ae69,
];
/** Elders' hair. */
export const HAIR_GREY = 0x9a968e;
export const HAIR_WHITE = 0xe2ded4;

/**
 * The seven folk's colors (sRGB hex), by the sim's species id: muted, as a dyer would get from plants.
 * A folk shows only as a neckerchief or a scarf in its color.
 */
export const FOLK_COLORS: Readonly<Record<string, number>> = {
  badger: 0x5c6c88, // Hillfolk: slate blue
  fox: 0xb4603a, // Marketfolk: madder rust
  hedgehog: 0x7d8a4c, // Hedgefolk: moss
  mouse: 0xc48a8e, // Lanefolk: dusty rose
  otter: 0x3f8589, // Riverfolk: river teal
  rabbit: 0xd0a648, // Meadowfolk: weld yellow
  squirrel: 0x85587a, // Woodfolk: elderberry plum
};
/** The folk color for a species id (an unknown id takes the Meadowfolk's). */
export function folkColor(species: string): number {
  return FOLK_COLORS[species] ?? FOLK_COLORS.rabbit!;
}

export interface PersonLook {
  /** Skin and hair (sRGB hex, from SKIN_TONES and HAIR_COLORS, or grey or white for an elder). */
  skin: number;
  hair: number;
  style: HairStyle;
  build: Build;
  beard: Beard;
  /** A thinning crown: the top of a short style is gone, the sides and back stay. */
  bald: boolean;
  /** Dressed and coiffed as a woman or a girl (else as a man or a boy). */
  woman: boolean;
  /** Height against the stage's own, 0.97 to 1.03. */
  height: number;
  /** What the body is like under its clothes. */
  shape: FigureShape;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A number in [0, 1) from two integers (a key and a salt). */
function roll(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// Given names that say who wears them (the content's lists are mostly plants, crumbs and rivers,
// which say nothing and fall to the hash). Lower case.
const WOMEN: ReadonlySet<string> = new Set(
  (
    'agatha dorcas elspeth hilda ida mabel mildred morwen prudence rosamund ursula winifred beatrix constance ' +
    'cordelia florence gertrude imogen margery matilda theodora hortense amber celeste ember ginger isadora juno ' +
    'marigold odette ottilie saffron scarlett sienna tawny wilhelmina aurelia henna jasmine margot rosalind ' +
    'seraphina sorcha zinnia briony hettie holly priscilla tuppence betony bea clementine dot flora hattie lettice ' +
    'lottie maisie millie nell peg pippa poppy posy tansy tilly ginny ottoline hester pansy tibby coral delphine ' +
    'isla marina moira nerys ondine tamsin willa cerys maren meri nia rhian selkie islay corrie bluebell buttercup ' +
    'cicely clover daisy fern fleur hazel heather honey ivy juniper lavender linnet primrose rosie rue sweetpea ' +
    'violet angelica calendula dahlia eglantine freesia iris lilac peony rosemary verbena wisteria celandine ' +
    'primula myrtle noisette willow laurel mother'
  ).split(' '),
);
const MEN: ReadonlySet<string> = new Set(
  (
    'barnaby bertram brock cuthbert edmund gideon godfrey humphrey jasper magnus percival reginald silas thaddeus ' +
    'tobias walter aldous ambrose archibald augustus benedict clement cyril dunstan eustace harold horace leopold ' +
    'lionel neville oswald rupert septimus wilfred algernon basil cassius dashiell felix lysander monty rafferty ' +
    'rufus sterling corin cosimo flint ignatius leander lucian maxim quentin raffles valentine xavier hob ' +
    'thornbury eddy finn lochlan osric wade wendell caspian dewi dylan ferris galen rhys wilbur bartholomew ' +
    'filbert sylvester timothy rusty bramwell wilder oakley ansel'
  ).split(' '),
);

/** The hair colors a family of a skin tone draws from (indices into HAIR_COLORS). */
const HAIR_BY_SKIN: readonly (readonly number[])[] = [
  [1, 2, 3, 4, 5, 6, 7, 7],
  [0, 1, 2, 3, 4, 5, 6, 7],
  [0, 1, 1, 2, 2, 3, 4, 6],
  [0, 0, 1, 1, 2, 3],
  [0, 0, 1, 1, 2],
  [0, 0, 0, 1],
];

function pick<T>(r: number, options: readonly (readonly [T, number])[]): T {
  let total = 0;
  for (const [, w] of options) total += w;
  let at = r * total;
  for (const [v, w] of options) {
    at -= w;
    if (at < 0) return v;
  }
  return options[options.length - 1]![0];
}

/**
 * A person's look, the same every time for the same id, family name, life stage and given name.
 * Kin share a skin tone and a hair color within a step, and often the curl of their hair. `given` is
 * optional but pass it wherever it is known (the figure does): an Agatha is then never bearded.
 */
export function personLook(id: number, family: string, stage = 'adult', given?: string): PersonLook {
  const fam = hashString(family.toLowerCase());
  const child = stage === 'child';
  const elder = stage === 'elder';
  // Skin: the family's tone, a step lighter or deeper for about four in ten.
  const base = Math.floor(roll(fam, 1) * SKIN_TONES.length);
  const sr = roll(id, 2);
  const skinAt = Math.min(SKIN_TONES.length - 1, Math.max(0, base + (sr < 0.2 ? -1 : sr > 0.8 ? 1 : 0)));
  // Hair: the family's color among those its skin tone goes with, a step either way for half.
  const hairs = HAIR_BY_SKIN[base]!;
  const hb = Math.floor(roll(fam, 3) * hairs.length);
  const hr = roll(id, 4);
  const hairAt = hairs[Math.min(hairs.length - 1, Math.max(0, hb + (hr < 0.25 ? -1 : hr > 0.75 ? 1 : 0)))]!;
  const hair = elder ? (roll(id, 5) < 0.55 ? HAIR_GREY : HAIR_WHITE) : HAIR_COLORS[hairAt]!;
  const name = given?.toLowerCase() ?? '';
  const woman = WOMEN.has(name) ? true : MEN.has(name) ? false : roll(id, 6) < 0.5;
  // Curls run in families.
  const curly = roll(fam, 7) < 0.24 ? 0.55 : 0.07;
  const sr2 = roll(id, 8);
  let style: HairStyle;
  if (sr2 < curly) style = 'curls';
  else {
    const r = (sr2 - curly) / (1 - curly);
    if (woman) {
      style = child
        ? pick(r, [
            ['braid', 0.45],
            ['bob', 0.4],
            ['bun', 0.15],
          ] as const)
        : elder
          ? pick(r, [
              ['bun', 0.55],
              ['bob', 0.3],
              ['braid', 0.15],
            ] as const)
          : pick(r, [
              ['bun', 0.3],
              ['braid', 0.36],
              ['bob', 0.34],
            ] as const);
    } else
      style = pick(r, [
        ['crop', 0.55],
        ['part', 0.45],
      ] as const);
  }
  const br = roll(id, 9);
  let beard: Beard = 'none';
  if (!woman && !child) {
    const [full, stache] = elder ? [0.45, 0.22] : stage === 'young' ? [0.14, 0.1] : [0.3, 0.2];
    beard = br < full ? 'beard' : br < full + stache ? 'mustache' : 'none';
  }
  const bald = !woman && !child && roll(id, 10) < (elder ? 0.45 : stage === 'young' ? 0 : 0.08);
  // Build: a family leans stout or slight; children are never stout.
  const lean = roll(fam, 11);
  const b = roll(id, 12) * 0.75 + lean * 0.25;
  const build: Build = b < 0.33 ? 'slight' : b < (child ? 2 : 0.74) ? 'middling' : 'stout';
  const own = (salt: number): number => (roll(id, salt) - 0.5) * 0.5;
  const as = BUILD_SHAPE[build];
  const clamp = (v: number, lo = -1): number => Math.min(1, Math.max(lo, v));
  const shape: FigureShape = child
    ? {
        shoulders: clamp(-0.6 + own(14)),
        waist: clamp(0.25 + own(15)),
        hips: clamp(-0.45 + own(16)),
        limbs: clamp(-0.1 + own(17)),
        bust: 0,
        belly: clamp(0.2 + own(18) * 0.5, 0),
      }
    : {
        shoulders: clamp(as.shoulders + (woman ? -0.6 : 0.4) - (elder ? 0.25 : 0) + own(14)),
        waist: clamp(as.waist + (woman ? -0.45 : 0.15) + (elder ? 0.25 : 0) + own(15)),
        hips: clamp(as.hips + (woman ? 0.5 : -0.4) + own(16)),
        limbs: clamp(as.limbs + (woman ? -0.4 : 0.1) - (elder ? 0.15 : 0) + own(17)),
        bust: woman ? clamp(0.55 + own(18) + (build === 'stout' ? 0.25 : 0), 0) : 0,
        belly: clamp(as.belly + (elder ? 0.2 : 0) + (stage === 'young' ? -0.15 : 0) + own(19) * 0.6, 0),
      };
  return {
    skin: SKIN_TONES[skinAt]!,
    hair,
    style,
    build,
    beard,
    bald,
    woman,
    height: 0.97 + 0.06 * roll(id, 13),
    shape,
  };
}
