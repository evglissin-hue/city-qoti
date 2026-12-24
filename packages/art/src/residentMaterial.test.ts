import { DataArrayTexture, ShaderLib, type Uint8BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import {
  bindResidentMaterial,
  createLeanKitMaterial,
  createResidentMaterial,
  KIT_PATTERN_LOCAL,
  kitSurfaceUniforms,
  residentSnowFactor,
  usePatternLocal,
  type KitLampOptions,
} from './materials';
import { PAINT, RigBuilder } from './rig';

type Shader = Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];

function fake(): Shader {
  return {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Shader;
}

const lamp: KitLampOptions = {
  glsl: 'uniform sampler2D uLightMap; vec3 qLamp(vec2 xz, float up) { return vec3(0.0); }',
  uniforms: {},
  night: { value: 1 },
};

describe('rig surface', () => {
  it('writes the surface id for vertices added after surface()', () => {
    const rig = new RigBuilder();
    const ch = { hex: 0xffffff, paint: PAINT.fixed };
    rig.tri([0, 0, 0], [1, 0, 0], [0, 1, 0], ch);
    rig.surface(24).tri([0, 0, 1], [1, 0, 1], [0, 1, 1], ch);
    const a = rig.build().getAttribute('surface') as Uint8BufferAttribute;
    expect(Array.from(a.array)).toEqual([0, 0, 0, 24, 24, 24]);
  });
});

describe('createResidentMaterial', () => {
  it('without arguments takes no kit patches', () => {
    const s = fake();
    createResidentMaterial().onBeforeCompile(s, null as never);
    expect(s.fragmentShader).toBe(ShaderLib.lambert.fragmentShader);
    expect(s.uniforms.uPat).toBeUndefined();
  });

  it('with surface and lamp adds the surface table, lamplight and rim', () => {
    const u = kitSurfaceUniforms(new DataArrayTexture());
    const s = fake();
    createResidentMaterial(u, lamp).onBeforeCompile(s, null as never);
    expect(s.fragmentShader).toContain('qKitSurface');
    expect(s.fragmentShader).toContain('qKitLamp');
    expect(s.fragmentShader).toContain('qRim');
    expect(s.uniforms.uPat).toBeDefined();
    expect(s.uniforms.uLampNight).toBeDefined();
    expect(s.uniforms.uTime).toBeDefined();
  });

  it('keeps variants in separate programs and ignores lamp without surface', () => {
    const u = kitSurfaceUniforms(new DataArrayTexture());
    const keys = [createResidentMaterial(), createResidentMaterial(u), createResidentMaterial(u, lamp)].map(
      (m) => m.customProgramCacheKey(),
    );
    expect(new Set(keys).size).toBe(3);
    const s = fake();
    createResidentMaterial(undefined, lamp).onBeforeCompile(s, null as never);
    expect(s.fragmentShader).not.toContain('qRim');
  });

  it('tailors the near level alone: no other program pays for folds and seams', () => {
    const u = kitSurfaceUniforms(new DataArrayTexture());
    const near = fake();
    createResidentMaterial(u, lamp, true).onBeforeCompile(near, null as never);
    // (The code of it sits behind the near level's own define; only that level calls it.)
    expect(near.fragmentShader).toContain('diffuseColor.rgb = qTailor(diffuseColor.rgb);');
    expect(near.vertexShader).toContain('vQRest = vec4(position, paint);');
    const full = fake();
    createResidentMaterial(u, lamp).onBeforeCompile(full, null as never);
    expect(full.fragmentShader).not.toContain('qTailor');
  });

  it('binds late', () => {
    const m = createResidentMaterial();
    bindResidentMaterial(m, kitSurfaceUniforms(new DataArrayTexture()), lamp);
    const s = fake();
    m.onBeforeCompile(s, null as never);
    expect(s.fragmentShader).toContain('qRim');
    expect(m.customProgramCacheKey()).toBe('qoti-resident-surface-lamp');
  });
});

describe('patterns laid from local position (V2A)', () => {
  it('folk lay their surfaces from their own position; a kit material keeps world position', () => {
    expect(createResidentMaterial().defines?.[KIT_PATTERN_LOCAL]).toBeUndefined();
    const tex = new DataArrayTexture(new Uint8Array(4), 1, 1, 1);
    expect(createResidentMaterial(kitSurfaceUniforms(tex), lamp).defines?.[KIT_PATTERN_LOCAL]).toBe('');
    const late = createResidentMaterial();
    bindResidentMaterial(late, kitSurfaceUniforms(tex), lamp);
    expect(late.defines?.[KIT_PATTERN_LOCAL]).toBe('');
    const kit = createLeanKitMaterial(kitSurfaceUniforms(tex));
    expect(kit.defines?.[KIT_PATTERN_LOCAL]).toBeUndefined();
    usePatternLocal(kit);
    expect(kit.defines?.[KIT_PATTERN_LOCAL]).toBe('');
  });

  it('switches only the pattern lookup: lighting, snow and the light map stay in world space', () => {
    const s = fake();
    const m = createResidentMaterial(
      kitSurfaceUniforms(new DataArrayTexture(new Uint8Array(4), 1, 1, 1)),
      lamp,
    );
    m.onBeforeCompile(s, undefined as never);
    expect(s.vertexShader).toContain('vQPPos = transformed;');
    expect(s.fragmentShader).toContain('#define Q_PPOS vQPPos');
    expect(s.fragmentShader).toContain('dFdx(Q_PPOS)');
    expect(s.fragmentShader).toContain('qLamp(vQWPos.xz');
  });
});

describe('snow on figures (P4F)', () => {
  it('settles on clothes at half strength and never on fur, faces, ears or paws', () => {
    expect(residentSnowFactor(0)).toBe(0); // fixed: eyes, nose, brows, shoes
    expect(residentSnowFactor(1)).toBe(0.5); // cloth: hats, vests, sleeves
    expect(residentSnowFactor(2)).toBe(0); // fur
    expect(residentSnowFactor(2.6)).toBe(0); // soft light-fur markings
    expect(residentSnowFactor(3)).toBe(0);
    for (const p of [0, 0.4, 1, 1.4, 2, 2.5, 3]) expect(residentSnowFactor(p)).toBeLessThanOrEqual(0.5);
  });

  it('scales the kit snow cover by it in the shader', () => {
    const u = kitSurfaceUniforms(new DataArrayTexture());
    const m = createResidentMaterial(u, lamp);
    expect(m.defines?.Q_RESIDENT_SNOW).toBe('');
    const s = fake();
    m.onBeforeCompile(s, null as never);
    expect(s.vertexShader).toContain('vQResSnow = (paint > 0.5 && paint < 1.5) ? 0.50 : 0.0;');
    expect(s.fragmentShader).toContain('cover *= vQResSnow;');
  });
});
