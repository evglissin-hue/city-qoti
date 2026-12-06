// @vitest-environment happy-dom
import type { MapReader } from '@qoti/sim';
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import {
  CameraController,
  CLEARANCE,
  curvedPitch,
  gazeLift,
  ORBIT_PITCH,
  orbitGoal,
  smoothDamp,
  STREET_AT,
  STREET_FROM,
  streetShare,
} from './camera';
import { ORBIT_SPEED } from './teaBreak';

describe('camera smoothing', () => {
  it('glides to the target without overshoot, at any frame rate', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const vel = { v: 0 };
      let x = 0;
      let max = 0;
      for (let t = 0; t < 2; t += dt) {
        x = smoothDamp(x, 10, vel, 0.16, dt);
        max = Math.max(max, x);
      }
      expect(max).toBeLessThanOrEqual(10.0001);
      expect(x).toBeCloseTo(10, 3);
    }
  });
});

describe('V4.0: the tea break camera hooks', () => {
  it('saves a view and puts it back exactly', () => {
    const el = document.createElement('div');
    const camera = new PerspectiveCamera();
    const rig = new CameraController(camera, { height: () => 0 } as unknown as MapReader, el);
    rig.focus(40, 50, 80);
    rig.snap();
    const saved = rig.saveView();
    const pose = camera.position.clone();
    rig.panByPixels(200, 100);
    rig.rotateBy(0.7, 0.1);
    for (let i = 0; i < 60; i++) rig.update(1 / 60);
    expect(camera.position.distanceTo(pose)).toBeGreaterThan(1);
    rig.restoreView(saved);
    expect(rig.saveView()).toEqual(saved);
    expect(camera.position.distanceTo(pose)).toBeLessThan(1e-9);
    // Restored means settled: no glide left over.
    expect(rig.update(1 / 60)).toBe(false);
    rig.dispose();
  });
});

describe('V4C: the tea break orbit', () => {
  const make = () => {
    const camera = new PerspectiveCamera();
    const rig = new CameraController(
      camera,
      { height: () => 0 } as unknown as MapReader,
      document.createElement('div'),
    );
    rig.reducedMotion = false;
    return rig;
  };
  const deg = (r: number) => (r * 180) / Math.PI;

  it('orbitGoal keeps distance, pitch, speed and the center inside bounds', () => {
    expect(orbitGoal({ x: 5, z: 5, distance: 1, speed: 0 }).distance).toBe(4.5);
    expect(orbitGoal({ x: 5, z: 5, distance: 9999, speed: 0 }).distance).toBe(320);
    const g = orbitGoal({ x: 5, z: 5, distance: 40, speed: 0 });
    expect(deg(g.pitch)).toBeCloseTo(45, 6);
    expect(deg(g.pitch)).toBeGreaterThanOrEqual(30);
    expect(deg(g.pitch)).toBeLessThanOrEqual(65);
    expect(ORBIT_PITCH).toBeCloseTo(g.pitch, 9);
    expect(orbitGoal({ x: 0, z: 0, distance: 40, speed: 5 }).speed).toBeCloseTo((2 * Math.PI) / 60, 9);
    expect(orbitGoal({ x: 0, z: 0, distance: 40, speed: -5 }).speed).toBeCloseTo(-(2 * Math.PI) / 60, 9);
    expect(orbitGoal({ x: 0, z: 0, distance: 40, speed: Number.NaN }).speed).toBe(0);
    const edge = orbitGoal({ x: -50, z: 99999, distance: 40, speed: 0 });
    expect(edge.x).toBe(0);
    expect(edge.z).toBeGreaterThan(0);
    expect(edge.z).toBeLessThan(99999);
  });

  it('turns the yaw steadily, stays inside the play clamp, and keeps moving', () => {
    const rig = make();
    rig.setDrift(true);
    rig.orbit({ x: 60, z: 60, distance: 34, speed: ORBIT_SPEED });
    expect(rig.orbiting).toBe(true);
    for (let i = 0; i < 600; i++) rig.update(1 / 60);
    const y0 = rig.saveView().yaw;
    let moving = true;
    for (let i = 0; i < 600; i++) {
      moving = rig.update(1 / 60) && moving;
      const v = rig.saveView();
      expect(deg(v.pitch)).toBeGreaterThanOrEqual(30);
      expect(deg(v.pitch)).toBeLessThanOrEqual(65);
      expect(v.distance).toBeGreaterThanOrEqual(12);
      expect(v.distance).toBeLessThanOrEqual(320);
    }
    expect(moving).toBe(true);
    expect(rig.saveView().yaw - y0).toBeCloseTo(ORBIT_SPEED * 10, 3);
    rig.dispose();
  });

  it('restoreView after orbiting puts the view back and stops the orbit', () => {
    const rig = make();
    rig.focus(40, 50, 80);
    rig.snap();
    const saved = rig.saveView();
    rig.setDrift(true);
    rig.orbit({ x: 100, z: 100, distance: 34, speed: ORBIT_SPEED });
    for (let i = 0; i < 300; i++) rig.update(1 / 60);
    expect(rig.saveView()).not.toEqual(saved);
    rig.restoreView(saved);
    expect(rig.saveView()).toEqual(saved);
    expect(rig.orbiting).toBe(false);
    expect(rig.update(1 / 60)).toBe(false);
    rig.dispose();
  });

  it('drift makes a focus settle more slowly', () => {
    const settle = (drift: boolean) => {
      const rig = make();
      rig.snap();
      rig.setDrift(drift);
      rig.focus(rig.saveView().x + 60, rig.saveView().z);
      const x0 = rig.saveView().x - 60;
      for (let i = 0; i < 30; i++) rig.update(1 / 60);
      const got = (rig as unknown as { view: { x: number } }).view.x;
      rig.dispose();
      return got - x0;
    };
    expect(settle(true)).toBeLessThan(settle(false));
  });

  it('a drifting follow never comes to rest: the view turns slowly about the resident', () => {
    const rig = make();
    rig.snap();
    rig.setDrift(true);
    rig.focus(rig.saveView().x, rig.saveView().z);
    const y0 = rig.saveView().yaw;
    let moving = true;
    for (let i = 0; i < 600; i++) moving = rig.update(1 / 60) && moving;
    expect(moving).toBe(true);
    // Ten seconds at a full turn in four minutes.
    expect(rig.saveView().yaw - y0).toBeCloseTo((10 * 2 * Math.PI) / 240, 3);
    rig.setDrift(false);
    rig.dispose();
  });

  it('with calm motion the circle does not turn the yaw', () => {
    const rig = make();
    rig.reducedMotion = true;
    rig.orbit({ x: 60, z: 60, distance: 34, speed: ORBIT_SPEED });
    const y0 = rig.saveView().yaw;
    for (let i = 0; i < 300; i++) rig.update(1 / 60);
    expect(rig.saveView().yaw).toBe(y0);
    rig.dispose();
  });
});

