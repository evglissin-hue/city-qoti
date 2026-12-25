// P4G's festival dance as the first pose provider (render/poses.ts): at a live festival's site a
// resident takes the ring, the clap at the edge or the band's place that `festivalPose` gives; a
// dance step and a clap come once a beat (the motion's half cycle), the band's bow once a bar, and
// at the fireworks the dancers and the clappers look up.
import { MOTION } from '@qoti/art';
import type { FestivalView } from '@qoti/sim';
import { festivalFinale, festivalPose } from './festivalDance';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';

let live: FestivalView | null = null;

export const festivalPoses: PoseProvider = {
  id: 'festival',
  priority: 0,
  frame(f: PoseFrame): boolean {
    const v = f.mirror.festival.value;
    live = v?.live ? v : null;
    return live !== null;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    if (!live) return null;
    const p = festivalPose(id, x, z, f.beat ?? f.now, live);
    if (!p) return null;
    const play = p.motion === 'play';
    const pose: StagedPose = {
      x: p.x,
      z: p.z,
      heading: p.heading,
      motion: p.motion === 'dance' ? MOTION.dance : p.motion === 'clap' ? MOTION.clap : MOTION.play,
      phase: p.phase * (play ? Math.PI * 2 : Math.PI),
      kind: play ? (p.instrument ?? 0) : 0,
      lift: p.lift,
    };
    if (festivalFinale()) {
      if (p.motion === 'dance') pose.lean = -0.12;
      else if (p.motion === 'clap') pose.lean = -0.3;
    }
    return pose;
  },
};
