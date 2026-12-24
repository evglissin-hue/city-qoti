// What the river, the wood and the hill leave on the ground in autumn: every move shows itself, on its own
// ground or a step or two off it, the same on both laptops, and nothing is left standing once it is done.
import { createTickCtx, createValley, defaultSettings, MAP_SIZE, type WildMove } from '@qoti/sim';
import { WILD_PARTS, wildTurns } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { groundFor, moveOf } from '../../../../packages/sim/src/systems/wilds/foretell';
import { readLand } from '../../../../packages/sim/src/systems/wilds/land';
import { idlePath } from '../../../../packages/sim/test/wilds/path';
import { Flat } from './wildsMarks';
import { signsOf, type SignReader, type Signs } from './wildsSigns';

const S = MAP_SIZE;
/** How far off its own tiles a mark may stand: the way the deer came is the longest of them. */
const REACH: Readonly<Record<string, number>> = { deer: 8 };

const world = createValley('willow-3', { ...defaultSettings(), mode: 'standard' as const });
const m = world.map;
const reader: SignReader = {
  water: (x, z) => m.water[z * S + x]!,
  tree: (x, z) => m.tree[z * S + x]!,
  road: (x, z) => m.road[z * S + x]!,
  height: (x, z) => m.height[z * S + x]!,
};

/** Any valley's best ground for a move, or for want of a town a dozen tiles of grass that will do for one. */
function told(id: string): WildMove {
  const def = wildTurns.find((d) => d.id === id)!;
  const g = groundFor(readLand(world), def, 0, []);
  if (g) return moveOf(world, def, g, 13, 21);
  const at = 96 * S + 60;
  const parts: Record<string, number[]> = {
    corner: Array(6).fill(WILD_PARTS.copse),
    overgrown: Array(6).fill(WILD_PARTS.overgrown),
    slip: [WILD_PARTS.spill, WILD_PARTS.spill, WILD_PARTS.scar, WILD_PARTS.scar, WILD_PARTS.scar],
  };
  const mine = parts[id] ?? Array(6).fill(0);
  return {
    ...moveOf(world, wildTurns[0]!, { tiles: [at], parts: [mine[0]!], tile: at, score: 0 } as never, 13, 21),
    turn: id,
    power: def.power,
    tiles: mine.map((_, k) => at + (k % 3) + Math.floor(k / 3) * S),
    parts: mine,
    tile: at,
  };
}

/** What can still be seen of a move once it has been made, where the map does not show it: until the thaw. */
const AFTER: ReadonlySet<string> = new Set(['deer', 'silt']);

const everything = (s: Signs): { x: number; z: number }[] => [
  ...s.marks,
  ...s.glows,
  ...s.slots,
  ...[...s.lines.map((l) => l.path), ...s.seams, ...s.bands, ...s.combs].flat().map(([x, z]) => ({ x, z })),
];

describe('the signs of autumn', () => {
  for (const where of ['wood', 'slope'] as const) idlePath(world, createTickCtx(world), where);

  for (const { id } of wildTurns)
    it(`${id}: shows where it will be, and nowhere else`, () => {
      const move = told(id);
      const signs = signsOf(reader, move);
      const all = everything(signs);
      expect(all.length).toBeGreaterThan(6);
      const reach = REACH[id] ?? 1.4;
      for (const p of all) {
        const off = Math.min(
          ...move.tiles.map((t) =>
            Math.max(Math.abs(p.x - (t % S) - 0.5), Math.abs(p.z - Math.floor(t / S) - 0.5)),
          ),
        );
        expect(off, `${id} at ${p.x},${p.z}`).toBeLessThan(reach);
      }
      // The same again, and gone when it has been done or thought better of.
      expect(signsOf(reader, move)).toEqual(signs);
      expect(everything(signsOf(reader, { ...move, standing: 'stayed' }))).toEqual([]);
      const after = signsOf(reader, { ...move, standing: 'made' });
      expect(everything(after).length > 0).toBe(AFTER.has(id));
      expect([...after.lines, ...after.glows, ...after.marks]).toEqual([]);
    });

  it('is a few thousand triangles at the most, in colors that carry their own light', () => {
    const flat = new Flat(() => 0);
    let marks = 0;
    for (const { id } of wildTurns) {
      const s = signsOf(reader, told(id));
      flat.signs(s, S);
      marks += s.marks.length;
    }
    // (All fifteen at once. A year has three.)
    expect(flat.pos.length / 9).toBeLessThan(30_000);
    expect(flat.pos.length / 3).toBe(flat.col.length / 4);
    expect(flat.pos.every(Number.isFinite)).toBe(true);
    expect(marks).toBeLessThan(700);
  });
});
