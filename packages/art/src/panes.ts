// Window glass. A pane is two triangles, and everything one sees in it is worked out on its own pixels
// (docs/spec/17-presentation.md, Doors, windows and faces): the shadow its frame throws on it, the sky on
// the glass, the curtain a hand behind it, whoever is passing, and the painted room at the back (rooms.ts).
// For that the shader has to know where on its window a pixel lies, how large the window is and how
// somebody has dressed it. A pane has no use for a vertex color (glass is `palette.windowDay` everywhere),
// so the color carries it instead, in numbers no color reaches:
//
//   r = 8 * (dress + 8 * glaze) + 4 + x     x: tiles to the right of the window's middle, from outside
//   g = 8 * seed + 4 + y                    y: tiles above its middle
//   b = 512 * round(256 * w) + round(256 * h)
//
// A color is at most 1 in each channel and a coded r at least 2, so either can be told from the other, and
// a pane drawn the old way (any glass that is not a window) keeps its plain color.
import { linearOf } from './geometry';
import { palette } from './palette';

/** What hangs behind the glass. */
export const DRESS = {
  /** Nothing: a bare window, with something standing on the sill inside. */
  bare: 0,
  /** Two drapes, tied back by day and let down after dark. */
  drapes: 1,
  /** A half curtain on a brass rod across the lower lights. */
  cafe: 2,
  /** A net, thin enough to see the room through. */
  net: 3,
  /** A roller blind, pulled some of the way. */
  blind: 4,
  /** Drapes with a frill along the top. */
  frill: 5,
  /** A hall, a mill or a workshop: only the room. */
  work: 6,
  /** Over a door: the hall's own light, no curtain and nobody. */
  hall: 7,
} as const;
export type Dress = (typeof DRESS)[keyof typeof DRESS];

/** What the glass itself is. */
export const GLAZE = {
  clear: 0,
  /** Small diamonds in lead, each sitting a little askew. */
  diamonds: 1,
  /** Small squares in lead. */
  squares: 2,
} as const;
export type Glaze = (typeof GLAZE)[keyof typeof GLAZE];

/** Shades of seed a pane can carry: the cloth's color, how far a blind is down, who is home. */
export const PANE_SEEDS = 32;

/** One window's glass: how large it is and how it is dressed. */
export interface PaneLook {
  w: number;
  h: number;
  dress: Dress;
  glaze?: Glaze;
  /** 0 to `PANE_SEEDS - 1`. */
  seed: number;
}

/** The three numbers a pane's corner carries where other faces have a color. */
export function paneCode(look: PaneLook, x: number, y: number): [number, number, number] {
  const seed = Math.min(PANE_SEEDS - 1, Math.max(0, Math.floor(look.seed)));
  const size = (v: number): number => Math.min(511, Math.max(1, Math.round(v * 256)));
  return [
    8 * (look.dress + 8 * (look.glaze ?? 0)) + 4 + x,
    8 * seed + 4 + y,
    512 * size(look.w) + size(look.h),
  ];
}

/** True when a vertex color is a pane's code. */
export const isPaneCode = (r: number): boolean => r > 1.5;

/** Reads a pane's code back (tests, and whatever wants to know what a window wears). */
export function readPane(r: number, g: number, b: number): (PaneLook & { x: number; y: number }) | null {
  if (!isPaneCode(r)) return null;
  const k = Math.floor(r / 8);
  const seed = Math.floor(g / 8);
  const w = Math.floor(b / 512);
  return {
    dress: (k % 8) as Dress,
    glaze: Math.floor(k / 8) as Glaze,
    seed,
    w: w / 256,
    h: (b - w * 512) / 256,
    x: r - 8 * k - 4,
    y: g - 8 * seed - 4,
  };
}

/** The plain color of glass, linear: what anything that only wants a color should take for a pane. */
export const PANE_COLOR = linearOf(palette.windowDay);

const f = (v: number): string => v.toFixed(5);

