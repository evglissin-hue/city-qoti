// Debug and gallery only: a small made-up valley for judging what people make (the gallery's
// `?scene=crafts`): a green with a cobbled street and a paved square on it, a path behind, and a river
// along its south.
// Pieces are set down on it by name, decor as decor (so it takes its looks, its runs and its lamplight as
// it does in play), anything else as a plain mesh of its kit.
import { constructionGeometry, kitById, plantingOf, type KitBuildOptions } from '@qoti/art';
import { content } from '@qoti/content';
import { MAP_SIZE, Terrain, TILE_FP, Water, type SimEvent } from '@qoti/sim';
import { Group, Mesh, type Material } from 'three';
import { Mirror } from '../state/mirror';
import { plantingBoard } from './plantingBoard';
import { groundY } from './surface';

/** Where things are: the street's row, the path's, and the river's three rows. */
export const CRAFTS = { x: 40, street: 30, path: 24, river: 38 } as const;

const FIRST_ID = 930000;

/** A piece on the green: a decor def (`def`) or any kit (`kit`), in tiles, turned in 64ths. */
export interface CraftPiece {
  def?: string;
  kit?: string;
  x: number;
  z: number;
  rot?: number;
  /** For a kit: its build options. */
  opts?: KitBuildOptions;
  /** For a building's kit: its building site at this stage instead (0 staked, 1 foundation, 2 frame, 3 roof). */
  stage?: number;
}

/** The made-up valley, in a Mirror of its own (no sim behind it). */
export function craftsValley(): Mirror {
  const m = new Mirror();
  const L = m.layers;
  L.terrain.fill(Terrain.grass);
  L.height.fill(3);
  L.fertility.fill(55);
  m.meta.startArea = [2, 2, 4, 4];
  const at = (x: number, z: number): number => z * MAP_SIZE + x;
  for (let x = 14; x < 74; x++) {
    L.road[at(x, CRAFTS.street)] = 3;
    L.road[at(x, CRAFTS.path)] = 1;
  }
  // The middle of the green is a paved square, down to the bank: nothing grows up in front of what stands
  // there, wherever the eye is.
  for (let z = CRAFTS.path + 2; z < CRAFTS.river - 3; z++)
    for (let x = CRAFTS.x - 8; x < CRAFTS.x + 8; x++) L.road[at(x, z)] = 3;
  for (let x = 0; x < MAP_SIZE; x++)
    for (let k = 0; k < 3; k++) {
      L.water[at(x, CRAFTS.river + k)] = k === 1 ? Water.riverDeep : Water.river;
      L.terrain[at(x, CRAFTS.river + k)] = Terrain.water;
      L.height[at(x, CRAFTS.river + k)] = 0;
    }
  // The bank steps down to the water.
  for (let x = 0; x < MAP_SIZE; x++) {
    for (const [z, h] of [
      [CRAFTS.river - 3, 2],
      [CRAFTS.river - 2, 1],
      [CRAFTS.river - 1, 1],
      [CRAFTS.river + 3, 1],
      [CRAFTS.river + 4, 1],
      [CRAFTS.river + 5, 2],
    ] as const)
      L.height[at(x, z)] = h;
  }
  return m;
}

/** Sets the green with `pieces`, in place of whatever stood there. The kits' meshes come back in a group. */
export function setCrafts(mirror: Mirror, pieces: readonly CraftPiece[], material: Material): Group {
  const events: SimEvent[] = [...mirror.decor.keys()].map((id): SimEvent => ({ e: 'decor.removed', id }));
  const group = new Group();
  const board = plantingBoard(mirror);
  const standing = new Set<string>();
  let id = FIRST_ID;
  for (const p of pieces) {
    if (p.def && content.decorById.get(p.def)) {
      events.push({
        e: 'decor.added',
        d: {
          id: id++,
          def: p.def,
          fx: Math.round(p.x * TILE_FP),
          fz: Math.round(p.z * TILE_FP),
          rot: (p.rot ?? 0) & 63,
          builtBy: 0,
        },
      });
      continue;
    }
    const kit = p.kit ? kitById.get(p.kit) : undefined;
    if (!kit) continue;
    const def = content.buildings.find((b) => b.art.kit === p.kit);
    const fp = def ? { size: def.size, entrance: def.entrance } : kit.footprint;
    const opts = { ...(fp ? { size: fp.size, entrance: fp.entrance } : {}), ...p.opts };
    const place = new Group();
    const built = p.stage === undefined ? kit.build(opts) : null;
    if (!built && fp) {
      const delivered = { log: 4, logs: 4, plank: 3, planks: 3, stone: 4, brick: 3 };
      const site = { kit: kit.id, size: fp.size as [number, number], stage: p.stage!, delivered };
      place.add(new Mesh(constructionGeometry({ ...site, seed: opts.seed, lod: opts.lod }), material));
    } else if (built) {
      place.add(new Mesh(built, material));
      for (const part of kit.parts?.(opts) ?? []) place.add(new Mesh(part.geometry, material));
    }
    for (const o of place.children) o.castShadow = o.receiveShadow = true;
    place.position.set(p.x, groundY(mirror, p.x, p.z), p.z);
    place.rotation.y = (-(p.rot ?? 0) * Math.PI) / 32;
    group.add(place);
    if (!built) continue;
    // What grows in it is the planted layers' to draw.
    const bed = `craft:${id++}`;
    standing.add(bed);
    place.updateMatrix();
    board.set(bed, plantingOf(built), place.matrix);
  }
  board.retain('craft:', standing);
  mirror.apply({ t: mirror.lastTurn.value, events, patches: [] });
  return group;
}
