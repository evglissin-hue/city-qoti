import { signal } from '@preact/signals';
import { content } from '@qoti/content';
import { canPlantTree, type TreeSpecies } from '@qoti/sim';
import { TREES } from '../../render/treeTable';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import { cursorHint } from '../hint';
import type { PointerInfo, Tool } from '../tool';

/** P9G: where the last species picked is kept between visits. */
const REMEMBER = 'qoti.treeSpecies';

function remembered(): TreeSpecies {
  try {
    const id = globalThis.localStorage?.getItem(REMEMBER);
    if (id && content.treeById.has(id)) return id as TreeSpecies;
  } catch {
    // Storage can be off (private windows); the oak it is.
  }
  return 'oak';
}

/** P9G: the species the Tree tool plants, shared by every tool made this session (the last pick sticks). */
const chosen = signal<string>(remembered());
chosen.subscribe((id) => {
  try {
    globalThis.localStorage?.setItem(REMEMBER, id);
  } catch {
    // Nothing to keep it in; it still holds for this session.
  }
});

/** Plant saplings of the chosen species (P9G: any in the tree table): click for one, drag for a row. */
export function treeTool(ctx: ToolContext): Tool {
  let planted = new Set<number>();
  const species = (): TreeSpecies =>
    (content.treeById.has(chosen.value) ? chosen.value : 'oak') as TreeSpecies;

  function preview(p: PointerInfo) {
    if (!p.tile) {
      ctx.render.setGhost(null);
      cursorHint(null);
      return null;
    }
    const check = canPlantTree(ctx.mirror, p.tile.x, p.tile.z);
    ctx.render.setGhost({ kind: 'tree', species: species(), x: p.tile.x, z: p.tile.z, valid: check.ok });
    cursorHint(check.ok ? null : rejectText(check.reason), p.clientX, p.clientY);
    return check;
  }

  function plant(p: PointerInfo, quiet: boolean): void {
    const check = preview(p);
    if (!check || !p.tile) return;
    const key = p.tile.z * ctx.mirror.size + p.tile.x;
    if (planted.has(key)) return;
    planted.add(key);
    if (check.ok) ctx.submit({ t: 'tree.plant', species: species(), x: p.tile.x, z: p.tile.z });
    else if (!quiet) ctx.ui.toast(rejectText(check.reason));
  }

  return {
    id: 'tree',
    lane: 'hearth',
    icon: '♣',
    label: 'Tree',
    hint: 'Drag to plant a row',
    order: 60,
    variants: TREES.map((t) => ({ id: t.id, label: t.name })),
    variant: chosen,
    pointerDown(p) {
      planted = new Set();
      plant(p, false);
    },
    pointerMove(p) {
      if (p.buttons & 1) plant(p, true);
      else preview(p);
    },
    pointerUp() {
      planted = new Set();
    },
    exit() {
      ctx.render.setGhost(null);
      cursorHint(null);
    },
  };
}
