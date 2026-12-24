import { MAP_SIZE } from '@qoti/sim';
import { clearPeek, peek, PEEK_DWELL, type PeekTarget } from '../../ui/peekState';
import { groundKind } from '../../ui/peekWords';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { PointerInfo, Tool } from '../tool';

/** A pointer that moves less than this (px) while the peek shows leaves it be (a steady hand wobbles). */
const WOBBLE = 5;

/**
 * Click to look at something; left-drag on the ground pans the camera. Resting the pointer on
 * a building or a resident shows a small peek card. So does a piece, a note, a tree, a road, a
 * lot, a field or water (never open grass); a click on bare ground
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
      const target = restingOn(p);
      if (target) peek.value = target;
    }, PEEK_DWELL);
  }

  /**
   * What the resting pointer names. A sign is the sign hover's (input/signHover.ts), so the
   * building under it waits; past buildings and residents, a piece, a note, a tree, and the ground
   * itself (a road, a lot, a field, water). Open grass says nothing.
   */
  function restingOn(p: PointerInfo): PeekTarget | null {
    const at = { x: p.clientX, y: p.clientY };
    if (ctx.render.pickSign?.(p.clientX, p.clientY)) return null;
    if (ctx.render.pickBoard?.(p.clientX, p.clientY)) return { kind: 'board', id: 0, ...at };
    const hit = ctx.render.pickEntity(p.clientX, p.clientY);
    if (hit) return { kind: hit.kind, id: hit.id, ...at };
    if (!p.tile) return null;
    const kind = groundKind(ctx.mirror, p.tile.x, p.tile.z);
    return kind ? { kind, id: p.tile.z * MAP_SIZE + p.tile.x, ...at } : null;
  }

  function stopHover(): void {
    if (dwell) clearTimeout(dwell);
    dwell = 0;
    clearPeek();
    cursorHint(null);
  }

  function select(p: PointerInfo): void {
    // The board outside the hall is the way in to the meeting.
    if (ctx.render.pickBoard?.(p.clientX, p.clientY)) return ctx.ui.openPanel?.('meeting');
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
