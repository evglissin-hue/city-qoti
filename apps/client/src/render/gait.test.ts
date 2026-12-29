// How people move: the follow never trails more than its limit and never drifts, the walk eases
// in and out and lands its last step, a foot on the ground stays put at every speed, the head leads a
// turn, a gait each, and the small acts of standing about.
import {
  BOW_HIPS,
  GREET,
  legBack,
  legCycle,
  MANNER,
  MOTION,
  SEATED,
  SEATED_LOW,
  STAND,
  STAND_HIP,
  WALK,
  WALK_HELD,
  walkCycle,
  walkLeg,
  walkLegs,
  walkRun,
  walkSwing,
  WAY,
  WAY_IDS,
  WAYS,
  WORK_LEAN,
  workLean,
  type WalkLegs,
} from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  ACT_AFTER,
  ACT_APART,
  actAt,
  angleDelta,
  FOLLOW_MAX,
  followStep,
  gaitMotion,
  gaitStep,
  gaitTraits,
  gearStride,
  intoPose,
  newPosed,
  POSE_IN,
  POSE_OUT,
  poseStep,
  landPhase,
  mannerAt,
  newBodyPose,
  newGaitFrame,
  newGaitState,
  poseBody,
  SEAT_DROP,
  SEAT_LOW,
  seatedAs,
  STAGED_STRIDE,
  stagedPhase,
  stepAside,
  TRAITS_PLAIN,
  WALK_IN,
  WALK_OUT,
  walkPose,
  weightAt,
  type ActOptions,
  type GaitInput,
  type GaitState,
  type GaitTraits,
  type Person,
  type Stage,
} from './gait';
import { strollOf } from './pace';

const SCALE = 1.7;
const FREE_HANDS: ActOptions = { hands: true, hat: true, fidget: 1, dull: false };

function input(over: Partial<GaitInput> = {}): GaitInput {
  return {
    id: 7,
    x: 0,
    z: 0,
    fresh: false,
    simMoving: false,
    free: true,
    led: false,
    heading: 0,
    lookHeading: 0,
    scaleY: SCALE,
    scaleZ: SCALE,
    traits: TRAITS_PLAIN,
    unhappy: false,
    sleepy: false,
    carrying: false,
    running: false,
    act: FREE_HANDS,
    clock: 0,
    neighborAct: -1e9,
    waveU: -1,
    ...over,
  };
}

/** A small deterministic generator for the fuzz runs. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('the follow (P9D)', () => {
  it('is never more than the limit behind and comes to rest exactly on the target', () => {
    for (const speed of [0.5, 0.67, 1, 2, 6]) {
      for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 12]) {
        const g = newGaitState(0, 0, 0);
        let tx = 0;
        let worst = 0;
        for (let t = 0; t < 3; t += dt) {
          tx += speed * dt;
          followStep(g, tx, 0, dt);
          worst = Math.max(worst, Math.hypot(g.x - tx, g.z));
          // Never ahead of a target moving in a line.
          expect(g.x).toBeLessThanOrEqual(tx + 1e-9);
        }
        expect(worst, `speed ${speed} dt ${dt}`).toBeLessThanOrEqual(FOLLOW_MAX + 1e-9);
        // The target stops: the figure covers the rest and stands exactly on it.
        let over = 0;
        for (let t = 0; t < 2; t += dt) {
          followStep(g, tx, 0, dt);
          over = Math.max(over, g.x - tx);
        }
        expect(g.x).toBe(tx);
        expect(g.z).toBe(0);
        // And never runs past it to step back.
        expect(over, `overshoot at ${speed}`).toBeLessThan(1e-4);
      }
    }
  });

  it('holds through stops, starts, corners and uneven frames, and snaps on a jump', () => {
    const r = rng(11);
    const g = newGaitState(5, 5, 0);
    let tx = 5;
    let tz = 5;
    let dir = 0;
    let speed = 0;
    for (let n = 0; n < 20000; n++) {
      const dt = 1 / 144 + r() * 0.05;
      if (r() < 0.01) speed = r() < 0.4 ? 0 : [0.5, 1, 2, 6][Math.floor(r() * 4)]!;
      if (r() < 0.01) dir += ((Math.floor(r() * 3) - 1) * Math.PI) / 4;
      tx += Math.sin(dir) * speed * dt;
      tz += Math.cos(dir) * speed * dt;
      followStep(g, tx, tz, dt);
      expect(Math.hypot(g.x - tx, g.z - tz)).toBeLessThanOrEqual(FOLLOW_MAX + 1e-9);
    }
    followStep(g, tx + 3, tz, 1 / 60);
    expect(g.x).toBe(tx + 3);
    followStep(g, 1, 1, 0, true);
    expect([g.x, g.z, g.vx, g.vz]).toEqual([1, 1, 0, 0]);
  });

  it('eases a stop: the drawn speed falls away instead of ending in one frame', () => {
    const g = newGaitState(0, 0, 0);
    const dt = 1 / 60;
    let tx = 0;
    for (let t = 0; t < 2; t += dt) {
      tx += 1 * dt;
      followStep(g, tx, 0, dt);
    }
    const speeds: number[] = [];
    let last = g.x;
    for (let n = 0; n < 30; n++) {
      followStep(g, tx, 0, dt);
      speeds.push((g.x - last) / dt);
      last = g.x;
    }
    // Still moving a tenth of a second after the sim stopped, slower each frame, done within half a second.
    expect(speeds[5]!).toBeGreaterThan(0.1);
    // (The last hair's breadth, a ten thousandth of a tile, is closed in one frame: the slack here.)
    for (let n = 1; n < speeds.length; n++) expect(speeds[n]!).toBeLessThanOrEqual(speeds[n - 1]! + 0.008);
    for (const s of speeds) expect(s).toBeGreaterThanOrEqual(0);
    expect(speeds[29]!).toBeLessThan(0.02);
  });
});

/**
 * The legs of a body about five heads tall (legs near half its height), beside the rig's own: what
 * the numbers below are judged on, so they hold whatever body the rig carries.
 */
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

/** Walks a figure along +z at `speed` for `seconds` through the follow and the gait, as the layer does. */
function walk(
  g: GaitState,
  speed: number,
  seconds: number,
  dt: number,
  over: Partial<GaitInput>,
  each?: (frame: ReturnType<typeof newGaitFrame>, clock: number, tz: number) => void,
  at = { clock: 0, tz: 0 },
  legs: WalkLegs = walkLegs(),
): { clock: number; tz: number } {
  const out = newGaitFrame();
  for (let t = 0; t < seconds; t += dt) {
    at.clock += dt;
    at.tz += speed * dt;
    followStep(g, 0, at.tz, dt);
    gaitStep(g, input({ x: g.x, z: g.z, simMoving: speed > 0, clock: at.clock, ...over }), dt, out, legs);
    each?.(out, at.clock, at.tz);
  }
  return at;
}

