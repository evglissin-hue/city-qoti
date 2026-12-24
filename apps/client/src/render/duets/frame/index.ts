import type { Act } from '../scene';
import { plateOf } from '../seeOff';
import { FrameRig } from './rig';
import { frameLayout, FrameScene } from './scene';

/** Raise the frame: two ropes, a foreman and eight heaves. */
export const frame: Act<FrameScene> = {
  open(m, d, before) {
    const layout = frameLayout(m, d.subject);
    return layout && new FrameScene(layout, plateOf(m, d), before);
  },
  rig: (ctx, scene) => new FrameRig(ctx, scene),
};
