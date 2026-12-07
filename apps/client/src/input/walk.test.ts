// @vitest-environment happy-dom
// P7F: walking with a villager. The tracker's framing and turning, the half circle at a place, the
// door, reduced motion's cuts, the hand over and the offer; and the rig keeping roofs and trees off
// the line between the camera and them along a lane.
import type { MapReader } from '@qoti/sim';
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController, CLEARANCE } from './camera';
import {
  DOOR_WAIT,
  handOverCandidates,
  LINGER_AFTER,
  LINGER_SECONDS,
  someoneElse,
  STILL_BOX,
  unwrapNear,
  WALK_DISTANCE,
  WALK_TURN_MAX,
  WalkTracker,
  yawBehind,
} from './walk';

const DT = 1 / 60;

/** Walks the tracker along `path` (points, tiles) at `speed` tiles a second; returns each frame's pose. */
function walkAlong(t: WalkTracker, path: [number, number][], speed = 1.2, reduced = false) {
  const poses = [];
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]!;
    const [bx, bz] = path[i]!;
    const len = Math.hypot(bx - ax, bz - az);
    const frames = Math.ceil(len / speed / DT);
    for (let f = 1; f <= frames; f++) {
      const s = f / frames;
      poses.push(t.step({ x: ax + (bx - ax) * s, z: az + (bz - az) * s }, DT, reduced)!);
    }
  }
  return poses;
}

describe('P7F: the walk tracker', () => {
  it('stands behind them, a little to one side, looking along their way', () => {
    const t = new WalkTracker(yawBehind(Math.PI / 2));
    const poses = walkAlong(t, [
      [100, 100],
      [112, 100],
    ]);
    const last = poses.at(-1)!;
    expect(t.phase).toBe('walk');
    // Going +x: the camera stands to the west of them (yaw near -pi/2 plus the side), at the walk's distance.
    const camX = last.x + Math.sin(last.yaw) * last.distance;
    expect(camX).toBeLessThan(112);
    expect(last.distance).toBe(WALK_DISTANCE);
    // The middle of the view is a little ahead of them.
    expect(last.x).toBeGreaterThan(112);
  });

  it('turns a corner smoothly, never faster than the turn cap', () => {
    const t = new WalkTracker(yawBehind(Math.PI / 2));
    const poses = walkAlong(t, [
      [100, 100],
      [110, 100],
      [110, 112],
    ]);
    let maxRate = 0;
    for (let i = 1; i < poses.length; i++) {
      const d = Math.abs(unwrapNear(poses[i]!.yaw, poses[i - 1]!.yaw) - poses[i - 1]!.yaw);
      maxRate = Math.max(maxRate, d / DT);
    }
    expect(maxRate).toBeLessThanOrEqual(WALK_TURN_MAX + 1e-6);
    // By the end of the second leg (+z) it stands behind them to the north.
    expect(Math.cos(t.heading)).toBeGreaterThan(0.9);
  });

  it('eases into a half circle while they sit, and walks on when they do', () => {
    const t = new WalkTracker(yawBehind(0));
    walkAlong(t, [
      [100, 100],
      [100, 106],
    ]);
    const start = yawBehind(t.heading);
    let pose = t.step({ x: 100, z: 106 }, DT)!;
    for (let s = 0; s < LINGER_AFTER + LINGER_SECONDS + 20; s += DT) pose = t.step({ x: 100, z: 106 }, DT)!;
    expect(t.phase).toBe('linger');
    // Half a turn, then it holds.
    expect(pose.yaw - start).toBeCloseTo(Math.PI, 3);
    walkAlong(t, [
      [100, 106],
      [100, 110],
    ]);
    expect(t.phase).toBe('walk');
  });

  it('waits at the door while they are in, and counts the wait', () => {
    const t = new WalkTracker(0);
    walkAlong(t, [
      [100, 100],
      [104, 100],
    ]);
    let pose = null;
    for (let s = 0; s < DOOR_WAIT + 1; s += DT) pose = t.step(null, DT);
    expect(t.phase).toBe('door');
    expect(t.inPhase).toBeGreaterThanOrEqual(DOOR_WAIT);
    // Framed on the door, not ahead of it.
    expect(pose!.x).toBeCloseTo(104, 5);
    expect(pose!.z).toBeCloseTo(100, 5);
    // Out again: the walk goes on.
    t.step({ x: 104, z: 100 }, DT);
    expect(t.phase).toBe('walk');
  });

  it('with reduced motion, holds a framing until they leave its box, then cuts', () => {
    const t = new WalkTracker(0);
    const poses = walkAlong(
      t,
      [
        [100, 100],
        [112, 100],
      ],
      1.2,
      true,
    );
    let cuts = 0;
    for (let i = 1; i < poses.length; i++) if (poses[i] !== poses[i - 1]) cuts++;
    // A handful of cuts along twelve tiles, not a glide.
    expect(cuts).toBeGreaterThan(0);
    expect(cuts).toBeLessThanOrEqual(Math.ceil(12 / STILL_BOX) + 1);
  });
});

