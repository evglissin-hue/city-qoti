import type { BufferGeometry } from 'three';

export interface KitBuildOptions {
  /** Building footprint at rotation 0, in tiles. */
  size?: [number, number];
  /** Building entrance tile at rotation 0. */
  entrance?: [number, number];
  params?: Record<string, number | string | boolean>;
  /** Tree growth stage, 0 (sapling) to 3 (mature). Trees only; absent means mature. */
  stage?: number;
  /** Level of detail; 'low' is a cheap version for distance or the Low preset. */
  lod?: 'high' | 'low';
  /**
   * With `lod` 'high': the finer version for an eye at the doorstep, within about eight tiles (nails, a
   * knocker, a number, boards in the shutters). The same shapes and choices, with more on them.
   */
  close?: boolean;
  /** Deterministic variation seed (for example an entity id), so both laptops match. */
  seed?: number;
}

/** Points of interest in kit-local coordinates (the same space as `build`). */
export interface KitAnchors {
  /** Chimney tops that puff smoke. */
  smoke?: [number, number, number][];
  /** Lantern flames and lit windows, for ground glow and night lights. */
  lights?: [number, number, number][];
  /**
   * A lamp's glass as boxes (middle and half size), for a client that draws the kit
   * with `flame: 'off'` and lights each lamp itself as the lamplighter reaches it (kits/lamplight.ts).
   */
  flames?: { center: [number, number, number]; half: [number, number, number] }[];
  /**
   * The painted board where custom sign text goes (center just off the board, the
   * direction it faces, and its size), so the renderer can letter it with a canvas texture.
   */
  sign?: {
    center: [number, number, number];
    normal: [number, number, number];
    width: number;
    height: number;
  };
  /**
   * Animals that live in pens on the plot (sheep in a pasture, cows by the dairy,
   * hens in a yard). Pens are kit-local rects [x0, z0, x1, z1] at ground level; the renderer keeps
   * `count` animals of `kind` wandering and grazing inside each.
   */
  animals?: { kind: AnimalKind; pen: [number, number, number, number]; count: number }[];
  // Where a plot's dressing goes (docs/spec/20-architecture.md, V3 contracts). All
  // optional: `anchorsFor` (anchors.ts) derives any a building kit leaves out from its footprint and
  // entrance, so a kit gives one only where the derived place is wrong. Names are append-only.
  /** The doorstep: a point on the plot's front edge in front of the door, facing out (+z by default). */
  door?: AnchorPoint;
  /** A yard in front of or beside the house, off its walls: boots, a pram, a washing line, a cat. */
  yard?: AnchorRect;
  /** Runs along the plot's sides and back, facing out: garden walls, fences, a row of pots. */
  walls?: AnchorRun[];
  /** Window sills on the street face, facing out: loaves cooling, a window box, a sill lamp. */
  sills?: AnchorPoint[];
  /** A shop front: the strip before the facade under the awning line, where goods are set out. */
  front?: AnchorRect;
  /** A garden at the back of the plot: beds, a shed, skeps, a fruit tree. */
  garden?: AnchorRect;
  /** Points against the walls under the eaves, facing out: a woodpile, barrels, a ladder. */
  eaves?: AnchorPoint[];
  // What the wind and the hour turn (the client's wind toys layer draws them).
  /** Weathervanes: the top of each spike's foot, where the cock turns into the wind (`vaneArt`). */
  vanes?: [number, number, number][];
  /** Clock faces: the middle of the face, the way it looks (unit) and the face's radius, for the hands. */
  clocks?: { center: [number, number, number]; normal: [number, number, number]; radius: number }[];
  /** A works' tall stacks: the top of each, where a steam mill's plume starts (drifting with the day's wind). */
  stacks?: [number, number, number][];
}

/**
 * A point on a plot in kit-local space (the same space as `build`; y = 0 is the ground) and
 * the way a piece set there faces, as a unit vector on the ground plane [x, z].
 */
export interface AnchorPoint {
  at: [number, number, number];
  facing: [number, number];
}

/**
 * A rectangle of ground in kit-local space. `size` is [across, along]: across runs at right
 * angles to `facing`, along runs with it. A piece set in it faces `facing`.
 */
export interface AnchorRect {
  center: [number, number, number];
  size: [number, number];
  facing: [number, number];
}

/** A straight run on the ground in kit-local space, its pieces facing `facing` (outward). */
export interface AnchorRun {
  start: [number, number, number];
  end: [number, number, number];
  facing: [number, number];
}

/** Animals the renderer can keep in a pen. */
export type AnimalKind = 'sheep' | 'cow' | 'goat' | 'hen' | 'pig' | 'pony';

/** A separately animated piece, such as windmill sails. */
export interface KitPart {
  geometry: BufferGeometry;
  /** Pivot in kit-local coordinates. */
  pivot: [number, number, number];
  /** Spin axis (unit vector, kit-local) and speed in radians per second. */
  spinAxis?: [number, number, number];
  spinSpeed?: number;
}

/**
 * A procedural piece. Geometry is in tile units (1 tile = 1 world unit, 1 height level = 0.5)
 * with vertex colors. Buildings span [0, w] x [0, d] with the entrance facing +z; decor and
 * trees are centered on the origin with their base at y = 0 and linear decor runs along +x.
 *
 * Geometry may carry a `glow` vertex attribute (itemSize 1): 1 on window panes (lit
 * in a seeded share of homes each evening), 2 on lantern flames and fires (lit every night), 0
 * elsewhere. Renderers treat a missing attribute as all 0. 3 on a lamp's lit glass that the
 * client draws when the lamplighter reaches it (`lampFlameGeometry`), burning from dusk.
 */
export interface Kit {
  id: string;
  /**
   * 'nature' props (bushes, rocks, reeds...) that the renderer scatters. C4E:
   * 'vehicle' (carts) and 'animal' (sheep, cows, ponies), drawn by the renderer's own layers.
   */
  kind: 'building' | 'decor' | 'tree' | 'nature' | 'vehicle' | 'animal';
  /** The footprint (and entrance) the kit is drawn for when no def says otherwise. */
  footprint?: { size: [number, number]; entrance: [number, number] };
  build(opts?: KitBuildOptions): BufferGeometry;
  /** Anchors for effects (smoke, lights). Optional. */
  anchors?(opts?: KitBuildOptions): KitAnchors;
  /** Animated parts drawn in addition to `build`. Optional. */
  parts?(opts?: KitBuildOptions): KitPart[];
}
