// P5: the pose registry (render/poses.ts). Providers are asked by priority, then id, and the first
// pose wins; the festival's dance is the first provider and keeps P4G's motions and its finale.
import { MOTION } from '@qoti/art';
import type { FestivalView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFestivalDance, setFestivalFinale, setFestivalForce } from './festivalDance';
import { festivalPoses } from './festivalPoses';
import { POSE_ORDER, POSE_PROVIDERS } from './poseProviders';
import { poseOrder, stagedPose, type PoseFrame, type PoseProvider, type StagedPose } from './poses';

function provider(id: string, priority: number, answer: StagedPose | null): PoseProvider {
  return { id, priority, frame: () => true, pose: () => answer };
}

const at = (x: number): StagedPose => ({ x, z: 0, heading: 0, motion: MOTION.talk, phase: 0 });
const frame = (festival: unknown): PoseFrame =>
  ({ mirror: { festival: { value: festival } }, now: 3 }) as unknown as PoseFrame;

afterEach(() => {
  setFestivalFinale(false);
  setFestivalForce(false);
  resetFestivalDance();
});

describe('the pose registry', () => {
  it('lists its providers one each, in order by id, and asks the festival first', () => {
    const ids = POSE_PROVIDERS.map((p) => p.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(POSE_ORDER[0]?.id).toBe('festival');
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

describe('the festival as a provider', () => {
  const live = { live: true, plan: { site: { rect: [100, 100, 109, 109] } } } as unknown as FestivalView;

  it('poses nobody without a live festival', () => {
    expect(festivalPoses.frame(frame(null))).toBe(false);
    expect(festivalPoses.frame(frame({ live: false }))).toBe(false);
    expect(festivalPoses.pose(1, 104.5, 104.5, frame(null))).toBeNull();
  });

  it('plays the dance, the clap and the band on the rig, and looks up at the finale', () => {
    setFestivalForce(true);
    const f = frame(live);
    expect(festivalPoses.frame(f)).toBe(true);
    const seen = new Set<number>();
    let dancer: number | null = null;
    for (let id = 1; id <= 60; id++) {
      const p = festivalPoses.pose(id, 104.5, 104.5, f);
      if (!p) continue;
      seen.add(p.motion);
      expect([MOTION.dance, MOTION.clap, MOTION.play]).toContain(p.motion);
      expect(p.lean).toBeUndefined();
      if (p.motion === MOTION.dance && dancer === null) dancer = id;
    }
    expect(seen.has(MOTION.dance)).toBe(true);
    expect(dancer).not.toBeNull();
    setFestivalFinale(true);
    expect(festivalPoses.pose(dancer!, 104.5, 104.5, f)?.lean).toBe(-0.12);
  });
});