describe('P7F: the hand over and the offer', () => {
  const placeOf = (x: number) => (x >= 200 && x < 206 ? 'seats:7' : undefined);

  it('picks a person at the same place, friends first', () => {
    const walked = { id: 1, x: 201, z: 50 };
    const folk = [
      walked,
      { id: 2, x: 205, z: 51 }, // at the place
      { id: 3, x: 202, z: 50 }, // at the place, a friend
      { id: 4, x: 209, z: 50 }, // near, but not at the place
      { id: 5, x: 240, z: 50 }, // far off
    ];
    expect(handOverCandidates(walked, folk, new Set([3, 5]), placeOf, true)).toEqual([3, 2]);
    // Walking through, sharing the street is not a hand over; a friend beside them still is.
    expect(handOverCandidates(walked, folk, new Set([3, 5]), placeOf, false)).toEqual([3]);
  });

  it('counts a friend met on the lane, but not a stranger passing', () => {
    const walked = { id: 1, x: 150, z: 50 };
    const folk = [
      { id: 2, x: 151.5, z: 50 },
      { id: 3, x: 151, z: 50.5 },
    ];
    expect(handOverCandidates(walked, folk, new Set([2]), placeOf, false)).toEqual([2]);
  });

  it('offers the nearest grown-up out of doors, never the one who went in', () => {
    const folk = [
      { id: 1, x: 100, z: 100 },
      { id: 2, x: 101, z: 100 }, // a child
      { id: 3, x: 103, z: 100 },
      { id: 4, x: 106, z: 100 },
    ];
    expect(someoneElse({ x: 100, z: 100 }, 1, folk, (id) => id !== 2)).toBe(3);
    expect(someoneElse({ x: 100, z: 100 }, 1, [], () => true)).toBeNull();
  });
});

describe('P7F: the walking camera stays clear of roofs and trees', () => {
  const ROOF = 2.4;
  const TREE_TOP = 1.7;
  // A lane along z = 100 from x = 100 to 130, cottages on its south side (z 101 to 103) every few
  // tiles and trees on its north side (z 97 to 98), with a corner north at x = 130.
  const roofAt = (x: number, z: number) => z >= 101 && z <= 103 && x % 6 < 3;
  const treeAt = (x: number, z: number) => z >= 97 && z <= 98 && x % 4 === 1;
  const reader = {
    height: () => 0,
    tree: (x: number, z: number) => (treeAt(x, z) ? 1 : 0),
    occupant: (x: number, z: number) => (roofAt(x, z) ? 3 : 0),
  } as unknown as MapReader;

  it('along a route, the camera is above what is under it and the line to them is open', () => {
    const camera = new PerspectiveCamera();
    const rig = new CameraController(camera, reader, document.createElement('div'));
    rig.obstacleTop = (x, z) => (roofAt(x, z) ? ROOF : null);
    rig.focus(100.5, 99.5, 30);
    rig.snap();
    const t = new WalkTracker(rig.look.yaw);
    const path: [number, number][] = [
      [100.5, 99.5],
      [130.5, 99.5],
      [130.5, 80.5],
    ];
    let checked = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1]!;
      const [bx, bz] = path[i]!;
      const frames = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2 / DT);
      for (let f = 1; f <= frames; f++) {
        const s = f / frames;
        const at = { x: ax + (bx - ax) * s, z: az + (bz - az) * s };
        rig.walkTo(t.step(at, DT));
        rig.update(DT);
        if (f < 180 && i === 1) continue; // the first glide down, from 30 tiles
        const c = camera.position;
        // Under the camera: clear of the roof and the crown.
        const tx = Math.floor(c.x);
        const tz = Math.floor(c.z);
        const top = roofAt(tx, tz) ? ROOF : treeAt(tx, tz) ? TREE_TOP : 0;
        expect(c.y).toBeGreaterThanOrEqual(top + CLEARANCE * 0.3 - 1e-6);
        // The line from the focus to the camera passes over every roof and crown on it.
        const f0 = rig.focusPoint;
        for (let k = 0.3; k < 1; k += 0.05) {
          const x = f0.x + (c.x - f0.x) * k;
          const z = f0.z + (c.z - f0.z) * k;
          const block = roofAt(Math.floor(x), Math.floor(z))
            ? ROOF
            : treeAt(Math.floor(x), Math.floor(z))
              ? TREE_TOP
              : 0;
          if (block > 0) expect(c.y * k).toBeGreaterThan(block - 0.35);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(rig.walkingWith).toBe(true);
    rig.dispose();
  });

  it('cuts instead of gliding with reduced motion, and gives the view back exactly', () => {
    const camera = new PerspectiveCamera();
    const rig = new CameraController(camera, reader, document.createElement('div'));
    rig.focus(60, 60, 70);
    rig.snap();
    const saved = rig.saveView();
    rig.reducedMotion = true;
    rig.walkTo({ x: 110, z: 99.5, yaw: 1, distance: WALK_DISTANCE });
    const look = rig.look;
    expect(look.x).toBe(110);
    expect(look.distance).toBe(WALK_DISTANCE);
    rig.restoreView(saved);
    expect(rig.saveView()).toEqual(saved);
    expect(rig.walkingWith).toBe(false);
    rig.dispose();
  });
});

