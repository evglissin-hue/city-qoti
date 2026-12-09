import type { TreeDef } from './types';

// Forest trees live in the `tree` map layer. Ornamental trees are decor (see decor.ts).
//
// P9G: this table is the one place a species is described. The sim, the renderer, the paper map,
// the street namer, hover and the Tree tool all read it, so a new species is one row here and one
// art kit (packages/art/src/kits/trees.ts). `species` is the saved tree layer's value (species * 8 +
// stage): never renumber a row.

export const birch: TreeDef = {
  id: 'birch',
  name: 'Birch',
  species: 2,
  deciduous: true,
  art: { kit: 'birch' },
  shade: 2,
  litter: 'leaf',
  glyph: { shape: 'slim', ink: 'birch' },
  streetWord: 'Birch',
  line: 'Pale, papery and first into leaf.',
  habitat: 'wood',
};

export const maple: TreeDef = {
  id: 'maple',
  name: 'Maple',
  species: 5,
  deciduous: true,
  art: { kit: 'maple' },
  shade: 4,
  litter: 'leaf',
  glyph: { shape: 'round', ink: 'maple' },
  streetWord: 'Maple',
  line: 'Quiet all summer, then the loudest thing in autumn.',
  habitat: 'broadleaf',
};

export const oak: TreeDef = {
  id: 'oak',
  name: 'Oak',
  species: 1,
  deciduous: true,
  art: { kit: 'oak' },
  shade: 0,
  litter: 'leaf',
  glyph: { shape: 'broad', ink: 'oak' },
  streetWord: 'Oak',
  line: 'Takes its time and expects you to wait.',
  habitat: 'wood',
};

export const pine: TreeDef = {
  id: 'pine',
  name: 'Pine',
  species: 3,
  deciduous: false,
  art: { kit: 'pine' },
  shade: 1,
  litter: 'needle',
  glyph: { shape: 'cone', ink: 'pine' },
  streetWord: 'Pine',
  line: 'Keeps its needles, and its counsel, all year.',
  habitat: 'wood',
};

export const poplar: TreeDef = {
  id: 'poplar',
  name: 'Poplar',
  species: 6,
  deciduous: true,
  art: { kit: 'poplar' },
  shade: 5,
  litter: 'leaf',
  glyph: { shape: 'column', ink: 'poplar' },
  streetWord: 'Poplar',
  line: 'Tall, narrow and happiest in a row. Nobody plants just one.',
  habitat: 'planted',
};

export const rowan: TreeDef = {
  id: 'rowan',
  name: 'Rowan',
  species: 7,
  deciduous: true,
  art: { kit: 'rowan' },
  shade: 6,
  litter: 'leaf',
  glyph: { shape: 'small', ink: 'rowan' },
  streetWord: 'Rowan',
  line: 'White blossom in spring, red berries after. The birds keep a list.',
  habitat: 'conifer',
};

export const willow: TreeDef = {
  id: 'willow',
  name: 'Willow',
  species: 4,
  deciduous: true,
  art: { kit: 'willow' },
  shade: 3,
  litter: 'leaf',
  glyph: { shape: 'weeping', ink: 'willow' },
  streetWord: 'Willow',
  line: 'Keeps its feet near the water and its leaves till last.',
  habitat: 'waterside',
};
