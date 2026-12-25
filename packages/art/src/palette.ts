// Palette tokens for the style kit, from docs/spec/17-presentation.md. Older C1 token names are
// kept (some now share a value with a spec token) so existing callers keep working; V1X retired
// the ones nothing read any more (palette 2.0 below is where new kits read from).
import type { Era } from '@qoti/content';

export const palette = {
  // Ground.
  grass: 0x9dbf62,
  meadow: 0xc2cd7c,
  forestFloor: 0x6d8f55,
  sand: 0xecd9ab,
  rock: 0xaaa79f,
  snow: 0xf3f6fa,
  mountain: 0x9a958f,
  riverbed: 0x6a93a4,
  field: 0xd6bb78,

  // Water.
  water: 0x86c9cf,
  waterShallow: 0x86c9cf,
  waterDeep: 0x3f95b3,
  foam: 0xf2fbfa,

  path: 0xdcbf92,
  lane: 0xccae86,

  // Foliage.
  leaf: 0x6fa046,
  oakLeaf: 0x6fa046,
  birchLeaf: 0x9fc655,
  pine: 0x43806a,
  // The four newer trees' leaves and barks.
  willowLeaf: 0xb4cb68,
  mapleLeaf: 0x5f9a4b,
  poplarLeaf: 0x85b04b,
  rowanLeaf: 0x8fb75a,
  rowanBerry: 0xd8432c,
  willowBark: 0x8a7252,
  poplarBark: 0xa39786,
  rowanBark: 0x94867a,
  autumnGold: 0xecc254,
  blossom: 0xf6c4cf,
  birchBark: 0xf6f1e4,
  birchMark: 0x6a5d58,
  bark: 0x80604a,
  apple: 0xd9503a,

  // Plaster.
  // The customization swatches read palette 2.0 (palette2.plasters, tiles, slates, thatch,
  // moss, plum, doors and frames), so a player's choice keeps meaning the same color.
  plasterCream: 0xf7ebd3,
  plasterRose: 0xf3d3c3,
  plasterSage: 0xdae1c1,
  plasterSky: 0xcddee6,
  plasterButter: 0xf6e2a6,

  // Structure.
  timber: 0x6e5142,
  stone: 0xc9bfae,
  brick: 0xc47d62,
  foundation: 0xa39a8d,
  wood: 0xb68c64,
  darkWood: 0x8a6549,
  door: 0x5c4234,

  // Roofs, a bouquet a town can wear all at once: rose terracotta, dove slate, honey thatch, sage
  // moss and a damson close to the terracotta. Pale enough that their shade still has a color.
  roofTerracotta: 0xcb7f60,
  roofSlate: 0x868c92,
  roofThatch: 0xdab778,
  roofMoss: 0x8d9c68,
  roofPlum: 0x96777a,

  // Accents.
  teal: 0x458a85,
  accentRed: 0xbb5a48,
  mustard: 0xe2b151,
  navy: 0x476f99,
  white: 0xfbf5e8,

  // Flowers and small things.
  flowerA: 0xf0808a,
  flowerB: 0xf8dc62,
  flowerC: 0xa08fe4,
  flowerD: 0xfdfaf2,
  flowerGeranium: 0xe2503f,
  flowerCornflower: 0x6c96e2,
  soil: 0x8a6548,
  metal: 0x545a66,

  // Light.
  lantern: 0xffc977,
  window: 0xffd58a,
  windowDay: 0x7d95a6,
  lampCandle: 0xffc977,
  lampGas: 0xe8de80,
  lampElectric: 0xffecce,

  // UI.
  paper: 0xf7f0e1,
  paperShade: 0xe9dec6,
  ink: 0x3b3229,
  inkSoft: 0x6b5e50,
  hearth: 0xc7604a,
  ledger: 0x3e6e5a,
  warning: 0xc98b2b,
  danger: 0xa8473b,

  ghostValid: 0x6fd47c,
  ghostInvalid: 0xe0605a,
  noteRed: 0xd9534f,

  // The long view. The horizon's three bands (near hills and their woods, the far hills, the
  // sky's haze, which the layer melts into the fog's color), and the river by depth (sand-gold
  // shallows to green-blue pools; the older waterShallow and waterDeep stay for their readers).
  horizonNear: 0xa3c06d,
  horizonWoods: 0x5b8d5a,
  horizonFar: 0x93b7b4,
  horizonHaze: 0xd2e6f3,
  riverShallow: 0xd5cb98,
  riverMid: 0x7dbdc0,
  riverDeep: 0x3a87a0,

  // Resting pieces (docs/spec/19-evenings.md, Supplies). A lantern's clean glass waiting for
  // the lamplighter (cool, so the lit glass's warmth is the change), an unlit lantern's sooty glass, a
  // cold fire's ash and charred wood, a brazier's live coals, and a dry basin's stone and the stain
  // where the water stood. Faded cloth washes toward `paper`.
  lanternDark: 0x5b524b,
  lanternGlass: 0x9eabb0,
  ash: 0xaaa49d,
  char: 0x4a3b38,
  coals: 0xe5703f,
  basinDry: 0xcbbda5,
  basinStain: 0x9d9284,

  // Town pieces: a park bench's painted slats and a heritage plaque's enamel.
  parkGreen: 0x4c8260,
  enamelBlue: 0x2c5792,
} as const;

