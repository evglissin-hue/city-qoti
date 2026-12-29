import { ShapeBuilder } from '@qoti/art';
import { Mesh } from 'three';
import { installBell } from '../../audio/bells';
import type { LightDisc } from '../lightMap';
import { bendable } from '../pool';
import { registerSoundSpots } from '../soundSpots';
import { groundY } from '../surface';
import {
  nightAt,
  ticksOut,
  watchAt,
  watchManner,
  watchOut,
  watchRound,
  watchSpots,
  type Round,
  type WatchReads,
} from '../watchman';
import type { Spot } from '../moments';
import type { LayerContext, RenderLayer } from './types';

/**
 * The night watchman (render/watchman.ts plans him) and the town hall's bell (audio/bells.ts),
 * whose spot this layer publishes. In a Village from 22:00 to 04:00 he walks his round with a lantern
 * and calls the hour. His place follows the game tick, so he stands still when the game is paused
 * and both seats see him at the same spot.
 */
const COAT = 0x56607a;
const CAPE = 0x3d4556;
const HAT = 0x3a3028;
const FACE = 0xc9a483;
const STAFF = 0x6b4a2e;
const LANTERN = 0xf2c36b;
/** The lantern's pool of light on the ground. */
const LIGHT: Omit<LightDisc, 'x' | 'z'> = { radius: 2.2, color: 0xffc879, intensity: 0.9 };
/** And of the bigger one, in a town that likes to see him coming. */
const BIG_LIGHT: Omit<LightDisc, 'x' | 'z'> = { radius: 3.8, color: 0xffd08a, intensity: 1.25 };

function figure(big = false): ShapeBuilder {
  const s = new ShapeBuilder();
  // Coat to the boots, a short cape over the shoulders, a round head under a wide hat.
  s.cylinder(0, 0, 0.075, 0.055, 0, 0.21, COAT, 8);
  s.cylinder(0, 0, 0.08, 0.05, 0.17, 0.24, CAPE, 8);
  s.blob(0, 0.275, 0, 0.042, 0.045, 0.042, FACE, 1);
  s.cylinder(0, 0, 0.085, 0.085, 0.3, 0.31, HAT, 10);
  s.cylinder(0, 0, 0.045, 0.04, 0.31, 0.36, HAT, 8);
  // A staff in his left hand, the lantern held out in his right.
  s.cylinder(-0.09, 0.03, 0.009, 0.009, 0, 0.38, STAFF, 5);
  s.box(0.06, 0.15, 0.02, 0.085, 0.17, 0.05, COAT);
  s.box(0.085, 0.165, 0.03, 0.105, 0.18, 0.12, 0x2b2b2b);
  if (big) s.cylinder(0.105, 0.115, 0.062, 0.014, 0.15, 0.19, 0x2b2b2b, 8);
  s.glow(2);
  if (big) s.cylinder(0.105, 0.115, 0.046, 0.058, 0.05, 0.15, LANTERN, 8);
  else s.blob(0.095, 0.125, 0.1, 0.028, 0.036, 0.028, LANTERN, 1);
  s.glow(0);
  return s;
}

export function watchmanLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let mesh: Mesh | null = null;
  let round: Round | null = null;
  let roundKey = '';
  let at: Spot | null = null;
  let lit: { x: number; z: number } | null = null;
  let lastTick = -1;
  let big = false;
  const offs: (() => void)[] = [];

  const reads = (): WatchReads => ctx!.mirror as unknown as WatchReads;

  function roundFor(night: number): Round | null {
    const m = ctx!.mirror;
    const key = `${night}:${m.revision.value}`;
    if (key !== roundKey) {
      roundKey = key;
      round = watchRound(reads(), night);
    }
    return round;
  }

  function place(): boolean {
    if (!ctx || !mesh) return false;
    const m = ctx.mirror;
    const tick = m.tick.value;
    if (tick === lastTick) return false;
    lastTick = tick;
    const aloud = watchManner(reads()) === 'aloud';
    if (aloud !== big) {
      big = aloud;
      mesh.geometry.dispose();
      mesh.geometry = figure(big).build();
      lit = null;
    }
    const out = watchOut(reads()) ? ticksOut(tick) : -1;
    const r = out >= 0 ? roundFor(nightAt(tick).night) : null;
    const was = mesh.visible;
    at = r ? watchAt(r, out) : null;
    mesh.visible = at !== null;
    if (at) {
      // A slow, rolling gait: he rises a little with each step he has walked.
      const step = (out * 0.04 * 9) % (Math.PI * 2);
      mesh.position.set(at.x, groundY(m, at.x, at.z) + Math.abs(Math.sin(step)) * 0.008, at.z);
      mesh.rotation.y = at.heading;
      if (!lit || Math.hypot(lit.x - at.x, lit.z - at.z) > 0.3) {
        lit = { x: at.x, z: at.z };
        ctx.env?.lightWriter.set('watchman', [{ ...(big ? BIG_LIGHT : LIGHT), x: at.x, z: at.z }]);
      }
    } else if (lit) {
      lit = null;
      ctx.env?.lightWriter.clear('watchman');
    }
    return mesh.visible || was;
  }

  return {
    id: 'watchman',
    motion: 'moving',
    init(c) {
      ctx = c;
      mesh = new Mesh(bendable(figure().build(), 1).geometry, c.figures ?? c.material);
      mesh.castShadow = true;
      mesh.visible = false;
      c.scene.add(mesh);
      offs.push(installBell(c.mirror));
      offs.push(registerSoundSpots('watchman', () => watchSpots(reads(), at)));
      place();
    },
    update(change) {
      if (change.full || change.buildings) roundKey = '';
    },
    frame() {
      return place();
    },
    dispose() {
      for (const off of offs.splice(0)) off();
      ctx?.env?.lightWriter.clear('watchman');
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
      }
      mesh = null;
      ctx = null;
    },
  };
}
