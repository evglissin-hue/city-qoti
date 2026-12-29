// Residents: the villagers, people from one parametric body (docs/spec/17-presentation.md,
// "Residents on screen"). A person in miniature, about 0.27 tall and six and a half heads high:
// a head with a brow, a nose and a jaw under hair in locks, a neck, sloping shoulders, a chest and a
// waist, arms that bend at the elbow and end in hands with a thumb, legs that bend at the knee and
// stand in shoes that turn at the ankle. Skin, hair and clothes are tinted per
// instance (see rig.ts paint channels), so one body and six heads of hair serve the whole town at
// each level of detail. Hats, aprons, coats and scarves are separate meshes worn on top, by job,
// tier and weather. Who looks like what is `personLook` (people.ts).
import { type FigureShape } from '../figureShape';
import { seeded, type V3 } from '../geometry';
import { palette } from '../palette';
import type { RigBuilder } from '../rig';
import { body, buildDot, buildSimple, longHair, tailoring } from './figureBody';
import { BRASS, CHILD_HEAD, CHILD_HEAD_ROUND, made, type Make, type Tints } from './figureForm';
import { head } from './figureHead';
import { type Beard, type Build, FOLK_COLORS, type HairStyle, personLook } from './people';
import { type Kit } from './types';
import { type BufferGeometry } from 'three';

export { HAND_UP } from './instruments';
export { longHair } from './figureBody';
export { HAND_R, trunkLift, WAIST_Y } from './figureForm';
export { PROP_KINDS, propGeometry, type PropKind, ROPE_SPAN, SAWHORSE } from './figureProps';
export {
  CARRY_AT,
  CARRY_SCALE,
  extraGeometry,
  HAT_SEAT,
  hatMatrix,
  headMatrix,
  POLE_CARRY,
  POLE_GRIP,
  POLE_LIFT,
  POLE_REACH,
  POLE_TIP,
  ridesHead,
} from './wardrobe';

export type SpeciesId = 'badger' | 'fox' | 'hedgehog' | 'mouse' | 'otter' | 'rabbit' | 'squirrel';

/** `near` is the full figure at a finer make, with the small things only a close look earns. */
export type ResidentDetail = 'full' | 'near' | 'simple' | 'dot';

export type HatKind =
  | 'baker'
  | 'beret'
  | 'boater'
  | 'bonnet'
  | 'bowler'
  | 'cap'
  | 'captain'
  | 'felt'
  | 'knit'
  | 'souwester'
  | 'straw'
  | 'top'
  | 'wide';

/**
 * Story characters' signature pieces (a satchel, a long scarf, goggles, a lute, a shawl) and
 * the sling a parent carries a baby in. A coat's skirts (the body wears its sleeves).
 */
export type ExtraKind =
  | 'apron'
  | 'bouquet'
  | 'bow'
  | 'buttonhole'
  | 'cloak'
  | 'coat'
  | 'crown'
  | 'goggles'
  | 'hood'
  | 'kerchief'
  | 'lantern'
  | 'longscarf'
  | 'lute'
  | 'overalls'
  | 'pole'
  | 'sack'
  | 'satchel'
  | 'scarf'
  | 'shawl'
  | 'skirt'
  | 'sling'
  | 'staff'
  | `hat:${HatKind}`;

/**
 * The sim's seven species ids. P9 (owner, 2026-12-09): the villagers are people and the ids name
 * the seven folk (Hillfolk, Marketfolk, ...); a folk shows only as a neckerchief in its color.
 */
export const SPECIES_IDS: readonly SpeciesId[] = [
  'badger',
  'fox',
  'hedgehog',
  'mouse',
  'otter',
  'rabbit',
  'squirrel',
];

export const HAT_KINDS: readonly HatKind[] = [
  'baker',
  'beret',
  'boater',
  'bonnet',
  'bowler',
  'cap',
  'captain',
  'felt',
  'knit',
  'souwester',
  'straw',
  'top',
  'wide',
];

export const EXTRA_KINDS: readonly ExtraKind[] = [
  'apron',
  'bouquet',
  'bow',
  'buttonhole',
  'cloak',
  'coat',
  'crown',
  'goggles',
  'hood',
  'kerchief',
  'lantern',
  'longscarf',
  'lute',
  'overalls',
  'pole',
  'sack',
  'satchel',
  'scarf',
  'shawl',
  'skirt',
  'sling',
  'staff',
  ...HAT_KINDS.map((h) => `hat:${h}` as const),
];

