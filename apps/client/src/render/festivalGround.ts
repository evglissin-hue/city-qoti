// The master's chair: a festival held in a built-up site (a lantern walk down a street, a green
// with a workshop on it) dresses only its open ground. The stage, the centrepiece, the posts, the
// lantern strings and the dancers' rings stand where nothing else stands: no building, no water and no corn,
// and for the stage and the centrepiece no road either; and the dance goes round where there is most
// room for it, clear of the benches, the stalls and the trees. Pure reads of the Mirror.
import { content } from '@qoti/content';
import { DECOR_ROTATIONS, MAP_SIZE, TILE_FP, type DecorView } from '@qoti/sim';
import type { Round } from './festivalFloor';

/** The Mirror's tile reads the festival needs (a structural slice, so tests can fake it). */
export interface GroundReads {
  occupant(x: number, z: number): number;
  road(x: number, z: number): number;
  water(x: number, z: number): number;
  /** Whose field each tile is, if anybody's. */
  readonly layers?: { readonly fieldOwner?: ArrayLike<number> };
}

/** And what stands about on it. */
export interface StandingReads extends GroundReads {
  tree(x: number, z: number): number;
  readonly decor: { values(): Iterable<Pick<DecorView, 'def' | 'fx' | 'fz' | 'rot'>> };
}

/**
 * Whether a piece, or somebody, may stand on the tile under (x, z): inside the map, no building, no water, nobody's corn,
 * and no road unless `roads`.
 */
export function openTile(m: GroundReads, x: number, z: number, roads = true): boolean {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return false;
  if (m.occupant(tx, tz) !== 0 || m.water(tx, tz) !== 0) return false;
  if (m.layers?.fieldOwner?.[tz * MAP_SIZE + tx]) return false;
  return roads || m.road(tx, tz) === 0;
}

/** Whether a string from a to b passes over no building (sampled every 0.4 tiles, ends included). */
export function lineClear(m: GroundReads, ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.floor(ax + (bx - ax) * t);
    const z = Math.floor(az + (bz - az) * t);
    if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE || m.occupant(x, z) !== 0) return false;
  }
  return true;
}

/** Whether one can walk straight from a to b: over no building and through no water or corn. */
export function wayClear(m: GroundReads, ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25));
  for (let i = 0; i <= n; i++)
    if (!openTile(m, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}

/**
 * A w x d tile footprint inside `rect` (inclusive tiles) with every tile open and off the roads,
 * the one whose middle is nearest `prefer` (of those that `may` be); its middle in world tiles, or null
 * when none fits.
 */
export function freeSpot(
  m: GroundReads,
  rect: readonly [number, number, number, number],
  w: number,
  d: number,
  prefer: { x: number; z: number },
  may: (x: number, z: number) => boolean = () => true,
): { x: number; z: number } | null {
  const [x0, z0, x1, z1] = rect;
  let best: { x: number; z: number } | null = null;
  let bestD = Infinity;
  for (let z = z0; z + d - 1 <= z1; z++)
    for (let x = x0; x + w - 1 <= x1; x++) {
      let ok = true;
      for (let dz = 0; dz < d && ok; dz++)
        for (let dx = 0; dx < w && ok; dx++) ok = openTile(m, x + dx + 0.5, z + dz + 0.5, false);
      if (!ok) continue;
      const cx = x + w / 2;
      const cz = z + d / 2;
      const dist = Math.hypot(cx - prefer.x, cz - prefer.z);
      if (dist < bestD && may(cx, cz)) {
        bestD = dist;
        best = { x: cx, z: cz };
      }
    }
  return best;
}

/** The open, off-road tile middle nearest (x, z) inside `rect`, or null. */
export function nearestOpen(
  m: GroundReads,
  x: number,
  z: number,
  rect: readonly [number, number, number, number],
): { x: number; z: number } | null {
  return freeSpot(m, rect, 1, 1, { x, z });
}

/**
 * How far from (cx, cz) the ground stays open in every direction (sampled on rings every quarter
 * tile, 16 directions), at most `max`: the dancers' rings keep inside it.
 */
export function openRadius(m: GroundReads, cx: number, cz: number, max: number): number {
  for (let r = 0.5; r <= max; r += 0.25)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      if (!openTile(m, cx + Math.sin(a) * r, cz + Math.cos(a) * r)) return Math.max(0, r - 0.25);
    }
  return max;
}

