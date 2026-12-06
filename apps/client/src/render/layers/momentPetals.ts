import { MAP_SIZE } from '@qoti/sim';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { MomentReads, WeddingPlan } from '../moments';
import { momentsAt } from '../moments';
import { coupleAt, momentTick } from '../momentPoses';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P5G: petals in the air round a wedding couple (`render/moments.ts`): a soft drift of pink and
 * white petals falling about them as they walk, and at the hall's door a toss from the friends that
 * showers over them. One instanced mesh, a moving layer while a walk is on; hidden, and asking for no
 * frame, the rest of the time (the still frame holds at rest).
 */
const COUNT = 72;
const PETAL_COLORS = [0xf7f1e6, 0xf2b8c6, 0xffffff, 0xe98fa6, 0xf6d36b];

/** A small petal: a diamond, both faces drawn by the material. */
function petalGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const k = 0.024;
  g.setAttribute(
    'position',
    new Float32BufferAttribute([k, 0, 0, 0, 0, k * 0.6, -k, 0, 0, k, 0, 0, -k, 0, 0, 0, 0, -k * 0.6], 3),
  );
  g.setAttribute(
    'normal',
    new Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  return g;
}

/** A stable number in [0, 1) for petal `i` and a salt. */
function h(i: number, salt: number): number {
  let x = Math.imul(i + 1, 374761393) ^ Math.imul(salt + 7, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function momentPetalsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: InstancedMesh | null = null;
  let shown = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3(1, 1, 1);
  const axis = new Vector3();

  function live(): { plan: WeddingPlan; at: { x: number; z: number; pause: boolean } } | null {
    const mirror = ctx!.mirror;
    const plans = momentsAt(
      mirror as unknown as MomentReads,
      mirror.tick.value,
      mirror.revision.value * 100003 + mirror.hamletRevision.value,
    );
    const t = momentTick();
    for (const plan of plans) {
      if (plan.kind !== 'wedding' || t < plan.from || t >= plan.to) continue;
      const at = coupleAt(plan, t);
      if (at) return { plan, at };
    }
    return null;
  }

  return {
    id: 'moment-petals',
    motion: 'moving',
    init(c) {
      ctx = c;
      const material = new MeshLambertMaterial({ side: DoubleSide });
      mesh = new InstancedMesh(petalGeometry(), material, COUNT);
      mesh.frustumCulled = false;
      mesh.visible = false;
      const color = new Color();
      for (let i = 0; i < COUNT; i++)
        mesh.setColorAt(i, color.setHex(PETAL_COLORS[i % PETAL_COLORS.length]!));
      c.scene.add(mesh);
    },
    update() {},
    frame() {
      if (!ctx || !mesh) return false;
      const w = live();
      if (!w) {
        if (!shown) return false;
        shown = false;
        mesh.visible = false;
        return true;
      }
      shown = true;
      mesh.visible = true;
      const now = performance.now() / 1000;
      const { x, z, pause } = w.at;
      const ground = groundY(ctx.mirror, Math.min(MAP_SIZE - 1, x), Math.min(MAP_SIZE - 1, z));
      for (let i = 0; i < COUNT; i++) {
        // Each petal falls on its own slow loop: from above their heads, drifting and turning.
        const period = 2.6 + h(i, 1) * 1.8;
        const u = (now / period + h(i, 2)) % 1;
        const a = h(i, 3) * Math.PI * 2 + u * 1.2;
        let r = 0.12 + h(i, 4) * (pause ? 0.4 : 0.5);
        let y = 0.85 - u * 0.85;
        if (pause && i % 3 === 0) {
          // A toss: up from the friends' hands in an arc, then down over the couple.
          r = (1 - u) * 0.75;
          y = 0.32 + Math.sin(Math.PI * Math.min(1, u * 1.4)) * 0.45 * (1 - u * 0.5);
        }
        const flutter = Math.sin(now * 3.1 + i) * 0.035;
        p.set(x + Math.sin(a) * r + flutter, ground + Math.max(0.01, y), z + Math.cos(a) * r - flutter * 0.6);
        axis.set(h(i, 5) - 0.5, 0.4, h(i, 6) - 0.5).normalize();
        q.setFromAxisAngle(axis, now * (1.5 + h(i, 7) * 2) + i);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return true;
    },
    dispose() {
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as MeshLambertMaterial).dispose();
      }
    },
  };
}