describe('P6C: the zoom curve', () => {
  const deg = (r: number) => (r * 180) / Math.PI;
  const rad = (d: number) => (d * Math.PI) / 180;

  it('leaves the wide views alone and comes down to about 22 degrees at the nearest', () => {
    for (const p of [30, 45, 65]) {
      expect(curvedPitch(rad(p), STREET_FROM)).toBeCloseTo(rad(p), 9);
      expect(curvedPitch(rad(p), 70)).toBeCloseTo(rad(p), 9);
    }
    expect(deg(curvedPitch(ORBIT_PITCH, STREET_AT))).toBeCloseTo(22, 6);
    // The player's own tilt still works at street level, inside a narrower range.
    const lo = deg(curvedPitch(rad(30), STREET_AT));
    const hi = deg(curvedPitch(rad(65), STREET_AT));
    expect(lo).toBeGreaterThan(5);
    expect(lo).toBeLessThan(16);
    expect(hi).toBeGreaterThan(30);
    expect(hi).toBeLessThan(40);
  });

  it('is monotone: closer never looks steeper, and a steeper tilt stays steeper', () => {
    for (const p of [30, 40, 45, 55, 65]) {
      let prev = -Infinity;
      for (let d = STREET_AT; d <= 40; d += 0.25) {
        const c = curvedPitch(rad(p), d);
        expect(c).toBeGreaterThanOrEqual(prev - 1e-12);
        expect(c).toBeLessThanOrEqual(rad(p) + 1e-12);
        prev = c;
      }
    }
    for (let d = STREET_AT; d <= 30; d += 1)
      expect(curvedPitch(rad(50), d)).toBeGreaterThan(curvedPitch(rad(40), d));
    expect(streetShare(STREET_AT)).toBe(1);
    expect(streetShare(STREET_FROM)).toBe(0);
    expect(gazeLift(STREET_FROM)).toBe(0);
    expect(gazeLift(STREET_AT)).toBeGreaterThan(0.4);
  });

  it('the wheel reaches street level, and the curve eases smoothly on the way in', () => {
    const camera = new PerspectiveCamera();
    const reader = { height: () => 0, tree: () => 0, occupant: () => 0 } as unknown as MapReader;
    const rig = new CameraController(camera, reader, document.createElement('div'));
    rig.reducedMotion = false;
    rig.focus(100, 100, 40);
    rig.snap();
    const tilt = () => {
      const d = camera.getWorldDirection(camera.position.clone());
      return deg(Math.asin(-d.y));
    };
    let prev = tilt();
    for (let i = 0; i < 400; i++) {
      // A wheel notch every tenth of a second, as a player rolls it in.
      if (i % 6 === 0) rig.zoomBy(0.85);
      rig.update(1 / 60);
      // The view tilts up toward the horizon steadily: never back, never a jump.
      const now = tilt();
      expect(now).toBeLessThanOrEqual(prev + 1e-6);
      expect(prev - now).toBeLessThan(4);
      prev = now;
    }
    expect(rig.saveView().distance).toBe(STREET_AT);
    // At the street the gaze looks over the top: the horizon is on screen (the view's upper edge
    // points above level).
    const dir = camera.getWorldDirection(camera.position.clone());
    const below = Math.asin(-dir.y);
    expect(deg(below)).toBeLessThan(15);
    expect(camera.position.y).toBeGreaterThan(1);
    rig.dispose();
  });
});

