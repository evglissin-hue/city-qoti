// P9J: where the woodpiles really are. The dressing layer (layers/dressing.ts) resolves and fits each
// building's pieces (the rules' `yard-woodpile` under the eaves of a home with firewood and of the
// foresters' lodge) and publishes the piles here, in world tiles, as it draws them; the things people
// do (render/leisure.ts) stand a chopper beside a real pile instead of guessing where one might be.
// A building with no pile drawn (no firewood, or the dressing turned down) has nobody chopping at it.
import type { Matrix4 } from 'three';
import type { Placement } from '@qoti/art';

/** One pile: its middle on the ground and the way its face looks (out from the wall), world tiles. */
export interface Woodpile {
  x: number;
  z: number;
  fx: number;
  fz: number;
}

/** The kit the dressing rules use for a woodpile. */
export const WOODPILE_KIT = 'yard-woodpile';

const piles = new Map<number, readonly Woodpile[]>();
let revision = 0;

/** The woodpiles among a building's placements, placed by `world` (the layer's own matrix for a piece). */
export function woodpilesIn(placements: readonly Placement[], world: (p: Placement) => Matrix4): Woodpile[] {
  const out: Woodpile[] = [];
  for (const p of placements) {
    if (p.kit !== WOODPILE_KIT) continue;
    const e = world(p).elements;
    const len = Math.hypot(e[8]!, e[10]!) || 1;
    out.push({ x: e[12]!, z: e[14]!, fx: e[8]! / len, fz: e[10]! / len });
  }
  return out;
}

const same = (a: readonly Woodpile[], b: readonly Woodpile[]): boolean =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = b[i]!;
    return Math.abs(p.x - q.x) < 1e-4 && Math.abs(p.z - q.z) < 1e-4 && Math.abs(p.fx - q.fx) < 1e-4;
  });

/** The dressing layer: a building's piles now (an empty list when it has none). */
export function setWoodpiles(building: number, list: readonly Woodpile[]): void {
  const old = piles.get(building) ?? [];
  if (same(old, list)) return;
  if (list.length === 0) piles.delete(building);
  else piles.set(building, list);
  revision++;
}

/** A building's woodpiles as last drawn. */
export function woodpilesOf(building: number): readonly Woodpile[] {
  return piles.get(building) ?? [];
}

/** Bumped whenever a pile appears, moves or goes (the places' cache key reads it). */
export function woodpileRevision(): number {
  return revision;
}

/** Tests and a new valley: no piles. */
export function resetWoodpiles(): void {
  if (piles.size > 0) revision++;
  piles.clear();
}