/** A lamp's light by era: candle gold, greener gas, paler electric white. */
export const LAMP_COLORS: Readonly<Record<Era, number>> = {
  old: palette.lampCandle,
  steam: palette.lampGas,
  bright: palette.lampElectric,
};

/**
 * Palette 2.0: the Painted Miniature look (B) from the V0 concept viewer (`PALHEX.b`, docs/
 * concepts/v0-look/index.html): softer, more harmonious colors, each a little greyed toward its
 * neighbors, for a material that draws brick courses, tile rows and plaster grain on top. V1A tuned
 * the values against the concept stills and points the customization swatches at them (the old
 * tokens they read now hold palette 2.0 values); V1B and V1C move their kits' reads over; V1X
 * retired the old tokens nothing read. Lists are swatches a kit picks from by seed, in the
 * concept's order. `stuccos` are the Age of Steam's walls, `deco` and `pastels` the Bright Age's.
 */
export const palette2 = {
  // Ground.
  grass: 0x9dbf62,
  meadow: 0xc2cd7c,
  forestFloor: 0x6d8f55,
  dirt: 0xdcbf92,
  lane: 0xccae86,
  cobble: 0xb7afa3,
  flags: 0xddd4c2,
  /** Ripe wheat, a green crop, tilled earth. */
  fields: [0xe2c67f, 0xb3c96e, 0xb08e66],

  // Walls.
  plasters: [0xf7ebd3, 0xf3d3c3, 0xdae1c1, 0xcddee6, 0xf6e2a6, 0xf0d8b0],
  stuccos: [0xf7eed9, 0xf2d5c7, 0xdee3c9, 0xd2dfe4, 0xf6e4b4, 0xf0dbc9],
  deco: [0xfaf5ea, 0xf6e5bd, 0xf1d8cb, 0xd8e5d9],
  pastels: [0xf5cdc1, 0xd1e8d1, 0xf7e3a8, 0xcddfec, 0xfaf4e8, 0xeed6e8],
  bricks: [0xc47d62, 0xb6705a, 0xcd8f70, 0xaa684f],
  /** Between the bricks (the brick pattern's accent). */
  mortar: 0xd9cdbf,
  stones: [0xd3c9b7, 0xded4c1, 0xc6bcab],
  timber: 0x6e5142,
  foundation: 0xa39a8d,

  // Roofs (the bouquet, as in palette above).
  tiles: [0xcb7f60, 0xbd7056, 0xd99470, 0xb26a52],
  slates: [0x868c92, 0x7a8087, 0x949a9e],
  thatch: [0xdab778, 0xcfa96b],
  zinc: 0x9fb1ba,
  /** Customization roofs beyond the concept's: a mossy green and a muted plum. */
  moss: 0x8d9c68,
  plum: 0x96777a,
  flatRoof: 0x9d948a,
  copper: 0x86b8a5,
  chimney: 0xb97a60,

  // Accents.
  frames: 0xfbf5e8,
  doors: [0x458a85, 0xbb5a48, 0xe2b151, 0x476f99, 0x739c64, 0x8f6079],
  shutters: [0x62a08b, 0xc26a54, 0x5583ae, 0x93a868],
  shopfronts: [0x468079, 0x476f99, 0xae5a48, 0x765a48, 0x739c64],
  awnings: [0xd4694f, 0x4e958f, 0xe6b654, 0x5080ad, 0x926684],
  /** The cream between awning stripes (the awning pattern's accent). */
  stripe: 0xf8f0e0,
  glass: 0x4a6478,
  metal: 0x454f54,
  wood: 0xb68c64,

  // Foliage.
  leaves: [0x7cae52, 0x9cc55f, 0x679a4c, 0x8bb556],
  pine: 0x43806a,
  bark: 0x80604a,

  // Water.
  water: 0x86c9cf,
  riverbed: 0x4c7686,
} as const;

/** Palette 2.0 tokens that hold one color (not a swatch list), for references such as accents. */
export type Palette2Single = {
  [K in keyof typeof palette2]: (typeof palette2)[K] extends number ? K : never;
}[keyof typeof palette2];

/** Plaster wall swatches, in customization order. */
export const PLASTERS: readonly number[] = [
  palette.plasterCream,
  palette.plasterRose,
  palette.plasterSage,
  palette.plasterSky,
  palette.plasterButter,
];

