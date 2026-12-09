// P9I: the Gather tool's check (input/tools/gather.ts), here so the debug hook can ask it too. It
// follows the sim's (commands/gathering.ts, gatheringBlocked) as far as the Mirror can see; the sim
// has the last word.
import { content, gatheringById, type GatheringDef } from '@qoti/content';
import { MAP_SIZE, TILE_FP, type RejectReason } from '@qoti/sim';
import type { Mirror } from './mirror';

export type GatherKind = 'picnic' | 'tea';

/** The nine tiles round (x, z). */
export function siteTiles(x: number, z: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) out.push([x + dx, z + dz]);
  return out;
}

/** What the stores can spare of a family, as the Mirror's stock lines read (food less a day's eating). */
export function spareOf(m: Mirror, def: GatheringDef): number {
  let n = 0;
  for (const line of m.stocks.value?.lines ?? [])
    if (content.goodById.get(line.good)?.family === def.family) n += line.stock;
  return def.family === 'food' ? n - m.residents.size : n;
}

/**
 * Why a gathering of `kind` cannot be set round (x, z), as far as the Mirror can tell, or null. The
 * sim's order: the ground (water, buildings and trees, roads, decor), one already set, another gathering's ground, winter, the stores.
 */
export function gatherBlocked(m: Mirror, kind: GatherKind, x: number, z: number): RejectReason | null {
  const def = gatheringById.get(kind);
  if (!def) return 'INVALID';
  if (m.settings.value.mode !== 'standard') return 'NOT_ALLOWED';
  if (x < 1 || z < 1 || x > MAP_SIZE - 2 || z > MAP_SIZE - 2) return 'OUT_OF_BOUNDS';
  for (const [tx, tz] of siteTiles(x, z)) if (!m.parcelUnlocked(tx, tz)) return 'LOCKED_PARCEL';
  for (const [tx, tz] of siteTiles(x, z)) {
    if (m.water(tx, tz)) return 'WATER';
    if (m.occupant(tx, tz) || m.tree(tx, tz)) return 'OCCUPIED';
  }
  // No picnic on the cobbles, nor a blanket over a bench or a lamp post (the sim's siteBlocked).
  for (const [tx, tz] of siteTiles(x, z)) if (m.road(tx, tz)) return 'OCCUPIED';
  for (const d of m.decor.values()) {
    const dx = Math.floor(d.fx / TILE_FP);
    const dz = Math.floor(d.fz / TILE_FP);
    if (Math.abs(dx - x) <= 1 && Math.abs(dz - z) <= 1) return 'OCCUPIED';
  }
  const list = m.gatherings.value;
  if (list.some((g) => g.kind === kind && g.state !== 'over')) return 'ALREADY_SET';
  if (list.some((g) => Math.abs(g.x - x) <= 2 && Math.abs(g.z - z) <= 2)) return 'OCCUPIED';
  const c = m.clock.value;
  // Before its hour it is for today; after it, tomorrow (the last autumn day's tomorrow is winter).
  const tomorrow = c.hour >= def.from;
  const winter = c.season === 3 || (tomorrow && c.season === 2 && c.day === 6);
  if (winter) return 'TOO_COLD';
  return spareOf(m, def) >= def.portions ? null : 'LARDER_SHORT';
}
