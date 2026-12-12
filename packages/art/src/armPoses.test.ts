// P11C: every hand on what it holds. The held poses (armPoses.ts) put the palm at their place under
// their spine, in the shader too; no hand goes into the head or the trunk; the carry's hands are
// under the bundle and two hands that meet do not cross; and, for every task, two hands working
// before the body stay on their own sides unless they share a tool.
import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { FIDDLE_CHIN, HELD, type HeldPose } from './armPoses';
import { CARRY_AT } from './kits/residents';
import { createResidentMaterial } from './materials';
import { FIGURE, HEAD_CZ, PALM_R, SPINE_PIVOT } from './rig';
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
});
