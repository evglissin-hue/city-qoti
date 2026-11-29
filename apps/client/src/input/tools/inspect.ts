import { MAP_SIZE } from '@qoti/sim';
import { clearPeek, peek, PEEK_DWELL } from '../../ui/peekState';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { PointerInfo, Tool } from '../tool';

/** A pointer that moves less than this (px) while the peek shows leaves it be (a steady hand wobbles). */
const WOBBLE = 5;

/**
 * Click to look at something; left-drag on the ground pans the camera. P4A: resting the pointer on
 * a building or a resident shows a small peek card (never over open ground); a click on bare ground
 * (no road, place, piece or tree) opens nothing and closes the open card.
 */
export function inspectTool(ctx: ToolContext): Tool {
  let down: { x: number; y: number } | null = null;
  let dragging = false;
  let dwell: ReturnType<typeof setTimeout> | 0 = 0;

  function rest(p: PointerInfo): void {
    const shown = peek.value;
    if (shown && Math.abs(p.clientX - shown.x) + Math.abs(p.clientY - shown.y) < WOBBLE) return;
    stopHover();
    dwell = setTimeout(() => {
      dwell = 0;
      const hit = ctx.render.pickEntity(p.clientX, p.clientY);
      if (hit?.kind === 'building' || hit?.kind === 'resident')
        peek.value = { kind: hit.kind, id: hit.id, x: p.clientX, y: p.clientY };
    }, PEEK_DWELL);
  }

  function stopHover(): void {
    if (dwell) clearTimeout(dwell);
    dwell = 0;
    clearPeek();
    cursorHint(null);
  }

  function select(p: PointerInfo): void {
    const hit = ctx.render.pickEntity(p.clientX, p.clientY);
    if (hit?.kind === 'tree')
      ctx.ui.select({ kind: 'tree', x: hit.id % MAP_SIZE, z: Math.floor(hit.id / MAP_SIZE) });
    else if (hit) ctx.ui.select({ kind: hit.kind, id: hit.id });
    else if (
      p.tile &&
      (ctx.mirror.road(p.tile.x, p.tile.z) || ctx.mirror.placeAt(p.tile.z * MAP_SIZE + p.tile.x))
    )
      // A road keeps its street card and a tile in a place opens the place's card.
      ctx.ui.select({ kind: 'tile', x: p.tile.x, z: p.tile.z });
    // Bare ground is not a thing to inspect: it closes the open card.
    else ctx.ui.select(null);
  }

  return {
    id: 'inspect',
    lane: 'shared',
    icon: '◎',
    label: 'Inspect',
    hint: 'Click to look, drag to pan',
    order: 0,
    pointerDown(p) {
      stopHover();
      down = { x: p.clientX, y: p.clientY };
      dragging = false;
    },
    pointerMove(p) {
      if (!down || !(p.buttons & 1)) {
        if (!p.buttons) rest(p);
        return;
      }
      stopHover();
      const dx = p.clientX - down.x;
      const dy = p.clientY - down.y;
      if (!dragging && Math.abs(dx) + Math.abs(dy) < 5) return;
      dragging = true;
      ctx.camera.panByPixels(dx, dy);
      down = { x: p.clientX, y: p.clientY };
    },
    pointerUp(p) {
      if (down && !dragging) select(p);
      down = null;
      dragging = false;
    },
    pointerLeave() {
      stopHover();
    },
    key() {
      // Keys move the camera: the card would be left pointing at the wrong thing.
      stopHover();
      return false;
    },
    exit() {
      stopHover();
      down = null;
      dragging = false;
    },
  };
}
