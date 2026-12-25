// The garden's year: what each kind of plant that people put in does on each day of it, for the crown
// material (`treeMaterial.ts`), which knows the woods' year from the season's blend. A fruit tree keeps its
// own: a cherry flowers on bare wood and an apple among its first leaves; its fruit sets green, swells,
// colors, hangs a while and comes down; every tree has its own hour in it and every flower on it its own.
//
// Days are the year's, spring's first midnight on, six to a season (`WorldEnv.year`, in quarters of a day,
// so a view at rest is drawn again four times a day for it, when the meadow's plants are drawn again too).
// The functions here are the shader's twins, for the tests and for anything that asks on the CPU.
import { LEAF_KIND } from '@qoti/art';

/** The first of the garden's kinds: `tkind` 0 to 7 are the woods' (treeMaterial.ts). */
export const GARDEN_FIRST = 8;
/** The crown material's `tkind` for what people plant. */
export const GARDEN = {
  apple: 8,
  cherry: 9,
  pear: 10,
  plum: 11,
  /** Clipped box and yew: green all year. */
  box: 12,
  hawthorn: 13,
  rose: 14,
  wisteria: 15,
  /** Virginia creeper and vine: nothing to look at till it turns. */
  creeper: 16,
  /** Ivy: green all year, and shiny about it. */
  ivy: 17,
} as const;
export type GardenKind = (typeof GARDEN)[keyof typeof GARDEN];

type Days = readonly [number, number, number, number];

interface GardenYear {
  name: keyof typeof GARDEN;
  /** In flower: opens from, all open by, first petals down, last ones down. */
  bloom: Days;
  /** In leaf: the same four days. An evergreen has none. */
  leaf: Days | null;
  /** In fruit: sets, ripe by, first one down (or picked), last one down. */
  fruit: Days;
  /** What it turns to, from one tree to the next, and how early in autumn (0 first to 1 last). */
  autumn: readonly [readonly [number, number, number], readonly [number, number, number]];
  turns: number;
  /** What its sprays are cut to, its flowers near and far, and its fruit (`LEAF_KIND`). */
  spray: number;
  fruitCut: number;
}

const NEVER: Days = [90, 91, 92, 93];

