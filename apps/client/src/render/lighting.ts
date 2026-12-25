import { LAMP_COLORS } from '@qoti/art';
import type { Era } from '@qoti/content';
import { MAP_SIZE, type DistrictView } from '@qoti/sim';
import { cloudEdgeAt } from './air';
import { eraBefore, eraLightTick, eraTurnTick, type EraSource } from './eraMoment';
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  ShaderChunk,
  ShaderLib,
  UniformsLib,
  Vector4,
  type IUniform,
} from 'three';

export interface Lighting {
  sky: Color;
  sun: Color;
  sunIntensity: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
  /** Sun direction (towards the sun), roughly east at dawn and west at dusk. */
  sunDir: [number, number, number];
  /** Top of the sky gradient (sky is the horizon color, shared with the fog). */
  skyTop: Color;
  /** Cool fill light from the side opposite the sun. */
  fill: Color;
  fillIntensity: number;
  /** Tone mapping exposure. */
  exposure: number;
  /** 0 by day, 1 at full night; drives window glow and lantern strength. */
  night: number;
  /** Share of windows lit in occupied homes at this hour (busy evenings, a few night owls). */
  windowShare: number;
  /** 0 to 1, the dusk and dawn color grade (golden highlights, cool shadows). */
  warmth: number;
  /** Share of chimneys smoking at this hour (breakfast and supper fires, fewer at midday). */
  smokeShare: number;
  /** The band of color that stands between the horizon and the top of the sky (sky.ts). */
  band: Color;
  /** How far the sun's light bends round a form (`SUN_WRAP`): most when it is low. */
  wrap: number;
}

interface Key {
  hour: number;
  sky: number;
  /** The sky a hand over the horizon: rose at the ends of the day, plain blue in the middle of it. */
  band: number;
  skyTop: number;
  sun: number;
  sunI: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  fill: number;
  fillI: number;
  exposure: number;
  night: number;
  /** Golden highlights and cool shadows in the grade, strongest at dusk. */
  warmth: number;
  /** How far the light bends round a form (0 none): a low sun rakes, and grass is all sides. */
  wrap: number;
}

// The day's light, painted (docs/spec/17-presentation.md, Poster paint and Weather and hour). The sun
// is cream to gold and never white; the sky's fill is strong and blue, and the ground throws its own
// warm light back up, so shade keeps its color and an eave its glow. Sun to shade is about two to one
// at noon and wider at both ends of the day, when the sun is low, strong and orange against a shade
// that has gone blue: that contrast of colors is what gold is. A light that warms everything alike is
// brown.
const NIGHT: Omit<Key, 'hour'> = {
  sky: 0x24356a,
  band: 0x1c2c60,
  skyTop: 0x0b1333,
  // The moon is a key of its own, cool and clear on roofs, crowns and water, over a dark country: what
  // it does not reach goes deep blue, so a lamp has something to be gold against.
  sun: 0xa9c8ff,
  sunI: 1.15,
  hemiSky: 0x40589f,
  hemiGround: 0x20264c,
  hemiI: 2.2,
  fill: 0x6f86d8,
  fillI: 0.1,
  exposure: 1.3,
  night: 1,
  warmth: 0,
  wrap: 0.1,
};
/** The last hour of the night: the east goes gray blue, nothing has a shadow yet. */
const FIRST_GRAY: Omit<Key, 'hour'> = {
  sky: 0x7f93cc,
  band: 0x5a72b8,
  skyTop: 0x22357a,
  sun: 0x9fb0e0,
  sunI: 0.35,
  hemiSky: 0x5f7fd0,
  hemiGround: 0x363f72,
  hemiI: 2,
  fill: 0x7c8ee0,
  fillI: 0.12,
  exposure: 1.18,
  night: 0.78,
  warmth: 0,
  wrap: 0.2,
};
/** Sunrise: rose light on whatever stands above the hills' shadow, cold blue under it. */
const DAWN: Omit<Key, 'hour'> = {
  sky: 0xf6c9ba,
  band: 0xcdb2d6,
  skyTop: 0x7f9fdc,
  sun: 0xffa070,
  sunI: 5,
  hemiSky: 0x84a4f6,
  hemiGround: 0x7478a4,
  hemiI: 1.7,
  fill: 0x98a6ee,
  fillI: 0.16,
  exposure: 1.1,
  night: 0.2,
  warmth: 0.45,
  wrap: 0.34,
};
// A valley opens at six in the morning and its light waits at half past seven (renderer.ts,
// FIRST_LIGHT), so this is the light every new player meets: a low clean sun, long blue shadows and
// dew, bright enough to want to go out in.
const EARLY: Omit<Key, 'hour'> = {
  sky: 0xf2e6d8,
  band: 0xd3dff0,
  skyTop: 0x86b6e8,
  sun: 0xffd08e,
  sunI: 4.7,
  hemiSky: 0xabc4fb,
  hemiGround: 0xb0a48e,
  hemiI: 1.45,
  fill: 0x98b0f8,
  fillI: 0.15,
  exposure: 1,
  night: 0,
  warmth: 0.2,
  wrap: 0.24,
};
const MORNING: Omit<Key, 'hour'> = {
  sky: 0xdceaf3,
  band: 0xb9d8f0,
  skyTop: 0x74b2e6,
  sun: 0xffeabf,
  sunI: 3.4,
  hemiSky: 0xbad1ff,
  hemiGround: 0xc8b78c,
  hemiI: 1.55,
  fill: 0x9cb8ff,
  fillI: 0.15,
  exposure: 0.95,
  night: 0,
  warmth: 0.06,
  wrap: 0.1,
};
const DAY: Omit<Key, 'hour'> = {
  sky: 0xd2e6f3,
  band: 0xa6d0ee,
  skyTop: 0x5fa8e4,
  sun: 0xfff2d4,
  sunI: 3,
  hemiSky: 0xbed5ff,
  hemiGround: 0xd0bd8c,
  hemiI: 1.6,
  fill: 0x9cc0ff,
  fillI: 0.13,
  exposure: 0.93,
  night: 0,
  warmth: 0,
  wrap: 0.04,
};
const AFTERNOON: Omit<Key, 'hour'> = {
  sky: 0xe6e8dc,
  band: 0xbcd6ea,
  skyTop: 0x74b0e4,
  sun: 0xffe2a4,
  sunI: 3.7,
  hemiSky: 0xb6cdfd,
  hemiGround: 0xd2b988,
  hemiI: 1.5,
  fill: 0x9cb8ff,
  fillI: 0.15,
  exposure: 0.97,
  night: 0,
  warmth: 0.16,
  wrap: 0.14,
};
const GOLDEN: Omit<Key, 'hour'> = {
  sky: 0xffdca2,
  band: 0xf3d3b0,
  skyTop: 0x84a9e2,
  // A golden sun over a cool blue fill, so lit walls warm while the shade keeps its blue: a warm fill
  // washes both alike and the golden hour loses its separation.
  sun: 0xffb850,
  sunI: 6.2,
  hemiSky: 0x94b0f8,
  hemiGround: 0xa58c96,
  hemiI: 1.75,
  fill: 0x94a8ea,
  fillI: 0.18,
  exposure: 1.06,
  night: 0.03,
  warmth: 0.42,
  wrap: 0.3,
};
/** Sunset: copper on the tops of things, the street already blue. */
const DUSK: Omit<Key, 'hour'> = {
  sky: 0xffb486,
  band: 0xeba2a2,
  skyTop: 0x5f7ccc,
  sun: 0xff8a4a,
  sunI: 4.4,
  hemiSky: 0x86a0f2,
  hemiGround: 0x706a94,
  hemiI: 1.9,
  fill: 0x8a9ce6,
  fillI: 0.2,
  exposure: 1.1,
  night: 0.3,
  warmth: 0.6,
  wrap: 0.34,
};
/** The blue hour: the sun is gone, a rose band lies on the hills, and every window is a coal. */
const BLUE: Omit<Key, 'hour'> = {
  sky: 0xc78f9f,
  band: 0x8a80b8,
  skyTop: 0x2f4a9c,
  sun: 0xd890a0,
  sunI: 0.8,
  hemiSky: 0x6f8ee6,
  hemiGround: 0x4a4e82,
  hemiI: 2.1,
  fill: 0x7480dc,
  fillI: 0.16,
  exposure: 1.16,
  night: 0.68,
  warmth: 0.3,
  wrap: 0.25,
};
/** The table, in the order of the hours. Exported for the tests and for tuning by eye. */
export const LIGHT_KEYS: readonly Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.1, ...NIGHT },
  { hour: 5.1, ...FIRST_GRAY },
  { hour: 6, ...DAWN },
  { hour: 7.25, ...EARLY },
  { hour: 9, ...MORNING },
  { hour: 11, ...DAY },
  { hour: 14.75, ...DAY },
  { hour: 16.5, ...AFTERNOON },
  { hour: 18, ...GOLDEN },
  { hour: 19, ...DUSK },
  { hour: 20, ...BLUE },
  { hour: 21.25, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const a = new Color();
const b = new Color();

function mix(from: number, to: number, t: number): Color {
  return a.setHex(from).lerp(b.setHex(to), t).clone();
}

/** Lit windows by hour: busy evenings, a few night owls, early risers before dawn. */
const WINDOW_KEYS: [number, number][] = [
  [0, 0.42],
  [1.5, 0.28],
  [4.5, 0.2],
  [6, 0.5],
  [8, 0.3],
  [17, 0.35],
  [19, 0.72],
  [22.5, 0.72],
  [24, 0.42],
];

/**
 * Hearths lit by hour: most smoke at breakfast and supper, about a third through the middle of the
 * day, fewer late at night (banked fires); winter lights them all (effects.ts). Every chimney
 * smoking all day reads as a town on fire at noon.
 */
const SMOKE_KEYS: [number, number][] = [
  [0, 0.4],
  [5, 0.35],
  [6.5, 0.85],
  [9, 0.7],
  [11, 0.38],
  [15, 0.35],
  [17.5, 0.75],
  [19.5, 0.9],
  [22.5, 0.7],
  [24, 0.4],
];

export function smokeShareAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < SMOKE_KEYS.length - 2 && SMOKE_KEYS[i + 1]![0] <= h) i++;
  const [h0, v0] = SMOKE_KEYS[i]!;
  const [h1, v1] = SMOKE_KEYS[i + 1]!;
  return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
}