/** How far a tree's foot and its lowest boughs keep people off (tiles). */
const TREE = 0.42;
/** What one walks over: grass with flowers in it, a rug, paving. */
const UNDERFOOT: ReadonlySet<string> = new Set(['wildflowers', 'wildflower-verge']);

/** What stands within `margin` tiles of a site and people stand clear of, as circles on the ground. */
export function standsAbout(
  m: StandingReads,
  rect: readonly [number, number, number, number],
  margin = 0,
): Round[] {
  const [x0, z0, x1, z1] = [rect[0] - margin, rect[1] - margin, rect[2] + 1 + margin, rect[3] + 1 + margin];
  const out: Round[] = [];
  for (const d of m.decor.values()) {
    const x = d.fx / TILE_FP;
    const z = d.fz / TILE_FP;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    const def = content.decorById.get(d.def);
    if (!def || UNDERFOOT.has(def.id) || (!def.blocksWalking && def.tags.includes('floor'))) continue;
    const r = def.radius / TILE_FP;
    // A length of fence or hedge is a row of posts, across its tile.
    const a = (-d.rot * 2 * Math.PI) / DECOR_ROTATIONS;
    for (const along of def.linear ? [-0.4, -0.13, 0.13, 0.4] : [0])
      out.push({ x: x + along * Math.cos(a), z: z - along * Math.sin(a), r });
  }
  for (let z = Math.max(0, Math.floor(z0)); z < Math.min(MAP_SIZE, z1); z++)
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(MAP_SIZE, x1); x++)
      if (m.tree(x, z)) out.push({ x: x + 0.5, z: z + 0.5, r: TREE });
  return out;
}

/** How far round (x, z) there is room to dance, at most `max`: open ground, and nothing standing on it. */
export function roomAt(m: GroundReads, round: readonly Round[], x: number, z: number, max: number): number {
  let r = max;
  for (const o of round) r = Math.min(r, Math.hypot(o.x - x, o.z - z) - o.r - 0.1);
  return r <= 0.5 ? Math.max(0, r) : openRadius(m, x, z, r);
}

/** Moving the dance a tile off the middle of the site has to be worth this much more room for it (tiles), */
const OFF_MIDDLE = 0.3;
/** and so has dancing in the street, where there can be no pole to go round. */
const IN_THE_STREET = 0.6;

/** Where a dance goes round, and how far about it there is room. */
export interface DanceGround {
  x: number;
  z: number;
  radius: number;
  /** The middle is in the road: nothing stands there. */
  street: boolean;
}

/**
 * Where on a site the dance goes round: the middle, or where there is more room for it than there. Null when there is
 * no open ground at all.
 */
export function danceMiddle(
  m: GroundReads,
  rect: readonly [number, number, number, number],
  middle: { x: number; z: number },
  round: readonly Round[],
  max: number,
): DanceGround | null {
  let best: DanceGround | null = null;
  let most = -Infinity;
  const look = (x: number, z: number): void => {
    if (!openTile(m, x, z)) return;
    const street = !openTile(m, x, z, false);
    const radius = roomAt(m, round, x, z, max);
    const worth = radius - OFF_MIDDLE * Math.hypot(x - middle.x, z - middle.z) - (street ? IN_THE_STREET : 0);
    if (worth <= most + 1e-6) return;
    most = worth;
    best = { x, z, radius, street };
  };
  look(middle.x, middle.z);
  for (let z = rect[1] + 0.5; z < rect[3] + 1; z += 0.5)
    for (let x = rect[0] + 0.5; x < rect[2] + 1; x += 0.5) look(x, z);
  return best;
}
