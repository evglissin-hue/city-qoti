import { signal } from '@preact/signals';
import { content } from '@qoti/content';
import { MAX_RUN_SEGMENTS, TILE_FP } from '@qoti/sim';
import { rejectText } from '../../ui/messages';
import { costBlock, decorChoices, laidByOf } from '../catalog';
import { runWithGaps } from '../compose/runs';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { Tool } from '../tool';

const center = (t: number) => t * TILE_FP + TILE_FP / 2;

/**
 * Linear decor: drag a line and it becomes a run of 1-tile segments. A run that crosses a path or
 * road leaves an opening there (an arch in a hedge, a gate in a fence or wall) and goes out as
 * pieces; a run that crosses none goes out as the plain run.
 */
export function fenceTool(ctx: ToolContext): Tool {
  const variant = signal('fence');
  let start: [number, number] | null = null;
  let end: [number, number] | null = null;
  let cx = 0;
  let cy = 0;

  function preview() {
    const def = content.decorById.get(variant.value);
    if (!def || !start || !end) return null;
    const run = runWithGaps(ctx.mirror, def, start, end);
    const locked = decorChoices(ctx.mirror, 'hearth', true).find((c) => c.def.id === def.id)?.locked;
    const blocked = locked
      ? 'LOCKED'
      : laidByOf(ctx.mirror, def.id) > 0
        ? null
        : costBlock(ctx.mirror, def.cost);
    const shut = run.check.ok && ctx.mirror.decorShutsDoor(run.segments);
    const check = blocked
      ? { ok: false, reason: blocked }
      : shut
        ? { ok: false, reason: 'CUT_OFF' as const }
        : run.check;
    ctx.render.setGhost({ kind: 'decorRun', def: def.id, segments: run.segments, valid: check.ok });
    cursorHint(check.ok ? null : rejectText(check.reason), cx, cy);
    return { def, run, check };
  }

  return {
    id: 'fence',
    lane: 'hearth',
    icon: '╫',
    label: 'Fence',
    hint: 'Drag to draw',
    order: 50,
    get variants() {
      return decorChoices(ctx.mirror, 'hearth', true).map((c) => ({ id: c.def.id, label: c.def.name }));
    },
    variant,
    pointerDown(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      start = [center(p.tile.x), center(p.tile.z)];
      end = start;
      preview();
    },
    pointerMove(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      end = [center(p.tile.x), center(p.tile.z)];
      if (start) preview();
      else ctx.render.setGhost({ kind: 'tiles', tiles: [[p.tile.x, p.tile.z]], valid: true });
    },
    pointerUp() {
      const result = preview();
      const from = start;
      const to = end;
      start = null;
      cursorHint(null);
      if (!result || !from || !to) return;
      if (!result.check.ok) {
        ctx.ui.toast(rejectText(result.check.reason));
        return;
      }
      if (result.run.dropped === 0) {
        ctx.submit({ t: 'decor.placeRun', def: result.def.id, from, to });
        return;
      }
      ctx.submit({
        t: 'decor.placeRun',
        def: result.def.id,
        from,
        to,
        pieces: result.run.segments.slice(0, MAX_RUN_SEGMENTS),
      });
    },
    exit() {
      start = null;
      end = null;
      ctx.render.setGhost(null);
      cursorHint(null);
    },
  };
}
