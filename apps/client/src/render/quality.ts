export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Ambient critters (butterflies, bees, ducks, frogs, fireflies) by preset. */
export type CritterLevel = 'none' | 'some' | 'all';

/**
 * A quality preset, with the values in docs/spec/17-presentation.md, Quality presets. The lean
 * renderer reads every field but `maxDpr`, which only the classic engine read (V1X retired it).
 */
export interface QualityPreset {
  /**
   * The classic engine's cap on the device pixel ratio. Unread since V1X retired that engine (the
   * lean one reads `renderScale`); kept so the preset contract only ever grows.
   */
  maxDpr: number;
  /** Size of the cached sun shadow map (every preset has shadows; 0 would turn them off). */
  shadowMap: number;
  /** MSAA samples on the scene target, 0 or 4 (the canvas itself has no antialiasing). */
  msaa: 0 | 4;
  /** Keep redrawing while gentle ambient motion (water, smoke, sails) is in view. */
  ambientMotion: boolean;
  /** Residents within this many tiles get full figures (docs/spec/17, Quality presets). */
  residentDetail: number;
  /** Residents and animals within this many tiles get the near level (a finer make); 0 is off. */
  figureNear: number;
  /** Decor and small prop detail distance in tiles (17-presentation.md, Quality presets). */
  decorDistance: number;
  /**
   * The pixel ratio moving frames are drawn at, at most: the device's, capped here (Low draws at
   * 0.75 of a pixel ratio of 1). Dynamic resolution scales it down from there while the camera moves.
   */
  renderScale: number;
  /** The still-frame cache: static layers drawn once while the camera rests. */
  stillCache: boolean;
  /** Screen-space ambient occlusion on still frames (Ultra; V1D). */
  stillAo: boolean;
  /** Buildings at full detail within this many tiles, the low version beyond (V1D's lod.ts). */
  buildingDetail: number;
  /** Bloom at golden hour and night in the final pass. */
  bloom: boolean;
  /** Ambient critters (V1C and the seasons art). */
  critters: CritterLevel;
  /**
   * The pixel ratio still and idle frames (the camera at rest) are drawn at, at most: the device's,
   * capped here, and never below `renderScale`. The still-frame cache draws the static layers once,
   * so a rest can afford a sharper picture than a pan (17-presentation.md, Quality presets).
   */
  stillScale: number;
  /** Little rooms behind lit windows (17-presentation.md, Quality presets; Low keeps the flat glow). */
  rooms: boolean;
  /** Lamplight from the light map trembling on the river (none on Low). */
  lampWater: boolean;
  /**
   * The small print of the picture, read off sheets that are there anyway: the plants of short grass laid on the
   * ground (`render/stickers.ts`), and streaks, lichen and bare brick on walls and roofs (`qPatina`).
   */
  smallPrint: boolean;
  /**
   * The meadow carpet's reach in tiles around the view's focus (`layers/meadow.ts`): soft
   * blades over grass and meadow within it, melting into the painted ground toward its edge. 0 is
   * none (Low keeps the tufts).
   */
  meadowCarpet: number;
  /**
   * Near detail (`render/nearDetail.ts`): finer grass, plants and small things on the ground
   * close to the eye. 0 is none (Low), 1 Medium's disc, more reaches wider and stands denser.
   */
  nearDetail: number;
  /**
   * The dressing layer's pieces (`layers/dressing.ts`): 'some' draws only signs and stock
   * piles (rules marked `low`), 'all' every rule, within the decor distance.
   */
  dressing: 'some' | 'all';
  /** The endpaper map's texture, square, in texels (`render/endpaper.ts`). */
  endpaperSize: 1024 | 2048;
  /**
   * The samples the still frame develops to at rest (`render/refine.ts`, the cache's
   * `refine`): 0 keeps the plain still frame. *(tune)* against both laptops;
   * Medium falls back to 0 if its sample frames do not fit Kat's laptop (30-roadmap.md, V4).
   */
  refineSamples: number;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  high: {
    maxDpr: 2,
    shadowMap: 4096,
    msaa: 4,
    ambientMotion: true,
    residentDetail: 100,
    figureNear: 14,
    decorDistance: 140,
    renderScale: 1.5,
    stillCache: true,
    stillAo: false,
    buildingDetail: 75,
    bloom: true,
    critters: 'all',
    stillScale: 2,
    rooms: true,
    lampWater: true,
    smallPrint: true,
    meadowCarpet: 45,
    nearDetail: 1.3,
    dressing: 'all',
    endpaperSize: 2048,
    refineSamples: 16,
  },
  low: {
    maxDpr: 1,
    shadowMap: 1024,
    msaa: 0,
    ambientMotion: false,
    residentDetail: 30,
    figureNear: 0,
    decorDistance: 40,
    renderScale: 0.75,
    // Drawn once at rest and kept, sharper than a moving frame: the machines on Low gain the most by it.
    stillCache: true,
    stillAo: false,
    buildingDetail: 40,
    bloom: false,
    critters: 'none',
    stillScale: 1.25,
    rooms: false,
    lampWater: false,
    smallPrint: false,
    meadowCarpet: 0,
    nearDetail: 0,
    dressing: 'some',
    endpaperSize: 1024,
    refineSamples: 4,
  },
  medium: {
    // Playtest round three: 1.5 on a Retina screen looked soft. Moving frames draw at 1 (with
    // dynamic resolution below that), and the camera at rest draws at the device's ratio, up to 2.
    maxDpr: 2,
    shadowMap: 2048,
    msaa: 4,
    ambientMotion: true,
    residentDetail: 60,
    figureNear: 10,
    decorDistance: 80,
    renderScale: 1,
    stillCache: true,
    stillAo: false,
    buildingDetail: 60,
    bloom: true,
    critters: 'some',
    stillScale: 2,
    rooms: true,
    lampWater: true,
    smallPrint: true,
    meadowCarpet: 30,
    nearDetail: 1,
    dressing: 'all',
    endpaperSize: 2048,
    refineSamples: 8,
  },
  // For the stronger laptop or a desktop; never auto-detected.
  ultra: {
    maxDpr: 2,
    shadowMap: 4096,
    msaa: 4,
    ambientMotion: true,
    residentDetail: 140,
    figureNear: 16,
    decorDistance: 200,
    renderScale: 2,
    stillCache: true,
    stillAo: true,
    buildingDetail: 110,
    bloom: true,
    critters: 'all',
    stillScale: 3,
    rooms: true,
    lampWater: true,
    smallPrint: true,
    meadowCarpet: 60,
    nearDetail: 1.6,
    dressing: 'all',
    endpaperSize: 2048,
    refineSamples: 32,
  },
};