export function windowShareAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < WINDOW_KEYS.length - 2 && WINDOW_KEYS[i + 1]![0] <= h) i++;
  const [h0, v0] = WINDOW_KEYS[i]!;
  const [h1, v1] = WINDOW_KEYS[i + 1]!;
  return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
}

/**
 * Whether the window pane at a world point is lit, for a share of lit windows. The kit material's
 * night glow uses the same integer hash on the GPU (WINDOW_HASH_GLSL), so ground spill under a
 * window always matches the pane above it.
 */
export function windowLit(x: number, y: number, z: number, share: number): boolean {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const iy = Math.floor(y * 1.2);
  const n = (((ix * 73 + iz * 151 + iy * 37 + ix * iz * 7) % 101) + 101) % 101;
  return n < share * 101;
}

/** GLSL twin of windowLit: 1 when the pane at world point `p` is lit for share `s`. */
export const WINDOW_HASH_GLSL = /* glsl */ `
float qWindowLit(vec3 p, float s) {
  vec3 c = floor(vec3(p.x, p.y * 1.2, p.z));
  float v = c.x * 73.0 + c.z * 151.0 + c.y * 37.0 + c.x * c.z * 7.0;
  // Exact in float (integers well under 2^24); the half offset keeps floor() off the boundary.
  float n = v - 101.0 * floor((v + 0.5) / 101.0);
  return step(n, s * 101.0 - 0.5);
}
`;

/**
 * The sun's road: its bearing (degrees from +z toward +x; the default camera stands at about 25) and
 * its height over the horizon (degrees), by the hour. It comes up on the camera's right, so a morning
 * has a lit side and long blue shadows; it passes behind the camera about nine; from eleven on it
 * stands on the left, and it goes down there a little ahead, so the evening is seen half against the
 * light. It never turns faster than about 18 degrees an hour: the light steps every quarter of an hour
 * and a shadow that jumps is seen. The ends are low, so that a house's shadow is as long as its street.
 */
export const SUN_ROAD: readonly (readonly [hour: number, bearing: number, height: number])[] = [
  [5, 82, 4],
  [6, 71, 6.5],
  [7, 59, 13],
  [8, 45, 21],
  [9, 29, 29.5],
  [10, 11, 37.5],
  [11, -7, 43],
  [12, -24, 46.5],
  [13, -40, 46.5],
  [14, -54, 43],
  [15, -67, 36.5],
  [16, -79, 28.5],
  [17, -90, 19.5],
  [18, -99, 11],
  [19, -107, 5.5],
  [20, -114, 3.5],
  [21, -120, 3.5],
];

