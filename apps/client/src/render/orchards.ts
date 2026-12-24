// The old holdings' orchards, look only: three or four short rows of apple trees that somebody planted when
// the fields had names, gone wild since, a tree missing here and there. Where they are is a pure function of
// the map's coordinates, so both seats see the same ones; the countryside layer stands them only on open
// ground that nobody has built near.
import { hash2 } from './coords';

/** The grid the orchards are scattered on (tiles), and the share of its cells that hold one. */
const PITCH = 30;
const SHARE = 0.4;
/** Trees in a row and rows, how far apart they stand (tiles), and the share that has gone. */
const ALONG = 4;
const ROWS = 3;
export const ORCHARD_STEP = 2.2;
const GONE = 0.2;
/** How far a tree of an orchard can be from its middle. */
const REACH = Math.ceil(Math.hypot(ALONG, ROWS) * 0.5 * ORCHARD_STEP) + 1;

export interface OrchardTree {
  x: number;
  z: number;
  /** A number of its own (0 to 1), for its size, its turn and its shape. */
  lot: number;
}

/** The orchard trees whose feet are in a rectangle of the map (tiles, x1 and z1 excluded). */
export function orchardTreesIn(x0: number, z0: number, x1: number, z1: number): OrchardTree[] {
  const out: OrchardTree[] = [];
  for (let gz = Math.floor((z0 - REACH) / PITCH); gz <= Math.floor((z1 + REACH) / PITCH); gz++)
    for (let gx = Math.floor((x0 - REACH) / PITCH); gx <= Math.floor((x1 + REACH) / PITCH); gx++) {
      if (hash2(gx, gz, 771) >= SHARE) continue;
      const cx = (gx + 0.5 + (hash2(gx, gz, 772) - 0.5) * 0.6) * PITCH;
      const cz = (gz + 0.5 + (hash2(gx, gz, 773) - 0.5) * 0.6) * PITCH;
      const turn = hash2(gx, gz, 774) * Math.PI;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < ALONG; i++) {
          const h = (salt: number): number => hash2(gx * 64 + i, gz * 64 + j, salt);
          if (h(775) < GONE) continue;
          const u = (i - (ALONG - 1) / 2) * ORCHARD_STEP + (h(776) - 0.5) * 0.5;
          const v = (j - (ROWS - 1) / 2) * ORCHARD_STEP + (h(777) - 0.5) * 0.5;
          const x = cx + u * c - v * s;
          const z = cz + u * s + v * c;
          if (x >= x0 && x < x1 && z >= z0 && z < z1) out.push({ x, z, lot: h(778) });
        }
    }
  return out;
}
