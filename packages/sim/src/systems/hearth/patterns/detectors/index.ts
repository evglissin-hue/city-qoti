// Pattern detector registry: content's PatternDef.detector names one of these. One line per
// detector, alphabetical.
import type { Detector } from '../shared';
import { allotments } from './allotments';
import { arcadeStreet } from './arcadeStreet';
import { bandstandOnGreen } from './bandstandOnGreen';
import { bridgeCrossing } from './bridgeCrossing';
import { childrensCorner } from './childrensCorner';
import { cornerCafe } from './cornerCafe';
import { festivalGround } from './festivalGround';
import { hedgerowLane } from './hedgerowLane';
import { kitchenGarden } from './kitchenGarden';
import { lanternWalk } from './lanternWalk';
import { marketCross } from './marketCross';
import { oldTown } from './oldTown';
import { oldTreeSanctuary } from './oldTreeSanctuary';
import { orchardPath } from './orchardPath';
import { pocketPark } from './pocketPark';
import { pondGarden } from './pondGarden';
import { promenade } from './promenade';
import { quietLane } from './quietLane';
import { readingNook } from './readingNook';
import { riversideSteps } from './riversideSteps';
import { sittingWall } from './sittingWall';
import { smallSquare } from './smallSquare';
import { townGate } from './townGate';
import { treePlace } from './treePlace';
import { villageGreen } from './villageGreen';
import { watchLookout } from './watchLookout';
import { wellGathering } from './wellGathering';
import { windowGardens } from './windowGardens';

// prettier-ignore
export const detectors: ReadonlyMap<string, Detector> = new Map<string, Detector>([
  ['allotments', allotments],
  ['arcadeStreet', arcadeStreet],
  ['bandstandOnGreen', bandstandOnGreen],
  ['bridgeCrossing', bridgeCrossing],
  ['childrensCorner', childrensCorner],
  ['cornerCafe', cornerCafe],
  ['festivalGround', festivalGround],
  ['hedgerowLane', hedgerowLane],
  ['kitchenGarden', kitchenGarden],
  ['lanternWalk', lanternWalk],
  ['marketCross', marketCross],
  ['oldTown', oldTown],
  ['oldTreeSanctuary', oldTreeSanctuary],
  ['orchardPath', orchardPath],
  ['pocketPark', pocketPark],
  ['pondGarden', pondGarden],
  ['promenade', promenade],
  ['quietLane', quietLane],
  ['readingNook', readingNook],
  ['riversideSteps', riversideSteps],
  ['sittingWall', sittingWall],
  ['smallSquare', smallSquare],
  ['townGate', townGate],
  ['treePlace', treePlace],
  ['villageGreen', villageGreen],
  ['watchLookout', watchLookout],
  ['wellGathering', wellGathering],
  ['windowGardens', windowGardens],
]);
