// Fields of plants drawn from pools: a list of art kits, their variants and how far each is seen, turned
// into a `ScatterField` in which each level of detail is one draw, whatever is in it (`shapePool.ts`), in
// the crown material and its year. What grows in the woods and what is left standing round the old fields
// are fields of these; where each plant goes is their layers' business.
import { kitById } from '@qoti/art';
import { BufferGeometry, type Scene } from 'three';
import type { WorldEnv } from './env';
import { ScatterField, type PoolLevel } from './scatter';
import { ShapePool } from './shapePool';
import { createCrownDepthMaterial, createCrownMaterial, markKind } from './treeMaterial';

export interface PlantSpec {
  kit: string;
  /** Shapes it is drawn in, and the first one's seed. */
  variants: number;
  seed: number;
  /**
   * Its kind for the crown material (`tkind`): its leaf, its day to turn and its color when it does. A list
   * gives each variant its own.
   */
  shade: number | readonly number[];
  /** Camera distance (at Medium) where it has shrunk away, and where its far level starts. */
  max: number;
  lod?: number;
}

/** One kind of a field. */
export interface Plant {
  id: string;
  max: number;
  lod?: number;
  make: (lod: 'high' | 'low') => BufferGeometry;
}

/** Vertices the largest plant of a field has, near and far (a row of the pool is as long as that). */
export interface PlantRoom {
  high: number;
  low?: number;
}

export const plantId = (kit: string, variant: number): string => `${kit}:${variant}`;

/** A field's kinds from its list. */
export function plantsOf(specs: readonly PlantSpec[]): Plant[] {
  return specs.flatMap((spec) =>
    Array.from({ length: spec.variants }, (_, v): Plant => {
      const shade = typeof spec.shade === 'number' ? spec.shade : spec.shade[v % spec.shade.length]!;
      return {
        id: plantId(spec.kit, v),
        max: spec.max,
        ...(spec.lod !== undefined ? { lod: spec.lod } : {}),
        make: (lod) => {
          const g = kitById.get(spec.kit)!.build({ seed: spec.seed + v * 13, lod });
          markKind(g, shade);
          return g;
        },
      };
    }),
  );
}

/** A pooled kind needs no geometry of its own. */
const NONE = new BufferGeometry();

export class PlantField {
  readonly field: ScatterField;
  private readonly owned: { dispose(): void }[] = [];

  /** `garden` for what people plant, whose kinds keep a year of their own (gardenYear.ts). */
  constructor(
    scene: Scene,
    env: WorldEnv,
    plants: readonly Plant[],
    room: PlantRoom,
    shadows: boolean,
    garden = false,
  ) {
    const level = (lod: 'high' | 'low', vertices: number): PoolLevel => {
      const shapes = new ShapePool(plants.length, (k) => plants[k]!.make(lod), vertices);
      const pool = shapes.texture;
      const material = createCrownMaterial(env, { skirt: false, leafFall: true, garden, pool });
      this.owned.push(shapes, material);
      if (!shadows) return { shapes, material, shadows };
      const depthMaterial = createCrownDepthMaterial(env, { leafFall: true, garden, pool });
      this.owned.push(depthMaterial);
      return { shapes, material, depthMaterial, shadows };
    };
    const high = level('high', room.high);
    const low = room.low === undefined ? undefined : level('low', room.low);
    this.field = new ScatterField(
      scene,
      high.material,
      plants.map((p) => ({
        id: p.id,
        high: NONE,
        maxDistance: p.max,
        ...(p.lod !== undefined ? { lodDistance: p.lod } : {}),
        shadows,
      })),
      env,
      undefined,
      { high, ...(low ? { low } : {}) },
    );
  }

  dispose(): void {
    this.field.dispose();
    for (const o of this.owned) o.dispose();
  }
}