describe('beside the way', () => {
  it("steps aside at a person's pace, however far, and stays where it ought to be once there", () => {
    const at = { ax: 0.18, az: 0 };
    let [x, z] = [at.ax, at.az];
    let took = 0;
    // The way turned right about: the lane is on the other side.
    while (stepAside(at, -0.18, 0.02, 1 / 60) > 0 && took < 200) {
      expect(Math.hypot(at.ax - x, at.az - z)).toBeLessThan(0.011);
      [x, z] = [at.ax, at.az];
      took++;
    }
    expect(took / 60).toBeGreaterThan(0.4);
    expect(took / 60).toBeLessThan(0.9);
    expect(at).toEqual({ ax: -0.18, az: 0.02 });
    // A little at a time goes straight through, and somebody first seen is where they ought to be.
    expect(stepAside(at, -0.182, 0.021, 1 / 60)).toBe(0);
    expect(at.ax).toBe(-0.182);
    stepAside(at, 0.4, 0.4, 1 / 60, true);
    expect(at).toEqual({ ax: 0.4, az: 0.4 });
  });
});

describe('starts and stops (P9D)', () => {
  it('brings the walk in over about a quarter second and eases it out as the figure stops', () => {
    const g = newGaitState(0, 0, 0);
    const dt = 1 / 60;
    const amps: number[] = [];
    const at = walk(g, 1, 1.5, dt, {}, () => amps.push(g.amp));
    // Not a snap: part way after a tenth of a second, full within half a second.
    expect(amps[5]!).toBeGreaterThan(0.05);
    expect(amps[5]!).toBeLessThan(0.7);
    expect(amps[Math.round((WALK_IN + 0.2) / dt)]!).toBeGreaterThan(0.97);
    const out: number[] = [];
    let walkingFrames = 0;
    walk(
      g,
      0,
      1.5,
      dt,
      {},
      (f) => {
        out.push(g.amp);
        if (f.walking) walkingFrames++;
      },
      at,
    );
    // Still walking for a moment after the sim stops (the last step), then standing.
    expect(out[3]!).toBeGreaterThan(0.6);
    expect(walkingFrames * dt).toBeGreaterThan(0.15);
    expect(walkingFrames * dt).toBeLessThan(WALK_OUT + 0.5);
    expect(g.amp).toBe(0);
    for (let n = 1; n < out.length; n++) expect(out[n]!).toBeLessThanOrEqual(out[n - 1]! + 1e-9);
  });

  it('lands the last step: the walk comes to rest with one foot beside the other', () => {
    expect(landPhase(0.2)).toBe(0);
    expect(landPhase(1)).toBeCloseTo(Math.PI, 9);
    expect(landPhase(Math.PI + 0.4)).toBeCloseTo(Math.PI, 9);
    expect(landPhase(Math.PI + 0.6)).toBeCloseTo(Math.PI * 2, 9);
    for (const speed of [0.67, 1, 2]) {
      for (const lead of [0.31, 0.77, 1.13, 1.52]) {
        const g = newGaitState(0, 0, 0);
        const at = walk(g, speed, 1 + lead, 1 / 60, {});
        let end = g.phase;
        walk(
          g,
          0,
          1.5,
          1 / 60,
          {},
          (f) => {
            if (f.walking) end = f.phase;
          },
          at,
        );
        // The phase the walk ends on is a passing pose (a multiple of half a turn), near enough
        // that with the little walk left in the legs both feet are down together.
        const off = Math.abs(end / Math.PI - Math.round(end / Math.PI)) * Math.PI;
        expect(off, `speed ${speed} lead ${lead}`).toBeLessThan(0.3);
        expect(g.still).toBeGreaterThan(0.5);
      }
    }
  });

  it('settles onto one leg after stopping, and stands as itself', () => {
    const g = newGaitState(0, 0, 0);
    const at = walk(g, 1, 1, 1 / 60, {});
    const out = newGaitFrame();
    let frame = out;
    walk(g, 0, 2, 1 / 60, {}, (f) => (frame = f), at);
    expect(frame.walking).toBe(false);
    expect(Math.abs(frame.weight)).toBeGreaterThan(0.95);
    expect(Math.abs(frame.roll)).toBeGreaterThan(0.02);
    expect(frame.gait.stride).toBe(0);
  });

  it('lets a staged or seated figure be: the walk eases away and the facing is the layer own', () => {
    const g = newGaitState(0, 0, 0);
    const at = walk(g, 1, 1, 1 / 60, {});
    let frame = newGaitFrame();
    walk(g, 1, 0.6, 1 / 60, { free: false, heading: 1.2 }, (f) => (frame = f), at);
    expect(frame.walking).toBe(false);
    expect(g.amp).toBe(0);
    // (Turned to, not flipped to.)
    expect(frame.yaw).toBeCloseTo(1.2, 2);
    expect(frame.act).toBe(STAND.still);
    expect(frame.weight).toBe(0);
  });

  it('steps a staged walk where its provider leads it: its feet hold the ground, its facing is the provider own', () => {
    const legs = walkLegs();
    for (const speed of [0.6, 1.4]) {
      const g = newGaitState(0, 0, 0);
      const down: (number[] | null)[] = [null, null];
      let worst = 0;
      let steps = 0;
      let facing = 0;
      walk(
        g,
        speed,
        4,
        1 / 120,
        { free: false, led: true, simMoving: true, heading: 0.4, act: null },
        (f, clock) => {
          expect(f.walking).toBe(true);
          if (clock < 1.2) return;
          facing = Math.max(facing, Math.abs(f.yaw - 0.4));
          const live = 1 - f.gait.damp;
          const swing = walkSwing(f.gait.stride, legs) * live;
          [1, -1].forEach((side, k) => {
            const pose = walkLeg(legCycle(f.phase, side), swing, live, walkRun(f.gait.stride), legs);
            if (!pose.stance) {
              const track = down[k];
              if (track && track.length > 2) {
                worst = Math.max(worst, Math.max(...track) - Math.min(...track));
                steps++;
              }
              down[k] = null;
              return;
            }
            (down[k] ??= []).push(g.z - legBack(pose, legs) * SCALE);
          });
        },
      );
      expect(steps).toBeGreaterThan(2);
      expect(worst / ((walkCycle(g.stride, 1, legs) * SCALE) / 2), `speed ${speed}`).toBeLessThan(0.085);
      // Once round to it, the provider's heading, give or take the hips' turn with each step.
      expect(facing).toBeLessThan(TRAITS_PLAIN.twist + 1e-9);
    }
    // Led but not moving: still the walk's motion, with the legs at rest.
    const g = newGaitState(0, 0, 0);
    let frame = newGaitFrame();
    walk(g, 0, 0.5, 1 / 60, { free: false, led: true, simMoving: true }, (f) => (frame = f));
    expect(frame.walking).toBe(true);
    expect(frame.gait.damp).toBe(1);
  });
});