interface SpeciesArt {
  /** The folk's color (people.ts FOLK_COLORS): the neckerchief or scarf one of them wears. */
  folk: number;
  /** The head of hair and the beard of the whole figure `residentGeometry` gives this id (stills, tests). */
  style: HairStyle;
  beard: Beard;
}

/**
 * What is left of the species tables: each folk's color, and a head for the whole figure that
 * `residentGeometry(id)` returns, so the seven ids between them show every head of hair.
 */
export const SPECIES_ART: Record<SpeciesId, SpeciesArt> = {
  badger: { folk: FOLK_COLORS.badger!, style: 'part', beard: 'beard' },
  fox: { folk: FOLK_COLORS.fox!, style: 'bob', beard: 'none' },
  hedgehog: { folk: FOLK_COLORS.hedgehog!, style: 'curls', beard: 'none' },
  mouse: { folk: FOLK_COLORS.mouse!, style: 'bun', beard: 'none' },
  otter: { folk: FOLK_COLORS.otter!, style: 'crop', beard: 'mustache' },
  rabbit: { folk: FOLK_COLORS.rabbit!, style: 'braid', beard: 'none' },
  squirrel: { folk: FOLK_COLORS.squirrel!, style: 'crop', beard: 'none' },
};

export function isSpecies(id: string): id is SpeciesId {
  return (SPECIES_IDS as readonly string[]).includes(id);
}

/** The whole body and head at the full level or the near one. */
function buildFigure(b: RigBuilder, style: HairStyle | null, mk: Make, withBody = true): void {
  if (withBody) {
    body(b, mk);
    if (mk.near) tailoring(b);
  }
  if (style) head(b, style, mk);
}

/**
 * The body the game draws under a head: at the full and near levels the figure below the chin
 * (its second tint the legs' cloth, its sleeve and waistcoat switched, see PAINT); at the simple
 * level and as a dot the whole far figure (`long` for hair below the ears, `child` for a child's
 * bigger head), whose second tint is its hair and its legs' cloth together (`packFurPair`).
 */
export function bodyGeometry(detail: ResidentDetail = 'full', long = false, child = false): BufferGeometry {
  if (detail === 'dot') return made(detail, (b) => buildDot(b, true));
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, long, true, child));
  return made(detail, (b) =>
    buildFigure(b, null, { near: detail === 'near', parts: true, beard: 'none', bald: false }),
  );
}

/**
 * A head with its hair for the game (rig group head, so it turns and nods on the body's neck).
 * Its tints are skin and hair; its instance color switches the beard (r), the mustache (g) and the
 * crown's hair (b) on at 1 and off at 0 (see `headSwitches`).
 */
export function headGeometry(style: HairStyle, detail: 'full' | 'near' = 'full'): BufferGeometry {
  return made(detail, (b) =>
    buildFigure(b, style, { near: detail === 'near', parts: true, beard: 'none', bald: false }, false),
  );
}

/**
 * A head's instance color for a beard and a thinning crown (r, g, b as `headGeometry` reads them: worn from a half
 * up). Two more things ride in what a half leaves room for: a woman's bare lip is a quarter instead of nothing, which
 * is how the near level knows to draw her a woman's face (facePaint.ts), and a crown of hair under a hat is three
 * quarters instead of one, and lies flat there (`underHat` in headForm.ts).
 */
export function headSwitches(beard: Beard, bald: boolean, woman = false, hatted = false): V3 {
  return [beard === 'beard' ? 1 : 0, beard !== 'none' ? 1 : woman ? 0.25 : 0, bald ? 0 : hatted ? 0.75 : 1];
}

/** `headSwitches` for a look as it is dressed. */
export function headTint(look: Pick<ResidentLook, 'bald' | 'beard' | 'extras' | 'woman'>): V3 {
  // (A hood has room for hair as it is, and shows the front of it.)
  const hatted = look.extras.some((e) => e.kind.startsWith('hat:'));
  return headSwitches(look.beard, look.bald, look.woman, hatted);
}

/**
 * The color of a look's hair from afar (the far figure's and the dot's hair tint). A thinning
 * crown is skin from above, which is where the players look from, so a bald head is bald at every
 * level and not a dark cap of hair once the camera pulls back.
 */
