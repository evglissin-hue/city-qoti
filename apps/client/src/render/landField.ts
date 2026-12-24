// The land's pieces (kits/land.ts) as one field of pooled shapes: whatever is in view, a draw a level. Where
// each stands is `landAt` (land.ts).
import { kitById, LAND_LINE } from '@qoti/art';
import { CHUNK_SIZE, MAP_SIZE } from '@qoti/sim';
import { BufferGeometry, type Scene } from 'three';
import type { WorldEnv } from './env';
import type { Haymaking } from './haymaking';
import { landAt, type LandLayers, type LandPiece } from './land';
import { createLandDepthMaterial, createLandMaterial } from './landMaterial';
import { addInstance, emptyScatterChunk, ScatterField, type PoolLevel, type ScatterChunk } from './scatter';
import { ShapePool, SOLID } from './shapePool';
import { surfaceY, type SurfaceTiles } from './surface';
import type { Sward } from './sward';

interface LandSpec {
  variants: number;
  seed: number;
  /** Camera distance (at Medium) where it has shrunk away, and where its far level starts. */
  max: number;
  lod: number;
}

const PIECES: Readonly<Record<LandPiece['kit'], LandSpec>> = {
  anthill: { variants: 3, seed: 111, max: 90, lod: 24 },
  'field-stone': { variants: 5, seed: 81, max: 190, lod: 30 },
  haycock: { variants: 3, seed: 121, max: 130, lod: 26 },
  ledge: { variants: 9, seed: 71, max: 240, lod: 42 },
  scree: { variants: 3, seed: 101, max: 90, lod: 26 },
  'standing-stone': { variants: 2, seed: 91, max: 190, lod: 34 },
  swath: { variants: 4, seed: 131, max: 80, lod: 22 },
};
const KITS = Object.keys(PIECES) as LandPiece['kit'][];

/** Vertices the largest piece has, near and far (`landField.test.ts` holds them to it). */
export const LAND_ROOM = { high: 1700, low: 360 } as const;

export const landKinds = KITS.flatMap((kit) =>
  Array.from({ length: PIECES[kit].variants }, (_, v) => ({
    id: `${kit}:${v}`,
    kit,
    seed: PIECES[kit].seed + v * 13,
  })),
);

/** A pooled kind needs no geometry of its own. */
const NONE = new BufferGeometry();

export class LandField {
  readonly field: ScatterField;
  private readonly owned: { dispose(): void }[] = [];

  constructor(scene: Scene, env: WorldEnv) {
    const level = (lod: 'high' | 'low'): PoolLevel => {
      const shapes = new ShapePool(
        landKinds.length,
        (k) => kitById.get(landKinds[k]!.kit)!.build({ seed: landKinds[k]!.seed, lod }),
        LAND_ROOM[lod],
        SOLID,
      );
      const material = createLandMaterial(env, shapes.texture);
      const depthMaterial = createLandDepthMaterial(shapes.texture);
      this.owned.push(shapes, material, depthMaterial);
      return { shapes, material, depthMaterial };
    };
    const [high, low] = [level('high'), level('low')];
    this.field = new ScatterField(
      scene,
      high.material,
      landKinds.map(({ id, kit }) => ({
        id,
        high: NONE,
        lodDistance: PIECES[kit].lod,
        maxDistance: PIECES[kit].max,
        shadows: true,
      })),
      env,
      undefined,
      { high, low },
    );
  }

  dispose(): void {
    this.field.dispose();
    for (const o of this.owned) o.dispose();
  }
}

/** The hay on a tile, where nothing else has taken the ground. */
function hayAt(
  L: LandLayers,
  haymaking: Haymaking,
  x: number,
  z: number,
  day: number,
  decor: ReadonlySet<number>,
): LandPiece[] {
  const i = z * MAP_SIZE + x;
  if (!haymaking.day[i] || L.tree[i] || L.road[i] || L.occupant[i] || L.lot?.[i] || decor.has(i)) return [];
  return haymaking
    .piecesAt(x, z, day)
    .map((p) => ({ ...p, scale: p.kit === 'swath' ? 1 : 0.85 + 0.4 * p.lot }));
}

/** One chunk's pieces. */
export function buildLandChunk(
  field: ScatterField,
  tiles: SurfaceTiles,
  L: LandLayers,
  sward: Sward,
  cx: number,
  cz: number,
  decor: ReadonlySet<number>,
  haymaking: Haymaking,
  /** The day of the year (`yearDay`), for the hay. */
  day: number,
): ScatterChunk {
  const chunk = emptyScatterChunk(field.kinds.length);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  for (let z = z0; z < z0 + CHUNK_SIZE; z++)
    for (let x = x0; x < x0 + CHUNK_SIZE; x++)
      for (const p of [...landAt(L, sward, x, z, decor), ...hayAt(L, haymaking, x, z, day, decor)]) {
        const kind = field.kindIndex(`${p.kit}:${Math.floor(p.lot * PIECES[p.kit].variants)}`);
        // Laid along the slope of the ground, measured over the piece's own length.
        const reach = 0.5 * p.scale;
        const rise = (dx: number, dz: number): number =>
          Math.atan(
            (surfaceY(tiles, p.x + dx, p.z + dz) - surfaceY(tiles, p.x - dx, p.z - dz)) / (2 * reach),
          );
        const tone = 0.94 + 0.12 * ((p.lot * 7.3) % 1);
        addInstance(
          chunk,
          kind,
          p.x,
          surfaceY(tiles, p.x, p.z) - LAND_LINE * p.scale - (p.sink ?? 0),
          p.z,
          p.yaw,
          p.scale,
          -rise(0, reach),
          rise(reach, 0),
          tone,
          tone,
          tone,
          0.7,
        );
      }
  tiles.uncache();
  return chunk;
}