describe('planted feet (P9D)', () => {
  for (const [body, legs] of BODIES) {
    for (const [name, traits, scale] of [
      ['an adult', TRAITS_PLAIN, SCALE],
      ['a child', gaitTraits(5, 'child'), SCALE * 0.7],
      ['an elder', gaitTraits(9, 'elder'), SCALE * 0.96],
    ] as [string, GaitTraits, number][]) {
      // Forest floor, grass, a road, and a road at three times the speed.
      for (const speed of [0.5, 1, 2, 6]) {
        it(`${body}, ${name} at ${speed} tiles a second: a foot on the ground stays where it landed`, () => {
          // Frames fine enough to see a stance by (the phase runs on distance, whatever the frame's length).
          for (const dt of speed > 2 ? [1 / 480, 1 / 240] : [1 / 120, 1 / 60]) {
            const g = newGaitState(0, 0, 0);
            // What each foot does while it is down: where it is on the ground, frame by frame.
            const down: (number[] | null)[] = [null, null];
            let worst = 0;
            let steps = 0;
            walk(
              g,
              speed,
              4,
              dt,
              { traits, scaleY: scale, scaleZ: scale },
              (f, clock) => {
                if (clock < 1.2) return;
                const run = walkRun(f.gait.stride);
                const live = 1 - f.gait.damp;
                const swing = walkSwing(f.gait.stride, legs) * live;
                [1, -1].forEach((side, k) => {
                  const pose = walkLeg(legCycle(f.phase, side), swing, live, run, legs);
                  if (!pose.stance) {
                    const track = down[k];
                    if (track && track.length > 2) {
                      const lo = Math.min(...track);
                      const hi = Math.max(...track);
                      worst = Math.max(worst, hi - lo);
                      steps++;
                    }
                    down[k] = null;
                    return;
                  }
                  (down[k] ??= []).push(g.z - legBack(pose, legs) * scale);
                });
              },
              undefined,
              legs,
            );
            const stepLength = (walkCycle(g.stride, 1, legs) * scale) / 2;
            expect(steps, 'steps seen').toBeGreaterThan(2);
            // Within a twelfth of a step: at the folk's size, under a pixel or two.
            expect(worst / stepLength, `dt ${dt}`).toBeLessThan(0.085);
          }
        });
      }
    }
  }

  it('takes longer steps the faster it goes, so the cadence stays a person not a wind-up toy', () => {
    for (const [, legs] of BODIES) {
      const cycle0 = walkCycle(0, 1, legs) * SCALE;
      let last = -1;
      for (let v = 0; v <= 8; v += 0.25) {
        const s = gearStride(v, cycle0);
        expect(s).toBeGreaterThanOrEqual(last);
        last = s;
      }
      expect(gearStride(0.7, cycle0)).toBe(0);
      expect(walkRun(gearStride(1, cycle0))).toBe(0);
      expect(walkRun(gearStride(2, cycle0))).toBeGreaterThan(0.3);
    }
    // On a person's legs: on grass (a tile a second) a brisk walk; on a road (two) a trot, not a blur.
    const cycle0 = walkCycle(0, 1, LONG) * SCALE;
    const cadence = (v: number): number => v / (walkCycle(gearStride(v, cycle0), 1, LONG) * SCALE);
    expect(cadence(1)).toBeLessThan(3);
    expect(cadence(2)).toBeLessThan(3.6);
    expect(cadence(2)).toBeGreaterThan(cadence(1));
  });

  it('steps a staged walk by the figure own legs', () => {
    const legs = walkLegs();
    const adult = stagedPhase(10, STAGED_STRIDE / walkCycle(0, 1, legs), legs);
    expect(adult).toBeCloseTo(10, 9);
    // A child's shorter legs take more steps over the same ground.
    expect(stagedPhase(10, (STAGED_STRIDE / walkCycle(0, 1, legs)) * 0.7, legs)).toBeCloseTo(10 / 0.7, 9);
  });
});

describe('turning (P9D)', () => {
  it('leads with the head, follows with the body, rolls into the turn, and never pops', () => {
    const g = newGaitState(0, 0, 0);
    const dt = 1 / 60;
    const out = newGaitFrame();
    let clock = 0;
    let x = 0;
    let z = 0;
    let dir = 0;
    const go = (seconds: number, look: number, each?: () => void): void => {
      for (let t = 0; t < seconds; t += dt) {
        clock += dt;
        // The path rounds the corner over 0.4 s, as the sim's smoothed walk does.
        dir += Math.sign(look - dir) * Math.min(Math.abs(look - dir), (dt / 0.4) * (Math.PI / 2));
        x += Math.sin(dir) * dt;
        z += Math.cos(dir) * dt;
        followStep(g, x, z, dt);
        gaitStep(
          g,
          input({ x: g.x, z: g.z, simMoving: true, heading: dir, lookHeading: look, clock }),
          dt,
          out,
        );
        each?.();
      }
    };
    go(1.5, 0);
    expect(Math.abs(out.gait.head ?? 0)).toBeLessThan(0.02);
    let lastYaw = g.yaw;
    let maxStep = 0;
    let headAt = -1;
    let headPeak = 0;
    let bodyAt = -1;
    let roll = 0;
    let n = 0;
    go(1.5, Math.PI / 2, () => {
      n++;
      maxStep = Math.max(maxStep, Math.abs(angleDelta(lastYaw, g.yaw)));
      lastYaw = g.yaw;
      const head = out.gait.head ?? 0;
      headPeak = Math.max(headPeak, head);
      if (headAt < 0 && head > 0.3) headAt = n;
      if (bodyAt < 0 && g.yaw > 0.3) bodyAt = n;
      // The roll apart from the step's own sway.
      const turn = out.roll - walkPose(out.phase, 0, g.amp, TRAITS_PLAIN, 1).roll;
      if (Math.abs(turn) > Math.abs(roll)) roll = turn;
    });
    // The head turns into the corner first: it is well round before the body has turned as far.
    expect(headPeak).toBeGreaterThan(0.3);
    expect(headAt).toBeGreaterThan(0);
    expect(headAt).toBeLessThan(bodyAt - 3);
    // The body comes round smoothly: no step a frame bigger than a few degrees, and it gets there.
    expect(maxStep).toBeLessThan(0.09);
    expect(Math.abs(angleDelta(g.yaw, Math.PI / 2))).toBeLessThan(0.05);
    expect(Math.abs(out.gait.head ?? 0)).toBeLessThan(0.05);
    // Turning toward +x (the heading growing) tips the body that way: a negative roll.
    expect(roll).toBeLessThan(-0.02);
  });

  it('faces the way it travels while it walks, with only a little of what the sim says of its heading', () => {
    const g = newGaitState(0, 0, 0);
    const out = newGaitFrame();
    const dt = 1 / 60;
    let x = 0;
    let z = 0;
    // The path runs at a slope the sim's eight headings cannot say (about 27 degrees); the sim says 0.
    const travel = Math.atan2(0.447, 0.894);
    for (let t = 0; t < 2; t += dt) {
      x += 0.447 * dt;
      z += 0.894 * dt;
      followStep(g, x, z, dt);
      gaitStep(g, input({ x: g.x, z: g.z, simMoving: true, clock: t }), dt, out);
    }
    // Most of the way round to the path (so the feet do not slide sideways), never past it.
    expect(g.yaw).toBeGreaterThan(travel * 0.8);
    expect(g.yaw).toBeLessThanOrEqual(travel + 1e-6);
  });

  it('turns a standing figure head first too', () => {
    const g = newGaitState(0, 0, 0);
    const out = newGaitFrame();
    const dt = 1 / 60;
    let head = 0;
    for (let t = 0; t < 1.2; t += dt) {
      gaitStep(g, input({ heading: 1.2, lookHeading: 1.2, clock: t }), dt, out);
      head = Math.max(head, out.gait.head ?? 0);
    }
    expect(head).toBeGreaterThan(0.3);
    expect(g.yaw).toBeCloseTo(1.2, 1);
  });
});