/**
 * A floor under every preset's building distance. It was 75 tiles while a building's far level had
 * no windows (a town past 60 tiles went dark at night); V1B's far levels keep their panes as flat,
 * lit quads, so it is 0 and the presets' own distances apply (docs/build/v1-wave-notes.md).
 */
export const BUILDING_DETAIL_FLOOR = 0;

/** The building detail distance in tiles (`env.buildingDetail`): the preset's own, above the floor. */
export function buildingDetailNow(q: Quality): number {
  return Math.max(QUALITY_PRESETS[q].buildingDetail, BUILDING_DETAIL_FLOOR);
}

/** The camera counts as close to the ground under this many tiles (going in). */
export const CLOSE_UP_ON = 20;
/** And stops counting as close past this many (going out), so the target never flaps. */
export const CLOSE_UP_OFF = 24;

/**
 * Whether moving frames aim at the close-up pixel ratio. Following a resident always does;
 * otherwise it switches on under CLOSE_UP_ON tiles and off again only past CLOSE_UP_OFF.
 */
export function closeUpNow(was: boolean, distance: number, following: boolean): boolean {
  if (following) return true;
  return was ? distance <= CLOSE_UP_OFF : distance < CLOSE_UP_ON;
}

/**
 * The pixel ratios a preset draws at on a device: `moving` for frames while the camera moves
 * (before dynamic resolution) and `still` for frames while it rests. `cap` overrides the moving cap
 * (`?debug&dpr=2`, to compare caps on one screen). P2-F: with `closeUp` (the camera near the ground
 * or following a resident) moving frames aim halfway between the two, so a close look stays sharp
 * in motion; Low, which moves at less than a whole pixel, keeps to it, and the device ratio still caps it.
 */
export function pixelRatios(
  preset: QualityPreset,
  devicePixelRatio: number,
  cap?: number,
  closeUp = false,
): { moving: number; still: number } {
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  const base = Math.min(dpr, cap ?? preset.renderScale);
  const still = preset.stillCache ? Math.max(base, Math.min(dpr, preset.stillScale)) : base;
  const moving = closeUp && preset.renderScale >= 1 ? (base + still) / 2 : base;
  return { moving, still };
}

/** Whether a stored or typed value names a preset. */
export function isQuality(q: unknown): q is Quality {
  return q === 'low' || q === 'medium' || q === 'high' || q === 'ultra';
}

/**
 * A first guess from the device; players can change it in settings. Core counts say little about
 * the GPU (a 10-core laptop still drives a Retina screen from integrated graphics), so the guess
 * never picks High or Ultra: Medium plus dynamic resolution suits most laptops, and High and Ultra
 * are a choice.
 */
export function detectQuality(
  nav: { hardwareConcurrency?: number; userAgent?: string } = navigator,
): Quality {
  const cores = nav.hardwareConcurrency ?? 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '');
  if (mobile || cores <= 2) return 'low';
  return 'medium';
}
