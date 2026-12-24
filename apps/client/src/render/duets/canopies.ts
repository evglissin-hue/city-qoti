// What a camera down among the houses would have its nose in: the crowns of trees, wild ones and planted, and
// the lamps along a street (docs/spec/23-two-at-the-table.md, 8). Worked out once for a town as it stands, and
// asked by the step.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';

/** How far out a crown goes, where it begins, and where it ends (tiles above the ground). */
const REACH = 0.95;
const FROM = 0.4;
const TO = 2.3;

/** Every tree in the valley by the tile it is on, for one revision of it. */
let trees = new Map<number, [x: number, z: number][]>();
/** Every lamp, where it stands. */
let lamps: [x: number, z: number][] = [];
let revision = -1;
let of: Mirror | null = null;

function collect(m: Mirror): void {
  if (of === m && revision === m.revision.value) return;
  of = m;
  revision = m.revision.value;
  trees = new Map();
  lamps = [];
  const add = (x: number, z: number): void => {
    const t = Math.floor(z) * MAP_SIZE + Math.floor(x);
    const at = trees.get(t);
    if (at) at.push([x, z]);
    else trees.set(t, [[x, z]]);
  };
  const { tree } = m.layers;
  for (let t = 0; t < tree.length; t++)
    if (tree[t]) add((t % MAP_SIZE) + 0.5, Math.floor(t / MAP_SIZE) + 0.5);
  for (const d of m.decor.values()) {
    const tags = content.decorById.get(d.def)?.tags;
    if (tags?.includes('tree')) add(d.fx / TILE_FP, d.fz / TILE_FP);
    else if (tags?.includes('lantern')) lamps.push([d.fx / TILE_FP, d.fz / TILE_FP]);
  }
}

/** The lamps within `r` tiles of a point. */
export function lampsNear(m: Mirror, x: number, z: number, r: number): [x: number, z: number][] {
  collect(m);
  return lamps.filter(([px, pz]) => Math.abs(px - x) < r && Math.abs(pz - z) < r);
}

/** Whether a point `up` tiles over the ground is in among leaves. */
export function inLeaf(m: Mirror, x: number, z: number, up: number): boolean {
  if (up < FROM || up > TO) return false;
  collect(m);
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++)
      for (const [px, pz] of trees.get((tz + j) * MAP_SIZE + tx + i) ?? [])
        if (Math.hypot(px - x, pz - z) < REACH) return true;
  return false;
}
