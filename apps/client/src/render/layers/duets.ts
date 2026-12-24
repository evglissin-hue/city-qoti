import { ACTS } from '../duets/acts';
import type { Rig } from '../duets/scene';
import { stage, stepStage } from '../duets/stage';
import type { LayerContext, RenderLayer } from './types';

/**
 * What a thing that takes two is worked with while hands are on it (docs/spec/23-two-at-the-table.md, 8):
 * each act has its own rig (render/duets/<act>/rig.ts). A moving layer that holds nothing and does nothing
 * until an act begins, and lets everything go a little after it ends. The people in it are the agents
 * layer's, stood there by `duetPoses.ts`; what is left lying at the spot before, and the plate after, are
 * `duetMarks.ts`'s, which do not move.
 */
export function duetsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let rig: Rig | null = null;
  let of: unknown = null;

  function clear(): boolean {
    const had = rig !== null;
    rig?.dispose();
    rig = null;
    of = null;
    return had;
  }

  return {
    id: 'duets',
    motion: 'moving',
    init(c) {
      ctx = c;
    },
    update() {
      // Everything it shows is read as it is stepped.
    },
    frame(dt) {
      if (!ctx) return false;
      stepStage(ctx.mirror, false);
      const { scene, duet } = stage;
      if (!scene || !duet) return clear();
      if (of !== scene) {
        clear();
        rig = ACTS[duet.act]!.rig(ctx, scene);
        of = scene;
      }
      rig!.step(duet, stage.news, dt);
      return true;
    },
    dispose() {
      clear();
      ctx = null;
    },
  };
}
