import type { ChronicleTemplate, GoodFamily } from './types';

// P9I: gatherings (docs/build/cycle-p9-people-and-plenty.md, P9I). The Hearth sets out a picnic or a
// tea party on three by three tiles of open ground; the neighbors round about walk over, sit, eat and
// talk, and go home happier. A third kind is a row here (and a kit and a few words in the client).
// Every number is *(tune)*.

/** A gathering's rules and words. */
export interface GatheringDef {
  /** Stable id (the command's `kind`). */
  id: string;
  /** "Picnic", "Tea party". */
  name: string;
  /** The hour it starts and the hour it ends (game hours). */
  from: number;
  to: number;
  /** The most guests that come. */
  cap: number;
  /** Life stages that are asked ('child', 'young', 'adult', 'elder'). */
  stages: readonly string[];
  /** The family its goods come from, and the units it takes from the stores when it is set. */
  family: GoodFamily;
  portions: number;
  /**
   * Where the guests sit, one per guest in guest order: [dx, dz, heading], in tiles from the center
   * of the site's middle tile, heading in radians (0 faces +z, a quarter turn faces +x). The sim
   * walks each guest to the tile under their seat; the client seats them on it.
   */
  seats: readonly (readonly [dx: number, dz: number, heading: number])[];
  /** A guest seated ("At the picnic") and on the way ("Off to the picnic"). */
  doing: string;
  going: string;
  /** The tool's word for it, and its hint: when and what it costs. */
  label: string;
  hint: string;
  /**
   * News lines. `{n}` is the guests in words ("five"), `{kind}` the gathering's name in lower case.
   * `set` goes to the seat that hosted it; the rest to both.
   */
  news: {
    set: string;
    start: string;
    end: string;
    /** Called off: rain, a storm or snow at its hour. */
    rain: string;
    /** Called off: fewer than the least it goes ahead with. */
    few: string;
    /** Called off: the ground was built on before its hour. */
    site: string;
  };
  /** The chronicle kind written the first time one is held. */
  firstChronicle: string;
}

/** The rules every gathering shares. */
export interface GatheringTuning {
  /** Chebyshev tiles from a home's door to the site within which its folk are asked. */
  reach: number;
  /** The fewest guests a gathering goes ahead with. */
  minGuests: number;
  /** A resident's chance to come, permille, at mood 0; it rises in a straight line to 1000 at mood 100. */
  chanceFloor: number;
  /** The `gathering` mood modifier for each guest who came: points, held this many days. */
  mood: number;
  moodDays: number;
  /** Hours the site stays dressed after it ends (or is called off). */
  clearHours: number;
  /** Children younger than this many days are babies: never asked (the client's BABY_DAYS). */
  babyDays: number;
}

export const GATHERING: GatheringTuning = {
  reach: 16,
  minGuests: 2,
  chanceFloor: 600,
  mood: 6,
  moodDays: 1,
  clearHours: 1,
  babyDays: 24,
};

const Q = Math.PI / 2;

export const picnic: GatheringDef = {
  id: 'picnic',
  name: 'Picnic',
  from: 12,
  to: 15,
  cap: 8,
  stages: ['child', 'young', 'adult', 'elder'],
  family: 'food',
  portions: 6,
  // Two blankets side by side across the middle row; four round each, two on each long edge.
  seats: [
    [-0.7, -0.34, 0],
    [0.3, 0.34, Math.PI],
    [0.7, -0.34, 0],
    [-0.3, 0.34, Math.PI],
    [-0.3, -0.34, 0],
    [0.7, 0.34, Math.PI],
    [0.3, -0.34, 0],
    [-0.7, 0.34, Math.PI],
  ],
  doing: 'At the picnic',
  going: 'Off to the picnic, with a cushion',
  label: 'Picnic',
  hint: 'A picnic at noon. Six portions from the larder.',
  news: {
    set: 'The blankets are down. The picnic is at noon, and the ants have been told nothing.',
    start: 'The picnic has begun. {n} neighbors are on the blankets, comparing sandwiches.',
    end: 'The picnic is packed up. {n} went home full and slightly sunburned.',
    rain: 'Rain at noon, so the picnic is off. The food has gone back to the larder, dry and uneaten.',
    few: 'Nobody much could come to the picnic, so it is off. The larder has its food back.',
    site: 'Something got built on the picnic spot, so the picnic is off. The food went back to the larder.',
  },
  firstChronicle: 'first-picnic',
};

export const tea: GatheringDef = {
  id: 'tea',
  name: 'Tea party',
  from: 15,
  to: 18,
  cap: 5,
  stages: ['adult', 'elder'],
  family: 'treats',
  portions: 4,
  // A short table along the middle row: two stools each side and one at the end.
  seats: [
    [-0.32, -0.36, 0],
    [0.32, 0.36, Math.PI],
    [0.32, -0.36, 0],
    [-0.32, 0.36, Math.PI],
    [0.92, 0, -Q],
  ],
  doing: 'Taking tea',
  going: 'Off to tea, in the good hat',
  label: 'Tea party',
  hint: 'A tea party at three. Four treats from the stores.',
  news: {
    set: "The tea table is laid for three o'clock. Someone has already counted the cakes.",
    start: 'Tea is poured. {n} neighbors are at the table, and the good cups are out.',
    end: 'The tea party is over. {n} guests, one teapot, no crumbs.',
    rain: 'Rain at three, so the tea party is off. The treats have gone back to the stores.',
    few: 'Too few could come to tea, so it is off. The treats have gone back to the stores.',
    site: 'Something got built where the tea table stood, so tea is off. The treats went back to the stores.',
  },
  firstChronicle: 'first-tea',
};

/** The gatherings, one line each in id order. */
// prettier-ignore
export const gatherings: readonly GatheringDef[] = [
  picnic,
  tea,
];

export const gatheringById: ReadonlyMap<string, GatheringDef> = new Map(gatherings.map((g) => [g.id, g]));

// --- Chronicle ------------------------------------------------------------------------------------
// Params: {n} the guests in words, {seat} who hosted it.

export const firstPicnic: ChronicleTemplate = {
  kind: 'first-picnic',
  text: [
    '{town} had its first picnic, laid out by {seat}. {n} came, the pie went first, and a wasp was politely ignored.',
    'The first picnic in {town}: {n} neighbors on two blankets, courtesy of {seat}. Nobody brought enough napkins, which is traditional.',
    '{seat} spread two blankets on the grass and {town} came to sit on them: the first picnic, {n} strong, and nobody mentioned the ants.',
  ],
  notable: true,
};

export const firstTea: ChronicleTemplate = {
  kind: 'first-tea',
  text: [
    '{town} held its first tea party, laid by {seat}. {n} guests, the good cups, and a great deal of news exchanged in low voices.',
    'The first tea party in {town}: {seat} laid the table and {n} came. The cake stand was empty by half past four.',
    'Tea was taken in the open air for the first time in {town}, at a table {seat} laid. {n} came, little fingers were raised, and the pot was refilled twice.',
  ],
  notable: true,
};