export function farHair(look: Pick<ResidentLook, 'bald' | 'skin' | 'hair'>): number {
  return look.bald ? look.skin : look.hair;
}

/**
 * One whole figure with a head of hair, for stills, the gallery and tests: tints skin and hair,
 * the instance color its shirt, its trousers that cloth a good deal darker, sleeves rolled. With
 * `tints` they are baked in, for a figure drawn with a plain material.
 */
export function figureGeometry(
  style: HairStyle,
  detail: ResidentDetail = 'full',
  opts: { beard?: Beard; bald?: boolean; tints?: Tints } = {},
): BufferGeometry {
  if (detail === 'dot') return made(detail, buildDot, opts.tints);
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, longHair(style)), opts.tints);
  return made(
    detail,
    (b) =>
      buildFigure(b, style, {
        near: detail === 'near',
        parts: false,
        beard: opts.beard ?? 'none',
        bald: opts.bald ?? false,
        still: opts.tints !== undefined,
      }),
    opts.tints,
  );
}

/**
 * Geometry for a whole figure by the sim's species id (a folk), with `paint` and `rig` attributes for
 * the resident material. Every id is a person; the id picks one of the heads of hair (see
 * SPECIES_ART), so old callers keep a whole figure. The game draws `bodyGeometry` and `headGeometry`.
 */
export function residentGeometry(species: string, detail: ResidentDetail = 'full'): BufferGeometry {
  const art = SPECIES_ART[isSpecies(species) ? species : 'rabbit'];
  return figureGeometry(art.style, detail, { beard: art.beard });
}

/**
 * The signature outfit of a story character by species (docs/spec/11-residents.md, Story
 * characters), so they can be picked out of a crowd: Pippa Quill the inventor (mouse) in goggles
 * with a satchel of tools, Odette Fenwick the merchant (fox) in a wide hat with a ledger bag,
 * Juniper Reed the musician (rabbit) in a beret and a long scarf with a lute, and the later cast.
 */
export function storyOutfit(species: string, arc?: string): { kind: ExtraKind; color: number }[] {
  // Two characters share a species with an earlier one, so their arcs dress them: Ansel Pendle
  // the clockmaker (a mouse, as Pippa is) in a bowler and a workbench apron, and Myrtle
  // Applewhite the beekeeper (a squirrel) in a straw hat, a pale smock apron and a honey kerchief.
  if (arc === 'clockmaker')
    return [
      { kind: 'hat:bowler', color: 0x2f2b2a },
      { kind: 'apron', color: 0x7a5a3c },
    ];
  if (arc === 'beekeeper')
    return [
      { kind: 'hat:straw', color: 0xd9b96a },
      { kind: 'apron', color: 0xf3ead8 },
      { kind: 'kerchief', color: 0xd9952b },
    ];
  switch (species) {
    case 'mouse':
      return [
        { kind: 'hat:cap', color: palette.teal },
        { kind: 'goggles', color: BRASS },
        { kind: 'satchel', color: 0xb68c64 },
      ];
    case 'fox':
      return [
        { kind: 'hat:wide', color: palette.roofPlum },
        { kind: 'longscarf', color: palette.mustard },
        { kind: 'satchel', color: 0x34506b },
      ];
    case 'rabbit':
      return [
        { kind: 'hat:beret', color: palette.accentRed },
        { kind: 'longscarf', color: 0x7fa7c4 },
        { kind: 'lute', color: 0x86a56c },
      ];
    case 'otter':
      return [
        { kind: 'hat:captain', color: palette.navy },
        { kind: 'longscarf', color: palette.accentRed },
      ];
    case 'hedgehog':
      return [
        { kind: 'shawl', color: 0x8fa37a },
        { kind: 'satchel', color: 0x86a56c },
      ];
    default:
      return [
        { kind: 'hat:wide', color: 0x6b4f3a },
        { kind: 'longscarf', color: palette.teal },
        { kind: 'satchel', color: 0xb68c64 },
      ];
  }
}

// --- Looks: who they are (people.ts) and what they wear, from the look seed, job and tier. --------

/**
 * What the valley's dyer has in her vats, picked by the look seed: the shirt, blouse or dress. Clear
 * and light, since folk are a few pixels tall in the wide view and stand on grass, earth and stone:
 * a dark coat there is a smudge and a yellow one is somebody.
 */
