// What there is of the season's riddle to see on the ground (docs/spec/23-two-at-the-table.md, 4), whoever
// looks: flowers in a jam jar by the well from the hour they are put there until dark, a loaf on a step, the
// ring in the grass, the rail that is down of an evening. The view (`RiddleView.scene`) says what was done and
// when; this puts it there, and at night it carries whoever is out a pool of light to walk in.
import {
  AGENT_STRIDE,
  AgentField,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type RiddleScene,
  type RiddleView,
} from '@qoti/sim';
import { mergeFlat, riddlePiece, type RiddlePiece } from '@qoti/art';
import { Mesh, type BufferGeometry } from 'three';
import { audio } from '../../audio/api';
import { placeHash } from '../../state/placeHash';
import { groundY } from '../surface';
import type { LightDisc } from '../lightMap';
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

/** The pool a lantern carried low makes: enough to be seen crossing the green from the default view. */
const LANTERN: Omit<LightDisc, 'x' | 'z'> = { radius: 2.4, color: 0xffc26a, intensity: 1.05 };

/** A deed is heard within this many ticks of being done: a valley opened later is not rung at. */
const JUST_NOW = 60;
/** The hours a broken rail lies about between: supper, and when somebody would have to be told. */
const RAIL_DOWN = 18;
const RAIL_UP = 7;

interface Placed {
  piece: RiddlePiece;
  x: number;
  z: number;
  turn: number;
  seed: number;
  size: number;
}

const middleOf = (tile: number): { x: number; z: number; turn: number } => ({
  x: (tile % MAP_SIZE) + 0.5,
  z: Math.floor(tile / MAP_SIZE) + 0.5,
  turn: 0,
});

/** The tile somebody dances round at night this season, or -1: nothing wild grows in it (layers/nature.ts). */
export function ringTile(scene: RiddleScene | undefined): number {
  return scene?.deed === 'dance' && !scene.told ? scene.tile : -1;
}

/** What stands on the ground now: pure, for the test. */
export function piecesNow(
  scene: RiddleScene | undefined,
  tick: number,
  at: (tile: number, thing: number) => { x: number; z: number; turn: number },
): Placed[] {
  if (!scene || scene.told) return [];
  if (scene.deed === 'mend')
    return railIsDown(scene, tick)
      ? [{ piece: 'rail', ...at(scene.tile, scene.thing), seed: 1, size: 1.1 }]
      : [];
  const piece = PIECE[scene.deed];
  if (!piece) return [];
  // A loaf lies on the step it was carried to, not at the shelf it came from.
  const last = piece === 'loaf' ? scene.left : scene.did[scene.did.length - 1];
  if (last === undefined) return [];
  // The ring stays for the season: it is worn in.
  const stays = STAYS[scene.deed];
  if (stays !== undefined && tick - last > stays) return [];
  const tile = piece === 'loaf' ? (scene.to ?? scene.tile) : scene.tile;
  const spot = piece === 'posy' ? at(tile, scene.thing) : middleOf(tile);
  const seed = placeHash(Math.floor(scene.tile / 7), scene.did.length);
  // The ring is as wide as it was danced; the rest are life size, which is small.
  return [{ piece, ...spot, seed, size: piece === 'ring' ? 1 : 0.78 }];
}

/** A rail comes down on the evenings the riddle mends it, from the settling until somebody has been. */
export function railIsDown(scene: RiddleScene, tick: number): boolean {
  const day = Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
  const hour = ((tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR;
  const night = hour >= RAIL_DOWN ? day : hour < RAIL_UP ? day - 1 : -1;
  return night >= 0 && scene.nights.includes(night);
}

export function riddleLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';

  /** The hall's bell, once, when somebody has just pulled the rope: heard from the hall, asleep or not. */
  let rung = -1;
  function ring(scene: RiddleScene | undefined): void {
    const last = scene?.deed === 'bell' ? (scene.did[scene.did.length - 1] ?? -1) : -1;
    const fresh = seen !== null && last > rung && ctx!.mirror.tick.peek() - last < JUST_NOW;
    rung = Math.max(rung, last);
    if (fresh && scene)
      audio().cueAt?.('bell', (scene.tile % MAP_SIZE) + 0.5, Math.floor(scene.tile / MAP_SIZE) + 0.5);
  }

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
      g.scale(p.size, p.size, p.size);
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
  let lit: { x: number; z: number } | null = null;

  /** The lantern's pool, wherever whoever is out has got to: the light map draws itself again when it moves. */
  function lantern(): void {
    if (!ctx?.env) return;
    const scene = ctx.mirror.riddle.peek()?.scene;
    const rows = ctx.mirror.agents.latest;
    let at: { x: number; z: number } | null = null;
    if (scene && scene.who !== 0)
      for (let o = 0; o + AGENT_STRIDE <= rows.length; o += AGENT_STRIDE)
        if (rows[o + AgentField.id] === scene.who) {
          at = { x: rows[o + AgentField.x]!, z: rows[o + AgentField.z]! };
          break;
        }
    if (!at) {
      if (!lit) return;
      lit = null;
      ctx.env.lightWriter.clear('riddle');
      return;
    }
    if (lit && Math.hypot(lit.x - at.x, lit.z - at.z) < 0.25) return;
    lit = at;
    ctx.env.lightWriter.set('riddle', [{ ...LANTERN, ...at }]);
  }
  return {
    id: 'riddle',
    // What is left on the ground stands still; the one who left it is the agents' to draw.
    motion: 'static',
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
      lantern();
      if (view === seen && hour === hourSeen) return false;
      if (view !== seen) ring(view?.scene);
      seen = view;
      hourSeen = hour;
      rebuild();
      return false;
    },
    dispose() {
      clear();
      ctx?.env?.lightWriter.clear('riddle');
    },
  };
}
