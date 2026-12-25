// The seasonal trees (?scene=seasons): oak, birch, pine, an apple, a cherry, a pear and a plum
// in four columns, spring to winter, each column drawn with the game's own foliage material and a
// world env set to that season's blend at noon on its third day (autumn gold and rust, lacy bare
// crowns and snow in winter, blossom in spring). The game's renderer modules are shared, so the
// gallery shows exactly what the valley does.
//
// The painted green. Rows are spaced so crowns do not overlap, `?rows=oak,birch` picks rows
// (any kit id, plus `meadow` for a patch of the meadow carpet), and each column's trees are built at
// the season's dab thinning on its day (`?day=5` shows autumn's thinning part way).
import { kitById, type KitBuildOptions } from '@qoti/art';
import { content } from '@qoti/content';
import { Float32BufferAttribute, Group, Mesh, PerspectiveCamera, type BufferGeometry } from 'three';
import { applySeasonBlend, createWorldEnv } from '../../client/src/render/env';
import { meadowPatchMesh, stubMeadowGround } from '../../client/src/render/layers/meadow';
import { GARDEN } from '../../client/src/render/gardenYear';
import { createFoliageMaterial } from '../../client/src/render/scatter';
import { createCrownMaterial } from '../../client/src/render/treeMaterial';
import { seasonBlendAt } from '../../client/src/render/seasons';
import { thinStep } from '../../client/src/render/thin';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
/** The forest trees from the tree table (kit id to its row), species order. */
const FOREST = content.trees.slice().sort((a, b) => a.species - b.species);
const FOREST_BY_KIT = new Map(FOREST.map((t) => [t.art.kit, t]));
const ROWS: Record<string, [opts: KitBuildOptions, pine: boolean]> = {
  ...Object.fromEntries(FOREST.map((t) => [t.art.kit, [{ stage: 3 }, !t.deciduous]])),
  ...Object.fromEntries(Object.keys(GARDEN).map((id) => [id, [{}, false] as [KitBuildOptions, boolean]])),
  hedgerow: [{}, false],
  bush: [{}, false],
  reeds: [{}, false],
};
const DEFAULT_ROWS = [
  ...FOREST.map((t) => t.art.kit),
  'apple',
  'cherry',
  'pear',
  'plum',
  'hedgerow',
  'meadow',
];
/** Where the meadow row's patch lies on the stub map (a meadow with a flower drift or two). */
const PATCH = { x: 96, z: 96, w: 2, d: 2 };

/** The rows drawn with the crown material (the trees layer's). */
const CROWN_ROWS = new Set([...FOREST.map((t) => t.art.kit), 'bush', 'hedgerow']);
/** The rows of what people plant, in its own kinds and its own year (gardenYear.ts). */
const GARDEN_ROWS: Readonly<Record<string, number>> = GARDEN;
/** Of the crown's, the nature props that are built with leaf cards on request (`params.cards`). */
const CARD_ROWS = new Set(['bush', 'hedgerow']);

const COL = 2.2;
const ROW = 2;

/** The trees layer marks each crown's kind per vertex (`tkind`, the tree table's `shade`); the gallery does the same. */
function withKind(g: BufferGeometry, kind: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('tkind', new Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
  return g;
}

export function buildSeasons(
  seed: number,
  rowIds: readonly string[] = DEFAULT_ROWS,
  day = 3,
  lod: 'high' | 'low' = 'high',
): { group: Group; size: [number, number] } {
  const group = new Group();
  const camera = new PerspectiveCamera();
  const rows = rowIds.filter((id) => id === 'meadow' || kitById.has(id));
  SEASONS.forEach((_, col) => {
    const env = createWorldEnv(camera);
    applySeasonBlend(env, seasonBlendAt(col, day, 12));
    const material = createFoliageMaterial(env);
    const crownMaterial = createCrownMaterial(env);
    const gardenMaterial = createCrownMaterial(env, { skirt: false, leafFall: true, garden: true });
    const thin = thinStep(col, day);
    rows.forEach((id, row) => {
      if (id === 'meadow') {
        // A patch of the meadow carpet, with the season's color, snow and thinning.
        const patch = meadowPatchMesh(
          env,
          stubMeadowGround(PATCH.x, PATCH.z, PATCH.w, PATCH.d),
          PATCH.x,
          PATCH.z,
          PATCH.w,
          PATCH.d,
        );
        patch.position.set(
          (col - 1.5) * COL - PATCH.x - PATCH.w / 2,
          0.03,
          (row - (rows.length - 1) / 2) * ROW - PATCH.z - PATCH.d / 2,
        );
        group.add(patch);
        return;
      }
      const kit = kitById.get(id)!;
      const [opts, pine] = ROWS[id] ?? [{}, false];
      const g = withKind(
        kit.build({
          ...opts,
          lod,
          seed: seed + row,
          params: { thin: pine ? 1 : thin, ...(CARD_ROWS.has(id) ? { cards: 1 } : {}) },
        }),
        GARDEN_ROWS[id] ?? FOREST_BY_KIT.get(id)?.shade ?? 0,
      );
      const planted = id in GARDEN_ROWS;
      const mesh = new Mesh(g, planted ? gardenMaterial : CROWN_ROWS.has(id) ? crownMaterial : material);
      const k = planted ? 1.6 : 1;
      mesh.scale.setScalar(k);
      mesh.position.set((col - 1.5) * COL, 0, (row - (rows.length - 1) / 2) * ROW);
      group.add(mesh);
    });
  });
  return { group, size: [SEASONS.length * COL, rows.length * ROW] };
}

export const SEASON_NAMES = SEASONS;

/**
 * The grove sheet (?scene=grove): every forest species in the tree table, a row each, at its
 * four growth stages in each of the four seasons (sixteen columns: spring's stages, then summer's,
 * autumn's and winter's), drawn as the trees layer draws them.
 */
export function buildGrove(
  seed: number,
  day = 3,
  lod: 'high' | 'low' = 'high',
): { group: Group; size: [number, number] } {
  const group = new Group();
  const camera = new PerspectiveCamera();
  const STEP = 1.25;
  const GAP = 1.1;
  const RSTEP = 2;
  const width = SEASONS.length * (4 * STEP + GAP);
  SEASONS.forEach((_, col) => {
    const env = createWorldEnv(camera);
    applySeasonBlend(env, seasonBlendAt(col, day, 12));
    const crown = createCrownMaterial(env);
    const thin = thinStep(col, day);
    FOREST.forEach((t, row) => {
      const kit = kitById.get(t.art.kit)!;
      for (let stage = 0; stage < 4; stage++) {
        const g = withKind(
          kit.build({ stage, lod, seed: seed + row, params: { thin: t.deciduous ? thin : 1 } }),
          t.shade,
        );
        const mesh = new Mesh(g, crown);
        const x = col * (4 * STEP + GAP) + stage * STEP - width / 2 + STEP / 2;
        mesh.position.set(x, 0, (row - (FOREST.length - 1) / 2) * RSTEP);
        group.add(mesh);
      }
    });
  });
  return { group, size: [width, FOREST.length * RSTEP] };
}

export const GROVE_ROWS = FOREST.map((t) => t.name);
