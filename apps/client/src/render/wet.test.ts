// Rain on things: the kit's shader soaks its color before the light falls on it and says how it shines
// before the sun's light is gathered, and a dry valley pays one comparison.
import { PerspectiveCamera, ShaderChunk, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { installHazeChunks } from './lighting';
import { createWorldMaterial } from './material';
import { WET_GLSL } from './wet';

/** What the kit's material hands the compiler (its own patches in, three's chunks still by name). */
function kitShader(figure = false) {
  const env = createWorldEnv(new PerspectiveCamera());
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  createWorldMaterial(env, figure).onBeforeCompile(shader, null as never);
  return { env, shader };
}

describe('wet things', () => {
  it('soak, then shine, then take the light, in that order', () => {
    for (const figure of [false, true]) {
      const { env, shader } = kitShader(figure);
      const f = shader.fragmentShader;
      expect(shader.uniforms.uWet).toBe(env.wet);
      const soak = f.indexOf('diffuseColor.rgb = qWetColor(');
      const shine = f.indexOf('qGloss = uWet');
      const light = f.indexOf('#include <lights_fragment_begin>');
      expect(soak).toBeGreaterThan(f.indexOf('#include <normal_fragment_begin>'));
      expect(shine).toBeGreaterThan(soak);
      expect(light).toBeGreaterThan(shine);
      // What it reads is declared before main: the snow, the sky, and the frost's point and noise.
      for (const name of [
        'uniform float uSnow;',
        'uniform vec3 uSkyTop;',
        'varying vec4 vFrost;',
        'float qFrostNoise(',
      ])
        expect(f.indexOf(name), name).toBeGreaterThan(-1);
      expect(f.match(/uniform float uWet;/g)).toHaveLength(1);
      expect(f).toContain(WET_GLSL.trim().slice(0, 40));
    }
  });

  it('shine toward the first light only, where its shadow has been taken', () => {
    installHazeChunks();
    const begin = ShaderChunk.lights_fragment_begin;
    expect(ShaderChunk.lights_pars_begin).toContain('float qGloss = 0.0;');
    expect(begin.match(/qSunShine = qGloss;/g)).toHaveLength(1);
    expect(begin).toContain('qSunShine = 0.0;');
    expect(ShaderChunk.lights_lambert_pars_fragment.match(/qWetShine\(/g)).toHaveLength(1);
    // The low sun bends into what lies open to the sky, and a dry surface asks nothing more.
    expect(ShaderChunk.lights_lambert_pars_fragment).toContain('if ( qSunShine > 0.0 )');
  });
});