/** The kinds in the order of their numbers. */
export const GARDEN_YEAR: readonly GardenYear[] = [
  {
    name: 'apple',
    bloom: [1.5, 2.5, 4.1, 5.3],
    leaf: [1.1, 2.9, 16.3, 17.5],
    fruit: [6.4, 12.4, 14, 16.8],
    autumn: [
      [0.74, 0.5, 0.09],
      [0.62, 0.36, 0.07],
    ],
    turns: 0.5,
    spray: LEAF_KIND.broad,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'cherry',
    bloom: [0.1, 0.9, 3.5, 4.8],
    leaf: [2.7, 4.5, 15.5, 16.8],
    fruit: [5.7, 7.3, 8.6, 10.2],
    autumn: [
      [0.84, 0.3, 0.06],
      [0.74, 0.16, 0.08],
    ],
    turns: 0.08,
    spray: LEAF_KIND.broad,
    fruitCut: LEAF_KIND.cherries,
  },
  {
    name: 'pear',
    bloom: [0.4, 1.3, 3.1, 4.3],
    leaf: [2, 3.8, 16, 17.2],
    fruit: [6.4, 12.6, 13.8, 15.8],
    autumn: [
      [0.72, 0.24, 0.05],
      [0.82, 0.5, 0.08],
    ],
    turns: 0.3,
    spray: LEAF_KIND.broad,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'plum',
    bloom: [-0.4, 0.5, 2.4, 3.5],
    leaf: [1.7, 3.4, 15.3, 16.6],
    fruit: [6.2, 10.4, 11.6, 13.4],
    autumn: [
      [0.7, 0.44, 0.08],
      [0.46, 0.17, 0.12],
    ],
    turns: 0.22,
    spray: LEAF_KIND.small,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'box',
    bloom: NEVER,
    leaf: null,
    fruit: NEVER,
    autumn: [
      [0.3, 0.32, 0.1],
      [0.3, 0.32, 0.1],
    ],
    turns: 9,
    spray: LEAF_KIND.small,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'hawthorn',
    bloom: [3.4, 4.5, 6.4, 7.6],
    leaf: [0.3, 1.7, 15.2, 16.8],
    fruit: [10.5, 13, 18.4, 20],
    autumn: [
      [0.6, 0.27, 0.06],
      [0.5, 0.13, 0.06],
    ],
    turns: 0.4,
    spray: LEAF_KIND.small,
    fruitCut: LEAF_KIND.haws,
  },
  {
    name: 'rose',
    bloom: [5.4, 7, 14.4, 16.4],
    leaf: [0.9, 2.7, 16.6, 18],
    fruit: [13.6, 15.4, 19, 21],
    autumn: [
      [0.68, 0.48, 0.1],
      [0.6, 0.3, 0.08],
    ],
    turns: 0.7,
    spray: LEAF_KIND.small,
    fruitCut: LEAF_KIND.haws,
  },
  {
    name: 'wisteria',
    bloom: [3.2, 4.5, 6.8, 8],
    leaf: [3, 5, 15.8, 17],
    fruit: NEVER,
    autumn: [
      [0.8, 0.62, 0.14],
      [0.74, 0.54, 0.12],
    ],
    turns: 0.4,
    spray: LEAF_KIND.small,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'creeper',
    bloom: NEVER,
    leaf: [2, 4, 16, 17.4],
    fruit: NEVER,
    autumn: [
      [0.72, 0.07, 0.05],
      [0.82, 0.2, 0.05],
    ],
    turns: 0,
    spray: LEAF_KIND.broad,
    fruitCut: LEAF_KIND.fruit,
  },
  {
    name: 'ivy',
    bloom: NEVER,
    leaf: null,
    fruit: NEVER,
    autumn: [
      [0.24, 0.31, 0.12],
      [0.24, 0.31, 0.12],
    ],
    turns: 9,
    spray: LEAF_KIND.broad,
    fruitCut: LEAF_KIND.fruit,
  },
];

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const fract = (x: number): number => x - Math.floor(x);
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const kindOf = (k: number): GardenYear => GARDEN_YEAR[Math.round(k) - GARDEN_FIRST]!;

/** How far apart two trees of a kind keep their year (days). */
const LUCK = 0.5;

/** How much of its leaf a plant of kind `k` with dice `s` (0 to 1) carries on a day. */
export function leafOn(k: number, s: number, year: number): number {
  const d = kindOf(k).leaf;
  if (!d) return 1;
  const [a, b] = [fract(s * 5.31) * LUCK, fract(s * 7.77) * LUCK];
  return smoothstep(d[0] + a, d[1] + a, year) * (1 - smoothstep(d[2] + b, d[3] + b, year));
}

/** How big a card of a plant is: `what` it is (`GROWS`), its own lot (0 to 1), how much leaf is on. */
export function cardSize(
  k: number,
  s: number,
  what: number,
  rank: number,
  on: number,
  year: number,
  place: number,
): number {
  const G = kindOf(k);
  const lot = fract(rank * 7.77);
  const luck = fract(s * 5.31) * LUCK;
  if (what === 0) {
    // (The dark inside of a near crown's lobe waits till there are leaves enough to be inside of.)
    if (place > 3.1 && place < 3.5) return smoothstep(0.35, 0.9, on);
    return clamp01((on * 1.15 - lot) * 6.7) * (place > 2.5 ? 0.72 + 0.28 * on : 1);
  }
  if (what === 1) {
    const open = smoothstep(G.bloom[0] + luck, G.bloom[1] + luck, year);
    const over = smoothstep(G.bloom[2] + luck, G.bloom[3] + luck, year);
    // (It opens flower by flower and comes down the same way.)
    return clamp01(open * 1.6 - lot * 0.6) * clamp01(((1 - over) * 1.2 - lot) * 6);
  }
  if (what === 2) {
    const falls = G.fruit[2] + (G.fruit[3] - G.fruit[2]) * lot;
    const set = smoothstep(G.fruit[0] + lot * 0.6, G.fruit[0] + 0.8 + lot * 0.6, year);
    return set * (0.45 + 0.55 * smoothstep(G.fruit[0], G.fruit[1] - 0.6, year)) * (year < falls ? 1 : 0);
  }
  if (what === 3) {
    // (Under its blossom a tree's twigs are half hidden.)
    const flower = smoothstep(G.bloom[0], G.bloom[1], year) * (1 - smoothstep(G.bloom[2], G.bloom[3], year));
    return clamp01((1 - on) * 1.7) * (1 - 0.45 * flower);
  }
  if (what === 10) {
    // (Under the tree for a couple of days, till the birds and the frost have had it.)
    const falls = G.fruit[2] + (G.fruit[3] - G.fruit[2]) * lot;
    return year > falls ? 1 - smoothstep(falls + 1.8, falls + 2.6, year) : 0;
  }
  return 1;
}

