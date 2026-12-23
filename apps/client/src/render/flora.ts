// Which plants grow where in the open country, and when. A drift is a patch some tiles across that belongs
// to one flower at a time: cowslips in it in April, ox-eye daisies in June, knapweed by August. What a drift
// is sown with follows the ground it lies on (sward.ts): long grass or short, wet or dry, hill or valley, a
// field's margin, the shade of trees. Beside the drifts stand what grows on its own: the tall grasses over the
// hay, rushes in the wet, tussocks and heather on the heath, nettles along an old wall, cow parsley under a
// hedge. The painted ground takes the drifts as a stain (ground.ts), the plants are cards of one sheet
// (layers/flora.ts). A pure function of the map, never sim state.
import { HERB_SHAPES, HERBS, type HerbId } from '@qoti/art';
import { DAYS_PER_SEASON, MAP_SIZE, Terrain } from '@qoti/sim';
import { hash2 } from './coords';
import { haymakingOf, type Haymaking } from './haymaking';
import { EdgeKind, edgePieces, type EdgePiece } from './patchwork';
import { RIM_TILES } from './surface';
import { homeDistance, mownAmount, patch, type Sward } from './sward';

const N = MAP_SIZE;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * When each is up, in days of the year (spring's first midnight on, six days a season): it comes up from the
 * first to the second, and goes from the third to the fourth. What has no days is there all year.
 */
const DAYS: Partial<Record<HerbId, readonly [number, number, number, number]>> = {
  primrose: [0.1, 0.9, 3.8, 5.2],
  cowslip: [1, 2.2, 5, 6.3],
  'cow-parsley': [3.2, 4.8, 8.2, 9.6],
  buttercup: [3.6, 5.2, 9.2, 10.6],
  daisy: [1, 2.4, 12.5, 15],
  clover: [5, 6.4, 12.6, 14.6],
  'ox-eye': [5.4, 6.6, 9.8, 11.4],
  foxglove: [5.6, 6.8, 9.8, 11],
  poppy: [6, 7, 10.4, 11.8],
  cornflower: [6.2, 7.2, 11, 12.4],
  meadowsweet: [7, 8.4, 11.8, 13.2],
  thistle: [7.6, 8.8, 14.6, 16],
  harebell: [7.8, 9, 13, 14.8],
  knapweed: [8.2, 9.4, 13, 14.6],
  scabious: [8.8, 10, 14, 15.8],
  yarrow: [8.6, 9.8, 15.4, 17.4],
  plumes: [5, 6.6, 15.5, 18.5],
  spikes: [4.6, 6.2, 15, 18],
  nettle: [2.4, 4.8, 14.4, 16.6],
  dock: [4, 6.6, 16.4, 18.4],
  fern: [2, 3.8, 13.6, 16.2],
};
/** The dead frames of the tall flowers stand from autumn until the new grass covers them. */
const SKELETON_DAYS = [13, 15, 24, 24] as const;
const SKELETON_SPRING = 1.4;

/** How grown a herb is on a day of the year (0 gone to 1). */
export function grown(id: HerbId, day: number): number {
  if (id === 'skeleton')
    return day < SKELETON_SPRING
      ? 1 - smoothstep(0, SKELETON_SPRING, day)
      : smoothstep(SKELETON_DAYS[0], SKELETON_DAYS[1], day);
  const d = DAYS[id];
  return d ? smoothstep(d[0], d[1], day) * (1 - smoothstep(d[2], d[3], day)) : 1;
}

/**
 * The day of the year a picture shows (0 to 24), in quarters: plants grow a step every six hours, so a view at
 * rest is drawn again four times a day for them and not every minute.
 */
export function yearDay(shown: { season: number; day: number; hour: number }): number {
  return Math.round((shown.season * DAYS_PER_SEASON + shown.day - 1 + shown.hour / 24) * 4) / 4;
}

/** Plants of a kind on a tile in the heart of its drift. */
const THICK: Partial<Record<HerbId, number>> = {
  'cow-parsley': 3,
  meadowsweet: 3,
  foxglove: 1.7,
  thistle: 1.4,
  harebell: 3.4,
  daisy: 5,
  clover: 4.2,
  primrose: 3,
  cowslip: 3,
  buttercup: 4.4,
  'ox-eye': 5.2,
  poppy: 4.8,
  cornflower: 4,
  knapweed: 3.4,
  scabious: 2.8,
  yarrow: 2.8,
};

/** What a drift is sown with, one after another through the year. */
type Sown = readonly (HerbId | null)[];
type Mix = readonly (readonly [number, Sown])[];

const HAY: Mix = [
  [0.24, ['cowslip', 'ox-eye', 'knapweed']],
  [0.24, [null, 'poppy', 'scabious']],
  [0.18, ['cowslip', 'cow-parsley', 'knapweed']],
  [0.16, [null, 'buttercup', 'knapweed']],
  [0.1, ['cowslip', 'ox-eye', 'scabious']],
  [0.08, [null, 'cornflower', 'yarrow']],
];
const PASTURE: Mix = [
  [0.28, ['daisy', 'clover', 'yarrow']],
  [0.26, ['cowslip', 'buttercup', 'thistle']],
  [0.2, [null, 'buttercup', 'yarrow']],
  [0.14, ['daisy', 'ox-eye', 'scabious']],
  [0.12, [null, 'clover', 'thistle']],
];
const WET: Mix = [
  [0.7, [null, 'buttercup', 'meadowsweet']],
  [0.3, [null, 'cow-parsley', 'meadowsweet']],
];
const HILL: Mix = [
  [0.45, [null, 'foxglove', 'harebell']],
  [0.35, [null, 'clover', 'harebell']],
  [0.2, ['cowslip', 'thistle', 'harebell']],
];
const MARGIN: Mix = [
  [0.55, [null, 'poppy', 'yarrow']],
  [0.3, [null, 'cornflower', 'yarrow']],
  [0.15, [null, 'ox-eye', 'thistle']],
];
const SHADE: Mix = [
  [0.6, ['primrose', 'cow-parsley', null]],
  [0.25, ['primrose', 'foxglove', null]],
  [0.15, ['primrose', 'cow-parsley', 'yarrow']],
];

function pick(mix: Mix, roll: number): Sown {
  let r = roll;
  for (const [share, sown] of mix) if ((r -= share) < 0) return sown;
  return mix[mix.length - 1]![1];
}

/** One patch of flowers. */
export interface Drift {
  x: number;
  z: number;
  /** How far it reaches (tiles), longer along the lie of the land by `long`, turned by its cosine and sine. */
  r: number;
  long: number;
  c: number;
  s: number;
  sown: Sown;
}

export interface FloraLayers {
  terrain: ArrayLike<number>;
  water: ArrayLike<number>;
  tree: ArrayLike<number>;
  road: ArrayLike<number>;
  occupant: ArrayLike<number>;
  lot?: ArrayLike<number>;
}

/**
 * At most one drift starts in each square this wide. A few large ones with calm grass between: about a third of
 * the meadow is in flower, and an even sprinkle of small ones reads as pepper from any distance.
 */
const DRIFT_CELL = 11;
const DRIFTED = 0.78;
const CELLS = Math.ceil(N / DRIFT_CELL);
/** How far the ground pulls a drift's outline about, in tiles. */
const WARP = 5;
/** The longest a drift is from its middle (tiles), so none is felt past the next square but one's edge. */
const LONGEST = 7.3;
/** The farthest a drift reaches from its middle, in cells. */
const DRIFT_FELT = 1;

/** One plant: its kind and the draw of its shape, where it stands, how big it is, its tone, and which way it faces. */
export interface Plant {
  herb: number;
  shape: number;
  x: number;
  z: number;
  size: number;
  tone: number;
  flip: boolean;
  /** It stands right before a hedge, a wall or a tree. */
  before: boolean;
  /** The day of the year it is cut with the hay round it (0 never). */
  until: number;
}

const INDEX = new Map<HerbId, number>(HERBS.map((h, i) => [h.id, i]));
export const herbIndex = (id: HerbId): number => INDEX.get(id)!;

export class Flora {
  private drifts: (Drift | null)[] = [];
  private readonly pieces: EdgePiece[] = [];

  constructor(
    private readonly L: FloraLayers,
    private readonly sward: Sward,
    readonly hay: Haymaking,
  ) {
    this.refresh();
  }

  /** Sows the drifts again: the land has changed. */
  refresh(): void {
    this.drifts = Array.from({ length: CELLS * CELLS }, (_, i) => this.sow(i % CELLS, Math.floor(i / CELLS)));
  }

  private sow(cx: number, cz: number): Drift | null {
    const h = (salt: number): number => hash2(cx, cz, salt);
    const x = (cx + 0.12 + 0.76 * h(901)) * DRIFT_CELL;
    const z = (cz + 0.12 + 0.76 * h(902)) * DRIFT_CELL;
    if (x >= N || z >= N || h(903) > DRIFTED) return null;
    const { terrain, tree, water } = this.L;
    const [tx, tz] = [Math.floor(x), Math.floor(z)];
    const i = tz * N + tx;
    const t = terrain[i]!;
    if (water[i] || t === Terrain.forestFloor || t === Terrain.sand || t === Terrain.water) return null;
    let trees = 0;
    let field = t === Terrain.field;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const [nx, nz] = [tx + dx, tz + dz];
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        if (tree[nz * N + nx]) trees++;
        if (terrain[nz * N + nx] === Terrain.field) field = true;
      }
    const { hay, heath, wet, stone } = this.sward;
    if (stone[i]! > 0.6) return null;
    const mix = field
      ? MARGIN
      : wet[i]! > 0.4
        ? WET
        : trees >= 3
          ? SHADE
          : heath[i]! > 0.4
            ? HILL
            : hay[i]! > 0.35
              ? HAY
              : PASTURE;
    const turn = h(906) * Math.PI;
    const r = 2.1 + 4.1 * h(904) * h(904) + 0.9 * h(908);
    return {
      x,
      z,
      // Of every size: here a patch to step over, there half a field.
      r,
      long: Math.min(1 + 0.6 * h(905), LONGEST / r),
      c: Math.cos(turn),
      s: Math.sin(turn),
      sown: pick(mix, h(907)),
    };
  }

  /** How thick a drift stands at a point (0 to 1): a dense heart, thinning for a long way to a ragged rim. */
  private thick(d: Drift, x: number, z: number): number {
    // Pulled about by the ground, so it has bays and tongues and is nowhere an oval.
    const dx = x - d.x + (patch(x, z, 6.3, 913) - 0.5) * WARP;
    const dz = z - d.z + (patch(x, z, 5.7, 914) - 0.5) * WARP;
    const u = (dx * d.c + dz * d.s) / d.long;
    const v = dz * d.c - dx * d.s;
    const away = Math.sqrt(u * u + v * v) / d.r;
    if (away >= 1.3) return 0;
    return 1 - smoothstep(0.05, 1.05, away + (patch(x, z, 2.1, 911) - 0.5) * 0.5);
  }

  private near(x: number, z: number, each: (d: Drift) => void): void {
    const cx = Math.floor(x / DRIFT_CELL);
    const cz = Math.floor(z / DRIFT_CELL);
    for (let j = Math.max(0, cz - DRIFT_FELT); j <= Math.min(CELLS - 1, cz + DRIFT_FELT); j++)
      for (let i = Math.max(0, cx - DRIFT_FELT); i <= Math.min(CELLS - 1, cx + DRIFT_FELT); i++) {
        const d = this.drifts[j * CELLS + i];
        if (d) each(d);
      }
  }

  /** Whether wild plants may grow on a tile: dry, unbuilt, nobody's plot, no way over it. */
  private wild(x: number, z: number): boolean {
    const L = this.L;
    const i = z * N + x;
    return !L.water[i] && !L.occupant[i] && !L.road[i] && !L.lot?.[i] && L.terrain[i] !== Terrain.water;
  }

  /**
   * The stain the day's flowers leave on the ground: into `out` (RGBA, a tile a texel), their colors mixed
   * and how thick they stand.
   */
  stain(day: number, out: Uint8Array): void {
    out.fill(0);
    const sum = new Float32Array(N * N * 4);
    for (const d of this.drifts) {
      if (!d) continue;
      const reach = Math.ceil(d.r * d.long * 1.3 + WARP / 2) + 1;
      for (const id of d.sown) {
        const up = id ? grown(id, day) : 0;
        if (!id || up <= 0.02) continue;
        const tint = HERBS[INDEX.get(id)!]!.tint;
        const cover = up * Math.min(1, 0.45 + (THICK[id] ?? 2) * 0.12);
        for (let z = Math.max(0, Math.floor(d.z) - reach); z <= Math.min(N - 1, Math.floor(d.z) + reach); z++)
          for (
            let x = Math.max(0, Math.floor(d.x) - reach);
            x <= Math.min(N - 1, Math.floor(d.x) + reach);
            x++
          ) {
            const cut = this.hay.day[z * N + x]!;
            const k = this.wild(x, z) && !(cut && day >= cut) ? this.thick(d, x + 0.5, z + 0.5) * cover : 0;
            if (k <= 0) continue;
            const o = (z * N + x) * 4;
            sum[o] = sum[o]! + ((tint >> 16) & 255) * k;
            sum[o + 1] = sum[o + 1]! + ((tint >> 8) & 255) * k;
            sum[o + 2] = sum[o + 2]! + (tint & 255) * k;
            sum[o + 3] = sum[o + 3]! + k;
          }
      }
    }
    for (let o = 0; o < sum.length; o += 4) {
      const k = sum[o + 3]!;
      if (k <= 0) continue;
      out[o] = sum[o]! / k;
      out[o + 1] = sum[o + 1]! / k;
      out[o + 2] = sum[o + 2]! / k;
      out[o + 3] = Math.min(1, k) * 255;
    }
    // A flower's color runs a tile past where it stands with nothing of it there, or the filter would fade
    // a drift's rim to black.
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const o = (z * N + x) * 4;
        if (out[o + 3]) continue;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const [nx, nz] = [x + dx, z + dz];
          if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
          const j = (nz * N + nx) * 4;
          if (!sum[j + 3]) continue;
          out[o] = out[j]!;
          out[o + 1] = out[j + 1]!;
          out[o + 2] = out[j + 2]!;
          break;
        }
      }
  }

  /** Everything that grows on a tile over the year, each plant with its place on it. */
  plantsAt(x: number, z: number, out: Plant[] = []): Plant[] {
    out.length = 0;
    // (On the rim the ground is painted as the hills beyond, layers/horizon.ts.)
    if (!this.wild(x, z) || Math.min(x, z, N - 1 - x, N - 1 - z) < RIM_TILES + 3) return out;
    const L = this.L;
    const i = z * N + x;
    const h = (salt: number): number => hash2(x, z, salt);
    let before = false;
    const cutOn = this.hay.day[i]!;
    for (let dz = -1; dz <= 1 && !before; dz++)
      for (let dx = -1; dx <= 1 && !before; dx++) before = L.tree[i + dz * N + dx]! > 0;
    const put = (id: HerbId, px: number, pz: number, salt: number, size: number): void => {
      if (Math.floor(px) !== x || Math.floor(pz) !== z) return;
      out.push({
        herb: INDEX.get(id)!,
        shape: Math.floor(h(salt) * HERB_SHAPES),
        x: px,
        z: pz,
        size: size * (0.74 + 0.5 * h(salt + 1)),
        tone: 0.9 + 0.2 * h(salt + 2),
        flip: h(salt + 3) < 0.5,
        before,
        until: cutOn,
      });
    };
    const spot = (salt: number): [number, number] => [
      x + 0.04 + h(salt) * 0.92,
      z + 0.04 + h(salt + 1) * 0.92,
    ];
    const t = L.terrain[i]!;
    const tree = L.tree[i]! > 0;
    const field = t === Terrain.field;
    const mown = mownAmount(homeDistance(L.occupant, x, z));
    const { hay, heath, stone, wet } = this.sward;
    const [tall, hill, rock, damp] = [hay[i]!, heath[i]!, stone[i]!, wet[i]!];
    const room = 1 - rock * 0.7;
    // The drifts.
    if (!tree && t !== Terrain.forestFloor) {
      let k = 0;
      this.near(x + 0.5, z + 0.5, (d) => {
        d.sown.forEach((id, phase) => {
          if (!id) return;
          k++;
          // On a lawn only what a scythe goes over; in the corn a few along the edge.
          const low = id === 'daisy' || id === 'clover';
          const share = field ? 0.3 : low ? 1 : Math.max(0, 1 - mown * 1.6);
          // Crowded and tall in its heart, few and small out at the rim.
          const heart = this.thick(d, x + 0.5, z + 0.5);
          const want = heart * heart * (THICK[id] ?? 2) * share * room;
          for (let n = 0; n < Math.ceil(want); n++) {
            const salt = 1000 + k * 61 + phase * 401 + n * 7;
            if (h(salt) >= want - n) continue;
            put(id, ...spot(salt + 1), salt + 3, 0.62 + 0.5 * heart);
          }
        });
      });
    }
    if (field) return out;
    const wildness = 1 - mown;
    // What stands along an old hedge or wall: its own shade and what the plow and the scythe miss.
    if (wildness > 0.85 && !tree)
      for (const p of edgePieces(x, z, this.pieces)) {
        before = true;
        const wall = p.kind === EdgeKind.wall;
        for (const side of [-1, 1]) {
          const g = (salt: number): number => hash2(x * 2 + (side > 0 ? 1 : 0), z * 2, salt + p.k * 13);
          const off = side * (0.26 + 0.2 * g(921));
          const px = p.x + Math.sin(p.yaw) * off + Math.cos(p.yaw) * (g(922) - 0.5) * 0.7;
          const pz = p.z + Math.cos(p.yaw) * off - Math.sin(p.yaw) * (g(922) - 0.5) * 0.7;
          const roll = g(923);
          if (wall) put(roll < 0.62 ? 'nettle' : roll < 0.8 ? 'fern' : 'foxglove', px, pz, 924 + side, 1);
          else {
            put(roll < 0.55 ? 'cow-parsley' : roll < 0.75 ? 'nettle' : 'foxglove', px, pz, 928 + side, 1);
            if (g(925) < 0.6) put('primrose', px + 0.12 * side, pz, 932 + side, 1);
            if (g(926) < 0.4) put('skeleton', px, pz - 0.1, 936 + side, 1);
          }
        }
      }
    if (tree || t === Terrain.forestFloor) return out;
    // The grasses that stand out of the hay, in clumps, and out ahead of its edge.
    const clump = patch(x, z, 2.6, 941);
    const grass =
      smoothstep(0.12, 0.8, tall + (clump - 0.5) * 0.7) *
      wildness *
      (1 - hill) *
      smoothstep(0.56, 0.86, clump * 0.35 + patch(x, z, 9, 940) * 0.65) *
      1.7;
    for (let n = 0; n < 3; n++) {
      if (h(942 + n * 9) >= grass - n) continue;
      const which = patch(x, z, 7, 947) + (h(944 + n * 9) - 0.5) * 0.4;
      put(which < 0.5 ? 'plumes' : 'spikes', ...spot(945 + n * 9), 948 + n * 9, 1);
    }
    if (h(971) < tall * 0.09 * wildness) put('skeleton', ...spot(972), 974, 1);
    // Rushes where it is wet, a bed here and a bare place there.
    const bed = smoothstep(0.42, 0.85, damp * 0.7 + (patch(x, z, 3.4, 951) - 0.5) * 1.1) * 2.4;
    for (let n = 0; n < 3; n++)
      if (h(952 + n * 5) < bed - n) put('rush', ...spot(953 + n * 5), 955 + n * 5, 1);
    // The hill: tussocks and heather by turns, a fern in the lee of a rock.
    if (hill > 0.12) {
      const ling = smoothstep(0.4, 0.7, patch(x, z, 4.5, 961) * 0.7 + clump * 0.3);
      const want = hill * room * (0.5 + 3.4 * smoothstep(0.42, 0.75, patch(x, z, 6, 959)));
      for (let n = 0; n < 3; n++) {
        if (h(962 + n * 11) >= want - n) continue;
        const heathy = h(963 + n * 11) < ling * smoothstep(0.3, 0.75, hill);
        put(
          heathy ? 'heather' : 'tussock',
          ...spot(964 + n * 11),
          966 + n * 11,
          heathy ? 1 : 0.9 + 0.5 * hill,
        );
      }
      if (rock > 0.2 && h(981) < rock * 0.5) put('fern', ...spot(982), 984, 1);
    }
    // And the odd dock or thistle in a pasture nobody has got round to.
    if (tall < 0.3 && hill < 0.4 && wildness > 0.8) {
      if (h(991) < 0.028 * smoothstep(0.5, 0.8, patch(x, z, 9, 992))) put('dock', ...spot(993), 995, 1);
      if (h(996) < 0.03 * smoothstep(0.5, 0.75, patch(x, z, 11, 997)))
        put('thistle', ...spot(998), 1000, 0.9);
    }
    return out;
  }
}

const kept = new WeakMap<object, Flora>();

/** The flora of a map, worked out once and shared (`Flora.refresh` when the land changes). */
export function floraOf(layers: FloraLayers, sward: Sward): Flora {
  let f = kept.get(layers.terrain as object);
  if (!f) {
    f = new Flora(layers, sward, haymakingOf(layers, sward));
    kept.set(layers.terrain as object, f);
  }
  return f;
}
