// Every hand on what it holds. The held poses (armPoses.ts) put the palm at their place under
// their spine, in the shader too; no hand goes into the head or the trunk; the carry's hands are
// under the bundle and two hands that meet do not cross; and, for every task, two hands working
// before the body stay on their own sides unless they share a tool.
import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FIDDLE_CHIN,
  GESTURE,
  GROUND_Y,
  HELD,
  IN_POCKET,
  PROPPED,
  SAID,
  SEATS,
  type HeldPose,
} from './armPoses';
// (The residents before the form they are made on: the two and the rig know one another, and come up in that order.)
import { CARRY_AT } from './kits/residents';
import { trunkLift } from './kits/figureForm';
import { createResidentMaterial } from './materials';
import { ELBOW_Y, FIGURE, HEAD_CZ, PALM_R, RIG, RIG_PIVOTS, SPINE_PIVOT } from './rig';
import { TASK, TASK_KINDS, TASKS } from './tasks';
import { armGlsl, armPoint, spineTurn, type ArmPose } from './walk';

type V3 = [number, number, number];
const off = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const palm = (side: 1 | -1): V3 => [side > 0 ? -PALM_R[0] : PALM_R[0], PALM_R[1], PALM_R[2]];
const mirror = (p: Readonly<ArmPose>): ArmPose => ({ ax: p.ax, ay: -p.ay, az: -p.az, elbow: p.elbow });

/** Where a held pose's palm is, the spine and all. */
function palmOf(h: HeldPose, side: 1 | -1 = h.side): V3 {
  const pose = side === h.side ? h.pose : mirror(h.pose);
  return spineTurn(armPoint(side, pose, palm(side)), h.spine, SPINE_PIVOT);
}