describe('a gait each (P9D)', () => {
  const STAGES: Stage[] = ['child', 'young', 'adult', 'elder'];
  it('keeps every trait inside what the rig takes', () => {
    for (let id = 1; id <= 400; id++)
      for (const stage of STAGES) {
        const t = gaitTraits(id, stage);
        expect(t.stride).toBeGreaterThan(-0.3);
        expect(t.stride).toBeLessThan(0.3);
        expect(Math.abs(t.arms)).toBeLessThanOrEqual(0.5);
        expect(Number.isInteger(t.arms * 8)).toBe(true);
        expect(Math.abs(t.posture)).toBeLessThanOrEqual(1);
        expect(t.bounce).toBeGreaterThanOrEqual(0);
        expect(t.bounce).toBeLessThanOrEqual(1);
      }
  });

  it('tells a child, a grown-up and an elder apart by their walk alone', () => {
    for (let id = 1; id <= 300; id++) {
      const child = gaitTraits(id, 'child');
      const adult = gaitTraits(id, 'adult');
      const elder = gaitTraits(id, 'elder');
      expect(child.bounce).toBeGreaterThan(adult.bounce);
      expect(child.skips).toBe(true);
      expect(adult.skips).toBe(false);
      expect(elder.stride).toBeLessThan(adult.stride - 0.1);
      expect(elder.posture).toBeLessThanOrEqual(-0.35);
      expect(elder.arms).toBeLessThan(adult.arms);
      expect(elder.bounce).toBeLessThan(adult.bounce);
    }
    // Over the same ground a child takes the most steps and a long-striding grown-up the fewest.
    const legs = walkLegs();
    const steps = (t: GaitTraits, scale: number): number => 1 / (walkCycle(t.stride, 1, legs) * scale);
    expect(steps(gaitTraits(3, 'child'), SCALE * 0.7)).toBeGreaterThan(
      steps(gaitTraits(3, 'adult'), SCALE) * 1.2,
    );
    expect(steps(gaitTraits(3, 'elder'), SCALE)).toBeGreaterThan(steps(gaitTraits(3, 'adult'), SCALE));
  });

  it('gives no two neighbors the same walk', () => {
    // Neighbors by id (a household's members are numbered together): none alike in stride, arms and carriage at once.
    let alike = 0;
    let pairs = 0;
    for (let a = 1; a <= 240; a++)
      for (let b = a + 1; b <= a + 6; b++) {
        const p = gaitTraits(a, 'adult');
        const q = gaitTraits(b, 'adult');
        pairs++;
        if (
          Math.abs(p.stride - q.stride) < 0.02 &&
          p.arms === q.arms &&
          Math.abs(p.posture - q.posture) < 0.08
        )
          alike++;
      }
    expect(alike / pairs).toBeLessThan(0.01);
    // And walking side by side at the same speed they fall out of step within a few seconds.
    const a = newGaitState(0, 0, 0);
    const b = newGaitState(0, 0, 0);
    walk(a, 1, 6, 1 / 60, { id: 11, traits: gaitTraits(11, 'adult') });
    walk(b, 1, 6, 1 / 60, { id: 12, traits: gaitTraits(12, 'adult') });
    expect(Math.abs(a.phase - b.phase)).toBeGreaterThan(0.5);
  });

  it('shortens the stride and leans back under a load, and slumps when unhappy', () => {
    const plain = newGaitState(0, 0, 0);
    const loaded = newGaitState(0, 0, 0);
    const sad = newGaitState(0, 0, 0);
    let a = newGaitFrame();
    let b = newGaitFrame();
    let c = newGaitFrame();
    walk(plain, 1, 2, 1 / 60, {}, (f) => (a = f));
    walk(loaded, 1, 2, 1 / 60, { carrying: true }, (f) => (b = f));
    walk(sad, 1, 2, 1 / 60, { unhappy: true }, (f) => (c = f));
    expect(b.gait.stride).toBeLessThan(a.gait.stride - 0.05);
    // The back leans against the load and the weary stoop through the rig's spine (by the
    // posture); the whole body only leans a little either way.
    expect(loaded.lean).toBeLessThan(plain.lean - 0.01);
    expect(b.gait.posture).toBeLessThan(a.gait.posture - 0.1);
    expect(c.gait.posture).toBeLessThan(a.gait.posture - 0.3);
    expect(sad.lean).toBeGreaterThan(plain.lean + 0.01);
    expect(c.gait.stride).toBeLessThan(a.gait.stride);
  });

  it('runs when the sim says run: a long stride with a flight in it', () => {
    const g = newGaitState(0, 0, 0);
    let f = newGaitFrame();
    walk(g, 2.5, 2, 1 / 60, { running: true }, (x) => (f = x));
    expect(walkRun(f.gait.stride)).toBeGreaterThan(0.9);
    // The run's lean is the spine's (WALK.bowRun); the ankles' stays small, so a
    // planted foot ahead of them does not sink.
    expect(g.lean).toBeGreaterThan(0.04);
    expect(g.lean).toBeLessThan(0.08);
  });
});

