import { content } from '@qoti/content';
import { decorChoices } from '../catalog';
import { layoutPieces, type Turn } from '../compose/layout';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import { chosenPattern as chosen, putLayoutAway } from '../layoutPick';
import type { Tool } from '../tool';

/**
 * Lay it out (Hearth): a ghost of a pattern's pieces follows the cursor. Click builds them, each
 * piece as its own ordinary command (P4D: no plan to approve first); R turns the layout a quarter;
 * Esc puts it away. A piece that would be refused as things stand is skipped. The undo stack holds
 * one step a piece (it cannot group commands of mixed kinds), so Ctrl+Z takes them back one by one.
 *
 * The renderer shows one ghost at a time and has no mixed-piece kind, so the layout shows as the
 * tiles it covers, tinted valid when every piece would be accepted on the map as it stands.
 */
export function layoutTool(ctx: ToolContext): Tool {
  let turn: Turn = 0;
  let at: [number, number] | null = null;
  let cx = 0;
  let cy = 0;

  const locked = (id: string) =>
    !!decorChoices(ctx.mirror, 'hearth', true).find((c) => c.def.id === id)?.locked ||
    !!decorChoices(ctx.mirror, 'hearth', false).find((c) => c.def.id === id)?.locked;

  function pieces() {
    const def = chosen.value ? content.patternById.get(chosen.value) : undefined;
    if (!def || !at) return null;
    return { def, placed: layoutPieces(def, at, turn, ctx.mirror, locked) };
  }

  function preview() {
    const shown = pieces();
    if (!shown || shown.placed.length === 0) {
      ctx.render.setGhost(null);
      cursorHint(null);
      return null;
    }
    const tiles: [number, number][] = [];
    for (const p of shown.placed)
      for (const t of p.tiles) if (!tiles.some((o) => o[0] === t[0] && o[1] === t[1])) tiles.push(t);
    const bad = shown.placed.filter((p) => p.blocked).length;
    ctx.render.setGhost({ kind: 'tiles', tiles, valid: bad === 0 });
    cursorHint(
      bad === 0
        ? null
        : `${bad} of ${shown.placed.length} pieces will not fit here as things stand and will be skipped.`,
      cx,
      cy,
    );
    return shown;
  }

  // The ghost and its hint go with the layout, whether or not there is a tool to go back to.
  const leave = () => {
    ctx.render.setGhost(null);
    cursorHint(null);
    putLayoutAway();
  };

  return {
    id: 'layout',
    lane: 'hearth',
    icon: 'layout',
    label: 'Lay it out',
    hint: 'Click to lay it out. R turns it, Esc puts it away',
    order: 80,
    hidden: () => chosen.value === null,
    enter() {
      turn = 0;
      at = null;
    },
    pointerMove(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      at = [p.tile.x, p.tile.z];
      preview();
    },
    pointerDown(p) {
      cx = p.clientX;
      cy = p.clientY;
      if (!p.tile) return;
      at = [p.tile.x, p.tile.z];
      const shown = pieces();
      if (!shown || shown.placed.length === 0) return;
      const fits = shown.placed.filter((x) => !x.blocked);
      if (fits.length === 0) {
        ctx.ui.toast(`Nothing of ${shown.def.name} fits there as things stand.`);
        return;
      }
      for (const x of fits) ctx.submit(x.cmd);
      const skipped = shown.placed.length - fits.length;
      ctx.ui.toast(
        `${shown.def.name}: ${fits.length} ${fits.length === 1 ? 'piece goes' : 'pieces go'} down` +
          (skipped ? `, ${skipped} skipped for want of room.` : '.'),
      );
      leave();
    },
    key(e) {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        leave();
        return true;
      }
      if (k !== 'r' && k !== 't') return false;
      const back4 = k === 't' || e.shiftKey;
      turn = ((turn + (back4 ? 3 : 1)) % 4) as Turn;
      preview();
      return true;
    },
    exit() {
      at = null;
      ctx.render.setGhost(null);
      cursorHint(null);
    },
  };
}
