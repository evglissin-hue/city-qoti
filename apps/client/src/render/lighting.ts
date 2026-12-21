import { LAMP_COLORS } from '@qoti/art';
import { content, type Era } from '@qoti/content';
import {
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type DistrictView,
  type EraView,
} from '@qoti/sim';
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
}

interface Key {
  hour: number;
  sky: number;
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
}

// The dawn, day, dusk and night table from docs/spec/17-presentation.md (sun, ambient sky and
// ground), with a golden hour and a violet twilight in between. Retuned for the Lambert kit
// material and Khronos Neutral tone mapping, with the Painted Miniature concept's day, golden hour
// and night as the target (docs/concepts/v0-look, `TIMES`): a warm grey haze by day, honey light
// and a peach haze at golden hour, and a deep blue night where lit windows carry the warmth. The
// fill is gentler than before, since Lambert has no specular to lose. Shadows stay cool and
// blue-violet at dusk so greens never turn to mud; night is never pitch black.
const NIGHT: Omit<Key, 'hour'> = {
  sky: 0x2b3a55,
  skyTop: 0x0f1628,
  // A clear moonlit night: the moon a cool, gentle key on roofs, treetops and water (a little
  // more than before), the sky's fill a little less, so lit tops and dark flanks read.
  sun: 0xa4bde6,
  sunI: 1.1,
  hemiSky: 0x3a4b6b,
  hemiGround: 0x232a3a,
  hemiI: 1.0,
  fill: 0x6f86c8,
  fillI: 0.2,
  exposure: 1.3,
  night: 1,
  warmth: 0,
};
const DAWN: Omit<Key, 'hour'> = {
  sky: 0xf0cdb0,
  skyTop: 0x8ea2d0,
  sun: 0xf6c28b,
  sunI: 1.8,
  hemiSky: 0xe9c9b0,
  hemiGround: 0x6b5e50,
  hemiI: 1.0,
  fill: 0x9aa8e0,
  fillI: 0.3,
  exposure: 1.06,
  night: 0.15,
  warmth: 0.6,
};
const DAY: Omit<Key, 'hour'> = {
  sky: 0xd8e2e3,
  skyTop: 0x8fbadb,
  sun: 0xfff4e0,
  sunI: 2.5,
  hemiSky: 0xdde8f0,
  hemiGround: 0x7a8f5a,
  hemiI: 1.0,
  fill: 0x9cc4ff,
  fillI: 0.2,
  exposure: 0.9,
  night: 0,
  warmth: 0,
};
const GOLDEN: Omit<Key, 'hour'> = {
  sky: 0xeccaa6,
  skyTop: 0x8fa5c8,
  // A golden sun over a cooler fill, so lit walls warm while the shade keeps its blue: a warm fill
  // washes both alike and the golden hour loses its separation.
  sun: 0xf9c070,
  sunI: 2.8,
  hemiSky: 0xcfd3dc,
  hemiGround: 0x6a5a4c,
  // More sky fill, so the long golden shadows stay warm rather than olive (the concept's
  // golden ground is bright honey green even in shade).
  hemiI: 1.3,
  fill: 0x9aa4e8,
  fillI: 0.25,
  // A little over the concept's 1.08; at 1.0 the low sun left the grass olive and dull.
  exposure: 1.12,
  night: 0.05,
  warmth: 0.3,
};
const DUSK: Omit<Key, 'hour'> = {
  sky: 0xeaa886,
  skyTop: 0x7d7cbc,
  // Amber on the lit sides, lavender in the shade (a rose fill turns the whole town red).
  sun: 0xf6aa5a,
  sunI: 1.8,
  hemiSky: 0xaeb0cf,
  hemiGround: 0x4e4660,
  hemiI: 1.05,
  fill: 0x8a8ef0,
  fillI: 0.5,
  exposure: 1.15,
  night: 0.35,
  warmth: 1,
};
const TWILIGHT: Omit<Key, 'hour'> = {
  sky: 0x6f6a96,
  skyTop: 0x262c58,
  sun: 0xc8909c,
  sunI: 0.8,
  hemiSky: 0x5e6494,
  hemiGround: 0x2b2a40,
  hemiI: 1.15,
  fill: 0x6f7ad0,
  fillI: 0.35,
  exposure: 1.26,
  night: 0.8,
  warmth: 0.45,
};
const KEYS: Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  { hour: 5.6, ...TWILIGHT },
  { hour: 6.4, ...DAWN },
  { hour: 8, ...DAY },
  { hour: 16.6, ...DAY },
  { hour: 18.2, ...GOLDEN },
  { hour: 19.2, ...DUSK },
  { hour: 20.4, ...TWILIGHT },
  { hour: 21.5, ...NIGHT },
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
 * The day sun's direction from the arc's angle (0 at 6:00, pi at 18:00) and its height (0 to
 * 1). It stands 12 to 50 degrees up (the concept's day is 47, its golden hour 21) and swings
 * evenly from 20 degrees east of the default camera's line of sight at 6:00 to 100 west at 18:00
 * (-40 at noon, near the concept's -38), so shadows fall to the side where the camera sees them. Before V1X it
 * climbed to about 69 degrees behind the camera, and the town looked shadowless from 10 to 14.
 */
function daySun(angle: number, elevation: number): [number, number, number] {
  const el = ((12 + 38 * elevation) * Math.PI) / 180;
  const az = ((20 - (120 * angle) / Math.PI) * Math.PI) / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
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
  while (i < KEYS.length - 2 && KEYS[i + 1]!.hour <= h) i++;
  const k0 = KEYS[i]!;
  const k1 = KEYS[i + 1]!;
  const t = (h - k0.hour) / (k1.hour - k0.hour);
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  // The sun swings from east (6:00) through south (12:00) to west (18:00), low and long at the
  // ends of the day. At night the "sun" is a soft moon high in the south, so shadows stay gentle.
  const day = h >= 5 && h <= 20.5;
  const angle = day ? ((h - 6) / 12) * Math.PI : Math.PI / 2;
  const elevation = day ? Math.max(0.16, Math.sin(Math.min(Math.PI, Math.max(0, angle)))) : 0.9;
  const night = lerp(k0.night, k1.night);
  const sun = mix(k0.sun, k1.sun, t);
  let sunIntensity = lerp(k0.sunI, k1.sunI);
  if (moon && !day) {
    sunIntensity *= 1 + night * (-0.2 + 0.33 * moon.light);
    sun.lerp(b.setHex(HARVEST_LIGHT), 0.55 * moon.warm * moon.light * night);
  }
  return {
    sky: mix(k0.sky, k1.sky, t),
    sun,
    sunIntensity,
    hemiSky: mix(k0.hemiSky, k1.hemiSky, t),
    hemiGround: mix(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: lerp(k0.hemiI, k1.hemiI),
    sunDir: day ? daySun(angle, elevation) : (moon?.dir ?? [Math.cos(angle) * 0.8, elevation + 0.3, 0.45]),
    skyTop: mix(k0.skyTop, k1.skyTop, t),
    fill: mix(k0.fill, k1.fill, t),
    fillIntensity: lerp(k0.fillI, k1.fillI),
    exposure: lerp(k0.exposure, k1.exposure),
    night,
    windowShare: windowShareAt(h),
    warmth: lerp(k0.warmth, k1.warmth),
    smokeShare: smokeShareAt(h),
  };
}

/**
 * The warm haze follows the view, as in the concept (B: near at about 0.93 and far at about
 * 4.2 times the camera's distance to what it looks at), so a close street and a wide valley get
 * the same depth of air. The fog's color is the lighting's horizon (`sky`).
 */
/** How far the haze reaches when the camera stands in the street looking out. */
export const HORIZON_HAZE = 200;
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
  const nearFog = Math.min(near, 6 + distance * 0.25);
  const farFog = Math.min(far, 70 + distance * 1.2);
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

const ERA_ORDER: readonly Era[] = ['old', 'steam', 'bright'];

/** What the era's turn is read from (the Mirror satisfies it). */
export interface EraSource {
  readonly era: { readonly value: Pick<EraView, 'era' | 'since'> | null };
  readonly chronicle?: { readonly value: readonly { readonly kind: string; readonly tick: number }[] };
}

/** The Chronicle entry the era's turn writes (the sim's `turnEra`). */
export const ERA_BEGAN = 'era-began';

const dayOfTick = (tick: number): number => Math.floor((tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
const turnTicks = new WeakMap<object, number>();

/**
 * The tick the valley's era turned, or null in the Old Age: its Chronicle entry's tick (the entry is
 * written in the tick the era turns, and a seat that joins later has it in its snapshot), else the
 * midnight that began its day. Remembered by the era view it was read for.
 */
export function eraTurnTick(src: EraSource): number | null {
  const era = src.era.value;
  if (!era || era.era === 'old') return null;
  const known = turnTicks.get(era);
  if (known !== undefined) return known;
  let turned = era.since * TICKS_PER_DAY - START_HOUR * TICKS_PER_HOUR;
  const entries = src.chronicle?.value ?? [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i]!;
    if (e.kind === ERA_BEGAN && dayOfTick(e.tick) === era.since) {
      turned = e.tick;
      break;
    }
  }
  turnTicks.set(era, turned);
  return turned;
}

/**
 * The tick from which the valley's lamps burn the light of an era that turned at `turned`: at once
 * when the lamps are out (07:00 to 18:00), else from the morning they next go out. The seal is
 * usually judged in the small hours with the night's lamps lit; they burn the old light until
 * morning, and the lamplighter's round that evening is the first in the new one, so no lamp ever
 * changes color while it is lit.
 */
export function eraLightTick(turned: number): number {
  const ofDay = (((turned + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) + TICKS_PER_DAY) % TICKS_PER_DAY;
  const out = content.supplies.outHour * TICKS_PER_HOUR;
  const lit = content.supplies.litHour * TICKS_PER_HOUR;
  if (ofDay >= out && ofDay < lit) return turned;
  return turned + (ofDay < out ? out - ofDay : TICKS_PER_DAY - ofDay + out);
}

/**
 * The day whose evening is the era's moment: the first dusk the lamps are lit in the new light
 * (`eraLightTick`), so the fireworks, the warm grade and the gas light share one evening.
 */
export function eraMomentDay(turned: number): number {
  return dayOfTick(eraLightTick(turned));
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
  return ERA_ORDER[Math.max(0, ERA_ORDER.indexOf(era.era) - 1)]!;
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
 *   height over which it thins, w unused.
 * - `adds`: x the river's dawn mist (0 to 1), y the chimneys' winter evening haze (0 to 1), zw unused.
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
 * - `AIR_SUN`: xyz toward the sun (the moon at night), w unused.
 * - `CLOUD`: xy the cloud shadows' drift (in `CLOUD_MAP`'s texture units), z the share of the sun
 *   they take at most (0: none, and the lights chunk skips them), w the share of the valley covered.
 */
export const AIR = { value: shared(new Vector4(0, 0, 0, 0)) };
export const AIR_SUN = { value: shared(new Vector4(0, 1, 0, 0)) };
export const CLOUD = { value: shared(new Vector4(0, 0, 0, 0.5)) };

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

// The cloud shadow on the sun's light at a view-space point: soft-edged blobs drifting downwind,
// two layers of the field at different scales so the shapes change as they go.
const CLOUD_PARS = /* glsl */ `
#ifndef Q_CLOUD_DECL
#define Q_CLOUD_DECL
uniform vec4 qCloud;
uniform sampler2D qCloudMap;
#endif
vec3 qCloudSun( vec3 viewPos ) {
  if ( qCloud.z <= 0.0 ) return vec3( 1.0 );
  vec3 w = ( viewPos - viewMatrix[3].xyz ) * mat3( viewMatrix );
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
  return mix( gap, shade, c );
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
  if ( qAir.x + qAir.y + qAir.z > 0.0 ) {
    vec3 qAirRay = vQHazeWorld - cameraPosition;
    float qAirLen = length( qAirRay );
    vec3 qAirDir = qAirRay / max( qAirLen, 0.001 );
    if ( qAir.x > 0.0 ) {
      float qLow = 1.0 - smoothstep( -0.1, 1.1, vQHazeWorld.y - qHazeTerms.y );
      float qNear = texture2D( qHazeRiver, vQHazeWorld.xz / ${MAP_SIZE.toFixed(1)} ).r;
      float qWisp = texture2D( qCloudMap, vQHazeWorld.xz * 0.045 + qCloud.xy * 3.0 + vec2( 0.21, 0.63 ) ).r;
      float qWisp2 = texture2D( qCloudMap, vQHazeWorld.xz * 0.11 - qCloud.xy * 2.0 + vec2( 0.57, 0.11 ) ).r;
      // Thickest over the water and its banks, wisps over the low meadows; never a sheet.
      float qPool = ( 0.3 + 0.7 * qNear ) * smoothstep( 0.35, 0.75, qWisp * 0.65 + qWisp2 * 0.35 + qNear * 0.12 );
      float qMist = qAir.x * qLow * qPool * smoothstep( 4.0, 40.0, vFogDepth ) * 0.42;
      vec3 qMistCol = min( fogColor * 1.1 + vec3( 0.02 ), vec3( 1.0 ) );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, qMistCol, clamp( qMist, 0.0, 0.42 ) );
    }
    if ( qAir.y > 0.0 ) {
      vec3 qS = normalize( qAirSun.xyz );
      vec3 qU = normalize( cross( qS, vec3( 0.0, 1.0, 0.0 ) ) + vec3( 0.0, 0.0, 1e-4 ) );
      vec3 qV = cross( qU, qS );
      float qAng = atan( dot( qAirDir, qV ), dot( qAirDir, qU ) );
      float qRays = texture2D( qCloudMap, vec2( qAng * 0.9, 0.5 ) ).r * 0.7 + texture2D( qCloudMap, vec2( qAng * 2.3, 0.15 ) ).r * 0.3;
      qRays = smoothstep( 0.45, 0.72, qRays );
      float qToward = pow( max( dot( qAirDir, qS ) * 0.5 + 0.5, 0.0 ), 2.0 );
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
      gl_FragColor.rgb += ( qSpec * qBand * 0.1 + vec3( qInside ) ) * qAir.z * smoothstep( 18.0, 70.0, vFogDepth ) * fogColor * 1.6;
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
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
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
  return { mute: 0.5 * k, knee: 0.05, hold: 20 * k };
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
    `${dirInfo}\n\t\t#if UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= qCloudSun( geometryPosition );\n\t\t#endif`,
  );
  const add = (u: Record<string, IUniform>): void => {
    u.qHazeTerms = HAZE.terms;
    u.qHazeAdds = HAZE.adds;
    u.qHazeTown = HAZE.town;
    u.qHazeRiver = HAZE.river;
    u.qAir = AIR;
    u.qAirSun = AIR_SUN;
    u.qCloud = CLOUD;
    u.qCloudMap = CLOUD_MAP;
  };
  const light = (u: Record<string, IUniform>): void => {
    u.qMoon = MOON;
    u.qCloud = CLOUD;
    u.qCloudMap = CLOUD_MAP;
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
