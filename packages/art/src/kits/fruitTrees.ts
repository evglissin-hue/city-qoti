// The trees people plant: apples, cherries, pears and plums, the ones tied to a wall and the ones clipped
// into a row. Grown from `fruitForms.ts` and drawn as the woods are (`trees.ts`: a tree carries its whole
// year at once and the crown material shows what belongs to the day), with what a gardener's tree has more
// of: blossom all over it, and fruit. A kit plants one with `ShapeBuilder.plant('apple', ...)`; the client
// draws it from the crown material's pools (render/planting.ts), which mark its kind (`tkind`) and so its
// days. `params.shape` is one of its kind's shapes, `opts.lod` 'low' the far level, `params.solid` 1 plain
// lumps for a ghost. About a unit tall, on the origin.
import type { BufferGeometry } from 'three';
import type { Lobe } from '../crown';
import { seeded, vary, type V3 } from '../geometry';
import { PLANTED_FORMS } from './fruitForms';
import type { Whip } from './treeForms';
import { drawTree, GROWS, PLACE, TREE_YEAR, TreeBuilder, type PaintedCrown, type Species } from './trees';
import type { Kit, KitBuildOptions } from './types';

/** Grown shapes a planted tree comes in, a young one and its oldest among them. */
export const PLANTED_SHAPES = 6;

interface Orchard extends Species {
  /** Its flower: how each lobe of it may be colored, by the tree's own variety. */
  petals: readonly (readonly number[])[];
  /** Its fruit: a color a variety, how many hang on a lobe, how wide and how much taller than wide. */
  fruit?: { hexes: readonly number[]; per: number; size: number; tall: number };
}

const TREES: Readonly<Record<string, Orchard>> = {
  apple: {
    seed: 61,
    leaf: 0x86a756,
    bark: 0x968673,
    limb: 0x887869,
    twig: 0x9a7f70,
    style: { per: 12, size: 0.56, wrap: 1.7, loose: 0.24 },
    size: 1,
    moss: 1,
    petals: [
      [0xfbe3e8, 0xf6cbd6, 0xfff1ef],
      [0xfdeef0, 0xf8dbe1, 0xfff8f6],
    ],
    fruit: { hexes: [0xcf3a28, 0xd8662c, 0xdaa83a], per: 5, size: 0.028, tall: 0.96 },
  },
  cherry: {
    seed: 71,
    leaf: 0x7fa34e,
    bark: 0x966a5a,
    limb: 0x875c4f,
    twig: 0x94706a,
    style: { per: 11, size: 0.58, wrap: 1.75, loose: 0.26 },
    size: 1,
    moss: 0.35,
    petals: [
      [0xf4b6ca, 0xf8cdd9, 0xfbe0e6],
      [0xf09dba, 0xf4b6ca, 0xf8cad8],
      [0xfadde4, 0xfdeef0, 0xf7cfda],
    ],
    fruit: { hexes: [0xb42233, 0xc7302f], per: 4, size: 0.036, tall: 1 },
  },
  pear: {
    seed: 81,
    leaf: 0x84ae54,
    bark: 0x918579,
    limb: 0x84786d,
    twig: 0x94827a,
    style: { per: 11, size: 0.58, wrap: 1.8, loose: 0.24 },
    size: 1,
    moss: 0.6,
    petals: [
      [0xfdf8ec, 0xf6f0de, 0xfffcf4],
      [0xfbf4ee, 0xfffaf2, 0xf3ecdc],
    ],
    fruit: { hexes: [0xcdbb4c, 0xc2a045], per: 3, size: 0.024, tall: 1.42 },
  },
  plum: {
    seed: 91,
    leaf: 0x7c9c52,
    bark: 0x84726a,
    limb: 0x78665f,
    twig: 0x8c7570,
    style: { per: 10, size: 0.6, wrap: 1.8, loose: 0.3 },
    size: 0.95,
    moss: 0.5,
    petals: [[0xfff7f5, 0xfbeaee, 0xfffdfb]],
    fruit: { hexes: [0x6a4a8c, 0x7d3f6c], per: 3, size: 0.022, tall: 1.15 },
  },
};

/** The trained ones: the tree each is, and how thick its small lobes are hung with leaf and flower. */
const TRAINED: Readonly<Record<string, { tree: string; per: number; petals: number }>> = {
  espalier: { tree: 'pear', per: 7, petals: 6 },
  pleached: { tree: 'pear', per: 11, petals: 8 },
};

const shapeOf = (opts: KitBuildOptions | undefined): number => {
  const asked = opts?.params?.['shape'];
  const v = typeof asked === 'number' ? asked : Math.abs(Math.floor(opts?.seed ?? 0));
  return Math.floor(v) % PLANTED_SHAPES;
};

/** The crown again in flower: the same lobes, heaped a little higher than the twigs. */
function inFlower(c: PaintedCrown, colors: readonly number[], rnd: () => number, per: number): PaintedCrown {
  return {
    ...c,
    lobes: c.lobes.map((l): Lobe => ({
      ...l,
      r: [l.r[0] * 1.02, l.r[1] * 1.05, l.r[2] * 1.02],
      color: vary(colors[Math.floor(rnd() * colors.length)]!, rnd, 0.35),
      petal: true,
    })),
    seed: c.seed + 17,
    style: { per, size: 0.52, wrap: 1.9, loose: 0.26 },
  };
}

/**
 * What hangs from a weeping tree's rim, beside its leaves: bare whips, fine as string, and in spring flowers
 * all the way down them, fewer and smaller to the tip.
 */
