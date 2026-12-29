// What the brush leaves on a beast: hair in strokes, wool in curls, feathers in rows. A coat used to be one flat
// color a patch on a smooth body, which is a toy's. It is painted here on the beast's own pixels, by where each
// lies on its part at rest (the position attribute, before any bend or matrix), so it rides every pose, needs no
// texture and no triangle, and a brush too fine for the pixel under it is lifted off the page.
//
// Which coat a face wears is its surface id (surface.ts, `COAT`), over the warm mark the beasts always had. The
// ink takes it up too: `qCoatTick` frays a beast's outline into short hairs, tufts or feather tips where the
// figure's own line is drawn (`figureEdge` in materials.ts).
//
// A pied hide's islands are painted here too, not cut into the mesh: a map lies through the whole beast like the
// grain in a block of wood, so a patch runs on from the trunk over a thigh that moves, its coast is made of hairs,
// and two cows need not be alike. Which map, and in which breed's colors, each beast carries with it (`hideMap`,
// `setHide` in flex.ts).
import { Color, type WebGLProgramParametersWithUniforms } from 'three';
import type { V3 } from './geometry';
import { COAT } from './surface';

/** The pied breeds: the ground of the hide, and the coat of its islands. Two cows', and the ginger pig's, whose islands are dabs. */
export const PIED_HIDES = [
  { base: 0xf7f0e2, patch: 0xa9562f },
  { base: 0xf5f1ea, patch: 0x3a343c },
  { base: 0xd2884e, patch: 0x4a342c },
] as const;
const DABBED = 2;
/** How many maps there are. */
export const HIDE_MAPS = 12;

/** The number a pied beast carries: its map, its breed (of `PIED_HIDES`), and whether it is a calf, whose map is its mother's at its own size. */
export const hideMap = (map: number, breed: number, young = false): number =>
  (map % HIDE_MAPS) + breed * HIDE_MAPS + (young ? HIDE_MAPS * PIED_HIDES.length : 0);

/** A calf's size over a cow's, for its map, and a piglet's over a pig's. */
export const CALF_MAP = 0.62;
const PIGLET_MAP = 0.55;

