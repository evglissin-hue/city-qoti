import { describe, expect, it } from 'vitest';
import { StrollPath } from '../render/strollPath';
import { inTheView, STROLL, StrollCamera, turnTo, type StrollWhere, type Tall } from './stroll';

const S = 192;
const at = (x: number, z: number): number => z * S + x;
/** East for twelve tiles, then south for twelve. */
const corner = new StrollPath([
  ...Array.from({ length: 12 }, (_, i) => at(20 + i, 40)),
  ...Array.from({ length: 12 }, (_, i) => at(31, 41 + i)),
]);

function where(step: number, more: Partial<StrollWhere> = {}): StrollWhere {
  return { path: corner, step, side: -0.19, ground: () => 0, ...more };
}

/** Where a point is in the picture: across and up from its middle, in radians. */
function seen(
  cam: { x: number; y: number; z: number; yaw: number; pitch: number },
  p: { x: number; y: number; z: number },
): { across: number; up: number } {
  const dx = p.x - cam.x;
  const dz = p.z - cam.z;
  return {
    across: turnTo(cam.yaw, Math.atan2(dx, dz)),
    up: Math.atan2(p.y - cam.y, Math.hypot(dx, dz)) - cam.pitch,
  };
}

const HALF_UP = ((STROLL.fov / 2) * Math.PI) / 180;
const HALF_ACROSS = Math.atan(Math.tan(HALF_UP) * 1.6);

describe('the camera of a walk', () => {
  it('stands behind you at the height of a hat, with you at one side of the picture and the street ahead', () => {
    const cam = new StrollCamera().goal(where(6));
    expect(cam.y).toBeCloseTo(STROLL.height, 5);
    expect(cam.x).toBeLessThan(corner.at(6).x - 1);
    const me = corner.beside(6, -0.19);
    const you = corner.beside(6, 0.19);
    const mine = seen(cam, { ...me, y: 0.2 });
    const yours = seen(cam, { ...you, y: 0.2 });
    // Heading east, left of the picture is a turn to the north: positive.
    expect(mine.across).toBeGreaterThan(yours.across);
    expect(mine.across).toBeLessThan(HALF_ACROSS);
    expect(yours.across).toBeGreaterThan(0.02);
  });

  it('keeps the two of you in the picture all the way, head and feet, corners and all', () => {
    const cam = new StrollCamera();
    for (let step = 0; step <= corner.end; step += 0.1) {
      const pose = cam.step(where(step), 1 / 8);
      if (step < 1.5) continue;
      for (const side of [-0.19, 0.19]) {
        const p = corner.beside(step, side);
        const feet = seen(pose, { ...p, y: 0 });
        const head = seen(pose, { ...p, y: 0.46 });
        expect(Math.abs(feet.across)).toBeLessThan(HALF_ACROSS);
        expect(feet.up).toBeGreaterThan(-HALF_UP);
        expect(head.up).toBeLessThan(HALF_UP);
      }
    }
  });

  it('keeps your feet in the picture up a hill and down it', () => {
    for (const slope of [-0.35, 0.35]) {
      const ground = (x: number): number => (x - 20) * slope;
      const cam = new StrollCamera().goal(where(6, { ground }));
      const me = corner.beside(6, -0.19);
      const feet = seen(cam, { ...me, y: ground(me.x) });
      expect(feet.up).toBeGreaterThan(-HALF_UP);
      expect(feet.up).toBeLessThan(0);
    }
  });

  it('stands on the other side when a tree is in the way on this one', () => {
    const usual = new StrollCamera();
    const u = usual.step(where(6, { talls: [] }), 0.02);
    // Facing east the camera stands to the south of the line; a tree goes there.
    expect(u.z).toBeGreaterThan(corner.at(6).z);
    const tree: Tall = { x: corner.at(5).x, z: corner.at(5).z + 0.75, r: 0.5 };
    const cam = new StrollCamera().step(where(6, { talls: [tree] }), 0.02);
    expect(cam.z).toBeLessThan(u.z - 0.1);
    expect(inTheView(cam.x, cam.z, cam.yaw, [tree])).toBeLessThan(inTheView(u.x, u.z, u.yaw, [tree]));
  });

  it('is never inside a wall', () => {
    const walled = (x: number, z: number): boolean => z > 40.62 && x < 31;
    const cam = new StrollCamera().goal(where(6, { walled }));
    expect(walled(cam.x, cam.z)).toBe(false);
  });

  it('goes over your heads when you turn on your heel, and is behind you again', () => {
    const down = Array.from({ length: 8 }, (_, i) => at(30, 50 + i));
    const path = new StrollPath([...down, ...down.slice(0, -1).reverse()]);
    const cam = new StrollCamera();
    let top = 0;
    let pose = cam.step({ ...where(3), path }, 0.02);
    for (let step = 3; step <= 12; step += 0.05) {
      pose = cam.step({ ...where(step), path }, 0.09);
      top = Math.max(top, pose.y);
    }
    expect(top).toBeGreaterThan(STROLL.height + 0.2);
    const me = path.at(12);
    expect(pose.z).toBeGreaterThan(me.z + 1);
    expect(Math.abs(seen(pose, { ...me, y: 0.3 }).across)).toBeLessThan(HALF_ACROSS);
  });

  it('turns as a head does, only so far, and looks ahead again by and by', () => {
    const cam = new StrollCamera();
    const rest = cam.step(where(6), 0.05).yaw;
    cam.look(9, 0, true);
    const turned = cam.step(where(6), 0.05).yaw;
    expect(Math.abs(turned - rest)).toBeGreaterThan(2);
    expect(Math.abs(turned - rest)).toBeLessThan(Math.PI);
    for (let i = 0; i < 60; i++) cam.step(where(6), 0.1);
    expect(cam.turned.yaw).not.toBe(0); // Held.
    cam.release();
    for (let i = 0; i < 120; i++) cam.step(where(6), 0.1);
    expect(cam.turned).toEqual({ yaw: 0, pitch: 0 });
  });

  it('cuts and does not glide where motion is reduced, and comes to rest where it stands', () => {
    const cam = new StrollCamera();
    cam.reduced = true;
    cam.step(where(2), 0.05);
    expect(cam.step(where(9), 0.05).x).toBeCloseTo(cam.goal(where(9)).x, 5);
    const slow = new StrollCamera();
    slow.step(where(2), 0.05);
    let last = slow.step(where(6), 0.05);
    let still = 0;
    for (let i = 0; i < 200; i++) {
      const now = slow.step(where(6), 0.05);
      still = now.x === last.x && now.yaw === last.yaw && now.y === last.y ? still + 1 : 0;
      last = now;
    }
    expect(still).toBeGreaterThan(50);
  });
});

