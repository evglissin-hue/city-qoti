// Laying the evening's way (docs/spec/23-two-at-the-table.md, 3). A click puts the way by there, Backspace
// takes the last point back; either of you, at once, and both screens show it. The sim finds the streets in
// between. The tool has no place in the toolbar: the lantern on the table takes it out (ui/walk/WayCard.tsx).
import { WALK } from '@qoti/content';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import { WAY_TOOL } from '../stroll';
import type { Tool } from '../tool';


/** Nothing walkable within this many tiles of the pointer, and a click would find no street. */
export function streetNear(
  road: (x: number, z: number) => number,
  x: number,
  z: number,
  reach: number = WALK.snap,
): [number, number] | null {
  let best: [number, number] | null = null;
  let far = Infinity;
  for (let dz = -reach; dz <= reach; dz++)
    for (let dx = -reach; dx <= reach; dx++) {
      const ring = Math.max(Math.abs(dx), Math.abs(dz)) * 1000 + dx * dx + dz * dz;
      if (ring >= far || !road(x + dx, z + dz)) continue;
      far = ring;
      best = [x + dx, z + dz];
    }
  return best;
}

export function wayTool(ctx: ToolContext): Tool {
  const clear = (): void => {
    ctx.render.setGhost(null);
    cursorHint(null);
  };
  const spot = (x: number, z: number): [number, number] =>
    streetNear((tx, tz) => ctx.mirror.road(tx, tz), x, z) ?? [x, z];
  const full = (): boolean => (ctx.mirror.walk.value?.now?.points.length ?? 0) >= WALK.points;
  return {
    id: WAY_TOOL,
    lane: 'shared',
    icon: 'lantern',
    label: 'The evening’s way',
    order: 99,
    modes: ['standard'],
    hidden: () => true,
    pointerMove(p) {
      if (!p.tile) return clear();
      const [x, z] = spot(p.tile.x, p.tile.z);
      ctx.render.setGhost({ kind: 'tiles', tiles: [[x, z]], valid: !full() });
      cursorHint(full() ? rejectText('TOO_MANY') : null, p.clientX, p.clientY);
    },
    pointerUp(p) {
      if (!p.tile || p.button !== 0 || full()) return;
      ctx.submit({ t: 'walk.point', x: p.tile.x, z: p.tile.z });
    },
    key(e) {
      if (e.key !== 'Backspace' && e.key !== 'Delete') return false;
      if (ctx.mirror.walk.value?.now?.points.length) ctx.submit({ t: 'walk.unpoint' });
      return true;
    },
    pointerLeave: clear,
    exit: clear,
  };
}