describe('ways of walking and of carrying the arms', () => {
  const PEOPLE: [string, Person][] = [
    ['a man', { woman: false, build: 'middling' }],
    ['a stout man', { woman: false, build: 'stout' }],
    ['a slight man', { woman: false, build: 'slight' }],
    ['a woman in a skirt', { woman: true, build: 'middling', skirt: true }],
    ['a stout woman in an apron', { woman: true, build: 'stout', skirt: true, apron: true }],
    ['a woman in trousers', { woman: true, build: 'slight' }],
  ];
  const STAGES: Stage[] = ['child', 'young', 'adult', 'elder'];

  it('are theirs for life: the same person walks the same way every time, and age makes an old one of it', () => {
    for (let id = 1; id <= 200; id++)
      for (const [name, who] of PEOPLE) {
        for (const stage of STAGES)
          expect(gaitTraits(id, stage, { ...who }), name).toEqual(gaitTraits(id, stage, who));
        expect(gaitTraits(id, 'child', who).way).toBe(WAY.child);
        expect(gaitTraits(id, 'elder', who).way).toBe(WAY.old);
        const grown = gaitTraits(id, 'adult', who);
        expect([WAY.old, WAY.child]).not.toContain(grown.way);
        // The hips' part is the way's own, which the rig knows by its number.
        expect([grown.twist, grown.sway]).toEqual([...WAYS[grown.way].hips]);
      }
  });

  it('are as many as there are, each somebody has, going with the build and with the pace one is drawn at', () => {
    const count = (who: Person, stage: Stage = 'adult'): number[] => {
      const n = WAY_IDS.map(() => 0);
      for (let id = 1; id <= 3000; id++) n[gaitTraits(id, stage, who).way]!++;
      return n.map((v) => v / 3000);
    };
    const [man, stout, slight, woman] = PEOPLE.map(([, who]) => count(who));
    for (const way of WAY_IDS)
      if (way !== WAY.old && way !== WAY.child)
        expect((man![way]! + stout![way]! + slight![way]! + woman![way]!) / 4, `way ${way}`).toBeGreaterThan(
          0.03,
        );
    expect(stout![WAY.roller]! + stout![WAY.plodder]!).toBeGreaterThan(
      (slight![WAY.roller]! + slight![WAY.plodder]!) * 3,
    );
    expect(woman![WAY.prim]!).toBeGreaterThan(man![WAY.prim]!);
    // Nobody hurries at a stroll's pace: the brisk are among the quicker (pace.ts), the strollers among the slower.
    const pace = (way: number): number => {
      const v: number[] = [];
      for (let id = 1; id <= 3000; id++) if (gaitTraits(id, 'adult').way === way) v.push(strollOf(id));
      return v.reduce((a, b) => a + b, 0) / v.length;
    };
    expect(pace(WAY.brisk)).toBeGreaterThan(pace(WAY.stroller) * 1.15);
  });

  it('leave the arms free most of the time for most people, and nobody carries them one way for ever', () => {
    let free = 0;
    let n = 0;
    let longest = 0;
    const seen = new Set<number>();
    const wrong: string[] = [];
    for (let id = 1; id <= 80; id++)
      for (const [name, who] of PEOPLE)
        for (const stage of STAGES) {
          const t = gaitTraits(id, stage, who);
          for (const ways of [t.walks, t.stands]) {
            let held = 0;
            let last = -1;
            for (let clock = 0; clock < 300; clock += 5) {
              const m = mannerAt(id, clock, ways);
              n++;
              if (m === MANNER.free) free++;
              else seen.add(m);
              held = m !== MANNER.free && m === last ? held + 5 : 0;
              longest = Math.max(longest, held);
              last = m;
              // A child's arms are its own. Pockets are in trousers, and hands are folded on a skirt or an apron.
              const pocket = m === MANNER.pockets || m === MANNER.pocketL || m === MANNER.pocketR;
              if ((stage === 'child' && m !== MANNER.free) || (who.skirt && pocket))
                wrong.push(`${name} ${id} ${stage} ${m}`);
              if (!who.skirt && !who.apron && m === MANNER.clasped) wrong.push(`${name} ${id} ${stage} ${m}`);
            }
          }
        }
    expect(wrong).toEqual([]);
    expect(longest).toBeLessThan(45);
    expect(free / n).toBeGreaterThan(0.6);
    for (const m of [
      MANNER.behind,
      MANNER.pocketL,
      MANNER.pocketR,
      MANNER.pockets,
      MANNER.folded,
      MANNER.clasped,
    ])
      expect(seen.has(m), `manner ${m}`).toBe(true);
    // Elders walk with their hands behind them more than anybody.
    const behind = (stage: Stage): number =>
      Array.from({ length: 300 }, (_, id) =>
        mannerAt(id, 77, gaitTraits(id, stage, PEOPLE[0]![1]).walks) === MANNER.behind ? 1 : 0,
      ).reduce((a: number, b: number) => a + b, 0);
    expect(behind('elder')).toBeGreaterThan(behind('adult') * 1.8);
  });

  it('never take up a hand that is needed, and come and go over about half a second', () => {
    const traits: GaitTraits = {
      ...TRAITS_PLAIN,
      walks: [[MANNER.pockets, 1]],
      stands: [[MANNER.folded, 1]],
      listens: [[MANNER.clasped, 1]],
    };
    const run = (over: Partial<GaitInput>, seconds = 60, speed = 0): number => {
      const g = newGaitState(0, 0, 0);
      let most = 0;
      walk(g, speed, seconds, 1 / 30, { traits, ...over }, (f) => {
        most = Math.max(most, f.gait.settled ?? 0);
      });
      return most;
    };
    for (const speed of [0, 1]) {
      expect(run({ hands: true }, 60, speed), `free at ${speed}`).toBe(1);
      // Something held, a partner's hand, an umbrella, a baby: the layer says the hands are not free. A load, a run and
      // a staged scene say so by themselves; and whoever says nothing of the hands has none.
      expect(run({ hands: false }, 60, speed)).toBe(0);
      expect(run({}, 60, speed)).toBe(0);
      expect(run({ hands: true, carrying: true }, 60, speed)).toBe(0);
      expect(run({ hands: true, running: true }, 60, speed)).toBe(0);
      expect(run({ hands: true, free: false }, 60, speed)).toBe(0);
    }
    // A hand called for lets go of the pocket before anything else: no jump either way.
    const g = newGaitState(0, 0, 0);
    let last = 0;
    let gone = -1;
    walk(g, 0, 40, 1 / 60, { traits, hands: true }, (f, clock) => {
      const s = f.gait.settled ?? 0;
      if (clock > 0.1) expect(Math.abs(s - last)).toBeLessThan(0.05);
      last = s;
    });
    g.settled = 1;
    g.manner = MANNER.folded;
    walk(g, 0, 1, 1 / 60, { traits, hands: false }, (f, clock) => {
      if (gone < 0 && (f.gait.settled ?? 0) === 0) gone = clock;
    });
    expect(gone).toBeGreaterThan(0.3);
    expect(gone).toBeLessThan(0.7);
  });

  it('keep to what they have in hand while they have the word', () => {
    const traits: GaitTraits = { ...TRAITS_PLAIN, stands: [], listens: [[MANNER.folded, 1]] };
    const g = newGaitState(0, 0, 0);
    walk(g, 0, 2, 1 / 60, { traits, hands: true, talk: 'listens' });
    expect(g.manner).toBe(MANNER.folded);
    expect(g.settled).toBe(1);
    // Taking up the word or giving it back changes nothing by itself, whatever the clock would have them do next.
    const held = { ...traits, listens: [[MANNER.behind, 1]] as const };
    walk(g, 0, 5, 1 / 60, { traits: held, hands: true, talk: 'speaks' }, () =>
      expect(g.manner).toBe(MANNER.folded),
    );
    walk(g, 0, 2, 1 / 60, { traits: held, hands: true, talk: 'listens' });
    expect(g.manner).toBe(MANNER.behind);
  });

  it('raise a hand to a wave on the walk and lower it again, and leave the other one in its pocket', () => {
    const traits: GaitTraits = { ...TRAITS_PLAIN, walks: [[MANNER.pockets, 1]] };
    const g = newGaitState(0, 0, 0);
    const at = walk(g, 1, 1, 1 / 60, { traits, hands: true });
    let last = 0;
    let top = 0;
    let u = 0;
    walk(
      g,
      1,
      1.7,
      1 / 60,
      {
        traits,
        hands: true,
        get waveU() {
          u += 1 / 60 / 1.3;
          return u < 1 ? u : -1;
        },
      } as Partial<GaitInput>,
      (f) => {
        const s = f.gait.raised ?? 0;
        expect(Math.abs(s - last)).toBeLessThan(0.06);
        expect(f.greets).toBe(s > 0);
        // The rig is told of a wave for as long as the hand is on its way.
        expect(gaitMotion(f, false, 0).motion).toBe(s > 0 ? MOTION.wave : AgentAnim.walk);
        expect(f.gait.manner).toBe(MANNER.pockets);
        last = s;
        top = Math.max(top, s);
      },
      at,
    );
    expect(top).toBe(1);
    expect(last).toBe(0);
    // A scene's greeting is a hand to the hat or a nod, up as long as the scene says and down again.
    const h = newGaitState(0, 0, 0);
    const from = walk(h, 1, 1, 1 / 60, {});
    const met = walk(h, 1, 1, 1 / 60, { greets: GREET.hat }, undefined, from);
    expect(h.raised).toBe(1);
    let kind = -1;
    walk(h, 1, 0.1, 1 / 60, {}, (f) => (kind = gaitMotion(f, false, 0).kind), met);
    expect(kind).toBe(4 * GREET.hat);
  });

  it('puts the arms down before it walks off, and takes a wave along', () => {
    // How far into an act the rig has it (`ae` in materials.ts).
    const into = (u: number): number => {
      const e = (x: number): number =>
        Math.min(1, Math.max(0, x)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, x)));
      return e(u / 0.2) * (1 - e((u - 0.8) / 0.2));
    };
    for (const from of [0.05, 0.11, 0.4, 0.7, 0.93]) {
      const g = newGaitState(0, 0, 0);
      walk(g, 0, 1, 1 / 60, {});
      g.act = STAND.stretch;
      g.actU = from;
      let last = into(from);
      let walks = -1;
      walk(g, 1, 0.6, 1 / 60, {}, (f, clock) => {
        const now = f.walking ? 0 : into(f.gait.damp);
        expect(Math.abs(now - last), `from ${from}`).toBeLessThan(0.2);
        last = now;
        if (walks < 0 && f.walking) walks = clock;
      });
      expect(walks).toBeGreaterThan(0);
      expect(walks).toBeLessThan(0.3);
    }
    const g = newGaitState(0, 0, 0);
    walk(g, 0, 1, 1 / 60, {});
    let u = 0.4;
    const wave = {
      act: FREE_HANDS,
      get waveU() {
        return (u += 1 / 60 / 1.3) < 1 ? u : -1;
      },
    } as Partial<GaitInput>;
    walk(g, 0, 0.05, 1 / 60, wave);
    expect(g.act).toBe(STAND.wave);
    let least = 1;
    walk(g, 1, 0.3, 1 / 60, wave, (f) => {
      if (f.walking) least = Math.min(least, f.gait.raised ?? 0);
    });
    expect(least).toBeGreaterThan(0.6);
  });

  it('goes round on the spot in small steps, and stands again when it is round', () => {
    const g = newGaitState(0, 0, 0);
    walk(g, 0, 2, 1 / 60, {});
    let stepped = 0;
    let frame = newGaitFrame();
    let swung = 0;
    walk(g, 0, 1.6, 1 / 60, { heading: 1.7 }, (f) => {
      frame = f;
      if (!f.walking) return;
      stepped += 1 / 60;
      // (Hardly forward and back: the feet are lifted and set down.)
      swung = Math.max(swung, walkSwing(f.gait.stride, walkLegs()) * (1 - f.gait.damp));
    });
    expect(stepped).toBeGreaterThan(0.4);
    expect(stepped).toBeLessThan(1.3);
    expect(swung).toBeLessThan(walkSwing(0, walkLegs()) * 0.2);
    expect(frame.walking).toBe(false);
    expect(frame.yaw).toBeCloseTo(1.7, 2);
    expect(Math.abs(frame.weight)).toBe(1);
    // A little turn, to somebody beside them, is in the body and the head.
    walk(g, 0, 1.6, 1 / 60, { heading: 1.45 }, (f) => expect(f.walking).toBe(false));
  });

  it('comes to a stop on the leg that stands and walks off from it', () => {
    for (const seconds of [1, 1.13, 1.27, 1.4, 1.55]) {
      const g = newGaitState(0, 0, 0);
      const at = walk(g, 1, seconds, 1 / 60, {});
      // (The walk's last share and the first of the stand: the same leg, the same roll.)
      let roll = 0;
      let first = true;
      let jump = 0;
      let stood = 0;
      walk(
        g,
        0,
        2,
        1 / 60,
        { simMoving: false },
        (f) => {
          if (!first) jump = Math.max(jump, Math.abs(f.roll - roll));
          first = false;
          roll = f.roll;
          stood = f.weight;
        },
        at,
      );
      expect(Math.abs(stood)).toBe(1);
      expect(jump, `after ${seconds}`).toBeLessThan(0.02);
      // Off again: the phase begins where that leg is the one on the ground.
      let begun = 0;
      walk(
        g,
        1,
        0.1,
        1 / 60,
        {},
        (f) => {
          if (begun === 0 && f.walking) begun = Math.cos(f.phase);
        },
        at,
      );
      expect(Math.sign(begun)).toBe(stood);
      expect(Math.abs(begun)).toBeGreaterThan(0.8);
    }
  });

  it('seat everybody as they would sit: a skirt to one side, a child with the feet swinging, the rest in their own way', () => {
    const low = new Set<number>();
    const high = new Set<number>();
    for (let id = 1; id <= 300; id++) {
      for (const [, who] of PEOPLE) {
        const ground = seatedAs(id, 'adult', who, true);
        const bench = seatedAs(id, 'adult', who, false);
        low.add(ground);
        high.add(bench);
        // Nobody in a skirt hugs their knees or sits cross-legged, and only a child swings its feet.
        if (who.skirt) expect([SEATED_LOW.side, SEATED_LOW.left]).toContain(ground);
        expect(bench).not.toBe(SEATED.swing);
        expect(seatedAs(id, 'adult', who, true)).toBe(ground);
      }
      expect(seatedAs(id, 'child', {}, false)).toBe(SEATED.swing);
    }
    expect(low.size).toBe(5);
    expect(high.size).toBe(4);
  });

  it('goes into a pose and out of it by way of a stand, and out of one before the next', () => {
    const dt = 1 / 60;
    const p = newPosed();
    const [work, clap] = [AgentAnim.work * 64, MOTION.clap * 64];
    let last = 0;
    const run = (key: number, seconds: number): number => {
      let took = -1;
      for (let s = 0; s < seconds; s += dt) {
        if (poseStep(p, key, dt)) p.motion = key < 0 ? 0 : Math.floor(key / 64);
        // Never one thing in one picture and another in the next.
        expect(Math.abs(intoPose(p) - last)).toBeLessThan(0.13);
        last = intoPose(p);
        if (took < 0 && p.key === key && (key < 0 || p.level === 1)) took = s;
      }
      return took;
    };
    expect(run(work, 1)).toBeCloseTo(POSE_IN, 1);
    expect(intoPose(p)).toBe(1);
    expect(run(clap, 1)).toBeCloseTo(POSE_OUT + POSE_IN, 1);
    expect(run(-1, 1)).toBeCloseTo(POSE_OUT, 1);
    // Down onto the grass takes its time, and somebody first seen in a pose is in it.
    expect(run(MOTION.sit * 64, 2)).toBeGreaterThan(0.6);
    expect(poseStep(p, clap, dt, true)).toBe(true);
    expect(intoPose(p)).toBe(1);
  });
});

