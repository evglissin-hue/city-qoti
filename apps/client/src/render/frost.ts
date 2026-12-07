// P7E winter up close: icicles along the eaves and frost on the window panes, in hard frost and
// only near the eye. Both live in the kit material (`patchFrost`, one line in render/material.ts):
// the roofs' near make carries its icicles with no length (packages/art kits/roofs.ts `icicles`),
// and the vertex shader draws each tip down as the frost deepens, low ranks first; pane fragments
// (`glow` 1) take a feathered white that creeps over the glass. How deep the frost is comes from
// the season, the day, the hour and the weather (`frostAt`, pure, the same on both seats); how
// near the eye must be follows P6F's rule (nothing past the near detail's reach), so the far make
// and the far view draw nothing and cost nothing.
import { ICICLE_GLOW, ICICLE_MAX, ICICLE_RANKS } from '@qoti/art';
import type { WeatherKind } from '@qoti/sim';
import { Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import type { WorldEnv } from './env';
import { NEAR_FULL, nearEnd } from './nearDetail';

export interface Frost {
  /** 0 to 1: how much of a cold pane is frosted over. */
  panes: number;
  /** 0 to 1: how many icicles hang and how long they have grown. */
  icicles: number;
  /** 0 to 1: a thaw is on: the icicles drip. */
  drip: number;
}

export interface FrostInput {
  season: number;
  day: number;
  hour: number;
  /** The river is frozen (the weather's hard frost). */
  frozen: boolean;
  today: WeatherKind | null | undefined;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The frost at a time. Icicles come in winter, more each day (a quarter on day 1, all of them by
 * day 6), and whenever the river is frozen; on a thaw day (rain, or a clear noon without a hard
 * frost) they thin to under half and drip. Panes frost in winter and under a hard frost, most
 * before the morning has warmed the glass and again after dark, least on a thaw.
 */
export function frostAt(i: FrostInput): Frost {
  const winter = i.season === 3;
  if (!winter && !i.frozen) return { panes: 0, icicles: 0, drip: 0 };
  const h = ((i.hour % 24) + 24) % 24;
  const noon = smooth(10, 12.5, h) * (1 - smooth(15, 17, h));
  const thaw = i.frozen ? 0 : i.today === 'rain' ? 1 : i.today === 'clear' || i.today === 'heat' ? noon : 0;
  const grown = winter ? 0.25 + 0.75 * Math.min(1, Math.max(0, (i.day - 1) / 5)) : 0.4;
  const icicles = Math.max(grown, i.frozen ? 0.65 : 0) * (1 - 0.6 * thaw);
  const cold = 1 - 0.45 * smooth(8, 11, h) * (1 - smooth(17, 20, h));
  const panes = (i.frozen ? 1 : 0.8) * cold * (1 - 0.6 * thaw);
  return { panes, icicles, drip: winter || i.frozen ? thaw : 0 };
}

/**
 * The frost's shared uniform: x the panes, y the icicles, z the drip, w the clock for the drip.
 * `uFrostNear` is (within this of the eye in full, none past this, 0, 0), from the preset's near detail.
 */
export const FROST = { value: new Vector4(0, 0, 0, 0) };
export const FROST_NEAR = { value: new Vector4(NEAR_FULL, 0, 0, 0) };

/** Sets the frost for the env's shown time and weather. Returns true when the picture changes. */
export function applyFrost(env: WorldEnv, today: WeatherKind | null | undefined): boolean {
  const f = frostAt({
    season: env.shown.season,
    day: env.shown.day,
    hour: env.shown.hour,
    frozen: env.frozen.value > 0.5,
    today,
  });
  const end = nearEnd(env.nearDetail);
  const v = FROST.value;
  const changed =
    Math.abs(v.x - f.panes) > 0.004 ||
    Math.abs(v.y - f.icicles) > 0.004 ||
    v.z !== f.drip ||
    FROST_NEAR.value.y !== end;
  v.set(f.panes, f.icicles, f.drip, v.w);
  FROST_NEAR.value.set(NEAR_FULL, end, 0, 0);
  return changed;
}

/** Adds frost to a kit shader that already has the night glow's `glow` attribute (after `patchNightGlow`). */
export function patchFrost(shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uFrost = FROST;
  shader.uniforms.uFrostNear = FROST_NEAR;
  const world = [
    'vec4 qFrostW = vec4(QP, 1.0);',
    '#ifdef USE_INSTANCING',
    'qFrostW = instanceMatrix * qFrostW;',
    '#endif',
    '#ifdef USE_BATCHING',
    'qFrostW = batchingMatrix * qFrostW;',
    '#endif',
    'qFrostW = modelMatrix * qFrostW;',
  ].join('\n');
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform vec4 uFrost;\nuniform vec4 uFrostNear;\nvarying vec4 vFrost;',
    )
    .replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        // An icicle's tip (its normal straight down) is drawn down by its length, low ranks first.
        `if (glow > ${(ICICLE_GLOW - 0.5).toFixed(1)}) {`,
        '  float qIce = 0.0;',
        '  if (uFrost.y > 0.0 && uFrostNear.y > 0.0) {',
        world.replace('QP', 'transformed'),
        '    float qEye = distance(cameraPosition, qFrostW.xyz);',
        '    float qNearIce = 1.0 - smoothstep(uFrostNear.x * 1.6, uFrostNear.y, qEye);',
        `    float qV = glow - ${ICICLE_GLOW.toFixed(1)};`,
        `    float qRank = floor(qV) / ${ICICLE_RANKS.toFixed(1)};`,
        '    qIce = smoothstep(qRank, qRank + 0.22, uFrost.y * 1.22) * qNearIce;',
        `    qIce *= fract(qV) * ${ICICLE_MAX.toFixed(2)};`,
        // A thaw: each lets a drop go now and then (the tip swells, stretches and snaps back).
        '    float qDrop = fract(uFrost.w * 0.35 + qRank * 7.3 + qFrostW.x * 3.1 + qFrostW.z * 1.7);',
        '    qIce *= 1.0 + uFrost.z * 0.22 * smoothstep(0.55, 0.95, qDrop) * (1.0 - step(0.96, qDrop));',
        '  }',
        '  transformed.y -= qIce * max(-objectNormal.y, 0.0);',
        '}',
      ].join('\n'),
    )
    .replace(
      '#include <project_vertex>',
      [
        '#include <project_vertex>',
        world.replace('QP', 'transformed'),
        'vFrost = vec4(qFrostW.xyz, glow > 0.0 && glow < 1.5 ? 1.0 : 0.0);',
      ].join('\n'),
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      [
        '#include <common>',
        'uniform vec4 uFrost;',
        'uniform vec4 uFrostNear;',
        'varying vec4 vFrost;',
        'float qFrostHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float qFrostNoise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(qFrostHash(i), qFrostHash(i + vec2(1.0, 0.0)), f.x), mix(qFrostHash(i + vec2(0.0, 1.0)), qFrostHash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
      ].join('\n'),
    )
    .replace(
      '#include <emissivemap_fragment>',
      [
        // Frost on a pane: feathered white creeping over the glass, more on a colder house.
        'if (vFrost.w > 0.5 && uFrost.x > 0.0 && uFrostNear.y > 0.0) {',
        '  float qNearPane = 1.0 - smoothstep(uFrostNear.x * 1.3, uFrostNear.y * 0.9, distance(cameraPosition, vFrost.xyz));',
        '  if (qNearPane > 0.0) {',
        '    vec2 qFp = vec2(vFrost.x + vFrost.z, vFrost.y) * 58.0;',
        '    float qCold = 0.6 + 0.4 * qFrostHash(floor(vFrost.xz * 0.5));',
        '    float qFern = 1.0 - abs(qFrostNoise(qFp * 2.6) - 0.5) * 2.0;',
        '    float qBody = qFrostNoise(qFp * 0.45 + 3.1) * 0.5 + qFern * 0.4 + qFrostNoise(qFp * 5.0) * 0.2;',
        '    float qCover = uFrost.x * qCold;',
        '    float qF = smoothstep(1.0 - qCover, 1.45 - qCover * 0.8, qBody);',
        '    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.97), qF * 0.9 * qNearPane);',
        '  }',
        '}',
        '#include <emissivemap_fragment>',
      ].join('\n'),
    );
}
