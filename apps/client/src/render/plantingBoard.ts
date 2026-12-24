// What is planted where: every tree, hedge and climber and every sown flower of the pieces and buildings now
// standing, by the chunk it grows in. The layers that place a kit (buildings, decor) post what grows in it
// (`plantingOf` in packages/art) with the matrix it stands at; the layers that draw plants (planted, flora)
// take the chunks that changed. One board a valley, never sim state.
import type { Planting } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE } from '@qoti/sim';
import { Vector3, type Matrix4 } from 'three';

/** One kit's planting as it stands. */
export interface Bed {
  readonly planting: Planting;
  readonly matrix: Matrix4;
  /** The dice of the piece itself, over each plant's own: two apple trees side by side are two. */
  readonly seed: number;
  /** Turn about +y (radians) and size of the matrix. */
  readonly yaw: number;
  readonly scale: number;
}

const at = new Vector3();

const chunkOf = (x: number, z: number): number =>
  Math.min(CHUNKS_PER_SIDE - 1, Math.max(0, Math.floor(z / CHUNK_SIZE))) * CHUNKS_PER_SIDE +
  Math.min(CHUNKS_PER_SIDE - 1, Math.max(0, Math.floor(x / CHUNK_SIZE)));

export class PlantingBoard {
  private readonly beds = new Map<string, { bed: Bed; chunks: Set<number> }>();
  private readonly byChunk = new Map<number, Map<string, Bed>>();
  private readonly readers = new Set<(chunk: number) => void>();

  /** Calls `mark` for each chunk whose plants change from now on (and for all that have some already). */
  watch(mark: (chunk: number) => void): () => void {
    this.readers.add(mark);
    for (const c of this.byChunk.keys()) mark(c);
    return () => this.readers.delete(mark);
  }

  /** Posts what grows in the kit `id` stands for. Nothing is marked when it is as it was. */
  set(id: string, planting: Planting, matrix: Matrix4, seed = 0): void {
    const old = this.beds.get(id);
    if (old && old.bed.planting === planting && old.bed.seed === seed && old.bed.matrix.equals(matrix))
      return;
    if (!planting.woody.length && !planting.sown.length) {
      this.delete(id);
      return;
    }
    const e = matrix.elements;
    const bed: Bed = {
      planting,
      matrix: matrix.clone(),
      seed,
      yaw: Math.atan2(-e[2]!, e[0]!),
      scale: Math.hypot(e[0]!, e[1]!, e[2]!),
    };
    const chunks = new Set<number>();
    for (const list of [planting.woody, planting.sown])
      for (const p of list) {
        at.set(...p.at).applyMatrix4(matrix);
        chunks.add(chunkOf(at.x, at.z));
      }
    if (old) this.drop(id, old.chunks);
    this.beds.set(id, { bed, chunks });
    for (const c of chunks) {
      let here = this.byChunk.get(c);
      if (!here) this.byChunk.set(c, (here = new Map()));
      here.set(id, bed);
      this.mark(c);
    }
  }

  delete(id: string): void {
    const old = this.beds.get(id);
    if (!old) return;
    this.beds.delete(id);
    this.drop(id, old.chunks);
  }

  /** Everything posted under ids that start with `prefix` and are not in `keep` goes. */
  retain(prefix: string, keep: ReadonlySet<string>): void {
    for (const id of [...this.beds.keys()]) if (id.startsWith(prefix) && !keep.has(id)) this.delete(id);
  }

  /** The beds with a plant in a chunk. */
  in(chunk: number): Iterable<Bed> {
    return this.byChunk.get(chunk)?.values() ?? [];
  }

  private drop(id: string, chunks: ReadonlySet<number>): void {
    for (const c of chunks) {
      const here = this.byChunk.get(c);
      if (!here) continue;
      here.delete(id);
      if (here.size === 0) this.byChunk.delete(c);
      this.mark(c);
    }
  }

  private mark(chunk: number): void {
    for (const r of this.readers) r(chunk);
  }
}

const boards = new WeakMap<object, PlantingBoard>();

/** The board of a valley (its Mirror). */
export function plantingBoard(valley: object): PlantingBoard {
  let b = boards.get(valley);
  if (!b) boards.set(valley, (b = new PlantingBoard()));
  return b;
}

export { chunkOf };