describe('standing about (P9D)', () => {
  it('does nothing for the first two seconds, then small acts of its own with rests between', () => {
    const seen = new Set<number>();
    for (let id = 1; id <= 40; id++) {
      let acting = 0;
      let last = -1;
      let lastKind = -1;
      for (let s = 0; s < 240; s += 0.05) {
        const a = actAt(id, s, FREE_HANDS);
        if (s < ACT_AFTER) expect(a.kind).toBe(STAND.still);
        if (a.kind !== STAND.still) {
          acting += 0.05;
          seen.add(a.kind);
          expect(a.u).toBeGreaterThanOrEqual(0);
          expect(a.u).toBeLessThan(1);
          // Within an act the progress only grows.
          if (a.kind === lastKind && a.u > last - 0.5) expect(a.u).toBeGreaterThan(last - 1e-9);
          last = a.u;
        } else last = -1;
        lastKind = a.kind;
      }
      // Busy some of the time, at rest most of it.
      expect(acting / 240, `id ${id}`).toBeGreaterThan(0.05);
      expect(acting / 240, `id ${id}`).toBeLessThan(0.6);
    }
    for (const k of [STAND.look, STAND.hips, STAND.stretch, STAND.hat]) expect(seen.has(k)).toBe(true);
  });

  it('keeps full hands and bare heads out of acts they cannot do', () => {
    for (let id = 1; id <= 60; id++)
      for (let s = 0; s < 120; s += 0.25) {
        const full = actAt(id, s, { hands: false, hat: true, fidget: 1, dull: false }).kind;
        expect(full === STAND.still || full === STAND.look).toBe(true);
        expect(actAt(id, s, { hands: true, hat: false, fidget: 1, dull: false }).kind).not.toBe(STAND.hat);
        const dull = actAt(id, s, { hands: true, hat: true, fidget: 1, dull: true }).kind;
        expect(dull === STAND.still || dull === STAND.look).toBe(true);
      }
  });

  it('shifts the weight from leg to leg, smoothly', () => {
    for (let id = 1; id <= 30; id++) {
      // On the leg its walk came to rest on, or on one of its own.
      expect(Math.abs(weightAt(id, 0))).toBe(1);
      expect(weightAt(id, 0, 1)).toBe(1);
      expect(weightAt(id, 3, -1)).toBe(-1);
      let last = weightAt(id, 0);
      let flips = 0;
      let sign = 0;
      for (let s = 0; s < 60; s += 1 / 60) {
        const w = weightAt(id, s);
        expect(Math.abs(w)).toBeLessThanOrEqual(1);
        expect(Math.abs(w - last)).toBeLessThan(0.08);
        last = w;
        if (Math.abs(w) > 0.9 && Math.sign(w) !== sign) {
          if (sign !== 0) flips++;
          sign = Math.sign(w);
        }
      }
      expect(flips).toBeGreaterThanOrEqual(3);
    }
  });

  it('never starts two neighbors on an act within a second of each other', () => {
    // Eight figures stood together for five minutes, stopping at times of their own.
    const N = 8;
    const dt = 1 / 30;
    const states = Array.from({ length: N }, () => newGaitState(0, 0, 0));
    const frames = Array.from({ length: N }, () => newGaitFrame());
    const starts: number[][] = Array.from({ length: N }, () => []);
    const acting = new Array<boolean>(N).fill(false);
    let together = 0;
    let n = 0;
    for (let clock = 0; clock < 300; clock += dt) {
      for (let k = 0; k < N; k++) {
        let near = -1e9;
        for (let j = 0; j < N; j++) if (j !== k) near = Math.max(near, states[j]!.actFrom);
        const g = states[k]!;
        // The weather turns once, for everyone at the same moment.
        if (Math.abs(clock - 150) < dt / 2) g.skyAt = clock + 0.5 + k * 0.2;
        const f = gaitStep(g, input({ id: 100 + k, clock, neighborAct: near }), dt, frames[k]!);
        const on = f.act !== STAND.still;
        if (on && !acting[k]) {
          starts[k]!.push(clock);
          n++;
          for (let j = 0; j < N; j++)
            if (j !== k && starts[j]!.some((s) => Math.abs(s - clock) < ACT_APART - dt * 1.5)) together++;
        }
        acting[k] = on;
      }
    }
    expect(n).toBeGreaterThan(60);
    expect(together).toBe(0);
    // Everyone looked up when the weather turned, one after another.
    for (let k = 0; k < N; k++) expect(starts[k]!.some((s) => s > 150 && s < 175)).toBe(true);
  });

  it('waves from the elbow when the layer asks, hands free', () => {
    const g = newGaitState(0, 0, 0);
    const out = newGaitFrame();
    gaitStep(g, input({ clock: 1, waveU: 0.4 }), 1 / 60, out);
    expect(out.act).toBe(STAND.wave);
    expect(out.gait.damp).toBeCloseTo(0.4, 9);
    gaitStep(g, input({ clock: 1, waveU: 0.4, act: { ...FREE_HANDS, hands: false } }), 1 / 60, out);
    expect(out.act).toBe(STAND.still);
  });

  it('does nothing of its own in a chat, though it still waves to a friend', () => {
    const chat: ActOptions = { ...FREE_HANDS, busy: true };
    for (let still = 0; still < 200; still += 0.25) expect(actAt(7, still, chat).kind).toBe(STAND.still);
    const g = newGaitState(0, 0, 0);
    const out = newGaitFrame();
    gaitStep(g, input({ clock: 1, waveU: 0.4, act: chat }), 1 / 60, out);
    expect(out.act).toBe(STAND.wave);
  });
});

