// The fireworks in the sky, for whatever mirrors them. The festival's effects (layers/festivalFx.ts) write
// where each burst hangs and how bright it is every frame of a show; the river (layers/water.ts) lays it in
// the water, drawn out toward the viewer and broken by the ripples into dabs of its own color.
import { Color, Vector4 } from 'three';

/** How many bursts the river can hold at once (a show has two up at most, and one dying away). */
export const BURSTS = 3;

/** Where each burst hangs (xyz) and how bright it is now (w, 0 dark), and its color (linear). */
export const SKY_BURSTS = {
  at: { value: Array.from({ length: BURSTS }, () => new Vector4()) },
  color: { value: Array.from({ length: BURSTS }, () => new Color(0, 0, 0)) },
};

/** Needs `vQWorld`, `viewDir`, the ripples' `lean`, `r1`, `r2` and `qIced`; adds to `qGlints`. */
export const WATER_BURSTS_GLSL = /* glsl */ `
for (int i = 0; i < ${BURSTS}; i++) {
  if (uBursts[i].w <= 0.0) continue;
  vec3 to = uBursts[i].xyz - vQWorld;
  float far = max(length(to), 0.5);
  vec3 up = reflect(-viewDir, normalize(vec3(-lean.x * 2.6, 1.0, -lean.y * 2.6)));
  vec3 flatTo = normalize(vec3(to.x, 0.0, to.z) + 1e-4);
  // Tight across the look, loose along it, as a light in moving water is.
  float across = abs(dot(up, vec3(-flatTo.z, 0.0, flatTo.x)));
  float climb = abs(up.y - to.y / far);
  float wide = 1.7 / far;
  float lies = (1.0 - smoothstep(wide * 0.35, wide * 1.25, across)) * (1.0 - smoothstep(wide * 0.8, wide * 2.6, climb))
    * step(0.0, dot(up, to));
  float dabs = smoothstep(0.42, 0.62, r2.a * 0.6 + r1.a * 0.4);
  qGlints += uBurstColor[i] * lies * (0.25 + 0.75 * dabs) * uBursts[i].w * 0.75 * (1.0 - qIced * 0.5);
}
`;
