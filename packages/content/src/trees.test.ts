// P9G: the tree table is the one place a species is described; this checks the table itself.
// (The art kits, the paper map's inks and the ghosts are checked against it in the client:
// apps/client/src/render/treeTable.test.ts.)
import { describe, expect, it } from 'vitest';
import { content, STREET_NAMES, trees } from './index';

describe('the tree table (P9G)', () => {
  it('numbers each species once, from 1, within the tree layer byte (species * 8 + stage)', () => {
    const numbers = trees.map((t) => t.species).sort((a, b) => a - b);
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    for (const t of trees) expect(t.species * 8 + 7, t.id).toBeLessThan(256);
  });

  it('keeps the first three where saved valleys put them', () => {
    expect(content.treeById.get('oak')!.species).toBe(1);
    expect(content.treeById.get('birch')!.species).toBe(2);
    expect(content.treeById.get('pine')!.species).toBe(3);
  });

  it('gives every species a name, a line, a street word, a glyph and a shader kind of its own', () => {
    const shades = new Set<number>();
    for (const t of trees) {
      expect(t.name.length, t.id).toBeGreaterThan(2);
      expect(t.line, t.id).toMatch(/\.$/);
      expect(t.line, t.id).not.toMatch(/—/);
      expect(t.streetWord, t.id).toMatch(/^[A-Z][a-z]+$/);
      expect(t.glyph.ink.length, t.id).toBeGreaterThan(0);
      expect(t.art.kit, t.id).toBe(t.id);
      expect(t.deciduous, t.id).toBe(t.litter === 'leaf');
      shades.add(t.shade);
    }
    expect(shades.size).toBe(trees.length);
  });

  it('names streets after every species, in species order', () => {
    expect(STREET_NAMES.treeWords.map(([s]) => s)).toEqual(trees.map((t) => t.species).sort((a, b) => a - b));
  });

  it('has every species but the poplar growing wild', () => {
    expect(trees.filter((t) => t.habitat === 'planted').map((t) => t.id)).toEqual(['poplar']);
  });
});