it('looks through the nearest leaves only where it can stand nowhere clear of them', () => {
  const over = { x: corner.at(5).x, z: corner.at(5).z, r: 2.4 };
  const under = new StrollCamera();
  let pose = under.step(where(6, { talls: [over] }), 0.1);
  for (let i = 0; i < 20; i++) pose = under.step(where(6, { talls: [over] }), 0.1);
  expect(pose.through).toBe(1);
  // Out from under it again, they come back.
  for (let i = 0; i < 40; i++) pose = under.step(where(6, { talls: [] }), 0.1);
  expect(pose.through).toBe(0);
  // A post it can step aside from is nothing to look through.
  const clear = new StrollCamera();
  const post = { x: corner.at(4.4).x, z: corner.at(4.4).z + 0.3, r: 0.06 };
  for (let i = 0; i < 20; i++) pose = clear.step(where(6, { talls: [post] }), 0.1);
  expect(pose.through).toBe(0);
});

describe('the seat at the end', () => {
  const path = new StrollPath(Array.from({ length: 12 }, (_, i) => at(12, i)));
  /** Facing on from the end of the street. */
  const seat = { x: 12.5, z: 11.2, heading: 0, share: 1 };
  const flat = { path, step: 11, side: -0.19, seat, ground: () => 0 };
  /** How far off the middle of the picture the two of you are (radians), and how far away. */
  const seen = (p: { x: number; z: number; yaw: number }) => ({
    off: Math.abs(turnTo(p.yaw, Math.atan2(seat.x - p.x, seat.z - p.z))),
    far: Math.hypot(seat.x - p.x, seat.z - p.z),
  });

  it('is looked at from behind a shoulder, along the way you look', () => {
    const p = new StrollCamera().goal(flat);
    expect(p.z).toBeLessThan(seat.z - 1);
    expect(Math.abs(turnTo(p.yaw, seat.heading))).toBeLessThan(0.4);
    expect(seen(p).off).toBeLessThan(0.5);
  });

  it('is looked at from where there is nothing in the way', () => {
    const bush = { x: seat.x - 0.6, z: seat.z - 1.7, r: 1 };
    const p = new StrollCamera().goal({ ...flat, talls: [bush] });
    expect(Math.hypot(p.x - bush.x, p.z - bush.z)).toBeGreaterThan(bush.r + 0.2);
    expect(seen(p).off).toBeLessThan(0.6);
  });

  it('is looked at from in front when it stands against a wall', () => {
    const p = new StrollCamera().goal({ ...flat, walled: (_x, z) => z < seat.z - 0.3 });
    expect(p.z).toBeGreaterThan(seat.z);
    expect(seen(p).off).toBeLessThan(0.15);
    expect(seen(p).far).toBeGreaterThan(1.2);
  });
});
