// Debug and gallery only: a small made-up valley with nothing in it but trees, for judging them in the
// game's own light (the gallery's `?scene=woods`). West to east and north to south: a row for each species
// in the tree table (its three young stages, then grown trees standing alone); a wood of each species by
// itself; and one great mixed wood with the glades, the ragged rim and the scattered outliers the world
// generator gives a valley's, a pond with willows round it and an avenue of poplars.
import { GROWN_SHAPES, kitById } from '@qoti/art';
import { MAP_SIZE, Terrain, treeValue, Water } from '@qoti/sim';
import { Group, Mesh } from 'three';
import { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import type { WorldEnv } from './env';
import { patch } from './ground';
import { SurfaceTiles, surfaceY } from './surface';
import { createCrownDepthMaterial, createCrownMaterial, markKind } from './treeMaterial';
import { TREES } from './treeTable';

/** Grown trees in a species' row, after its three young stages. */
const ROW_TREES = 24;
const ROW_STEP = 4;
const ROW_X = 14;
const ROW_Z = 10;
/** The woods of one species each: how wide, and where the first stands. */
const PURE = 24;
const PURE_Z = 62;
/** The mixed wood's middle and its reach. */
const MIXED = { x: 96, z: 138, rx: 74, rz: 38 };

const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** The made-up valley, in a Mirror of its own (no sim behind it). */
export function woodsValley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  L.terrain.fill(Terrain.grass);
  L.height.fill(3);
  L.fertility.fill(55);
  m.meta.startArea = [2, 2, 4, 4];
  const put = (x: number, z: number, species: number, stage: number): void => {
    L.tree[at(x, z)] = treeValue(species, stage);
  };
  TREES.forEach((t, row) => {
    const z = ROW_Z + row * 6;
    for (let k = 0; k < 3 + ROW_TREES; k++) put(ROW_X + k * ROW_STEP, z, t.species, Math.min(3, k));
  });
  /** A wood where `inside` is above 0 (its depth, about 1 at the heart), ragged at the rim. */
  const wood = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    inside: (x: number, z: number) => number,
    pick: (x: number, z: number) => number,
  ): void => {
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const d = inside(x, z) + (patch(x, z, 5, 31) - 0.5) * 0.24;
        if (d > 0) L.terrain[at(x, z)] = Terrain.forestFloor;
        // The generator's densities: thin at the rim, close at the heart, a few strays outside.
        const share = d > 0 ? 0.35 + 0.5 * Math.min(1, d / 0.3) : d > -0.22 ? 0.09 : 0;
        if (hash2(x, z, 33) < share) put(x, z, pick(x, z), 3);
      }
  };
  TREES.forEach((t, i) => {
    const x0 = 6 + i * (PURE + 2);
    const mid = [x0 + PURE / 2, PURE_Z + PURE / 2] as const;
    wood(
      x0,
      PURE_Z,
      x0 + PURE - 1,
      PURE_Z + PURE - 1,
      (x, z) => 1 - Math.hypot(x - mid[0], z - mid[1]) / (PURE / 2 - 1),
      () => t.species,
    );
  });
  const id = (name: string): number => TREES.find((t) => t.id === name)!.species;
  wood(
    MIXED.x - MIXED.rx - 6,
    MIXED.z - MIXED.rz - 4,
    MIXED.x + MIXED.rx + 6,
    MIXED.z + MIXED.rz + 4,
    (x, z) => {
      const d = 1 - Math.hypot((x - MIXED.x) / MIXED.rx, (z - MIXED.z) / MIXED.rz);
      const glade = patch(x, z, 11, 37);
      return glade > 0.78 && d > 0.12 ? -1 : Math.min(d * 1.6, d + (patch(x, z, 17, 39) - 0.45) * 0.5);
    },
    (x, z) => {
      const k = hash2(x, z, 41);
      const west = x < MIXED.x + (patch(x, z, 9, 43) - 0.5) * 40;
      if (k > 0.86) return west ? id('maple') : id('rowan');
      const kind = 0.6 * hash2(x, z, 45) + 0.4 * patch(x, z, 6, 47);
      return kind < 0.54 ? id('oak') : west ? id('birch') : id('pine');
    },
  );
  // Willows round a pond in the south-west corner, and poplars in a row along the wood's south.
  for (let z = 176; z < 186; z++)
    for (let x = 14; x < 30; x++)
      if (Math.hypot((x - 21.5) / 7, (z - 180.5) / 4) < 1) {
        L.water[at(x, z)] = Water.pond;
        L.terrain[at(x, z)] = Terrain.water;
      }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const [x, z] = [Math.round(21.5 + Math.cos(a) * 9), Math.round(180.5 + Math.sin(a) * 6)];
    if (hash2(x, z, 49) < 0.8) put(x, z, id('willow'), 3);
  }
  for (let k = 0; k < 16; k++) put(60 + k * 2, 184, id('poplar'), 3);
  return m;
}

/** The sheet of one species' trees: where its near row starts, the step along it, and its far row behind. */
const SHEET = { x: 132, z: 20, step: 3, far: 40 };

/**
 * Every tree a species has, side by side in the valley's empty north-east: its three young stages, its
 * grown shapes and its veteran, the near level in one row and the far level in another.
 */
export function treeSheet(mirror: Mirror, env: WorldEnv, id: string): Group {
  const group = new Group();
  const tiles = new SurfaceTiles(mirror);
  const material = createCrownMaterial(env);
  const depth = createCrownDepthMaterial(env, { leafFall: true });
  const def = TREES.find((t) => t.id === id)!;
  const kit = kitById.get(def.art.kit)!;
  for (let k = 0; k < 3 + GROWN_SHAPES + 1; k++)
    for (const lod of ['high', 'low'] as const) {
      const [stage, shape] = k < 3 ? [k, 0] : [3, k - 3];
      const g = kit.build({ stage, seed: 17 + shape * 31 + def.species * 7, lod, params: { shape } });
      markKind(g, def.shade);
      const mesh = new Mesh(g, material);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = true;
      const x = SHEET.x + k * SHEET.step + 0.5;
      const z = (lod === 'high' ? SHEET.z : SHEET.far) + 0.5;
      mesh.position.set(x, surfaceY(tiles, x, z), z);
      group.add(mesh);
    }
  return group;
}

/** Where things stand in it, for a script or a slider to aim at. */
export const WOODS_PLACES = {
  sheet: SHEET,
  rows: TREES.map((t, i) => ({
    id: t.id,
    x: ROW_X + 0.5,
    z: ROW_Z + i * 6 + 0.5,
    step: ROW_STEP,
    count: ROW_TREES,
  })),
  woods: TREES.map((t, i) => ({
    id: t.id,
    x: 6 + i * (PURE + 2) + PURE / 2,
    z: PURE_Z + PURE / 2,
    r: PURE / 2,
  })),
  mixed: MIXED,
};
