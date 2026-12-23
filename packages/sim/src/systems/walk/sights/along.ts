// What lies along a way (docs/spec/23-two-at-the-table.md, 3): for every tile near it, the step of the way
// it is nearest to; the streets it goes down; and what the sights' readers all ask of the town. Built as
// the walk sets off and again as it goes, from the state alone, and never kept.
import { content, WALK, type SightKind } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type {
  AskRef,
  AskTool,
  Building,
  EntityId,
  Noticed,
  Resident,
  SeatId,
  WorldState,
} from '../../../contracts';
import { buildingRect } from '../../../conditions/geo';
import { findById } from '../../../state/entities';
import { streetsByTile } from '../../gaps/homeStreet';
import { doorTile } from '../../movement/api';
import { doorOf } from '../../residents/places';
import type { Fills } from '../../table/words';

const S = MAP_SIZE;

export interface Along {
  way: readonly number[];
  /** The nearest step of the way that each tile within `WALK.reach` can be seen from, -1 elsewhere. */
  step: Int16Array;
  /** Those tiles, in the map's order. */
  tiles: readonly number[];
  /** The street each road tile is of. */
  streets: ReadonlyMap<number, EntityId>;
}

/** Something there is to see: what a reader found, before it is chosen and put in words. */
export interface Found {
  kind: SightKind;
  tile: number;
  /** The step of the way nearest to it. */
  at: number;
  subject: string;
  /** What it says beyond its kind's own weight. */
  more: number;
  fills: Fills;
  /** The row of its kind's other words, when it is not the plain case. */
  words?: string;
  who: EntityId;
  n?: number;
  ref: AskRef;
  /** The tool that would do it, asked for only of what is chosen. */
  take?: () => AskTool | null | undefined;
}

/**
 * How a noticed thing was put right: the seats whose doing it was. No `by` at all is whoever's command it
 * came of; an empty one is the town's own doing. `who` is somebody better placed to say so (whoever moved in).
 */
export interface Right {
  by?: SeatId[];
  who?: EntityId;
}

export interface SightRule {
  id: SightKind;
  /** What there is of it along the way. */
  find(state: WorldState, a: Along): Found[];
  /** How it was put right, or null while it has not been. */
  right(state: WorldState, s: Noticed): Right | null;
  /** How much of it is done, for the card's count. */
  count?(state: WorldState, s: Noticed): [value: number, target: number];
  /** It is over for reasons of its own: pulled down, moved away, the winter gone. */
  gone?(state: WorldState, s: Noticed): boolean;
}

/**
 * The whole way is read each time, what has been walked too: what a stretch has to show must not move on
 * down the street ahead of whoever is walking towards it.
 */
export function readAlong(state: WorldState, way: readonly number[]): Along {
  const step = new Int16Array(S * S).fill(-1);
  // How far off it is from there, squared, so that a door is nearest from right before it.
  const near = new Uint8Array(S * S).fill(255);
  const tiles: number[] = [];
  const R = WALK.reach;
  for (let i = 0; i < way.length; i++) {
    const t = way[i]!;
    const x = t % S;
    const z = (t - x) / S;
    for (let dz = -R; dz <= R; dz++) {
      const tz = z + dz;
      if (tz < 0 || tz >= S) continue;
      for (let dx = -R; dx <= R; dx++) {
        const tx = x + dx;
        const d = dx * dx + dz * dz;
        if (tx < 0 || tx >= S || d >= near[tz * S + tx]!) continue;
        if (!inSight(state.map.occupant, x, z, dx, dz)) continue;
        if (step[tz * S + tx]! < 0) tiles.push(tz * S + tx);
        near[tz * S + tx] = d;
        step[tz * S + tx] = i;
      }
    }
  }
  return { way, step, tiles: tiles.sort((p, q) => p - q), streets: streetsByTile(state) };
}

/** The first step is stood on for a while, with a coat half on: it counts for this many. */
const START = 3;

/**
 * The steps on the way up to `at` from which somebody looking where they are going has a tile before them,
 * with nothing in between.
 */
