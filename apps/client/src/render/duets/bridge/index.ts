import type { Act } from '../scene';
import { plateOf } from '../seeOff';
import { BridgeRig } from './rig';
import { bridgeGround, BridgeScene } from './scene';

/** Open the bridge: in step from both banks, and a bow on the crown of it. */
export const bridge: Act<BridgeScene> = {
  open: (m, d, before) => {
    const g = bridgeGround(m, d.tile);
    return g && new BridgeScene(m, g, d, plateOf(m, d), before);
  },
  rig: (ctx, scene) => new BridgeRig(ctx, scene),
};
