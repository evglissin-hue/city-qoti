import { gatheringPieces, kitById, mergeFlat } from '@qoti/art';
import type { GatheringView } from '@qoti/sim';
import { Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { registerSoundSpots, type SoundSpot } from '../soundSpots';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P9I: the gatherings' dressing and sound. A picnic's blankets and hamper, or a tea party's table,
 * stools and bunting (art `gatheringPieces`), stand on the site from the moment it is set until the
 * sim clears it an hour after it ends (a rained-off one too: someone has to fold the blankets).
 * Static: it rebuilds, dropping the still frame, only when the list of sites changes. While one is
 * under way it publishes its sound: chatter over a picnic, cups on saucers at a tea party.
 */

/** The sites a frame draws: every gathering in the view, keyed by id, kind and place. */
export function gatheringsKey(list: readonly GatheringView[]): string {
  return list.map((g) => `${g.id}:${g.kind}:${g.x},${g.z}`).join('|');
}

/** The sound spots of the gatherings under way (pure, for the tests). */
export function gatheringSpots(list: readonly GatheringView[]): SoundSpot[] {
  const out: SoundSpot[] = [];
  for (const g of list) {
    if (g.state !== 'on' || g.guests.length === 0) continue;
    const tea = g.kind === 'tea';
    out.push({
      key: `gatherings:${g.id}`,
      sound: tea ? 'tea-clink' : 'picnic-chatter',
      x: g.x + 0.5,
      z: g.z + 0.5,
      play: tea ? 'every' : 'loop',
      ...(tea && { every: [6, 14] as const }),
      gain: tea ? 0.4 : 0.5,
      range: tea ? 9 : 14,
      priority: 1,
    });
  }
  return out;
}

const up = new Vector3(0, 1, 0);

/** The dressing of every site in the list, merged into one geometry, or null when there is none. */
export function buildGatherings(m: Mirror, list: readonly GatheringView[]): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const mat = new Matrix4();
  const q = new Quaternion();
  const pos = new Vector3();
  const scl = new Vector3();
  for (const g of list) {
    const cx = g.x + 0.5;
    const cz = g.z + 0.5;
    for (const p of gatheringPieces(g.kind)) {
      const kit = kitById.get(p.kit);
      if (!kit) continue;
      const geo = kit.build({ seed: g.id * 31 + parts.length });
      const x = cx + p.x;
      const z = cz + p.z;
      q.setFromAxisAngle(up, p.yaw);
      pos.set(x, groundY(m, x, z), z);
      scl.setScalar(p.scale);
      geo.applyMatrix4(mat.compose(pos, q, scl));
      parts.push(geo);
    }
  }
  if (parts.length === 0) return null;
  const merged = mergeFlat(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export function gatheringsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';
  let off: (() => void) | null = null;
  let unwatch: (() => void) | null = null;

  function refresh(force = false): void {
    if (!ctx) return;
    const list = ctx.mirror.gatherings.value;
    const k = gatheringsKey(list);
    if (k === key && !force) return;
    key = k;
    if (mesh) {
      ctx.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    const geo = buildGatherings(ctx.mirror, list);
    if (geo) {
      mesh = new Mesh(geo, ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
    ctx.invalidate();
  }

  return {
    id: 'gatherings',
    init(c) {
      ctx = c;
      refresh(true);
      unwatch = c.mirror.gatherings.subscribe(() => refresh());
      off = registerSoundSpots('gatherings', () => (ctx ? gatheringSpots(ctx.mirror.gatherings.value) : []));
    },
    update(change) {
      if (change.full || change.rects.has('height')) refresh(true);
    },
    frame() {
      return false;
    },
    dispose() {
      unwatch?.();
      off?.();
      unwatch = null;
      off = null;
      if (mesh && ctx) ctx.scene.remove(mesh);
      mesh?.geometry.dispose();
      mesh = null;
      ctx = null;
    },
  };
}
