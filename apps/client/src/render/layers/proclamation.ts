import { beam, FESTIVAL_COLORS, mergeFlat, seeded, ShapeBuilder, SURFACE, type V3 } from '@qoti/art';
import { Mesh, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { proclamationAt, type ProclamationPlan } from '../proclamation';
import type { MomentReads } from '../moments';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P7B: the proclamation's bunting (render/proclamation.ts plans it from the shared Mirror): strings
 * of flags on poles across the streets that meet the town hall, from the claim to the end of the
 * next day. Static: it looks once a second (as the moments layer does) and rebuilds, dropping the
 * still frame, only when the bunting goes up or comes down.
 */
const POLE = 0.95;
const POLE_HEX = 0x8a6a48;
/** How far a flag hangs below the string: bigger than a festival's, so the street reads from afar. */
const FLAG = 0.15;

/** A sagging string of festival flags from a to b, a flag every quarter tile, both faces. */
export function flagRun(s: ShapeBuilder, a: V3, b: V3, rnd: () => number, sag = 0.14): void {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 4));
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  s.surface(SURFACE.plain);
  for (let i = 0; i < n; i++) beam(s, pts[i]!, pts[i + 1]!, 0.006, 0xf4ecdd);
  s.surface(SURFACE.flags);
  const off = Math.floor(rnd() * FESTIVAL_COLORS.length);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const dx = q[0] - p[0];
    const dz = q[2] - p[2];
    const m: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - FLAG, (p[2] + q[2]) / 2];
    const pa: V3 = [p[0] + dx * 0.08, p[1], p[2] + dz * 0.08];
    const qa: V3 = [q[0] - dx * 0.08, q[1], q[2] - dz * 0.08];
    const hex = FESTIVAL_COLORS[(off + i) % FESTIVAL_COLORS.length]!;
    s.tri(pa, qa, m, hex, [-dz, 0, dx]);
    s.tri(pa, qa, m, hex, [dz, 0, -dx]);
  }
  s.surface(SURFACE.plain);
}

export function buildBunting(m: Mirror, p: ProclamationPlan): BufferGeometry {
  const s = new ShapeBuilder();
  const rnd = seeded(p.entry * 7919 + p.claim);
  const poles = new Set<string>();
  const pole = (x: number, z: number, y: number): void => {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`;
    if (poles.has(k)) return;
    poles.add(k);
    s.box(x - 0.022, y - 0.05, z - 0.022, x + 0.022, y + POLE + 0.03, z + 0.022, POLE_HEX);
    s.box(x - 0.035, y + POLE + 0.03, z - 0.035, x + 0.035, y + POLE + 0.07, z + 0.035, 0xe0b84a);
  };
  for (const [[ax, az], [bx, bz]] of p.spans) {
    const ya = groundY(m, ax, az);
    const yb = groundY(m, bx, bz);
    pole(ax, az, ya);
    pole(bx, bz, yb);
    flagRun(s, [ax, ya + POLE, az], [bx, yb + POLE, bz], rnd);
  }
  return s.build();
}

export function proclamationLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';
  let timer = 0;

  function refresh(force = false): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const tick = m.tick.value;
    const p = proclamationAt(
      m as unknown as MomentReads,
      tick,
      m.revision.value * 100003 + m.hamletRevision.value,
    );
    const up = p && p.spans.length > 0 && tick >= p.claim && tick < p.buntingTo ? p : null;
    const k = up ? up.key : '';
    if (k === key && !force) return;
    key = k;
    if (mesh) {
      ctx.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    if (up) {
      const g = buildBunting(m, up);
      const merged = mergeFlat([g]);
      g.dispose();
      mesh = new Mesh(merged, ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
    ctx.invalidate();
  }

  return {
    id: 'proclamation',
    init(c) {
      ctx = c;
      refresh(true);
    },
    update(change) {
      if (change.full || change.rects.has('height') || change.rects.has('road')) refresh(true);
      else if (change.rankUp || change.buildings) refresh();
    },
    frame(dt) {
      // The bunting comes and goes with the clock: look once a second.
      timer -= dt;
      if (!ctx || timer > 0) return false;
      timer = 1;
      refresh();
      return false;
    },
    dispose() {
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    },
  };
}
