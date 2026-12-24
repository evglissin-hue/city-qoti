// Haymaking: the long grass by the town is cut in high summer, a field at a time, each on a day of its own. It
// lies a day in swathes as the scythe left it, is raked up into haycocks, is carted, and by August the field
// is short and greener than anything round it. Farther out nobody comes, and the hay stands till the winter
// beats it down. Look only: a pure function of the map, the town on it and the day of the year.
import { DAYS_PER_SEASON, MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { fieldOfTile, fieldRows } from './patchwork';
import type { Sward } from './sward';

const N = MAP_SIZE;

/** The first day of the year a field is cut, and over how many days the rest follow (summer is the sixth to the twelfth). */
const FIRST = DAYS_PER_SEASON + 2.25;
const OVER = 2.25;
/** How near the town a field must lie to be worth the walk (tiles, by blocks of this many), and how many are cut. */
const BLOCK = 8;
const CUT_SHARE = 0.72;
/** Days from the cut until the hay is up in cocks, and until it is carted. */
const RAKED = 0.75;
const CARTED = 3;
/** By this day of the year a cut field looks as every other does. */
const GREEN_UNTIL = 17.25;
/** Tiles between two swathes, a scythe's reach either way; every so many of them, and so far along, a haycock. */
export const SWATH = 1.25;
/** How far a mower's line bends from straight (tiles), and how soon it bends back (radians a tile). */
const BEND = 0.35;
const TURNS = 0.31;
const COCK_ROWS = 3;
const COCK_ALONG = 4;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Where a field stands in its year. */
export interface HayState {
  /** How much of its long grass is down (0 to 1). */
  cut: number;
  /** How pale with stubble it is, and how green with the grass that follows. */
  stubble: number;
  aftermath: number;
}

/** The state of a field cut on day `cut` of the year (0 never), on day `day`. */
export function hayState(cut: number, day: number): HayState {
  if (!cut || day < cut) return { cut: 0, stubble: 0, aftermath: 0 };
  const after = smoothstep(cut + 0.75, cut + 2.75, day);
  return { cut: 1, stubble: 1 - after, aftermath: after * (1 - smoothstep(14, 17, day)) };
}

export interface HayPiece {
  kit: 'swath' | 'haycock';
  x: number;
  z: number;
  yaw: number;
  lot: number;
}

let fields: Int32Array | null = null;
/** The old field each tile lies in (the same on every map). */
function fieldMap(): Int32Array {
  if (!fields) {
    fields = new Int32Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) fields[z * N + x] = fieldOfTile(x, z);
  }
  return fields;
}

export interface HayLayers {
  terrain: ArrayLike<number>;
  occupant: ArrayLike<number>;
}

export class Haymaking {
  /** The day of the year each tile's hay is cut; 0 where none is. */
  readonly day = new Float32Array(N * N);
  /** The tiles that are cut some day. */
  tiles: number[] = [];
  /** Counts the times any of it has moved, for whoever keeps something worked out from it. */
  revision = 0;
  private seen = NaN;

  constructor(
    private readonly L: HayLayers,
    private readonly sward: Sward,
  ) {
    this.refresh();
  }

  /**
   * Comes to a day of the year (`yearDay`). In the season the fields are looked over again then, for the town
   * may have grown toward one; not when a house goes up, or the hay beside it would vanish as it was placed.
   */
  turnTo(day: number): void {
    if (day === this.seen) return;
    this.seen = day;
    if (day >= FIRST - 0.5 && day <= GREEN_UNTIL) this.refresh();
  }

