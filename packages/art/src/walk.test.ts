// The walk's shape: the shader's leg and the client's copy of it are the same sums, a foot on the
// ground stays where it landed, a swinging foot clears the ground, and the gait's packed channel
// reads back.
import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { createResidentMaterial, MOTION, packGaitAux, writeGait } from './materials';
import { HAND_R, HAND_UP, POLE_GRIP } from './kits/residents';
import {
  ARM_FULL,
  ARM_UP,
  armPoint,
  BOW_HIPS,
  STAND_HIP,
  legBack,
  legCycle,
  legReach,
  WALK,
  walkBody,
  walkCycle,
  walkDuty,
  walkFeet,
  walkFoot,
  walkFootGlsl,
  walkGlsl,
  walkGlslConsts,
  walkLeg,
  walkLegs,
  walkRun,
  walkSwing,
  WORK_LEAN,
  workGlsl,
  workLean,
  type WalkLegs,
} from './walk';

/** The legs of a body about five heads tall (legs near half its height), beside the rig's own. */
const LONG: WalkLegs = (() => {
  const hip = 0.128;
  const knee = 0.066;
  return {
    hip,
    knee,
    thigh: hip - knee,
    shin: knee,
    shinShare: knee / hip,
    swing: Math.asin((WALK.cycle * WALK.duty) / (2 * hip)),
  };
})();

const BODIES: [string, WalkLegs][] = [
  ['the rig', walkLegs()],
  ['long legs', LONG],
];
const STRIDES = [-0.25, -0.12, 0, 0.15, 0.3, 0.5, 0.7, 0.9];

