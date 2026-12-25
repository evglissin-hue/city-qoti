import type { Act } from '../scene';
import { plateOf } from '../seeOff';
import { OakRig } from './rig';
import { oakGround, OakScene } from './scene';

/** Plant the green's oak: one holds it and one fills, and then the other way about. */
export const oak: Act<OakScene> = {
  open: (m, d, before) => new OakScene(oakGround(m, d.tile, d.subject), d, plateOf(m, d), before),
  rig: (ctx, scene) => new OakRig(ctx, scene),
};