describe('what the rig is told (P9D)', () => {
  it('walks, carries and waves on the gait phase, with the full hands as the kind', () => {
    const f = newGaitFrame();
    f.walking = true;
    f.phase = 2.5;
    expect(gaitMotion(f, false, WALK_HELD.left)).toEqual({ motion: 1, phase: 2.5, kind: 1 });
    // A word with a neighbor waits for the last step: walking wins over talking.
    expect(gaitMotion(f, true, 0).motion).toBe(1);
    f.greets = true;
    expect(gaitMotion(f, false, WALK_HELD.left)).toEqual({ motion: MOTION.wave, phase: 2.5, kind: 1 });
    f.greet = GREET.nod;
    expect(gaitMotion(f, false, 0)).toEqual({ motion: MOTION.wave, phase: 2.5, kind: 4 * GREET.nod });
  });

  it('stands at ease on the weight, with the act as the kind; a carrier stands with the legs at rest', () => {
    const f = newGaitFrame();
    f.weight = -0.8;
    f.act = STAND.hips;
    f.gait.damp = 0.3;
    expect(gaitMotion(f, false, 3)).toEqual({
      motion: MOTION.stand,
      phase: -0.8,
      kind: STAND.hips,
    });
    expect(f.gait.damp).toBe(0.3);
    expect(gaitMotion(f, true, 3)).toEqual({ motion: MOTION.talk, phase: -0.8, kind: 0 });
    // (A carrier's weight is where the walk's phase has it.)
    f.loads = true;
    const carries = gaitMotion(f, false, 0);
    expect(carries.motion).toBe(2);
    expect(Math.cos(carries.phase)).toBeCloseTo(-0.8, 9);
    expect(f.gait.damp).toBe(1);
  });
});

