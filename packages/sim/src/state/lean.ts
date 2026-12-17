// P12H: a valley's lean, read (docs/build/cycle-p12-one-valley.md, P12H). `settings.lean` is fixed at
// founding (valley.setSettings refuses it); a valley with none (every valley from before save version
// 13) reads no goods and no landmark, and plays as it always did.
import { content, type LeanDef } from '@qoti/content';
import { TILE_FP } from '../constants';
import type { Decor, WorldState } from '../contracts';
import type { Landmark } from '../map/lean';

/** The tag on a lean's landmark piece: placed at founding, never placed, moved or removed by a seat. */
export const LANDMARK_TAG = 'lean-landmark';

/** The valley's lean's content row, or undefined with no lean. */
export function leanDef(state: WorldState): LeanDef | undefined {
  const id = state.settings.lean;
  return id ? content.leanById.get(id) : undefined;
}

/** P12I reads this: the goods the valley is known for, as good indexes (content order); empty with no lean. */
export function leanGoods(state: WorldState): number[] {
  const out: number[] = [];
  for (const g of leanDef(state)?.goods ?? []) {
    const i = content.goodIndex.get(g);
    if (i !== undefined) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

/** True for a decor def that is a lean's landmark. */
export function isLandmarkDef(def: string): boolean {
  return !!content.decorById.get(def)?.tags.includes(LANDMARK_TAG);
}

/** The valley's landmark piece (the summerhouse, the shrine), or undefined. */
export function landmarkPiece(state: WorldState): Decor | undefined {
  const id = leanDef(state)?.landmark?.decor;
  return id ? state.decor.find((d) => d.def === id) : undefined;
}

/**
 * Founding only (createWorld, before any seat joins and before the starting town): stands the
 * landmark piece worldgen chose a tile for. It is seat 0's in `builtBy` as the starting town is, since
 * a Decor always has a seat; nobody can move or remove it.
 */
export function placeLandmark(state: WorldState, at: Landmark | undefined): void {
  if (!at || !content.decorById.get(at.decor)) return;
  const d: Decor = {
    id: state.nextId++,
    def: at.decor,
    fx: at.x * TILE_FP + TILE_FP / 2,
    fz: at.z * TILE_FP + TILE_FP / 2,
    rot: 0,
    builtBy: 0,
  };
  state.decor.push(d);
}
