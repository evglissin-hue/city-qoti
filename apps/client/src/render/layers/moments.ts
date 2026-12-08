import {
  babyBunting,
  cradle,
  footprints,
  lanternPost,
  mergeFlat,
  momentLanterns,
  MOMENT_LANTERNS,
  petals,
  pram,
  seeded,
  ShapeBuilder,
  snowman,
  supperTable,
  weddingArch,
} from '@qoti/art';
import { TICKS_PER_HOUR } from '@qoti/sim';
import { Mesh, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import type { LightDisc } from '../lightMap';
import { momentSpots, momentsAt, tickAt, dayOf, type MomentPlan, type MomentReads } from '../moments';
import { registerSoundSpots } from '../soundSpots';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P5G: the moments' props (render/moments.ts plans them from the shared Mirror): a flower arch and
 * petals at the hall's door the day of a wedding, pastel bunting along a new baby's house and a
 * cradle or a pram by the door on fine days, the harvest supper's long tables under lantern strings,
 * and snowmen with footprints round them from the first snow morning. Static: it looks once a
 * second (as the festival layer does) and rebuilds, dropping the still frame, only when what shows
 * changes.
 */
const BUNTING_Y = 0.42;

/** Which props show at `tick` (the layer's rebuild key and the build's guide). */
export function propsAt(plans: readonly MomentPlan[], tick: number): string[] {
  const out: string[] = [];
  for (const p of plans) {
    if (p.kind === 'wedding') {
      if (tick >= p.from && tick < p.dressedTo) out.push(p.key);
    } else if (p.kind === 'baby') {
      if (tick < p.from || tick >= p.to) continue;
      out.push(p.key);
      // The cradle is out by day (09:00 to 17:00) while the bunting is up, in fine weather.
      const hour = ((tick - tickAt(dayOf(tick), 0)) / TICKS_PER_HOUR) % 24;
      if (p.cradle && tick >= p.cradleFrom && tick < p.cradleTo && hour >= 9 && hour < 17)
        out.push(`${p.key}:cradle`);
    } else if (p.kind === 'supper') {
      if (tick >= p.from && tick < p.to) out.push(p.key);
    } else if (tick >= p.from && tick < p.standTo && p.snowmen.length) out.push(p.key);
  }
  return out;
}

function place(
  m: Mirror,
  g: BufferGeometry,
  x: number,
  z: number,
  yaw: number,
  parts: BufferGeometry[],
): void {
  if (yaw) g.rotateY(yaw);
  g.translate(x, groundY(m, x, z), z);
  parts.push(g);
}

function build(
  m: Mirror,
  plans: readonly MomentPlan[],
  shown: ReadonlySet<string>,
  parts: BufferGeometry[],
  discs: LightDisc[],
): void {
  for (const p of plans) {
    if (!shown.has(p.key)) continue;
    const rnd = seeded(p.key.length * 131 + Math.round(p.from));
    if (p.kind === 'wedding') {
      // The arch just out from the hall's door, across the way in, and petals on the step.
      const yaw = p.door.dx !== 0 ? Math.PI / 2 : 0;
      const ax = p.door.x + p.door.dx * 0.62;
      const az = p.door.z + p.door.dz * 0.62;
      const a = new ShapeBuilder();
      weddingArch(a, rnd);
      place(m, a.build(), ax, az, yaw, parts);
      // Petals left lying from the step out into the street: a soft pink drift that carries the day.
      const s = new ShapeBuilder();
      const across = p.door.dx !== 0;
      petals(s, across ? 1.5 : 1.9, across ? 1.9 : 1.5, 420, rnd, 0.026);
      place(m, s.build(), p.door.x + p.door.dx * 1.15, p.door.z + p.door.dz * 1.15, 0, parts);
    } else if (p.kind === 'baby') {
      // Pastel bunting round the front and sides of the house, a colored band that reads from the street.
      const s = new ShapeBuilder();
      const y = Math.max(...p.run.map(([x, z]) => groundY(m, x, z))) + BUNTING_Y;
      for (let i = 0; i + 1 < p.run.length; i++) {
        const [ax, az] = p.run[i]!;
        const [bx, bz] = p.run[i + 1]!;
        babyBunting(s, [ax, y, az], [bx, y, bz], rnd);
      }
      // A second, higher string across the front in two swags.
      const [fa, fb] = [p.run[1]!, p.run[2]!];
      const mid: [number, number] = [(fa[0] + fb[0]) / 2, (fa[1] + fb[1]) / 2];
      babyBunting(s, [fa[0], y + 0.3, fa[1]], [mid[0], y + 0.3, mid[1]], rnd, 0.09);
      babyBunting(s, [mid[0], y + 0.3, mid[1]], [fb[0], y + 0.3, fb[1]], rnd, 0.09);
      parts.push(s.build());
      if (p.cradle && shown.has(`${p.key}:cradle`)) {
        const c = new ShapeBuilder();
        (p.pram ? pram : cradle)(c, rnd);
        // The kit runs along x; turn it to lie along the wall.
        place(m, c.build(), p.cradle.x, p.cradle.z, p.door.dx !== 0 ? Math.PI / 2 : 0, parts);
      }
    } else if (p.kind === 'supper') {
      for (const [i, t] of p.tables.entries()) {
        const s = new ShapeBuilder();
        supperTable(s, t.len, rnd);
        place(m, s.build(), t.x, t.z, 0, parts);
        // A post at each end and a string of lanterns between, over the table.
        const h = 0.62;
        const ends: [number, number][] = [
          [t.x - t.len / 2 - 0.1, t.z],
          [t.x + t.len / 2 + 0.1, t.z],
        ];
        for (const [x, z] of ends) {
          const ps = new ShapeBuilder();
          lanternPost(ps, h);
          place(m, ps.build(), x, z, 0, parts);
        }
        const ls = new ShapeBuilder();
        const lights = momentLanterns(
          ls,
          [ends[0]![0], groundY(m, ends[0]![0], ends[0]![1]) + h, ends[0]![1]],
          [ends[1]![0], groundY(m, ends[1]![0], ends[1]![1]) + h, ends[1]![1]],
          i,
          0.1,
        );
        parts.push(ls.build());
        lights.forEach((l, k) => {
          if (k % 2 === 0)
            discs.push({
              x: l[0],
              z: l[2],
              radius: 1.7,
              color: MOMENT_LANTERNS[k % MOMENT_LANTERNS.length]!,
              intensity: 0.5,
            });
        });
      }
    } else {
      for (const sm of p.snowmen) {
        const r = seeded(sm.seed);
        const s = new ShapeBuilder();
        snowman(s, r);
        footprints(s, 0.3, 26, r);
        // A grown-up's height, so it reads from across the village.
        const g = s.build();
        g.scale(1.3, 1.3, 1.3);
        place(m, g, sm.x, sm.z, r() * Math.PI * 2, parts);
      }
    }
  }
}

export function momentsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let key = '';
  let timer = 0;
  let unspot: (() => void) | null = null;

  function plansNow(): MomentPlan[] {
    const m = ctx!.mirror;
    return momentsAt(
      m as unknown as MomentReads,
      m.tick.value,
      m.revision.value * 100003 + m.hamletRevision.value,
    );
  }

  function refresh(force = false): void {
    if (!ctx) return;
    const m = ctx.mirror;
    const plans = plansNow();
    const shown = propsAt(plans, m.tick.value);
    const k = shown.join(';');
    if (k === key && !force) return;
    key = k;
    if (mesh) {
      ctx.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    const parts: BufferGeometry[] = [];
    const discs: LightDisc[] = [];
    build(m, plans, new Set(shown), parts, discs);
    if (parts.length) {
      const g = mergeFlat(parts);
      for (const p of parts) p.dispose();
      mesh = new Mesh(g, ctx.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      ctx.scene.add(mesh);
    }
    ctx.env?.lightWriter.set('moments', discs);
    ctx.invalidate();
  }

  return {
    id: 'moments',
    init(c) {
      ctx = c;
      refresh(true);
      // P7D: the moments' music and sounds, from the same plans.
      unspot = registerSoundSpots('moments', () =>
        ctx ? momentSpots(plansNow(), ctx.mirror.tick.value) : [],
      );
    },
    update(change) {
      if (change.full || change.rects.has('height')) refresh(true);
      else if (change.buildings || change.residents || change.life.length || change.seasons) refresh();
    },
    frame(dt) {
      // Moments start and end with the clock: look once a second.
      timer -= dt;
      if (!ctx || timer > 0) return false;
      timer = 1;
      refresh();
      return false;
    },
    dispose() {
      unspot?.();
      unspot = null;
      ctx?.env?.lightWriter.clear('moments');
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
      }
    },
  };
}
