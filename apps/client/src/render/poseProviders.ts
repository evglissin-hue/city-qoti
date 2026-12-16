// P5: the pose providers (render/poses.ts), one line each in alphabetical order by id. Their priority,
// not this order, decides who is asked first.
import { bandstandPoses } from './bandstandPoses';
import { doingPoses } from './doingPoses';
import { festivalPoses } from './festivalPoses';
import { gatheringPoses } from './gatherings';
import { leisurePoses } from './leisurePoses';
import { momentPoses } from './momentPoses';
import { musicianPoses } from './musicianPoses';
import { poseOrder, type PoseProvider } from './poses';
import { proclamationPoses } from './proclamation';
import { projectPoses } from './projectPoses';
import { showPoses } from './showPoses';
import { turnOutPoses } from './turnOutPoses';

// prettier-ignore
export const POSE_PROVIDERS: readonly PoseProvider[] = [
  bandstandPoses,
  doingPoses,
  festivalPoses,
  gatheringPoses,
  leisurePoses,
  momentPoses,
  musicianPoses,
  proclamationPoses,
  projectPoses,
  showPoses,
  turnOutPoses,
];

/** The providers in the order the agents layer asks them. */
export const POSE_ORDER: readonly PoseProvider[] = poseOrder(POSE_PROVIDERS);
