// What the brush leaves on a beast: hair in strokes, wool in curls, feathers in rows. A coat used to be one flat
// color a patch on a smooth body, which is a toy's. It is painted here on the beast's own pixels, by where each
// lies on its part at rest (the position attribute, before any bend or matrix), so it rides every pose, needs no
// texture and no triangle, and a brush too fine for the pixel under it is lifted off the page.
//
// Which coat a face wears is its surface id (surface.ts, `COAT`), over the warm mark the beasts always had. The
// ink takes it up too: `qCoatTick` frays a beast's outline into short hairs, tufts or feather tips where the
// figure's own line is drawn (`figureEdge` in materials.ts).
import type { WebGLProgramParametersWithUniforms } from 'three';
import { COAT } from './surface';

export const COAT_VERTEX_HEAD = /* glsl */ `
varying vec3 vQCoatP;
varying vec3 vQCoatN;
`;

/** `qCoat(c, kind)`: the coat over a face's own color. Leaves `qCoatTick`, how far (pixels) the ink's edge is frayed. */
export const COAT_FRAGMENT_HEAD = /* glsl */ `
varying vec3 vQCoatP;
varying vec3 vQCoatN;
float qCoatTick = 0.0;
float qCoatHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float qCoatNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(qCoatHash(i), qCoatHash(i + vec2(1.0, 0.0)), f.x), mix(qCoatHash(i + vec2(0.0, 1.0)), qCoatHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Strokes laid along a (x of q) and side by side across it: 0 to 1, each a tone of its own, none quite straight.
float qCoatStrokes(vec2 q, vec2 size) {
  vec2 p = q / size;
  p.y += 0.9 * (qCoatNoise(vec2(p.x * 0.55 + 7.0, p.y * 0.21)) - 0.5);
  p.x += 1.7 * qCoatHash(vec2(floor(p.y), 3.0));
  return qCoatNoise(p);
}
// Wool: rounds pressed together. x the hollow between two (0 to 1), y the height of the one it is on.
vec2 qCoatCurls(vec2 q, float size) {
  vec2 p = q / size;
  vec2 i = floor(p);
  float a = 9.0;
  float b = 9.0;
  float up = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(float(x), float(y));
      vec2 o = c + 0.5 + 0.62 * (vec2(qCoatHash(c), qCoatHash(c + 17.7)) - 0.5) - p;
      float d = dot(o, o);
      if (d < a) { b = a; a = d; up = o.y; }
      else if (d < b) b = d;
    }
  float edge = sqrt(b) - sqrt(a);
  return vec2(1.0 - smoothstep(0.02, 0.36, edge), clamp(0.5 - up * 0.9, 0.0, 1.0));
}
// Feathers in rows, each lying over the one behind: x the shadow under a tip, y the pale of the tip itself.
vec2 qCoatRows(vec2 q, vec2 size) {
  vec2 p = q / size;
  float row = floor(p.x);
  float along = p.x - row;
  float side = fract(p.y + 0.5 * mod(row, 2.0)) - 0.5;
  float tip = along - 0.3 - 0.7 * sqrt(max(0.0, 1.0 - 4.0 * side * side));
  return vec2(smoothstep(0.0, 0.05, tip) * (1.0 - smoothstep(0.05, 0.42, tip)), smoothstep(-0.24, -0.04, tip) * (1.0 - smoothstep(-0.02, 0.02, tip)));
}
// One flat of the body (its two directions already the way the hair lies and across it): x shade, y light.
vec2 qCoatFlat(vec2 q, int kind, float px) {
  if (kind == ${COAT.fleece}) {
    float near = 1.0 - smoothstep(0.0035, 0.011, px);
    float far = 1.0 - smoothstep(0.012, 0.03, px);
    vec2 big = qCoatCurls(q, 0.042);
    vec2 r = vec2(big.x * 0.62 * far, big.y * 0.3 * far);
    if (near > 0.0) {
      vec2 small = qCoatCurls(q * vec2(1.0, 1.15) + 3.1, 0.0165);
      r += vec2(small.x * 0.42, small.y * 0.24) * near;
    }
    return r;
  }
  if (kind == ${COAT.feather}) {
    float near = 1.0 - smoothstep(0.003, 0.009, px);
    float tone = qCoatStrokes(q, vec2(0.05, 0.012));
    vec2 rows = qCoatRows(q, vec2(0.021, 0.0165)) * near;
    return vec2(rows.x * 0.6 + 0.28 * (1.0 - smoothstep(0.2, 0.55, tone)), rows.y * 0.5 + 0.16 * smoothstep(0.55, 0.85, tone));
  }
  bool fur = kind == ${COAT.fur};
  // The broad brush holds to the play camera, the fine one comes in with the eye.
  float broad = 1.0 - smoothstep(0.012, 0.03, px);
  float fine = 1.0 - smoothstep(0.0022, 0.0065, px);
  float a = qCoatStrokes(q, fur ? vec2(0.062, 0.0125) : vec2(0.085, 0.017));
  vec2 r = vec2(1.0 - smoothstep(0.2, 0.5, a), smoothstep(0.56, 0.84, a)) * broad * (fur ? vec2(0.55, 0.42) : vec2(0.34, 0.26));
  if (fine > 0.0) {
    float b = qCoatStrokes(q + 5.3, fur ? vec2(0.026, 0.0034) : vec2(0.021, 0.0029));
    r += vec2(1.0 - smoothstep(0.18, 0.46, b), smoothstep(0.6, 0.86, b)) * fine * (fur ? vec2(0.5, 0.36) : vec2(0.34, 0.24));
  }
  return r;
}
vec3 qCoat(vec3 c, int kind) {
  vec3 p = vQCoatP;
  vec3 n = normalize(vQCoatN);
  float px = max(length(fwidth(p)) * 0.7, 1e-5);
  if (kind >= ${COAT.warm} || kind < ${COAT.hide} || px > 0.034) return c;
  // The body's three flats, each its own page: hair lies back and down along a flank, back along a spine, down a leg.
  vec3 w = abs(n);
  w = w * w * w * w;
  w /= w.x + w.y + w.z;
  bool down = kind == ${COAT.hide};
  vec2 lie = down ? vec2(0.0, -1.0) : kind == ${COAT.fleece} ? vec2(-0.5, -0.866) : vec2(-0.93, -0.367);
  vec2 r = vec2(0.0);
  if (w.x > 0.06) {
    vec2 q = vec2(p.z, p.y);
    r += w.x * qCoatFlat(vec2(dot(q, lie), dot(q, vec2(-lie.y, lie.x)) + step(n.x, 0.0) * 0.37), kind, px);
  }
  if (w.y > 0.06) r += w.y * qCoatFlat(vec2(-p.z, p.x + step(n.y, 0.0) * 0.53), kind, px);
  if (w.z > 0.06) r += w.z * qCoatFlat(vec2(-p.y, p.x + 0.19 + step(n.z, 0.0) * 0.41), kind, px);
  float ragged = kind == ${COAT.fur} ? 3.4 : kind == ${COAT.fleece} ? 2.4 : kind == ${COAT.feather} ? 1.2 : 1.1;
  qCoatTick = (r.x - r.y) * ragged * (1.0 - smoothstep(0.003, 0.012, px));
  // Shade is a color here (cool, a little violet) and light the coat's own with cream in it, as on folk.
  c = mix(c, c * vec3(0.6, 0.55, 0.64), clamp(r.x, 0.0, 1.0));
  return mix(c, min(c * vec3(1.34, 1.29, 1.2) + 0.014, vec3(1.0)), clamp(r.y, 0.0, 1.0));
}
`;

/** Lays the coats on a figure material (after `patchKitShader`, whose `vQSurf` says which one a face wears). */
export function patchCoat(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${COAT_VERTEX_HEAD}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQCoatP = position;\nvQCoatN = normal;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${COAT_FRAGMENT_HEAD}`)
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = qCoat(diffuseColor.rgb, int(vQSurf + 0.5));',
    );
}