export const CLOTH_COLORS: readonly number[] = [
  0x2fa196, // teal
  0xd8503f, // madder red
  0xf0b541, // weld yellow
  0x3f69b4, // indigo
  0x9cbf74, // sage green
  0xec958f, // dusty rose
  0x9862a4, // plum
  0x86bce8, // sky
  0xdf7d3c, // rust
  0xb79fe2, // lilac
  0xf6ead0, // undyed linen
  0x5f94da, // cornflower
];

const STRAW = 0xd9b96a;

const CREAM = 0xf3ead8;

const LEATHER = 0xa56a42;

/** Trousers as a weaver and a dyer make them: browns, a slate, a blue, an olive, a fawn. */
const TROUSERS = [0x7d6048, 0x936f4e, 0x66718c, 0x4a6190, 0x7c8450, 0xb0946a, 0x6a5240] as const;

/** Coats of the better off: slate, tobacco, blue, bottle green, oxblood. */
const COATS = [0x5c5a70, 0x855f42, 0x41598c, 0x3f7259, 0x984850] as const;

export interface ResidentLookInput {
  species: string;
  look: number;
  /** Life stage: children are smaller, elders a little shorter and grey. */
  stage?: string;
  /** Tier id: craftsfolk and up wear a little more. */
  tier?: string;
  /** Building def id of the workplace, for work clothes. */
  job?: string;
  /** A story character, dressed in their signature outfit. Their arc id, when it is known. */
  story?: boolean | string;
  /**
   * Who they are (the resident's id, the household's family name, their given name), so kin look
   * alike and a name is dressed as itself (`personLook`). Without them the look seed stands in.
   */
  id?: number;
  family?: string;
  given?: string;
  /**
   * The era their household dresses in (content's `Era`; absent, the Old Age). The Age of Steam
   * puts most men in a waistcoat, many women in a bonnet and some men in a boater; the Bright Age
   * keeps the Age of Steam's clothes until it has its own.
   */
  era?: string;
}

export interface ResidentLook {
  /** The folk (the sim's species id). */
  species: SpeciesId;
  /** Skin, the first tint (named from the days of fur). The same as `skin`. */
  fur: number;
  /** Hair, the second tint of a head or of a whole figure. The same as `hair`. */
  furLight: number;
  /** The shirt, blouse or dress: the body's cloth (a coat's color when one is worn over it). */
  cloth: number;
  /** The body's scale: its build across and deep, its height (a child's 0.7). */
  scale: V3;
  /** What the body is like under its clothes (figureShape.ts): told to every piece that does not ride the head. */
  shape: FigureShape;
  extras: { kind: ExtraKind; color: number }[];
  /** The work motion for their trade (see `workMotion`). */
  work: WorkMotion;
  /** Who they look like (`personLook`). */
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  beard: Beard;
  bald: boolean;
  build: Build;
  woman: boolean;
  /** A child (the far figure has a bigger head for one, `bodyGeometry`). */
  child: boolean;
  /** Trousers, or the stockings under a skirt (`shape.skirt` says which): the body's second tint. */
  legs: number;
  /** Sleeves to the wrist (else rolled to the elbow). */
  sleeves: boolean;
  /** A waistcoat cut from the trousers' cloth, over the shirt. */
  vest: boolean;
  /**
   * The head's scale against the body's, about the neck (RIG_PIVOTS[RIG.head]): a child's head
   * is bigger for its body and a little rounder; a stout body does not widen the head as far.
   */
  headScale: V3;
  /** The folk's color, worn as a neckerchief or a scarf. */
  folk: number;
  /**
   * The scale of what is worn on the head (a hat, a hood, a crown of flowers) against the head,
   * about `HAT_SEAT`: roomier over a thick head of hair.
   */
  hatScale: V3;
}

/** How a working resident moves: 0 hammer or chop, 1 dig or rake, 2 stir or knead, 3 sweep or tidy. */
export type WorkMotion = 0 | 1 | 2 | 3;

/** The work motion for a workplace (a building def id), so the trades do not all chop alike. */
export function workMotion(job?: string): WorkMotion {
  if (!job) return 3;
  if (/(yard|quarry|saw|wood|forest|smith|hall|mason|stone)/.test(job)) return 0;
  if (/(farm|field|plot|garden|orchard|clay|herb|pasture|pen|vegetable)/.test(job)) return 1;
  if (/(bak|dairy|mill|kitchen|granary|brew|cheese)/.test(job)) return 2;
  return 3;
}

