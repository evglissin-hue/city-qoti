// The era a building is drawn in (docs/spec/18-eras.md). An era is a parameter set on the shared
// parts, not another set of kits: the same walls, roofs, windows, doors and chimneys draw an Old Age
// cottage and a Steam townhouse, and the era chooses what they are made of and how they are
// proportioned. A building of the Old Age (`params.era` absent) has no set at all, so every part
// draws exactly as it did before eras existed.
//
// The Age of Steam's set: brick, stucco or dressed stone in place of timber frame, limewash and
// logs; slate (and some tile) in place of thatch and shingle; sash windows a little taller than
// they are wide, in a grid, under stone lintels; panelled doors under a fanlight; tall stacks with
// a row of pots. The district style picks among them ("terrace" is red brick under slate,
// "crescent" cream stucco under a slate mansard; an Old Age style built in the Age of Steam keeps its
// own colors in the era's materials), the building's seed the rest, and the player's own choices
// (wall, roof and roof material) win over both.
import { hash4, mixHex, type ShapeBuilder } from '../geometry';
import { palette, palette2 } from '../palette';
import type { WallMaterial, WindowStyle } from './parts';
import type { RoofMaterial } from './roofs';
import { customOf } from './style';
import type { KitBuildOptions } from './types';

/** The eras the kits draw. The Bright Age has no set of its own yet, so it draws as Steam. */
export type KitEra = 'old' | 'steam';

/** The Age of Steam's district styles (content `styles.ts`: Brick Terrace and Stucco Crescent). */
export const STEAM_STYLE_IDS: readonly string[] = ['terrace', 'crescent'];

/** What a district style reads as in the Age of Steam. */
export type SteamFlavor = 'terrace' | 'crescent' | 'brick' | 'plaster' | 'stone' | 'timber' | 'mix';

/** A Steam wall: red brick, smooth stucco with ashlar lines, dressed stone or painted boards. */
export type SteamMasonry = 'brick' | 'stucco' | 'stone' | 'weatherboard';

/** One full storey's wall height in the Age of Steam, in tiles (the Old Age's is `STOREY_H`). */
export const STEAM_STOREY_H = 0.8;

/**
 * The era a kit draws in: `params.era` when the renderer passes one (the building's own era, set
 * when it was built or restyled), else the era of the style it names (a Steam style drawn alone,
 * as the gallery does). The Old Age otherwise.
 */
export function eraOf(opts: KitBuildOptions | undefined): KitEra {
  const p = opts?.params;
  if (!p) return 'old';
  if (p.era === 'steam' || p.era === 'bright') return 'steam';
  if (p.era === undefined && typeof p.style === 'string' && STEAM_STYLE_IDS.includes(p.style.toLowerCase()))
    return 'steam';
  return 'old';
}

/** How a style id reads in the Age of Steam (the Old Age styles keep their matcher's names). */
export function steamFlavor(style: unknown): SteamFlavor {
  if (typeof style !== 'string' || style.length === 0) return 'mix';
  const s = style.toLowerCase();
  if (s === 'terrace' || s === 'crescent') return s;
  if (s.includes('brick') || s.includes('market')) return 'brick';
  if (s.includes('plaster') || s.includes('garden')) return 'plaster';
  if (s.includes('stone') || s.includes('hill')) return 'stone';
  if (s.includes('timber') || s.includes('river')) return 'timber';
  return 'mix';
}

/** Everything the shared parts read from the era, fixed for one building by its style and seed. */
export interface EraSet {
  era: 'steam';
  flavor: SteamFlavor;
  /** What the building's walls are made of, whatever its kit asks for. */
  masonry: SteamMasonry;
  wallColor: number;
  /** Dressings: lintels, sills, string courses, cornices, quoins. */
  stone: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
  /** Painted woodwork: fascias, bargeboards, door surrounds, shopfront frames. */
  paint: number;
  /** The front door and other painted accents, where a kit has no accent of its own. */
  door: number;
  /** Shutters stay on a few stucco and stone fronts; brick terraces have none. */
  shutters: boolean;
  /** The player chose the wall color, the roof color or the roof material: keep the kit's. */
  ownWall: boolean;
  ownRoof: boolean;
  ownRoofMaterial: boolean;
}

