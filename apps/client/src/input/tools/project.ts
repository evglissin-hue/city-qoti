import { effect, signal } from '@preact/signals';
import { content } from '@qoti/content';
import { canPlaceBuilding, footprintSize, footprintTiles, type Rot4, wouldEnclose } from '@qoti/sim';
import type { TilePick } from '../../render/api';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { INPUT_COPY } from '../copy';
import { cursorHint } from '../hint';
import type { Tool } from '../tool';

/** The one extra word the village sign's site gets: nothing enforces it, it is only tradition. */
export const SIGN_HINT = 'By the gate is traditional.';

/**
 * P7I: places the site of a Village project. The variant is the project's id; the ghost is the
 * project's building, checked as the build tool checks a building (the sim's project.start asks the
 * same questions), and a click sends `project.start` instead of `build.place`. One site and the tool
 * puts itself away (when the project shows in the Mirror, so a refusal leaves the ghost in hand), and
 * the Projects book opens on it. Not in the toolbar: the book's Start button picks it.
 */
export function projectTool(ctx: ToolContext): Tool {
  const variant = signal('village-sign');
  let rot: Rot4 = 0;
  let tile: TilePick | null = null;
  let cx = 0;
  let cy = 0;
  let stop: (() => void) | null = null;

  const buildingOf = () => {
    const project = content.projectById.get(variant.value);
    return project ? content.buildingById.get(project.building) : undefined;
  };

  function preview() {
    const def = buildingOf();
    if (!tile || !def) {
      ctx.render.setGhost(null);
      cursorHint(null);
      return null;
    }
    const [w, d] = footprintSize(def, rot);
    const x = tile.x - Math.floor((w - 1) / 2);
    const z = tile.z - Math.floor((d - 1) / 2);
    const place = canPlaceBuilding(ctx.mirror, def, x, z, rot);
    // As for a building: a door nobody can walk to, or a footprint that shuts a neighbor in, is CUT_OFF.
    const cutOff =
      place.ok &&
      (!ctx.mirror.townReaches({ def: def.id, x, z, rot }) ||
        wouldEnclose(
          ctx.mirror,
          footprintTiles(def, x, z, rot).map(([tx, tz]): [number, number, string] => [tx, tz, def.id]),
          [...ctx.mirror.buildings.values()],
          ctx.mirror.meta.valleyGate,
          ctx.mirror.decorClosedTiles(),
        ).length > 0 ||
        !ctx.mirror.placedReaches({ def: def.id, x, z, rot }));
    const check = cutOff ? { ok: false, reason: 'CUT_OFF' as const } : place;
    ctx.render.setGhost({ kind: 'building', def: def.id, x, z, rot, valid: check.ok });
    const tradition = variant.value === 'village-sign' ? SIGN_HINT : null;
    const why = check.ok ? tradition : rejectText(check.reason);
    cursorHint(why ? `${why} ${INPUT_COPY.turnHint}` : INPUT_COPY.turnHint, cx, cy);
    return { x, z, check };
  }

  return {
    id: 'project',
    lane: 'shared',
    icon: 'project',
    label: 'Village project',
    hint: 'R turns it, Shift+R back; click to mark out the site',
    order: 96,
    modes: ['standard'],
    hidden: () => true,
    variant,
    enter() {
      // Once the Mirror shows the project, the site is down: put the tool away and show the book.
      stop = effect(() => {
        if (!ctx.mirror.project.value) return;
        queueMicrotask(() => {
          ctx.ui.leave?.();
          ctx.ui.openPanel?.('projects');
        });
      });
    },
    pointerMove(p) {
      tile = p.tile;
      cx = p.clientX;
      cy = p.clientY;
      preview();
    },
    pointerDown(p) {
      tile = p.tile;
      const spot = preview();
      if (!spot) return;
      if (spot.check.ok) ctx.submit({ t: 'project.start', def: variant.value, x: spot.x, z: spot.z, rot });
      else ctx.ui.toast(rejectText(spot.check.reason));
    },
    key(e) {
      const k = e.key.toLowerCase();
      if (k !== 'r' && k !== 't') return false;
      const back = k === 't' || e.shiftKey;
      rot = ((rot + (back ? 3 : 1)) % 4) as Rot4;
      preview();
      return true;
    },
    exit() {
      stop?.();
      stop = null;
      tile = null;
      ctx.render.setGhost(null);
      cursorHint(null);
    },
  };
}
