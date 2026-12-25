// The pose providers (render/poses.ts), one line each in alphabetical order by id. Their priority,
// not this order, decides who is asked first.
import { bandstandPoses } from './bandstandPoses';
import { customPoses } from './customPoses';
import { doingPoses } from './doingPoses';
import { duetPoses } from './duetPoses';
import { festivalPoses } from './festivalPoses';
import { gatheringPoses } from './gatherings';
import { leisurePoses } from './leisurePoses';
import { momentPoses } from './momentPoses';
import { musicianPoses } from './musicianPoses';
import { poseOrder, type PoseProvider } from './poses';
import { proclamationPoses } from './proclamation';
import { projectPoses } from './projectPoses';
import { riddlePoses } from './riddlePoses';
import { showPoses } from './showPoses';
import { turnOutPoses } from './turnOutPoses';

// prettier-ignore
export const POSE_PROVIDERS: readonly PoseProvider[] = [
  bandstandPoses,
  customPoses,
  doingPoses,
  duetPoses,
  festivalPoses,
  gatheringPoses,
  leisurePoses,
  momentPoses,
  musicianPoses,
  proclamationPoses,
  projectPoses,
  riddlePoses,
  showPoses,
  turnOutPoses,
];

/** The providers in the order the agents layer asks them. */
export const POSE_ORDER: readonly PoseProvider[] = poseOrder(POSE_PROVIDERS);
