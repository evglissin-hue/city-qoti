// P9E0: the rig's elbows and knees: ids and pivots, the bodies that carry them, the things that ride
// a forearm, the shader's copy of the pivots, and the gait attribute. The joints graded over a
// run of rings, the ankles, the spine, and the head's scale the spine reads.
import { Color, DataArrayTexture, Matrix4, ShaderLib, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import {
  bodyGeometry,
  EXTRA_KINDS,
  extraGeometry,
  HAT_SEAT,
  hatMatrix,
  propGeometry,
  PROP_KINDS,
  residentGeometry,
  residentLook,
  SPECIES_IDS,
} from './kits/residents';
import {
  createResidentMaterial,
  FUR_SIZE,
  GAIT_NONE,
  kitSurfaceUniforms,
  packFur,
  packScale,
  unpackScale,
  useRigTest,
  writeGait,
  type KitLampOptions,
} from './materials';
import {
  ELBOW_Y,
  FIGURE,
  JOINTS,
  jointShare,
  KNEE_Y,
  RIG,
  RIG_PIVOTS,
  rigGroup,
  rigidLimb,
  SHOE_COLLAR,
  RING_SPAN,
  ringShare,
  ringValue,
  SPINE_BAND,
  SPINE_PIVOT,
  spineShare,
  type Rig,
} from './rig';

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
  // A joint's ring carries its share of the bend in its fraction; the group is what counts here.
  for (let i = 0; i < rg.count; i++) s.add(rigGroup(rg.getX(i)));
  return s;
}

