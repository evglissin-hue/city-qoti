// The things people do, held to the rig's own sums: the table in the shader, the beat the client
// reads, the hands on the tools, and the class checks over every task and every hand prop (nothing
// in the ground, nothing through the body, both hands where a two-handed tool is held).
import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import {
  HAND_PROPS,
  handPropBuilder,
  handPropTool,
  MOUTH_REST,
  PALM_R,
  palmAt,
  TOOL_GRIPS,
} from './kits/handProps';
import { HAND_R, PROP_KINDS, propGeometry, SAWHORSE } from './kits/residents';
import { createResidentMaterial, GREET, MOTION, SIT_MOUTH, SLEEP } from './materials';
import { RIG, SPINE_PIVOT } from './rig';
import {
  armRest,
  SLEEP_LEAN,
  TASK,
  TASK_KINDS,
  taskBeat,
  taskBody,
  taskGlsl,
  TASKS,
  TURN_HIPS,
  type TaskKind,
} from './tasks';
import { armPoint, BOW_HIPS, spineTurn, walkLegs, type ArmPose } from './walk';

type V3 = [number, number, number];
const off = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

function shaderText(): string {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
  createResidentMaterial().onBeforeCompile(shader, null as never);
  return shader.vertexShader;
}

/**
 * A point of the figure (above the waist) at a task's key pose as drawn: P11C: the spine's share of
 * the bow and the turn, then the rig's bow at the hips (qBody) and the client's lean by the hips' share.
 */
function drawn(kind: TaskKind, key: 0 | 1, q: V3): V3 {
  const def = TASKS[kind];
  const lean = def.lean[key] * BOW_HIPS;
  const p = spineTurn(q, [def.lean[key] * (1 - BOW_HIPS), 0, def.turn[key] * (1 - TURN_HIPS)], SPINE_PIVOT);
  const hip = walkLegs().hip;
  const y = p[1] + (Math.cos(lean) - 1) * hip;
  const z = p[2] - Math.sin(lean) * hip;
  return [p[0], y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)];
}

