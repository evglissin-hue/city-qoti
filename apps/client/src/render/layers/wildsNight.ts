import type { WildPower } from '@qoti/sim';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { audio } from '../../audio/api';
import { momentTick } from '../momentPoses';
import { WATER_Y } from '../river';
import { groundY } from '../surface';
import { inItsHour, NIGHT_CORNERS, NightAir, type Facing } from '../wildsNight';
import type { LayerContext, RenderLayer } from './types';

/**
 * The hours the river, the wood and the hill take their turns in (`wildsNight.ts`): mist and small lights
 * over the ground each has marked, once a year. A moving layer with one mesh, made for the first of them; the
 * rest of the year it is not there, and asks for no frame.
 */
export function wildsNightLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let air: NightAir | null = null;
  let lastTick = -1;
  let heard = -1;
  const right = new Vector3();
  const up = new Vector3();
  const mat = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });

  function make(): Mesh {
    const { mirror, scene } = ctx!;
    const g = new BufferGeometry();
    const pos = new BufferAttribute(new Float32Array(NIGHT_CORNERS * 3), 3).setUsage(DynamicDrawUsage);
    const col = new BufferAttribute(new Float32Array(NIGHT_CORNERS * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('position', pos);
    g.setAttribute('color', col);
    const made = new Mesh(g, mat);
    made.frustumCulled = false;
    made.castShadow = false;
    made.userData.qotiShadows = false;
    made.renderOrder = 6;
    scene.add(made);
    air = new NightAir(pos.array as Float32Array, col.array as Float32Array, (x, z) => {
      const y = groundY(mirror, x, z);
      return mirror.water(Math.floor(x), Math.floor(z)) ? Math.max(y, WATER_Y) : y;
    });
    return made;
  }

  /** The hour's own sound, once, as it is done. */
  function hear(k: number, u: number, tile: number, power: WildPower): void {
    // (It has been getting ready a while by the time it can be seen to have done it.)
    if (u < -0.16 || heard === tile * 4 + k) return;
    heard = tile * 4 + k;
    if (u > 0.3) return;
    const size = ctx!.mirror.size;
    audio().cueAt?.(`turn-${power}`, tile % size, Math.floor(tile / size));
  }

  return {
    id: 'wilds-night',
    motion: 'moving',
    glowing: () => !!mesh?.visible,
    init(c) {
      ctx = c;
    },
    update() {},
    frame() {
      if (!ctx) return false;
      const { mirror, camera, env } = ctx;
      const moves = mirror.wilds.peek()?.moves ?? [];
      const known = mirror.tick.peek();
      const smooth = momentTick();
      const tick = Math.abs(smooth - known) < 20 ? smooth : known;
      const now = moves.length > 0 ? inItsHour(moves, tick) : null;
      if (!now) {
        const was = !!mesh?.visible;
        if (mesh) mesh.visible = false;
        return was;
      }
      mesh ??= make();
      const move = moves[now.k]!;
      hear(now.k, now.u, move.tile, move.power);
      if (mesh.visible && tick === lastTick) return false;
      lastTick = tick;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const face: Facing = { right: [right.x, right.y, right.z], up: [up.x, up.y, up.z] };
      air!.hour(move, now.u, tick, face, env?.motion === false);
      mesh.geometry.setDrawRange(0, air!.n);
      mesh.geometry.getAttribute('position').needsUpdate = true;
      mesh.geometry.getAttribute('color').needsUpdate = true;
      mesh.visible = true;
      return true;
    },
    dispose() {
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
      }
      mesh = null;
      mat.dispose();
    },
  };
}
