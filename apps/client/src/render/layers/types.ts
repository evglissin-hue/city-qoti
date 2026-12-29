import type { Camera, Material, Scene } from 'three';
import type { Mirror, MirrorChange } from '../../state/mirror';
import type { Ahead, Coming } from '../ahead';
import type { WorldEnv } from '../env';

export interface LayerContext {
  /** Where the layer adds its objects: its own root under the scene (render/layerTags.ts). */
  scene: Scene;
  mirror: Mirror;
  /** The shared kit material (vertex colors, matte). */
  material: Material;
  /** Its twin for beasts and birds, with an ink edge of their own (material.ts); absent in tests. */
  figures?: Material;
  invalidate(): void;
  /** The view camera, for levels of detail and culling in per-frame work. */
  camera: Camera;
  /** Shared look state (time, night, sky, ground lights, camera). Set by the renderer. */
  env?: WorldEnv;
  /** Who makes the beasts' makes in idle moments (render/ahead.ts); without it (tests) each is made where it is wanted. */
  ahead?: Ahead;
}

/** A piece of the scene that keeps itself in step with the Mirror. */
export interface RenderLayer {
  id: string;
  /**
   * `moving` for layers that change while the camera rests (residents, animals, carts, smoke,
   * water, ghosts, overlays, presence, notes); absent or `static` for the rest. The renderer puts
   * the layer's objects on Three.js layer 2 (moving) or 1 (static) (render/layerTags.ts), so V1D can
   * keep the static ones in the still-frame cache. A static layer that changes calls
   * `ctx.invalidate()`, which drops the cache.
   */
  motion?: 'static' | 'moving';
  /**
   * A static layer whose changes move no sun shadow caster (light only: the lights layer,
   * V2B's meadow carpet). Its `invalidate` and `frame()` returning true drop the still frame but
   * leave the cached shadow map alone (render/statics.ts).
   */
  shadowless?: true;
  /**
   * A moving layer showing something that passes the night bloom's threshold right now
   * (fireflies out, fireworks up, the festival fire). At rest the bloom is built once from the still
   * frame and reused; while any moving layer glows, it is built from the whole frame every
   * `LIVE_BLOOM_EVERY` idle frames instead, so the glow keeps its halo (post.ts, `LeanFrame.finish`).
   */
  glowing?(): boolean;
  /**
   * Its figures are the town's (folk, carts, the beasts of the yards): its `frame` is given the town's own time,
   * which stands still while the game is paused (render/townTime.ts). The rest of the valley goes on.
   */
  town?: true;
  init(ctx: LayerContext): void;
  update(change: MirrorChange): void;
  /** Per-frame work; returns true when the frame needs to be drawn. */
  frame?(dt: number): boolean;
  /** What it will want of what takes long to make, for the kinds the valley has now: made in idle moments (render/ahead.ts). */
  coming?(): Coming[];
  dispose(): void;
}

export type LayerFactory = () => RenderLayer;
