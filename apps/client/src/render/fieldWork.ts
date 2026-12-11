// P9J: field work by the season (docs/build/cycle-p9-people-and-plenty.md, P9J, doing 10). A farm
// hand at work in their own farm's field (staged out of the farm's door by `render/leisure.ts`, the
// 'field' doing, since the sim keeps hands indoors at work; or a sim work row standing on the
// field, `planFieldWork`) does what the season asks of it: sowing in
// spring, hoeing between the rows in summer, scything and binding sheaves at harvest. Pure: the
// work is chosen by the job (the trade's work motion, @qoti/art `workMotion`) and the season, and
// who binds while the rest scythe by a hash of their id and the half hour, so both seats agree.
import { workMotion } from '@qoti/art';
import { content } from '@qoti/content';
import { AgentAnim, MAP_SIZE, TICKS_PER_HOUR } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { hash2 } from './coords';
import type { FrameRow } from './leisure';

export type FieldWork = 'sow' | 'hoe' | 'scythe' | 'bind';

/** The works in order: a field plan's `variant` is the index of its work here. */
export const FIELD_ORDER: readonly FieldWork[] = ['sow', 'hoe', 'scythe', 'bind'];

/** The half hour a harvest hand keeps to scything or binding. */
export const FIELD_SLOT = Math.round(TICKS_PER_HOUR * 0.5);

/**
 * The work a hand of `job` (a workplace def id) does in the field in `season` (0 spring to 3
 * winter), `roll` in [0, 1) splitting the harvest between the scythe and the sheaves; null when the
 * season asks nothing of the field (winter) or the trade is not one that digs.
 */
export function fieldWork(job: string | undefined, season: number, roll: number): FieldWork | null {
  if (!job || workMotion(job) !== 1) return null;
  if (season === 0) return 'sow';
  if (season === 1) return 'hoe';
  if (season === 2) return roll < 0.62 ? 'scythe' : 'bind';
  return null;
}

/** P9M's sound for each work (P9M2's `seed-scatter`); binding sheaves is silent (no take passed). */
export const FIELD_SOUNDS: Readonly<Record<FieldWork, string | null>> = {
  sow: 'seed-scatter',
  hoe: 'hoe-earth',
  scythe: 'scythe-swish',
  bind: null,
};

/** The card's words for each work. */
export const FIELD_WORDS: Readonly<Record<FieldWork, readonly string[]>> = {
  sow: ['Sowing seed along the furrows', 'Sowing, a handful at a time'],
  hoe: ['Hoeing between the rows', 'Hoeing out the weeds, who had other plans'],
  scythe: ['Scything the wheat', 'Scything, one long stroke at a time'],
  bind: ['Binding sheaves', 'Binding sheaves and standing them up in stooks'],
};

/** One farm hand at work in their field this tick. */
export interface FieldPlan {
  id: number;
  work: FieldWork;
  /** Their farm (the building whose field it is). */
  farm: number;
  x: number;
  z: number;
  heading: number;
}

/** Every farm hand the sim has working on their own farm's field at `tick`, by id (into `out`). */
export function planFieldWork(
  m: Mirror,
  rows: ReadonlyMap<number, FrameRow>,
  tick: number,
  out: Map<number, FieldPlan>,
): void {
  out.clear();
  const owner = m.layers.fieldOwner;
  if (!owner) return;
  const season = m.clock.value.season;
  if (season === 3) return;
  const slot = Math.floor(tick / FIELD_SLOT);
  for (const row of rows.values()) {
    if (row.anim !== AgentAnim.work) continue;
    const r = m.residents.get(row.id);
    if (!r || !r.jobId) continue;
    const tx = Math.floor(row.x);
    const tz = Math.floor(row.z);
    if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
    if (owner[tz * MAP_SIZE + tx] !== r.jobId) continue;
    const job = m.buildings.get(r.jobId);
    if (!job || !content.buildingById.has(job.def)) continue;
    const work = fieldWork(job.def, season, hash2(row.id, slot, 811));
    if (!work) continue;
    out.set(row.id, { id: row.id, work, farm: r.jobId, x: row.x, z: row.z, heading: row.heading });
  }
}
