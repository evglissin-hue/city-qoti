// Whether the picture has its small print (`QualityPreset.smallPrint`): one switch a world, which the kit material
// and the ground bind, and the renderer turns with the preset.
const byEnv = new WeakMap<object, { value: number }>();

/** 1 with it, 0 without (then the shaders skip its reads). */
export function smallPrint(env: object): { value: number } {
  let u = byEnv.get(env);
  if (!u) byEnv.set(env, (u = { value: 1 }));
  return u;
}
