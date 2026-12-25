// How the ground plan is read by the shaders: what its bytes say, the texture as an env binds it, and the GLSL. Apart
// from the plan itself (groundPlan.ts, which knows the woods, which know the ground) because the ground, the grass and
// the light map all read it, and none of them may lead back to itself.
import { MAP_SIZE } from '@qoti/sim';
import { DataTexture, RedFormat, UnsignedByteType, type Texture } from 'three';

/** The height (tiles) of a full byte: over a lantern's flame, so what is as tall as this lets no light over. */
export const PLAN_TOP = 1;
/**
 * What a byte says: 0 open ground; `FLOOR` a floor laid on it (a yard, a deck, a bed), where nothing stands and
 * no grass grows; from `STANDS` up something stands, up to `PLAN_TOP` tiles tall at 255. So half a byte is
 * the least anything standing weighs, and an average over the plan says how near things stand, a low fence
 * nearly as loud as a house.
 */
export const FLOOR = 3;
export const STANDS = 128;

const uniforms = new WeakMap<object, { value: Texture }>();

/** The plan's texture as an env's shaders bind it: bare ground until the terrain layer brings the valley's. */
export function planFor(env: object): { value: Texture } {
  let u = uniforms.get(env);
  if (!u) {
    const bare = new DataTexture(new Uint8Array([0]), 1, 1, RedFormat, UnsignedByteType);
    bare.needsUpdate = true;
    uniforms.set(env, (u = { value: bare }));
  }
  return u;
}

/**
 * GLSL. `qPlanTop(xz)`: how tall whatever stands at a world point is (tiles). `qPlanNear(xz, lod)`: how near
 * things stand to it, 0 to 1, averaged over 2^lod eighths of a tile. `qPlanLaid(xz)`: 1 on a floor or
 * under whatever stands there.
 */
export const PLAN_GLSL = /* glsl */ `
uniform sampler2D uPlan;
float qPlanTop(vec2 xz) {
  float v = textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, 0.0).r * 255.0;
  return max(v - ${STANDS}.0, 0.0) * ${(PLAN_TOP / (255 - STANDS)).toFixed(6)};
}
float qPlanNear(vec2 xz, float lod) { return textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, lod).r; }
float qPlanLaid(vec2 xz) { return step(${(FLOOR * 0.5).toFixed(1)}, textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, 0.0).r * 255.0); }
`;
