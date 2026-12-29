// The pose registry (render/poses.ts). Providers are asked by priority, then id, and the first
// pose wins: whoever is wanted for something that takes two, then the festival's dance, which keeps P4G's
// motions and its finale.
import { MOTION } from '@qoti/art';
import { AgentAnim, type FestivalView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFestivalDance, setFestivalFinale, setFestivalForce } from './festivalDance';
import { festivalPoses } from './festivalPoses';
import { POSE_ORDER, POSE_PROVIDERS } from './poseProviders';
import {
  appendExtras,
  poseOrder,
  stagedPose,
  type PoseFrame,
  type PoseProvider,
  type StagedPose,
} from './poses';

function provider(id: string, priority: number, answer: StagedPose | null): PoseProvider {
  return { id, priority, frame: () => true, pose: () => answer };
}

const at = (x: number): StagedPose => ({ x, z: 0, heading: 0, motion: MOTION.talk, phase: 0 });
const frame = (festival: unknown): PoseFrame =>
  ({
    mirror: { festival: { value: festival } },
    now: 3,
    outdoors: new Set<number>(),
  }) as unknown as PoseFrame;

afterEach(() => {
  setFestivalFinale(false);
  setFestivalForce(false);
  resetFestivalDance();
});

describe('the pose registry', () => {
  it('lists its providers one each, in order by id, and asks who has hold of a rope, then the festival', () => {
    const ids = POSE_PROVIDERS.map((p) => p.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(POSE_ORDER.slice(0, 2).map((p) => p.id)).toEqual(['duets', 'festival']);
  });

  it('asks by priority, then by id, and the first pose wins', () => {
    const order = poseOrder([
      provider('moments', 10, at(2)),
      provider('doings', 20, at(3)),
      provider('b', 10, null),
    ]);
    expect(order.map((p) => p.id)).toEqual(['b', 'moments', 'doings']);
    expect(stagedPose(order, 1, 0, 0, frame(null))?.x).toBe(2);
    expect(stagedPose([provider('none', 0, null)], 1, 0, 0, frame(null))).toBeNull();
  });
});

describe('extra figures', () => {
  const STRIDE = 8;
  const IDLE = 7;
  const level = (x: number, z: number) => x + z / 4;

  it('appends residents the sim has indoors as standing figures, once each', () => {
    const frame = new Float32Array([5, 1, 2, 0, 0, 1, 0, 0]);
    const outdoors = new Set([5]);
    const scratch = { data: new Float32Array(0) };
    const out = appendExtras(
      frame,
      [
        { id: 9, x: 10.5, z: 20.25, heading: 1 },
        { id: 5, x: 3, z: 3, heading: 0 },
        { id: 9, x: 11, z: 21, heading: 0 },
      ],
      outdoors,
      STRIDE,
      IDLE,
      level,
      scratch,
    );
    expect(out.length).toBe(2 * STRIDE);
    expect([...out.subarray(0, STRIDE)]).toEqual([...frame]);
    expect([...out.subarray(STRIDE)]).toEqual([9, 10.5, 20.25, 15, 1, IDLE, 0, 0]);
    expect(outdoors.has(9)).toBe(true);
  });

  it('returns the frame itself when nothing is added, and reuses its scratch', () => {
    const frame = new Float32Array([5, 1, 2, 0, 0, 1, 0, 0]);
    const scratch = { data: new Float32Array(64) };
    const before = scratch.data;
    expect(appendExtras(frame, [], new Set([5]), STRIDE, IDLE, level, scratch)).toBe(frame);
    const only = [{ id: 5, x: 0, z: 0, heading: 0 }];
    expect(appendExtras(frame, only, new Set([5]), STRIDE, IDLE, level, scratch)).toBe(frame);
    appendExtras(frame, [{ id: 6, x: 0, z: 0, heading: 0 }], new Set([5]), STRIDE, IDLE, level, scratch);
    expect(scratch.data).toBe(before);
  });
});

describe('the festival as a provider', () => {
  const live = { live: true, plan: { site: { rect: [100, 100, 109, 109] } } } as unknown as FestivalView;

  it('poses nobody without a live festival', () => {
    expect(festivalPoses.frame(frame(null))).toBe(false);
    expect(festivalPoses.frame(frame({ live: false }))).toBe(false);
    expect(festivalPoses.pose(1, 104.5, 104.5, frame(null))).toBeNull();
  });

  it('plays the dance, the band and those who watch on the rig, and looks up at the finale', () => {
    setFestivalForce(true);
    const f = frame(live);
    expect(festivalPoses.frame(f)).toBe(true);
    const seen = new Set<number>();
    let dancer: number | null = null;
    for (let id = 1; id <= 60; id++) {
      const p = festivalPoses.pose(id, 104.5, 104.5, f);
      if (!p) continue;
      seen.add(p.motion);
      expect([MOTION.dance, MOTION.play, MOTION.clap, MOTION.stand, MOTION.talk, AgentAnim.idle]).toContain(
        p.motion,
      );
      expect(p.lean).toBeUndefined();
      if (p.motion === MOTION.dance && dancer === null) dancer = id;
    }
    expect(seen.has(MOTION.dance)).toBe(true);
    expect(dancer).not.toBeNull();
    setFestivalFinale(true);
    expect(festivalPoses.pose(dancer!, 104.5, 104.5, f)?.lean).toBe(-0.12);
  });
});