  /** Works out again which fields are cut. */
  refresh(): void {
    const map = fieldMap();
    const across = Math.ceil(N / BLOCK);
    const lived = new Uint8Array(across * across);
    for (let i = 0; i < N * N; i++)
      if (this.L.occupant[i])
        lived[Math.floor(Math.floor(i / N) / BLOCK) * across + Math.floor((i % N) / BLOCK)]!++;
    const near = (x: number, z: number): boolean => {
      const [bx, bz] = [Math.floor(x / BLOCK), Math.floor(z / BLOCK)];
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, nz] = [bx + dx, bz + dz];
          if (nx >= 0 && nz >= 0 && nx < across && nz < across && lived[nz * across + nx]) return true;
        }
      return false;
    };
    const { hay } = this.sward;
    const reached = new Set<number>();
    for (let z = 0; z < N; z += 2)
      for (let x = 0; x < N; x += 2) {
        const i = z * N + x;
        if (hay[i]! > 0.3 && !reached.has(map[i]!) && near(x, z)) reached.add(map[i]!);
      }
    let moved = false;
    this.tiles = [];
    for (let i = 0; i < N * N; i++) {
      const f = map[i]!;
      const grass = this.L.terrain[i] === Terrain.meadow || this.L.terrain[i] === Terrain.grass;
      const [a, b] = [f % 1024, Math.floor(f / 1024)];
      const d =
        grass && hay[i]! > 0.08 && reached.has(f) && hash2(a, b, 721) < CUT_SHARE
          ? FIRST + OVER * hash2(a, b, 722)
          : 0;
      if (Math.abs(this.day[i]! - d) > 1e-4) moved = true;
      this.day[i] = d;
      if (d) this.tiles.push(i);
    }
    if (moved) this.revision++;
  }

  /** Whether anything on the land is different on day `b` from how it was on day `a`. */
  turned(a: number, b: number): boolean {
    if (a === b || !this.tiles.length) return false;
    const [from, to] = [Math.min(a, b), Math.max(a, b)];
    // From the first cut to the last cart there is always a field somewhere at something; then it greens over.
    return to >= FIRST && from <= GREEN_UNTIL;
  }

  /** The hay that lies on a tile on a day: a swath or two, or now and then a haycock. */
  piecesAt(x: number, z: number, day: number): HayPiece[] {
    const cut = this.day[z * N + x]!;
    if (!cut || day < cut || day >= cut + CARTED || this.sward.hay[z * N + x]! < 0.3) return [];
    const swathed = day < cut + RAKED;
    const out: HayPiece[] = [];
    const r = fieldRows(x + 0.5, z + 0.5);
    const row0 = Math.round(r.across / SWATH);
    const step0 = Math.round(r.along);
    for (let row = row0 - 1; row <= row0 + 1; row++)
      for (let step = step0 - 1; step <= step0 + 1; step++) {
        const lot = hash2(row * 7 + r.field, step, 723);
        if (!swathed && (row % COCK_ROWS || step % COCK_ALONG)) continue;
        // A mower's line is his own: it bends a little with the ground, and the next man follows it.
        const bent = step * TURNS + (r.field % 7);
        const bend = BEND * Math.sin(bent) + (swathed ? 0 : (lot - 0.5) * 0.9);
        const slide = swathed ? 0 : (hash2(row, step + r.field, 724) - 0.5) * 1.2;
        const across = row * SWATH + bend - r.across;
        const along = step + slide - r.along;
        // The rows' own way is (ux, uz), and across them is a quarter turn from it.
        const px = x + 0.5 + r.ux * along + r.uz * across;
        const pz = z + 0.5 + r.uz * along - r.ux * across;
        if (Math.floor(px) !== x || Math.floor(pz) !== z) continue;
        out.push({
          kit: swathed ? 'swath' : 'haycock',
          x: px,
          z: pz,
          yaw: swathed ? Math.atan2(-r.uz, r.ux) + BEND * TURNS * Math.cos(bent) : lot * 6.28,
          lot,
        });
      }
    return out;
  }
}

const kept = new WeakMap<object, Haymaking>();

/** The haymaking of a map, worked out once and shared (`refresh` keeps it true). */
export function haymakingOf(layers: HayLayers, sward: Sward): Haymaking {
  let h = kept.get(layers.terrain as object);
  if (!h) {
    h = new Haymaking(layers, sward);
    kept.set(layers.terrain as object, h);
  }
  return h;
}