describe('P6C: clearance', () => {
  // A valley with a row of tall buildings along x = 100 to 110, a rise to the west and a tree.
  const reader = {
    height: (x: number) => (x < 90 ? 6 : 0),
    tree: (x: number, z: number) => (x === 120 && z === 100 ? 1 : 0),
    occupant: (x: number) => (x >= 100 && x <= 110 ? 7 : 0),
  } as unknown as MapReader;
  const ROOF = 2.4;
  const make = () => {
    const camera = new PerspectiveCamera();
    const rig = new CameraController(camera, reader, document.createElement('div'));
    rig.obstacleTop = (x) => (x >= 100 && x <= 110 ? ROOF : null);
    rig.reducedMotion = false;
    return { camera, rig };
  };

  it('never goes below a roof, the ground or a tree, at any yaw, while gliding in', () => {
    for (const [fx, fz] of [
      [105, 100],
      [112, 100],
      [91, 100],
      [121, 100],
    ] as const) {
      for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 6) {
        const { camera, rig } = make();
        rig.focus(fx, fz, 40);
        rig.snap();
        rig.rotateBy(yaw, -1);
        rig.zoomBy(0.01);
        for (let i = 0; i < 200; i++) {
          rig.update(1 / 60);
          const { x, y, z } = camera.position;
          const tx = Math.floor(x);
          const tz = Math.floor(z);
          const ground = reader.height(tx, tz) * 0.5;
          expect(y).toBeGreaterThan(ground + 0.05);
          if (reader.occupant(tx, tz)) expect(y).toBeGreaterThan(ROOF + 0.05);
          if (reader.tree(tx, tz)) expect(y).toBeGreaterThan(ground + 1.7);
        }
        // Settled, it keeps the full clearance over a roof.
        const t = Math.floor(camera.position.x);
        if (reader.occupant(t, Math.floor(camera.position.z)))
          expect(camera.position.y).toBeGreaterThanOrEqual(ROOF + CLEARANCE - 0.01);
        rig.dispose();
      }
    }
  });

  it('a snap lands clear at once', () => {
    const { camera, rig } = make();
    rig.focus(105, 95, STREET_AT);
    rig.restoreView({ ...rig.saveView(), yaw: Math.PI, pitch: ORBIT_PITCH });
    expect(camera.position.y).toBeGreaterThanOrEqual(ROOF + CLEARANCE - 1e-6);
    rig.dispose();
  });

  it('sees over a roof between it and the focus', () => {
    // One tall cottage on x = 108 and 109; the player looks at the lane at x = 112 from the west.
    const lane = {
      height: () => 0,
      tree: () => 0,
      occupant: (x: number) => (x === 108 || x === 109 ? 3 : 0),
    } as unknown as MapReader;
    const camera = new PerspectiveCamera();
    const rig = new CameraController(camera, lane, document.createElement('div'));
    rig.obstacleTop = (x) => (x === 108 || x === 109 ? ROOF : null);
    rig.focus(112, 100.5, 6);
    rig.restoreView({ ...rig.saveView(), yaw: -Math.PI / 2, pitch: ORBIT_PITCH });
    for (let i = 0; i < 120; i++) rig.update(1 / 60);
    const c = camera.position;
    expect(c.x).toBeLessThan(108);
    // Along the line from the focus to the camera, every point over the roof passes above it.
    for (let s = 0.25; s < 1; s += 0.02) {
      const x = 112 + (c.x - 112) * s;
      if (x >= 108 && x < 110) expect(c.y * s).toBeGreaterThan(ROOF);
    }
    rig.dispose();
  });
});