/** The vertex side: takes the code out of the color and hands the pane on. */
export const PANE_VERTEX_HEAD = /* glsl */ `
varying vec4 vQPane;
`;
export const PANE_VERTEX = /* glsl */ `
vQPane = vec4(0.0);
#ifdef USE_COLOR
if (color.r > 1.5) {
  float qK = floor(color.r / 8.0);
  float qS = floor(color.g / 8.0);
  float qW = floor(color.b / 512.0 + 0.0005);
  // Half the window's size with the codes in whole steps of two on top (both are the same at every corner).
  vQPane = vec4(color.r - 8.0 * qK - 4.0, color.g - 8.0 * qS - 4.0,
    2.0 * qK + qW / 512.0, 2.0 * qS + (color.b - 512.0 * qW) / 512.0);
  vColor.rgb = vec3(${PANE_COLOR.map(f).join(', ')});
}
#endif
`;

/** For a material that knows no windows: a coded pane is plain glass (after `color_vertex`). */
export const PANE_PLAIN_VERTEX = /* glsl */ `
#ifdef USE_COLOR
if (color.r > 1.5) vColor.rgb = vec3(${PANE_COLOR.map(f).join(', ')});
#endif
`;

const lin = (hex: number): string => `vec3(${linearOf(hex).map(f).join(', ')})`;

/** The cloths a house hangs, by seed: limewashed linens and the dyer's quiet colors. */
export const CLOTHS: readonly number[] = [
  0xf4ead2, // cream linen
  0xc97a6e, // madder rose
  0xa9bd93, // sage
  0x93b3d1, // cornflower
  0xe3b755, // weld
  0xf6f2ea, // white
  0xbca9d3, // lilac
  0xd8916a, // terracotta
];

/** How far behind the front of the wall the glass stands, and the curtain behind the glass (tiles). */
export const PANE_REVEAL = 0.045;
export const PANE_CLOTH = 0.028;

/**
 * The fragment side. `qPane(c, n, v, dx, dy)` gives the pane's color by day and leaves in `qRoomTint` what
 * its light shines through after dark. `c` is plain glass, `n` and `v` unit vectors in the world (out of the
 * wall, and to the eye), `dx` and `dy` the world point's own derivatives.
 */
export const PANE_FRAGMENT_HEAD = /* glsl */ `
varying vec4 vQPane;
uniform float uPaneNight;
uniform float uPaneTime;
const vec3 QCLOTH[8] = vec3[8](${CLOTHS.map(lin).join(', ')});
float qPaneHash(float a) { return fract(sin(a * 12.9898) * 43758.5453); }
`;