/** Cream to buff: the stuccos a crescent is painted in (never the sage or the sky). */
const CRESCENT_STUCCOS: readonly number[] = [0xf0e6d2, 0xefdcae, 0xe6d1c0, 0xf0e6d2, 0xe8cbbd];
/** Dressed stone, a little warmer and paler than the Old Age's rubble. */
const STEAM_STONES: readonly number[] = [0xc8bfae, 0xb9b09f, 0xd4cab6];
/** Painted boards on a few riverside fronts. */
const STEAM_BOARDS: readonly number[] = [0xe9e2d0, 0xbcccc6, 0xd9c9a8];
/** Front doors of the era: bottle green, navy, oxblood, near black, teal. */
export const STEAM_DOORS: readonly number[] = [0x2f5a46, 0x33466a, 0x7a2e2a, 0x2c2e33, 0x3f6f6a, 0x5a3a2a];

function pick<T>(list: readonly T[], h: number): T {
  return list[Math.floor(h * list.length) % list.length]!;
}

/** A gentle lightness nudge by a hash (no random stream, so no kit's draws move). */
function nudge(hex: number, h: number, amount: number): number {
  return mixHex(hex, h < 0.5 ? 0x000000 : 0xffffff, Math.abs(h - 0.5) * amount);
}

function masonryOf(flavor: SteamFlavor, h: number): SteamMasonry {
  switch (flavor) {
    case 'terrace':
      return 'brick';
    case 'crescent':
      return 'stucco';
    case 'brick':
      return h < 0.9 ? 'brick' : 'stucco';
    case 'plaster':
      return 'stucco';
    case 'stone':
      return h < 0.75 ? 'stone' : 'stucco';
    case 'timber':
      return h < 0.5 ? 'stucco' : h < 0.82 ? 'brick' : 'weatherboard';
    default:
      return h < 0.5 ? 'brick' : h < 0.9 ? 'stucco' : 'stone';
  }
}

/** The era's parameter set for a building, or null in the Old Age. */
export function eraSetOf(opts: KitBuildOptions | undefined): EraSet | null {
  if (eraOf(opts) !== 'steam') return null;
  const seed = Math.floor(opts?.seed ?? 1);
  const flavor = steamFlavor(opts?.params?.style);
  const c = customOf(opts);
  const h = (k: number): number => hash4(seed, k, 7919, 104729);
  let masonry = masonryOf(flavor, h(1));
  let wallColor: number;
  if (c.wall !== null) {
    // The player's wall swatch: brick and stone are their materials, the rest are stucco paint.
    masonry = c.wall === palette.brick ? 'brick' : c.wall === palette.stone ? 'stone' : 'stucco';
    wallColor = c.wall;
  } else if (masonry === 'brick') wallColor = nudge(pick(palette2.bricks, h(2)), h(3), 0.12);
  else if (masonry === 'stone') wallColor = nudge(pick(STEAM_STONES, h(2)), h(3), 0.1);
  else if (masonry === 'weatherboard') wallColor = nudge(pick(STEAM_BOARDS, h(2)), h(3), 0.08);
  else
    wallColor = nudge(
      pick(flavor === 'crescent' ? CRESCENT_STUCCOS : palette2.stuccos, h(2)),
      h(3),
      flavor === 'crescent' ? 0.05 : 0.08,
    );
  const slateOnly = flavor === 'terrace' || flavor === 'crescent' || flavor === 'stone';
  let roofMaterial: RoofMaterial = slateOnly || h(4) < 0.6 ? 'slate' : 'tile';
  if (c.roofMaterial !== null) roofMaterial = c.roofMaterial;
  const roofColor =
    c.roof ??
    nudge(
      roofMaterial === 'slate'
        ? pick(palette2.slates, h(5))
        : roofMaterial === 'tile'
          ? pick(palette2.tiles, h(5))
          : roofMaterial === 'thatch'
            ? palette.roofThatch
            : 0x8a6f58,
      h(6),
      0.1,
    );
  return {
    era: 'steam',
    flavor,
    masonry,
    wallColor,
    stone: masonry === 'stone' ? mixHex(wallColor, 0xffffff, 0.18) : palette2.stones[1]!,
    roofMaterial,
    roofColor,
    paint: palette2.frames,
    door: c.accent ?? pick(STEAM_DOORS, h(7)),
    shutters: c.shutters ?? (masonry !== 'brick' && flavor !== 'crescent' && h(8) < 0.3),
    ownWall: c.wall !== null,
    ownRoof: c.roof !== null,
    ownRoofMaterial: c.roofMaterial !== null,
  };
}