/** The sun's bearing and height (degrees) at an hour, smooth through every stop of its road. */
export function sunAt(hour: number): { bearing: number; height: number } {
  const road = SUN_ROAD;
  const h = Math.min(road[road.length - 1]![0], Math.max(road[0]![0], hour));
  let i = 0;
  while (i < road.length - 2 && road[i + 1]![0] <= h) i++;
  const p0 = road[Math.max(0, i - 1)]!;
  const p1 = road[i]!;
  const p2 = road[i + 1]!;
  const p3 = road[Math.min(road.length - 1, i + 2)]!;
  const t = (h - p1[0]) / (p2[0] - p1[0]);
  const spline = (k: 1 | 2): number =>
    0.5 *
    (2 * p1[k] +
      (p2[k] - p0[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
      (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
  return { bearing: spline(1), height: spline(2) };
}

function daySun(hour: number): [number, number, number] {
  const { bearing, height } = sunAt(hour);
  const el = (height * Math.PI) / 180;
  const az = (bearing * Math.PI) / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}

/**
 * The edge of the hills' shadow, at both ends of the day: the world height the line between shade and
 * sun stands at over the middle of the valley. At dawn it comes down (the hills first, then the tower
 * and the roofs, then the street); in the evening it goes back up the same way. `soft` is half the
 * line's own depth in tiles, 0 while the sun is clear of the hills. Pure.
 */
export function sunLineAt(hour: number): { height: number; soft: number } {
  const h = ((hour % 24) + 24) % 24;
  const line = h < 12 ? 15 - (h - 5) * 11 : (h - 18.75) * 9.5 - 2.5;
  if (h < 4.5 || h > 21 || line < -2.4) return { height: -20, soft: 0 };
  return { height: Math.min(16, line), soft: 0.9 };
}

/** What the night's light takes from the moon (render/moon.ts): its direction, strength and warmth. */
export interface MoonLight {
  /** Toward the night's key light (unit). */
  dir: [number, number, number];
  /** 0 no moon up (or a new one) to 1 a full moon risen. */
  light: number;
  /** 0 to 1: a harvest moon's honey in the light. */
  warm: number;
}

/** The harvest moon's light, at full warmth. */
const HARVEST_LIGHT = 0xe2cfa6;

/**
 * Light colors and sun direction for an hour of the day (fractional hours are fine). With a
 * `moon`, the night's key comes from the moon's side and follows its phase, gently (a fifth darker
 * with no moon up, an eighth brighter under a full one); without, the night is as it always was.
 */
export function lightingAt(hour: number, moon?: MoonLight): Lighting {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < LIGHT_KEYS.length - 2 && LIGHT_KEYS[i + 1]!.hour <= h) i++;
  const k0 = LIGHT_KEYS[i]!;
  const k1 = LIGHT_KEYS[i + 1]!;
  const t = (h - k0.hour) / (k1.hour - k0.hour);
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  // At night the "sun" is the moon, from its own side of the sky but high, so shadows stay short.
  const day = h >= 5 && h <= 20.5;
  const night = lerp(k0.night, k1.night);
  const sun = mix(k0.sun, k1.sun, t);
  let sunIntensity = lerp(k0.sunI, k1.sunI);
  let hemiIntensity = lerp(k0.hemiI, k1.hemiI);
  // The sun hands over to the moon through a moment with neither: the last of one is gone before the
  // other has come up, so no shadow ever swings from one side of a street to the other.
  sunIntensity *= day ? 1 - ramp(h, 20, 20.5) : h > 12 ? ramp(h, 20.5, 21.75) : 1 - ramp(h, 3.75, 5);
  if (moon && !day) {
    // A full moon riding high is worth more than twice no moon at all, and the sky it lights is a
    // little brighter too.
    sunIntensity *= 1 + night * (-0.5 + 0.8 * moon.light);
    hemiIntensity *= 1 + night * (-0.1 + 0.16 * moon.light);
    sun.lerp(b.setHex(HARVEST_LIGHT), 0.55 * moon.warm * moon.light * night);
  }
  return {
    sky: mix(k0.sky, k1.sky, t),
    band: mix(k0.band, k1.band, t),
    sun,
    sunIntensity,
    hemiSky: mix(k0.hemiSky, k1.hemiSky, t),
    hemiGround: mix(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity,
    sunDir: day ? daySun(h) : (moon?.dir ?? [0, 1.2, 0.45]),
    skyTop: mix(k0.skyTop, k1.skyTop, t),
    fill: mix(k0.fill, k1.fill, t),
    fillIntensity: lerp(k0.fillI, k1.fillI),
    exposure: lerp(k0.exposure, k1.exposure),
    night,
    windowShare: windowShareAt(h),
    warmth: lerp(k0.warmth, k1.warmth),
    wrap: lerp(k0.wrap, k1.wrap),
    smokeShare: smokeShareAt(h),
  };
}

/**
 * The hour's light under a cloud (`over`, 0 clear to 1 a storm's lid): the sky and everything it lends its
 * color to, the haze and the shade, go to slate, darker toward the top, and a low sun loses its fire. A
 * storm at sunset is not a pink one.
 */
export function underCloud(l: Lighting, over: number): Lighting {
  const k = Math.min(1, Math.max(0, (over - 0.45) / 0.55)) * 0.85;
  if (k <= 0) return l;
  const slate = (c: Color, dim: number): Color => {
    const y = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * dim;
    return c.clone().lerp(new Color(y * 0.86, y * 0.99, y * 1.24), k);
  };
  const day = 1 - 0.5 * l.night;
  return {
    ...l,
    sky: slate(l.sky, 1 - 0.18 * day),
    band: slate(l.band, 1 - 0.38 * day),
    skyTop: slate(l.skyTop, 1 - 0.3 * day),
    sun: slate(l.sun, 1),
    hemiSky: slate(l.hemiSky, 1),
    warmth: l.warmth * (1 - 0.8 * k),
  };
}

/**
 * The warm haze follows the view, as in the concept (B: near at about 0.93 and far at about
 * 4.2 times the camera's distance to what it looks at), so a close street and a wide valley get
 * the same depth of air. The fog's color is the lighting's horizon (`sky`).
 */
/** How far the haze reaches when the camera stands in the street looking out. */
export const HORIZON_HAZE = 430;
/** At street level by day the haze's color leans this far toward a pale air (renderer.ts). */
export const STREET_AIR = 0.3;

export function hazeFor(distance: number, fog = 0, horizon = 0): { near: number; far: number } {
  // At street level the gaze lifts to the horizon (`horizon` 0 to 1): the haze opens out so
  // the far valley shows, softened, instead of a wall of haze a few dozen tiles off.
  const h = Math.min(1, Math.max(0, horizon));
  const near = distance * 0.93 + h * 6;
  const far = distance * 4.2 + 20 + h * Math.max(0, HORIZON_HAZE - distance * 4.2 - 20);
  if (fog <= 0) return { near, far };
  // A fog day closes the view in world distance, not in multiples of the camera's: a street
  // close up keeps its contrast with the rooftops beyond going soft, and a wide view fills with
  // fog. Before, both ends were pulled in by the same share at every zoom (and the final pass laid
  // a flat wash over the screen), so even the nearest camera stood in a tan cloud.
  const k = Math.min(1, fog);
  // (The bank on the ground does most of the hiding, AIR_FOG; this only sends the country beyond it off.)
  const nearFog = Math.min(near, 6 + distance * 0.55);
  const farFog = Math.min(far, 70 + distance * 1.9);
  return { near: near + (nearFog - near) * k, far: far + (farFog - far) * k };
}

/**
 * `?debug&era=old|steam|bright` pins every lamp's era for review (the same switch pins the kits'
 * era); otherwise a lamp's light follows its own piece, its district and the valley (`lampEraAt`).
 */
export const LAMP_ERA_PIN: Era | null = ((): Era | null => {
  if (typeof location === 'undefined') return null;
  const q = new URLSearchParams(location.search);
  const e = q.get('era');
  return q.has('debug') && (e === 'old' || e === 'steam' || e === 'bright') ? e : null;
})();

/**
 * The era of a light that belongs to no place (a window's spill, a shop's door lamp, a showcase):
 * the pin, else the one era its def lists, else the Old Age's candle.
 */
export function lampEra(eras?: readonly Era[]): Era {
  if (LAMP_ERA_PIN) return LAMP_ERA_PIN;
  return eras?.length === 1 ? eras[0]! : 'old';
}

/** The lamp color (sRGB hex) for a def's eras. */
export function lampColor(eras?: readonly Era[]): number {
  return LAMP_COLORS[lampEra(eras)];
}

/**
 * The era the valley's lamps burn at `tick`: the valley's own from `eraLightTick`, the era before it
 * until then. Pure in the Mirror's views and the tick, so both seats and a seat joining later agree.
 */
export function valleyLampEra(src: EraSource, tick: number): Era {
  if (LAMP_ERA_PIN) return LAMP_ERA_PIN;
  const turned = eraTurnTick(src);
  const era = src.era.value;
  if (turned === null || !era) return 'old';
  if (tick >= eraLightTick(turned)) return era.era;
  return eraBefore(era.era);
}

/**
 * The era a district's lamps burn, given the valley's (`valleyLampEra`): its style's era once it
 * has a style, so a district styled Brick Terrace is gas-lit and one kept in an Old Age style stays
 * on candle gold; an old town keeps the old light whatever its style; a district with no style
 * burns the valley's. It changes when the style is chosen (one batched change): the view does not
 * say what a district burned before a restyle, so there is nothing true to hold until the builders
 * finish.
 */
export function districtLampEra(d: Pick<DistrictView, 'era' | 'policy' | 'style'>, valley: Era): Era {
  if (LAMP_ERA_PIN) return LAMP_ERA_PIN;
  if (d.policy === 'old-town') return 'old';
  return d.style === null ? valley : d.era;
}

/** The lamp eras of a town: the valley's, each district's, and which district a tile is in. */
export interface LampTown {
  valley: Era;
  /** By district id (the `district` layer's byte); a district not listed burns the valley's. */
  districts: ReadonlyMap<number, Era>;
  /** The `district` layer (a byte a tile, 0 none), or none before the layer exists. */
  layer: ArrayLike<number> | undefined;
  /** Changes exactly when any lamp's era may (the valley's era and each district's). */
  key: string;
}

/** What `lampTown` reads of the Mirror (the Mirror itself satisfies it). */
export interface LampTownSource extends EraSource {
  readonly districts: { readonly value: readonly Pick<DistrictView, 'id' | 'era' | 'policy' | 'style'>[] };
  readonly layers: { readonly district?: ArrayLike<number> };
}

/** The town's lamp eras at `tick`. */
export function lampTown(src: LampTownSource, tick: number): LampTown {
  const valley = valleyLampEra(src, tick);
  const districts = new Map<number, Era>();
  let key: string = valley;
  for (const d of src.districts.value) {
    const e = districtLampEra(d, valley);
    districts.set(d.id, e);
    if (e !== valley) key += `|${d.id}${e}`;
  }
  return { valley, districts, layer: src.layers.district, key };
}

/** A town with no districts, every lamp in the pin's era or the Old Age (showcases, tests). */
export const NO_LAMP_TOWN: LampTown = {
  valley: LAMP_ERA_PIN ?? 'old',
  districts: new Map(),
  layer: undefined,
  key: LAMP_ERA_PIN ?? 'old',
};

/** The era of the place at world (x, z): its district's, else the valley's. */
export function placeEraAt(town: LampTown, x: number, z: number): Era {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  if (!town.layer || tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return town.valley;
  const id = town.layer[tz * MAP_SIZE + tx] ?? 0;
  return (id ? town.districts.get(id) : undefined) ?? town.valley;
}

/**
 * The era a lamp at world (x, z) burns: the pin; else its own, when its def is a piece of one era (a
 * gas lamp burns gas in an Old Age street); else its district's, else the valley's.
 */
export function lampEraAt(town: LampTown, x: number, z: number, eras?: readonly Era[]): Era {
  if (LAMP_ERA_PIN) return LAMP_ERA_PIN;
  if (eras?.length === 1) return eras[0]!;
  return placeEraAt(town, x, z);
}

// --- Haze with height ------------------------------------------------------------------

/**
 * The haze's shared uniforms. Every material that fogs goes through three's fog chunks, which
 * `installHazeChunks` patches once at startup; these uniforms reach every one of those materials
 * with no edit in their files (`HAZE_UNIFORMS` below). All zero is plain fog, as before V3C.
 * - `terms`: x how much the fog thins at height (0 to 1), y the valley floor's world height, z the
 *   height over which it thins, w how thick a fog day's bank is (0 none).
 * - `adds`: x the river's dawn mist (0 to 1), y the chimneys' winter evening haze (0 to 1), z the top of a
 *   fog day's bank (tiles over the floor), w unused.
 * - `town`: the chimneys' haze center (xz, world) and radius (z), w unused.
 * - `river`: the river's nearness over the valley (`RIVER_HAZE_SIZE` square, 1 on the water fading to
 *   0 some tiles away), written by the water layer with `setRiverHaze`.
 */
export interface HazeUniforms {
  terms: { value: Vector4 };
  adds: { value: Vector4 };
  town: { value: Vector4 };
  river: { value: DataTexture };
}

/** Texels a side of the river's nearness map (3 tiles a texel on a 192-tile valley). */
export const RIVER_HAZE_SIZE = 64;

/**
 * A uniform value shared by reference: three clones every material's uniforms when it compiles
 * (`UniformsUtils.cloneUniforms` calls `clone()`), so the value's clone is itself, and a change to it
 * reaches every program that holds it.
 */
function shared<T extends { clone(): unknown }>(v: T): T {
  v.clone = () => v;
  return v;
}

function riverTexture(): DataTexture {
  const t = new DataTexture(
    new Uint8Array(RIVER_HAZE_SIZE * RIVER_HAZE_SIZE),
    RIVER_HAZE_SIZE,
    RIVER_HAZE_SIZE,
    RedFormat,
  );
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return shared(t);
}

/** The one set of haze uniforms (module-wide, like the fog chunks it feeds). */
export const HAZE: HazeUniforms = {
  terms: { value: shared(new Vector4(0, 0, 0, 0)) },
  adds: { value: shared(new Vector4(0, 0, 0, 0)) },
  town: { value: shared(new Vector4(0, 0, 1, 0)) },
  river: { value: riverTexture() },
};

/** Writes the river's nearness map (`RIVER_HAZE_SIZE` squared, 0 to 255, row by row in z). */
export function setRiverHaze(haze: HazeUniforms, data: Uint8Array): void {
  const t = haze.river.value;
  (t.image.data as Uint8Array).set(data.subarray(0, RIVER_HAZE_SIZE * RIVER_HAZE_SIZE));
  t.needsUpdate = true;
}

/** How much the fog thins at the top of the height span, and the span in world units. *(tune)* */
export const HAZE_LIFT = 0.55;
export const HAZE_SPAN = 6;

/**
 * The haze's time terms for an hour, a season blend and a count of hearths: the river's mist from
 * before dawn to mid morning, and a town of many chimneys hazing over on winter evenings. Pure, so
 * it is the same on every frame drawn at one light step.
 */
export function hazeTermsAt(
  hour: number,
  winter: number,
  hearths: number,
): { river: number; chimney: number } {
  const h = ((hour % 24) + 24) % 24;
  // Mist on the water: rises at 4:30, thickest from 5:30 to 7, gone by 10.
  const river = ramp(h, 4.5, 5.5) * (1 - ramp(h, 7, 10));
  // Hearth smoke on a still winter evening: from 16:00, thickest 18:30 to 22, thinning by 1:00.
  const evening = h >= 12 ? ramp(h, 16, 18.5) * (1 - ramp(h, 22, 25)) : 1 - ramp(h + 24, 22, 25);
  const town = Math.min(1, Math.max(0, (hearths - 12) / 60));
  return { river: river * 0.32, chimney: Math.round(evening * winter * town * 0.5 * 32) / 32 };
}

function ramp(x: number, a: number, b: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// --- The air (render/air.ts): cloud shadows, mist, light shafts and the rainbow -----------

/**
 * The air's shared uniforms, set on the light step by the renderer (render/air.ts gives the
 * terms), reaching every lit and fogging material through the patched chunks, as the haze's do.
 * - `AIR`: x the low mist (0 to 1), y the light shafts, z the rainbow, w unused.
 * - `AIR_SUN`: xyz toward the sun (the moon at night), w the height of the sun's disc (its sine).
 * - `CLOUD`: xy the cloud shadows' drift (in `CLOUD_MAP`'s texture units), z the share of the sun
 *   they take at most (0: none, and the lights chunk skips them), w the share of the valley covered.
 */
export const AIR = { value: shared(new Vector4(0, 0, 0, 0)) };
export const AIR_SUN = { value: shared(new Vector4(0, 1, 0, 0)) };
export const CLOUD = { value: shared(new Vector4(0, 0, 0, 0.5)) };

/**
 * The low sun: `SUN_LINE` is the edge of the hills' shadow (`sunLineAt`): xy how fast it rises toward
 * the sun over the ground (tiles of height a tile), z its height over the middle of the valley, w 1 over
 * its softness (0: the sun is clear of the hills). `SUN_BEND` x is how far its light bends round a form;
 * y to w are the edge of a shower's cloud on the land (render/air.ts `cloudEdgeAt`): where it stands along
 * the wind, the share of the sun it takes (negative: the shade lies downwind) and the wind's angle.
 */
export const SUN_LINE = { value: shared(new Vector4(0, 0, 0, 0)) };
export const SUN_BEND = { value: shared(new Vector4(0, 0, 0, 0)) };
/** A shower in the sky (sky.ts): x its shelf coming, y the shower gone over the hills, zw the wind's way. */
export const SKY_SHOWER = { value: new Vector4(0, 0, 1, 0) };

/** Sets a shower's cloud, on the land and in the sky, for a wind that blows toward `angle` (radians, xz). */
export function applyShower(w: { shelf: number; gone: number; look: { rain: number } }, angle: number): void {
  const e = cloudEdgeAt(w);
  SUN_BEND.value.y = e.along;
  SUN_BEND.value.z = e.shade * e.side;
  SUN_BEND.value.w = angle;
  SKY_SHOWER.value.set(w.shelf, w.gone, Math.cos(angle), Math.sin(angle));
}

/** The color of mist and fog (rgb, linear), by the hour (`mistColorAt`). */
export const MIST_COLOR = { value: shared(new Vector4(0.6, 0.66, 0.72, 0)) };
/** How fast the hills' shadow rises toward the sun: the far side of the valley has its light first. */
export const SUN_LINE_SLOPE = 0.03;

/** The sky's band over the horizon (`Lighting.band`), for the dome and for the water that mirrors it. */
export const SKY_BAND = { value: new Color(0xa6d0ee) };
/** Where each of the sky's three paints gives way to the one over it, by the climb of a ray (the sine of it). */
export const SKY_STOPS = { band: [0.015, 0.15], top: [0.09, 0.46] } as const;
const stop = ([from, to]: readonly [number, number]): string => `smoothstep(${from}, ${to}, up)`;
/**
 * The sky's gradient: the horizon, a band a hand above it, the top. The dome (layers/sky.ts) and the water
 * (layers/water.ts) lay the same one. Wants `uBand` and `uSkyTop`.
 */
export const SKY_PAINTS_GLSL = /* glsl */ `
vec3 qSkyPaints(vec3 foot, float up) {
  return mix(mix(foot, uBand, ${stop(SKY_STOPS.band)}), uSkyTop, ${stop(SKY_STOPS.top)});
}
`;
/** How high a fog day's bank stands over the valley floor (tiles, before its heaps and hollows). */
export const FOG_BANK_TOP = 3.4;
/** How far under its light the sun's disc hangs (degrees), so that it goes down behind the hills. */
const DISC_DROP = 4.2;

/** Sets the low sun's terms for a light step. */
export function applySun(l: Lighting, hour: number): void {
  const line = sunLineAt(hour);
  const [x, , z] = l.sunDir;
  const k = SUN_LINE_SLOPE / Math.max(1e-3, Math.hypot(x, z));
  SUN_LINE.value.set(x * k, z * k, line.height, line.soft > 0 ? 1 / line.soft : 0);
  SUN_BEND.value.x = l.wrap;
  SKY_BAND.value.copy(l.band);
  const m = mistColorAt(l, line);
  MIST_COLOR.value.set(m.r, m.g, m.b, 0);
}

/**
 * The color of mist and fog under a light: a cold blue gray while the hills still shade the valley, the
 * horizon's own pale gold once the sun is on it, and only a paler dark by night.
 */
export function mistColorAt(l: Lighting, line: { height: number; soft: number }): Color {
  const lit = line.soft > 0 ? 1 - ramp(line.height, -1, 5) : 1 - ramp(l.night, 0.1, 0.5);
  const sky = l.hemiSky;
  const gray = 0.2126 * sky.r + 0.7152 * sky.g + 0.0722 * sky.b;
  const k = 0.3 * l.hemiIntensity * (1 - 0.35 * l.night);
  const cool = new Color(sky.r * 0.6 + gray * 0.4, sky.g * 0.6 + gray * 0.4, sky.b * 0.6 + gray * 0.4);
  return cool.multiplyScalar(k).lerp(l.sky, 0.92 * lit);
}

/** How high the sun's disc stands (the sine of it) at an hour: a little lower than its light. */
export function sunDiscAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  // Under the hills by a quarter to eight in the evening, up from behind them by six in the morning.
  const under = Math.max(0, h - 19) * 5 + Math.max(0, 6 - h) * 5;
  return Math.sin(
    ((sunAt(h).height - DISC_DROP * Math.min(1, 12 / Math.max(1, sunAt(h).height)) - under) * Math.PI) / 180,
  );
}

/** Texels a side of the cloud map (tiles once every `1 / CLOUD_SCALE` tiles of the valley). */
export const CLOUD_MAP_SIZE = 128;
/** The cloud map's repeats a tile: one cloud field every 140 tiles (patches some 30 to 60 across). */
export const CLOUD_SCALE = 0.0072;

/**
 * A tiling cloud field (value noise in four octaves, 0 to 255), built once, the same on every laptop
 * (an integer hash, no random). Its blobs are cloud shadows on the ground and wisps of mist.
 */
export function cloudField(size = CLOUD_MAP_SIZE): Uint8Array {
  const out = new Uint8Array(size * size);
  const lattice = (cells: number, salt: number): Float32Array => {
    const v = new Float32Array(cells * cells);
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) {
        let h = Math.imul(i + 0x9e37 + salt * 131, 0x85ebca6b) ^ Math.imul(j + 0x7f4a + salt, 0xc2b2ae35);
        h ^= h >>> 15;
        h = Math.imul(h, 0x2c1b3c6d);
        h ^= h >>> 12;
        v[j * cells + i] = (h >>> 0) / 4294967296;
      }
    return v;
  };
  const octaves = [
    { cells: 4, w: 0.5 },
    { cells: 8, w: 0.27 },
    { cells: 16, w: 0.15 },
    { cells: 32, w: 0.08 },
  ].map((o, k) => ({ ...o, v: lattice(o.cells, k + 1) }));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (const o of octaves) {
        const fx = (x / size) * o.cells;
        const fy = (y / size) * o.cells;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        let tx = fx - ix;
        let ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        const at = (i: number, j: number): number => o.v[(j % o.cells) * o.cells + (i % o.cells)]!;
        const a0 = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx;
        const a1 = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
        sum += (a0 + (a1 - a0) * ty) * o.w;
      }
      out[y * size + x] = Math.round(Math.min(1, Math.max(0, sum)) * 255);
    }
  return out;
}

function cloudTexture(): DataTexture {
  const t = new DataTexture(cloudField(), CLOUD_MAP_SIZE, CLOUD_MAP_SIZE, RedFormat);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return shared(t);
}

export const CLOUD_MAP = { value: cloudTexture() };

// What stands between the sun and a view-space point: the hills (the line of first and last light, its
// edge broken as a ridge's is) and the clouds (soft-edged blobs drifting downwind, two layers of the
// field at different scales so the shapes change as they go).
const CLOUD_PARS = /* glsl */ `
#ifndef Q_CLOUD_DECL
#define Q_CLOUD_DECL
uniform vec4 qCloud;
uniform sampler2D qCloudMap;
#endif
uniform vec4 qSunLine;
uniform vec4 qSunBend;
// How far the light in hand bends round a form: the sun's by its height, no other light's.
float qBend = 0.0;
// How wet the surface shines (0 dry), set by a material before the lights are gathered; and whether the
// light in hand is the one it shines toward.
float qGloss = 0.0;
float qSunShine = 0.0;
// The sun on a wet surface as a painter lays it: a broad pale sheen and a bright core, two flat tones.
float qWetShine( vec3 n, vec3 v, vec3 l ) {
  float h = dot( n, normalize( v + l ) ) * step( 0.0, dot( n, l ) );
  return smoothstep( 0.90, 0.965, h ) * 0.1 + smoothstep( 0.978, 0.992, h ) * 0.34;
}
vec3 qCloudSun( vec3 viewPos ) {
  if ( qCloud.z <= 0.0 && qSunLine.w <= 0.0 && qSunBend.z == 0.0 ) return vec3( 1.0 );
  vec3 w = ( viewPos - viewMatrix[3].xyz ) * mat3( viewMatrix );
  float sun = 1.0;
  if ( qSunLine.w > 0.0 ) {
    float ridge = texture2D( qCloudMap, vec2( dot( w.xz, vec2( -qSunLine.y, qSunLine.x ) ) * 0.2, 0.37 ) ).r - 0.5;
    float line = qSunLine.z + dot( w.xz - ${(MAP_SIZE / 2).toFixed(1)}, qSunLine.xy ) + ridge * 4.0;
    sun = smoothstep( -1.0, 1.0, ( w.y - line ) * qSunLine.w );
  }
  if ( qSunBend.z != 0.0 ) {
    // A shower's cloud comes over, or leaves: its shade has a ragged edge some thirty tiles deep.
    vec2 blows = vec2( cos( qSunBend.w ), sin( qSunBend.w ) );
    float rag = texture2D( qCloudMap, w.xz * 0.011 + 0.19 ).r - 0.5;
    float past = ( dot( w.xz - ${(MAP_SIZE / 2).toFixed(1)}, blows ) - qSunBend.y ) * sign( qSunBend.z ) + rag * 70.0;
    sun *= 1.0 - abs( qSunBend.z ) * ( 1.0 - smoothstep( -16.0, 16.0, past ) );
  }
  if ( qCloud.z <= 0.0 ) return vec3( sun );
  float a = texture2D( qCloudMap, w.xz * ${CLOUD_SCALE.toFixed(4)} + qCloud.xy ).r;
  float b = texture2D( qCloudMap, w.xz * ${(CLOUD_SCALE * 2.3).toFixed(4)} + qCloud.xy * 1.7 + 0.37 ).r;
  float v = a * 0.8 + b * 0.2;
  // The field's values spread about 0.25 to 0.75: cover picks the share under cloud. A clear step
  // from sun to shade (a soft edge a few tiles wide), the shade a touch cool, the gaps a touch warm,
  // so a part-cloudy valley breathes.
  float edge = 0.75 - qCloud.w * 0.5;
  float c = smoothstep( edge - 0.035, edge + 0.035, v );
  vec3 shade = vec3( 1.0 ) - qCloud.z * vec3( 1.0, 0.97, 0.9 );
  vec3 gap = vec3( 1.0 ) + qCloud.z * vec3( 0.1, 0.07, 0.02 );
  return mix( gap, shade, c ) * sun;
}
`;

/**
 * The air in the fog chunk, after the haze: the low mist (lying on the water and the low ground,
 * in wisps, thicker with distance), light shafts (painted streaks fanning from the sun through the
 * haze, strongest looking toward it) and the rainbow (42 degrees round the point opposite the sun,
 * in the air some way out: the camera looks down on the valley, so the bow is mostly seen
 * against the land, as from a hill).
 */
const AIR_FOG = /* glsl */ `
  if ( qAir.x + qAir.y + qAir.z + qHazeTerms.w > 0.0 ) {
    vec3 qAirRay = vQHazeWorld - cameraPosition;
    float qAirLen = length( qAirRay );
    vec3 qAirDir = qAirRay / max( qAirLen, 0.001 );
    if ( qAir.x + qHazeTerms.w > 0.0 ) {
      // Mist and fog are banks with a top: a point is hidden by how much of the look at it runs under
      // that top, so roofs, crowns and the tower stand out of it and a bank fills its hollow.
      float qNear = texture2D( qHazeRiver, vQHazeWorld.xz / ${MAP_SIZE.toFixed(1)} ).r;
      float qWisp = texture2D( qCloudMap, vQHazeWorld.xz * 0.021 + qCloud.xy * 3.0 + vec2( 0.21, 0.63 ) ).r;
      float qWisp2 = texture2D( qCloudMap, vQHazeWorld.xz * 0.067 - qCloud.xy * 2.0 + vec2( 0.57, 0.11 ) ).r;
      float qHeap = qWisp * 0.65 + qWisp2 * 0.35;
      float qEyeY = cameraPosition.y - qHazeTerms.y;
      float qPtY = vQHazeWorld.y - qHazeTerms.y;
      // Dawn's lies along the river and spills over the low meadows in tongues with clear air between
      // them; a fog day's is over all.
      float qTopM = 0.6 + 1.7 * qHeap * ( 0.35 + 0.65 * qNear );
      float qTopF = qHazeAdds.z * ( 0.55 + 0.9 * qHeap );
      float qLyingM = qAir.x * smoothstep( 0.52, 0.94, qNear * 0.72 + ( qHeap - 0.5 ) * 1.5 );
      vec2 qTop = vec2( qTopM, max( qTopF, 0.01 ) );
      vec2 qLowEnd = vec2( min( qEyeY, qPtY ) );
      vec2 qUnder = qAirLen * clamp( ( qTop - qLowEnd ) / max( abs( qEyeY - qPtY ), 0.05 ), 0.0, 1.0 );
      vec2 qDeep = clamp( ( qTop - qPtY ) / qTop, 0.0, 1.0 ) * smoothstep( qTop, qTop + 9.0, vec2( qEyeY ) );
      float qMist = ( 1.0 - exp( - qDeep.x * 0.95 - qUnder.x * 0.035 ) ) * qLyingM * 0.86;
      float qFog = 1.0 - exp( - ( qDeep.y * ( 0.55 + 1.1 * smoothstep( 0.3, 0.62, qHeap ) ) + max( qUnder.y - 3.0, 0.0 ) * 0.045 ) * qHazeTerms.w );
      // Its body is the shade's color and its crest takes the hour's light.
      vec3 qMistCol = qMistColor.rgb * ( 0.86 + 0.24 * clamp( qPtY / max( qTop.x, qTop.y * qHazeTerms.w ), 0.0, 1.0 ) + 0.3 * ( qHeap - 0.5 ) );
      qMistCol *= mix( vec3( 1.0 ), vec3( 0.82, 0.87, 0.93 ), qHazeTerms.w );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, qMistCol, clamp( max( qMist, qFog ), 0.0, 0.86 ) );
    }
    if ( qAir.y > 0.0 ) {
      vec3 qS = normalize( qAirSun.xyz );
      vec3 qU = normalize( cross( qS, vec3( 0.0, 1.0, 0.0 ) ) + vec3( 0.0, 0.0, 1e-4 ) );
      vec3 qV = cross( qU, qS );
      float qAng = atan( dot( qAirDir, qV ), dot( qAirDir, qU ) );
      float qRays = texture2D( qCloudMap, vec2( qAng * 0.9, 0.5 ) ).r * 0.7 + texture2D( qCloudMap, vec2( qAng * 2.3, 0.15 ) ).r * 0.3;
      qRays = smoothstep( 0.45, 0.72, qRays );
      // Seen from a lane, looking out: from above they would only wash warm over the blue of the shade.
      float qToward = pow( max( dot( qAirDir, qS ) * 0.5 + 0.5, 0.0 ), 2.0 ) * ( 1.0 - 0.9 * smoothstep( 0.12, 0.45, - qAirDir.y ) );
      float qAirK = smoothstep( 8.0, 60.0, vFogDepth ) * ( 1.0 - smoothstep( 0.5, 4.0, vQHazeWorld.y - qHazeTerms.y ) * 0.6 );
      gl_FragColor.rgb += fogColor * vec3( 1.0, 0.86, 0.62 ) * qRays * qToward * qAirK * qAir.y * 0.34;
    }
    if ( qAir.z > 0.0 ) {
      float qCos = dot( qAirDir, -normalize( qAirSun.xyz ) );
      float qDeg = degrees( acos( clamp( qCos, -1.0, 1.0 ) ) );
      float qX = ( qDeg - 40.4 ) / 2.2;
      float qBand = smoothstep( -0.15, 0.3, qX ) * smoothstep( 1.15, 0.7, qX );
      // Violet inside to red outside (a hue wheel from 0.75 down to 0).
      vec3 qSpec = clamp( abs( fract( ( 1.0 - qX ) * 0.75 + vec3( 0.0, 2.0 / 3.0, 1.0 / 3.0 ) ) * 6.0 - 3.0 ) - 1.0, 0.0, 1.0 );
      float qInside = ( 1.0 - smoothstep( 32.0, 40.5, qDeg ) ) * 0.05;
      gl_FragColor.rgb += ( qSpec * qBand * 0.17 + vec3( qInside ) ) * qAir.z * smoothstep( 18.0, 70.0, vFogDepth ) * fogColor * 1.6;
    }
  }
`;

const FOG_PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vQHazeWorld;
#endif
`;

// The world position from the view-space one (a rigid view matrix: w = R^T (mv - t)), so instanced
// and batched meshes need nothing of their own.
const FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vQHazeWorld = (mvPosition.xyz - viewMatrix[3].xyz) * mat3(viewMatrix);
#endif
`;

const FOG_PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vQHazeWorld;
  uniform vec4 qHazeTerms;
  uniform vec4 qHazeAdds;
  uniform vec4 qHazeTown;
  uniform sampler2D qHazeRiver;
  uniform vec4 qAir;
  uniform vec4 qAirSun;
  uniform vec4 qMistColor;
  #ifndef Q_CLOUD_DECL
  #define Q_CLOUD_DECL
  uniform vec4 qCloud;
  uniform sampler2D qCloudMap;
  #endif
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;

// The fog thins with height above the valley floor (far views only: the fog's near distance
// follows the camera's, so a street close-up is untouched), and thickens low over the river at dawn
// and over a town of many chimneys on winter evenings. Unset uniforms (a shader material that never
// asked for them) are zero: plain fog.
const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    float qHzUp = clamp( ( vQHazeWorld.y - qHazeTerms.y ) / max( qHazeTerms.z, 0.001 ), 0.0, 1.0 );
    fogFactor *= 1.0 - qHazeTerms.x * smoothstep( 50.0, 110.0, fogNear ) * qHzUp * ( 2.0 - qHzUp );
    if ( qHazeAdds.x + qHazeAdds.y > 0.0 ) {
      float qHzLow = ( 1.0 - qHzUp ) * smoothstep( 25.0, 70.0, fogNear ) * smoothstep( fogNear * 0.3, fogNear * 1.2, vFogDepth );
      float qHzRiver = qHazeAdds.x > 0.0 ? pow( texture2D( qHazeRiver, vQHazeWorld.xz / ${MAP_SIZE.toFixed(1)} ).r, 2.0 ) * qHazeAdds.x : 0.0;
      float qHzTown = qHazeAdds.y * ( 1.0 - smoothstep( qHazeTown.z * 0.5, qHazeTown.z * 1.3, distance( vQHazeWorld.xz, qHazeTown.xy ) ) );
      fogFactor += ( 1.0 - fogFactor ) * clamp( qHzRiver + qHzTown, 0.0, 0.6 ) * qHzLow;
    }
  #endif
  #ifdef Q_FAR_LAND
    // The hills beyond the valley never quite dissolve: ridge behind ridge, each paler than the last.
    fogFactor = min( fogFactor, 0.5 + 0.36 * ( 1.0 - exp( - vFogDepth / 330.0 ) ) );
  #endif
  // Air is blue before it is white: the middle distance cools first, then pales into the horizon.
  vec3 qAirColor = mix( fogColor * vec3( 0.72, 0.89, 1.06 ), fogColor, smoothstep( 0.25, 0.95, fogFactor ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, qAirColor, fogFactor );
  ${AIR_FOG}
#endif
`;

// --- The moon's light mutes color ---------------------------------------------------------

/**
 * How the moon and the night sky light the valley, one shared uniform for every lit material
 * (`installHazeChunks` adds it with the haze's): x how far moonlit color goes to the moon's grey (0
 * by day), y the luma (linear) above which a moonlit surface is held back, z how hard. Lamplight,
 * windows and flames are emissive in every material here, so they keep their warmth: at night only
 * what a lamp reaches is warm and colored (the owner's playtest of V3: "day colors pushed purple").
 */
export const MOON = { value: shared(new Vector4(0, 0, 0, 0)) };

/** The moon's tint for muted color, at luma 1 (a cool blue grey). *(tune)* */
const MOON_TINT = [0.76, 0.97, 1.36] as const;

/**
 * The moon's terms for a night value (0 by day, 1 at full night). Pure. *(tune)* They come in from
 * the violet twilight on (night 0.6), never at dusk or dawn, where the low sun is still the light
 * and holding pale surfaces back would only darken the golden hour.
 */
export function moonTermsAt(night: number): { mute: number; knee: number; hold: number } {
  const n = Math.min(1, Math.max(0, (night - 0.6) / 0.4));
  const k = n * n * (3 - 2 * n);
  // Half way to the moon's grey at full night; only what is paler than the moonlit grass is held
  // back, so the valley keeps V2's readable night (a knee at the grass's own light took the whole
  // ground down and the night went muddy).
  return { mute: 0.44 * k, knee: 0.09, hold: 8 * k };
}

const MOON_PARS = /* glsl */ `
uniform vec4 qMoon;
vec3 qMoonlit(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // A light at or under black (or not a number) is left as it is: the ratio below would blow it up
  // into a point the night bloom spreads into a green blob (the meadow's blades did).
  if (qMoon.x <= 0.0 || !(l > 1e-5)) return c;
  // A pale surface under the moon is held back, so blossom and plaster never outshine lamplit ground.
  float held = l / (1.0 + max(l - qMoon.y, 0.0) * qMoon.z);
  vec3 grey = vec3(held) * vec3(${MOON_TINT.map((v) => (v / (0.2126 * MOON_TINT[0] + 0.7152 * MOON_TINT[1] + 0.0722 * MOON_TINT[2])).toFixed(4)).join(', ')});
  return mix(c * (held / l), grey, qMoon.x);
}
`;

const MOON_END = /* glsl */ `
reflectedLight.directDiffuse = qMoonlit( reflectedLight.directDiffuse );
reflectedLight.indirectDiffuse = qMoonlit( reflectedLight.indirectDiffuse );
reflectedLight.directSpecular = qMoonlit( reflectedLight.directSpecular );
`;

let hazeInstalled = false;

/**
 * Patches three's fog chunks and adds the haze's uniforms to every built-in material that fogs
 * (and to `UniformsLib.fog`, which fogging shader materials merge). Idempotent; runs when this module
 * loads, before any material compiles.
 */
export function installHazeChunks(): void {
  if (hazeInstalled) return;
  hazeInstalled = true;
  ShaderChunk.fog_pars_vertex = FOG_PARS_VERTEX;
  ShaderChunk.fog_vertex = FOG_VERTEX;
  ShaderChunk.fog_pars_fragment = FOG_PARS_FRAGMENT;
  ShaderChunk.fog_fragment = FOG_FRAGMENT;
  // The moon's muting, after every light is gathered (emissive is added after this chunk).
  ShaderChunk.lights_pars_begin = `${ShaderChunk.lights_pars_begin}\n${MOON_PARS}`;
  ShaderChunk.lights_fragment_end = `${ShaderChunk.lights_fragment_end}\n${MOON_END}`;
  // Cloud shadows take a share of the sun's light (the first directional light; the shadow
  // casting one sorts first, and on Low the sun is added before the fill), never the sky's.
  ShaderChunk.lights_pars_begin = `${ShaderChunk.lights_pars_begin}\n${CLOUD_PARS}`;
  const dirInfo = 'getDirectionalLightInfo( directionalLight, directLight );';
  if (!ShaderChunk.lights_fragment_begin.includes(dirInfo)) throw new Error('lights chunk changed');
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(
    dirInfo,
    `${dirInfo}\n\t\t#if UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= qCloudSun( geometryPosition );\n\t\tqBend = qSunBend.x;\n\t\tqSunShine = qGloss;\n\t\t#else\n\t\tqBend = 0.0;\n\t\tqSunShine = 0.0;\n\t\t#endif`,
  );
  // A low sun bends round a form. The ground takes it as grass does, on the sides of its blades, so a
  // meadow at the golden hour is lit though the sun lies along it; a wall is a wall, and takes what
  // falls on it. Whatever has a softer light of its own already (the crowns, treeMaterial.ts) keeps it.
  const lambert = 'vec3 irradiance = dotNL * directLight.color;';
  if (!ShaderChunk.lights_lambert_pars_fragment.includes(lambert)) throw new Error('lambert chunk changed');
  ShaderChunk.lights_lambert_pars_fragment = ShaderChunk.lights_lambert_pars_fragment.replace(
    lambert,
    `${lambert}\n\tfloat qTilt = qBend * smoothstep( 0.35, 0.95, dot( geometryNormal, viewMatrix[1].xyz ) );\n\tif ( qTilt > 0.0 ) irradiance = max( irradiance, saturate( ( dot( geometryNormal, directLight.direction ) + qTilt ) / ( 1.0 + qTilt ) ) * directLight.color );\n\tif ( qSunShine > 0.0 ) reflectedLight.directDiffuse += directLight.color * qSunShine * qWetShine( geometryNormal, geometryViewDir, directLight.direction );`,
  );
  const add = (u: Record<string, IUniform>): void => {
    u.qHazeTerms = HAZE.terms;
    u.qHazeAdds = HAZE.adds;
    u.qHazeTown = HAZE.town;
    u.qHazeRiver = HAZE.river;
    u.qAir = AIR;
    u.qAirSun = AIR_SUN;
    u.qMistColor = MIST_COLOR;
    u.qCloud = CLOUD;
    u.qCloudMap = CLOUD_MAP;
  };
  const light = (u: Record<string, IUniform>): void => {
    u.qMoon = MOON;
    u.qCloud = CLOUD;
    u.qCloudMap = CLOUD_MAP;
    u.qSunLine = SUN_LINE;
    u.qSunBend = SUN_BEND;
  };
  add(UniformsLib.fog as unknown as Record<string, IUniform>);
  light(UniformsLib.lights as unknown as Record<string, IUniform>);
  for (const lib of Object.values(ShaderLib) as {
    uniforms: Record<string, IUniform>;
    fragmentShader: string;
  }[]) {
    if (lib.fragmentShader.includes('<fog_fragment>')) add(lib.uniforms);
    if (lib.fragmentShader.includes('<lights_fragment_end>')) light(lib.uniforms);
  }
}

installHazeChunks();