export function inFront(state: WorldState, way: readonly number[], tile: number, at: number): number {
  const tx = tile % S;
  const tz = (tile - tx) / S;
  let n = 0;
  for (let i = Math.max(0, at - WALK.notice); i <= at; i++) {
    const here = way[i]!;
    const on = way[Math.min(way.length - 1, i + 2)]!;
    const x = here % S;
    const z = (here - x) / S;
    const hx = (on % S) - x;
    const hz = Math.floor(on / S) - z;
    const dx = tx - x;
    const dz = tz - z;
    const dot = hx * dx + hz * dz;
    // Within some forty degrees of straight on.
    if (dot <= 0 || dot * dot * 100 < 60 * (hx * hx + hz * hz) * (dx * dx + dz * dz)) continue;
    if (inSight(state.map.occupant, x, z, dx, dz)) n += i === 0 ? START : 1;
  }
  return n;
}

/** Nothing is built between a tile of the way and the one that lies (dx, dz) from it. */
function inSight(
  occupant: { readonly [i: number]: number },
  x: number,
  z: number,
  dx: number,
  dz: number,
): boolean {
  const n = Math.max(Math.abs(dx), Math.abs(dz)) * 2;
  for (let i = 1; i < n; i++) {
    const tx = Math.round(x + (dx * i) / n);
    const tz = Math.round(z + (dz * i) / n);
    if (tx === x + dx && tz === z + dz) break;
    if (occupant[tz * S + tx]) return false;
  }
  return true;
}

/** The step nearest to any tile of a building, and that tile; null when it stands too far off. */
export function buildingAt(a: Along, b: Building): { at: number; tile: number } | null {
  const def = content.buildingById.get(b.def);
  if (!def) return null;
  const door = doorTile(b);
  if (a.step[door] !== undefined && a.step[door]! >= 0) return { at: a.step[door]!, tile: door };
  const [x0, z0, x1, z1] = buildingRect(b, def);
  let best: { at: number; tile: number } | null = null;
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const at = a.step[z * S + x]!;
      if (at >= 0 && (!best || at < best.at)) best = { at, tile: z * S + x };
    }
  return best;
}

/** Steps across and down between two tiles. */
export function steps(a: number, b: number): number {
  const ax = a % S;
  const bx = b % S;
  return Math.abs(ax - bx) + Math.abs((a - ax) / S - (b - bx) / S);
}

/** How far somebody may live from a thing and still have something to say about it. */
const NEIGHBOR = 16;

/** The grown-up who lives nearest to a tile, or 0 with nobody near. */
export function neighborOf(state: WorldState, tile: number): EntityId {
  let best = 0;
  let far = NEIGHBOR + 1;
  for (const h of state.households) {
    const door = doorOf(state, h.homeId);
    if (door < 0) continue;
    const d = steps(door, tile);
    if (d >= far) continue;
    const who = grownUp(state, h.members);
    if (!who) continue;
    best = who.id;
    far = d;
  }
  return best;
}

/** The first grown-up of a household. */
export function grownUp(state: WorldState, members: readonly EntityId[]): Resident | undefined {
  for (const id of members) {
    const r = findById(state.residents, id);
    if (r && r.stage !== 'child') return r;
  }
  return undefined;
}

/** The longest runs of steps that all fit, at least `least` long, as [first, last] steps. */
export function runs(a: Along, least: number, fits: (tile: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let from = -1;
  for (let i = 0; i <= a.way.length; i++) {
    const ok = i < a.way.length && fits(a.way[i]!);
    if (ok && from < 0) from = i;
    if (!ok && from >= 0) {
      if (i - from >= least) out.push([from, i - 1]);
      from = -1;
    }
  }
  return out;
}

/** The step of a run nearest its middle that will do, or -1. */
export function middleStep(run: readonly [number, number], fits: (step: number) => boolean): number {
  const mid = (run[0] + run[1]) >> 1;
  for (let d = 0; d <= run[1] - run[0]; d++) {
    if (mid + d <= run[1] && fits(mid + d)) return mid + d;
    if (mid - d >= run[0] && fits(mid - d)) return mid - d;
  }
  return -1;
}