describe('P7F: the walk reads the sim and picks its side', () => {
  it('takes the gait from the sim over its own speed: standing while the frame drifts is standing', () => {
    const t = new WalkTracker(0);
    for (let s = 0; s < LINGER_AFTER + 1; s += DT)
      t.step({ x: 100 + s * 2, z: 100 }, DT, false, { heading: 0, moving: false });
    expect(t.phase).toBe('linger');
    // And walking on the sim's heading, however slowly the frames come.
    const u = new WalkTracker(yawBehind(0));
    for (let s = 0; s < 6; s += 0.5)
      u.step({ x: 100, z: 100 + s * 0.01 }, 0.5, false, { heading: Math.PI / 2, moving: true });
    expect(u.phase).toBe('walk');
    expect(u.heading).toBeGreaterThan(1);
  });

  it('moves to a clearer side of the lane, and keeps it without dithering', () => {
    const t = new WalkTracker(yawBehind(0));
    walkAlong(t, [
      [100, 100],
      [100, 104],
    ]);
    const behind = yawBehind(t.heading, 0);
    // Cottages stand on the side the camera walks; the other side is open.
    const raise = (yaw: number) => (unwrapNear(yaw, behind) > behind + 0.1 ? 3 : 0);
    t.consider(raise);
    const poses = walkAlong(t, [
      [100, 104],
      [100, 112],
    ]);
    const yaw = unwrapNear(poses.at(-1)!.yaw, behind);
    expect(yaw).toBeLessThan(behind + 0.05);
    // A small difference does not move it back.
    t.consider((y) => (unwrapNear(y, behind) > behind + 0.1 ? 0 : 0.3));
    walkAlong(t, [
      [100, 112],
      [100, 118],
    ]);
    expect(unwrapNear(yawBehind(t.heading, 0), behind)).toBeCloseTo(behind, 1);
  });

  it('starts the half circle from the clearest way round', () => {
    const t = new WalkTracker(yawBehind(0));
    walkAlong(t, [
      [100, 100],
      [100, 104],
    ]);
    for (let s = 0; s < LINGER_AFTER + 2; s += DT) t.step({ x: 100, z: 104 }, DT);
    expect(t.phase).toBe('linger');
    // Only due east of them (yaw pi/2) is open.
    const open = Math.PI / 2;
    t.consider((yaw) => (Math.abs(unwrapNear(yaw, open) - open) < 0.5 ? 0 : 4));
    const pose = t.step({ x: 100, z: 104 }, DT, true)!;
    expect(Math.abs(unwrapNear(pose.yaw, open) - open)).toBeLessThan(0.5);
  });
});

describe('P7F: a walk begun indoors', () => {
  it('waits at the seed (their door) and walks on once they come out', () => {
    const t = new WalkTracker(0);
    expect(t.step(null, DT)).toBeNull();
    t.seed(40, 50);
    const pose = t.step(null, DT)!;
    expect(pose.x).toBe(40);
    expect(t.phase).toBe('door');
    t.step({ x: 41, z: 50 }, DT);
    expect(t.phase).toBe('walk');
  });
});