/** The resident vertex shader as the material writes it (the near program with `near`). */
function shaderText(near = false): string {
  const s = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
  createResidentMaterial(undefined, undefined, near).onBeforeCompile(s, null as never);
  return s.vertexShader;
}
/** A number as the shader's text has it (materials.ts `gl`). */
const gl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(5))));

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
    const v = shaderText();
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
          const r = rigGroup(rg.getX(i));
          const y = pos.getY(i);
          for (const j of Object.values(JOINTS))
            if (r === j.upper || r === j.lower)
              expect(Math.abs(y - j.y), `${level} ${r}`).toBeGreaterThan(1e-6);
        }
        // The paw is below the elbow and the shoe below the knee.
        let lowArm = Infinity;
        for (let i = 0; i < pos.count; i++)
          if (rigGroup(rg.getX(i)) === RIG.armR) lowArm = Math.min(lowArm, pos.getY(i));
        expect(lowArm).toBeGreaterThan(ELBOW_Y);
        let lowLeg = Infinity;
        for (let i = 0; i < pos.count; i++)
          if (rigGroup(rg.getX(i)) === RIG.legL) lowLeg = Math.min(lowLeg, pos.getY(i));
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
    // Overalls are a bib and straps; the body's own legs are their trousers (the legs' tint),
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

  it('P11A: grades each elbow and knee over a run of rings, by height, in the rig value itself', () => {
    // A ring's value is its id and its share of the bend less a half, held clear of the next id.
    for (const ring of [RIG.elbowL, RIG.elbowR, RIG.kneeL, RIG.kneeR])
      for (const share of [0, 0.1, 0.5, 0.9, 1]) {
        const v = ringValue(ring, share);
        expect(rigGroup(v)).toBe(ring);
        expect(Math.abs(v - ring)).toBeLessThanOrEqual(RING_SPAN);
        expect(ringShare(v)).toBeCloseTo(Math.min(0.5 + RING_SPAN, Math.max(0.5 - RING_SPAN, share)), 9);
      }
    expect(ringShare(RIG.armL)).toBe(0);
    expect(ringShare(RIG.forearmL)).toBe(1);
    expect(ringShare(RIG.shoeR)).toBe(1);
    for (const level of ['full', 'near'] as const) {
      const g = bodyGeometry(level);
      const pos = g.getAttribute('position');
      const rg = g.getAttribute('rig');
      for (const j of Object.values(JOINTS)) {
        const shares = new Set<string>();
        for (let i = 0; i < pos.count; i++) {
          const v = rg.getX(i);
          const r = rigGroup(v);
          if (r !== j.upper && r !== j.lower && r !== j.ring) continue;
          const y = pos.getY(i);
          const want = jointShare(j, y);
          // Above the band none of the bend, below it all of it, through it the eased share of its
          // height: no vertex of the limb is left out, so nothing cracks or folds to a corner.
          if (r === j.upper) expect(want, `${level} ${j.ring} at ${y}`).toBeLessThanOrEqual(0.02);
          else if (r === j.lower) expect(want, `${level} ${j.ring} at ${y}`).toBeGreaterThanOrEqual(0.98);
          else {
            // A float32 holds the share to about a millionth.
            expect(ringShare(v), `${level} ${j.ring} at ${y}`).toBeCloseTo(
              Math.min(0.5 + RING_SPAN, Math.max(0.5 - RING_SPAN, want)),
              4,
            );
            shares.add(ringShare(v).toFixed(2));
          }
        }
        // Three rings at least through the joint at the full level, more at the near one.
        expect(shares.size, `${level} ${j.ring}`).toBeGreaterThanOrEqual(level === 'near' ? 5 : 3);
      }
    }
    // The shader takes the share out of the value the same way.
    const v = shaderText();
    expect(v).toContain('float qr = floor(rig + 0.5);');
    expect(v).toContain('qJw = qr > 12.5 ? 0.5 + (rig - qr) : 1.0;');
    // The far figures stay rigid: whole numbers only.
    for (const level of ['simple', 'dot'] as const) {
      const rg = bodyGeometry(level).getAttribute('rig');
      for (let i = 0; i < rg.count; i++) expect(Number.isInteger(rg.getX(i)), level).toBe(true);
    }
  });

  it('turns each foot at its ankle: a shoe on a group of its own, its collar halfway to the shin', () => {
    expect([RIG.shoeL, RIG.shoeR]).toEqual([17, 18]);
    for (const [shoe, shin, side] of [
      [RIG.shoeL, RIG.shinL, 1],
      [RIG.shoeR, RIG.shinR, -1],
    ] as const) {
      expect(RIG_PIVOTS[shoe]).toEqual([side * FIGURE.hipX, FIGURE.ankle, FIGURE.ankleZ]);
      expect(rigidLimb(shoe)).toBe(rigidLimb(shin));
    }
    for (const level of ['full', 'near'] as const) {
      const g = bodyGeometry(level);
      const pos = g.getAttribute('position');
      const rg = g.getAttribute('rig');
      let shoes = 0;
      let top = -Infinity;
      let collar = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const r = rigGroup(rg.getX(i));
        if (r !== RIG.shoeL && r !== RIG.shoeR) continue;
        shoes++;
        // The collar goes halfway: the shin goes one way out of it and the foot the other.
        if (rg.getX(i) === r - SHOE_COLLAR) collar = Math.max(collar, pos.getY(i));
        else {
          expect(rg.getX(i)).toBe(r);
          top = Math.max(top, pos.getY(i));
        }
        // Heel to toe, on the ground.
        expect(pos.getY(i)).toBeGreaterThanOrEqual(-1e-6);
        expect(pos.getZ(i)).toBeGreaterThan(FIGURE.heelZ - 0.002);
        expect(pos.getZ(i)).toBeLessThan(FIGURE.toeZ + 0.002);
      }
      expect(shoes, level).toBeGreaterThan(20);
      // What turns with the foot ends a little over the ankle, and the collar is above that, inside the hem.
      expect(top, level).toBeGreaterThan(FIGURE.ankle);
      expect(top, level).toBeLessThan(0.0186);
      expect(collar, level).toBeGreaterThan(top);
      expect(collar, level).toBeLessThan(0.0235);
    }
    const v = shaderText();
    for (const name of ['qAnkleL', 'qAnkleR']) expect(v).toContain(`float ${name};`);
    const [x, y, z] = RIG_PIVOTS[RIG.shoeL];
    expect(v).toContain(`qAnkleP = vec3(${gl(x)} * side, ${gl(y)}, ${gl(z)});`);
  });

  it('P11A: bends the spine above the waist: arms and head with it, legs not, the trunk by height', () => {
    for (const g of [RIG.armL, RIG.armR, RIG.ears, RIG.head, RIG.lid, RIG.forearmL, RIG.forearmR])
      expect(spineShare(g, 0.1), `group ${g}`).toBe(1);
    expect(spineShare(ringValue(RIG.elbowL, 0.3), 0.17)).toBe(1);
    for (const g of [RIG.legL, RIG.legR, RIG.shinL, RIG.shinR, RIG.kneeL, RIG.kneeR, RIG.shoeL, RIG.shoeR])
      expect(spineShare(g, 0.25), `group ${g}`).toBe(0);
    for (const g of [RIG.none, RIG.tail]) {
      expect(spineShare(g, SPINE_BAND[0])).toBe(0);
      expect(spineShare(g, FIGURE.fork)).toBe(0);
      expect(spineShare(g, SPINE_BAND[1])).toBe(1);
      expect(spineShare(g, FIGURE.chest)).toBe(1);
      expect(spineShare(g, (SPINE_BAND[0] + SPINE_BAND[1]) / 2)).toBeCloseTo(0.5, 9);
    }
    // The band spans the waist: the belt takes part of the bend, so a shirt never tears from trousers.
    expect(SPINE_BAND[0]).toBeLessThan(FIGURE.waist);
    expect(SPINE_BAND[1]).toBeGreaterThan(FIGURE.waist);
    expect(SPINE_PIVOT[1]).toBeGreaterThan(SPINE_BAND[0]);
    expect(SPINE_PIVOT[1]).toBeLessThan(SPINE_BAND[1]);
    // The trunk is one skin through the band: every ring of it between the hips and the ribs is on the
    // trunk's group, so its share only depends on its height.
    const body = bodyGeometry('near');
    const pos = body.getAttribute('position');
    const rg = body.getAttribute('rig');
    let inBand = 0;
    for (let i = 0; i < pos.count; i++) {
      if (rigGroup(rg.getX(i)) !== RIG.none) continue;
      const y = pos.getY(i);
      if (y > SPINE_BAND[0] && y < SPINE_BAND[1]) inBand++;
    }
    expect(inBand).toBeGreaterThan(100);
    const v = shaderText();
    expect(v).toContain('vec3 qSpine;');
    expect(v).toContain(`qSw = smoothstep(${gl(SPINE_BAND[0])}, ${gl(SPINE_BAND[1])}, position.y);`);
    expect(v).toContain(`vec3(${SPINE_PIVOT.map(gl).join(', ')})`);
    expect(v).toContain(`vec3(${RIG_PIVOTS[RIG.head].map(gl).join(', ')})`);
    const [sx, sy, sz] = RIG_PIVOTS[RIG.armL];
    expect(v).toContain(`vec3(${gl(sx)} * side, ${gl(sy)}, ${gl(sz)})`);
    const [hx, hy, hz] = RIG_PIVOTS[RIG.legL];
    expect(v).toContain(`vec3(${gl(hx)} * side, ${gl(hy)}, ${gl(hz)})`);
    // No stray template text.
    expect(v).not.toMatch(/\$\{|undefined|NaN/);
  });

  it('P11A: carries a scaled head and its hat with the neck when the spine bends', () => {
    // The scales ride `iFur` (still one attribute slot), eight bits an axis.
    expect(FUR_SIZE).toBe(4);
    expect(shaderText()).toContain('attribute vec4 iFur;');
    for (const s of [
      [1, 1, 1],
      [0.5, 0.75, 2.4921875],
      [0.9765625, 0.90625, 0.9765625],
    ] as const) {
      const v = packScale(s);
      expect(Math.fround(v)).toBe(v);
      expect(v).toBeGreaterThan(1.5);
      expect(unpackScale(v)).toEqual([...s]);
    }
    expect(unpackScale(0)).toEqual([1, 1, 1]);
    // The shader's sum, in the head's own frame: through the instance's scale to where the body's
    // frame has the vertex, the spine's turn there, and back. The instance matrix then puts it where
    // a vertex of the body turned by the same spine would be: a child's head stays on its neck.
    const turn = new Matrix4().makeRotationX(0.9).multiply(new Matrix4().makeRotationY(0.4));
    const spine = new Vector3(...SPINE_PIVOT);
    const neck = new Vector3(...RIG_PIVOTS[RIG.head]);
    const seat = new Vector3(...HAT_SEAT);
    for (const stage of ['child', 'adult', 'elder'])
      for (let id = 1; id < 12; id++) {
        const look = residentLook({ species: 'otter', look: id, stage, id, family: 'Marsh' });
        const S = new Vector3(...unpackScale(packScale(look.headScale)));
        const L = S.clone().multiply(new Vector3(...unpackScale(packScale(look.hatScale))));
        const a = neck.clone().sub(neck.clone().multiply(S)).add(S.clone().sub(L).multiply(seat));
        const m = hatMatrix(look);
        for (const p of [new Vector3(0.01, 0.27, 0.012), new Vector3(-0.02, 0.24, -0.01)]) {
          const local = p
            .clone()
            .multiply(L)
            .add(a)
            .sub(spine)
            .applyMatrix4(turn)
            .add(spine)
            .sub(a)
            .divide(L);
          const drawn = local.applyMatrix4(m);
          const want = p.clone().applyMatrix4(m).sub(spine).applyMatrix4(turn).add(spine);
          // To the packing's step (1/128 of a scale on a head 0.04 tall).
          expect(drawn.distanceTo(want), `${stage} ${id}`).toBeLessThan(0.0006);
        }
      }
    const v = shaderText();
    expect(v).toContain('vec3 S = qUnpackScale(iFur.z);');
    expect(v).toContain('vec3 L = S * qUnpackScale(iFur.w);');
  });

  it('P11A: a pose set by hand (the gallery joint sheets) is its own program, and off in the game', () => {
    const game = createResidentMaterial();
    expect(shaderText()).toContain('#ifdef Q_RIG_TEST');
    expect(game.defines?.Q_RIG_TEST).toBeUndefined();
    const posed = createResidentMaterial();
    const pose = useRigTest(posed);
    pose.set(0.5, 1, 0.2, -0.3);
    expect(posed.defines?.Q_RIG_TEST).toBeDefined();
    expect(posed.customProgramCacheKey()).not.toBe(game.customProgramCacheKey());
  });

  it("P11A round two: reshapes a child's face and tucks its plait by the head's own scale, in the shader", () => {
    const v = shaderText();
    // No mesh of its own (no new draw): the scale in iFur.z says whose head it is.
    expect(v).toContain('vec3 qChildFace(vec3 p, float kid)');
    // Above a far grown-up's head at the play camera (`PRESENCE.head` 1.2 in the client), so only a child's takes it.
    expect(v).toContain('else if (hs.y > 1.22) p = qChildFace(p, smoothstep(1.22, 1.29, hs.y));');
    expect(unpackScale(packScale([1.2, 1.2, 1.2]))[1]).toBeLessThan(1.22);
    expect(v).toContain('if (qg > 4.5 && qg < 5.5) qPlait = 1.0;');
    // A grown head's scale is 1 on every axis: packed, it still reads as no child.
    expect(unpackScale(packScale([1, 1, 1]))[1]).toBeLessThan(1.1);
    expect(unpackScale(packScale([1.3 * 1.08, 1.3, 1.3]))[1]).toBeGreaterThan(1.29);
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
