import type { Act } from '../scene';
import { plateOf } from '../seeOff';
import { LampsRig } from './rig';
import { lampsLayout, LampsScene } from './scene';

/** Light the walk from both ends: a taper each, a dark road, and the wind. */
export const lamps: Act<LampsScene> = {
  open(m, d, before) {
    const layout = lampsLayout(m, d);
    return layout && new LampsScene(m, layout, d, plateOf(m, d), before);
  },
  rig: (ctx, scene) => new LampsRig(ctx, scene),
};
