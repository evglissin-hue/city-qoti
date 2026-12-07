// P7I: the Village project's site and the beacon's fire. A project's site is a Building under
// construction, but the generic construction look follows its materials and work; a project's
// pieces go up a stage at a time, so this layer draws the site at the project's own stage (pegs and
// string, stacks, frame in scaffolding, the roof or top) and the buildings layer skips it
// (`hidesForProject`). A little pennant on a pole marks it as the village's. The finished beacon
// burns on festival evenings and while a raid is telegraphed: its flame is drawn here, on top of the
// kit as built. A static layer: it rebuilds only when its key changes, and does nothing per frame.
import {
  artKitId,
  beaconFlameGeometry,
  constructionGeometry,
  mergeFlat,
  projectPennantGeometry,
} from '@qoti/art';
import { content } from '@qoti/content';
import type { BuildingView, Rot4 } from '@qoti/sim';
import { Mesh, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { drawDef } from '../defs';
import { buildingMatrix, standLevel } from '../kitGeometry';
import type { LayerContext, RenderLayer } from './types';

/** The beacon's project id (its finished piece is the building of the same id). */
const BEACON = 'beacon';

/** Whether the buildings layer should leave this building to the projects layer (the active project's site, unfinished). */
export function hidesForProject(mirror: Mirror, b: BuildingView): boolean {
  return b.stage === 'construction' && mirror.project.value?.siteId === b.id;
}

/** The site's look for a project's stage: 0 staked, 1 foundation, 2 frame, 3 the roof or top going on. */
export function visualStage(stage: number, stages: number): number {
  return Math.max(0, Math.min(3, Math.floor((stage * 4) / Math.max(1, stages))));
}

/** A pile's level (0 to 4) for `qty` of a stage's `full`. */
function level(qty: number, full: number): number {
  return qty <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((qty / Math.max(1, full)) * 4)));
}

/**
 * The piles on the site for the stage now being worked: what has come in beyond the earlier stages'
 * goods (those are built into the piece), against this stage's own need.
 */
export function stagePiles(
  defId: string,
  stage: number,
  delivered: readonly (readonly [string, number])[],
): Record<string, number> {
  const stages = content.projectById.get(defId)?.stages ?? [];
  const out: Record<string, number> = {};
  const spent = new Map<string, number>();
  for (let i = 0; i < Math.min(stage, stages.length); i++)
    for (const [g, q] of stages[i]!.goods) spent.set(g, (spent.get(g) ?? 0) + q);
  const now = stages[Math.min(stage, stages.length - 1)];
  for (const [g, q] of delivered) {
    const have = q - (spent.get(g) ?? 0);
    const full = now?.goods.find(([good]) => good === g)?.[1] ?? 0;
    const lv = level(have, full);
    if (lv > 0) out[g] = lv;
  }
  return out;
}

export function projectsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let site: Mesh | null = null;
  let siteKey = '';
  let fire: Mesh | null = null;
  let fireKey = '';

  function drop(mesh: Mesh | null): null {
    if (mesh) {
      ctx?.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    return null;
  }

  function put(geometry: BufferGeometry, b: Pick<BuildingView, 'def' | 'x' | 'z' | 'rot'>): Mesh {
    const c = ctx!;
    const rot = b.rot as Rot4;
    const m = buildingMatrix(b.def, b.x, b.z, rot, standLevel(c.mirror, b.def, b.x, b.z, rot));
    geometry.applyMatrix4(m);
    const mesh = new Mesh(geometry, c.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    c.scene.add(mesh);
    return mesh;
  }

  function syncSite(): void {
    const c = ctx!;
    const p = c.mirror.project.value;
    const b = p ? c.mirror.buildings.get(p.siteId) : undefined;
    const pdef = p ? content.projectById.get(p.def) : undefined;
    const def = b ? drawDef(b.def) : undefined;
    if (!p || !b || !pdef || !def || b.stage !== 'construction') {
      if (siteKey !== '') {
        site = drop(site);
        siteKey = '';
        c.invalidate();
      }
      return;
    }
    const visual = visualStage(p.stage, pdef.stages.length);
    const piles = stagePiles(p.def, p.stage, b.rt?.construction?.delivered ?? []);
    const key = `${p.def}:${visual}:${b.x},${b.z},${b.rot}:${Object.entries(piles)
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([g, l]) => `${g}${l}`)
      .join(',')}`;
    if (key === siteKey) return;
    siteKey = key;
    site = drop(site);
    const ground = constructionGeometry({
      kit: artKitId(def.art),
      size: def.size,
      stage: visual,
      delivered: piles,
      seed: (b.id % 12) + 1,
    });
    // The village's pennant, at the site's back left corner.
    const flag = projectPennantGeometry(0.1, 0.1);
    const merged = mergeFlat([ground, flag]);
    ground.dispose();
    flag.dispose();
    site = put(merged, b);
    c.invalidate();
  }

  function syncFire(): void {
    const c = ctx!;
    const m = c.mirror;
    const done = m.projectsDone.value.find((d) => d.def === BEACON);
    const b = done ? m.buildings.get(done.siteId) : undefined;
    const t = m.threat.value;
    const burning =
      !!b && b.stage === 'built' && (m.festival.value?.live === true || (!!t?.band && !!t.side));
    const key = burning ? `${b.id}:${b.x},${b.z},${b.rot}` : '';
    if (key === fireKey) return;
    fireKey = key;
    fire = drop(fire);
    if (burning) fire = put(beaconFlameGeometry((b.id % 12) + 1), b);
    c.invalidate();
  }

  return {
    id: 'projects',
    init(c) {
      ctx = c;
      syncSite();
      syncFire();
    },
    update() {
      if (!ctx) return;
      syncSite();
      syncFire();
    },
    dispose() {
      site = drop(site);
      fire = drop(fire);
      ctx = null;
    },
  };
}