const SETS = new WeakMap<ShapeBuilder, EraSet>();

/** Binds a builder to its building's era, so every part drawn with it reads the same set. */
export function bindEra(s: ShapeBuilder, opts: KitBuildOptions | undefined): ShapeBuilder {
  const set = eraSetOf(opts);
  if (set) SETS.set(s, set);
  return s;
}

/** The era set a builder draws in; undefined in the Old Age. */
export function eraSet(s: ShapeBuilder): EraSet | undefined {
  return SETS.get(s);
}

/**
 * A wall material and color as the era builds it. Brick, stone and stucco walls stand as their kit
 * asked (a kiln is brick in any age); timber frame, limewash, boards and logs become the building's
 * masonry in its color.
 */
export function eraWall(
  set: EraSet | undefined,
  material: WallMaterial,
  color: number,
): { material: WallMaterial; color: number } {
  if (!set) return { material, color };
  if (material === 'brick' || material === 'stone' || material === 'stucco') {
    // A terrace or a crescent is one material from end to end, whatever stood there before.
    if (set.flavor !== 'terrace' && set.flavor !== 'crescent') return { material, color };
    if (material === set.masonry) return { material, color: set.ownWall ? color : set.wallColor };
  }
  return { material: set.masonry, color: set.wallColor };
}

/** A roof material and color as the era lays it: slate (or tile) where thatch and shingle were. */
export function eraRoof(
  set: EraSet | undefined,
  material: RoofMaterial,
  color: number,
): { material: RoofMaterial; color: number } {
  if (!set || set.ownRoofMaterial) return { material, color };
  const uniform = set.flavor === 'terrace' || set.flavor === 'crescent';
  if (!uniform && (material === 'slate' || material === 'tile')) return { material, color };
  return { material: set.roofMaterial, color: set.ownRoof ? color : set.roofColor };
}

/**
 * A window as the era glazes it: a sash (two lights, one over the other, with glazing bars), a
 * little narrower and taller, under a lintel in the dressings' color on brick and stone, shutters
 * only where the set keeps them. A style a kit already drew for the era (`sash` set) is left alone.
 */
export function eraWindow(
  set: EraSet | undefined,
  style: WindowStyle,
  w: number,
  h: number,
): { style: WindowStyle; w: number; h: number } {
  if (!set || style.sash !== undefined || style.arch) return { style, w, h };
  const masonry = set.masonry === 'brick' || set.masonry === 'stone';
  // A slit of a window (a fanlight, a transom) keeps its shape.
  const tall = h >= w * 0.8;
  return {
    style: {
      ...style,
      frame: set.paint,
      shutter: set.shutters && style.shutter !== null ? style.shutter : null,
      sash: tall,
      ...(tall ? { panes: [2, h * 1.16 > 0.3 ? 4 : 2] as [number, number] } : {}),
      ...(masonry ? { lintel: set.stone, sill: set.stone } : { sill: set.paint }),
    },
    w: tall ? w * 0.94 : w,
    h: tall ? h * 1.16 : h,
  };
}
