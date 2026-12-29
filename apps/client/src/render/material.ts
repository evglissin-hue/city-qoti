// The world's shared kit material (V1.0 split from renderer.ts; V1A's file). The lean kit
// material, Lambert with the pattern array laid on each face by its surface id (packages/art
// materials.ts holds the shader so the gallery draws the same thing), the night glow from `glow`,
// a sky fresnel and sun glint on glass and water, the season tint, snow and sway, all bound to the
// world env's uniform objects, so the hour and the season never recompile anything.
import {
  KIT_FRESNEL_GLSL,
  LAMP_COLORS,
  palette2,
  patchCoat,
  patchFigureEdge,
  patchFlex,
  patchKitShader,
  surfaceTable,
  usePatternLocal,
  type KitSurfaceUniforms,
  type KitMaterialHooks,
} from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import {
  Color,
  DataTexture,
  MeshLambertMaterial,
  NearestFilter,
  RedFormat,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { WorldEnv } from './env';
import type { Era } from '@qoti/content';
import { kitLamp, lampQuality } from './lightMap';
import { LAMP_ERA_PIN, WINDOW_HASH_GLSL } from './lighting';
import { patchFrost } from './frost';
import { patchHomes } from './homes';
import { SNOW_LIE } from './snowLie';
import { smallPrint } from './smallPrint';
import { patchWallAo } from './wallAo';
import { patchWet } from './wet';

/**
 * Sky fresnel and sun glint as GLSL (`qFresnel`, `qSkyFresnel`, `qSunGlint`; see packages/art
 * materials.ts), for V1C's water shader.
 */
export const FRESNEL_GLSL = KIT_FRESNEL_GLSL;

/** The night glow's color (a warm lamp) and strength at full night. */
/** How much of its own color a level pennant keeps lit at night (a lift, never a light: under the bloom threshold). */
const CLOTH_NIGHT = 0.5;
const GLOW = 'vec3(1.0, 0.7, 0.36) * 2.4';
/**
 * A lit dial (glow 4, `GLOW_DIAL`): a warm ivory at a steady strength, under the bloom's
 * blow-out, so a clock face reads as a softly lit face with dark marks on it rather than a flame.
 */
const DIAL = 'vec3(1.0, 0.87, 0.64) * 0.75';

/**
 * A lit window: a coal's orange, under white, so that at the blue hour a street of them is embers in a
 * grate and by night they are still the warmest thing in the picture. They are all alight by dusk
 * (`PANE_ON`), not by degrees with the dark as the lamps' pools are.
 */
const PANE = 'vec3(1.5, 0.74, 0.24)';
const PANE_ON = 'smoothstep(0.1, 0.55, uNight)';

/** The Old Age's flame: the glow's own color (a candle), so a valley before I4 looks as it did. */
const CANDLE_FLAME = new Color(1.0, 0.7, 0.36);

/**
 * The color lamp flames (`glow` 2 and 3) burn for an era: the glow's candle in the Old Age, and the
 * era's lamp token (linear, brightest channel 1) for gas and electric light. Windows keep the
 * candle (`18-eras.md`: a district's lamps set its night color).
 */
export function flameColor(era: Era): Color {
  if (era === 'old') return CANDLE_FLAME.clone();
  const c = new Color().setHex(LAMP_COLORS[era]);
  return c.multiplyScalar(1 / Math.max(c.r, c.g, c.b));
}

/**
 * The flame colors the kit material holds, one a light: a flame's glow names its own after the
 * point (`LIGHT_GLOW` in @qoti/art: 0 a candle, 0.2 gas, 0.4 electric), so a gas-lit street and a
 * candle-lit one burn their own colors in the same draw. With the era pinned (`?debug&era=`) every
 * flame burns the pin's.
 */
export function flameColors(pin: Era | null = LAMP_ERA_PIN): { old: Color; steam: Color; bright: Color } {
  return {
    old: flameColor(pin ?? 'old'),
    steam: flameColor(pin ?? 'steam'),
    bright: flameColor(pin ?? 'bright'),
  };
}

/**
 * The tiles of homes with a candle tonight, while their windows burn (dusk to `candleUntil`):
 * one texel a tile, 255 on a candle home's footprint. The lights layer writes it; the kit material
 * reads it at each window pane (a little inside its wall), so such a home lights every window and the
 * others keep the share by the hour (`19-evenings.md`, Supplies: no home ever goes dark).
 */
export interface CandleMask {
  uCandles: { value: DataTexture };
}

const candleMasks = new WeakMap<object, CandleMask>();

/** The env's candle mask (all zero until the lights layer writes it). */
export function candleMask(env: object): CandleMask {
  let m = candleMasks.get(env);
  if (!m) {
    const t = new DataTexture(new Uint8Array(MAP_SIZE * MAP_SIZE), MAP_SIZE, MAP_SIZE, RedFormat);
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.name = 'qoti.candles';
    t.needsUpdate = true;
    m = { uCandles: { value: t } };
    candleMasks.set(env, m);
  }
  return m;
}

/**
 * How far inside its wall a pane looks for its home's tile in the candle mask (tiles), so a
 * window on a row's party line reads its own house, not the street or the neighbor's.
 */
export const CANDLE_PROBE = 0.35;

/**
 * How bright a candle-lit pane burns against one lit by the share (1). Every home keeps its
 * share in the evening (about three panes in four), so a candle home lighting them all would barely
 * show; a candle's pane burns a little brighter as well, and its spill reaches a little farther, so
 * a well supplied street reads brighter home by home and no home ever goes dark. *(tune)*
 */
export const CANDLE_GLOW = 1.4;

// A pane's candle (1 when its home has one tonight), from its world point and normal.
const CANDLE_VERTEX_HEAD = /* glsl */ `
uniform sampler2D uCandles;
float qCandle(vec3 p, vec3 n) {
  float l = length(n.xz);
  vec2 q = p.xz - (l > 0.01 ? n.xz / l : vec2(0.0)) * ${CANDLE_PROBE.toFixed(2)};
  return texture2D(uCandles, q / ${MAP_SIZE.toFixed(1)}).r;
}
`;

/**
 * How bright a lamp the lamplighter lit (glow 3) burns before full night: lit at the round
 * (17:30 to 18:00), still golden hour, a flame that only showed at night's strength would not be
 * seen, so it burns at least this share of its night glow from the first breath of dusk. *(tune)*
 */
export const LAMP_DUSK_FLOOR = 0.9;

/** From how far off (tiles) a lantern's glass starts to read as one light, and where it is only that. */
export const LAMP_NEAR = 9;
export const LAMP_FAR = 30;
/** Where the lamplighter's lamps have grown to their whole size from across a valley, and what that is. */
export const LAMP_WHOLE = 52;
export const LAMP_GROWS = 2.4;

/**
 * The night glow as shader replacements: vertices with the optional `glow` attribute (window panes,
 * flames) shine warm at night, on a seeded share of windows that changes with the hour (the
 * share and the hash come from lighting.ts, so ground spill matches lit panes). A missing
 * attribute reads as 0. `glint` adds the kit material's glass and water glint after it.
 * With `lamp`, flames (`glow` 2 and 3) take their own light's flame color and flicker a little on the static
 * clock (so they hold still at rest, like the sway; the light map's pools never flicker).
 * With `candles`, a pane of a home with a candle tonight is lit whatever the share; with
 * `lamp`, glow 3 (a lamp the lamplighter lit) burns from dusk at `LAMP_DUSK_FLOOR` at least.
 */
function patchNightGlow(
  shader: WebGLProgramParametersWithUniforms,
  night: { value: number },
  share: { value: number },
  glint: boolean,
  lamp?: { flames: { old: Color; steam: Color; bright: Color }; time: { value: number } },
  candles?: CandleMask,
): void {
  shader.uniforms.uNight = night;
  shader.uniforms.uWindowShare = share;
  if (lamp) {
    shader.uniforms.uFlame = { value: lamp.flames.old };
    shader.uniforms.uFlameGas = { value: lamp.flames.steam };
    shader.uniforms.uFlameBulb = { value: lamp.flames.bright };
    shader.uniforms.uFlickerTime = lamp.time;
  }
  if (candles) shader.uniforms.uCandles = candles.uCandles;
  // The pane's world normal, as its world point is found (instance, then batch, then model).
  const lit = candles
    ? [
        'float qPane = 0.0;',
        'if (glow > 0.0 && glow < 1.5) {',
        '  vec3 qWN = objectNormal;',
        '  #ifdef USE_INSTANCING',
        '  qWN = mat3(instanceMatrix) * qWN;',
        '  #endif',
        '  #ifdef USE_BATCHING',
        '  qWN = mat3(batchingMatrix) * qWN;',
        '  #endif',
        '  qWN = mat3(modelMatrix) * qWN;',
        `  qPane = max(qWindowLit(qWorld.xyz, uWindowShare), qCandle(qWorld.xyz, qWN) * ${CANDLE_GLOW.toFixed(2)});`,
        // A shop has its lamp lit all evening (GLOW_SHOP), whatever the share says of the homes over it.
        '  if (glow > 1.1) qPane = step(0.5, uWindowShare);',
        '}',
        `vGlow = glow > 4.5 ? 0.0 : glow > 1.5 ? 1.0 : min(glow, 1.0) * qPane;`,
      ].join('\n')
    : `vGlow = glow > 4.5 ? 0.0 : glow > 1.5 ? 1.0 : glow * qWindowLit(qWorld.xyz, uWindowShare);`;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>\nattribute float glow;\nvarying float vGlow;\nvarying float vCloth;\nvarying float vDial;\nuniform float uNight;\nuniform float uWindowShare;\n${WINDOW_HASH_GLSL}${candles ? CANDLE_VERTEX_HEAD : ''}${lamp ? FLICKER_VERTEX_HEAD : ''}`,
    )
    .replace(
      '#include <project_vertex>',
      [
        '#include <project_vertex>',
        'vec4 qWorld = vec4(transformed, 1.0);',
        '#ifdef USE_INSTANCING',
        'qWorld = instanceMatrix * qWorld;',
        '#endif',
        // Buildings are batched; glow 2 marks lights that are always on (lanterns, shops).
        '#ifdef USE_BATCHING',
        'qWorld = batchingMatrix * qWorld;',
        '#endif',
        // A window pane is lit or dark as a whole, and as the light it throws on the lane (render/lighting.ts,
        // windowLit at the kit's own light anchor): judged from its middle, whichever corner this is.
        'if (vQPane.z > 0.0) {',
        '  vec4 qMid = vec4(transformed - vec3(objectNormal.z, 0.0, -objectNormal.x) * vQPane.x - vec3(0.0, vQPane.y, 0.0) + objectNormal * 0.03, 1.0);',
        '  #ifdef USE_INSTANCING',
        '  qMid = instanceMatrix * qMid;',
        '  #endif',
        '  #ifdef USE_BATCHING',
        '  qMid = batchingMatrix * qMid;',
        '  #endif',
        '  qWorld = qMid;',
        '}',
        'qWorld = modelMatrix * qWorld;',
        lit,
        // Glow 5 marks a level pennant: no light, only a faint lift of its own color at night.
        'vCloth = glow > 4.5 && glow < 5.5 ? 1.0 : 0.0;',
        // Glow 4 is a lit dial: steady, its own color, no flicker.
        'vDial = glow > 3.5 && glow < 4.5 ? 1.0 : 0.0;',
        // A lamp the lamplighter lit (glow 3) flickers as a flame and is marked negative.
        lamp
          ? [
              // A flame's light is the part of its glow after the point (0 a candle, 0.2 gas, 0.4
              // electric): one glass is one glow, so the color is the same across it.
              'vFlame = glow > 1.5 && glow < 3.5 ? qFlicker(qWorld.xz) * (glow > 2.5 ? -1.0 : 1.0) : 0.0;',
              'float qLamp = fract(glow) * 5.0;',
              'float qLight = floor(qLamp + 0.5);',
              'vFlameColor = qLight < 0.5 ? uFlame : qLight < 1.5 ? uFlameGas : uFlameBulb;',
              // How dim this corner of a lantern's glass is (`litGlow`, in the hundredths after the light):
              // the flame burns whole and the glass falls off from behind it to its corners. From across
              // a green a lamp is a point of light again, so the falloff goes with distance.
              'float qDim = vFlame != 0.0 ? clamp((qLamp - qLight - 0.05) / 0.4, 0.0, 1.0) : 0.0;',
              `qDim *= 1.0 - smoothstep(${LAMP_NEAR.toFixed(1)}, ${LAMP_FAR.toFixed(1)}, distance(qWorld.xyz, cameraPosition));`,
              'vGlow *= 1.0 - qDim * 0.95;',
            ].join('\n')
          : '',
      ].join('\n'),
    );
  // A lantern's own light (`litGlow` in @qoti/art). The lit glass of a lamp nobody has to round (glow 2 with
  // hundredths) is there by night only: by day one sees through to the candle. And its shell, the glass from
  // outside, stands only far off, where a lamp is a point of light: the lamplighter's grow out of the flame
  // with distance till they show round their own hats.
  if (lamp)
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'if (glow > 1.5 && glow < 3.5) {',
        '  float qRest = abs(fract(fract(glow) * 5.0 + 0.5) - 0.5);',
        '  if (glow < 2.5 && uNight <= 0.0 && qRest > 0.025) transformed = vec3(0.0);',
        '  else if (qRest > 0.4625) {',
        '    vec4 qAt = vec4(glow > 2.5 ? vec3(0.0) : transformed, 1.0);',
        '    #ifdef USE_INSTANCING',
        '    qAt = instanceMatrix * qAt;',
        '    #endif',
        '    #ifdef USE_BATCHING',
        '    qAt = batchingMatrix * qAt;',
        '    #endif',
        '    float qOff = distance((modelMatrix * qAt).xyz, cameraPosition);',
        `    transformed *= glow > 2.5 ? ${LAMP_GROWS.toFixed(2)} * smoothstep(${LAMP_NEAR.toFixed(1)}, ${LAMP_WHOLE.toFixed(1)}, qOff) : step(${LAMP_FAR.toFixed(1)}, qOff);`,
        '  }',
        '}',
      ].join('\n'),
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>\nvarying float vGlow;\nvarying float vCloth;\nvarying float vDial;\nuniform float uNight;${lamp ? '\nvarying float vFlame;\nvarying vec3 vFlameColor;' : ''}`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      [
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(0.96, 0.93, 0.87), 0.4) * ${CLOTH_NIGHT.toFixed(2)} * vCloth * uNight;`,
        lamp
          ? // A flame burns its era's color at its flicker; a pane keeps the candle glow, lighting
            // the little room behind it (qRoomTint, packages/art materials.ts; 1 with rooms off).
            // After the owner's first night on the laptop: panes a third softer than flames (1.7, was
            // 2.4 like them), so lit windows glow rather than flare under the night's bloom.
            // A lamp the lamplighter lit (vFlame < 0) burns from dusk, LAMP_DUSK_FLOOR at least.
            `totalEmissiveRadiance += (vDial > 0.5 ? ${DIAL} : vFlame != 0.0 ? vFlameColor * abs(vFlame) * 2.4 : ${PANE} * qRoomTint) * vGlow * (vFlame < 0.0 ? max(uNight, ${LAMP_DUSK_FLOOR.toFixed(3)} * smoothstep(0.0, 0.025, uNight)) : vFlame != 0.0 ? uNight : ${PANE_ON});`
          : `totalEmissiveRadiance += (vDial > 0.5 ? ${DIAL} : ${GLOW}) * vGlow * uNight;`,
        // The moon's glint a twentieth of the sun's (its full strength on a well's water
        // bloomed into a cyan orb at night).
        glint
          ? 'totalEmissiveRadiance += qKitGlint(max(min(vGlow * uNight * 2.0, 1.0), uNight * 0.95));'
          : '',
      ].join('\n'),
    );
}

/**
 * A flame's flicker (0.8 to 1.1 of its glow), two slow waves and a quick one at a phase hashed
 * from where the flame stands, so neighbors never pulse together. On the static clock, so it holds
 * still while the camera rests.
 */
const FLICKER_VERTEX_HEAD = /* glsl */ `
varying float vFlame;
varying vec3 vFlameColor;
uniform vec3 uFlame;
uniform vec3 uFlameGas;
uniform vec3 uFlameBulb;
uniform float uFlickerTime;
float qFlicker(vec2 xz) {
  vec2 c = floor(xz * 3.0);
  float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
  float t = uFlickerTime + h * 37.0;
  float f = sin(t * 5.3) * 0.5 + sin(t * 8.9 + h * 6.0) * 0.32 + sin(t * 17.1 + h * 3.0) * 0.18;
  return 0.95 + 0.15 * f;
}
`;

/** Adds the night glow to any kit material (the kit material below has it built in). */
export function addNightGlow(material: Material, night: { value: number }, share: { value: number }): void {
  material.onBeforeCompile = (shader) => patchNightGlow(shader, night, share, false);
  material.customProgramCacheKey = () => 'qoti-night-glow';
  material.needsUpdate = true;
}

/** The kit material's uniforms, bound to the world env's objects where it has them. */
export function kitUniforms(env: WorldEnv): KitSurfaceUniforms {
  return {
    uPat: env.patterns,
    ...surfaceTable(),
    uPatternK: { value: 1 },
    uFlowerK: { value: 1 },
    uMeadow: { value: new Color(palette2.meadow) },
    uSky: env.sky,
    uSkyTop: env.skyTop,
    uSunDir: env.sunDir,
    uSunColor: env.sunColor,
    uSnow: env.snow,
    uSnowColor: { value: new Color(0xf2f5f7) },
    uSnowLie: SNOW_LIE,
    uSeasonTint: env.seasonTint,
    uSway: env.sway,
    uSwayTime: env.staticTime,
    uPaneNight: env.night,
    uYears: smallPrint(env),
  };
}

/**
 * The material every kit layer shares (`LayerContext.material`): the lean kit material (Lambert,
 * vertex colors, patterns by surface id) with the night glow, reading the night, the share of lit
 * windows, the sky, the sun and the season from the world's look state.
 */
export function createWorldMaterial(env: WorldEnv, figure = false): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const u = kitUniforms(env);
  // Each lamp's flame burns its own light's color (?debug&era=steam or bright pins them all).
  const flames = flameColors();
  material.onBeforeCompile = (shader) => {
    // Walls, decor, carts and animals take the light map's lamplight (lightMap.ts).
    patchKitShader(shader, u, kitLamp(env), lampQuality(env).uRooms);
    patchNightGlow(
      shader,
      env.night,
      env.windowShare,
      true,
      { flames, time: env.staticTime },
      candleMask(env),
    );
    patchWallAo(shader, env);
    // Shutters and washing by the hour (render/homes.ts).
    patchHomes(shader, env);
    // Icicles on the eaves and frost on the panes, in hard frost, up close (render/frost.ts).
    patchFrost(shader);
    // Rain darkens what it falls on and makes it shine (render/wet.ts).
    patchWet(shader, env);
    if (figure) {
      patchFigureEdge(shader);
      // Backs, polls and tails that bend, and the brush's hair, wool and feathers.
      patchFlex(shader);
      patchCoat(shader);
    }
  };
  material.customProgramCacheKey = () => (figure ? 'qoti-lean-kit-figure' : 'qoti-lean-kit-world');
  material.userData.kitHooks = { season: 'spring', snow: 0, sway: 1 } satisfies KitMaterialHooks;
  material.userData.kitUniforms = u;
  return material;
}

/**
 * The twin of the world's material for what moves over it: carts, beasts, dogs, the wild ones. Its
 * patterns are laid from local position, so wood grain, iron and cloth ride along instead of sliding,
 * and it draws an ink edge of its own (`patchFigureEdge`), the pen's lines being the still frame's. It
 * reads the same env uniforms, which is how the shared one follows the look. It bends what it draws by each
 * instance's flex (`patchFlex`), so every mesh drawn with it carries those attributes (`FramePool`, `bendable`).
 */
export function createFigureMaterial(env: WorldEnv): MeshLambertMaterial {
  const material = createWorldMaterial(env, true);
  usePatternLocal(material);
  material.defines = { ...material.defines, Q_COATS: '' };
  return material;
}
