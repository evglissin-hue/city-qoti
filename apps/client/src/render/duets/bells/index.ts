import type { Act } from '../scene';
import { plateOf } from '../seeOff';
import { BellsRig } from './rig';
import { bellsGround, BellsScene } from './scene';

/** Ring them in: three bells, two sets of ropes, and a phrase between them. */
export const bells: Act<BellsScene> = {
  open: (m, d, before) => new BellsScene(bellsGround(m, d.tile, d.subject), d, plateOf(m, d), before),
  rig: (ctx, scene) => new BellsRig(ctx, scene),
};
