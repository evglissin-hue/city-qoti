// The crown material's programs, as text: what one half of a program is told the other must be told too.
import { DataTexture, PerspectiveCamera, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { createCrownDepthMaterial, createCrownMaterial } from './treeMaterial';

const env = createWorldEnv(new PerspectiveCamera());

/** A material's two shaders after its own edits, over the chunks those edits hang on. */
function program(m: Material): { vertexShader: string; fragmentShader: string; uniforms: object } {
  const chunks = (names: string[]): string => names.map((n) => `#include <${n}>`).join('\n');
  const shader = {
    uniforms: {},
    vertexShader: chunks([
      'common',
      'uv_vertex',
      'color_vertex',
      'begin_vertex',
      'project_vertex',
      'worldpos_vertex',
    ]),
    fragmentShader: chunks([
      'common',
      'shadowmap_pars_fragment',
      'lights_lambert_pars_fragment',
      'clipping_planes_fragment',
      'color_fragment',
      'normal_fragment_begin',
      'emissivemap_fragment',
    ]),
  };
  m.onBeforeCompile(shader as never, null as never);
  return shader;
}

describe('the crown material', () => {
  it('knows on both sides whether its leaves have a year of their own', () => {
    // (Told on one side only, every pine in the valley turned gold with the oaks.)
    for (const leafFall of [true, false]) {
      const p = program(createCrownMaterial(env, { skirt: false, leafFall }));
      expect(p.vertexShader.includes('#define QOTI_LEAF_FALL')).toBe(leafFall);
      expect(p.fragmentShader.includes('#define QOTI_LEAF_FALL')).toBe(leafFall);
    }
    // Trees have one unless told otherwise; bushes and hedges do not.
    expect(program(createCrownMaterial(env)).fragmentShader).toContain('#define QOTI_LEAF_FALL');
    expect(program(createCrownMaterial(env, { skirt: false })).fragmentShader).not.toContain(
      '#define QOTI_LEAF_FALL',
    );
  });

  it('reads its vertices from a pool only when it is given one, in the picture and in the shadow', () => {
    const pool = new DataTexture(new Float32Array(4), 1, 1);
    for (const make of [
      (p?: DataTexture) => createCrownMaterial(env, p ? { pool: p } : {}),
      (p?: DataTexture) => createCrownDepthMaterial(env, { leafFall: true, ...(p ? { pool: p } : {}) }),
    ]) {
      const [plain, pooled] = [program(make()), program(make(pool))];
      expect(plain.vertexShader).not.toContain('#define QOTI_POOL');
      expect(pooled.vertexShader).toContain('#define QOTI_POOL');
      // Pulled before anything reads a vertex.
      expect(pooled.vertexShader.indexOf('qPull();')).toBeLessThan(
        pooled.vertexShader.indexOf('#include <begin_vertex>'),
      );
      expect(pooled.uniforms).toHaveProperty('uPool.value', pool);
    }
  });

  it('gives each kind of program a key of its own', () => {
    const pool = new DataTexture(new Float32Array(4), 1, 1);
    const keys = [
      createCrownMaterial(env),
      createCrownMaterial(env, { pool }),
      createCrownMaterial(env, { skirt: false }),
      createCrownMaterial(env, { skirt: false, leafFall: true, pool }),
      createCrownDepthMaterial(),
      createCrownDepthMaterial(env, { leafFall: true }),
      createCrownDepthMaterial(env, { leafFall: true, pool }),
    ].map((m) => m.customProgramCacheKey());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
