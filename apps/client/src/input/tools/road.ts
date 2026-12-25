import { content } from '@qoti/content';
import { canPaintRoad, type RoadKind } from '@qoti/sim';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { INPUT_COPY } from '../copy';
import { cursorHint } from '../hint';
import { atTheDoor, roadBetween } from '../route';
import type { Tool } from '../tool';

// Streets need the Cobbles innovation (content `requires`), in standard valleys.
// Playtest round six ("path and lane: what's the difference?"): names and hints say what each is for.
const LOOKS: Record<
  RoadKind,
  { lane: Tool['lane']; icon: string; label: string; order: number; hint: string }
> = {
  path: {
    lane: 'hearth',
    icon: '┄',
    label: 'Footpath',
    order: 10,
    hint: 'For folk on foot: cheap and cozy, and enough for a home or a stall. Carts need a cart lane',
  },
  lane: {
    lane: 'ledger',
    icon: '═',
    label: 'Cart lane',
    order: 20,
    hint: 'Wide enough for carts, and at Village rank new homes and shops grow along it',
  },
  street: {
    lane: 'ledger',
    icon: '▦',
    label: 'Street',
    order: 22,
    hint: 'Cobbled, for busy cart traffic; a little noisy',
  },
};

/**
 * Drag from A to B: the tool proposes a straight or L-shaped run and paints it on release. Where that is blocked it
 * bends the other way, or goes round; from the first F of a drag it goes as it is bent. A building at either end stands
 * for its door.
 */
export function roadTool(kind: RoadKind): (ctx: ToolContext) => Tool {
  return (ctx) => {
    let start: [number, number] | null = null;
    let last: [number, number] | null = null;
    let flip = false;
    /** Bent by hand in this drag. */
    let asked = false;
    let cx = 0;
    let cy = 0;

    /** Why this road cannot be painted yet (a locked street), or null. */
    function locked(): string | null {
      const def = content.roads.find((r) => r.id === kind);
      const needs = def?.requires?.innovation;
      if (!needs || ctx.mirror.settings.value.mode !== 'standard') return null;
      if (ctx.mirror.town.value?.unlocked.includes(kind)) return null;
      return INPUT_COPY.streetLocked(content.innovationById.get(needs)?.name ?? needs);
    }

    /** The run from where the drag began, worked out once for a tile and for how the ground is. */
    let runKey = '';
    let run: [number, number][] = [];
    function runTo(end: [number, number]): [number, number][] {
      const m = ctx.mirror;
      const key = `${start!.join()}:${end.join()}:${flip}:${asked}:${m.layerRevision}:${m.decorRevision}`;
      if (key !== runKey) {
        runKey = key;
        run = roadBetween(m, kind, start!, end, flip, asked);
      }
      return run;
    }

    function preview(tiles: [number, number][]) {
      const lock = locked();
      if (lock) {
        cursorHint(lock, cx, cy);
        ctx.render.setGhost({ kind: 'road', road: kind, tiles, valid: false });
        return { ok: false as const, reason: undefined, lock };
      }
      const check = canPaintRoad(ctx.mirror, kind, tiles);
      cursorHint(check.ok ? (start ? INPUT_COPY.roadHint : null) : rejectText(check.reason), cx, cy);
      ctx.render.setGhost({
        kind: 'road',
        road: kind,
        tiles,
        valid: check.ok,
        ...(check.firstBadTile ? { badTile: check.firstBadTile } : {}),
      });
      return check;
    }

    return {
      id: kind,
      ...LOOKS[kind],
      hint: `${LOOKS[kind].hint}. Drag to draw, F flips the bend`,
      pointerMove(p) {
        cx = p.clientX;
        cy = p.clientY;
        if (!p.tile) return;
        last = atTheDoor(ctx.mirror, [p.tile.x, p.tile.z]);
        preview(start ? runTo(last) : [last]);
      },
      pointerDown(p) {
        cx = p.clientX;
        cy = p.clientY;
        if (!p.tile) return;
        start = atTheDoor(ctx.mirror, [p.tile.x, p.tile.z]);
        last = start;
        asked = false;
        preview([start]);
      },
      pointerUp(p) {
        if (!start) return;
        const end = p.tile ? atTheDoor(ctx.mirror, [p.tile.x, p.tile.z]) : (last ?? start);
        const tiles = runTo(end);
        start = null;
        const check = preview(tiles);
        if (check.ok) ctx.submit({ t: 'road.paint', kind, tiles });
        else ctx.ui.toast('lock' in check && check.lock ? check.lock : rejectText(check.reason));
        preview([end]);
      },
      key(e) {
        if (e.key === 'f' || e.key === 'F') {
          flip = !flip;
          asked = true;
          if (start && last) preview(runTo(last));
          return true;
        }
        if (e.key === 'Escape' && start) {
          start = null;
          if (last) preview([last]);
          else ctx.render.setGhost(null);
          cursorHint(null);
          return true;
        }
        return false;
      },
      exit() {
        start = null;
        last = null;
        ctx.render.setGhost(null);
        cursorHint(null);
      },
    };
  };
}