/** A child's body against an adult's, and its head against that body (so it stands about five heads tall; P11A: 1.3 on the smaller head, from 1.234). */
const CHILD_SCALE = 0.7;

/** An elder's height against an adult's. */
const ELDER_HEIGHT = 0.96;

/** A build's width and depth against the middling one. */
const BUILD_SCALE: Record<Build, readonly [number, number]> = {
  slight: [0.95, 0.96],
  middling: [1, 1],
  stout: [1.07, 1.1],
};

const DENIMS = [0x4f7db4, 0x6a97c6, 0x94683f] as const;

/** Stockings: undyed wool, oat, gray, charcoal, and a brown for the deeper skins. */
const STOCKINGS = [0xeadfc9, 0xcdb99a, 0x918d92, 0x4a4349, 0x6b5445] as const;

const BOWS = [0xe0503f, 0xec958f, 0xf0b541, 0xf7f4ec] as const;

/** Workplaces whose hands mostly wear overalls (fields, pens and yards). */
const OVERALLS_JOBS: ReadonlySet<string> = new Set([
  'builders-yard',
  'clay-pit',
  'dairy',
  'farmhouse',
  'farmstead',
  'herb-garden',
  'orchard',
  'sheep-pasture',
  'vegetable-plot',
]);

/** Bonnets: cream, oat, a washed blue, a dusty lilac, a soft sage. */
const BONNETS = [CREAM, 0xd8c7b0, 0xb4c2d0, 0xc9b6c6, 0xbcc7ae] as const;

/** The share of bare-headed women in a bonnet, and of bare-headed men in a boater, in the Age of Steam. */
const BONNET_SHARE = 0.5;

const BOATER_SHARE = 0.3;

const frac = (x: number): number => x - Math.floor(x);

const isNeckwear = (k: ExtraKind): boolean =>
  k === 'kerchief' || k === 'scarf' || k === 'longscarf' || k === 'shawl';

/**
 * Who a resident looks like and what they wear, the same every time for the same input. The person
 * (skin, hair, build, a beard) is `personLook`; the clothes come from the look seed: a shirt or a
 * blouse, trousers or a skirt, a waistcoat for some, and work clothes by the job: bakers in white
 * aprons and toques, farmers in straw hats, fishers in sou'westers. Everyone wears their folk's color
 * at the neck, as a neckerchief or a scarf.
 */
