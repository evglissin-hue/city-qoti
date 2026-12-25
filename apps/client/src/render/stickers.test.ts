import { HERB_SHAPES, HERBS } from '@qoti/art';
import { Mirror } from '../state/mirror';
import { PerspectiveCamera, ShaderLib, UniformsUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { createGroundMaterial, GroundTextures } from './ground';
import { growStickers, STICKER_GLSL, stickersFor } from './stickers';

describe('the plants of short grass, laid on the ground', () => {
  it('come and go with their months, and tufts are always there', () => {
    const env = {};
    growStickers(env, 7.5);
    const june = stickersFor(env).uStickers.value.toArray();
    expect(june).toEqual([1, 1, 1, 1]);
    expect(growStickers(env, 7.5)).toBe(false);
    expect(growStickers(env, 20.5)).toBe(true);
    expect(stickersFor(env).uStickers.value.toArray()).toEqual([1, 0, 0, 0]);
  });

  it('are plants the sheet has', () => {
    for (const id of ['tuft', 'tufts', 'daisy', 'daisy-drift', 'clover-mat', 'buttercup', 'dandelion']) {
      const at = HERBS.findIndex((h) => h.id === id);
      expect(at, id).toBeGreaterThanOrEqual(0);
      expect(STICKER_GLSL, id).toContain((at * HERB_SHAPES).toFixed(1));
    }
  });

  it('leave the ground no more textures than every graphics chip can bind', () => {
    const env = createWorldEnv(new PerspectiveCamera());
    const m = createGroundMaterial(new GroundTextures(new Mirror()), env);
    const shader = {
      uniforms: UniformsUtils.clone(ShaderLib.lambert.uniforms),
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    };
    m.onBeforeCompile(shader as never, null as never);
    const own = new Set(
      [...shader.fragmentShader.matchAll(/uniform\s+(?:\w+p\s+)?sampler\w+\s+(\w+)/g)].map((g) => g[1]),
    );
    // The lights' chunk adds three: the sun's shadows, the clouds' and the river's haze (lighting.ts).
    expect(own.size + 3, [...own].join(' ')).toBeLessThanOrEqual(16);
  });
});
