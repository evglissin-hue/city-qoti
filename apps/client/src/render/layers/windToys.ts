import { artKitId, clockHandArt, kitById, KITE_COLORS, kiteArt, moduleAnchors, vaneArt } from '@qoti/art';
import { TICKS_PER_HOUR } from '@qoti/sim';
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Euler,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { hash2 } from '../coords';
import { drawDef } from '../defs';
import { doingsState } from '../doingPoses';
import { applyFrost, FROST } from '../frost';
import { buildingKitOptions, buildingMatrix, standLevel } from '../kitGeometry';
import { kiteAt, kiteFlyer, KITES_PER_GROUP, kiteWind } from '../kites';
import { FramePool } from '../pool';
import { shownTime } from '../shownTime';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/**
 * P7E the things the wind and the hour turn. Weathervanes (a kit's `vanes` anchor: the town hall's,
 * the mill's) swing into the one wind with a little lag and a wobble in the gusts, all in one
 * instanced draw. The town hall's clock (a kit's `clocks` anchor) keeps the game's time with two
 * hands, one more draw. And the kites of the children's kite game (render/kites.ts) ride downwind of
 * their flyers on sagging lines. The windmill's sails are the effects layer's, which turns them by
 * the same wind. Nothing here is game state: the wind is the env's, the hour the Mirror's.
 */

/** A kite line's segments. */
const LINE_SEGS = 8;
const MAX_KITES = 12;

interface Vane {
  x: number;
  y: number;
  z: number;
  seed: number;
  angle: number;
}

interface Clock {
  center: Vector3;
  face: Quaternion;
  radius: number;
}

/** Debug and tests: what the layer drew on its last frame, and where the first kite flies. */
export const windToysShown = { vanes: 0, clocks: 0, kites: 0, kite: null as [number, number, number] | null };

