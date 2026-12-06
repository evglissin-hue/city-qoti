// P6F: the near-detail rule (`nearDetail.ts`) bound to a view: the uniforms `NEAR_GLSL` reads and
// the disc and share a layer fills by, worked out from the env's camera and focus. Each opting
// layer keeps its own and calls `updateNear` once a frame: the same camera gives the same numbers.
import { Vector3, Vector4 } from 'three';
import type { WorldEnv } from './env';
import { NEAR_FULL, nearDensity, nearDisc, nearEnd, nearShare, type NearDisc } from './nearDetail';

export interface NearUniforms {
  /** (NEAR_FULL, the level's end, the level's density, 0). */
  uNear: { value: Vector4 };
  /** The near disc (x, z, r). */
  uNearDisc: { value: Vector3 };
}

export function nearUniforms(): NearUniforms {
  return { uNear: { value: new Vector4() }, uNearDisc: { value: new Vector3() } };
}

export interface NearView {
  /** The ground that can carry near detail now (`nearDisc`); r is 0 when none can. */
  disc: NearDisc;
  /** The share of a ranked set that can show from this camera (`nearShare`). */
  share: number;
  /** True when there is anything to draw. */
  on: boolean;
}

export function nearView(): NearView {
  return { disc: { x: 0, z: 0, r: 0 }, share: 0, on: false };
}

/** Sets the uniforms and the view for this frame's camera; `allow` false switches near detail off. */
export function updateNear(u: NearUniforms, view: NearView, env: WorldEnv, allow = true): NearView {
  const cam = env.camera.position;
  const f = env.focus;
  const level = allow ? env.nearDetail : 0;
  nearDisc(cam.x, cam.y, cam.z, f.x, f.y, f.z, level, view.disc);
  u.uNear.value.set(NEAR_FULL, nearEnd(level), nearDensity(level), 0);
  u.uNearDisc.value.set(view.disc.x, view.disc.z, view.disc.r);
  // The nearest ground is about the camera's height away (a little less on a rise).
  view.share = nearShare((cam.y - f.y) * 0.8, level);
  view.on = view.disc.r >= 0.5 && view.share > 0;
  return view;
}