export const PANE_FRAGMENT = /* glsl */ `
vec3 qPane(vec3 c, vec3 n, vec3 v, vec3 dx, vec3 dy) {
  float k = floor(vQPane.z * 0.5 + 0.001);
  float seed = floor(vQPane.w * 0.5 + 0.001);
  vec2 hs = vec2(vQPane.z - 2.0 * k, vQPane.w - 2.0 * seed);
  float glaze = floor(k * 0.125 + 0.01);
  float dress = k - 8.0 * glaze;
  vec2 p = vQPane.xy;
  float roll = qPaneHash(seed + dress * 3.0 + 1.7);
  vec3 R = normalize(vec3(n.z, 0.0, -n.x));
  float face = dot(v, n);
  // Where the eye's line goes as it runs on behind the glass, in tiles across and up for each tile in.
  vec2 slope = clamp(vec2(-dot(v, R), -v.y) / max(face, 0.12), -5.0, 5.0);
  float px = max(length(dx), length(dy));
  float near = 1.0 - smoothstep(0.004, 0.02, px);
  float soft = max(px * 0.6, 0.0012);

  // The sun through the opening: the frame's own shadow lies on the glass and on the cloth behind it.
  vec3 sun = vec3(dot(uSunDir, R), uSunDir.y, dot(uSunDir, n));
  float sunny = smoothstep(0.03, 0.25, sun.z) * (1.0 - uPaneNight);
  vec2 thrown = sun.xy / max(sun.z, 0.2);
  vec2 q = p + slope * ${PANE_CLOTH.toFixed(3)};
  vec2 e0 = hs - abs(p + thrown * ${PANE_REVEAL.toFixed(3)});
  vec2 e1 = hs - abs(q + thrown * ${(PANE_REVEAL + PANE_CLOTH).toFixed(3)});
  float open0 = smoothstep(-0.004 - soft, 0.004 + soft, min(e0.x, e0.y));
  float open1 = smoothstep(-0.006 - soft, 0.006 + soft, min(e1.x, e1.y));

  // The cloth.
  float cov = 0.0;
  float thin = 0.0;
  float fold = 1.0;
  vec3 cloth = QCLOTH[int(mod(seed, 8.0))];
  float yn = clamp((q.y + hs.y) / (2.0 * hs.y), 0.0, 1.0);
  float ax = hs.x - abs(q.x);
  float shut = step(roll, 0.62) * smoothstep(0.35 + 0.4 * roll, 0.5 + 0.4 * roll, uPaneNight);
  if (dress == 1.0 || dress == 5.0) {
    float tie = 0.36;
    float e = yn > tie ? 0.2 + 0.66 * pow((yn - tie) / (1.0 - tie), 1.7) : 0.2 + 0.2 * (tie - yn) / tie;
    e = mix(e, 1.05, shut) * hs.x;
    cov = smoothstep(-soft, soft, e - ax);
    fold = cos(ax / max(e, 0.01) * 6.2832 * mix(2.5, 3.5, roll) + roll * 6.0);
    // The band that ties it back.
    float tied = (1.0 - shut) * (1.0 - smoothstep(0.018, 0.018 + soft, abs(q.y + hs.y - tie * 2.0 * hs.y)));
    fold = mix(fold, -1.4, tied * near);
    if (dress == 5.0) {
      float hem = hs.y - 0.05 - 0.009 * abs(sin(q.x * 62.0));
      float fr = smoothstep(-soft, soft, q.y - hem);
      cov = max(cov, fr);
      fold = mix(fold, cos(q.x * 124.0), fr);
    }
  } else if (dress == 2.0) {
    float rod = -hs.y * 0.02 + hs.y * 0.24 * roll;
    cov = smoothstep(-soft, soft, rod - q.y);
    fold = cos(q.x * 150.0 + sin(q.y * 30.0) * 0.4);
    float brass = 1.0 - smoothstep(0.004, 0.004 + soft, abs(q.y - rod - 0.004));
    cloth = mix(cloth, vec3(0.55, 0.32, 0.09), brass * near);
    cov = max(cov, brass * near);
    // Gingham, on some.
    float check = step(0.5, fract(q.x * 26.0)) + step(0.5, fract(q.y * 26.0));
    cloth = mix(cloth, mix(vec3(0.86, 0.82, 0.74), cloth, check * 0.5), step(0.5, qPaneHash(seed + 5.0)) * near);
  } else if (dress == 3.0) {
    cov = smoothstep(-soft, soft, q.y + hs.y * (0.25 + 0.75 * roll) - 0.008 * abs(sin(q.x * 58.0)));
    thin = 0.46;
    fold = cos(q.x * 92.0);
    cloth = vec3(0.86, 0.84, 0.78);
  } else if (dress == 4.0) {
    float hem = hs.y * mix(mix(0.72, -0.2, roll), -0.92, shut);
    cov = smoothstep(-soft, soft, q.y - hem);
    fold = 0.6 - 1.6 * (1.0 - smoothstep(0.0, 0.012, q.y - hem));
    // The cord and its acorn.
    vec2 a = vec2(q.x, q.y - hem);
    float cord = (1.0 - smoothstep(0.0016, 0.0016 + soft, abs(a.x))) * step(-0.035, a.y) * step(a.y, 0.0);
    cord = max(cord, 1.0 - smoothstep(0.006, 0.006 + soft, length(a + vec2(0.0, 0.038))));
    cov = max(cov, cord * near);
  }
  cov *= 1.0 - thin;
  float shade = mix(1.0, 0.86 + 0.14 * fold, near);

  // The room behind; or, through an open door, the hall: boards running in, a warm wall with coats on it.
  vec3 room = vec3(0.42);
  if (dress == 7.0 && hs.y > 0.1) {
    float in1 = slope.y < 0.0 ? (-hs.y - p.y) / slope.y : 9.0;
    float side = slope.x > 0.0 ? (hs.x * 1.5 - p.x) / max(slope.x, 0.001) : (-hs.x * 1.5 - p.x) / min(slope.x, -0.001);
    float deep = min(min(in1, side), 0.42);
    vec2 w = p + slope * deep;
    room = in1 <= deep ? vec3(0.36, 0.2, 0.1) * (0.82 + 0.18 * step(0.12, fract(w.x * 14.0))) : side <= deep ? vec3(0.56, 0.42, 0.27) : vec3(0.72, 0.56, 0.36);
    if (in1 > deep && side > deep) {
      vec2 c = vec2(w.x + hs.x * 0.4, w.y - hs.y * 0.05);
      float coat = min(length(c * vec2(1.6, 0.62)) - 0.05, length((c - vec2(0.085, 0.01)) * vec2(1.7, 0.7)) - 0.045);
      room = mix(room, c.x < 0.045 ? vec3(0.16, 0.2, 0.32) : vec3(0.36, 0.1, 0.07), 1.0 - smoothstep(-soft, soft, coat));
      room = mix(room, vec3(0.3, 0.17, 0.08), 1.0 - smoothstep(0.006, 0.006 + soft, abs(w.y + hs.y - 0.03)));
    }
    room *= 1.15 - deep * 1.1;
  }
#ifdef Q_ROOMS
  else room = qKitRoom(n, dx, dy);
#endif
  vec3 inside = mix(c * 0.55, room * vec3(0.17, 0.17, 0.23) + vec3(0.008, 0.009, 0.02), near);

  // Something on the sill of a window nobody has hung a curtain in: a pot with a plant in it, a jug, a cat.
  if (dress == 0.0 && near > 0.0) {
    vec2 s = p + slope * 0.02 - vec2(hs.x * (roll - 0.5), -hs.y);
    float what = floor(qPaneHash(seed + 9.0) * 4.0);
    float d = 1.0;
    vec3 thing = vec3(0.35, 0.12, 0.05);
    if (what < 1.0) {
      d = max(abs(s.x) - 0.016 - 0.25 * s.y, abs(s.y - 0.018) - 0.018);
      float leaf = min(length(s - vec2(0.0, 0.058)) - 0.026, min(length(s - vec2(0.02, 0.045)), length(s - vec2(-0.021, 0.05))) - 0.018);
      thing = leaf < d ? vec3(0.05, 0.14, 0.04) : thing;
      d = min(d, leaf);
    } else if (what < 2.0) {
      d = min(length((s - vec2(0.0, 0.022)) * vec2(1.0, 0.9)) - 0.021, max(abs(s.x) - 0.01, abs(s.y - 0.048) - 0.014));
      thing = vec3(0.12, 0.24, 0.42);
    } else if (what < 3.0) {
      vec2 h = s - vec2(0.012, 0.072);
      d = min(length((s - vec2(0.0, 0.03)) * vec2(1.0, 0.72)) - 0.024, length(h) - 0.017);
      d = min(d, max(max(abs(abs(h.x) - 0.011) - 0.007 + 0.5 * (h.y - 0.012), h.y - 0.028), 0.008 - h.y));
      thing = seed > 15.0 ? vec3(0.03, 0.028, 0.035) : vec3(0.45, 0.2, 0.06);
    }
    inside = mix(inside, thing * (0.5 + 0.5 * open1 * sunny), (1.0 - smoothstep(-soft, soft, d)) * near);
  }

  // By day.
  float lit = mix(0.92, 1.28, open1 * sunny);
  vec3 o = mix(inside, cloth * shade * lit, cov);
  // The glass over it: sky from above, the lane from below, in broad streaks that lean and slide.
  vec3 r = reflect(-v, n);
  vec3 sky = mix(uSky * vec3(0.5, 0.55, 0.52), mix(uSky, uSkyTop, 0.45), smoothstep(-0.25, 0.12, r.y));
  float wide = max(0.3, hs.x * 1.5);
  float g = p.x * 0.88 + p.y * 0.46 + dot(v, R) * 0.2 + roll * 0.3;
  float band = (fract(g / wide) - 0.5) * wide;
  float streak = 1.0 - smoothstep(0.022, 0.022 + soft, abs(band));
  streak = max(streak, 1.0 - smoothstep(0.0055, 0.0055 + soft, abs(band - 0.04)));
  float fres = pow(1.0 - clamp(face, 0.0, 1.0), 3.0);
  float glint = 0.0;
  float lead = 0.0;
  if (glaze > 0.0) {
    vec2 l = glaze > 1.5 ? p / vec2(0.052, 0.06) : vec2(p.x + p.y * 0.64, p.x - p.y * 0.64) / 0.056;
    vec2 cell = floor(l);
    vec2 f = min(fract(l), 1.0 - fract(l)) * 0.056;
    lead = 1.0 - smoothstep(0.0022, 0.0022 + soft, min(f.x, f.y));
    glint = qPaneHash(cell.x * 7.0 + cell.y * 31.0 + seed) - 0.5;
    lead *= near;
  }
  bool glass = dress != 7.0 || hs.y <= 0.1;
  float refl = !glass ? 0.0 : clamp(0.07 + 0.6 * fres + (streak * 0.14 + glint * 0.24) * near, 0.0, 0.9);
  // Cloth right behind the glass shows through it more than a dark room does.
  refl *= 1.0 - 0.6 * cov;
  o = mix(o, sky, refl);
  // The head and the jambs shade it, sun or no sun.
  vec2 rim = hs - abs(p);
  o *= mix(0.6, 1.0, smoothstep(0.0, 0.035, hs.y - p.y)) * mix(0.82, 1.0, smoothstep(0.0, 0.02, rim.x));
  o *= mix(1.0, 0.68 + 0.32 * open0, sunny);
  o = mix(o, vec3(0.045, 0.047, 0.056), lead);

  // After dark the cloth is lit from behind, and now and then somebody goes past it.
  vec3 warm = cloth * mix(vec3(1.0), cloth, 0.5) * (0.62 + 0.3 * mix(1.0, fold, 0.5 * near));
  float someone = step(qPaneHash(seed + 21.0), 0.45);
  float walk = fract(uPaneTime * 0.035 + roll);
  float at = mix(-hs.x - 0.16, hs.x + 0.16, clamp(walk * 3.0, 0.0, 1.0));
  vec2 b = q - vec2(at, -0.03 + 0.006 * abs(sin(walk * 95.0)));
  float body = min(length(b) - 0.042, length((b + vec2(0.0, 0.15)) * vec2(1.25, 0.8)) - 0.085);
  float gone = 1.0 - smoothstep(-0.006, 0.012 + soft, body);
  warm *= 1.0 - 0.72 * gone * someone * near;
  room = mix(room, room * vec3(0.3, 0.26, 0.24), gone * someone * near * (1.0 - cov));
  qRoomTint = mix(room, warm, cov + thin * 0.6) * (1.0 - lead * 0.9);
  qRoomTint *= mix(0.72, 1.0, smoothstep(0.0, 0.03, min(rim.x, rim.y)));
  return o;
}
`;
