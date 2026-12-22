// How the meadow is painted (docs/spec/17-presentation.md, Poster paint: the ground). The grass is laid
// in washes, as poster paint is: broad overlapping lays of a sunny primrose green and a cool blue green
// over the ground's own, each with the thin darker rim a wet brush leaves where it stops, then short
// strokes that follow the lie of the land. Wildflowers come up in drifts of one color with a few
// strangers among them, never as an even scatter of every color (which from any distance is noise).
//
// The painted ground (ground.ts) and the blades that stand on it (layers/meadow.ts) both read these, at
// the same world point, so a blade is always the color of the wash it grows out of. Needs NOISE_GLSL.

/** How far a wash moves the grass's color, sunny and cool. *(tune)* */
export const WASH = { sunny: 0.8, cool: 0.62, rim: 0.055, stroke: 0.17 } as const;

export const WASH_GLSL = /* glsl */ `
vec3 qGrassWash(vec2 wp, vec3 c, float calm) {
  float a = qNoise(wp * 0.083 + 2.7) * 0.68 + qNoise(wp * 0.24 + 11.9) * 0.32;
  float b = qNoise(wp * 0.125 + 31.3) * 0.66 + qNoise(wp * 0.37 + 5.3) * 0.34;
  float sunny = smoothstep(0.505, 0.575, a);
  float cool = smoothstep(0.545, 0.62, b);
  float k = 1.0 - 0.45 * calm;
  c = mix(c, c * vec3(1.2, 1.075, 0.78), sunny * ${WASH.sunny.toFixed(2)} * k);
  c = mix(c, c * vec3(0.76, 0.94, 1.06), cool * ${WASH.cool.toFixed(2)} * k);
  float rim = max(sunny * (1.0 - sunny), cool * (1.0 - cool)) * 4.0;
  return c * (1.0 - ${WASH.rim.toFixed(3)} * rim * k);
}
// Short strokes along the lie of the grass; px is a pixel in tiles, and the
// strokes melt into the wash once they are thinner than one.
vec3 qGrassStroke(vec2 wp, vec3 c, float px) {
  float fine = 1.0 - smoothstep(0.05, 0.22, px);
  if (fine <= 0.0) return c;
  // Along one lie of the land, bent this way and that by a slow warp (a turn by the place itself would
  // wind the strokes into rings).
  vec2 bend = (vec2(qNoise(wp * 0.13 + 71.0), qNoise(wp * 0.13 + 19.0)) - 0.5) * 7.0;
  vec2 q = vec2(0.92 * wp.x + 0.39 * wp.y, 0.92 * wp.y - 0.39 * wp.x) + bend;
  float s = qNoise(vec2(q.x * 1.7, q.y * 6.8)) * 0.6 + qNoise(vec2(q.x * 3.6 + 9.0, q.y * 15.0)) * 0.4;
  float lit = smoothstep(0.52, 0.66, s);
  float deep = 1.0 - smoothstep(0.34, 0.46, s);
  c = mix(c, c * vec3(1.16, 1.1, 0.88), lit * ${(WASH.stroke * 3.2).toFixed(3)} * fine);
  return mix(c, c * vec3(0.8, 0.92, 0.94), deep * ${(WASH.stroke * 3.0).toFixed(3)} * fine);
}
// The color of the flowers at a place: a drift is mostly one kind (buttercups, daisies, campion,
// bluebells), and pick (0 to 1) lets a few of its neighbors' in.
float qDriftKind(vec2 wp) {
  return qNoise(wp * 0.11 + 57.0) * 0.75 + qNoise(wp * 0.29 + 13.0) * 0.25;
}
vec3 qDriftPick(float kind, float pick) {
  float h = kind + (pick - 0.5) * 0.24;
  return h < 0.41 ? qSrgb(vec3(0.99, 0.86, 0.32))
    : h < 0.51 ? qSrgb(vec3(1.0, 0.98, 0.93))
    : h < 0.61 ? qSrgb(vec3(0.95, 0.56, 0.66))
    : qSrgb(vec3(0.58, 0.55, 0.91));
}
vec3 qDriftColor(vec2 wp, float pick) {
  return qDriftPick(qDriftKind(wp), pick);
}
// The same drift from afar, a stain on the grass: each kind runs into the next, as the strangers among
// them would mix (a line where one stopped and the next began cut the meadow into crescents).
vec3 qDriftStain(float h) {
  vec3 c = mix(qSrgb(vec3(0.99, 0.86, 0.32)), qSrgb(vec3(1.0, 0.98, 0.93)), smoothstep(0.35, 0.47, h));
  c = mix(c, qSrgb(vec3(0.95, 0.56, 0.66)), smoothstep(0.46, 0.57, h));
  return mix(c, qSrgb(vec3(0.58, 0.55, 0.91)), smoothstep(0.56, 0.67, h));
}
// Where flowers stand thick (0 to 1): the heart of a drift, with bare grass between drifts.
float qDrift(vec2 wp) {
  return smoothstep(0.46, 0.7, qNoise(wp * 0.34 + 11.0) * 0.7 + qNoise(wp * 1.05 + 3.0) * 0.3);
}
`;
