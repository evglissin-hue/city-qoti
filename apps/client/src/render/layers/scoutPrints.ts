import { MAP_SIZE } from '@qoti/sim';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import type { Mirror } from '../../state/mirror';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** Prints a tile: a left and a right foot, staggered along the way he walked. */
const STEPS = [0.2, 0.7];

/**
 * P12C: the triangles of the scout's footprints along his way (tile indexes, z * MAP_SIZE + x): small
 * paired ovals, long along each step, sitting just above the ground. Pure, for the test.
 */
export function scoutPrintTriangles(
  path: readonly number[],
  y: (x: number, z: number) => number,
  water: (x: number, z: number) => boolean = () => false,
): number[] {
  const pos: number[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    const ax = (a % MAP_SIZE) + 0.5;
    const az = Math.floor(a / MAP_SIZE) + 0.5;
    const dx = (b % MAP_SIZE) + 0.5 - ax;
    const dz = Math.floor(b / MAP_SIZE) + 0.5 - az;
    // Across the step, for the left and right foot.
    const cx = -dz;
    const cz = dx;
    for (let k = 0; k < STEPS.length; k++) {
      const lr = k === 0 ? -1 : 1;
      const x = ax + dx * STEPS[k]! + cx * 0.09 * lr;
      const z = az + dz * STEPS[k]! + cz * 0.09 * lr;
      if (water(Math.floor(x), Math.floor(z))) continue;
      const h = y(x, z) + 0.035;
      const ux = dx * 0.07;
      const uz = dz * 0.07;
      const vx = cx * 0.045;
      const vz = cz * 0.045;
      pos.push(x - ux - vx, h, z - uz - vz, x + ux - vx, h, z + uz - vz, x + ux + vx, h, z + uz + vz);
      pos.push(x - ux - vx, h, z - uz - vz, x + ux + vx, h, z + uz + vz, x - ux + vx, h, z - uz + vz);
    }
  }
  return pos;
}

/**
 * P12C: the unseen scout's footprints (ThreatView.scoutPath), from the raid's side to the store he
 * looked over, until the raid comes. Drawn as the telegraph's tracks are, a shade darker, and above
 * the overlays' washes so they read on the Threat overlay too.
 */
export function scoutPrintsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let key = '';
  let mesh: Mesh | null = null;
  const mat = new MeshBasicMaterial({
    color: 0x3a3d45,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: DoubleSide,
  });

  function clear(): void {
    if (!mesh) return;
    ctx?.scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  }

  function rebuild(): void {
    if (!ctx) return;
    const mirror: Mirror = ctx.mirror;
    const path = mirror.threat.value?.scoutPath ?? [];
    const k = path.join(',');
    if (k === key) return;
    key = k;
    clear();
    if (path.length > 1) {
      const pos = scoutPrintTriangles(
        path,
        (x, z) => groundY(mirror, x, z),
        (x, z) => mirror.water(x, z) > 0,
      );
      if (pos.length) {
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(pos, 3));
        g.computeBoundingSphere();
        mesh = new Mesh(g, mat);
        mesh.castShadow = false;
        // Flat prints on the ground cast nothing: opt out of the renderer's casting override too.
        mesh.userData.qotiShadows = false;
        // Above the overlays' washes (4 to 7), below their counts (9).
        mesh.renderOrder = 8;
        ctx.scene.add(mesh);
      }
    }
    ctx.invalidate();
  }

  return {
    id: 'scout-prints',
    init(c) {
      ctx = c;
      rebuild();
    },
    update(change) {
      if (change.full || change.seasons) rebuild();
    },
    dispose() {
      clear();
      mat.dispose();
    },
  };
}