const lin = (hex: number): string => {
  const c = new Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/** Where each map is cut from the grain: looked at one by one, and the good ones kept. */
const CUTS: readonly V3[] = [
  [0.0, 0.0, 0.0],
  [0.31, 0.12, 0.55],
  [0.83, 0.47, 0.21],
  [1.37, 0.05, 0.92],
  [1.91, 0.66, 0.38],
  [2.44, 0.29, 1.13],
  [2.95, 0.81, 0.07],
  [3.41, 0.18, 1.62],
  [3.99, 0.53, 0.77],
  [4.52, 0.91, 1.29],
  [0.91, 0.18, 0.46],
  [1.83, 0.57, 0.02],
];

/** A wave through the beast: the way it runs (radians a tile), where it starts, and how strong it is. */
type Grain = readonly [x: number, y: number, z: number, from: number, strong: number];
/** Long slow ones, whose crests are the islands, and quick little ones that make their coast wander. */
const PIED: readonly Grain[] = [
  [6, 7, 13, 0.4, 1],
  [-12, 9, 7, 2.1, 1],
  [5, -13, 10, 4.4, 1],
  [14, 6, -8, 1.2, 1],
  [4, 4, 19, 5.3, 1],
  [41, 23, 37, 0, 0.27],
  [-29, 47, 31, 1.7, 0.27],
  [71, -83, 97, 0, 0.14],
];
/** A pig's: a few dabs thrown at it. */
const DABS: readonly Grain[] = [
  [19, 23, 31, 0, 1],
  [-37, 17, 21, 2.1, 1],
  [11, -29, 33, 4.4, 1],
  [29, 13, -27, 1.2, 1],
  [93, 71, -83, 0, 0.3],
];
/** How surely a shoulder is of the dark coat, whatever the waves say there: a pale island would be cut off straight where the neck begins. */
const COLLAR = 4.4;
/** Where one of the pig's maps is from the next. */
const DAB_CUT: V3 = [0.37, 0.11, 0.23];
/** How far up a cow the pale of her legs and belly goes, and how that line rises and falls along her. */
const TIDE: readonly Grain[] = [
  [9, 0, 17, 2, 0.026],
  [0, 0, 43, 0.6, 0.009],
];

const sum = (list: readonly Grain[], x: number, y: number, z: number): number =>
  list.reduce((f, [a, b, c, from, k]) => f + k * Math.sin(a * x + b * y + c * z + from), 0);
const glsl = (list: readonly Grain[]): string =>
  list
    .map(
      ([a, b, c, from, k]) =>
        `${k.toFixed(3)} * sin(dot(q, vec3(${[a, b, c].map((v) => v.toFixed(1)).join(', ')})) + ${from.toFixed(2)})`,
    )
    .join(' + ');
const ramp = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Over nought where the beast of a map's number (`hideMap`) is of its islands' color at a point of its hide at rest: the
 * shader's own sum, for a portrait whose material has no coat to paint, and for whoever chooses the maps.
 */
export function piedAt(number: number, p: Readonly<V3>): number {
  const young = number >= HIDE_MAPS * PIED_HIDES.length;
  const own = young ? number - HIDE_MAPS * PIED_HIDES.length : number;
  const breed = Math.floor(own / HIDE_MAPS);
  const map = own % HIDE_MAPS;
  if (breed === DABBED) {
    const k = young ? PIGLET_MAP : 1;
    const [x, y, z] = [p[0] / k, p[1] / k, p[2] / k].map((v, i) => v + DAB_CUT[i]! * map) as V3;
    return (sum(DABS, x, y, z) - 1.75) * 0.8;
  }
  const k = young ? CALF_MAP : 1;
  const [px, py, pz] = [p[0] / k, p[1] / k, p[2] / k];
  const cut = CUTS[map]!;
  const [x, y, z] = [px + cut[0], py + cut[1], pz + cut[2]];
  const up = young ? py * 1.4 - 0.205 : py;
  const f = sum(PIED, x, y, z) + COLLAR * ramp(0.06, 0.15, pz) * ramp(0.22, 0.33, up);
  return f * 0.6 + 0.12 - 2.7 * (1 - ramp(0.2, 0.31, up + sum(TIDE, x, y, z)));
}

/** The ground of a map's hide and its islands' color, as light. */
export function piedPaint(number: number): [ground: Color, patch: Color] {
  const { base, patch } = PIED_HIDES[Math.floor(number / HIDE_MAPS) % PIED_HIDES.length]!;
  return [new Color(base), new Color(patch)];
}

const PIED_FRAGMENT = /* glsl */ `
// Over nought on an island of a map: long slow waves through the beast, and a little wandering on the coast.
float qPiedGrain(vec3 p, float up, int map) {
  vec3 cuts[${HIDE_MAPS}] = vec3[${HIDE_MAPS}](${CUTS.map((c) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`).join(', ')});
  vec3 q = p + cuts[map];
  float f = ${glsl(PIED)};
  // The head and the neck are always of the dark coat, the legs and the belly always pale.
  f += ${COLLAR.toFixed(1)} * smoothstep(0.06, 0.15, p.z) * smoothstep(0.22, 0.33, up);
  return f * 0.6 + 0.12 - 2.7 * (1.0 - smoothstep(0.2, 0.31, up + ${glsl(TIDE)}));
}
// The same on a pig: a few dabs thrown at it, no two alike, their edges a little rough.
float qDabGrain(vec3 p, int map) {
  vec3 q = p + vec3(${DAB_CUT.join(', ')}) * float(map);
  float rough = qCoatNoise((p.zy + p.x) * vec2(120.0, 260.0)) - 0.5;
  return (${glsl(DABS)} - 1.75) * 0.8 + 0.34 * rough;
}
vec3 qPied(vec3 c, int number, float hairs) {
  bool young = number >= ${HIDE_MAPS * PIED_HIDES.length};
  if (young) number -= ${HIDE_MAPS * PIED_HIDES.length};
  int breed = number / ${HIDE_MAPS};
  number -= breed * ${HIDE_MAPS};
  // (A calf stands high on its legs: its belly is not where its mother's is.)
  vec3 at = young ? vQCoatP.xyz / ${CALF_MAP.toFixed(3)} : vQCoatP.xyz;
  float up = young ? at.y * 1.4 - 0.205 : at.y;
  float f = breed == ${DABBED} ? qDabGrain(vQCoatP.xyz / (young ? ${PIGLET_MAP.toFixed(2)} : 1.0), number) : qPiedGrain(at, up, number) + hairs;
  float soft = max(0.09, fwidth(f) * 0.8);
  vec3 dark = ${PIED_HIDES.map((h, i) => (i < PIED_HIDES.length - 1 ? `breed == ${i} ? ` : '') + `${lin(h.patch)} / ${lin(h.base)}`).join(' : ')};
  return mix(c, c * dark, smoothstep(-soft, soft, f));
}
`;

/** The rest point a coat is painted by and the way out there; `w` of the two, how far it has come along a bent neck in y and in z. */
export const COAT_VERTEX_HEAD = /* glsl */ `
varying vec4 vQCoatP;
varying vec4 vQCoatN;
`;

/**
 * Where on the coat a point is. A limb is built round its own middle: `iFlex.w` is its place to the side. And over the crest of
 * a neck that goes down to graze there is twice as much of it as at rest, under the throat next to none: the coat is laid along
 * what there is (the bend's own arc, flex.ts), or a sheep's curls would be drawn out into straight hair.
 */
const COAT_VERTEX = /* glsl */ `
vQCoatP = vec4(position, 0.0);
vQCoatN = vec4(normal, 0.0);
if (iFlexAt.w > 4.5) vQCoatP.x += iFlex.w;
else if (iFlexAt.w > 3.5 && qFxOn) {
  vec2 qWay = normalize(qFxPoll.yz - qFxFrom.yz);
  vec2 qOff = position.yz - qFxFrom.yz;
  vec2 qRun = qWay * (dot(qFxSlide.yz, qWay) + qFxTurn.x * (qOff.x * qWay.y - qOff.y * qWay.x));
  vQCoatP.w = qRun.x;
  vQCoatN.w = qRun.y;
}`;

/**
 * `qCoat(c, kind)`: the coat over a face's own color. Leaves `qCoatTick`, how far (pixels) the ink's edge is frayed, and
 * `qCoatInk`, how hard the pen is pressed round it.
 */
export const COAT_FRAGMENT_HEAD = /* glsl */ `
varying vec4 vQCoatP;
varying vec4 vQCoatN;
float qCoatTick = 0.0;
float qCoatInk = 1.0;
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
// Wool: soft rounds lying over one another, and on some of them the stroke of a curl. x the shade (0 to 1), y the light.
vec2 qCoatCurls(vec2 q, float size, float strokes) {
  vec2 p = q / size;
  vec2 i = floor(p);
  float a = 9.0;
  vec2 off = vec2(0.0);
  vec2 cell = vec2(0.0);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(float(x), float(y));
      vec2 o = p - (c + 0.5 + 0.6 * (vec2(qCoatHash(c), qCoatHash(c + 17.7)) - 0.5));
      float d = dot(o, o);
      if (d < a) { a = d; off = o; cell = c; }
    }
  float d = sqrt(a);
  // (Each turned a little its own way, the shade on its lower side; down is + y here.)
  float turn = (qCoatHash(cell + 5.1) - 0.5) * 1.9;
  float low = dot(off / max(d, 1e-3), vec2(sin(turn), cos(turn)));
  float shade = smoothstep(0.22, 0.72, d) * (0.42 + 0.58 * smoothstep(-0.5, 0.8, low));
  float curl = (1.0 - smoothstep(0.03, 0.1, abs(d - 0.36))) * smoothstep(-0.25, 0.5, low) * step(0.38, qCoatHash(cell + 9.3));
  return vec2(shade * 0.75 + curl * strokes, (1.0 - smoothstep(0.0, 0.5, d)) * (0.5 - 0.5 * low));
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
    vec2 big = qCoatCurls(q, 0.036, 0.35 * near);
    vec2 r = vec2(big.x * 0.52, big.y * 0.44) * far;
    if (near > 0.0) {
      vec2 small = qCoatCurls(q * vec2(1.0, 1.12) + 3.1, 0.0155, 0.6);
      r += vec2(small.x * 0.42, small.y * 0.36) * near;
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
  vec2 r = vec2(1.0 - smoothstep(0.2, 0.5, a), smoothstep(0.56, 0.84, a)) * broad * (fur ? vec2(0.5, 0.38) : vec2(0.27, 0.21));
  if (fine > 0.0) {
    float b = qCoatStrokes(q + 5.3, fur ? vec2(0.026, 0.0034) : vec2(0.021, 0.0029));
    r += vec2(1.0 - smoothstep(0.18, 0.46, b), smoothstep(0.6, 0.86, b)) * fine * (fur ? vec2(0.42, 0.32) : vec2(0.26, 0.2));
  }
  return r;
}
${PIED_FRAGMENT}
vec3 qCoat(vec3 c, int kind) {
  // (A pied hide's map rides over its coat's id: qFlexSurf in flex.ts.)
  int map = kind / 256;
  bool pied = kind >= 64 && kind % 64 >= ${COAT.hide};
  if (pied) kind %= 64;
  if (kind == ${COAT.fleece}) qCoatInk = 0.5;
  vec3 p = vQCoatP.xyz;
  vec3 n = normalize(vQCoatN.xyz);
  float px = max(length(fwidth(p)) * 0.7, 1e-5);
  if (kind >= ${COAT.warm} || kind < ${COAT.hide} || px > 0.034) return pied ? qPied(c, map, 0.0) : c;
  // The body's three flats, each its own page: hair lies back and down along a flank, back along a spine, down a leg.
  // (A bent neck's flank keeps its measure by itself: only over the crest and under the throat is the coat moved along.)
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
  if (w.y > 0.06) r += w.y * qCoatFlat(vec2(-p.z - vQCoatN.w, p.x + step(n.y, 0.0) * 0.53), kind, px);
  if (w.z > 0.06) r += w.z * qCoatFlat(vec2(-p.y - vQCoatP.w, p.x + 0.19 + step(n.z, 0.0) * 0.41), kind, px);
  float ragged = kind == ${COAT.fur} ? 3.4 : kind == ${COAT.fleece} ? 1.7 : kind == ${COAT.feather} ? 1.2 : 1.1;
  // (Wool has hardly a line round it at all: broken, and only where a hollow meets the edge.)
  qCoatTick = ((r.x - r.y) * ragged - (kind == ${COAT.fleece} ? 0.6 : 0.0)) * (1.0 - smoothstep(0.003, 0.012, px));
  if (pied) c = qPied(c, map, (r.x - r.y) * 0.34);
  // Shade is a color here (cool, a little violet) and light the coat's own with cream in it, as on folk.
  c = mix(c, c * vec3(0.6, 0.55, 0.64), clamp(r.x, 0.0, 1.0));
  return mix(c, min(c * vec3(1.34, 1.29, 1.2) + 0.014, vec3(1.0)), clamp(r.y, 0.0, 1.0));
}
`;

/** Lays the coats on a figure material (after `patchKitShader`, whose `vQSurf` says which one a face wears). */
export function patchCoat(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${COAT_VERTEX_HEAD}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>${COAT_VERTEX}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${COAT_FRAGMENT_HEAD}`)
    .replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = qCoat(diffuseColor.rgb, int(vQSurf + 0.5));',
    );
}
