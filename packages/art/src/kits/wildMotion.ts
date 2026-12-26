// How the wild ones move, and the matrices that pose their parts (kits/wildlife.ts). Pure sums
// on a few scratch objects, shared by the client's wildlife layer and the gallery's beasts page.
//
// Each kind has a pose (a few numbers and the feet's targets) made by its clips, blended between clips, then turned
// into instance matrices and bends by its `pose*` call, written into a `WildFrame` (wildFrame.ts): a list of (geometry,
// matrix, tint, bend) the caller draws, one instanced draw per geometry. The legs are solved to their feet, so a planted
// foot stays where it landed. How each is made is with how it goes, a file a kind:
//
// - rabbit.ts (the rabbit and the hare): `rabbitRest` (sit, nibble, up, wash, freeze), `rabbitHop` (hop and bolt),
//   `blendRabbit`, `poseRabbit`.
// - deer.ts: gaits of its own for quadGait.ts, `deerBound`, `deerGraze`; `poseDeer` (ears, antlers, a fawn's spots).
// - fox.ts: `foxGo` (its walk and trot), `foxPaw` (a forepaw raised to look), `foxPounce`; `poseFox`.
// - heron.ts: `heronStand` (hunched, alert), `heronStalk`, `heronStrike`, `heronFly`; `poseHeron`.
// - smallWild.ts: the badger's walk and `poseBadger`; the hedgehog, the squirrel and the otter, drawn whole.
export { newWildFrame, type WildFrame } from './wildFrame';
export {
  buckAntlers,
  carry,
  DEER_BOUND,
  DEER_CARRIAGE,
  DEER_TROT,
  DEER_WALK,
  deerBound,
  deerCoat,
  deerGraze,
  newDeerLook,
  poseDeer,
  type DeerCoat,
  type DeerLook,
} from './deer';
export {
  heronFly,
  heronHeadJoint,
  heronStalk,
  heronStand,
  heronStrike,
  newHeronPose,
  poseHeron,
  type HeronPose,
} from './heron';
export {
  FOX_TROT,
  FOX_WALK,
  foxCarries,
  foxGo,
  foxPaw,
  foxPounce,
  foxPounceLook,
  newFoxLook,
  poseFox,
  type FoxLook,
} from './fox';
export {
  blendRabbit,
  newRabbitPose,
  poseRabbit,
  rabbitHop,
  rabbitMiss,
  rabbitRest,
  type RabbitDo,
  type RabbitPose,
} from './rabbit';

export {
  BADGER_WALK,
  poseBadger,
  poseHedgehog,
  poseOtterFloat,
  poseOtterSwim,
  poseSquirrelGoing,
  poseSquirrelSat,
  type BadgerLook,
} from './smallWild';
