// P9E0: the rig's elbows and knees: ids and pivots, the bodies that carry them, the things that ride
// a forearm, the shader's copy of the pivots, and the gait attribute.
import { Color, DataArrayTexture, ShaderLib, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import {
  EXTRA_KINDS,
  extraGeometry,
  propGeometry,
  PROP_KINDS,
  residentGeometry,
  SPECIES_IDS,
} from './kits/residents';
import {
  createResidentMaterial,
  GAIT_NONE,
  kitSurfaceUniforms,
  packFur,
  writeGait,
  type KitLampOptions,
} from './materials';
import { ELBOW_Y, JOINTS, KNEE_Y, RIG, RIG_PIVOTS, rigidLimb, type Rig } from './rig';

const NEW: Rig[] = [
  RIG.forearmL,
  RIG.forearmR,
  RIG.shinL,
  RIG.shinR,
  RIG.elbowL,
  RIG.elbowR,
  RIG.kneeL,
  RIG.kneeR,
];

function groups(g: BufferGeometry): Set<number> {
  const rg = g.getAttribute('rig');
  const s = new Set<number>();
  for (let i = 0; i < rg.count; i++) s.add(rg.getX(i));
  return s;
}

describe('the rig joints (P9E0)', () => {
  it('has unique ids (the legs old foot names aside) and a pivot for every id', () => {
    const named = Object.entries(RIG).filter(([k]) => k !== 'footL' && k !== 'footR');
    const ids = named.map(([, v]) => v);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of Object.values(RIG)) expect(RIG_PIVOTS[id], `pivot ${id}`).toBeDefined();
    expect(Object.keys(RIG_PIVOTS).length).toBe(ids.length);
    // The old ids keep their numbers.
    expect([RIG.armL, RIG.armR, RIG.legL, RIG.legR, RIG.ears, RIG.tail, RIG.head, RIG.lid]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect([RIG.forearmL, RIG.forearmR, RIG.shinL, RIG.shinR]).toEqual([9, 10, 11, 12]);
  });

  it('pivots each joint at its height, the ring with the part below it, on its own limb', () => {
    for (const j of Object.values(JOINTS)) {
      expect(RIG_PIVOTS[j.lower][1]).toBe(j.y);
      expect(RIG_PIVOTS[j.ring]).toEqual(RIG_PIVOTS[j.lower]);
      // Under the shoulder or the hip, on the same side.
      expect(Math.sign(RIG_PIVOTS[j.lower][0])).toBe(Math.sign(RIG_PIVOTS[j.upper][0]));
      expect(RIG_PIVOTS[j.lower][1]).toBeLessThan(RIG_PIVOTS[j.upper][1]);
      expect(rigidLimb(j.lower)).toBe(j.upper);
      expect(rigidLimb(j.ring)).toBe(j.upper);
    }
    expect(rigidLimb(RIG.head)).toBe(RIG.head);
  });

  it('keeps the shader copy of the joint pivots in step with RIG_PIVOTS', () => {
    const s = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(s, null as never);
    const v = s.vertexShader;
    expect(v).toContain('attribute vec4 iGait;');
    const joints = [...v.matchAll(/qJoint = vec3\(([-\d.]+), ([-\d.]+), ([-\d.]+)\)/g)].map((m) =>
      [m[1], m[2], m[3]].map(Number),
    );
    expect(joints).toEqual([
      RIG_PIVOTS[RIG.forearmL],
      RIG_PIVOTS[RIG.forearmR],
      RIG_PIVOTS[RIG.shinL],
      RIG_PIVOTS[RIG.shinR],
    ]);
    for (const name of ['qElbowL', 'qElbowR', 'qKneeL', 'qKneeR']) expect(v).toContain(`float ${name};`);
  });

  for (const sp of SPECIES_IDS) {
    it(`${sp}: the full and near bodies bend at the elbows and knees, the far ones do not`, () => {
      for (const level of ['full', 'near'] as const) {
        const g = residentGeometry(sp, level);
        const has = groups(g);
        for (const id of NEW) expect(has.has(id), `${level} ${id}`).toBe(true);
        // No crack: every limb vertex on a joint's height is on the joint's ring.
        const pos = g.getAttribute('position');
        const rg = g.getAttribute('rig');
        for (let i = 0; i < pos.count; i++) {
          const r = rg.getX(i) as Rig;
          const y = pos.getY(i);
          for (const j of Object.values(JOINTS))
            if (r === j.upper || r === j.lower)
              expect(Math.abs(y - j.y), `${level} ${r}`).toBeGreaterThan(1e-6);
        }
        // The paw is below the elbow and the shoe below the knee.
        let lowArm = Infinity;
        for (let i = 0; i < pos.count; i++)
          if (rg.getX(i) === RIG.armR) lowArm = Math.min(lowArm, pos.getY(i));
        expect(lowArm).toBeGreaterThan(ELBOW_Y);
        let lowLeg = Infinity;
        for (let i = 0; i < pos.count; i++)
          if (rg.getX(i) === RIG.legL) lowLeg = Math.min(lowLeg, pos.getY(i));
        expect(lowLeg).toBeGreaterThan(KNEE_Y);
      }
      for (const level of ['simple', 'dot'] as const)
        for (const id of groups(residentGeometry(sp, level))) expect(id, level).toBeLessThanOrEqual(RIG.lid);
    });
  }

  it('puts what is held in a hand on its forearm, and far clothes on rigid limbs', () => {
    for (const kind of EXTRA_KINDS) {
      const full = groups(extraGeometry(kind, 'full'));
      const near = groups(extraGeometry(kind, 'near'));
      // Nothing on a whole arm: a held thing rides the forearm so it stays in the bending hand.
      for (const s of [full, near]) {
        expect(s.has(RIG.armL), kind).toBe(false);
        expect(s.has(RIG.armR), kind).toBe(false);
      }
      for (const id of groups(extraGeometry(kind, 'simple')))
        expect(id, `${kind} simple`).toBeLessThanOrEqual(RIG.lid);
    }
    expect(groups(extraGeometry('staff')).has(RIG.forearmL)).toBe(true);
    expect(groups(extraGeometry('lantern')).has(RIG.forearmR)).toBe(true);
    expect(groups(extraGeometry('bouquet')).has(RIG.forearmR)).toBe(true);
    // P9E: overalls are a bib and straps; the body's own legs are their trousers (the legs' tint),
    // so nothing of them has to bend at a knee.
    const overalls = groups(extraGeometry('overalls'));
    for (const id of [RIG.legL, RIG.shinL, RIG.kneeL, RIG.legR, RIG.shinR, RIG.kneeR])
      expect(overalls.has(id)).toBe(false);
    for (const kind of PROP_KINDS) {
      const s = groups(propGeometry(kind));
      expect(s.has(RIG.armR) || s.has(RIG.armL), kind).toBe(false);
    }
  });

  it('keeps the busiest resident program (near, surface, lamp) within the vertex attributes', () => {
    // A GPU need only offer 16. With iGait and the two fur tints unpacked this count read 16 and the
    // game's program still failed to link ("Too many attributes"), so three binds one more than counted
    // here: the count must stay at 15 or below.
    const lamp: KitLampOptions = {
      glsl: 'uniform sampler2D uLightMap; vec3 qLamp(vec2 xz, float up) { return vec3(0.0); }',
      uniforms: {},
      night: { value: 1 },
    };
    const s = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial(kitSurfaceUniforms(new DataArrayTexture()), lamp, true).onBeforeCompile(
      s,
      null as never,
    );
    const slots = { float: 1, vec2: 1, vec3: 1, vec4: 1, mat4: 4 } as Record<string, number>;
    let used = 0;
    for (const m of s.vertexShader.matchAll(/^\s*attribute (\w+) \w+;/gm)) used += slots[m[1]!]!;
    // three's own: position, normal, color, instanceColor and the instance matrix (4).
    used += 1 + 1 + 1 + 1 + 4;
    expect(used).toBeLessThanOrEqual(15);
  });

  it('packs a fur tint as its exact sRGB hex', () => {
    expect(packFur(new Color(0x8a5a3a))).toBe(0x8a5a3a);
    expect(Math.fround(packFur(new Color(0xffffff)))).toBe(0xffffff);
  });

  it('writes a gait as a vec4 with w kept at 0, zeros for none', () => {
    const out = new Float32Array(8).fill(9);
    writeGait(out, 0);
    writeGait(out, 1, { damp: 1, stride: -0.25, posture: 0.5 });
    expect(Array.from(out)).toEqual([0, 0, 0, 0, 1, -0.25, 0.5, 0]);
    expect(GAIT_NONE).toEqual({ damp: 0, stride: 0, posture: 0 });
  });
});
