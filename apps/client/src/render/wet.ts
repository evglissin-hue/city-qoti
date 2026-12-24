// Rain on things. What lies open to the sky drinks it: roofs, sills, benches and carts go darker and
// deeper in color, shine toward the sun, and carry a little of the sky where one looks along them, for as
// long as `env.wet` says they are wet (render/air.ts `weatherOfDay`: with the rain, and through the hour
// after it when the light is best). A wall only darkens a little. The shine itself is laid where the sun's
// light is gathered (lighting.ts `qGloss`), so a wet roof in the shade of the next one stays quiet; a dry
// valley pays one comparison.
import type { WebGLProgramParametersWithUniforms } from 'three';
import type { WorldEnv } from './env';

/**
 * How wet a thing gets by how it lies (`up`, its normal's height), and what it does to its color. Shared
 * by the kit's material and the ground's, so a street and the roofs over it dry together.
 */
export const WET_GLSL = /* glsl */ `
// A wet color: darker, and a little richer, as cloth and stone are.
vec3 qWetColor( vec3 c, float soak ) {
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  return max( mix( vec3( l ), c, 1.0 + 0.22 * soak ), 0.0 ) * ( 1.0 - 0.3 * soak );
}
// The sky lying in a wet surface (linear, added): least looking down at it, most looking along it.
vec3 qWetSky( vec3 low, vec3 high, float ndv ) {
  float a = 1.0 - clamp( ndv, 0.0, 1.0 );
  return mix( high, low, a ) * ( 0.03 + 0.34 * a * a * a );
}
`;

/** Adds the rain to a kit shader (after the frost, whose world point and noise it reads). */
export function patchWet(shader: WebGLProgramParametersWithUniforms, env: WorldEnv): void {
  shader.uniforms.uWet = env.wet;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform float uWet;\n${WET_GLSL}`)
    .replace(
      '#include <emissivemap_fragment>',
      [
        'if ( uWet > 0.0 ) {',
        '  float qWetUp = dot( normal, viewMatrix[1].xyz );',
        '  float qLies = smoothstep( 0.15, 0.7, qWetUp ) * ( 1.0 - uSnow );',
        '  diffuseColor.rgb = qWetColor( diffuseColor.rgb, uWet * ( 0.25 + 0.75 * qLies ) );',
        // It lies in soft bands along the courses, broken where a roof dips, never in blocks.
        '  float qBand = qFrostNoise( vec2( ( vFrost.x + vFrost.z ) * 3.2, vFrost.y * 15.0 ) ) * 0.65 + qFrostNoise( vec2( ( vFrost.x - vFrost.z ) * 9.0, vFrost.y * 31.0 ) ) * 0.35;',
        '  qGloss = uWet * qLies * ( 0.4 + 0.95 * smoothstep( 0.28, 0.7, qBand ) );',
        '  totalEmissiveRadiance += qWetSky( uSky, uSkyTop, dot( normal, normalize( vViewPosition ) ) ) * uWet * qLies * ( 1.0 - 0.8 * uNight );',
        '}',
        '#include <emissivemap_fragment>',
      ].join('\n'),
    );
}