/** Roof swatches, in customization order. */
export const ROOFS: readonly number[] = [
  palette.roofTerracotta,
  palette.roofSlate,
  palette.roofMoss,
  palette.roofPlum,
  palette.roofThatch,
];

/** Door and shutter accent swatches. */
export const ACCENTS: readonly number[] = [
  palette.teal,
  palette.accentRed,
  palette.mustard,
  palette.navy,
  palette.white,
];

/** Seat palettes: lantern gold, rose, teal, plum, sky, moss. */
export const SEAT_COLORS: readonly number[] = [0xffc977, 0xe9a0a8, 0x3f7f7a, 0x7a5468, 0x9cc3dd, 0x7f9a52];

/** Top color for a terrain index from the map's terrain layer. */
export const TERRAIN_COLORS: readonly number[] = [
  palette.grass,
  palette.meadow,
  palette.forestFloor,
  palette.sand,
  palette.rock,
  palette.mountain,
  palette.riverbed,
  palette.field,
];

/**
 * Paper and ink tokens for the endpaper map (the valley drawn as a hand-inked storybook map,
 * apps/client/src/worker/endpaperDraw.ts). Warm paper, brown-black ink, a few muted washes.
 */
export const endpaperInk = {
  /** The sheet (same as the renderer's PARCHMENT) and its aged edge. */
  paper: 0xeee2c2,
  paperShade: 0xb89c6c,
  paperLight: 0xf7efd9,
  /** Linework: the main ink and a fainter one for contours. */
  ink: 0x4a3626,
  inkFaint: 0x8a7050,
  /** Water wash, its deeper channel, and the lettering ink used over water. */
  water: 0xa8c3c6,
  waterDeep: 0x7ea3ad,
  waterInk: 0x35596b,
  /** Trees: crowns, their shadow sides, trunks. */
  oak: 0x93ab62,
  oakDark: 0x62804a,
  birch: 0xb7c986,
  birchDark: 0x8ba35e,
  pine: 0x5f8561,
  pineDark: 0x3f6249,
  /** The newer trees' marks (crown and its shadow side). */
  willow: 0xbccc7e,
  willowDark: 0x93a75e,
  maple: 0x9a9a4e,
  mapleDark: 0x6f7038,
  poplar: 0x86a45c,
  poplarDark: 0x5f7e44,
  rowan: 0xa3b36a,
  rowanDark: 0x7a8c4c,
  /** The rowan's berries on its mark. */
  berry: 0xb8402c,
  trunk: 0x7b5a3a,
  /** Worked fields (hatch), meadow tint, rock and sand marks. */
  field: 0x9c8032,
  meadow: 0xa6b877,
  rock: 0x6e5a44,
  sand: 0x9a7b4a,
  /** Roofs: brick-sepia fill and its ink. */
  roof: 0xb86a4a,
  roofInk: 0x4f2c20,
  /** Road: pale cased fill, sepia path. */
  road: 0xf6ecd0,
  path: 0x8c6644,
  /** Plans in blueprint ink and its pale wash. */
  blueprint: 0x3c68a6,
  blueprintWash: 0xa9c6e6,
  /** The two inks: goods routes (ochre) and evening footfall (sage). */
  goods: 0xd39a2c,
  footfall: 0x7f9d62,
  /** The parchment halo behind lettering. */
  halo: 0xf5ecd2,
} as const;

/**
 * The storybook pictures' ink and wash (`apps/client/src/render/ink.ts`; 17-presentation.md,
 * Storybook pictures) and the endpaper map's night (`render/endpaper.ts`). Appended; P3C holds the
 * values. The wash is a handful of watercolor tones a picture's colors are drawn toward, so every
 * page reads as one book; the lines are warm sepia, never black.
 */
export const storybookInk = {
  /** The page the wash is laid on, and its deeper grain. */
  paper: 0xf4ead2,
  paperGrain: 0xd9c8a4,
  /** The pen: warm sepia lines, and the fainter one for far things and window panes. */
  line: 0x5a4130,
  lineSoft: 0x8a6c52,
  /** The wash tones: grass, leaves, straw, roof tile, slate, water, plaster, the shadow umber and plum. */
  wash: [0xa3b47c, 0x6f8a5a, 0xd9b978, 0xc47a57, 0x8d98a2, 0x8fb4b8, 0xecdfc2, 0x8b705a, 0x9a6e80] as const,
  /** The sky where nothing stands: a breath of blue on the paper. */
  sky: 0xc9d8da,
  /** The endpaper at night: the deeper parchment, and the lamplight pooling on it. */
  nightPaper: 0xd5c4a2,
  lampPool: 0xffc46e,
  /** The map's evening footfall, warmer and lighter than the old sage, laid under the roofs. */
  footfall: 0xc08a5c,
} as const;
