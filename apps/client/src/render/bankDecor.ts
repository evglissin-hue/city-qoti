import { MAP_SIZE, TILE_FP, type Rect } from '@qoti/sim';
import type { Mirror } from '../state/mirror';

/**
 * A piece set down on a bank keeps the river off its feet (`SurfaceTiles.standing`), so the shore moves
 * when one comes or goes. The layers that draw the shore ask here which tiles to draw again.
 */
export class BankDecor {
  /** What stands on each tile that has water beside it, by tile. */
  private seen = new Map<number, string>();

  constructor(private readonly mirror: Mirror) {
    this.seen = this.read();
  }

  /** The tiles whose pieces by the water differ from the last look. */
  changed(): Rect[] {
    const next = this.read();
    const out: Rect[] = [];
    for (const i of new Set([...next.keys(), ...this.seen.keys()])) {
      if (next.get(i) === this.seen.get(i)) continue;
      const x = i % MAP_SIZE;
      const z = Math.floor(i / MAP_SIZE);
      out.push([x, z, x, z]);
    }
    this.seen = next;
    return out;
  }

  private read(): Map<number, string> {
    const out = new Map<number, string>();
    for (const d of this.mirror.decor.values()) {
      const x = Math.floor(d.fx / TILE_FP);
      const z = Math.floor(d.fz / TILE_FP);
      if (!this.byWater(x, z)) continue;
      const i = z * MAP_SIZE + x;
      out.set(i, `${out.get(i) ?? ''}${d.def}@${d.fx},${d.fz};`);
    }
    return out;
  }

  private byWater(x: number, z: number): boolean {
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const [nx, nz] = [x + dx, z + dz];
        if (nx >= 0 && nz >= 0 && nx < MAP_SIZE && nz < MAP_SIZE && this.mirror.water(nx, nz)) return true;
      }
    return false;
  }
}