export function windToysLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let vanes: Vane[] = [];
  let clocks: Clock[] = [];
  let dirty = true;
  let vanePool: FramePool | null = null;
  let handPool: FramePool | null = null;
  const kitePools = new Map<number, FramePool>();
  let lines: LineSegments | null = null;
  let linePos: BufferAttribute | null = null;
  let lastKey = '';
  let lastKites = 0;
  const m = new Matrix4();
  const q = new Quaternion();
  const q2 = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const sc = new Vector3(1, 1, 1);
  const zAxis = new Vector3(0, 0, 1);
  const yAxis = new Vector3(0, 1, 0);

  function collect(): void {
    if (!ctx) return;
    vanes = [];
    clocks = [];
    const place = new Matrix4();
    const basis = new Matrix4();
    for (const b of ctx.mirror.buildings.values()) {
      if (b.stage !== 'built') continue;
      const def = drawDef(b.def);
      const kit = def ? kitById.get(artKitId(def.art)) : undefined;
      if (!kit?.anchors) continue;
      const opts = buildingKitOptions(b);
      const a = moduleAnchors(kit.anchors(opts) || {}, opts);
      if (!a.vanes?.length && !a.clocks?.length) continue;
      buildingMatrix(b.def, b.x, b.z, b.rot, standLevel(ctx.mirror, b.def, b.x, b.z, b.rot), place);
      for (const [x, y, z] of a.vanes ?? []) {
        const v = new Vector3(x, y, z).applyMatrix4(place);
        vanes.push({ x: v.x, y: v.y, z: v.z, seed: hash2(b.id, vanes.length, 733), angle: NaN });
      }
      for (const c of a.clocks ?? []) {
        const n = new Vector3(...c.normal).transformDirection(place);
        const right = new Vector3().crossVectors(yAxis, n).normalize();
        basis.makeBasis(right, yAxis, n);
        clocks.push({
          center: new Vector3(...c.center).applyMatrix4(place),
          face: new Quaternion().setFromRotationMatrix(basis),
          radius: c.radius,
        });
      }
    }
  }

  function drawVanes(dt: number, motion: boolean): boolean {
    if (!ctx?.env || !vanePool) return false;
    const env = ctx.env;
    const wind = env.windDir.value;
    const gust = env.windGust.value;
    // The cock's head (+x) points into the wind.
    const to = Math.atan2(wind.y, -wind.x);
    const t = env.time.value;
    let moved = false;
    vanePool.begin();
    for (const v of vanes) {
      if (Number.isNaN(v.angle) || !motion) {
        moved ||= v.angle !== to;
        v.angle = to;
      } else {
        // It swings round after the wind with a little lag, quicker in a blow, and never quite rests.
        const want = to + Math.sin(t * (1.3 + v.seed) + v.seed * 40) * 0.22 * gust;
        const d = Math.atan2(Math.sin(want - v.angle), Math.cos(want - v.angle));
        const step = d * Math.min(1, dt * (0.5 + 2.2 * gust) * (0.7 + 0.6 * v.seed));
        if (Math.abs(step) > 2e-4) moved = true;
        v.angle += step;
      }
      q.setFromAxisAngle(yAxis, v.angle);
      p.set(v.x, v.y, v.z);
      vanePool.push(m.compose(p, q, sc.set(1, 1, 1)));
    }
    vanePool.finish();
    return moved;
  }

  function drawClocks(motion: boolean): boolean {
    if (!ctx?.env || !handPool) return false;
    const tick = ctx.mirror.tick.value;
    let hour = shownTime(tick, ctx.env.shown).hour;
    // Without ambient motion (Low) the hands step five minutes at a time.
    if (!motion) hour = Math.floor(hour * 12) / 12;
    const key = `${Math.round(hour * TICKS_PER_HOUR)}|${clocks.length}`;
    const moved = key !== lastKey;
    lastKey = key;
    handPool.begin();
    for (const c of clocks) {
      for (const big of [false, true]) {
        const turn = big ? hour - Math.floor(hour) : (hour % 12) / 12;
        q2.setFromAxisAngle(zAxis, -turn * Math.PI * 2);
        q.copy(c.face).multiply(q2);
        p.set(0, 0, big ? 0.006 : 0.001)
          .applyQuaternion(c.face)
          .add(c.center);
        // P9A: broad enough to read from a street's height (they were a sixth of a hair): the hour
        // hand shorter and broader, the minute hand reaching the ticks. The geometry is 0.1 wide and
        // 0.05 deep, so z 0.1 leaves a 0.005 slab standing just proud of the dial.
        sc.set(c.radius * (big ? 0.8 : 1.2), c.radius * (big ? 0.72 : 0.5), 0.1);
        handPool.push(m.compose(p, q, sc));
      }
    }
    handPool.finish();
    return moved;
  }

  function kitePool(color: number): FramePool {
    let pool = kitePools.get(color);
    if (!pool) {
      pool = new FramePool(ctx!.scene, kiteArt(color), ctx!.material, 4);
      kitePools.set(color, pool);
    }
    return pool;
  }

  function drawKites(): boolean {
    if (!ctx?.env) return false;
    const env = ctx.env;
    kiteWind.x = env.windDir.value.x;
    kiteWind.z = env.windDir.value.y;
    kiteWind.gust = env.windGust.value;
    for (const pool of kitePools.values()) pool.begin();
    let n = 0;
    windToysShown.kite = null;
    const t = env.time.value;
    for (const g of doingsState().games.values()) {
      if (g.game !== 'kite' || g.index >= KITES_PER_GROUP || n >= MAX_KITES) continue;
      const f = kiteFlyer(g);
      // The hands, held out in front of the chest.
      const hx = f.x + kiteWind.x * 0.1;
      const hz = f.z + kiteWind.z * 0.1;
      const hy = groundY(ctx.mirror, f.x, f.z) + 0.24;
      const k = kiteAt(g.key, g.index, hx, hz, t);
      const kx = hx + kiteWind.x * k.out - kiteWind.z * k.side;
      const kz = hz + kiteWind.z * k.out + kiteWind.x * k.side;
      const ky = hy + k.up;
      // The kite's face looks back up the line and down at its flyer; it rocks as it swings.
      const heading = Math.atan2(hx - kx, hz - kz);
      e.set(-0.55 - 0.25 * (1 - k.taut), heading, Math.sin(t * 0.55 + g.key) * 0.3);
      q.setFromEuler(e);
      p.set(kx, ky, kz);
      kitePool(KITE_COLORS[(g.key + g.index * 2) % KITE_COLORS.length]!).push(
        m.compose(p, q, sc.set(1.45, 1.45, 1.45)),
      );
      // The line: from the hands to the bridle, sagging more the slacker it is.
      if (linePos) {
        const sag = 0.1 + 0.5 * (1 - k.taut);
        const a = linePos.array as Float32Array;
        for (let i = 0; i < LINE_SEGS; i++) {
          for (let end = 0; end < 2; end++) {
            const u = (i + end) / LINE_SEGS;
            const o = (n * LINE_SEGS * 2 + i * 2 + end) * 3;
            a[o] = hx + (kx - hx) * u;
            a[o + 1] = hy + (ky - hy) * u - Math.sin(u * Math.PI) * sag * (1 - u * 0.4);
            a[o + 2] = hz + (kz - hz) * u;
          }
        }
      }
      if (!windToysShown.kite) windToysShown.kite = [kx, kz, ky];
      n++;
    }
    for (const pool of kitePools.values()) pool.finish();
    if (lines && linePos) {
      lines.geometry.setDrawRange(0, n * LINE_SEGS * 2);
      lines.visible = n > 0;
      if (n > 0) linePos.needsUpdate = true;
    }
    windToysShown.kites = n;
    const changed = n > 0 || lastKites > 0;
    lastKites = n;
    return changed;
  }

  return {
    id: 'windToys',
    motion: 'moving',
    init(c) {
      ctx = c;
      vanePool = new FramePool(c.scene, vaneArt(), c.material, 4);
      handPool = new FramePool(c.scene, clockHandArt(), c.material, 4);
      const g = new BufferGeometry();
      linePos = new BufferAttribute(new Float32Array(MAX_KITES * LINE_SEGS * 2 * 3), 3);
      linePos.setUsage(DynamicDrawUsage);
      g.setAttribute('position', linePos);
      g.setDrawRange(0, 0);
      lines = new LineSegments(
        g,
        new LineBasicMaterial({ color: 0xe9e2d0, transparent: true, opacity: 0.8 }),
      );
      lines.frustumCulled = false;
      lines.visible = false;
      c.scene.add(lines);
      dirty = true;
    },
    update(change) {
      if (change.full || change.buildings || change.rects.has('height')) dirty = true;
    },
    frame(dt) {
      if (!ctx?.env) return false;
      if (dirty) {
        collect();
        dirty = false;
        lastKey = '';
      }
      const motion = ctx.env.motion;
      // P7E: the frost follows the shown hour and weather (render/frost.ts); a step redraws the still picture.
      if (applyFrost(ctx.env, ctx.mirror.weather.value?.today)) ctx.invalidate();
      FROST.value.w = ctx.env.staticTime.value;
      const a = drawVanes(dt, motion);
      const b = drawClocks(motion);
      const k = drawKites();
      windToysShown.vanes = vanes.length;
      windToysShown.clocks = clocks.length;
      return a || b || k;
    },
    dispose() {
      vanePool?.dispose();
      handPool?.dispose();
      for (const pool of kitePools.values()) pool.dispose();
      kitePools.clear();
      if (lines) {
        ctx?.scene.remove(lines);
        lines.geometry.dispose();
        (lines.material as LineBasicMaterial).dispose();
      }
    },
  };
}
