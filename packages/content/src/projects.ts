import type { BuildingDef, ChronicleTemplate, ProjectDef } from './types';

// Village projects (P7I, docs/build/cycle-p7i-projects.md): one at a time, started by either seat at
// Village rank. Each stage's goods come in through the construction path (haulers, as for any site),
// then the Hearth calls a work day and volunteers raise the stage. The village sign is the small
// first one: its `unlocks` open the other three. Goods are ones a Village makes (timber, stone,
// brick), so every project can finish in a reachable town (firewood is left to the hearths).
//
// The buildings are never in the build menu (`modes: []`): only a project puts one up.

// --- The finished pieces --------------------------------------------------------------------------

export const villageSignBuilding: BuildingDef = {
  id: 'village-sign',
  name: 'Village sign',
  lane: 'shared',
  category: 'landmark',
  size: [2, 1],
  entrance: [0, 0],
  upkeep: 0,
  charm: [
    { category: 'view', value: 6, radius: 4 },
    { category: 'comfort', value: 3, radius: 3 },
  ],
  tags: ['project'],
  modes: [],
  art: { kit: 'village-sign' },
};

export const greatBarnBuilding: BuildingDef = {
  id: 'great-barn',
  name: 'Great barn',
  lane: 'shared',
  category: 'storage',
  size: [4, 3],
  entrance: [1, 2],
  placement: [{ kind: 'road' }],
  upkeep: 2,
  jobs: { count: 2, role: 'porter' },
  storage: 1000,
  coverage: [{ kind: 'logistics', radius: 24 }],
  charm: [
    { category: 'view', value: 3, radius: 3 },
    { category: 'noise', value: -1, radius: 2 },
  ],
  tags: ['storehouse', 'outlet', 'project'],
  stores: ['food', 'fuel', 'materials'],
  modes: [],
  art: { kit: 'great-barn' },
};

export const bandstandBuilding: BuildingDef = {
  id: 'bandstand',
  name: 'Bandstand',
  lane: 'shared',
  category: 'landmark',
  size: [3, 3],
  entrance: [1, 2],
  upkeep: 1,
  host: { seats: 0, standing: 8, kinds: ['meet'] },
  charm: [
    { category: 'comfort', value: 8, radius: 4 },
    { category: 'view', value: 4, radius: 4 },
  ],
  tags: ['project'],
  modes: [],
  art: { kit: 'bandstand' },
};

export const beaconBuilding: BuildingDef = {
  id: 'beacon',
  name: 'Beacon',
  lane: 'shared',
  category: 'landmark',
  size: [2, 2],
  entrance: [0, 1],
  upkeep: 1,
  charm: [
    { category: 'view', value: 5, radius: 5 },
    { category: 'light', value: 1, radius: 4, nightValue: 4 },
  ],
  tags: ['project'],
  modes: [],
  art: { kit: 'beacon' },
};

// --- The projects -----------------------------------------------------------------------------------

export const bandstand: ProjectDef = {
  id: 'bandstand',
  name: 'A bandstand on the green',
  blurb: 'A proper bandstand, with a roof, a rail and room for the whole band to argue about tempo.',
  gives: 'The festival band plays from it, and on fair days so might anyone with a fiddle.',
  rank: 'village',
  building: 'bandstand',
  stages: [
    { name: 'Footings', goods: [['stone', 12]], volunteers: 4 },
    { name: 'Deck and posts', goods: [['timber', 16]], volunteers: 5 },
    {
      name: 'The roof',
      goods: [
        ['timber', 10],
        ['brick', 6],
      ],
      volunteers: 6,
    },
    { name: 'Rail and bunting', goods: [['timber', 6]], volunteers: 5 },
  ],
  unlocks: ['bandstand-green'],
};