describe('slow frames (P9D)', { tags: ['long'] }, () => {
  it('keeps every figure upright at any frame time: the body never leans, rolls or rides out of bounds', () => {
    // The bug this is for: the lean's spring, stepped once by a slow frame (a tenth of a second, as
    // in a software renderer or on a weak machine), grew without end and laid folk flat on the
    // ground. Every number the gait gives the body must stay sane however long a frame takes.
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 12, 0.1, 0.25, 1, 3])
      for (const stage of ['child', 'adult', 'elder'] as Stage[])
        for (const speed of [0.5, 1, 2, 6]) {
          const g = newGaitState(0, 0, 0);
          const f = newGaitFrame();
          const traits = gaitTraits(41, stage);
          let z = 0;
          let x = 0;
          let heading = 0;
          const frames = Math.max(40, Math.round(24 / dt));
          for (let n = 0; n < frames; n++) {
            const t = n * dt;
            // Walk, turn a corner, stop, set off again: every state the springs pass through.
            const moving = t % 9 < 6;
            if (moving) {
              heading = t % 18 < 9 ? 0 : Math.PI / 2;
              x += Math.sin(heading) * speed * dt;
              z += Math.cos(heading) * speed * dt;
            }
            followStep(g, x, z, dt, n === 0);
            gaitStep(
              g,
              input({
                id: 41,
                x: g.x,
                z: g.z,
                fresh: n === 0,
                simMoving: moving,
                heading,
                lookHeading: heading,
                traits,
                running: speed > 3,
                carrying: stage === 'adult' && speed === 0.5,
                clock: t,
              }),
              dt,
              f,
            );
            const where = `dt ${dt} ${stage} speed ${speed} t ${t.toFixed(2)}`;
            expect(Math.abs(f.lean), `lean ${where}`).toBeLessThan(0.45);
            expect(Math.abs(f.roll), `roll ${where}`).toBeLessThan(0.3);
            expect(Math.abs(f.y), `height ${where}`).toBeLessThan(0.2);
            expect(f.sy, `squash ${where}`).toBeGreaterThan(0.8);
            expect(f.sy, `squash ${where}`).toBeLessThan(1.2);
            expect(Math.abs(angleDelta(f.yaw, heading)), `facing ${where}`).toBeLessThan(Math.PI * 0.75);
            expect(Number.isFinite(f.phase) && Number.isFinite(f.gait.stride), `finite ${where}`).toBe(true);
            expect(Math.abs(f.gait.head ?? 0), `head ${where}`).toBeLessThanOrEqual(1.9);
          }
        }
  });
});

describe('work and seats (P9D)', () => {
  it('leans the body at work by the lean the rig bows the back with, for every kind', () => {
    const body = newBodyPose();
    for (let kind = 0; kind < WORK_LEAN.length; kind++)
      for (const clock of [0, 0.37, 1.9, 12.25])
        for (const seed of [0, 2.4]) {
          poseBody(4, kind, 0, clock, seed, 0, false, false, body);
          // The hips' share of it; the rig's spine bows the rest.
          expect(body.lean).toBe(workLean(kind, clock, seed).lean * BOW_HIPS);
          expect(body.lean).toBeGreaterThan(0);
        }
  });

  it('seats a figure on the underside of its thighs, the soles near the ground on a bench', () => {
    const legs = walkLegs();
    // The thighs level, their underside is half a thigh's thickness under the hips.
    expect(SEAT_DROP).toBeLessThan(legs.hip);
    expect(SEAT_DROP).toBeGreaterThan(legs.hip - 0.03);
    // On the game's bench (0.12 tiles) an adult's shins hang to within a twentieth of a tile of the
    // ground, neither through it nor swinging high above it.
    const sole = 0.12 - (SEAT_DROP - (legs.hip - legs.shin)) * SCALE;
    expect(sole).toBeGreaterThan(-0.005);
    expect(sole).toBeLessThan(0.05);
    // A blanket on the grass is too low to hang them from: the knees come up instead.
    expect(0.01).toBeLessThan(SEAT_LOW);
    expect(0.12).toBeGreaterThan(SEAT_LOW);
  });
});

describe('P11C: the walk through the spine', () => {
  it('drops and turns the hips one way while the rig takes the shoulders the other', () => {
    // At phase pi/2 the client tips the figure to its left (roll below 0) and turns its front to the
    // left (twist above 0); the rig's spine writes -sin(ph) in both, leaning and turning the
    // shoulders back to the right, so the head rides steady over the standing foot.
    const t = gaitTraits(3, 'adult');
    const pose = walkPose(Math.PI / 2, 1, 1, t, 1);
    expect(pose.roll).toBeLessThan(0);
    expect(pose.twist).toBeGreaterThan(0);
    const half = walkPose((3 * Math.PI) / 2, 1, 1, t, 1);
    expect(half.roll).toBeCloseTo(-pose.roll, 12);
    expect(half.twist).toBeCloseTo(-pose.twist, 12);
    // Stopped, nothing turns, and the hip is up over the leg that stands (the left at no phase, the right half a turn on).
    const still = walkPose(0, 1, 0, t, 1);
    expect(still.twist).toBeCloseTo(0, 12);
    expect(still.roll).toBeCloseTo(STAND_HIP.tilt, 12);
    expect(walkPose(Math.PI, 1, 0, t, 1).roll).toBeCloseTo(-STAND_HIP.tilt, 12);
  });
});