function weep(
  t: TreeBuilder,
  whips: readonly Whip[],
  petals: readonly number[],
  twig: number,
  far: boolean,
  rnd: () => number,
): void {
  // (From afar one in two stands for its neighbor.)
  for (const w of far ? whips.filter((_, i) => i % 2 === 0) : whips) {
    const at = (k: number, off = 0): V3 => [
      w.p[0] + w.out[0] * 0.03 * k + w.out[2] * off,
      w.p[1] - w.drop * k,
      w.p[2] + w.out[2] * 0.03 * k - w.out[0] * off,
    ];
    for (const off of far ? [0] : [-0.045, 0.01, 0.05])
      t.ribbon([at(0, off * 0.6), at(0.5, off), at(0.7 + 0.25 * rnd(), off)], [0.006, 0.004, 0.002], twig, {
        grows: GROWS.twig,
      });
    for (const k of far ? [0.2, 0.62] : [0.08, 0.3, 0.52, 0.72, 0.9]) {
      const size = (far ? 0.13 : 0.082) * (1.1 - 0.5 * k) * (0.86 + 0.28 * rnd());
      const p = at(k, (rnd() - 0.5) * 0.09);
      t.card({
        p,
        n: w.out,
        hex: vary(petals[Math.floor(rnd() * petals.length)]!, rnd, 0.35),
        w: size,
        h: size * 1.12,
        place: PLACE.puff,
        grows: GROWS.petal,
        level: 0.62 - 0.3 * k,
        lobe: { c: p, r: size },
      });
    }
  }
}

/** Fruit under and round a crown's lobes, one by one near and a few larger ones from afar; and what has come down. */
function hang(
  t: TreeBuilder,
  c: PaintedCrown,
  F: NonNullable<Orchard['fruit']>,
  hex: number,
  far: boolean,
  rnd: () => number,
): void {
  const grown = (p: V3, level: number, grows: number, k = 1): void => {
    const w = F.size * k * (0.88 + 0.24 * rnd());
    t.card({
      p,
      n: [0, 1, 0],
      hex: vary(hex, rnd, 0.9),
      w,
      h: w * F.tall,
      place: PLACE.puff,
      grows,
      level,
      lobe: { c: p, r: w },
    });
  };
  // From afar the lobes that stand out carry it for the rest.
  const lobes = far ? [...c.lobes].sort((a, b) => b.r[0] - a.r[0]).slice(0, 7) : c.lobes;
  for (const l of lobes)
    for (let i = 0; i < (far ? 1 : F.per); i++) {
      const a = rnd() * Math.PI * 2;
      const y = far ? -0.1 + 0.5 * rnd() : -0.7 + 1.2 * rnd();
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      grown(
        [
          l.c[0] + Math.cos(a) * ring * l.r[0] * 1.02,
          l.c[1] + y * l.r[1] * 1.06 - (far ? 0 : F.size * 0.6),
          l.c[2] + Math.sin(a) * ring * l.r[2] * 1.02,
        ],
        0.36 + 0.4 * l.level,
        GROWS.berry,
        far ? 1.7 : 1,
      );
    }
  if (far) return;
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 0.14 + 0.36 * Math.sqrt(rnd());
    grown(
      [c.heart[0] + Math.cos(a) * d, F.size * F.tall * 0.72, c.heart[2] + Math.sin(a) * d],
      0.5,
      GROWS.windfall,
      0.86,
    );
  }
}

function build(id: string, opts: KitBuildOptions | undefined): BufferGeometry {
  const tied = TRAINED[id];
  const own = TREES[tied?.tree ?? id]!;
  const T = tied ? { ...own, style: { ...own.style, per: tied.per } } : own;
  const shape = shapeOf(opts);
  const seed = opts?.seed ?? T.seed;
  const far = opts?.lod === 'low';
  const solid = opts?.params?.['solid'] === 1;
  const rnd = seeded(seed * 17 + shape * 5 + 3);
  const form = PLANTED_FORMS[id]!(shape, rnd);
  const leaf = vary(T.leaf, rnd, 0.7);
  const t = new TreeBuilder();
  t.bake = false;
  // (A weeping one's bare whips are drawn here: the drawer's own are a willow's, thick and gold.)
  const S = form.whips.length ? { ...T, twig: undefined } : T;
  const crown = drawTree(t, form, S, leaf, seed, 3, far, TREE_YEAR.leaf | TREE_YEAR.bare, solid, false);
  if (solid || !crown) return t.build(T.size);
  const hue = seeded(seed * 23 + 9);
  const petals = T.petals[(seed + shape) % T.petals.length]!;
  t.crown(inFlower(crown, petals, hue, tied?.petals ?? 9), far);
  if (form.whips.length) weep(t, form.whips, petals, T.twig!, far, seeded(seed * 29 + 1));
  const fruit = T.fruit && { ...T.fruit, per: tied ? 2 : T.fruit.per };
  if (fruit) hang(t, crown, fruit, fruit.hexes[(seed + shape * 2) % fruit.hexes.length]!, far, hue);
  return t.build(T.size);
}

const planted = (id: string): Kit => ({ id, kind: 'nature', build: (opts) => build(id, opts) });

export const apple: Kit = planted('apple');
export const cherry: Kit = planted('cherry');
export const espalier: Kit = planted('espalier');
export const pear: Kit = planted('pear');
export const pleached: Kit = planted('pleached');
export const plum: Kit = planted('plum');