export function residentLook(input: ResidentLookInput): ResidentLook {
  const sp: SpeciesId = isSpecies(input.species) ? input.species : 'rabbit';
  const folk = SPECIES_ART[sp].folk;
  const stage = input.stage ?? 'adult';
  const child = stage === 'child';
  const person = personLook(
    input.id ?? input.look,
    input.family ?? `${sp} ${input.look % 9}`,
    stage,
    input.given,
  );
  const rnd = seeded(input.look * 7919 + 13);
  // The first roll once picked a fur; it now picks among the smaller things below, and the rolls
  // after it stay where they were, so the shirt and the work clothes are what they were for a seed.
  const spare = rnd();
  const cloth = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  const other =
    CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 3 + Math.floor(rnd() * 6)) % CLOTH_COLORS.length]!;
  const extras: { kind: ExtraKind; color: number }[] = [];
  const roll = rnd();
  const outfit = rnd();
  const accent = rnd();
  let second = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  if (second === cloth) second = CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 5) % CLOTH_COLORS.length]!;
  if (!child) {
    switch (input.job) {
      case 'bakery':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:baker', color: 0xfbf8f2 });
        break;
      case 'farmhouse':
      case 'vegetable-plot':
        extras.push({ kind: 'hat:straw', color: STRAW });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'fishers-hut':
        extras.push({ kind: 'hat:souwester', color: palette.mustard });
        break;
      case 'foresters-lodge':
      case 'woodcutter':
        extras.push({ kind: 'hat:felt', color: roll < 0.5 ? 0x4f6a3e : 0x6b4f3a });
        break;
      case 'quarry':
      case 'sawpit':
        extras.push({ kind: 'apron', color: LEATHER }, { kind: 'hat:cap', color: other });
        break;
      case 'builders-yard':
      case 'town-hall':
        extras.push({ kind: 'hat:cap', color: other });
        if (roll < 0.4) extras.push({ kind: 'apron', color: LEATHER });
        break;
      case 'windmill':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:cap', color: 0xe9e1d2 });
        break;
      case 'market-stall':
        extras.push({ kind: 'apron', color: 0xe9eef2 });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'storehouse':
        extras.push(roll < 0.5 ? { kind: 'hat:cap', color: other } : { kind: 'scarf', color: folk });
        break;
      default:
        if (roll < 0.3) extras.push({ kind: 'scarf', color: folk });
        else if (roll < 0.45) extras.push({ kind: 'hat:cap', color: other });
    }
    // Tier details: the better off dress up a little.
    const hasHat = extras.some((e) => e.kind.startsWith('hat:'));
    if (input.tier === 'merchant' && !hasHat) extras.push({ kind: 'hat:bowler', color: 0x3b3229 });
    if (input.tier === 'patron') {
      for (let i = extras.length - 1; i >= 0; i--)
        if (extras[i]!.kind.startsWith('hat:')) extras.splice(i, 1);
      extras.push({ kind: 'hat:top', color: 0x2f2a33 });
    }
    if (input.tier === 'craftsfolk' && !extras.some((e) => e.kind === 'scarf') && roll > 0.5)
      extras.push({ kind: 'scarf', color: folk });
  } else if (roll < 0.35) {
    extras.push({ kind: 'scarf', color: folk });
  }
  // The Age of Steam's hats, for the bare-headed: a bonnet for many women, a boater for some men.
  // Their own rolls, so an Old Age look is what it always was for a seed.
  const steam = input.era === 'steam' || input.era === 'bright';
  if (steam && !child && !extras.some((e) => e.kind.startsWith('hat:'))) {
    const pick = frac(spare * 29);
    if (person.woman && pick < BONNET_SHARE)
      extras.push({ kind: 'hat:bonnet', color: BONNETS[Math.floor(frac(spare * 31) * BONNETS.length)]! });
    else if (!person.woman && pick < BOATER_SHARE) extras.push({ kind: 'hat:boater', color: STRAW });
  }
  // A story character wears their signature outfit instead (a child is not one yet).
  const story = !!input.story && !child;
  if (story) {
    extras.length = 0;
    extras.push(...storyOutfit(sp, typeof input.story === 'string' ? input.story : undefined));
  }
  const has = (k: (kind: ExtraKind) => boolean): boolean => extras.some((e) => k(e.kind));
  const hat = has((k) => k.startsWith('hat:'));
  // Below the waist: trousers; overalls for field and yard hands; a skirt for most women and girls
  // (a dress when it is cut from the blouse's cloth).
  let legs: number = TROUSERS[Math.floor(outfit * 997) % TROUSERS.length]!;
  let shape = person.shape;
  const fieldHand = !!input.job && OVERALLS_JOBS.has(input.job);
  const inOveralls =
    !story &&
    !child &&
    !has((k) => k === 'apron') &&
    (fieldHand ? outfit < 0.65 : outfit >= 0.32 && outfit < 0.42);
  const inSkirt = !inOveralls && person.woman && spare < (child ? 0.82 : 0.88);
  if (inOveralls) {
    legs = DENIMS[Math.floor(outfit * 997) % DENIMS.length]!;
    extras.push({ kind: 'overalls', color: legs });
  } else if (inSkirt) {
    // A dress when it is cut from the blouse's cloth. Under it stockings, by the person; a girl's comes to her knees,
    // an elder's to her shoes, and the rest are between.
    extras.push({ kind: 'skirt', color: frac(spare * 7) < 0.35 ? cloth : second });
    legs = STOCKINGS[Math.floor(frac(spare * 41) * STOCKINGS.length)]!;
    shape = { ...shape, skirt: child ? 1 : stage === 'elder' || frac(spare * 37) < 0.4 ? 3 : 2 };
  }
  if (person.woman && !hat && !story && accent > (child ? 0.72 : 0.88))
    extras.push({ kind: 'bow', color: BOWS[Math.floor(outfit * 97) % BOWS.length]! });
  // A waistcoat from the trousers' cloth, more often on those who have come up in the world.
  const dressy = input.tier === 'craftsfolk' || input.tier === 'merchant' || input.tier === 'patron';
  // In the Age of Steam a waistcoat is what one wears: three in four, and nearly all the better off.
  const vestShare = steam ? (child ? 0.3 : dressy ? 0.95 : 0.75) : child ? 0.15 : dressy ? 0.7 : 0.38;
  const vest = !inOveralls && !inSkirt && frac(spare * 13) < vestShare;
  const sleeves =
    stage === 'elder' ||
    input.tier === 'merchant' ||
    input.tier === 'patron' ||
    frac(spare * 17) < (child ? 0.4 : 0.3);
  // The folk's color at the neck: whatever is worn there takes it, and a neckerchief if nothing is.
  // A story character's own scarf keeps its color (it is how they are picked out of a crowd).
  if (!story) for (const e of extras) if (isNeckwear(e.kind)) e.color = folk;
  if (!has(isNeckwear)) extras.push({ kind: 'kerchief', color: folk });
  const [wide, deep] = BUILD_SCALE[person.build];
  const k = child ? CHILD_SCALE : 1;
  const scale: V3 = [k * wide, k * person.height * (stage === 'elder' ? ELDER_HEIGHT : 1), k * deep];
  const hk = CHILD_SCALE * CHILD_HEAD;
  const headWorld: V3 = child
    ? [hk * CHILD_HEAD_ROUND, hk, hk * CHILD_HEAD_ROUND]
    : [wide ** 0.3, 1, deep ** 0.3];
  const look: ResidentLook = {
    species: sp,
    fur: person.skin,
    furLight: person.hair,
    cloth,
    scale,
    shape,
    extras,
    work: workMotion(input.job),
    skin: person.skin,
    hair: person.hair,
    hairStyle: person.style,
    beard: person.beard,
    bald: person.bald,
    build: person.build,
    woman: person.woman,
    child,
    legs,
    sleeves,
    vest,
    headScale: [headWorld[0] / scale[0], headWorld[1] / scale[1], headWorld[2] / scale[2]],
    folk,
    hatScale: HAT_ROOM[person.style],
  };
  // Merchants and patrons go about in a coat.
  if (!child && !story && (input.tier === 'merchant' || input.tier === 'patron'))
    wearCoat(look, COATS[Math.floor(frac(spare * 23) * COATS.length)]!);
  return look;
}

