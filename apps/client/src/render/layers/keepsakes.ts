// What happened at a place, standing on it (docs/spec/23-two-at-the-table.md, 2): each memory leaves its
// small thing on the very spot, hung over the back of the seat it happened on, or from a stake beside a
// well, a fire or a door. The whole town's are one draw, merged when a memory comes or goes or what holds
// one is moved, and drawn only from near by, where they can be made out.
import { content, memoryKindById, type KeepsakeShape } from '@qoti/content';
import { keepsakeKitId, kitById, mergeFlat, perchesOn, STAKE, type Perch } from '@qoti/art';
import { MAP_SIZE, TILE_FP, type DecorView, type PlaceView } from '@qoti/sim';
import { Matrix4, Mesh, Vector3, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { decorGeometry, decorMatrix } from '../kitGeometry';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** One keepsake where it stands. */
export interface StandingKeepsake {
  /** The place it belongs to and which of its memories it is. */
  place: string;
  index: number;
  shape: KeepsakeShape;
  matrix: Matrix4;
  stake: boolean;
}

/** Farther than this from what the camera looks at (tiles), nobody could make one out. */
export const KEEPSAKES_NEAR = 46;

const perches = new Map<string, Perch[]>();

function perchesOf(def: string): Perch[] {
  let list = perches.get(def);
  if (!list) {
    list = perchesOn(decorGeometry(def));
    perches.set(def, list);
  }
  return list;
}

const tileOf = (d: DecorView) => Math.floor(d.fz / TILE_FP) * MAP_SIZE + Math.floor(d.fx / TILE_FP);
const seated = (d: DecorView) => (content.decorById.get(d.def)?.seats ?? 0) > 0;

/** The piece a memory's spot is on: the place's own, a seat rather than a lamp, on the tile or beside it. */
function pieceAt(m: Mirror, p: PlaceView, tile: number): DecorView | undefined {
  const x = tile % MAP_SIZE;
  const z = Math.floor(tile / MAP_SIZE);
  let best: DecorView | undefined;
  let bestRank = Infinity;
  for (const id of p.members) {
    const d = m.decor.get(id);
    if (!d) continue;
    const t = tileOf(d);
    const off = Math.max(Math.abs((t % MAP_SIZE) - x), Math.abs(Math.floor(t / MAP_SIZE) - z));
    if (off > 2) continue;
    const rank = off * 2 + (seated(d) ? 0 : 1);
    if (rank < bestRank) {
      best = d;
      bestRank = rank;
    }
  }
  return best;
}

/** Beside a door or on bare ground: a row of stakes along the near edge of the tile, clear of who walks by. */
const ROW: readonly (readonly [number, number])[] = [
  [-0.38, -0.36],
  [0.38, -0.36],
  [-0.22, -0.4],
  [0.22, -0.4],
  [0, -0.42],
];

/** Every keepsake in town and where it stands. */
export function standingKeepsakes(m: Mirror): StandingKeepsake[] {
  const out: StandingKeepsake[] = [];
  const hung = new Map<number, number>();
  for (const p of m.places.values()) {
    p.memories?.forEach((memory, index) => {
      const kind = memoryKindById.get(memory.kind);
      if (!kind) return;
      const piece = pieceAt(m, p, memory.tile);
      const key = piece?.id ?? -memory.tile;
      const n = hung.get(key) ?? 0;
      hung.set(key, n + 1);
      const matrix = new Matrix4();
      let stake = true;
      if (piece) {
        const perch = perchesOf(piece.def)[n % 5]!;
        stake = perch.stake;
        decorMatrix(m, piece.fx, piece.fz, piece.rot, matrix, piece.def);
        const lift = new Matrix4().makeTranslation(perch.x, perch.y + (stake ? STAKE[1] : 0), perch.z);
        matrix.multiply(lift);
      } else {
        const [dx, dz] = ROW[n % ROW.length]!;
        const x = (memory.tile % MAP_SIZE) + 0.5 + dx;
        const z = Math.floor(memory.tile / MAP_SIZE) + 0.5 + dz;
        matrix.makeTranslation(x, groundY(m, x, z) + STAKE[1], z);
      }
      out.push({ place: p.id, index, shape: kind.keepsake, matrix, stake });
    });
  }
  return out;
}

/** All of them in one geometry, or null with none. */
export function keepsakesGeometry(list: readonly StandingKeepsake[]): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const down = new Matrix4().makeTranslation(0, -STAKE[1], 0);
  for (const [i, k] of list.entries()) {
    const add = (kit: string, at: Matrix4) => {
      const geo = kitById.get(kit)?.build({ seed: i * 17 + 5 });
      if (geo) parts.push(geo.applyMatrix4(at));
    };
    add(keepsakeKitId(k.shape), k.matrix);
    if (k.stake) add('keepsake-stake', k.matrix.clone().multiply(down));
  }
  if (parts.length === 0) return null;
  const merged = mergeFlat(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** What a rebuild depends on: each keepsake's shape and where it stands. */
function keyOf(list: readonly StandingKeepsake[]): string {
  return list.map((k) => `${k.shape}@${k.matrix.elements.map((e) => e.toFixed(2)).join()}`).join('|');
}

/** Where each stands now, for whoever points at one (ui/Tips.tsx reads it through `keepsakeNear`). */
let standing: { at: Vector3; place: string; index: number }[] = [];

/** The memory whose keepsake is nearest a point on the ground, within `reach` tiles of it, if any. */
export function keepsakeNear(x: number, z: number, reach = 0.3): { place: string; index: number } | null {
  let best: (typeof standing)[number] | null = null;
  let bestD = reach;
  for (const s of standing) {
    const d = Math.hypot(s.at.x - x, s.at.z - z);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best && { place: best.place, index: best.index };
}

export function keepsakesLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';
  let unwatch: (() => void) | null = null;

  function refresh(force = false): void {
    if (!ctx) return;
    const list = standingKeepsakes(ctx.mirror);
    const k = keyOf(list);
    if (k === key && !force) return;
    key = k;
    standing = list.map((s) => ({
      at: new Vector3().setFromMatrixPosition(s.matrix),
      place: s.place,
      index: s.index,
    }));
    if (mesh) {
      ctx.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    const geo = keepsakesGeometry(list);
    if (geo) {
      mesh = new Mesh(geo, ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = near();
      ctx.scene.add(mesh);
    }
    ctx.invalidate();
  }

  function near(): boolean {
    const env = ctx?.env;
    return !env || env.camera.position.distanceTo(env.focus) <= KEEPSAKES_NEAR;
  }

  return {
    id: 'keepsakes',
    init(c) {
      ctx = c;
      refresh(true);
      unwatch = c.mirror.placesRevision.subscribe(() => refresh());
    },
    update(change) {
      // A bench nudged along takes its ribbon with it before the places are heard from again.
      if (change.full || change.rects.has('height') || change.added.some((k) => k.startsWith('decor:')))
        refresh(change.full);
    },
    frame() {
      if (!mesh) return false;
      const on = near();
      if (on === mesh.visible) return false;
      mesh.visible = on;
      return true;
    },
    dispose() {
      unwatch?.();
      unwatch = null;
      if (mesh && ctx) ctx.scene.remove(mesh);
      mesh?.geometry.dispose();
      mesh = null;
      standing = [];
      ctx = null;
    },
  };
}