/** A point of the hanging hand as its wrist (`qWrist`) and its forearm (`qTurnIn`) turn it (hands.ts, but for the fingers). */
function atHand(side: 1 | -1, p: V3, wrist: readonly [number, number], turn = 0): V3 {
  const [wx, wy, wz] = [side * FIGURE.wristX, FIGURE.wrist, 0.0009];
  let [x, y, z] = [p[0] - wx, p[1] - wy, p[2] - wz];
  if (y < 0) {
    const a = -side * wrist[0];
    [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    const b = -wrist[1];
    [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
  }
  const c = -side * turn;
  return [wx + x * Math.cos(c) + z * Math.sin(c), wy + y, wz - x * Math.sin(c) + z * Math.cos(c)];
}

/** Points down the forearm of a held pose from the elbow to the wrist, and the half thickness of the arm there. */
function forearm(h: HeldPose): { p: V3; r: number }[] {
  return [0.165, 0.158, 0.15, 0.142, 0.135].map((y) => {
    const u = (ELBOW_Y - y) / (ELBOW_Y - FIGURE.wrist);
    const x = h.side * (FIGURE.elbowX + (FIGURE.wristX - FIGURE.elbowX) * u);
    return {
      p: spineTurn(armPoint(h.side, h.pose, [x, y, 0.0005]), h.spine, SPINE_PIVOT),
      r: 0.0062 - 0.0014 * u,
    };
  });
}

/** Inside the head (an ellipsoid a hair inside its skin) or the trunk's core. */
function inBody(p: readonly number[]): boolean {
  const mid = (FIGURE.chin + FIGURE.crown) / 2;
  const head = (p[0]! / 0.015) ** 2 + ((p[1]! - mid) / 0.02) ** 2 + ((p[2]! - HEAD_CZ) / 0.017) ** 2;
  const trunk =
    Math.abs(p[0]!) < 0.024 && p[1]! > 0.14 && p[1]! < FIGURE.shoulderY && Math.abs(p[2]!) < 0.016;
  return head < 1 || trunk;
}

function shaderText(): string {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
  } as unknown as Parameters<NonNullable<ReturnType<typeof createResidentMaterial>['onBeforeCompile']>>[0];
  createResidentMaterial().onBeforeCompile(shader, null as never);
  return shader.vertexShader;
}

describe('P11C hands on what they hold', () => {
  it("puts every held pose's palm at its place, and the rig is told the same numbers", () => {
    const text = shaderText();
    for (const [name, h] of Object.entries(HELD)) {
      expect(off(palmOf(h), h.at), name).toBeLessThan(0.0015);
      expect(inBody(palmOf(h)), `${name} in the body`).toBe(false);
      const g = armGlsl(h.pose);
      for (const n of [g.ax, g.elbow]) expect(text, `${name} in the shader`).toContain(n);
    }
  });

  it('carries a bundle on both hands under its foot, each on its own side', () => {
    const l = palmOf(HELD.carry, 1);
    const r = palmOf(HELD.carry, -1);
    for (const h of [l, r]) {
      expect(Math.abs(h[1] - CARRY_AT[1])).toBeLessThan(0.004);
      expect(Math.abs(h[2] - CARRY_AT[2])).toBeLessThan(0.008);
    }
    expect(l[0]).toBeGreaterThan(0.008);
    expect(r[0]).toBeLessThan(-0.008);
  });

  it('meets the hands at the middle for a clap and parts them between', () => {
    const l = palmOf(HELD.clapIn, 1);
    const r = palmOf(HELD.clapIn, -1);
    expect(l[0]).toBeGreaterThan(0);
    expect(l[0] - r[0]).toBeLessThan(0.012);
    expect(palmOf(HELD.clapOut, 1)[0] - palmOf(HELD.clapOut, -1)[0]).toBeGreaterThan(0.04);
  });

  it('holds the fiddle out from the chin by its length at the shoulder, the bow before the chest', () => {
    const nut = palmOf(HELD.fiddle);
    const len = off(nut, FIDDLE_CHIN);
    expect(len).toBeGreaterThan(0.06);
    expect(len).toBeLessThan(0.085);
    expect(Math.abs(nut[1] - FIDDLE_CHIN[1])).toBeLessThan(0.015);
    // Out to the left and forward.
    expect(nut[0]).toBeGreaterThan(FIDDLE_CHIN[0] + 0.02);
    expect(nut[2]).toBeGreaterThan(FIDDLE_CHIN[2] + 0.03);
    const bow = palmOf(HELD.bow);
    expect(bow[2]).toBeGreaterThan(0.03);
    expect(Math.abs(bow[1] - FIDDLE_CHIN[1])).toBeLessThan(0.02);
  });

  it('keeps two hands working before the body on their own sides, unless they share a tool, in every task', () => {
    const shared = new Set<number>([TASK.chop, TASK.hoe, TASK.scythe]);
    for (const kind of TASK_KINDS) {
      const def = TASKS[kind];
      for (const key of [0, 1] as const) {
        const r = armPoint(-1, def.right[key], palm(-1));
        const l = armPoint(1, def.left[key], palm(1));
        expect(inBody(r), `task ${kind} right ${key} in the body`).toBe(false);
        expect(inBody(l), `task ${kind} left ${key} in the body`).toBe(false);
        if (shared.has(kind)) continue;
        expect(r[0], `task ${kind} pose ${key}: the hands cross`).toBeLessThan(l[0]);
      }
    }
  });

  it('carries the arms where one carries them: behind the back, folded clear of the chest, clasped below the belt, on the hip', () => {
    const behind = [palmOf(HELD.behindL), palmOf(HELD.behindR)];
    for (const p of behind) {
      expect(p[2]).toBeLessThan(-0.02);
      expect(p[1]).toBeGreaterThan(FIGURE.fork);
      expect(p[1]).toBeLessThan(FIGURE.waist);
      expect(Math.abs(p[0])).toBeLessThan(0.01);
    }
    // With the elbows drawn back and little further out than an arm that hangs, or it is hands on hips from in front.
    for (const [h, joint] of [
      [HELD.behindL, RIG.forearmL],
      [HELD.behindR, RIG.forearmR],
    ] as const) {
      const elbow = armPoint(h.side, { ...h.pose, elbow: 0 }, RIG_PIVOTS[joint] as V3);
      expect(Math.abs(elbow[0])).toBeLessThan(FIGURE.elbowX + 0.006);
      expect(elbow[2]).toBeLessThan(-0.012);
    }
    // One holds the other: a hand's length between the palms at most.
    expect(off(behind[0]!, behind[1]!)).toBeLessThan(0.014);
    const clasped = [palmOf(HELD.claspedL), palmOf(HELD.claspedR)];
    for (const p of clasped) {
      expect(p[2]).toBeGreaterThan(0.024);
      expect(p[1]).toBeLessThan(FIGURE.waist);
    }
    expect(off(clasped[0]!, clasped[1]!)).toBeLessThan(0.014);
    // Folded: each hand past the middle to the other side, the right forearm under the left, neither through the chest.
    const [l, r] = [palmOf(HELD.foldedL), palmOf(HELD.foldedR)];
    expect(l[0]).toBeLessThan(-0.005);
    expect(r[0]).toBeGreaterThan(0.005);
    expect(l[1] - r[1]).toBeGreaterThan(0.009);
    for (const h of [
      HELD.behindL,
      HELD.behindR,
      HELD.foldedL,
      HELD.foldedR,
      HELD.claspedL,
      HELD.claspedR,
      HELD.onHip,
    ])
      for (const { p, r: thick } of forearm(h))
        expect(trunkLift(p) - thick, `at ${p.join(' ')}`).toBeGreaterThan(-0.0008);
    // The hand on the hip lies on it, the elbow well out.
    const hip = palmOf(HELD.onHip);
    expect(trunkLift(hip)).toBeLessThan(0.007);
    expect(armPoint(1, { ...HELD.onHip.pose, elbow: 0 }, [FIGURE.elbowX, ELBOW_Y, 0])[0]).toBeGreaterThan(
      0.05,
    );
  });

  it('puts a hand in a pocket into the pocket: the wrist at its edge, the palm and the fingers inside the cloth', () => {
    const at = (p: V3): V3 => armPoint(1, IN_POCKET.pose, atHand(1, p, IN_POCKET.wrist));
    const middle = at(palm(1));
    expect(off(middle, IN_POCKET.at)).toBeLessThan(0.0015);
    // Half a hand's thickness and more under the hip's own surface, and so are the fingertips.
    expect(trunkLift(middle)).toBeLessThan(-0.0008);
    expect(trunkLift(at([FIGURE.palmX, FIGURE.fingertips, 0.002]))).toBeLessThan(-0.002);
    // The forearm comes down to it from outside.
    expect(trunkLift(at([FIGURE.elbowX, 0.16, 0]))).toBeGreaterThan(0.01);
    const wrist = at([FIGURE.wristX, FIGURE.wrist, 0.0009]);
    expect(Math.abs(trunkLift(wrist))).toBeLessThan(0.004);
    const text = shaderText();
    expect(text).toContain(armGlsl(IN_POCKET.pose).elbow);
  });

  it('says things with the hands before the body, in the light, and every gesture has its own place there', () => {
    const text = shaderText();
    const places: V3[] = [];
    for (const [name, h] of Object.entries(SAID)) {
      const p = palmOf(h);
      expect(off(p, h.at), name).toBeLessThan(0.0015);
      expect(inBody(p), `${name} in the body`).toBe(false);
      // Between the belt and the chin, in front.
      expect(p[1], name).toBeGreaterThan(FIGURE.waist);
      expect(p[1], name).toBeLessThan(FIGURE.chin);
      expect(p[2], name).toBeGreaterThan(0.02);
      for (const { p: q, r } of forearm(h))
        expect(trunkLift(q) - r, `${name} through the chest`).toBeGreaterThan(-0.001);
      for (const n of [armGlsl(h.pose).ax, armGlsl(h.pose).elbow])
        expect(text, `${name} in the shader`).toContain(n);
      places.push(p);
    }
    // This big is wider than the shoulders, and wider again at the beat.
    expect(palmOf(SAID.wider)[0]).toBeGreaterThan(palmOf(SAID.wide)[0] + 0.015);
    // The counting hand comes down onto the other's palm.
    expect(palmOf(SAID.counts)[1] - palmOf(SAID.cupped)[1]).toBeGreaterThan(0.008);
    expect(Object.values(GESTURE)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('rests the hands of whoever sits on what they sit with: the lap, the knees, the shins, the grass', () => {
    for (const [name, h] of Object.entries(SEATS)) {
      expect(off(palmOf(h), h.at), name).toBeLessThan(0.0015);
      expect(inBody(palmOf(h)), `${name} in the body`).toBe(false);
    }
    // Those that lean on the grass have the palm on it, a hand's thickness up, and the fingers no deeper.
    for (const [name, h] of Object.entries(PROPPED)) {
      const at = (p: V3): V3 =>
        spineTurn(armPoint(1, h.pose, atHand(1, p, h.wrist, h.turn)), h.spine, SPINE_PIVOT);
      expect(off(at(palm(1)), h.at), name).toBeLessThan(0.0015);
      expect(at(palm(1))[1] - GROUND_Y, name).toBeGreaterThan(0);
      expect(at(palm(1))[1] - GROUND_Y, name).toBeLessThan(0.01);
      expect(at([FIGURE.palmX, FIGURE.fingertips, 0.002])[1] - GROUND_Y, name).toBeGreaterThan(-0.004);
    }
  });

  it('gives a partner a hand that reaches the middle between the two', () => {
    const p = palmOf(HELD.partner);
    expect(p[0]).toBeGreaterThan(0.06);
    expect(p[1]).toBeLessThan(FIGURE.waist);
    expect(HELD.partner.pose.elbow).toBeGreaterThan(0.5);
  });
});