/** How ripe a fruit is (0 green to 1), by its own lot. */
export function ripeness(k: number, year: number, lot: number): number {
  const d = kindOf(k).fruit;
  const from = d[0] + (d[1] - d[0]) * 0.5;
  return smoothstep(from + lot * 0.6, d[1] + lot * 0.6 - 0.3, year);
}

/** The cut of a card (`LEAF_KIND`), or undefined where the garden has no cut of its own. */
export function rowOf(k: number, place: number, what: number): number | undefined {
  const G = kindOf(k);
  if (what === 1) {
    if (place < 1.5) return G.name === 'rose' ? LEAF_KIND.rose : LEAF_KIND.blossom;
    if (place > 2.5 && place < 3.5) return G.name === 'rose' ? LEAF_KIND.rose : LEAF_KIND.cloud;
    return undefined;
  }
  if (what === 2 || what === 10) return G.fruitCut;
  if (place < 1.5) return G.spray;
  return undefined;
}

export function autumn(k: number, s: number): [number, number, number] {
  const [a, b] = kindOf(k).autumn;
  const t = fract(s * 3.71);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export const turnDay = (k: number): number => kindOf(k).turns;

const f4 = (x: number): string => (Number.isInteger(x) ? `${x}.0` : String(x));
const vec4s = (name: string, rows: readonly (readonly number[])[]): string =>
  `const vec4 ${name}[${rows.length}] = vec4[${rows.length}](${rows
    .map((r) => `vec4(${[0, 1, 2, 3].map((k) => f4(r[k] ?? 0)).join(', ')})`)
    .join(', ')});`;
/** An evergreen's days: in leaf since before the year began. */
const EVER: Days = [-9, -8, 90, 91];

/** What both of the crown material's shaders need of the garden: its days, and which cut a card is. */
export const GARDEN_KIND_GLSL = /* glsl */ `
uniform float uYear;
${vec4s(
  'qFruitDays',
  GARDEN_YEAR.map((g) => g.fruit),
)}
${vec4s(
  'qTurnA',
  GARDEN_YEAR.map((g) => [...g.autumn[0], g.turns]),
)}
${vec4s(
  'qTurnB',
  GARDEN_YEAR.map((g) => [...g.autumn[1]]),
)}
int qPlot(float k) { return int(k + 0.5) - ${GARDEN_FIRST}; }
`;

/** The twins of the functions above, for the vertex shader. */
export const GARDEN_GROWTH_GLSL = /* glsl */ `
${vec4s(
  'qBloomDays',
  GARDEN_YEAR.map((g) => g.bloom),
)}
${vec4s(
  'qLeafDays',
  GARDEN_YEAR.map((g) => g.leaf ?? EVER),
)}
${vec4s(
  'qGardenCuts',
  GARDEN_YEAR.map((g) => [
    g.spray,
    g.name === 'rose' ? LEAF_KIND.rose : LEAF_KIND.blossom,
    g.name === 'rose' ? LEAF_KIND.rose : LEAF_KIND.cloud,
    g.fruitCut,
  ]),
)}
float qGardenLeaf(float k, float s) {
  vec4 d = qLeafDays[qPlot(k)];
  float a = fract(s * 5.31) * ${f4(LUCK)};
  float b = fract(s * 7.77) * ${f4(LUCK)};
  return smoothstep(d.x + a, d.y + a, uYear) * (1.0 - smoothstep(d.z + b, d.w + b, uYear));
}
float qGardenRow(float k, float place, float what) {
  vec4 cuts = qGardenCuts[qPlot(k)];
  if (what > 0.5 && what < 1.5) {
    if (place < 1.5) return cuts.y;
    if (place > 2.5 && place < 3.5) return cuts.z;
  }
  if ((what > 1.5 && what < 2.5) || what > 9.5) return cuts.w;
  return place < 1.5 ? cuts.x : qRow(k, place);
}
float qGardenSize(float k, float s, float what, float rank, float on, float place) {
  float lot = fract(rank * 7.77);
  float luck = fract(s * 5.31) * ${f4(LUCK)};
  if (what < 0.5) {
    if (place > 3.1 && place < 3.5) return smoothstep(0.35, 0.9, on);
    return clamp((on * 1.15 - lot) * 6.7, 0.0, 1.0) * (place > 2.5 ? 0.72 + 0.28 * on : 1.0);
  }
  if (what < 1.5) {
    vec4 b = qBloomDays[qPlot(k)] + luck;
    float open = smoothstep(b.x, b.y, uYear);
    float over = smoothstep(b.z, b.w, uYear);
    return clamp(open * 1.6 - lot * 0.6, 0.0, 1.0) * clamp(((1.0 - over) * 1.2 - lot) * 6.0, 0.0, 1.0);
  }
  if (what > 2.5 && what < 3.5) {
    vec4 b = qBloomDays[qPlot(k)];
    float flower = smoothstep(b.x, b.y, uYear) * (1.0 - smoothstep(b.z, b.w, uYear));
    return clamp((1.0 - on) * 1.7, 0.0, 1.0) * (1.0 - 0.45 * flower);
  }
  if (what < 2.5 || what > 9.5) {
    vec4 d = qFruitDays[qPlot(k)];
    float falls = mix(d.z, d.w, lot);
    if (what > 9.5) return uYear > falls ? 1.0 - smoothstep(falls + 1.8, falls + 2.6, uYear) : 0.0;
    float size = smoothstep(d.x + lot * 0.6, d.x + 0.8 + lot * 0.6, uYear);
    return uYear < falls ? size * (0.45 + 0.55 * smoothstep(d.x, d.y - 0.6, uYear)) : 0.0;
  }
  return 1.0;
}
`;

/** The garden's paints, for the fragment shader: its flowers, its fruit, and a cherry's bark. */
export const GARDEN_PAINT_GLSL = /* glsl */ `
float qRipe(float k, float lot) {
  vec4 d = qFruitDays[qPlot(k)];
  return smoothstep(mix(d.x, d.y, 0.5) + lot * 0.6, d.y + lot * 0.6 - 0.3, uYear);
}
// Blossom keeps its own color in the shade, a deeper one: rose under pink, and a cool cream under white.
vec3 qPetalShade(float k, vec3 c) {
  float pink = max(clamp((c.r - c.g) * 3.0, 0.0, 1.0), qIs(k, ${f4(GARDEN.cherry)}));
  return mix(c * vec3(0.7, 0.7, 0.82), c * vec3(0.74, 0.44, 0.62), pink);
}
// Pale bands across a cherry's bark, where it breathes.
vec3 qCherryBark(vec3 c, float bands, float grain) {
  c *= mix(0.8, 1.12, smoothstep(0.3, 0.7, grain));
  return mix(c, c * 1.5 + vec3(0.05, 0.04, 0.03), 0.6 * smoothstep(0.6, 0.74, bands));
}
`;