export const barnRaising: ProjectDef = {
  id: 'barn-raising',
  name: 'A barn raising',
  blurb: 'A great barn, raised in a day by everyone who can lift a beam and several who cannot.',
  gives: 'Room for the harvest and the woodpile, and a barn dance every autumn.',
  rank: 'village',
  building: 'great-barn',
  stages: [
    { name: 'Footings', goods: [['stone', 14]], volunteers: 4 },
    { name: 'Sill and floor', goods: [['timber', 18]], volunteers: 5 },
    { name: 'The raising', goods: [['timber', 20]], volunteers: 8 },
    { name: 'Rafters', goods: [['timber', 14]], volunteers: 6 },
    {
      name: 'Boards and roof',
      goods: [
        ['timber', 12],
        ['brick', 8],
      ],
      volunteers: 5,
    },
  ],
};

export const beacon: ProjectDef = {
  id: 'beacon',
  name: 'A beacon on the hill',
  blurb: 'A stone beacon with an iron basket, for lighting when there is something worth saying.',
  gives: 'It burns on festival nights, and when trouble is on the road, so the whole valley knows.',
  rank: 'village',
  building: 'beacon',
  stages: [
    { name: 'The plinth', goods: [['stone', 18]], volunteers: 4 },
    {
      name: 'The iron basket',
      goods: [
        ['brick', 6],
        ['timber', 6],
      ],
      volunteers: 5,
    },
    { name: 'First wood', goods: [['timber', 10]], volunteers: 4 },
  ],
};

export const villageSign: ProjectDef = {
  id: 'village-sign',
  name: 'The village sign',
  blurb: "A carved sign at the gate with the valley's name on it, so visitors know where they are.",
  gives: 'The name, carved and painted, and the nerve to try something bigger.',
  rank: 'village',
  building: 'village-sign',
  stages: [
    { name: 'Pegs and string', goods: [['stone', 4]], volunteers: 3 },
    { name: 'The posts', goods: [['timber', 6]], volunteers: 3 },
    { name: 'Carving and paint', goods: [['timber', 4]], volunteers: 4 },
  ],
  unlocks: ['barn-raising', 'bandstand', 'beacon'],
};

// --- The Chronicle ---------------------------------------------------------------------------------
// Params: {project} (the piece, never first in a sentence: "the village sign"), {credit} (who started it,
// or who called the last work day), {stage} (the stage's name), {hands} ("eleven pairs of hands").

export const projectStarted: ChronicleTemplate = {
  kind: 'project-started',
  text: [
    'A site for {project} has been paced out by {credit}. Pegs went in, and so did the first opinions.',
    'Work begins on {project}, on the word of {credit}. The town has already started arguing about the paint.',
    'A notice went up on the town hall: {project}, volunteers wanted. The first name on it, in large letters, was {credit}.',
  ],
};

export const projectDone: ChronicleTemplate = {
  kind: 'project-done',
  text: [
    'Finished at last: {project}, built by {hands} on their days off. The band played, a little early and very loud.',
    'The last nail went into {project} this afternoon. {hands} stood back, admired it, and went to find a cup of tea.',
    'With {hands} and a great deal of advice from the sidelines, {project} is done. Nobody has stopped looking at it.',
  ],
};

export const barnDance: ChronicleTemplate = {
  kind: 'barn-dance',
  text: [
    'The great barn held its autumn dance. The hay was swept into corners, and so, briefly, were the grudges.',
    'A barn dance tonight: two fiddles, one accordion, and a caller who knew most of the steps.',
    'The whole of {town} seemed to fit in the great barn for the dance, which says something about the barn and something about the dancing.',
  ],
};

export const projectCancelled: ChronicleTemplate = {
  kind: 'project-cancelled',
  text: [
    'Work on {project} has been called off. The materials went back to the stores, and the pegs went back to being pegs.',
    'Work on {project} is stopped, by {credit}. Everyone agrees it was a good idea, for another year.',
    'Work on {project} is off, on the word of {credit}. The stacks were carried back, and the site is a field again, with opinions.',
  ],
};
