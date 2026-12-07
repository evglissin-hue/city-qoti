import { LANTERN_LIGHT } from '@qoti/art';
import { RANKS } from '@qoti/sim';
import {
  AdditiveBlending,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
  Quaternion,
} from 'three';
import { eraOf } from '../../audio/tracks';
import { setTownMusic, tuneBook, tuneOfTurn } from '../../audio/tunes';
import type { Mirror } from '../../state/mirror';
import type { LightDisc } from '../lightMap';
import { musicNow, musicPlanOf, singerPose } from '../musicianPoses';
import { buskersAt, carolAt, musicTick, setMusiciansSeason, type MusicPlan } from '../musicians';
import { registerSoundSpots, type SoundSpot } from '../soundSpots';
import { groundY } from '../surface';
import { FIGURE_SCALE } from './agents';
import type { LayerContext, RenderLayer } from './types';

/**
 * P7C: the sound and the light of the town's musicians and the winter carolers (the plan is
 * render/musicians.ts; the agents layer draws the figures through the pose provider). Each player
 * out now is a sound spot of live music (P7.0): within about ten tiles their tune comes forward and
 * the soundtrack gives way; farther off they are heard in its quiet gaps, from where they stand
 * (audio/musicians.ts reads the same plan through audio/tunes.ts). The carolers' hum follows them,
 * and by night their lanterns glow and throw one warm pool on the ground. Moving, and small: five
 * glows and one disc, and no frame asked for while the carolers stand at a door.
 */

const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'];

/** Tiles a player's tune is live within (it falls to nothing over the last quarter). */
export const BUSKER_RANGE = 12;
export const CAROL_RANGE = 14;
/** The carolers' pool of lantern light. */
const POOL: Pick<LightDisc, 'radius' | 'color' | 'intensity'> = {
  radius: 2.1,
  color: 0xffb45a,
  intensity: 0.9,
};
/** The pool follows the group in steps of this many tiles (each step redraws the light map). */
const POOL_STEP = 0.25;

/** The hum's takes, by id, from the audio side's table (none until the master's takes land). */
export function humOf(turn: number): string | null {
  const ids = tuneBook()
    .map((t) => t.id)
    .filter((id) => id.startsWith('carol-hum'))
    .sort();
  return ids.length ? ids[turn % ids.length]! : null;
}

/** The sound spots of a plan at `tick` for a town of `rank` (pure: the layer's provider calls it). */
export function musicSpots(plan: MusicPlan, tick: number, rank: number): SoundSpot[] {
  const out: SoundSpot[] = [];
  const era = eraOf(rank);
  for (const b of buskersAt(plan, tick)) {
    const tune = tuneOfTurn(tuneBook(), era, b.place, plan.turns[b.place]);
    if (!tune) continue;
    out.push({
      key: `musicians:${b.place}`,
      sound: tune.id,
      x: b.x,
      z: b.z,
      play: 'loop',
      music: true,
      range: BUSKER_RANGE,
    });
  }
  const at = plan.carol ? carolAt(plan.carol, tick) : null;
  const hum = at ? humOf(plan.carol!.turn) : null;
  if (at && hum)
    out.push({
      key: 'musicians:carol',
      sound: hum,
      x: at.x,
      z: at.z,
      play: 'loop',
      music: true,
      range: CAROL_RANGE,
    });
  return out;
}

export function musiciansLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let off: (() => void) | null = null;
  let glows: InstancedMesh | null = null;
  let shown = '';
  const geo = new SphereGeometry(0.045, 8, 6);
  const mat = new MeshBasicMaterial({
    color: 0xffc66e,
    blending: AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  });
  const mtx = new Matrix4();
  const pos = new Vector3();
  const off3 = new Vector3();
  const quat = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);

  const rankOf = (m: Mirror): number => Math.max(0, RANKS.indexOf(m.town.value?.rank ?? 'hamlet'));

  /** The lanterns' glows and the pool, from the tick the figures were staged at. True when they moved. */
  function light(): boolean {
    if (!ctx) return false;
    const env = ctx.env;
    const { plan, tick } = musicNow();
    const carol = plan?.carol ?? null;
    const at = carol ? carolAt(carol, tick) : null;
    const night = (env?.night.value ?? 0) > 0.05;
    let key = '';
    const discs: LightDisc[] = [];
    let n = 0;
    if (carol && at && night) {
      if (!glows) {
        glows = new InstancedMesh(geo, mat, 5);
        glows.frustumCulled = false;
        glows.castShadow = false;
        glows.userData.noCast = true;
        ctx.scene.add(glows);
      }
      for (let k = 0; k < carol.singers.length && k < 5; k++) {
        const p = singerPose(carol, k, tick, 0);
        if (!p) continue;
        // The lantern's place in the figure's frame, turned to the way they face.
        off3.set(LANTERN_LIGHT[0], LANTERN_LIGHT[1], LANTERN_LIGHT[2]).multiplyScalar(FIGURE_SCALE);
        quat.setFromAxisAngle(up, p.heading);
        off3.applyQuaternion(quat);
        pos.set(p.x + off3.x, groundY(ctx.mirror, p.x, p.z) + off3.y, p.z + off3.z);
        mtx.compose(pos, quat, one);
        glows.setMatrixAt(n++, mtx);
        key += `${pos.x.toFixed(2)},${pos.z.toFixed(2)};`;
      }
      const sx = Math.round(at.x / POOL_STEP) * POOL_STEP;
      const sz = Math.round(at.z / POOL_STEP) * POOL_STEP;
      discs.push({ x: sx, z: sz, ...POOL });
    }
    if (glows) {
      glows.count = n;
      glows.visible = n > 0;
      if (n > 0) glows.instanceMatrix.needsUpdate = true;
    }
    const fed = env?.lightWriter.set('carolers', discs) ?? false;
    if (key === shown && !fed) return false;
    shown = key;
    return true;
  }

  return {
    id: 'musicians',
    motion: 'moving',
    glowing() {
      return glows !== null && glows.count > 0;
    },
    init(c) {
      ctx = c;
      // Shots: the debug URL's season (the renderer dresses the valley for it) plans the music too.
      if (typeof location !== 'undefined' && /[?&]debug\b/.test(location.search)) {
        const si = SEASON_NAMES.indexOf(new URLSearchParams(location.search).get('season') ?? '');
        if (si >= 0) setMusiciansSeason(si);
      }
      off = registerSoundSpots('musicians', (q) => {
        const m = c.mirror;
        const plan = musicPlanOf(m);
        const tick = musicTick(m.tick.value);
        setTownMusic({
          turns: plan.turns,
          out: buskersAt(plan, tick).map((b) => ({ place: b.place, x: b.x, z: b.z })),
          listener: { x: q.x, z: q.z },
        });
        return musicSpots(plan, tick, rankOf(m));
      });
    },
    update() {
      // The plan follows the Mirror by its own key (the day, the weather, the town's revision).
    },
    frame() {
      return light();
    },
    dispose() {
      off?.();
      setTownMusic(null);
      ctx?.env?.lightWriter.clear('carolers');
      if (glows) ctx?.scene.remove(glows);
      glows?.dispose();
      geo.dispose();
      mat.dispose();
      glows = null;
      ctx = null;
    },
  };
}