/** Reads the shader's `qLeg` back as JavaScript: the plain subset `walkGlsl` keeps to. */
function shaderLeg(legs: WalkLegs): (c: number, swing: number, live: number, run: number) => number[] {
  const consts = [...walkGlslConsts(legs).matchAll(/const float (\w+) = ([-\d.]+);/g)]
    .map((m) => `const ${m[1]} = ${m[2]};`)
    .join('\n');
  const src = walkGlsl();
  const body = src.slice(src.indexOf('{') + 1, src.lastIndexOf('}'));
  const js = body
    .replace(/\bfloat /g, 'let ')
    .replace(/vec3\(([^()]*)\)/g, '[$1]')
    .replace(/\b(sin|min|max|cos)\(/g, 'Math.$1(');
  expect(js).not.toMatch(/vec|mix|step|fract|clamp/);
  // The test's own reading of the shader's text, nothing a player supplies.
  return new Function('c', 'swing', 'live', 'run', `${consts}\n${js}`) as never;
}

describe('the walk (P9D)', () => {
  it('takes the legs from the rig: a stance covers half of the cycle at stride 0', () => {
    const legs = walkLegs();
    expect(legs.thigh + legs.shin).toBeCloseTo(legs.hip, 9);
    expect(legs.swing).toBeGreaterThan(0.25);
    expect(legs.swing).toBeLessThanOrEqual(WALK.swingMax);
    // Unless the swing is at its limit (very short legs), the cycle is the one staged walks count by.
    if (legs.swing < WALK.swingMax) expect(walkCycle(0, 1, legs)).toBeCloseTo(WALK.cycle, 6);
    expect(walkCycle(0, 1, LONG)).toBeCloseTo(WALK.cycle, 6);
  });

  for (const [name, legs] of BODIES) {
    it(`${name}: the shader's leg is the client's leg`, () => {
      const q = shaderLeg(legs);
      let n = 0;
      for (const stride of STRIDES) {
        const run = walkRun(stride);
        for (const live of [0, 0.3, 0.7, 1]) {
          const swing = walkSwing(stride, legs) * live;
          for (let i = 0; i < 200; i++) {
            const c = i / 200;
            const a = q(c, swing, live, run);
            const b = walkLeg(c, swing, live, run, legs);
            expect(a[0]).toBeCloseTo(b.hip, 4);
            expect(a[1]).toBeCloseTo(b.knee, 4);
            expect(a[2]).toBeCloseTo(b.lift, 6);
            n++;
          }
        }
      }
      expect(n).toBeGreaterThan(1000);
    });

    it(`${name}: a foot on the ground stays where it landed, at every stride from a shuffle to a run`, () => {
      for (const stride of STRIDES) {
        const run = walkRun(stride);
        const duty = walkDuty(run);
        for (const live of [0.3, 0.6, 1]) {
          const swing = walkSwing(stride, legs) * live;
          const cycle = walkCycle(stride, live, legs);
          // The sole's place on the ground: the body's travel less how far the sole is behind the hip.
          let lo = Infinity;
          let hi = -Infinity;
          for (let i = 0; i <= 60; i++) {
            const c = (duty * i) / 60;
            const pose = walkLeg(Math.min(c, duty - 1e-9), swing, live, run, legs);
            expect(pose.stance).toBe(true);
            const at = c * cycle - legBack(pose, legs);
            lo = Math.min(lo, at);
            hi = Math.max(hi, at);
          }
          // Within a twentieth of the step: nothing an eye reads as a slide.
          const step = cycle * duty;
          expect((hi - lo) / step, `stride ${stride} live ${live}`).toBeLessThan(0.05);
        }
      }
    });

    it(`${name}: the swinging foot clears the ground and the hips never jump`, () => {
      for (const stride of STRIDES) {
        const run = walkRun(stride);
        for (const live of [0.3, 1]) {
          const swing = walkSwing(stride, legs) * live;
          let last = walkBody(0, stride, live, legs).y;
          for (let i = 1; i <= 400; i++) {
            const phase = (i / 400) * Math.PI * 2;
            const body = walkBody(phase, stride, live, legs);
            expect(Math.abs(body.y - last), `hips at ${i}`).toBeLessThan(legs.hip * 0.03);
            last = body.y;
            for (const side of [1, -1]) {
              const pose = walkLeg(legCycle(phase, side), swing, live, run, legs);
              const sole = legs.hip + body.y - legReach(pose, legs) + pose.lift;
              expect(sole, `sole at ${i} side ${side} stride ${stride}`).toBeGreaterThan(-legs.hip * 0.02);
              if (pose.stance) expect(Math.abs(sole)).toBeLessThan(legs.hip * 0.02);
            }
          }
        }
      }
    });
  }

  it('walks with a foot always down and runs with a flight between steps', () => {
    const legs = walkLegs();
    let flight = 0;
    for (let i = 0; i < 200; i++) {
      const phase = (i / 200) * Math.PI * 2;
      expect(walkBody(phase, 0, 1, legs).grounded).toBe(true);
      if (!walkBody(phase, 0.8, 1, legs).grounded) flight++;
    }
    expect(flight).toBeGreaterThan(20);
    // A longer stride covers more ground a cycle, so the same speed takes fewer steps.
    expect(walkCycle(0.15, 1, LONG)).toBeGreaterThan(walkCycle(0, 1, LONG));
    expect(walkCycle(0.7, 1, LONG)).toBeGreaterThan(walkCycle(0.15, 1, LONG) * 1.3);
    expect(walkCycle(-0.12, 1, LONG)).toBeLessThan(walkCycle(0, 1, LONG));
  });

  it('keeps the old phase: feet furthest apart at a quarter and three quarters of a turn', () => {
    const legs = walkLegs();
    const at = (phase: number, side: number) => walkLeg(legCycle(phase, side), legs.swing, 1, 0, legs);
    // The right heel strikes at a quarter turn (its leg forward), the left is back.
    expect(at(Math.PI / 2, -1).hip).toBeCloseTo(-legs.swing, 6);
    expect(at(Math.PI / 2 - 1e-6, 1).hip).toBeCloseTo(legs.swing, 3);
    expect(at(Math.PI * 1.5, 1).hip).toBeCloseTo(-legs.swing, 6);
    // At phase 0 the left leg stands under the body and the right comes through, knee bent.
    expect(at(0, 1).stance).toBe(true);
    expect(Math.abs(at(0, 1).hip)).toBeLessThan(0.08);
    expect(at(0, -1).stance).toBe(false);
    expect(at(0, -1).knee).toBeGreaterThan(0.6);
  });

  it('writes the walk into the resident shader', () => {
    const s = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(s, null as never);
    const v = s.vertexShader;
    expect(v).toContain('vec3 qLeg(float c, float swing, float live, float run)');
    expect(v).toContain(`const float Q_SWING = ${Number(walkLegs().swing.toFixed(4))}`);
    expect(v).toContain('float lc = fract(ph * 0.15915494');
    expect(v).toContain('qLeg(lc, gSwing, gLive, gRun)');
    // And the foot's roll at the ankle, from the same place in the cycle.
    expect(v).toContain('vec3 qFootRoll(float c, float swing, float shin, float live, float run)');
    expect(v).toContain('qFootRoll(lc, gSwing, lg.x + lg.y, gLive, gRun)');
    // No em dash or stray template text in the shader.
    expect(v).not.toMatch(/\$\{|undefined|NaN/);
  });

  it("P11A: the shader's foot is the client's foot, and it rolls from the heel to the toe", () => {
    // `qFootRoll` read back as JavaScript, as `shaderLeg` reads `qLeg`.
    const src = walkFootGlsl();
    const head = 'vec3 qFootRoll(float c, float swing, float shin, float live, float run) {';
    const from = src.indexOf(head);
    expect(from).toBeGreaterThanOrEqual(0);
    const body = src.slice(from + head.length, src.indexOf('\n}', from));
    const js = body
      .replace(/\bfloat /g, 'let ')
      .replace(/vec3\(([^()]*)\)/g, '[$1]')
      .replace(/\b(sin|min|max|cos)\(/g, 'Math.$1(');
    expect(js).not.toMatch(/vec|mix|step|fract|clamp/);
    const q = new Function('c', 'swing', 'shin', 'live', 'run', js) as (...a: number[]) => number[];
    const legs = walkLegs();
    const feet = walkFeet();
    let n = 0;
    for (const stride of STRIDES) {
      const run = walkRun(stride);
      for (const live of [0, 0.3, 1]) {
        const swing = walkSwing(stride, legs) * live;
        let last: number | null = null;
        for (let i = 0; i <= 400; i++) {
          const c = (i % 400) / 400;
          const leg = walkLeg(c, swing, live, run, legs);
          const shin = leg.hip + leg.knee;
          const a = q(c, swing, shin, live, run);
          const b = walkFoot(c, swing, shin, live, run, feet);
          expect(a[0]).toBeCloseTo(b.ankle, 5);
          expect(a[1]).toBeCloseTo(b.y, 6);
          expect(a[2]).toBeCloseTo(b.z, 6);
          // The foot's own turn (the ankle's flex and the shin's lean) never jumps: the heel's
          // strike, the roll onto the sole, the push off the toe and the swing run into each other.
          const foot = b.ankle + shin;
          if (last !== null) expect(Math.abs(foot - last), `stride ${stride} at ${c}`).toBeLessThan(0.09);
          last = foot;
          n++;
        }
        if (live < 1) continue;
        const duty = walkDuty(run);
        const at = (c: number): number => {
          const leg = walkLeg(c, swing, live, run, legs);
          return walkFoot(c, swing, leg.hip + leg.knee, live, run, feet).ankle + leg.hip + leg.knee;
        };
        // The toe is up as the heel strikes, the sole lies level under the body, and the heel is up
        // as the toe pushes off (more at a run).
        expect(at(0.001)).toBeCloseTo(-WALK.toeUp, 1);
        expect(at(duty * 0.45)).toBeCloseTo(0, 6);
        expect(at(duty - 0.001)).toBeCloseTo(WALK.heelUp + WALK.heelUpRun * run, 1);
        // A foot level under a leaning shin is carried to where it stood: its sole on the ground.
        const mid = walkLeg(duty * 0.45, swing, live, run, legs);
        expect(walkFoot(duty * 0.45, swing, mid.hip + mid.knee, live, run, feet).y).toBeCloseTo(
          feet.ankleY * (1 - Math.cos(mid.hip + mid.knee)) + feet.ankleZ * Math.sin(mid.hip + mid.knee),
          9,
        );
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it('packs the head turn and the arm swing into one number the shader takes apart', () => {
    const unpack = (w: number): [number, number] => {
      const arm = Math.floor((w + 2) * 0.25);
      return [w - arm * 4, arm * 0.125];
    };
    expect(packGaitAux()).toBe(0);
    for (const head of [-1.9, -0.6, 0, 0.3, 1.9])
      for (const arms of [-0.5, -0.25, 0, 0.125, 0.5]) {
        const [h, a] = unpack(Math.fround(packGaitAux(head, arms)));
        expect(h).toBeCloseTo(head, 5);
        expect(a).toBeCloseTo(arms, 9);
      }
    // Out of range values are held in.
    const held = unpack(packGaitAux(9, 9));
    expect(held[0]).toBeCloseTo(1.9, 9);
    expect(held[1]).toBe(0.5);
    const out = new Float32Array(4);
    writeGait(out, 0, { damp: 0.5, stride: 0.1, posture: -0.2, head: 0.25, arms: 0.25 });
    expect(out[3]).toBeCloseTo(8.25, 5);
  });

  it('has the rig read every motion the client can ask for', () => {
    // The class check for a new motion (P9J adds more): an id in MOTION that no line of the rig
    // tests for would stand as an idle figure with nobody the wiser.
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    const ranges = [...shader.vertexShader.matchAll(/anim > ([\d.]+) && anim < ([\d.]+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])] as const,
    );
    expect(ranges.length).toBeGreaterThan(10);
    const ids = Object.entries(MOTION);
    expect(ids.length).toBeGreaterThan(10);
    for (const [name, id] of ids)
      expect(
        ranges.some(([a, b]) => id > a && id < b),
        `MOTION.${name} (${id})`,
      ).toBe(true);
    // The ids are a run with no gaps and no doubles, so the next free one is the highest plus one.
    const sorted = ids.map(([, id]) => id).sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]).toBe(sorted[i - 1]! + 1);
    expect(sorted[0]).toBe(MOTION.talk);
  });

  it('gives the rig and the client one lean for each kind of work, and the feet stay put under it', () => {
    // The rig's lines are written from the table the client reads, and they are in the shader.
    const glsl = workGlsl();
    for (const w of WORK_LEAN) {
      expect(glsl).toContain(`sin(t * ${Number.isInteger(w.rate) ? w.rate.toFixed(1) : w.rate} + seed)`);
      expect(glsl).toContain(`${w.base} + wBeat * ${w.swing}`);
    }
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    expect(shader.vertexShader).toContain(glsl);
    // The hips take BOW_HIPS of the bow (the client's lean, qBody and the legs) and the spine
    // the rest.
    expect(shader.vertexShader).toContain(`wHip = wLean * ${BOW_HIPS};`);
    expect(shader.vertexShader).toContain(
      'qBody = vec3(0.0, (cos(wHip) - 1.0) * Q_HIP, -sin(wHip) * Q_HIP);',
    );
    expect(shader.vertexShader).toContain('qAx = -wHip - knee * Q_SHIN_SHARE;');
    expect(shader.vertexShader).toContain('else if (work) qSpine = vec3(wLean - wHip,');
    expect(shader.vertexShader).toContain(`const float Q_HIP = ${Number(walkLegs().hip.toFixed(4))}`);
    for (let kind = 0; kind < 4; kind++) {
      const w = WORK_LEAN[kind]!;
      const at = workLean(kind, 1.3, 0.7);
      expect(at.beat).toBeCloseTo(Math.sin(1.3 * w.rate + 0.7), 12);
      expect(at.lean).toBeCloseTo(w.base + w.swing * at.beat, 12);
      // The bow: the body leans by L about the feet, the rig shifts the figure by qBody and turns
      // the legs back by L about the hips. A sole (the hip's height below the hip) ends where it stood.
      const L = at.lean * BOW_HIPS;
      const hip = walkLegs().hip;
      const body = [(Math.cos(L) - 1) * hip, -Math.sin(L) * hip];
      // The leg turned by -L about the hip, in the leaning body's own frame (y up, z forward).
      const sole = [hip - hip * Math.cos(L) + body[0]!, hip * Math.sin(L) + body[1]!];
      expect(Math.hypot(sole[0]!, sole[1]!)).toBeLessThan(1e-12);
    }
  });

  it('puts the hand where a thing fixed in the figure is held: the raised fist, the pole', () => {
    // The palm as the arm hangs (HAND_R is the right one; the left is its mirror).
    const palmR: [number, number, number] = [HAND_R[0], HAND_R[1], HAND_R[2]];
    const palmL: [number, number, number] = [-HAND_R[0], HAND_R[1], HAND_R[2]];
    const off = (a: readonly number[], b: readonly number[]): number =>
      Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    // A hanging arm's palm is where it was built.
    expect(off(armPoint(-1, { ax: 0, ay: 0, az: 0, elbow: 0 }, palmR), palmR)).toBeLessThan(1e-12);
    // An umbrella's handle and a lantern's pole are built at HAND_UP; the raised arm's fist is there.
    expect(off(armPoint(-1, ARM_UP, palmR), HAND_UP)).toBeLessThan(0.003);
    // The lamplighter's pole stands at POLE_GRIP in the left hand, which keeps still on a walk.
    expect(off(armPoint(1, ARM_FULL, palmL), POLE_GRIP)).toBeLessThan(0.003);
    // And the rig is told those poses, not a copy of them.
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    expect(shader.vertexShader).toContain(`qAx = ${ARM_UP.ax};`);
    expect(shader.vertexShader).toContain(`elbow = ${ARM_UP.elbow};`);
    expect(shader.vertexShader).toContain(`qAx = ${ARM_FULL.ax} + sway * 0.03;`);
    expect(shader.vertexShader).toContain(`elbow = ${ARM_FULL.elbow} - fw`);
  });
  it('seats the new legs: thighs level on a bench, shins near upright, knees up on the ground', () => {
    // Read the seated leg back out of the shader and check its shape (the body sits upright,
    // its slouch is in the spine above the hips).
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    const v = shader.vertexShader;
    const low = /if \(sitLow\) \{ qAx = (-?[\d.]+); knee = ([\d.]+) \+/.exec(v);
    const bench = /else \{ qAx = (-?[\d.]+); knee = ([\d.]+) \+ sin\(t \* 2\.1/.exec(v);
    expect(low).not.toBeNull();
    expect(bench).not.toBeNull();
    // Angles from straight down, forward positive.
    const benchThigh = -Number(bench![1]);
    const benchShin = benchThigh - Number(bench![2]);
    expect(Math.abs(benchThigh - Math.PI / 2)).toBeLessThan(0.08);
    expect(Math.abs(benchShin)).toBeLessThan(0.12);
    const lowThigh = -Number(low![1]);
    const lowShin = lowThigh - Number(low![2]);
    expect(lowThigh).toBeGreaterThan(Math.PI / 2 + 0.3);
    expect(lowShin).toBeGreaterThan(0);
    expect(lowShin).toBeLessThan(0.9);
  });

  it('stands on one leg: the hips shift over it and that leg turns back so the foot stays put', () => {
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    const v = shader.vertexShader;
    expect(v).toContain(`qBody.x = weight * ${STAND_HIP.shift};`);
    const turn = /qAz = -weight \* ([\d.]+);/.exec(v);
    expect(turn).not.toBeNull();
    // The sole, a hip's height below the hip, swings back by about the shift.
    const hip = walkLegs().hip;
    const drift = STAND_HIP.shift - hip * Math.sin(Number(turn![1]));
    expect(Math.abs(drift)).toBeLessThan(0.002);
  });
  it('tells a hem where both legs are before it lays it: the rig asks for each of them, then for the hem', () => {
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
    createResidentMaterial().onBeforeCompile(shader, null as never);
    const v = shader.vertexShader;
    // Whatever the legs do in a motion, the cloth is told: the same code turns a leg and is asked for it (hem.ts and its
    // test have what is done with it).
    const [left, right, own] = ['qRigSetAs(3.0);', 'qRigSetAs(4.0);', 'qRigSetAs(qOver'].map((x) =>
      v.indexOf(x),
    );
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(left!);
    expect(own).toBeGreaterThan(right!);
    expect(v).toContain('qHemL = vec4(qAx, qKneeL, qAz, qAy);');
    expect(v).toContain('qHemR = vec4(qAx, qKneeR, qAz, qAy);');
  });
});