/** How much roomier a hat is over each head of hair (across, up, deep), about `HAT_SEAT`. */
export const HAT_ROOM: Readonly<Record<HairStyle, V3>> = {
  bob: [1.08, 1.05, 1.11],
  braid: [1, 1, 1],
  bun: [1, 1, 1],
  crop: [1, 1, 1],
  curls: [1.17, 1.12, 1.17],
  part: [1.04, 1.04, 1.05],
};

/**
 * Puts a look in a coat of a color (a merchant's, or anyone's in winter): the body takes the
 * coat's color and long sleeves, and the coat's skirts, collar and buttons go on top (`coat`). The bib and the straps of
 * overalls are out of sight under it, and not drawn. Someone in a cloak or a shawl keeps that instead.
 */
export function wearCoat(look: ResidentLook, color: number): void {
  if (look.extras.some((e) => e.kind === 'coat' || e.kind === 'cloak' || e.kind === 'shawl')) return;
  look.cloth = color;
  look.sleeves = true;
  look.vest = false;
  // (Taken off the list as it is: whoever dresses them is still adding to it.)
  const bib = look.extras.findIndex((e) => e.kind === 'overalls');
  if (bib >= 0) look.extras.splice(bib, 1);
  look.extras.push({ kind: 'coat', color });
}

/**
 * The `resident` kit (content species name it in `art.kit`): one figure with its tints baked in,
 * for the gallery and anything that wants a single still resident. Params: species, look.
 */
export const resident: Kit = {
  id: 'resident',
  kind: 'decor',
  build(opts) {
    const species = String(opts?.params?.species ?? 'rabbit');
    const lookSeed = Number(opts?.params?.look ?? opts?.seed ?? 1);
    const look = residentLook({ species, look: lookSeed });
    // `params.level: 'near'` gives the near figure, its small things all there (a carter up close).
    const detail: ResidentDetail =
      opts?.lod === 'low' ? 'simple' : opts?.params?.level === 'near' ? 'near' : 'full';
    const g = figureGeometry(look.hairStyle, detail, {
      beard: look.beard,
      bald: look.bald,
      tints: { cloth: look.cloth, fur: look.skin, furLight: look.hair },
    });
    return g.scale(look.scale[0], look.scale[1], look.scale[2]);
  },
};
