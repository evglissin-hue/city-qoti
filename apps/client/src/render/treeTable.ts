// P9G: the forest trees as the client reads them: the content table indexed by the tree layer's
// species number, so the renderer, hover, the inspector and the tools never keep a list of their own.
import { content, type TreeDef } from '@qoti/content';
import { treeSpecies } from '@qoti/sim';

/** The tree table in species order (oak, birch, pine, willow, maple, poplar, rowan). */
export const TREES: readonly TreeDef[] = content.trees.slice().sort((a, b) => a.species - b.species);

const BY_SPECIES: (TreeDef | undefined)[] = [];
for (const t of TREES) BY_SPECIES[t.species] = t;

/** The highest species number in the table (the tree layer's species run 1 to this). */
export const MAX_TREE_SPECIES = TREES[TREES.length - 1]!.species;

/** The tree table's row for a tree layer species number, if there is one. */
export function treeDefOf(species: number): TreeDef | undefined {
  return BY_SPECIES[species];
}

/** The row for a tree layer value (species * 8 + stage), if any. */
export function treeDefAt(value: number): TreeDef | undefined {
  return value ? BY_SPECIES[treeSpecies(value)] : undefined;
}

/** Whether a tree layer value is an evergreen (it keeps its crown, and needles lie under it). */
export function isEvergreen(value: number): boolean {
  return treeDefAt(value)?.deciduous === false;
}