describe('P9J things people do', () => {
  it('writes every task into the rig, and the new motions and kinds are named', () => {
    const text = shaderText();
    expect(text).toContain(taskGlsl());
    expect(text).toContain('float qTaskBeat(float c, float duty, float rise)');
    expect(MOTION.task).toBe(30);
    expect(MOTION.sleep).toBe(31);
    expect(TASK_KINDS).toEqual([...TASK_KINDS].sort((a, b) => a - b));
    expect(TASK_KINDS.length).toBe(Object.keys(TASKS).length);
    // Each kind's row tests its own number, so a new task cannot fall through to the last row.
    for (let i = 0; i < TASK_KINDS.length - 1; i++) expect(text).toContain(`kind < ${TASK_KINDS[i]! + 0.5})`);
    expect(SLEEP).toEqual({ trunk: 0, flat: 1 });
    expect(SIT_MOUTH).toBe(3);
    expect(GREET.hat).toBe(1);
  });

  it('beats between rest and the peak, holds at rest outside the stroke, and lags the left hand', () => {
    for (const k of TASK_KINDS) {
      const def = TASKS[k];
      // A driven one goes by the phase its scene gives it, and never by the clock.
      if (def.rate === 0) {
        for (const s of [0, 1.3, 9])
          for (const [phase, beat] of [
            [-0.2, 0],
            [0.4, 0.4],
            [1.7, 1],
          ] as const) {
            const body = taskBody(k, s, 0.37, phase);
            expect(body.beat).toBe(beat);
            expect(body.lean).toBeCloseTo(def.lean[0] + (def.lean[1] - def.lean[0]) * beat, 12);
          }
        continue;
      }
      let peak = 0;
      for (let s = 0; s < 40; s += 0.013) {
        const b = taskBeat(def, s, 0.37);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThanOrEqual(1);
        peak = Math.max(peak, b);
        const body = taskBody(k, s, 0.37);
        expect(body.beat).toBe(b);
        expect(body.lean).toBeCloseTo(def.lean[0] + (def.lean[1] - def.lean[0]) * b, 12);
      }
      expect(peak, `task ${k} reaches its peak`).toBeGreaterThan(0.98);
    }
    // Hand over hand at the well: when one is up the other is down.
    const draw = TASKS[TASK.draw];
    for (let s = 0; s < 6; s += 0.1) {
      const r = taskBeat(draw, s, 0.2);
      const l = taskBeat(draw, s, 0.2, draw.lag);
      expect(r + l).toBeGreaterThan(0.6);
      expect(r + l).toBeLessThan(1.4);
    }
  });

  it('takes a point back to the hanging arm and out again', () => {
    const poses: ArmPose[] = TASK_KINDS.flatMap((k) => [...TASKS[k].right, ...TASKS[k].left]);
    for (const p of poses)
      for (const side of [1, -1] as const) {
        const q: V3 = [0.02, 0.14, 0.07];
        expect(off(armPoint(side, p, armRest(side, p, q)), q)).toBeLessThan(1e-12);
      }
    expect(PALM_R).toEqual([HAND_R[0], HAND_R[1], HAND_R[2]]);
  });

  it('puts the left hand on a two-handed tool in both poses of the stroke', () => {
    const palmL: V3 = [-PALM_R[0], PALM_R[1], PALM_R[2]];
    for (const [name, g] of Object.entries(TOOL_GRIPS)) {
      const def = TASKS[g.task as TaskKind];
      const rest = armRest(-1, g.build, g.grip);
      for (const key of [0, 1] as const) {
        const grip = armPoint(-1, def.right[key], rest);
        const hand = armPoint(1, def.left[key], palmL);
        expect(off(grip, hand), `${name}, pose ${key}`).toBeLessThan(0.004);
      }
    }
  });

  it('builds every hand prop, registered once as a prop kind, its tools on the right forearm', () => {
    for (const kind of HAND_PROPS) {
      expect(PROP_KINDS).toContain(kind);
      const g = propGeometry(kind);
      const pos = g.getAttribute('position');
      expect(pos.count, kind).toBeGreaterThan(20);
      for (let i = 0; i < pos.count * 3; i++) expect(Number.isFinite(pos.array[i]!)).toBe(true);
      if (handPropTool(kind) !== null) {
        const rig = g.getAttribute('rig');
        for (let v = 0; v < rig.count; v++) expect(rig.getX(v), kind).toBe(RIG.forearmR);
      }
    }
    expect([...PROP_KINDS]).toEqual([...PROP_KINDS].sort());
  });

  it('keeps every tool out of the ground and out of the body through its stroke', () => {
    for (const kind of HAND_PROPS) {
      const task = handPropTool(kind);
      if (task === null) continue;
      const def = TASKS[task as TaskKind];
      const b = handPropBuilder(kind);
      const g = b.build();
      const pos = g.getAttribute('position');
      for (const key of [0, 1] as const) {
        let low = Infinity;
        let inside = 0;
        for (let v = 0; v < pos.count; v++) {
          const rest: V3 = [pos.getX(v), pos.getY(v), pos.getZ(v)];
          const p = armPoint(-1, def.right[key], rest);
          // The torso's core (a little inside its skin): from the hips to the shoulders.
          if (Math.abs(p[0]) < 0.03 && p[1] > 0.125 && p[1] < 0.19 && Math.abs(p[2]) < 0.022) inside++;
          // The fishing line goes down to the water below the bank: only the rod is held to the ground.
          if (kind === 'rod' && p[2] > 0.3 && p[1] < 0.1) continue;
          low = Math.min(low, drawn(task as TaskKind, key, p)[1]);
        }
        expect(inside, `${kind} through the body, pose ${key}`).toBe(0);
        expect(low, `${kind} into the ground, pose ${key}`).toBeGreaterThan(-0.004);
      }
    }
  });

  it('runs the saw teeth along the plank on the sawhorse through the stroke, at the cut', () => {
    const def = TASKS[TASK.saw];
    const pos = handPropBuilder('saw').build().getAttribute('position');
    const hip = walkLegs().hip;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const [a, b] = def.right;
      const p: ArmPose = {
        ax: a.ax + (b.ax - a.ax) * t,
        ay: a.ay + (b.ay - a.ay) * t,
        az: a.az + (b.az - a.az) * t,
        elbow: a.elbow + (b.elbow - a.elbow) * t,
      };
      const bow = def.lean[0] + (def.lean[1] - def.lean[0]) * t;
      // The spine's share of the bow, then the hips'.
      const lean = bow * BOW_HIPS;
      let low: V3 = [0, Infinity, 0];
      for (let v = 0; v < pos.count; v++) {
        const q = spineTurn(
          armPoint(-1, p, [pos.getX(v), pos.getY(v), pos.getZ(v)]),
          [bow * (1 - BOW_HIPS), 0, 0],
          SPINE_PIVOT,
        );
        const y = q[1] + (Math.cos(lean) - 1) * hip;
        const z = q[2] - Math.sin(lean) * hip;
        const d: V3 = [
          q[0],
          y * Math.cos(lean) - z * Math.sin(lean),
          y * Math.sin(lean) + z * Math.cos(lean),
        ];
        if (d[1] < low[1]) low = d;
      }
      // The teeth in the kerf or just above it, over the plank, never sawing the air beside it.
      expect(low[1], `teeth height at ${t}`).toBeGreaterThan(SAWHORSE.top - 0.008);
      expect(low[1], `teeth height at ${t}`).toBeLessThan(SAWHORSE.top + 0.01);
      expect(low[0]).toBeGreaterThan(SAWHORSE.x0);
      expect(low[0]).toBeLessThan(SAWHORSE.x1);
      expect(low[2]).toBeGreaterThan(SAWHORSE.z0);
      expect(low[2]).toBeLessThan(SAWHORSE.z1);
    }
    // The sawhorse stands on the ground, ahead of the feet.
    const g = propGeometry('sawhorse').getAttribute('position');
    for (let v = 0; v < g.count; v++) {
      expect(g.getY(v)).toBeGreaterThan(-0.002);
      expect(g.getZ(v)).toBeGreaterThan(0.09);
    }
  });

  it('tips the cup to the lips when the hand comes up to the mouth', () => {
    // Upright at rest, and at the mouth (the rig's pipe pose at the top of the draw) its open top
    // faces back toward the face.
    const g = propGeometry('cup');
    const pos = g.getAttribute('position');
    let top: V3 = [0, -1, 0];
    let bottom: V3 = [0, 1, 0];
    for (let v = 0; v < pos.count; v++) {
      const p = armPoint(-1, MOUTH_REST, [pos.getX(v), pos.getY(v), pos.getZ(v)]);
      if (p[1] > top[1]) top = p;
      if (p[1] < bottom[1]) bottom = p;
    }
    expect(top[1] - bottom[1]).toBeGreaterThan(0.012);
    const mouth: ArmPose = { ax: -1.0, ay: 0.57, az: 0, elbow: 1.69 };
    const hand = palmAt(mouth);
    expect(off(hand, [0, 0.224, 0.03])).toBeLessThan(0.03);
  });

  it('lays a sleeper back by the lean the rig turns the legs for', () => {
    const text = shaderText();
    expect(text).toContain(`${(-Math.PI / 2 - SLEEP_LEAN[0]).toFixed(3)}`);
    expect(SLEEP_LEAN[1]).toBeLessThan(-1.4);
  });
});
