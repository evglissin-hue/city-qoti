// P9G: the Tree tool plants the species picked, offers every species in the tree table, shows the
// chosen tree as its ghost, and a drag still plants a row (an avenue of poplars is the test).
import { content } from '@qoti/content';
import { buildView, canPlantTree, createWorld, defaultSettings, MAP_SIZE, type Command } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { Ghost } from '../../render/api';
import { Mirror } from '../../state/mirror';
import type { ToolContext } from '../context';
import type { PointerInfo } from '../tool';
import { treeTool } from './tree';

function setup() {
  const world = createWorld('p9g-avenue', defaultSettings());
  const mirror = new Mirror();
  mirror.load(buildView(world));
  const sent: Command[] = [];
  const ghosts: (Ghost | null)[] = [];
  const ctx = {
    mirror,
    render: { setGhost: (g: Ghost | null) => ghosts.push(g) },
    submit: (c: Command) => sent.push(c),
    ui: { toast: () => {} },
  } as unknown as ToolContext;
  return { mirror, ctx, sent, ghosts };
}

const at = (x: number, z: number, buttons: number): PointerInfo => ({
  clientX: 0,
  clientY: 0,
  button: 0,
  buttons,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  tile: { x, z } as PointerInfo['tile'],
});

describe('the Tree tool (P9G)', () => {
  it('offers a card for every species in the tree table', () => {
    const { ctx } = setup();
    const tool = treeTool(ctx);
    expect(tool.variants!.map((v) => v.id).sort()).toEqual(content.trees.map((t) => t.id).sort());
    for (const v of tool.variants!) expect(v.label).toBe(content.treeById.get(v.id)!.name);
  });

  it('drags an avenue of poplars, and the ghost is a poplar', () => {
    const { mirror, ctx, sent, ghosts } = setup();
    const tool = treeTool(ctx);
    tool.variant!.value = 'poplar';
    // A free row of eight tiles.
    let row: [number, number] | null = null;
    for (let z = 20; z < MAP_SIZE - 20 && !row; z++)
      for (let x = 20; x < MAP_SIZE - 30 && !row; x++) {
        let ok = true;
        for (let k = 0; k < 8 && ok; k++) ok = canPlantTree(mirror, x + k, z).ok;
        if (ok) row = [x, z];
      }
    expect(row).not.toBeNull();
    const [x0, z0] = row!;
    tool.pointerDown!(at(x0, z0, 1));
    for (let k = 1; k < 8; k++) tool.pointerMove!(at(x0 + k, z0, 1));
    tool.pointerUp!(at(x0 + 7, z0, 0));
    expect(sent).toHaveLength(8);
    for (const c of sent) expect(c).toMatchObject({ t: 'tree.plant', species: 'poplar', z: z0 });
    const last = ghosts.filter(Boolean).at(-1)!;
    expect(last).toMatchObject({ kind: 'tree', species: 'poplar' });
    tool.variant!.value = 'oak';
  });

  it('remembers the last pick for the next tool it makes', () => {
    const { ctx } = setup();
    treeTool(ctx).variant!.value = 'rowan';
    expect(treeTool(ctx).variant!.value).toBe('rowan');
    treeTool(ctx).variant!.value = 'oak';
  });
});
