// What there is of the season's riddle to see on the ground (docs/spec/23-two-at-the-table.md, 4), whoever
// looks: flowers in a jam jar by the well from the hour they are put there until dark, a loaf on a step, the
// ring in the grass, the rail that is down. The view (`RiddleView.scene`) says what was done and when; this
// puts it there. Static: it changes a few times a day.
import { MAP_SIZE, TICKS_PER_HOUR, type RiddleScene, type RiddleView } from '@qoti/sim';
import { mergeFlat, riddlePiece, type RiddlePiece } from '@qoti/art';
import { Mesh, type BufferGeometry } from 'three';
import { placeHash } from '../../state/placeHash';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** How long each thing stays to be found, in ticks after it was left. */
const STAYS: Readonly<Record<string, number>> = {
  posy: 14 * TICKS_PER_HOUR,
  loaf: 5 * TICKS_PER_HOUR,
};

/** Which piece a deed leaves, or none (the bell, the coin and the candle leave nothing on the ground). */
const PIECE: Readonly<Record<string, RiddlePiece | undefined>> = {
  posy: 'posy',
  loaf: 'loaf',
  dance: 'ring',
};

interface Placed {
  piece: RiddlePiece;
  x: number;
  z: number;
  turn: number;
  seed: number;
}

/** What stands on the ground now: pure, for the test. */
export function piecesNow(
  scene: RiddleScene | undefined,
  tick: number,
  at: (tile: number, thing: number) => { x: number; z: number; turn: number },
): Placed[] {
  if (!scene || scene.told) return [];
  const piece = PIECE[scene.deed];
  if (!piece) return [];
  const last = scene.did[scene.did.length - 1];
  if (last === undefined) return [];
  // The ring stays for the season: it is worn in.
  const stays = STAYS[scene.deed];
  if (stays !== undefined && tick - last > stays) return [];
  const spot = at(scene.tile, scene.thing);
  return [{ piece, ...spot, seed: placeHash(Math.floor(scene.tile / 7), scene.did.length) }];
}

export function riddleLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';

  function clear(): void {
    if (!mesh) return;
    ctx?.scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  }

  /** Where a thing is left at a spot: on the tile, toward what it is for, out of the way of feet. */
  function spotOf(tile: number, thing: number): { x: number; z: number; turn: number } {
    const x = (tile % MAP_SIZE) + 0.5;
    const z = Math.floor(tile / MAP_SIZE) + 0.5;
    const b = ctx?.mirror.buildings.get(thing);
    if (!b) return { x, z, turn: 0 };
    const dx = b.x + 0.5 - x;
    const dz = b.z + 0.5 - z;
    const n = Math.hypot(dx, dz) || 1;
    return {
      x: x + (dx / n) * 0.36 + (dz / n) * 0.22,
      z: z + (dz / n) * 0.36 - (dx / n) * 0.22,
      turn: Math.atan2(dx, dz),
    };
  }

  function rebuild(): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const tick = m.tick.peek();
    const placed = piecesNow(m.riddle.peek()?.scene, tick, spotOf);
    const k = placed.map((p) => `${p.piece}:${p.x.toFixed(2)}:${p.z.toFixed(2)}:${p.seed}`).join('|');
    if (k === key) return;
    key = k;
    clear();
    const parts: BufferGeometry[] = [];
    for (const p of placed) {
      const g = riddlePiece(p.piece, p.seed);
      g.rotateY(p.turn);
      g.translate(p.x, groundY(m, p.x, p.z) + 0.01, p.z);
      parts.push(g);
    }
    if (parts.length > 0) {
      mesh = new Mesh(parts.length === 1 ? parts[0]! : mergeFlat(parts), ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
    ctx.invalidate();
  }

  /** What the last look saw: the view as sent (a new object each time it changes), and the hour. */
  let seen: RiddleView | null = null;
  let hourSeen = -1;
  return {
    id: 'riddle',
    init(c) {
      ctx = c;
      rebuild();
    },
    update(change) {
      if (change.full || change.buildings) rebuild();
    },
    frame() {
      if (!ctx) return false;
      // Twice a day at the most something is left or cleared away: look when it was, and on the hour.
      const view = ctx.mirror.riddle.peek();
      const hour = Math.floor(ctx.mirror.tick.peek() / TICKS_PER_HOUR);
      if (view === seen && hour === hourSeen) return false;
      seen = view;
      hourSeen = hour;
      const before = key;
      rebuild();
      return key !== before;
    },
    dispose() {
      clear();
    },
  };
}
