// Render contract (docs/spec/20-architecture.md, I0 contracts). Additive changes only during waves.
import type { RoadKind, Rot4, SeatId, TreeSpecies } from '@qoti/sim';

export interface TilePick {
  x: number;
  z: number;
  /** Fixed point position of the hit (1 tile = 256). */
  fx: number;
  fz: number;
  /** Height level of the tile. */
  h: number;
}

export interface EntityPick {
  /** 'resident' picks walking residents from the agent frames. */
  kind: 'building' | 'decor' | 'note' | 'tree' | 'resident';
  /** Entity id, or the tile index (z * size + x) for trees. */
  id: number;
}

/**
 * Overlay kinds for setOverlay: 'charm' (and 'charm:nature' style category views),
 * 'coverage' (well water), 'flows' (porter deliveries), 'status' (building status icons),
 * 'fields' (farm reach while painting). null hides overlays. 'zones' (zone tints and lot
 * outlines), 'traffic' (cart passes against road capacity), 'land' (land value: lot desirability)
 * and 'needs' (homes by contentment, ringed by tier). 'deposit:clay' (and stone, sand, coal): where
 * that deposit lies, while placing a building that needs it.
 */
export type OverlayKind =
  | 'bubbles'
  | 'charm'
  | `charm:${string}`
  | 'coverage'
  | 'flows'
  | 'status'
  | 'fields'
  | 'zones'
  | 'traffic'
  | 'land'
  | 'needs'
  | `deposit:${string}`
  // Playtest round three: soil quality everywhere, while placing a farmhouse or a plot.
  | 'soil'
  // Habitats (all, by the strongest per chunk, or one), the floodplain, threat (the Watch's
  // reach and the raid's side) and warmth (cold homes).
  | 'habitats'
  | `habitat:${string}`
  | 'floodplain'
  | 'threat'
  | 'warmth'
  // The Town: each district's tiles in its own tint (while the district brush is out), and smoke by
  // tile downwind of the works, with the wind's arrow.
  | 'districts'
  | 'smoke';

export interface GhostSegment {
  fx: number;
  fz: number;
  rot: number;
}

/** A translucent preview of what a tool would place, tinted valid or invalid. */
export type Ghost =
  | { kind: 'building'; def: string; x: number; z: number; rot: Rot4; valid: boolean }
  | { kind: 'decor'; def: string; fx: number; fz: number; rot: number; valid: boolean }
  | { kind: 'decorRun'; def: string; segments: GhostSegment[]; valid: boolean }
  | { kind: 'road'; road: RoadKind; tiles: [number, number][]; valid: boolean; badTile?: [number, number] }
  | { kind: 'tree'; species: TreeSpecies; x: number; z: number; valid: boolean }
  /** Highlighted tiles (erase and inspect hover). */
  | { kind: 'tiles'; tiles: [number, number][]; valid: boolean };

export interface RenderApi {
  pickTile(clientX: number, clientY: number): TilePick | null;
  pickEntity(clientX: number, clientY: number): EntityPick | null;
  setGhost(g: Ghost | null): void;
  setOverlay(kind: string | null): void;
  /** The waiting markers over construction sites, on in the Ledger lens. */
  setSiteMarkers?(on: boolean): void;
  /** A partner's cursor: the world point under it (tiles, fractional), or null when it is away. */
  setPresence(seat: SeatId, p: { x: number; z: number; tool?: string } | null): void;
  ping(seat: SeatId, x: number, z: number, kind: 'look' | 'help' | 'build'): void;
  focus(x: number, z: number, distance?: number): void;
  /** `ultra` added (for the stronger laptop or a desktop; never auto-detected). */
  setQuality(q: 'low' | 'medium' | 'high' | 'ultra'): void;
  /**
   * A world point (tile units; y in world units) to canvas CSS pixels, for name labels
   * and off-screen arrows. `onScreen` is false when the point is outside the view or behind it.
   */
  project?(x: number, y: number, z: number): { x: number; y: number; onScreen: boolean } | null;
  /**
   * Where a partner's cursor is drawn this frame, smoothed (tiles; y on the ground), and how faded
   * in it is (0 to 1), so the interface's pointer and name tag move with it. Null when hidden.
   */
  presenceAt?(seat: SeatId): { x: number; y: number; z: number; alpha: number } | null;
  /** Follow a resident with the camera (null stops). Optional until C3D lands. */
  follow?(residentId: number | null): void;
  /** Mood and wish bubbles above heads. */
  setBubbles?(on: boolean): void;
  /**
   * A soft highlight of an area (a wish's target area, a pattern site, a farm's reach),
   * drawn on the ground. null clears it. `lit` makes it a pool of the lane's light with a chalk line
   * round it, to be found from across the valley and through the houses (a line of the card on the
   * table under the pointer).
   */
  highlight?(
    area:
      | { x: number; z: number; radius: number; tone?: 'hearth' | 'ledger' | 'both'; lit?: boolean }
      | {
          tiles: [number, number][];
          tone?: 'hearth' | 'ledger' | 'both';
          outline?: boolean;
          path?: boolean;
          lit?: boolean;
        }
      | null,
  ): void;
  /**
   * The endpaper map as a still at print resolution (2048 px a side by default), a
   * PNG, or null; for the printed storybook's cover.
   */
  endpaperStill?(size?: number): Promise<Blob | null>;
  /**
   * The sign over a building under a pointer, or null: the building, and every
   * building of the group when the sign stands for several (the lead first; just the one otherwise).
   */
  pickSign?(clientX: number, clientY: number): { building: number; group: number[] } | null;
  /** Whether the board outside the town hall is under a pointer (render/customs.ts). */
  pickBoard?(clientX: number, clientY: number): boolean;
  /** Something stands in front of the whole valley (the meeting room): draw nothing until it is gone. */
  cover?(on: boolean): void;
}

/**
 * How `capture` draws a picture: `plain` (C5E's, as the Chronicle has it) or `ink` (V4B's ink
 * and wash for the books: the developed still, ink lines where depth and facing break, paper grain
 * and a limited wash). Until V4B lands an `ink` capture returns the plain picture.
 */
export type CaptureStyle = 'plain' | 'ink';

/**
 * A picture of the valley (the renderer's `capture`, read through the client's
 * `SeasonRender`). Book slots are landscape 4:3 (`docs/build/v4-wave-notes.md`, Pictures).
 */
export interface CaptureOptions {
  /** The point the picture looks at, in tiles. */
  focus: [number, number];
  /** About how many tiles across the picture shows. */
  radius: number;
  /** The picture's size in pixels. */
  size: [number, number];
  /** `plain` when absent. */
  style?: CaptureStyle;
  /**
   * Samples to develop the picture to (V4A's refinement; `PHOTO_SAMPLES`, 64, for photo mode
   * and print). Absent or 0 is one plain pass, which is all V4.0 draws.
   */
  samples?: number;
}
