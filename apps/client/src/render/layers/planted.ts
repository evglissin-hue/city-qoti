import { CHUNK_SIZE, CHUNKS_PER_SIDE } from '@qoti/sim';
import { PerspectiveCamera, Vector3 } from 'three';
import { placeHash } from '../../state/placeHash';
import { ChunkDirt } from '../chunkDirt';
import { createWorldEnv, FIRST_FRAME_RADIUS, nearOf, type WorldEnv } from '../env';
import { PLANT_POOLS, poolPlants, shapeId, shapeOf } from '../planting';
import { chunkOf, plantingBoard, type PlantingBoard } from '../plantingBoard';
import { PlantField } from '../plants';
import { addInstance, emptyScatterChunk, type ScatterChunk, type ScatterField } from '../scatter';
import type { LayerContext, RenderLayer } from './types';

/**
 * The trees, hedges and climbers people plant: every one that grows in a piece of decor or on a building's
 * lot (`plantingBoard.ts`), drawn by the woods' own material from pools, a draw a level however many kinds
 * and shapes there are. The kits themselves draw only what is made. Which shape a tree has comes from its
 * kit's dice and the place it stands, so both seats see one garden.
 */

/** Chunks filled again in a frame. */
const CHUNKS_PER_FRAME = 4;

const at = new Vector3();

/** One pool's plants in a chunk. */
export function buildPlantedChunk(field: ScatterField, board: PlantingBoard, chunk: number): ScatterChunk {
  const out = emptyScatterChunk(field.kinds.length);
  for (const bed of board.in(chunk))
    for (const p of bed.planting.woody) {
      const kind = field.kindIndex(shapeId(p.id, shapeOf(p, bed.seed)));
      if (kind < 0) continue;
      at.set(...p.at).applyMatrix4(bed.matrix);
      if (chunkOf(at.x, at.z) !== chunk) continue;
      // A tone and a lean of its own.
      const roll = placeHash(Math.round(at.x * 64), Math.round(at.z * 64), p.seed);
      const tone = 0.93 + ((roll & 255) / 255) * 0.14;
      const warm = (((roll >>> 8) & 255) / 255 - 0.5) * 0.08;
      addInstance(
        out,
        kind,
        at.x,
        at.y - 0.012,
        at.z,
        bed.yaw + p.yaw,
        bed.scale * p.size,
        0,
        0,
        tone * (1 + warm),
        tone,
        tone * (1 - warm),
        1.5,
      );
      if (p.stretch !== undefined) {
        // (Drawn out along its own x: the first column of the matrix just put down.)
        const m = out.matrices[kind]!;
        for (let k = m.length - 16; k < m.length - 12; k++) m[k]! *= p.stretch;
      }
    }
  return out;
}

export function plantedLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let board: PlantingBoard | null = null;
  let stop: (() => void) | null = null;
  let fields: PlantField[] = [];
  const dirt = new ChunkDirt();

  function fill(chunks: readonly number[]): void {
    if (!board) return;
    for (const i of chunks) for (const f of fields) f.field.setChunk(i, buildPlantedChunk(f.field, board, i));
  }

  return {
    id: 'planted',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      const forEnv = env;
      fields = PLANT_POOLS.map((p) => new PlantField(c.scene, forEnv, poolPlants(p), p.room, true, true));
      board = plantingBoard(c.mirror);
      stop = board.watch((i) => {
        const [x, z] = [(i % CHUNKS_PER_SIDE) * CHUNK_SIZE, Math.floor(i / CHUNKS_PER_SIDE) * CHUNK_SIZE];
        dirt.markRect([x, z, x, z], 0);
      });
      // Those near the start are there for the first frame.
      fill(dirt.take(Infinity, nearOf(c.env, c.mirror.meta.startArea), FIRST_FRAME_RADIUS));
    },
    // (The board says what changed; what stands on the ground moves with its kit's matrix.)
    update() {},
    frame() {
      if (!ctx || !env || !board) return false;
      fill(dirt.take(CHUNKS_PER_FRAME, nearOf(env, ctx.mirror.meta.startArea)));
      let changed = false;
      for (const f of fields) {
        f.field.lodScale = env.detailDistance / 80;
        if (f.field.update(env.camera)) changed = true;
      }
      return changed;
    },
    dispose() {
      stop?.();
      for (const f of fields) f.dispose();
      fields = [];
    },
  };
}
