// The class check for the forest trees. Every species in the content table must have what the
// game draws and says for it: a kit, a ghost, a shader kind the crown material knows, a mark and
// its inks on the paper map, a name and a line, a street word and a card in the Tree tool. A new
// row in content without any of these fails here, not in a playtest.
import { kitById } from '@qoti/art';
import { content, STREET_NAMES } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { endpaperInk } from '../../../../packages/art/src/palette';
import { TREE_ROWS, treeMarks } from '../worker/endpaperGlyphs';
import { treeGeometry } from './kitGeometry';
import { MAX_TREE_SPECIES, treeDefOf, TREES } from './treeTable';

/** The kinds the crown material's GLSL tells apart (`TREE_KIND_GLSL`, treeMaterial.ts). */
const SHADER_KINDS = [0, 1, 2, 3, 4, 5, 6];
/** The shapes `endpaperGlyphs.ts` draws. */
const GLYPH_SHAPES = ['broad', 'slim', 'cone', 'weeping', 'round', 'column', 'small'];

describe('P9G: every tree in the table is drawn, named and plantable', () => {
  it('the table runs 1 to its highest species with no gaps', () => {
    expect(TREES.map((t) => t.species)).toEqual(TREES.map((_, i) => i + 1));
    expect(MAX_TREE_SPECIES).toBe(content.trees.length);
    for (const t of TREES) expect(treeDefOf(t.species)).toBe(t);
  });

  for (const t of content.trees)
    it(`${t.id}: kit, ghost, shader kind, paper mark, words`, () => {
      // The art kit, at every stage and both levels.
      const kit = kitById.get(t.art.kit);
      expect(kit, `${t.id} kit`).toBeDefined();
      for (let stage = 0; stage <= 3; stage++) {
        expect(kit!.build({ stage }).getAttribute('position').count).toBeGreaterThan(0);
        expect(kit!.build({ stage, lod: 'low' }).getAttribute('position').count).toBeGreaterThan(0);
      }
      // The ghost and the picker's portrait (both treeGeometry): not the magenta stand-in, and marked
      // with the tree's shader kind.
      const g = treeGeometry(t.species, 3);
      expect(g.getAttribute('position').count, `${t.id} ghost`).toBeGreaterThan(36);
      expect(g.getAttribute('tkind').getX(0)).toBe(t.shade);
      expect(SHADER_KINDS).toContain(t.shade);
      // The ghost has a body a plain material can draw: no cards, and leaf where the crown is.
      const ghost = treeGeometry(t.species, 3, true);
      const [card, dab] = [ghost.getAttribute('card'), ghost.getAttribute('dab')];
      let leaf = 0;
      for (let i = 0; i < card.count; i++) {
        expect(Math.abs(card.getZ(i)), `${t.id} ghost card`).toBeLessThan(0.5);
        if (dab.getX(i) < 1) leaf++;
      }
      expect(leaf, `${t.id} ghost leaf`).toBeGreaterThan(150);
      // The paper map: a shape it draws, inks it has, a row in the atlas.
      expect(GLYPH_SHAPES).toContain(t.glyph.shape);
      const inks = endpaperInk as Readonly<Record<string, number>>;
      expect(inks[t.glyph.ink], `${t.id} ink`).toBeTypeOf('number');
      expect(inks[`${t.glyph.ink}Dark`], `${t.id} dark ink`).toBeTypeOf('number');
      expect(t.species).toBeLessThan(TREE_ROWS);
      expect(treeMarks()[t.species]!.shape).toBe(t.glyph.shape);
      // Words: a name, a line, a street word the namer knows.
      expect(t.name.length).toBeGreaterThan(2);
      expect(t.line.length).toBeGreaterThan(10);
      expect(STREET_NAMES.treeWords).toContainEqual([t.species, t.streetWord]);
    });

  it('no two species share a shader kind or a mark', () => {
    expect(new Set(TREES.map((t) => t.shade)).size).toBe(TREES.length);
    expect(new Set(TREES.map((t) => t.glyph.shape)).size).toBe(TREES.length);
  });
});
