// The green's oak while it is young: it is drawn by what drew it going in (layers/duetMarks.ts), so the valley's
// own trees leave its tile alone until it is one of them.
import { MAP_SIZE, treeStage } from '@qoti/sim';
import type { Mirror } from '../../../state/mirror';

/** The stage from which it is drawn as the valley's other oaks are. */
export const GROWN = 2;

let young = -1;
let stands = -1;

/** The tile of the green's oak while it is too young to be drawn as a tree, or -1. */
export const youngOak = (): number => young;

/** The tile of the green's oak at any age, or -1. */
export const standingOak = (): number => stands;

/** The tile of the green's oak and how grown it is, while it stands; null before it is planted, and if it is gone. */
export function oakOf(m: Mirror): { x: number; z: number; tile: number; stage: number } | null {
  const row = m.duets.value?.done.find((d) => d.act === 'oak');
  const v = row ? (m.layers.tree[row.tile] ?? 0) : 0;
  if (!row || v === 0) return null;
  return { x: row.tile % MAP_SIZE, z: Math.floor(row.tile / MAP_SIZE), tile: row.tile, stage: treeStage(v) };
}

/** Notes whether it is still young. Returns whether that has changed. */
export function mindOak(m: Mirror): boolean {
  const oak = oakOf(m);
  const now = oak && oak.stage < GROWN ? oak.tile : -1;
  const changed = young !== now;
  young = now;
  stands = oak?.tile ?? -1;
  return changed;
}
