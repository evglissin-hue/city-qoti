// Residents on screen (docs/spec/17-presentation.md, "Residents on screen"): the villagers walking,
// carrying, hopping and working, each at a walk of their own along the way the sim took them (pace.ts). They are
// people, instanced as a body and a head (by its hair) at the close levels of detail, one simple
// shape further out, then dots, with clothes and carried bundles as their own instanced meshes and
// soft blob shadows. Walk bob, squash, lean and hops live in the instance matrices; arm swings, a
// braid and a hem's sway in the resident shader. Mood and wish bubbles float above heads when turned on. Between walks, folk
// sit on benches near where they stand, turn to a neighbor for a chat, and wave to the ones they
// know as they pass; all of it derived here from the frames, so the sim never hears of it.
import {
  HAND_UP,
  bindResidentMaterial,
  bodyGeometry,
  bundleGeometry,
  CARRY_AT,
  CARRY_SCALE,
  createResidentMaterial,
  DANCE,
  EXTRA_KINDS,
  extraGeometry,
  farHair,
  FUR_ATTRIBUTE,
  FUR_SIZE,
  GAIT_ATTRIBUTE,
  GAIT_NONE,
  GAIT_SIZE,
  GREET,
  HAIR_STYLES,
  hatMatrix,
  headGeometry,
  headMatrix,
  headTint,
  HOLD_UP,
  longHair,
  MOTION,
  packFur,
  packFurPair,
  packScale,
  partnerHand,
  packShape,
  unpackScale,
  POLE_CARRY,
  POLE_GRIP,
  POLE_LIFT,
  POLE_REACH,
  POLE_TIP,
  propGeometry,
  residentLook,
  ridesHead,
  HOLD_PAPER,
  SIT_GROUND,
  SPECIES_IDS,
  STAND_HIP,
  WALK_HELD,
  wearCoat,
  writeGait,
  type ExtraKind,
  type Gait,
  type HairStyle,
  type PropKind,
  type ResidentDetail,
  type ResidentLook,
  type ResidentLookInput,
} from '@qoti/art';
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  DECOR_ROTATIONS,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import type { Vector2 } from 'three';
import {
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Euler,
  Frustum,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import { weatherAtTick } from '../air';
import { fpToWorld, hash2, levelY } from '../coords';
import { kitLamp } from '../lightMap';
import { kitUniforms } from '../material';
import { groundY } from '../surface';
import { BUBBLE_ICONS, iconAtlas, IconSprites } from '../icons';
import { AgentPlayback } from '../agentPlayback';
import { Pace, type PaceInput } from '../pace';
import { doingFreeProps } from '../doingPoses';
import { doorwayAt } from '../doorways';
import { chatStep, newSay, sayAlone, sayAt, sayMotion, type Say } from '../chat';
import { founderFigure } from '../duets/founders';
import { stage } from '../duets/onNow';
import { lookInput, type LookResident, type LookSource } from '../lookInput';
import {
  ACT_AFTER,
  followStep,
  gaitMotion,
  gaitStep,
  gaitTraits,
  intoPose,
  mannerHand,
  newBodyPose,
  newGaitFrame,
  newGaitState,
  newPosed,
  poseBody,
  poseStep,
  SEAT_DROP,
  SEAT_LOW,
  seatedAs,
  stepAside,
  type ActOptions,
  type GaitInput,
  type GaitState,
  type GaitTraits,
  type Person,
  type Posed,
  type RigMotion,
  type Stage,
} from '../gait';
import { presenceAt } from '../presence';
import { POSE_ORDER } from '../poseProviders';
import {
  appendExtras,
  stagedPose,
  type ExtraFigure,
  type PoseFrame,
  type PoseProvider,
  type StagedPose,
} from '../poses';
import { pushEase, SeparationField } from '../separation';
import type { CartsLayer } from './carts';
import { lampShades } from './lampShades';
import type { LayerContext, RenderLayer } from './types';
import { wolfPoser } from './wolves';

/**
 * Walk cycle length in tiles: one full cycle is two steps. Short, quick steps suit small woodland
 * folk and keep the cadence in step with how far the body travels, so nobody glides.
 */
const STRIDE = 0.36;
/**
 * Walkers who share a path take one of three lanes around the sim's keep-left line, by id (tiles),
 * so a household leaving together does not stack up.
 */
const LANES = [-0.18, 0, 0.18];
/** Walkers also hang back by up to this many tiles by id, easing in over the first tile they walk. */
const STAGGER_MAX = 0.3;
/** Seconds for the stagger to ease out once a walker stops. */
const STAGGER_OUT = 0.35;
/**
 * The one scale of the folk. The kit's figure is about 0.27 tiles from its feet to the top of
 * its head; drawn at this scale a grown-up's head stands at about 75% of a door's height (a door is
 * 0.62 tiles, `render/layers/buildings.ts`), so they read from the default camera and fit their
 * doors and storeys. (Before P4F: 1.4 here and 1.15 in the spec.)
 */
export const FIGURE_SCALE = 1.7;
/** The figure kit's height from feet to the top of the head, figure units (a grown person's, hair and all). */
export const FIGURE_HEAD_TOP = 0.27;
/** Far folk (the simple level) wear their hats and a few big pieces of clothing too. */
const SIMPLE_EXTRAS: ReadonlySet<string> = new Set([
  'apron',
  'cloak',
  'hood',
  'overalls',
  'scarf',
  'shawl',
  'skirt',
]);
/** Children younger than this many days are babies: carried in a sling when a parent is near. */
const BABY_DAYS = 24;
/** Partners closer than this walk side by side, hand in hand. */
const COUPLE_NEAR = 0.9;
/**
 * Half the space between a couple's middles (tiles). A person's hand held out to whoever walks alongside is
 * `HELD.partner.at[0]` (0.0655) figure units out from their middle, so at the folk's scale the two hands have hold of
 * each other.
 */
const COUPLE_GAP = 0.115;
/** Nearer than this to a partner's side (tiles), they have hold of each other's hand. */
const HAND_REACH = 0.05;
/** Seconds for the hand to go out to them, and to come back. */
const GRASP = 0.35;
const SLING_COLORS = [0xf3ead8, 0x8fa37a, 0xd48a86, 0x7fa7c4].map((h) => new Color(h));
/** Idle folk this close (tiles) turn to each other and chat. */
const CHAT_NEAR = 0.75;
/** Folk who know each other wave when they pass this close, at most once a while. */
const WAVE_NEAR = 1.4;
const WAVE_SECONDS = 1.3;
const WAVE_AGAIN = 45;
/** And whoever has just waved has a while of their own (seconds): nobody goes down a street with a hand in the air. */
const WAVE_REST = 14;
/** How long somebody standing about stays turned to the two of you after you have said good evening. */
const GREET_SECONDS = 2.6;
/** An idle resident this close to a free bench seat (tiles) sits on it. */
const SEAT_NEAR = 1.1;
/** They walk to the place before it (this far in front of where they will sit, tiles), and sit down from there. */
const SEAT_FRONT = 0.13;
/** The bench kit's seat height, and its two places along the seat (bench space, back to +z). */
const SEAT_TOP = 0.12;
const SEAT_PLACES: readonly [number, number][] = [
  [-0.085, -0.012],
  [0.085, -0.012],
];
/**
 * The seat pieces folk sit on, by def: the seat's height and its places (kit space, back to
 * +z, so they face -z as on the bench). The bench's are the C4P numbers above.
 */
// prettier-ignore
const SEAT_KITS: ReadonlyMap<string, { top: number; places: readonly [number, number][] }> = new Map([
  ['bench', { top: SEAT_TOP, places: SEAT_PLACES }],
  ['deck-chairs', { top: 0.1, places: [[-0.11, 0.01], [0.11, 0.01]] }],
  ['iron-bench', { top: SEAT_TOP, places: SEAT_PLACES }],
  ['log-seat', { top: 0.15, places: [[-0.09, 0], [0.09, 0]] }],
  ['moon-bench', { top: 0.13, places: [[-0.09, -0.01], [0.09, -0.01]] }],
  // (The cloth is 0.013 over the grass, and somebody on the ground sits that much less deep than on a bench.)
  ['picnic-blanket', { top: 0.036, places: [[-0.13, 0.16], [0.16, -0.03], [0.03, -0.2]] }],
  ['reading-nook', { top: 0.19, places: [[-0.18, 0.05], [0.02, 0.05]] }],
  ['swing-seat', { top: 0.24, places: [[-0.11, 0], [0.11, 0]] }],
]);
/** How far below the seat's top a sitting figure's origin is (figure units). The human body's (gait.ts). */
const SIT_DROP = SEAT_DROP;
/** How near a set piece's camera nobody but its own people is drawn (tiles, squared). */
const LENS2 = 1.3 * 1.3;
/** A bench place within this of a staged sitter (tiles) is theirs. */
const STAGED_SEAT = 0.22;
/** Folk walk to their place in a scene and back from it at this pace (tiles a second), no nearer than a step off it. */
const SCENE_PACE = 0.6;
const SCENE_STEP = 0.3;
/** For this many frames after the first, whoever is in a scene is in it already. */
const STARTING = 40;
/** Further than this between the two (tiles) nobody walks it, for there are houses in the way: they are quickly there. */
const SCENE_FAR = 5;

interface Seat {
  x: number;
  z: number;
  /** Seat top (world units). */
  y: number;
  heading: number;
}

function ease(u: number): number {
  return u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
}

/**
 * The level of detail a resident is drawn at, from its squared distance to the camera (tiles): the
 * full figure inside `detail` (the preset's `residentDetail`), simple shapes out to 2.5 times that,
 * dots beyond; and the near level inside `near` (the preset's `figureNear`; 0 turns it off,
 * and it never reaches past the full level).
 */
export function residentLevel(d2: number, near: number, detail: number): ResidentDetail {
  const fullD2 = detail * detail;
  if (d2 < Math.min(near, detail) ** 2) return 'near';
  return d2 < fullD2 ? 'full' : d2 < fullD2 * 6.25 ? 'simple' : 'dot';
}

/** Who is out on an evening walk, as folk see them (layers/strollers.ts). */
export interface WalkersOut {
  /** The resident who came along, whom that layer draws; 0 for nobody. */
  readonly companion: number;
  /** Where folk step aside, as they do for a cart: the walkers, and whoever is looking over their shoulder. */
  room(): readonly { x: number; z: number; heading: number }[];
  /** Where this screen's own eyes are down in the street, or null: an umbrella close by comes down for them. */
  lens(): { x: number; z: number } | null;
  /** The places on a seat that are kept for them at the end of their way. */
  kept(): readonly { x: number; z: number }[];
  /** Whom somebody at (x, z) greets as they come by, once a walk: the way to turn, or null. */
  greeting(id: number, x: number, z: number): number | null;
}

export interface AgentsLayer extends RenderLayer {
  /** Full detail distance in tiles (quality preset); simple shapes out to 2.5x, dots beyond. */
  setDetail(distance: number): void;
  /** Residents within this many tiles get the near level (a finer make, small details); 0 turns it off. */
  setNear(distance: number): void;
  setBubbles(on: boolean): void;
  /** The resident nearest a ray, if any is close to it. */
  pick(origin: Vector3, dir: Vector3): number | null;
  /** Lets walkers step aside for carts: the carts layer whose tracks they keep out of. */
  setCarts(carts: CartsLayer | null): void;
  /** Lets folk make room for the two of you out on a walk, and raise a hand as you pass. */
  setWalkers(walkers: WalkersOut | null): void;
  /** Where a resident is drawn right now (world units), or null when not outdoors. */
  positionOf(id: number): Vector3 | null;
  /** Residents drawn last frame per level of detail (debug overlay and tests). */
  readonly drawn: { full: number; simple: number; dot: number; near: number };
}

interface Look {
  species: string;
  /** The shirt, blouse or coat: the body's instance color (and the far figure's). */
  cloth: Color;
  /**
   * The packed tints of each part (`packFur`). The body's: skin (flagged for sleeves to the
   * wrist) and the legs' cloth (flagged for a waistcoat). The head's, and anything worn: skin and
   * hair. The far figure's second: hair and legs together (`packFurPair`).
   */
  skinTint: number;
  hairTint: number;
  bodySkin: number;
  bodyLegs: number;
  farPair: number;
  /** The head's switches as its instance color (`headSwitches`: a beard, a mustache, a thinning crown). */
  headColor: Color;
  /** The head and what is worn on it in the body's frame (`headMatrix`, `hatMatrix`). */
  headAt: Matrix4;
  hatAt: Matrix4;
  /** The scales of those two, packed for the rig's spine (`packScale` of the look's `headScale`, `hatScale`). */
  headPack: number;
  hatPack: number;
  /** Their build (`packShape`), for the body and all that is worn on it. */
  shapePack: number;
  /** The look's own head and hat scales, for the head presence makes further off. */
  headScale: [number, number, number];
  hatScale: [number, number, number];
  hairStyle: HairStyle;
  scale: [number, number, number];
  /** What they wear; `head` for a piece that rides the head (drawn with `hatAt`). */
  extras: { kind: ExtraKind; color: Color; head: boolean }[];
  seed: number;
  /** Their household, so family wave to each other. */
  household: number;
  lane: number;
  /** How far this walker hangs back along the path (tiles). */
  stagger: number;
  /** Their partner (couples walk together), whether they are a baby, and a sling color. */
  partner: number;
  baby: boolean;
  sling: Color;
  /**
   * Pools resolved once, so the per-frame loop builds no keys. One body for everyone and a head
   * by its hair at the full level; at the simple level the far figure, by whether its hair is long.
   */
  full: Pool;
  head: Pool;
  simple: Pool;
  /** The near level's pools, made when first drawn that close. */
  near: Pool | null;
  nearHead: Pool | null;
  nearExtras: (Pool | undefined)[];
  extraPools: Pool[];
  /** The pieces far folk wear, as [index into extras, pool]. */
  simpleExtras: [number, Pool][];
  /** How they work (@qoti/art `workMotion`). */
  work: number;
  /** The outfit variant this look was dressed for (`dressKey`). */
  dress: number;
  /** An elder (or about a third of grown-ups) reads or smokes a pipe on a bench: 0, 1 paper, 2 pipe. */
  benchHabit: number;
  /** What their walk, their arms and their way of sitting go by (render/gait.ts). */
  person: Person;
  /** In the rain, an umbrella (its color) rather than a hood; null for a hood. */
  umbrella: Color | null;
}

/** Raiders' cloaks: muted plum, moss, slate and russet, storybook rather than sinister. */
const RAIDER_CLOAKS = [0x6b4a63, 0x56633f, 0x4d5866, 0x7a4a3a];
/** Knitted winter wool, warm and cheerful. */
const WINTER_WOOL = [0xc0523e, 0xd9a441, 0x3f6e8c, 0x7a9a5a, 0xd88a8a, 0xf2ead8];
/** Umbrellas: black, oxblood, bottle green, navy, mustard and a cheerful red. */
const UMBRELLAS = [0x2e2a28, 0x7a2e2a, 0x2f5a3c, 0x2c3e5c, 0xc99a3a, 0xc0523e].map((h) => new Color(h));
/** How near an eye in the street an umbrella begins to come down, and where it is down altogether (tiles). */
const FOLDS = [2.7, 1.8] as const;
/** The share of folk out in the rain under an umbrella (the rest pull up a hood). */
const UMBRELLA_SHARE = 0.6;
/** Winter coats of plain cloth: browns, slate, moss, a dark blue. */
const WINTER_COATS = [0x9c5a44, 0x44689a, 0x8c4a5a, 0x4c7c5e, 0xb0803f, 0x745a94];

const isHat = (k: ExtraKind): boolean => k.startsWith('hat:');

/**
 * What a figure's look is made from. A resident's is `lookInput`'s (render/lookInput.ts, P9K),
 * the same input their portrait in the interface is drawn from, so the two are one person; a figure
 * the Mirror has no resident for (a visitor passing through) gets a look from its id.
 */
export function figureLookInput(
  source: LookSource | undefined,
  resident: LookResident | undefined,
  id: number,
  flags: number,
): ResidentLookInput {
  if (source && resident) return lookInput(source, resident);
  return {
    species: SPECIES_IDS[id % SPECIES_IDS.length]!,
    look: id * 7 + 3,
    stage: flags & AgentFlags.child ? 'child' : 'adult',
    id,
  };
}

/**
 * Dresses a look for the season and the night's work. Raiders (any folk) wear storybook cloaks
 * and hoods in muted plum, moss or slate, a loot sack over the shoulder; the Watch carries a lantern
 * and a staff; in the rain those without an umbrella pull up a hood. In winter (or when their
 * home is cold) everyone goes out in a coat and a knitted hat, the neckerchief changed for a scarf
 * in their folk's color. One thing at most is worn on a head: a hat keeps a hood off, and a hair bow
 * comes off under either.
 */
export function dressFor(
  look: ResidentLook,
  id: number,
  flags: number,
  winter: boolean,
  raining: boolean,
): void {
  const extras = look.extras;
  const covered = (): boolean => extras.some((e) => isHat(e.kind) || e.kind === 'hood');
  const cover = (kind: ExtraKind, color: number): void => {
    const bow = extras.findIndex((e) => e.kind === 'bow');
    if (bow >= 0) extras.splice(bow, 1);
    extras.push({ kind, color });
  };
  if (flags & AgentFlags.raider) {
    const cloakColor = RAIDER_CLOAKS[Math.floor(hash2(id, 19, 3) * RAIDER_CLOAKS.length)]!;
    extras.length = 0;
    extras.push(
      { kind: 'cloak', color: cloakColor },
      { kind: 'hood', color: cloakColor },
      { kind: 'sack', color: 0xb89c6c },
    );
    // Raiders read by their cloaks from afar too (the far figure is drawn in the body's cloth).
    look.cloth = cloakColor;
    look.sleeves = true;
    look.vest = false;
    return;
  }
  if (flags & AgentFlags.watch) {
    extras.push({ kind: 'lantern', color: 0x3b3229 }, { kind: 'staff', color: 0x8a5a3a });
    if (!covered()) cover('hat:felt', 0x4f6a3e);
  }
  // In the rain, those without an umbrella pull up a hood (a hat stays on).
  if (raining && !(flags & AgentFlags.watch) && hash2(id, 29, 11) >= UMBRELLA_SHARE) {
    if (!covered()) cover('hood', 0x5a6a4a + Math.floor(hash2(id, 31, 7) * 4) * 0x0a0806);
  }
  if (winter || flags & AgentFlags.cold) {
    wearCoat(look, WINTER_COATS[Math.floor(hash2(id, 53, 7) * WINTER_COATS.length)]!);
    if (!covered()) cover('hat:knit', WINTER_WOOL[Math.floor(hash2(id, 23, 9) * WINTER_WOOL.length)]!);
    const neck = extras.findIndex((e) => e.kind === 'kerchief');
    if (neck >= 0) extras[neck] = { kind: 'scarf', color: look.folk };
  }
}

interface Track {
  x: number;
  z: number;
  heading: number;
  phase: number;
  seen: number;
  wx: number;
  wy: number;
  wz: number;
  /** Idle last frame (for chats), waving until this clock, facing for chats, sitting blend and seat. */
  idle: boolean;
  wave: number;
  face: number;
  sit: number;
  seat: number;
  /** Where this figure stood before pushes (or where it is fixed), and whether it is a fixed obstacle. */
  bx: number;
  bz: number;
  fixed: boolean;
  /** False for a baby in a sling, which neither pushes nor is pushed. */
  solid: boolean;
  /** The smoothed separation push (tiles) and how far into its stagger a walker is (0 to 1). */
  sx: number;
  sz: number;
  stag: number;
  /** Turned to somebody who came by until this clock, and the way that was. */
  met: number;
  to: number;
  /** The lamplighter's pole, 0 carried to 1 raised to a lamp, eased. */
  reach: number;
  /** How far into a staged scene this figure is, 0 (where they were) to 1 (in the pose). */
  fp: number;
  /** How far from its own place a scene had it (tiles), walked back once the scene is over. */
  ox: number;
  oz: number;
  /** How far beside its way it is drawn (tiles, `stepAside`). */
  ax: number;
  az: number;
  /** The place before the seat it goes to, and how much of the way there it has walked (0 to 1). */
  nx: number;
  nz: number;
  near: number;
  /** The pose it is in that is not the gait's, and how far into it; and the frame it was last drawn in. */
  posed: Posed;
  drawn: number;
  /** The hand a partner has or had hold of (1 the left, 2 the right; 0 none yet), and how far it is out to them (0 to 1). */
  hand: 0 | 1 | 2;
  grasp: number;
  /** What it says and how it listens in a talk with a neighbor (render/chat.ts). */
  chat: Say;
  /** How the figure moves (render/gait.ts): its eased place, its walk, its facing, its standing about. */
  g: GaitState;
}

/**
 * What a resident's gait needs that its look gives: its own way of walking, which hands are full
 * on a walk (`WALK_HELD`: a staff in the left, a lantern or a posy in the right) and whether it wears
 * a hat to set straight. Kept by id and made again when the look is.
 */
interface Manner {
  look: Look;
  stage: Stage;
  traits: GaitTraits;
  held: number;
  hat: boolean;
}

/** What a hand holds by the forearm (the art kit binds these to it), as a `WALK_HELD` hand. */
function heldHand(kind: string): number {
  if (kind === 'staff') return WALK_HELD.left;
  return kind === 'lantern' ||
    kind === 'bouquet' ||
    kind === 'broom' ||
    kind === 'bucket' ||
    kind === 'can' ||
    kind === 'flowers' ||
    kind === 'marketbasket' ||
    kind === 'pipe' ||
    kind === 'hammer'
    ? WALK_HELD.right
    : WALK_HELD.none;
}

/** The one hand that is full (`WALK_HELD`): 1 the left, -1 the right, 0 for none (or both, who gesture with neither). */
function handBusy(held: number): 1 | -1 | 0 {
  return held === WALK_HELD.left ? 1 : held === WALK_HELD.right ? -1 : 0;
}

/** Folk within this many tiles are near enough to be seen together: their small acts keep apart. */
const ACT_NEAR = 1.5;

/** The most lamplighters' lights drawn at once. */
const TIPS_MAX = 32;
/** How fast the pole rises to a lamp and comes down (per second, eased). */
const POLE_EASE = 7;

/** Whether the lamplighter's pole carries its light at an hour (his round, through the night). */
export function poleLit(hour: number): boolean {
  return hour >= 17 || hour < 7.5;
}

/**
 * The lamplighter's pole in his figure's frame for a reach (0 carried, tipped forward as he
 * walks; 1 raised to the lamp): the grip rises a little and the pole stands nearer upright.
 */
export function polePose(reach: number, out = new Matrix4()): Matrix4 {
  const r = Math.min(1, Math.max(0, reach));
  out.makeRotationX(POLE_CARRY + (POLE_REACH - POLE_CARRY) * r);
  out.setPosition(POLE_GRIP[0], POLE_GRIP[1] + POLE_LIFT * r, POLE_GRIP[2]);
  return out;
}

/**
 * A growable InstancedMesh with the resident instance attributes. P9E0: exported for its tests; each
 * `push` takes the figure's gait (GAIT_NONE when left out).
 */
export class Pool {
  mesh: InstancedMesh;
  n = 0;
  /**
   * The two tints (skin and hair, or skin and the legs' cloth), packed (`packFur`, `packFurPair`), and
   *  for what rides a head the scales its matrix gives it (`packScale`), which the spine reads.
   */
  private fur!: InstancedBufferAttribute;
  private motion!: InstancedBufferAttribute;
  /** P9E0: the figure's gait (see `Gait` in @qoti/art); zeros unless a push passes one. */
  private gait!: InstancedBufferAttribute;

  constructor(
    private readonly scene: Scene,
    private readonly base: BufferGeometry,
    private readonly material: Material,
    capacity = 32,
  ) {
    this.mesh = this.make(capacity);
  }

  private make(capacity: number): InstancedMesh {
    const g = this.base.clone();
    const attr = (size: number): InstancedBufferAttribute => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(DynamicDrawUsage);
      return a;
    };
    this.fur = attr(FUR_SIZE);
    this.motion = attr(4);
    this.gait = attr(GAIT_SIZE);
    g.setAttribute(FUR_ATTRIBUTE, this.fur);
    g.setAttribute('iMotion', this.motion);
    g.setAttribute(GAIT_ATTRIBUTE, this.gait);
    const mesh = new InstancedMesh(g, this.material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor = attr(3);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.userData.noCast = true;
    mesh.count = 0;
    this.scene.add(mesh);
    return mesh;
  }

  push(
    m: Matrix4,
    cloth: Color,
    fur: Color,
    fur2: Color,
    anim: number,
    phase: number,
    seed: number,
    hold = 0,
    gait: Readonly<Gait> = GAIT_NONE,
  ): void {
    this.pushTints(m, cloth, packFur(fur), packFur(fur2), anim, phase, seed, hold, gait);
  }

  /**
   * `push` with the two tints already packed (`packFur` with its switch, or `packFurPair`), so
   * a person's parts are pushed with what their look packed once.
   */
  pushTints(
    m: Matrix4,
    cloth: Color,
    tintA: number,
    tintB: number,
    anim: number,
    phase: number,
    seed: number,
    hold = 0,
    gait: Readonly<Gait> = GAIT_NONE,
    /**
     * For a head or a thing on it: the look's `headPack`, and for a hat at its own scale `hatPack`. For the body and
     * what is worn on it: the look's `shapePack`, in the first's place.
     */
    headPack = 0,
    hatPack = 0,
  ): void {
    if (this.n >= this.mesh.instanceMatrix.count) {
      const old = this.mesh;
      const keep = { m: old.instanceMatrix.array, c: old.instanceColor!.array };
      const f = this.fur.array;
      const mo = this.motion.array;
      const ga = this.gait.array;
      this.mesh = this.make(old.instanceMatrix.count * 2);
      (this.mesh.instanceMatrix.array as Float32Array).set(keep.m);
      (this.mesh.instanceColor!.array as Float32Array).set(keep.c);
      (this.fur.array as Float32Array).set(f);
      (this.motion.array as Float32Array).set(mo);
      (this.gait.array as Float32Array).set(ga);
      this.scene.remove(old);
      old.geometry.dispose();
      old.dispose();
    }
    const i = this.n++;
    m.toArray(this.mesh.instanceMatrix.array as Float32Array, i * 16);
    cloth.toArray(this.mesh.instanceColor!.array as Float32Array, i * 3);
    const fa = this.fur.array as Float32Array;
    fa[i * FUR_SIZE] = tintA;
    fa[i * FUR_SIZE + 1] = tintB;
    fa[i * FUR_SIZE + 2] = headPack;
    fa[i * FUR_SIZE + 3] = hatPack;
    const mo = this.motion.array as Float32Array;
    mo[i * 4] = anim;
    mo[i * 4 + 1] = phase;
    mo[i * 4 + 2] = seed;
    mo[i * 4 + 3] = hold;
    writeGait(this.gait.array as Float32Array, i, gait);
  }

  finish(): void {
    this.mesh.count = this.n;
    if (this.n === 0) return;
    const mark = (a: InstancedBufferAttribute): void => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    };
    mark(this.mesh.instanceMatrix as InstancedBufferAttribute);
    mark(this.mesh.instanceColor!);
    mark(this.fur);
    mark(this.motion);
    mark(this.gait);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

function shadowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#9a9a9a');
    grad.addColorStop(1, '#000000');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

/** Shortest signed angle from a to b. */
function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** The scene's wear tint, set per resident. */
const wearColor = new Color();

/** Whether a scene's wear replaces one of the resident's own pieces (a hat, a scarf). */
function replaced(wear: readonly ExtraKind[], own: ExtraKind): boolean {
  const head = wear.some((w) => w === 'crown' || w.startsWith('hat:'));
  if (head && (own.startsWith('hat:') || own === 'hood')) return true;
  const neck = wear.includes('scarf');
  return neck && (own === 'scarf' || own === 'longscarf' || own === 'kerchief');
}

const WHITE = new Color(1, 1, 1);

export function agentsLayer(): AgentsLayer {
  let ctx: LayerContext | null = null;
  /** Snow lies (folk wrap up), set each frame from the world env. */
  let winter = false;
  /** It rains today (the shared weather): umbrellas up, hoods on. */
  let raining = false;
  const material = createResidentMaterial();
  const time = material.userData.time as { value: number };
  // The near level's material (small details grow in with nearness, lids blink); pieces with
  // no such detail keep the plain one.
  const nearMaterial = createResidentMaterial(undefined, undefined, true);
  const nearTime = nearMaterial.userData.time as { value: number };
  const nearRange = nearMaterial.userData.near as { value: Vector2 };
  let near = 0;
  const pools = new Map<string, Pool>();
  // The wolves' poser, with pools of its own (wolves.ts).
  const wolves = wolfPoser();
  let dots: Pool | null = null;
  const bundles = new Map<number, Pool>();
  let shadows: InstancedMesh | null = null;
  let shadowTex: CanvasTexture | null = null;
  const shadowMaterial = new MeshBasicMaterial({
    color: 0x1e2a1a,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const shadowGeometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  let shadowCount = 0;
  // Breath in the cold, a little puff in front of each near face now and then.
  const BREATH_MAX = 256;
  const breathGeometry = new IcosahedronGeometry(0.03, 1);
  const breathMaterial = new MeshBasicMaterial({
    color: 0xf4f6f8,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  let breath: InstancedMesh | null = null;
  let breathCount = 0;
  // The light at the tip of each lamplighter's pole (unlit, so it reads as a flame by day and
  // by night alike, and blooms after dark).
  const tipGeometry = new IcosahedronGeometry(0.021, 1);
  const tipMaterial = new MeshBasicMaterial({ color: new Color(0xffc870).multiplyScalar(1.5) });
  let tips: InstancedMesh | null = null;
  let tipCount = 0;
  const poleLocal = new Matrix4();
  const tipAt = new Vector3();
  const breathLocal = new Matrix4();
  const breathAt = new Vector3();
  const breathQ = new Quaternion();
  const breathS = new Vector3();
  let bubbles: IconSprites | null = null;
  let bubblesOn = false;
  let detail = 60;
  const looks = new Map<number, Look>();
  let lookRevision = -1;
  /** Babies and the grown-ups of their household who might carry them, by look revision. */
  let babies: { id: number; adults: number[] }[] = [];
  let babyDay = -1;
  const slingers = new Set<number>();
  const hiddenBabies = new Set<number>();
  const tracks = new Map<number, Track>();
  // Each resident's manner of moving, what the gait is asked each frame and what it answers
  // (one of each, filled per figure), and the weather the folk last saw (a turn has them look up).
  const manners = new Map<number, Manner>();
  const actOptions: ActOptions = { hands: true, hat: false, fidget: 1, dull: false };
  const gin: GaitInput = {
    id: 0,
    x: 0,
    z: 0,
    fresh: false,
    simMoving: false,
    free: false,
    led: false,
    heading: 0,
    lookHeading: 0,
    scaleY: 1,
    scaleZ: 1,
    traits: gaitTraits(0, 'adult'),
    unhappy: false,
    sleepy: false,
    carrying: false,
    running: false,
    act: null,
    clock: 0,
    neighborAct: -1e9,
    waveU: -1,
    hands: false,
  };
  /** What a talk has somebody say, or how it has them listen (render/chat.ts). */
  const say = newSay();
  const gf = newGaitFrame();
  const rigMotion: RigMotion = { motion: 0, phase: 0, kind: 0 };
  const body = newBodyPose();
  let weatherSeen: string | undefined;
  const sep = new SeparationField();
  let carts: CartsLayer | null = null;
  let walkers: WalkersOut | null = null;
  /** Bench seats (rebuilt when decor changes), who sits where, the last frame's neighbors. */
  let seats: Seat[] = [];
  let seatsDirty = true;
  const seatOwner = new Map<number, number>();
  /**
   * Where staged figures sit (x, z pairs: a sitter of the round, a guest), last frame's and this
   * frame's: a bench place this close to one is taken, so an idle resident never sits in their lap.
   */
  let stagedSits: number[] = [];
  let stagedSitsNext: number[] = [];
  const grid = new Map<number, number[]>();
  const waved = new Map<string, number>();
  // The pose providers with anyone to stage this frame, and what they read (render/poses.ts);
  // the residents outdoors, the providers' extra figures and the frame with them appended.
  const posing: PoseProvider[] = [];
  const outdoors = new Set<number>();
  const poseFrame: PoseFrame = {
    mirror: null as unknown as PoseFrame['mirror'],
    now: 0,
    outdoors,
    there: (id) => pace.there(id),
  };
  const extras: ExtraFigure[] = [];
  const extended = { data: new Float32Array(0) };
  /** Somebody on foot to their place in a scene (one, refilled for each who is). */
  const onTheWayIn: StagedPose = { x: 0, z: 0, heading: 0, motion: AgentAnim.walk, phase: 0 };

  /** The frame with the providers' extra figures appended (render/poses.ts `appendExtras`). */
  function withExtras(frame: Float32Array, mirror: PoseFrame['mirror']): Float32Array {
    outdoors.clear();
    for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) outdoors.add(frame[o]!);
    extras.length = 0;
    for (const pp of posing) pp.extras?.(poseFrame, extras);
    return appendExtras(
      frame,
      extras,
      outdoors,
      AGENT_STRIDE,
      AgentAnim.idle,
      (x, z) => mirror.height(x, z),
      extended,
    );
  }
  const playback = new AgentPlayback();
  // Everybody on their way at a walk of their own (pace.ts), and what that asks of a frame.
  const pace = new Pace();
  const walking: PaceInput = {
    frame: new Float32Array(0),
    prev: new Float32Array(0),
    prevIndex: undefined,
    alpha: 0,
    dt: 0,
    speed: 1,
    hour: 0,
    inView: inSight,
    inStepWith: (id) => steps.get(id) ?? id,
    exact: (id) => id === ctx?.mirror.riddle.peek()?.scene?.who || id === walkers?.companion,
    door: (id, x, z, out) =>
      ctx && !(out && tracks.get(id)?.seen === serial - 1) ? doorwayAt(ctx.mirror, id, x, z) : null,
  };
  /** Whose walk somebody walks when it is not their own: a couple's, and a baby's grown-up's. */
  const steps = new Map<number, number>();
  let lastLatest: Float32Array | null = null;
  /** The tick the last frame was of: a turn no tick ran in moves nobody. */
  let pushedTick = -1;
  let serial = 0;
  let clock = 0;
  const drawn = { full: 0, simple: 0, dot: 0, near: 0 };
  /** Visible residents last frame for picking: id, x, y, z, scale. */
  let visible = new Float32Array(5 * 256);
  let visibleCount = 0;

  const m = new Matrix4();
  /** A figure's head and hat matrices this frame (its body's times the look's `headAt`, `hatAt`). */
  const headM = new Matrix4();
  const hatM = new Matrix4();
  const downM = new Matrix4();

  /** An umbrella part way down: drawn in toward the hand that holds it. */
  function letDown(figure: Matrix4, k: number): Matrix4 {
    const [hx, hy, hz] = HAND_UP;
    downM.makeScale(k, k, k).setPosition(hx * (1 - k), hy * (1 - k), hz * (1 - k));
    return downM.premultiply(figure);
  }
  /** A figure's presence this frame (render/presence.ts) and its head as it makes it. */
  const presence = { breadth: 1, head: 1 };
  const presentHead: { headScale: [number, number, number]; hatScale: [number, number, number] } = {
    headScale: [1, 1, 1],
    hatScale: [1, 1, 1],
  };
  const presentHeadAt = new Matrix4();
  const presentHatAt = new Matrix4();
  /** A staged pose's ground piece (the sawhorse): the figure's place, facing and scale, upright. */
  const groundM = new Matrix4();
  const groundQ = new Quaternion();
  const groundAt = new Vector3();
  const groundScale = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const local = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const s = new Vector3();
  const frustum = new Frustum();
  const sphere = new Sphere(new Vector3(), 0.45);
  /** Somebody this near the picture's edge (tiles) may show, or their shadow may. */
  const sight = new Sphere(new Vector3(), 1.6);
  let sightD2 = 0;
  const projView = new Matrix4();
  const camPos = new Vector3();
  const zero = new Color(0, 0, 0);
  const propAt = new Vector3();
  const propScale = new Vector3();
  /** Free props are drawn out to the simple figures' distance (squared, set each frame). */
  let freeD2 = 0;

  function pool(key: string, make: () => BufferGeometry): Pool {
    let pl = pools.get(key);
    if (!pl && ctx) {
      const g = make();
      pl = new Pool(ctx.scene, g, g.hasAttribute('grow') ? nearMaterial : material);
      pools.set(key, pl);
    }
    return pl!;
  }

  function bundlePool(good: number): Pool {
    let pl = bundles.get(good);
    if (!pl && ctx) {
      const id = content.goods[good]?.id ?? '';
      pl = new Pool(ctx.scene, bundleGeometry(id), material);
      bundles.set(good, pl);
    }
    return pl!;
  }

  /** The outfit's variant (the Watch on duty, winter wraps), so a change dresses them again. */
  function dressKey(flags: number): number {
    return (
      (flags & (AgentFlags.watch | AgentFlags.raider | AgentFlags.cold)) |
      (winter ? 1 << 20 : 0) |
      (raining ? 1 << 21 : 0)
    );
  }

  function lookOf(id: number, flags: number): Look {
    let l = looks.get(id);
    if (l && l.dress === dressKey(flags)) return l;
    const r = ctx?.mirror.residents.get(id);
    const look = residentLook(figureLookInput(ctx?.mirror, r, id, flags));
    dressFor(look, id, flags, winter, raining);
    const skin = new Color(look.skin);
    const hair = new Color(look.hair);
    const [beard, mustache, crown] = headTint(look);
    // The far figure's two heads of hair (short, or below the ears), and a child's bigger head.
    const long = longHair(look.hairStyle);
    l = {
      species: look.species,
      cloth: new Color(look.cloth),
      skinTint: packFur(skin),
      hairTint: packFur(hair),
      bodySkin: packFur(skin, look.sleeves),
      bodyLegs: packFur(new Color(look.legs), look.vest),
      // A thinning crown shows from afar too (`farHair`): the far figure's hair is its skin's color.
      farPair: packFurPair(new Color(farHair(look)), new Color(look.legs)),
      headColor: new Color(beard, mustache, crown),
      headAt: headMatrix(look),
      hatAt: hatMatrix(look),
      headPack: packScale(look.headScale),
      hatPack: packScale(look.hatScale),
      shapePack: packShape(look.shape),
      headScale: look.headScale,
      hatScale: look.hatScale,
      hairStyle: look.hairStyle,
      scale: look.scale,
      extras: look.extras.map((x) => ({ kind: x.kind, color: new Color(x.color), head: ridesHead(x.kind) })),
      seed: hash2(id, 3, 17) * 40,
      household: r?.householdId ?? 0,
      lane: LANES[Math.min(LANES.length - 1, Math.floor(hash2(id, 7, 29) * LANES.length))]!,
      stagger: hash2(id, 11, 3) * STAGGER_MAX,
      partner: r?.partner ?? 0,
      baby: babies.some((b) => b.id === id),
      sling: SLING_COLORS[Math.floor(hash2(id, 13, 5) * SLING_COLORS.length)]!,
      full: pool('body:full', () => bodyGeometry('full')),
      head: pool(`head:${look.hairStyle}`, () => headGeometry(look.hairStyle)),
      simple: pool(`body:simple:${long ? 'long' : 'short'}:${look.child ? 'child' : 'grown'}`, () =>
        bodyGeometry('simple', long, look.child),
      ),
      near: null,
      nearHead: null,
      nearExtras: [],
      extraPools: [],
      simpleExtras: [],
      work: look.work,
      dress: dressKey(flags),
      benchHabit:
        r && (r.stage === 'elder' || (r.stage === 'adult' && hash2(id, 37, 5) < 0.35))
          ? hash2(id, 41, 3) < 0.5
            ? 1
            : 2
          : 0,
      person: {
        woman: look.woman,
        build: look.build,
        skirt: look.extras.some((x) => x.kind === 'skirt'),
        apron: look.extras.some((x) => x.kind === 'apron'),
      },
      umbrella:
        raining && !(flags & (AgentFlags.watch | AgentFlags.raider)) && hash2(id, 29, 11) < UMBRELLA_SHARE
          ? UMBRELLAS[Math.floor(hash2(id, 43, 13) * UMBRELLAS.length)]!
          : null,
    };
    // One of the two founders, out of doors as a person: their own coat, hat and scarf (duets/founders.ts).
    const founder = founderFigure(ctx?.mirror, id, winter);
    if (founder)
      Object.assign(l, founder, {
        head: pool(`head:${founder.hairStyle}`, () => headGeometry(founder.hairStyle)),
        umbrella: null,
      });
    l.extraPools = l.extras.map((x) => pool(`extra:${x.kind}`, () => extraGeometry(x.kind)));
    l.extras.forEach((x, k) => {
      if (x.kind.startsWith('hat:') || SIMPLE_EXTRAS.has(x.kind))
        l.simpleExtras.push([k, pool(`extra:simple:${x.kind}`, () => extraGeometry(x.kind, 'simple'))]);
    });
    looks.set(id, l);
    return l;
  }

  /** A resident's manner of moving, made with its look (a new stage of life or outfit makes both again). */
  function mannerOf(id: number, look: Look, flags: number): Manner {
    let mn = manners.get(id);
    if (mn && mn.look === look) return mn;
    const stage: Stage =
      ctx?.mirror.residents.get(id)?.stage ?? (flags & AgentFlags.child ? 'child' : 'adult');
    let held: number = WALK_HELD.none;
    let hat = false;
    for (const x of look.extras) {
      held |= heldHand(x.kind);
      if (x.kind.startsWith('hat:')) hat = true;
    }
    mn = { look, stage, traits: gaitTraits(id, stage, look.person), held, hat };
    manners.set(id, mn);
    return mn;
  }

  function ensureShadows(n: number): InstancedMesh {
    if (!ctx) throw new Error('agents layer not initialized');
    if (!shadows || shadows.instanceMatrix.count < n) {
      if (shadows) {
        ctx.scene.remove(shadows);
        shadows.dispose();
      }
      const cap = Math.max(64, 1 << Math.ceil(Math.log2(n)));
      shadows = new InstancedMesh(shadowGeometry, shadowMaterial, cap);
      shadows.instanceMatrix.setUsage(DynamicDrawUsage);
      shadows.frustumCulled = false;
      shadows.renderOrder = 1;
      shadows.userData.noCast = true;
      shadows.castShadow = false;
      shadows.receiveShadow = false;
      ctx.scene.add(shadows);
    }
    return shadows;
  }

  function pushShadow(x: number, y: number, z: number, r: number): void {
    // (And by a lamp's light a long one of its own: layers/lampShades.ts.)
    if (ctx) lampShades(ctx.mirror).push(x, y, z, r * 1.25, r * 0.21);
    const sh = ensureShadows(shadowCount + 1);
    m.makeScale(r, 1, r).setPosition(x, y + 0.012, z);
    m.toArray(sh.instanceMatrix.array as Float32Array, shadowCount * 16);
    shadowCount++;
  }

  /** One breath puff for a figure (its matrix `fm`), on its own slow beat. */
  function pushBreath(fm: Matrix4, seed: number, ky: number): void {
    if (!ctx || breathCount >= BREATH_MAX) return;
    const life = (clock / 2.8 + seed * 0.37) % 1;
    if (life > 0.5) return;
    const u = life / 0.5;
    if (!breath) {
      breath = new InstancedMesh(breathGeometry, breathMaterial, BREATH_MAX);
      breath.instanceMatrix.setUsage(DynamicDrawUsage);
      breath.frustumCulled = false;
      breath.castShadow = false;
      breath.userData.noCast = true;
      breath.renderOrder = 3;
      ctx.scene.add(breath);
    }
    // In figure space: from the mouth (a person's, at 0.224 up and 0.03 forward), drifting
    // forward and up, swelling, then gone.
    breathLocal.makeTranslation(0, 0.229 + u * 0.05, 0.062 + u * 0.08);
    breathLocal.premultiply(fm);
    breathAt.setFromMatrixPosition(breathLocal);
    const k = Math.sin(u * Math.PI) * (0.7 + u * 0.9) * ky;
    breathLocal.compose(breathAt, breathQ.identity(), breathS.setScalar(Math.max(0.001, k)));
    breathLocal.toArray(breath.instanceMatrix.array as Float32Array, breathCount * 16);
    breathCount++;
  }

  /**
   * The lamplighter's pole for a figure (its matrix `fm`): carried tipped forward as he walks
   * his round, raised to the lamp while he lights one (`AgentAnim.lightLamp`), with its small light
   * at the tip from dusk. One extra part in the resident pools, and one tiny unlit mesh for the
   * lights.
   */
  function pushPole(fm: Matrix4, t: Track, lighting: boolean, dt: number, ky: number): void {
    if (!ctx) return;
    t.reach += ((lighting ? 1 : 0) - t.reach) * (1 - Math.exp(-dt * POLE_EASE));
    polePose(t.reach, poleLocal).premultiply(fm);
    pool('extra:pole', () => extraGeometry('pole')).push(poleLocal, WHITE, WHITE, WHITE, 0, 0, 0);
    if (!poleLit(ctx.env?.shown.hour ?? 12) || tipCount >= TIPS_MAX) return;
    if (!tips) {
      tips = new InstancedMesh(tipGeometry, tipMaterial, TIPS_MAX);
      tips.instanceMatrix.setUsage(DynamicDrawUsage);
      tips.frustumCulled = false;
      tips.castShadow = false;
      tips.userData.noCast = true;
      ctx.scene.add(tips);
    }
    tipAt.set(POLE_TIP[0], POLE_TIP[1], POLE_TIP[2]).applyMatrix4(poleLocal);
    breathLocal.compose(tipAt, breathQ.identity(), breathS.setScalar(ky));
    breathLocal.toArray(tips.instanceMatrix.array as Float32Array, tipCount * 16);
    tipCount++;
  }

  function propPool(kind: PropKind, close = false): Pool {
    const key = close ? `prop:near:${kind}` : `prop:${kind}`;
    // Named by its key (the pool's clone keeps it): the shots count the held kinds' draws by it.
    return pool(key, () => {
      const g = propGeometry(kind, close);
      g.name = key;
      return g;
    });
  }

  /**
   * A held prop with its figure (matrix `fm`, the same motion so it swings with the arm). A solo
   * skipper's rope turns about the figure's hips; laundry comes with its basket; a pipe smokes.
   */
  function pushProp(
    kind: PropKind,
    fm: Matrix4,
    motion: number,
    phase: number,
    seed: number,
    held: number,
    ky: number,
    close = false,
    gait: Readonly<Gait> = GAIT_NONE,
  ): void {
    if (kind === 'rope') {
      e.set(phase, 0, 0);
      q.setFromEuler(e);
      local.compose(propAt.set(0, 0.15, 0), q, propScale.set(0.24, 0.17, 0.17)).premultiply(fm);
      propPool('rope').push(local, WHITE, WHITE, WHITE, 0, 0, 0);
      return;
    }
    propPool(kind, close).push(fm, WHITE, WHITE, WHITE, motion, phase, seed, held, gait);
    if (kind === 'laundry') propPool('basket', close).push(fm, WHITE, WHITE, WHITE, 0, 0, seed);
    else if (kind === 'pipe') pushBreath(fm, seed + 0.5, ky);
  }

  /** The doings' free props (a ball in flight, a turning rope, the chalk, a snowman). */
  function drawFreeProps(): void {
    if (!ctx) return;
    for (const fp of doingFreeProps()) {
      const gy = groundY(ctx.mirror, fp.x, fp.z);
      propAt.set(fp.x, gy + fp.y, fp.z);
      if (propAt.distanceToSquared(camPos) > freeD2) continue;
      sphere.center.copy(propAt);
      if (!frustum.intersectsSphere(sphere)) continue;
      e.set(fp.roll, fp.heading, 0);
      q.setFromEuler(e);
      local.compose(propAt, q, propScale.set(fp.sx, fp.sy, fp.sz));
      propPool(fp.kind).push(local, WHITE, WHITE, WHITE, 0, 0, 0);
    }
  }

  function pushVisible(id: number, x: number, y: number, z: number, k: number): void {
    if ((visibleCount + 1) * 5 > visible.length) {
      const v = new Float32Array(visible.length * 2);
      v.set(visible);
      visible = v;
    }
    const o = visibleCount * 5;
    visible[o] = id;
    visible[o + 1] = x;
    visible[o + 2] = y;
    visible[o + 3] = z;
    visible[o + 4] = k;
    visibleCount++;
  }

  /** Babies (children younger than BABY_DAYS) and the grown-ups of their household. */
  function findBabies(today: number): void {
    babies = [];
    if (!ctx) return;
    const m = ctx.mirror;
    for (const r of m.residents.values()) {
      if (r.stage !== 'child' || r.bornDay === undefined || today - r.bornDay >= BABY_DAYS) continue;
      const h = m.households.get(r.householdId);
      const adults = (h?.members ?? [])
        .filter((id) => {
          const a = m.residents.get(id);
          return !!a && (a.stage === 'adult' || a.stage === 'young');
        })
        .sort((a, b) => a - b);
      babies.push({ id: r.id, adults });
    }
  }

  /**
   * Who carries a baby this frame: a grown-up of its household near it when the baby is out, or the
   * first one out when it is not (it is with them, snug in the sling).
   */
  function carryBabies(): void {
    slingers.clear();
    hiddenBabies.clear();
    for (const b of babies) {
      const bt = tracks.get(b.id);
      const out = !!bt && bt.seen >= serial - 1;
      let best = 0;
      let bd = Infinity;
      for (const a of b.adults) {
        const at = tracks.get(a);
        if (!at || at.seen < serial - 1) continue;
        if (!out) {
          best = a;
          break;
        }
        const d = (at.x - bt.x) ** 2 + (at.z - bt.z) ** 2;
        if (d < 0.64 && d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best) {
        slingers.add(best);
        if (out) hiddenBabies.add(b.id);
      }
    }
  }

  /** Two seats on every bench, facing out from its back (and on the other seat pieces). */
  function buildSeats(): void {
    seats = [];
    seatOwner.clear();
    seatsDirty = false;
    for (const t of tracks.values()) {
      t.seat = -1;
      t.sit = 0;
    }
    if (!ctx) return;
    for (const d of ctx.mirror.decor.values()) {
      const kit = SEAT_KITS.get(d.def);
      if (!kit) continue;
      const x = fpToWorld(d.fx);
      const z = fpToWorld(d.fz);
      const a = (-d.rot * 2 * Math.PI) / DECOR_ROTATIONS;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const y = groundY(ctx.mirror, x, z) + kit.top;
      for (const [lx, lz] of kit.places) {
        seats.push({ x: x + lx * c + lz * sn, z: z - lx * sn + lz * c, y, heading: Math.atan2(-sn, -c) });
      }
    }
  }

  /** The nearest free seat within reach of (x, z), claimed for `id`, or -1. */
  /** Whether a staged figure sat within `STAGED_SEAT` of (x, z) last frame. */
  function stagedSitAt(x: number, z: number): boolean {
    for (let k = 0; k < stagedSits.length; k += 2) {
      const dx = stagedSits[k]! - x;
      const dz = stagedSits[k + 1]! - z;
      if (dx * dx + dz * dz < STAGED_SEAT * STAGED_SEAT) return true;
    }
    return false;
  }

  function claimSeat(x: number, z: number, id: number): number {
    let best = -1;
    let bd = SEAT_NEAR * SEAT_NEAR;
    for (let i = 0; i < seats.length; i++) {
      if (seatOwner.has(i)) continue;
      const st = seats[i]!;
      if (stagedSitAt(st.x, st.z)) continue;
      const d = (st.x - x) * (st.x - x) + (st.z - z) * (st.z - z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) seatOwner.set(best, id);
    return best;
  }

  /** Last frame's residents by tile, for chats and waves. */
  function buildGrid(): void {
    for (const list of grid.values()) list.length = 0;
    sep.begin();
    if (carts) {
      const cs = carts.serial;
      for (const c of carts.tracks.values()) if (c.seen >= cs - 1) sep.addCart(c.x, c.z, c.heading);
    }
    for (const w of walkers?.room() ?? []) sep.addCart(w.x, w.z, w.heading);
    for (const [id, t] of tracks) {
      if (t.seen < serial - 1) continue;
      if (t.solid) sep.add(id, t.bx, t.bz, t.fixed);
      const key = Math.floor(t.x) * 4096 + Math.floor(t.z);
      let list = grid.get(key);
      if (!list) grid.set(key, (list = []));
      list.push(id);
    }
    sep.build();
  }

  /** Calls `visit` with each resident seen last frame within `r` tiles of (x, z), in no order; true stops. */
  function eachNear(
    x: number,
    z: number,
    r: number,
    visit: (id: number, t: Track, d2: number) => boolean,
  ): void {
    const r2 = r * r;
    for (let gx = Math.floor(x - r); gx <= Math.floor(x + r); gx++) {
      for (let gz = Math.floor(z - r); gz <= Math.floor(z + r); gz++) {
        for (const id of grid.get(gx * 4096 + gz) ?? []) {
          const t = tracks.get(id)!;
          const d2 = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
          if (d2 < r2 && visit(id, t, d2)) return;
        }
      }
    }
  }

  /** Family, partners and (by a stable hash) about a third of the neighbors know each other. */
  function knows(a: number, b: number, household: number): boolean {
    const other = looks.get(b)?.household ?? ctx?.mirror.residents.get(b)?.householdId ?? -1;
    if (household && other === household) return true;
    if (looks.get(a)?.partner === b) return true;
    return hash2(Math.min(a, b), Math.max(a, b), 41) < 0.33;
  }

  /** Whether a figure at (x, z) could be seen: in the picture or just out of it, and near enough to be drawn at all. */
  function inSight(x: number, z: number): boolean {
    sight.center.set(x, ctx ? groundY(ctx.mirror, x, z) + 0.15 : 0, z);
    return sight.center.distanceToSquared(camPos) < sightD2 && frustum.intersectsSphere(sight);
  }

  /** Whoever goes hand in hand goes at one pace, and so does a baby with its grown-up. */
  function findSteps(): void {
    steps.clear();
    if (!ctx) return;
    for (const r of ctx.mirror.residents.values()) if (r.partner) steps.set(r.id, Math.min(r.id, r.partner));
    for (const b of babies) {
      const carer = b.adults[0];
      if (carer) steps.set(b.id, steps.get(carer) ?? carer);
    }
  }

  function draw(dt: number): boolean {
    winter = (ctx?.env?.snow.value ?? 0) > 0.4;
    const today0 = weatherAtTick(ctx?.mirror.weather.value?.today, ctx?.mirror.tick.value ?? 0) ?? undefined;
    raining = today0 === 'rain' || today0 === 'storm';
    if (!ctx) return false;
    const mirror = ctx.mirror;
    const camera = ctx.camera as PerspectiveCamera;
    clock += dt;
    time.value = clock;
    nearTime.value = clock;
    // When the weather turns, folk standing about glance up at it, each in their own moment.
    if (today0 !== weatherSeen) {
      if (weatherSeen !== undefined && today0 !== undefined)
        for (const [id, t] of tracks) t.g.skyAt = clock + 0.5 + hash2(id, 47, 911) * 3.5;
      weatherSeen = today0;
    }
    const today = Math.floor((mirror.tick.value + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
    if (mirror.hamletRevision.value !== lookRevision || today !== babyDay) {
      lookRevision = mirror.hamletRevision.value;
      babyDay = today;
      // Whoever has left the valley and is still on the road out of it keeps the look they left with.
      for (const id of looks.keys()) {
        if (!mirror.residents.has(id) && pace.has(id)) continue;
        looks.delete(id);
        manners.delete(id);
      }
      findBabies(today);
      findSteps();
    }
    const ag = mirror.agents;
    if (ag.latest !== lastLatest) {
      lastLatest = ag.latest;
      const tick = mirror.tick.value;
      playback.push(ag.t, ag.latest, tick !== pushedTick);
      pushedTick = tick;
    }
    playback.advance(dt);
    serial++;
    if (seatsDirty) buildSeats();
    buildGrid();
    // Last frame's staged sitters are where an idle resident must not take a seat.
    [stagedSits, stagedSitsNext] = [stagedSitsNext, stagedSits];
    stagedSitsNext.length = 0;
    for (const s of walkers?.kept() ?? []) stagedSitsNext.push(s.x, s.z);
    const sample = playback.sample();

    for (const pl of pools.values()) pl.n = 0;
    for (const pl of bundles.values()) pl.n = 0;
    shadowCount = 0;
    breathCount = 0;
    tipCount = 0;
    visibleCount = 0;
    drawn.full = drawn.simple = drawn.dot = drawn.near = 0;
    bubbles?.begin(clock);

    camera.updateMatrixWorld();
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projView);
    camPos.setFromMatrixPosition(camera.matrixWorld);
    const fullD2 = detail * detail;
    const simpleD2 = fullD2 * 6.25;
    const dotD2 = fullD2 * 64;
    sightD2 = dotD2;
    freeD2 = simpleD2;
    wolves.begin(ctx);
    const smooth = 1 - Math.exp(-dt * 10);
    const pushK = pushEase(dt);

    // Where the sim has everybody (the newer frame around the playback time, moved back toward the older), and
    // from that where each of them has got to at a walk.
    walking.frame = sample?.b.data ?? ag.latest;
    walking.prev = sample?.a.data ?? ag.latest;
    walking.prevIndex = sample?.a.index;
    walking.alpha = sample?.alpha ?? 0;
    walking.dt = dt;
    walking.speed = mirror.clock.value.speed || 1;
    walking.hour = Math.floor(mirror.tick.value / TICKS_PER_HOUR);
    const folk = pace.step(walking);
    mirror.drawn = folk;

    carryBabies();
    // Residents staged in a scene the client draws (the festival's dance first, render/poses.ts):
    // the providers with anyone to pose this frame, asked in their order below.
    poseFrame.mirror = mirror;
    const town = ctx.env?.town;
    poseFrame.now = town ? town.now : performance.now() / 1000;
    poseFrame.beat = town ? town.beat : poseFrame.now;
    posing.length = 0;
    for (const pp of POSE_ORDER) if (pp.frame(poseFrame)) posing.push(pp);
    // Residents the sim has indoors that a provider draws outdoors join the frame (render/poses.ts).
    const L = posing.length > 0 ? withExtras(folk, mirror) : folk;

    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
      // Carts ride in the same frames; the carts layer draws them.
      if (L[o + 5] === AgentAnim.cart) continue;
      const id = L[o]!;
      // Whoever is out for a walk with a founder is drawn there, in step with them.
      if (walkers && id === walkers.companion) continue;
      const x = L[o + 1]!;
      const z = L[o + 2]!;
      const y = L[o + 3]!;
      const heading = L[o + 4]!;
      // Raiders and the Watch run (a quicker walk), the festival dances (a hop and a turn).
      const rawAnim = L[o + 5]!;
      const anim =
        rawAnim === AgentAnim.run ? AgentAnim.walk : rawAnim === AgentAnim.dance ? AgentAnim.hop : rawAnim;
      const running = rawAnim === AgentAnim.run;
      const dancing = rawAnim === AgentAnim.dance;
      const carry = L[o + 6]!;
      const flags = L[o + 7]!;
      const moving = pace.moving(id);
      let t = tracks.get(id);
      if (!t) {
        t = {
          x,
          z,
          heading,
          phase: 0,
          seen: serial,
          wx: x,
          wy: 0,
          wz: z,
          idle: false,
          wave: clock - WAVE_REST * hash2(id, 47, 977),
          face: heading,
          sit: 0,
          seat: -1,
          bx: x,
          bz: z,
          fixed: false,
          solid: true,
          sx: 0,
          sz: 0,
          stag: 0,
          met: 0,
          to: 0,
          reach: 0,
          fp: 0,
          ox: 0,
          oz: 0,
          ax: 0,
          az: 0,
          nx: 0,
          nz: 0,
          near: 0,
          posed: newPosed(),
          drawn: -9,
          hand: 0,
          grasp: 0,
          chat: newSay(),
          g: newGaitState(x, z, heading),
        };
        tracks.set(id, t);
      }
      const fresh = t.seen < serial - 1;
      const step = fresh ? 0 : Math.sqrt((x - t.x) * (x - t.x) + (z - t.z) * (z - t.z));
      t.x = x;
      t.z = z;
      t.seen = serial;
      if (step < 0.5) t.phase += (step / STRIDE) * Math.PI * 2;
      // The drawn figure follows its place on the way a little behind (at most a tenth of a tile, never
      // past it), so setting off and arriving are not a jump in speed. Everything below draws from
      // where the follow is; who is near whom still goes by the place itself (t.x, t.z).
      const g = t.g;
      followStep(g, x, z, dt, fresh);
      t.bx = x;
      t.bz = z;
      t.solid = true;
      t.heading = fresh ? heading : t.heading + angleDelta(t.heading, heading) * smooth;

      // Wolves at the forest's edge are wolves, never a resident species.
      if (flags & AgentFlags.wolf) {
        const wy = ctx ? groundY(ctx.mirror, x, z) : levelY(y);
        p.set(x, wy + 0.15, z);
        const d2 = p.distanceToSquared(camPos);
        if (d2 > simpleD2) continue;
        sphere.center.copy(p);
        if (!frustum.intersectsSphere(sphere)) continue;
        // On the dog's bones (wolves.ts), on its joints near and in two pieces further.
        const make = d2 < near * near ? 'near' : d2 < simpleD2 * 0.25 ? 'far' : 'distant';
        wolves.draw(id, x, wy, z, t.heading, step, dt, make);
        pushShadow(x, wy, z, 0.3);
        continue;
      }
      // A baby in a parent's sling is drawn there, not on its own.
      if (hiddenBabies.has(id)) {
        t.solid = false;
        continue;
      }
      const look = lookOf(id, flags);
      const manner = mannerOf(id, look, flags);
      const walkLike = anim === AgentAnim.walk || anim === AgentAnim.carry;
      const shown =
        walkLike && !moving ? (anim === AgentAnim.carry ? AgentAnim.carry : AgentAnim.idle) : anim;
      let h = t.heading;
      // A lane by id and a little hang back, eased in over the first tile walked, then pushed
      // clear of whoever is close (separation.ts); couples, sitters and chats are placed below.
      // The hang back is walked off after a stop over a time by its length (a long one in
      // longer), so the last steps slow down instead of speeding up.
      if (moving) t.stag = Math.min(1, t.stag + (fresh ? 0 : step));
      else t.stag = Math.max(0, t.stag - dt / (STAGGER_OUT * (0.6 + look.stagger / STAGGER_MAX)));
      const back = look.stagger * ease(t.stag);
      const baseX = g.x + Math.cos(h) * look.lane - Math.sin(h) * back;
      const baseZ = g.z - Math.sin(h) * look.lane - Math.cos(h) * back;
      sep.pushFor(id, baseX, baseZ, h, moving, t.fixed);
      t.bx = baseX;
      t.bz = baseZ;
      t.sx += (sep.px - t.sx) * pushK;
      t.sz += (sep.pz - t.sz) * pushK;
      let wx = baseX + t.sx;
      let wz = baseZ + t.sz;
      // Partners near each other walk side by side, facing the same way, hand in hand.
      let hold: 0 | 1 | 2 = 0;
      const partner = look.partner;
      const pt = partner ? tracks.get(partner) : undefined;
      if (partner && pt && pt.seen >= serial - 1) {
        const dx = pt.x - x;
        const dz = pt.z - z;
        if (dx * dx + dz * dz < COUPLE_NEAR * COUPLE_NEAR && Math.abs(angleDelta(h, pt.heading)) < 1.2) {
          const side = id < partner ? 1 : -1;
          h = h + angleDelta(h, pt.heading) * 0.5;
          // Between where the two are drawn (their follows), so the pair eases off and stops as one.
          const mx = (g.x + pt.g.x) / 2;
          const mz = (g.z + pt.g.z) / 2;
          wx = mx + Math.cos(h) * side * COUPLE_GAP;
          wz = mz - Math.sin(h) * side * COUPLE_GAP;
          // The hand toward the partner: the figure's -x arm when the partner is on that side.
          if (walkLike || shown === AgentAnim.idle) hold = side > 0 ? 2 : 1;
        }
      }
      // They have a partner's hand once they have come up beside them.
      if (stepAside(t, wx - g.x, wz - g.z, dt * walking.speed, fresh) > HAND_REACH) hold = 0;
      wx = g.x + t.ax;
      wz = g.z + t.az;
      // Benches, chats and waves.
      const sleepy = (flags & AgentFlags.sleepy) !== 0;
      const idle = shown === AgentAnim.idle;
      let motion: number = shown;
      let face: number | null = null;
      let talks = false;
      if (t.seat >= 0 && seatOwner.get(t.seat) !== id) {
        t.seat = -1;
        t.sit = 0;
      }
      // A staged sitter has come to this seat: get up and leave it to them.
      const mine = t.seat >= 0 ? seats[t.seat] : undefined;
      if (mine && stagedSitAt(mine.x, mine.z)) {
        seatOwner.delete(t.seat);
        t.seat = -1;
        t.sit = 0;
      }
      // A seat is taken once the walk has come to rest (the last step lands first).
      if (idle && !look.baby && !sleepy && hold === 0 && g.amp <= 0) {
        if (t.seat < 0 && (serial + id) % 6 === 0) t.seat = claimSeat(x, z, id);
      }
      const sitting = t.seat >= 0 && idle;
      // To the place before it on foot, and down from there; and back to their own from it.
      const goes = sitting ? seats[t.seat] : undefined;
      if (goes) {
        t.nx = goes.x + Math.sin(goes.heading) * SEAT_FRONT;
        t.nz = goes.z + Math.cos(goes.heading) * SEAT_FRONT;
      }
      if (goes || t.near > 0) {
        const far = Math.max(SEAT_FRONT, Math.hypot(t.nx - wx, t.nz - wz));
        const by = (dt * walking.speed * SCENE_PACE) / far;
        if (goes) t.near = serial < STARTING ? 1 : Math.min(1, t.near + by);
        else if (t.sit <= 0) t.near = Math.max(0, t.near - by);
      }
      if (t.near > 0) {
        const k = ease(t.near);
        const [dx, dz] = [t.nx - wx, t.nz - wz];
        wx += dx * k;
        wz += dz * k;
        // They face the way they go, and turn their back to the seat as they come to it.
        if (goes) h = k < 0.75 && dx * dx + dz * dz > 0.02 ? Math.atan2(dx, dz) : goes.heading;
      }
      t.sit = Math.min(1, Math.max(0, t.sit + (sitting && t.near >= 1 ? dt * 1.8 : -dt * 6)));
      if (t.seat >= 0 && t.sit <= 0 && !sitting) {
        seatOwner.delete(t.seat);
        t.seat = -1;
      }
      const seat = t.seat >= 0 ? seats[t.seat] : undefined;
      const sb = seat ? ease(t.sit) : 0;
      if (seat && sb > 0) {
        wx += (seat.x - wx) * sb;
        wz += (seat.z - wz) * sb;
        h += angleDelta(h, seat.heading) * sb;
        // (They sit down as they get there: the rig bends them by how far into it they are.)
        motion = MOTION.sit;
      } else if (idle && hold === 0 && !sleepy && t.near <= 0) {
        // A chat with the nearest idle neighbor: they face each other and take turns.
        let other = 0;
        let ot: Track | null = null;
        let od = Infinity;
        eachNear(x, z, CHAT_NEAR, (oid, o, d2) => {
          if (oid !== id && o.idle && o.sit <= 0 && d2 < od) {
            od = d2;
            other = oid;
            ot = o;
          }
          return false;
        });
        if (ot) {
          const o = ot as Track;
          face = Math.atan2(o.x - x, o.z - z);
          // They look at each other, one has the word and the other listens (render/chat.ts), and a hand that is
          // full or in a pocket says nothing.
          sayAt(id, other, clock, handBusy(manner.held) || mannerHand(g.manner), say);
          talks = true;
        }
      }

      // A wave to someone they know, once in a while, walking or standing.
      const canWave = (shown === AgentAnim.walk || idle) && hold === 0 && motion !== MOTION.sit;
      if (canWave && t.wave + WAVE_REST <= clock && (serial + id) % 8 === 0) {
        eachNear(x, z, WAVE_NEAR, (oid, o, d2) => {
          if (oid === id || d2 < 0.36 || o.wave + WAVE_REST > clock || !knows(id, oid, look.household))
            return false;
          const key = id < oid ? `${id}:${oid}` : `${oid}:${id}`;
          if ((waved.get(key) ?? 0) > clock) return false;
          waved.set(key, clock + WAVE_AGAIN);
          t.wave = clock + WAVE_SECONDS;
          o.wave = clock + WAVE_SECONDS + 0.2;
          return true;
        });
      }
      // The two of you come by of an evening: whoever knows you raises a hand, and turns to do it.
      if (walkers && canWave && (serial + id) % 6 === 0) {
        const to = walkers.greeting(id, x, z);
        if (to !== null) {
          t.wave = clock + WAVE_SECONDS;
          t.met = clock + GREET_SECONDS;
          t.to = to;
        }
      }
      if (idle && t.met > clock) face = t.to;
      // The wave itself is chosen with the gait below (from the elbow, walking or standing).
      const waving = canWave && t.wave > clock;
      // The motion's phase (radians in its cycle) and kind (a trade's work motion, or for the band the
      // instrument: 0 fiddle, 1 accordion, 2 drum), and a hop off the ground (tiles). A resident at a
      // live festival's site takes the pose `festivalPose` gives below, which sets all three.
      let motionPhase = t.phase;
      let motionKind: number = shown === AgentAnim.work ? look.work : 0;
      // An old-timer on a bench reads the paper or smokes a pipe (the rig's seated kinds 1 and 2).
      if (motion === MOTION.sit) motionKind = look.benchHabit;
      let liftY = 0;
      t.idle = idle && t.sit <= 0 && t.near <= 0;
      if (face !== null) {
        t.face += angleDelta(t.face, face) * smooth * 0.5;
        h = t.face;
      } else t.face = h;

      // One call site for every staged scene (render/poses.ts): the first provider's pose (the
      // festival's ring, a clap at the edge, the band; later a doing by the hour or a moment), eased
      // in so nobody jumps; the pose drives the rig P4F built (its motion, phase, kind and lift).
      let staged: StagedPose | null = null;
      // (Whoever is still on the way to where the sim has them has a scene to come to, and is not in it yet.)
      if (posing.length > 0 && !look.baby && pace.there(id))
        staged = stagedPose(posing, id, wx, wz, poseFrame);
      const toPlace = staged ? Math.hypot(staged.x - wx, staged.z - wz) : 0;
      // A place in the scene further off than a step is walked to; at the very start of things they are in it.
      if (!staged) t.fp = Math.max(0, t.fp - dt * 3);
      else if (serial < STARTING) t.fp = 1;
      else if (toPlace > SCENE_FAR) t.fp = Math.min(1, t.fp + dt * 1.5);
      else t.fp = Math.min(1, t.fp + dt * Math.min(1.5, SCENE_PACE / Math.max(toPlace, 1e-3)));
      let walkingOut = false;
      if (staged && t.fp > 0) {
        const k = ease(t.fp);
        const [fromX, fromZ] = [wx, wz];
        wx += (staged.x - wx) * k;
        wz += (staged.z - wz) * k;
        t.ox = wx - fromX;
        t.oz = wz - fromZ;
        const walkingIn = toPlace * (1 - k) > SCENE_STEP && toPlace <= SCENE_FAR;
        if (walkingIn) {
          t.face += angleDelta(t.face, Math.atan2(staged.x - wx, staged.z - wz)) * smooth;
          h = t.face;
        } else {
          h += angleDelta(h, staged.heading) * k;
          t.face = h;
        }
        motion = staged.motion;
        motionPhase = staged.phase;
        // A staged sitter of the round reads or smokes by their habit, as on their own bench; a
        // guest (`noHabit`) does what their scene says.
        const habit = staged.motion === MOTION.sit && !staged.noHabit && !staged.prop;
        motionKind = staged.kind ?? (habit ? look.benchHabit : 0);
        // A greeting is a hand to the hat's brim; a bare head nods instead.
        if (staged.motion === MOTION.wave && motionKind >= 4 && !manner.hat)
          motionKind = (motionKind % 4) + 4 * GREET.nod;
        liftY = (staged.lift ?? 0) * k;
        // Hands busy with a scene's work let go of a partner's (two of a yard's hands are
        // often a couple, side by side and facing the same way).
        if (staged.motion !== AgentAnim.walk && staged.motion !== MOTION.wave) hold = 0;
        if (staged.motion === MOTION.sit) stagedSitsNext.push(staged.x, staged.z);
        // A staged figure is not on a bench (a doorstep doing near one must not take its seat).
        if (t.seat >= 0 && staged.motion !== MOTION.sit) {
          if (seatOwner.get(t.seat) === id) seatOwner.delete(t.seat);
          t.seat = -1;
          t.sit = 0;
        }
        if (walkingIn) {
          motion = AgentAnim.walk;
          motionKind = 0;
          liftY = 0;
          onTheWayIn.x = staged.x;
          onTheWayIn.z = staged.z;
          onTheWayIn.heading = h;
          if (staged.wear) onTheWayIn.wear = staged.wear;
          else delete onTheWayIn.wear;
          if (staged.wearTint === undefined) delete onTheWayIn.wearTint;
          else onTheWayIn.wearTint = staged.wearTint;
          staged = onTheWayIn;
        }
      } else {
        staged = null;
        // The scene is over: back to their own place on foot, from wherever it had them.
        const off = Math.hypot(t.ox, t.oz);
        if (off > 0) {
          const left = fresh || off > SCENE_FAR ? 0 : Math.max(0, off - SCENE_PACE * dt) / off;
          t.ox *= left;
          t.oz *= left;
          wx += t.ox;
          wz += t.oz;
          walkingOut = left > 0;
          if (walkingOut && off > SCENE_STEP / 2 && !moving) {
            t.face += angleDelta(t.face, Math.atan2(-t.ox, -t.oz)) * smooth;
            h = t.face;
          }
        }
      }

      // What they say, or how they listen: in a chat with a neighbor, or in a scene that has them talk (with nobody it
      // names they talk on by themselves; a scene's pair says who has the word).
      if (staged) {
        talks =
          staged.motion === MOTION.talk || (staged.motion === AgentAnim.idle && staged.through !== undefined);
        if (staged.motion === MOTION.talk && staged.kind === undefined) sayAlone(id, clock, 0, say);
        else if (talks) {
          say.speaks = staged.motion === MOTION.talk;
          say.gesture = say.speaks ? (staged.kind ?? 0) : 0;
          say.u = say.speaks ? (staged.through ?? 0) : 0;
          say.heed = say.speaks ? 0 : (staged.through ?? 0);
        }
      }
      chatStep(t.chat, talks ? say : null, dt);
      if (!staged && idle && t.chat.speaks && motion !== MOTION.sit) motion = MOTION.talk;

      // Stand on the drawn ground (smooth slopes, C3D-1), not the tile's level.
      const wy = ctx ? groundY(ctx.mirror, wx, wz) : levelY(y);
      t.wx = wx;
      t.wy = wy;
      t.wz = wz;
      // Couples and sitters are fixed obstacles for next frame's pushes, where they are drawn.
      // The hand goes out to a partner and comes back by degrees, and from one side to the other by way of neither.
      if (hold !== 0 && t.grasp === 0) t.hand = hold;
      t.grasp = fresh
        ? hold === 0
          ? 0
          : 1
        : Math.min(1, Math.max(0, t.grasp + (hold !== 0 && t.hand === hold ? dt : -dt) / GRASP));
      t.fixed = hold > 0 || sb > 0 || staged !== null;
      if (t.fixed) {
        t.bx = wx;
        t.bz = wz;
      }

      p.set(wx, wy + 0.15, wz);
      const d2 = p.distanceToSquared(camPos);

      // The gait (render/gait.ts), asked for every figure, seen or not, so a walk is in step
      // when it comes into view. A free figure (walking or standing: not staged, seated, skating,
      // hopping or at work) is the gait's to move: its walk eases in and out with the speed it is
      // drawn at, its steps are counted from the ground it covers (so a foot on the ground stays
      // put), it faces the way it travels with its head leading a turn, and standing it shifts its
      // weight and does the small things people do. A walk the sim has just ended (to work, to hop)
      // is finished first, so the last step lands. A staged walk is led: the provider's place and
      // facing, the gait's steps.
      const unhappy = (flags & (AgentFlags.unhappy | AgentFlags.slow)) !== 0;
      const skating = (flags & AgentFlags.skating) !== 0;
      const tiny = look.baby ? 0.62 : 1;
      const kx = look.scale[0] * FIGURE_SCALE * tiny;
      const ky = look.scale[1] * FIGURE_SCALE * tiny;
      const kz = look.scale[2] * FIGURE_SCALE * tiny;
      // (Whoever greets somebody in passing walks on as they do it.)
      const greets = staged !== null && staged.motion === MOTION.wave;
      const stagedWalk = greets || (staged !== null && staged.motion === AgentAnim.walk);
      // (A scene's stander or talker stands like anyone; and whoever has walked up to a scene comes to a stop like
      // anyone before they sit down in it or set to.)
      const stands =
        staged !== null &&
        !stagedWalk &&
        (staged.motion === AgentAnim.idle ||
          staged.motion === MOTION.talk ||
          (t.posed.key < 0 && g.amp > 0 && !fresh));
      const free =
        stands ||
        (staged === null &&
          sb === 0 &&
          !skating &&
          (anim === AgentAnim.idle || walkLike || (g.amp > 0 && !moving)));
      const carrying = anim === AgentAnim.carry;
      // An umbrella in the rain takes the right hand (drawn below, when the motion allows).
      const brolly = look.umbrella !== null && hold === 0 && staged === null;
      gin.id = id;
      gin.x = wx;
      gin.z = wz;
      gin.fresh = fresh;
      gin.simMoving = moving || stagedWalk || walkingOut || (sitting && t.near < 1);
      gin.free = free;
      gin.led = stagedWalk;
      gin.heading = h;
      gin.lookHeading = L[o + 4]!;
      gin.scaleY = ky;
      gin.scaleZ = kz;
      gin.traits = manner.traits;
      gin.unhappy = unhappy;
      gin.sleepy = sleepy;
      gin.carrying = carrying && free && !stands;
      gin.running = running;
      gin.clock = clock;
      gin.waveU = waving && !brolly && staged === null ? 1 - (t.wave - clock) / WAVE_SECONDS : -1;
      if (greets) gin.greets = Math.max(GREET.hat, Math.floor(motionKind / 4));
      else delete gin.greets;
      // Both hands their own: only then are they behind the back, in the pockets, folded.
      gin.hands =
        free &&
        hold === 0 &&
        !brolly &&
        (!carrying || stands) &&
        !staged?.prop &&
        manner.held === WALK_HELD.none &&
        !slingers.has(id) &&
        !(flags & AgentFlags.lamplighter);
      if (talks) gin.talk = t.chat.speaks ? 'speaks' : 'listens';
      else delete gin.talk;
      gin.act = null;
      gin.neighborAct = -1e9;
      if (free && idle && staged === null && d2 < simpleD2) {
        // What its hands and head may do while it stands: nothing of its own in a chat (it may still
        // wave to a friend or look up at the weather), and only a look about with full hands.
        actOptions.hands =
          hold === 0 &&
          !brolly &&
          manner.held === WALK_HELD.none &&
          !slingers.has(id) &&
          !(flags & AgentFlags.lamplighter);
        actOptions.hat = manner.hat;
        actOptions.fidget = manner.traits.fidget;
        actOptions.dull = sleepy || unhappy;
        actOptions.busy = face !== null;
        gin.act = actOptions;
        // Two neighbors never move together: when anyone in sight last began an act.
        if (g.still > ACT_AFTER - 0.5) {
          let last = -1e9;
          eachNear(x, z, ACT_NEAR, (oid, o) => {
            if (oid !== id && o.g.actFrom > last) last = o.g.actFrom;
            return false;
          });
          gin.neighborAct = last;
        }
      }
      gaitStep(g, gin, dt, gf);

      if (d2 > dotD2) continue;
      // Somebody walking by with their umbrella in the lens of a set piece is not there for the moment.
      if (d2 < LENS2 && staged === null && stage.scene !== null) continue;
      sphere.center.copy(p);
      if (!frustum.intersectsSphere(sphere)) continue;
      const level = residentLevel(d2, near, detail);
      const isNear = level === 'near';
      const close = isNear || level === 'full';
      // Further off, a little breadth and a little more head (render/presence.ts).
      presenceAt(Math.sqrt(d2), near, presence);

      // P9E0: `gait` is the one value every mesh of the figure is pushed with. The gait's own
      // (its posture and its head's turn ride along in every motion).
      const gait: Readonly<Gait> = gf.gait;
      // Body motion: the ride on the standing leg and the squash, lean, roll, hops, breathing.
      const seed = look.seed;
      let bob = 0;
      let sy: number;
      let sxz = 1;
      let lean: number;
      let roll: number;
      let yaw = gf.yaw;
      // A motion that is not the gait's (a dance, a clap, an instrument, the sim's hop and the festival's dance that turns
      // about, work, a seat, a staged pose) is gone into and come out of by way of an ordinary stand.
      const own = free || stagedWalk || skating;
      const pose = t.posed;
      const there = poseStep(
        pose,
        own ? -1 : motion * 64 + motionKind,
        dt,
        fresh || serial < STARTING || t.drawn < serial - 1,
      );
      t.drawn = serial;
      if (there && !own) {
        pose.motion = motion;
        pose.kind = motionKind;
        pose.phase = motionPhase;
        pose.hop = shown === AgentAnim.hop ? (dancing ? 2 : 1) : 0;
        // (A scene says how high a grown-up's origin rides on a seat: somebody smaller comes less far down to it.)
        pose.lift = liftY + (staged && motion === MOTION.sit ? SIT_DROP * (FIGURE_SCALE - ky) : 0);
        pose.lean = staged?.lean;
        if (motion === MOTION.sit) {
          // Down onto a bench of their own by how near they are to it. On a seat too low to hang the shins from (a
          // blanket on the grass) the legs lie on the ground. How they sit is theirs, by who they are and what they
          // wear, and now and then some other way.
          if (!staged) pose.level = sb;
          const top = staged ? (staged.lift ?? 0) + SIT_DROP * FIGURE_SCALE : seat ? seat.y - wy : 1;
          if (top < SEAT_LOW) pose.kind += SIT_GROUND;
          pose.phase = seatedAs(id, manner.stage, look.person, top < SEAT_LOW, Math.round(wx * 7 + wz * 13));
        } else if (motion === MOTION.waveStill) pose.phase = g.stood === 0 ? 1 : g.stood;
        // A paper held standing (a crier, a judge) is held as the seated reader holds it.
        else if (motion === MOTION.hold && staged?.prop === 'paper') pose.kind = HOLD_PAPER;
      }
      if (pose.key >= 0) {
        motion = pose.motion;
        motionKind = pose.kind;
        motionPhase = pose.phase;
        poseBody(motion, motionKind, motionPhase, clock, seed, pose.hop, sleepy, unhappy, body);
        const into = motion === MOTION.sit && sb > 0 ? sb : intoPose(pose);
        // The stand beside it is on one leg, as they stood (`Gait.from`).
        const leg = g.stood === 0 ? 1 : g.stood;
        gf.gait.damp = 1 - into;
        gf.gait.from = into < 1 ? leg : 0;
        // (Seated or asleep it is the pose that has the body down there; anyone else stands on whatever they stand on.)
        if (motion === MOTION.sit || motion === MOTION.sleep) liftY = pose.lift * into;
        bob = body.y * into;
        sy = 1 + (body.sy - 1) * into;
        sxz = 1 + (body.sxz - 1) * into;
        // A staged pose's own lean wins (at the fireworks the dancers and clappers look up).
        lean = gf.lean + ((pose.lean ?? body.lean) - gf.lean) * into;
        roll = leg * STAND_HIP.tilt * (motion === MOTION.waveStill ? 1 : 1 - into) + body.roll * into;
        // (By the short way round, for one that has been turning about for a while.)
        yaw = gf.yaw + angleDelta(0, body.turn) * into;
        // A ring's raised hands say so in the damp's place.
        if (motion === MOTION.dance && motionKind === DANCE.ring) {
          gf.gait.damp = staged?.raise ?? 0;
          gf.gait.from = 0;
        }
        if (sb > 0) lean += (-0.06 - lean) * sb;
      } else if (free || stagedWalk) {
        bob = gf.y;
        sy = gf.sy;
        sxz = gf.sxz;
        lean = gf.lean;
        roll = gf.roll;
        yaw = gf.yaw;
        // What the rig is told (gait.ts `gaitMotion`): walking, the gait's phase and which hands are
        // full (the rig keeps those arms still); a carrier standing keeps both feet down, the bundle
        // at the chest; else standing at ease, the phase the weight on the legs and the kind the
        // small act in hand (a talker keeps its own motion and stands on the same legs).
        gaitMotion(
          gf,
          motion === MOTION.talk,
          stagedWalk
            ? heldHand(staged?.prop ?? '')
            : manner.held | (flags & AgentFlags.lamplighter ? WALK_HELD.left : 0),
          rigMotion,
        );
        // Talking or listening is in the hands and the head: the body stands.
        if (!gf.walking && rigMotion.motion !== AgentAnim.carry) sayMotion(t.chat, rigMotion, gf.gait);
        motion = rigMotion.motion;
        motionPhase = rigMotion.phase;
        motionKind = rigMotion.kind;
      } else {
        // Skaters glide: no steps, a lean into each long stroke, swaying side to side.
        const stroke = Math.sin(clock * 1.7 + seed);
        sy = 1;
        lean = 0.16;
        roll = stroke * 0.16;
        yaw += stroke * 0.22;
        motion = AgentAnim.idle;
      }
      if (pose.key < 0 && staged) {
        if (staged.motion === MOTION.sit || staged.motion === MOTION.sleep) liftY = 0;
        else if (staged.lean !== undefined) lean = staged.lean;
      }
      e.set(lean, yaw, roll);
      q.setFromEuler(e);
      // Seated, the body rests on the bench instead of standing on the ground.
      const seatLift = seat && sb > 0 && !staged ? (seat.y - SIT_DROP * ky - wy) * sb : 0;
      p.set(wx, wy + bob + liftY + seatLift, wz);
      s.set(kx * sxz * presence.breadth, ky * sy, kz * sxz * presence.breadth);
      m.compose(p, q, s);
      // The work's piece on the ground (the sawhorse) stands where the figure stands, at its
      // facing and scale, without the bow or the bob: one instanced draw for all of them.
      if (staged?.ground && level !== 'dot') {
        groundQ.setFromAxisAngle(UP, yaw);
        groundAt.set(wx, wy + liftY, wz);
        groundM.compose(groundAt, groundQ, groundScale.set(kx, ky, kz));
        propPool(staged.ground).push(groundM, WHITE, WHITE, WHITE, 0, 0, 0);
      }

      if (level === 'dot') {
        // A small constant dot, never grown with distance (it only gets smaller on screen).
        dots ??= pool('dot', () => bodyGeometry('dot'));
        dots.pushTints(m, look.cloth, look.skinTint, look.farPair, 0, 0, 0);
        drawn.dot++;
        continue;
      }
      // The head's frame on this body (its own scale about the neck), and the hat's on that.
      // With presence the head grows by `presence.head` all round (the body's breadth
      // already widens it by `presence.breadth`), about the neck as its own scale is; the packed scale
      // the spine reads is the one drawn (unpacked again, so the two agree to the bit).
      let headAt = look.headAt;
      let hatAt = look.hatAt;
      let headPack = look.headPack;
      if (presence.head > 1) {
        const hs = look.headScale;
        const across = presence.head / presence.breadth;
        headPack = packScale([hs[0] * across, hs[1] * presence.head, hs[2] * across]);
        const u = unpackScale(headPack);
        presentHead.headScale[0] = u[0];
        presentHead.headScale[1] = u[1];
        presentHead.headScale[2] = u[2];
        presentHead.hatScale = look.hatScale;
        headAt = headMatrix(presentHead, presentHeadAt);
        hatAt = hatMatrix(presentHead, presentHatAt);
      }
      headM.multiplyMatrices(m, headAt);
      if (close) hatM.multiplyMatrices(m, hatAt);
      // Under an umbrella in the rain (the right hand up), unless the hands are busy. By somebody out on the
      // evening walk it is let down as they come close, or it would be all they saw.
      const lens = look.umbrella === null ? null : (walkers?.lens() ?? null);
      const unfolded = lens
        ? MathUtils.clamp((Math.hypot(lens.x - x, lens.z - z) - FOLDS[1]) / (FOLDS[0] - FOLDS[1]), 0, 1)
        : 1;
      const umbrellaUp =
        look.umbrella !== null &&
        unfolded > 0 &&
        hold === 0 &&
        !staged &&
        (motion === AgentAnim.idle ||
          motion === AgentAnim.walk ||
          motion === MOTION.talk ||
          motion === MOTION.stand);
      // The work motion or the instrument rides in the hold value (see the resident shader).
      // A caroler's lantern rides a pole in the same raised hand.
      const held =
        (umbrellaUp || staged?.prop === 'lantern'
          ? HOLD_UP
          : t.hand !== 0 && t.grasp > 0
            ? partnerHand(t.hand, t.grasp)
            : 0) +
        4 * motionKind;
      // What the figure holds: its staged scene's prop, or on a bench the paper or a pipe (P9J:
      // never for a staged pose that says `noHabit`, a picnic's or a tea party's guest).
      const prop: PropKind | null =
        staged?.prop ??
        (motion === MOTION.sit && look.benchHabit && !staged?.noHabit
          ? look.benchHabit === 1
            ? 'paper'
            : 'pipe'
          : null);
      if (close) {
        if (isNear) drawn.near++;
        else drawn.full++;
        // A person is a body and a head: the body in its shirt's color with its skin and its
        // legs' cloth, the head (by its hair) on the neck with its skin and hair.
        (isNear ? (look.near ??= pool('body:near', () => bodyGeometry('near'))) : look.full).pushTints(
          m,
          look.cloth,
          look.bodySkin,
          look.bodyLegs,
          motion,
          motionPhase,
          seed,
          held,
          gait,
          look.shapePack,
        );
        (isNear
          ? (look.nearHead ??= pool(`head:near:${look.hairStyle}`, () =>
              headGeometry(look.hairStyle, 'near'),
            ))
          : look.head
        ).pushTints(
          headM,
          look.headColor,
          look.skinTint,
          look.hairTint,
          motion,
          motionPhase,
          seed,
          held,
          gait,
          headPack,
        );
        // Clothes take the same motion: hats turn with the head, sleeves and trousers with the limbs.
        // A scene's head piece comes on in place of their hat, its scarf in place of theirs.
        for (let k = 0; k < look.extras.length; k++) {
          const x = look.extras[k]!;
          if (staged?.wear && replaced(staged.wear, x.kind)) continue;
          (isNear
            ? (look.nearExtras[k] ??= pool(`extra:near:${x.kind}`, () => extraGeometry(x.kind, 'near')))
            : look.extraPools[k]!
          ).pushTints(
            x.head ? hatM : m,
            x.color,
            look.skinTint,
            look.hairTint,
            motion,
            motionPhase,
            seed,
            held,
            gait,
            x.head ? headPack : look.shapePack,
            x.head ? look.hatPack : 0,
          );
        }
        // The baby in the sling takes after whoever carries it.
        if (slingers.has(id))
          (isNear
            ? pool('extra:near:sling', () => extraGeometry('sling', 'near'))
            : pool('extra:sling', () => extraGeometry('sling'))
          ).pushTints(
            m,
            look.sling,
            look.skinTint,
            look.hairTint,
            motion,
            motionPhase,
            seed,
            held,
            gait,
            look.shapePack,
          );
        if (prop) pushProp(prop, m, motion, motionPhase, seed, held, ky, isNear, gait);
      } else {
        drawn.simple++;
        // The far figure is one mesh, its hair and its legs' cloth in one tint.
        look.simple.pushTints(
          m,
          look.cloth,
          look.skinTint,
          look.farPair,
          motion,
          motionPhase,
          seed,
          held,
          gait,
          look.shapePack,
        );
        for (const [k, pl] of look.simpleExtras) {
          const x = look.extras[k]!;
          if (staged?.wear && replaced(staged.wear, x.kind)) continue;
          pl.pushTints(
            x.head ? headM : m,
            x.color,
            look.skinTint,
            look.hairTint,
            motion,
            motionPhase,
            seed,
            held,
            gait,
            x.head ? headPack : look.shapePack,
          );
        }
      }
      // What a staged scene dresses them in (a wedding's crown and bouquet), near and far.
      if (staged?.wear) {
        const tint = staged.wearTint === undefined ? WHITE : wearColor.setHex(staged.wearTint);
        for (const w of staged.wear) {
          const key = isNear ? `extra:near:${w}` : level === 'full' ? `extra:${w}` : `extra:simple:${w}`;
          const rides = ridesHead(w);
          pool(key, () => extraGeometry(w, level)).pushTints(
            rides ? (close ? hatM : headM) : m,
            tint,
            look.skinTint,
            look.hairTint,
            motion,
            motionPhase,
            seed,
            held,
            gait,
            rides ? headPack : look.shapePack,
            rides && close ? look.hatPack : 0,
          );
        }
      }
      if (umbrellaUp)
        propPool('umbrella', isNear).push(
          unfolded < 1 ? letDown(m, unfolded) : m,
          look.umbrella!,
          WHITE,
          WHITE,
          motion,
          motionPhase,
          seed,
          held,
          gait,
        );
      // The lamplighter carries his pole near and far, so his light reads from the default view.
      if (flags & AgentFlags.lamplighter) pushPole(m, t, rawAnim === AgentAnim.lightLamp, dt, ky);
      if (carry > 0) {
        // The bundle rests on the hands of the carry pose, against the chest (@qoti/art CARRY_AT).
        local
          .makeScale(CARRY_SCALE, CARRY_SCALE, CARRY_SCALE)
          .setPosition(CARRY_AT[0], CARRY_AT[1], CARRY_AT[2]);
        local.premultiply(m);
        bundlePool(carry - 1).push(local, zero, WHITE, WHITE, 0, 0, 0);
      }
      pushShadow(wx, wy, wz, (close ? 0.24 : 0.21) * kx);
      // The breath leaves the mouth, which is the head's (a child's sits higher on its body).
      if (close && (winter || flags & AgentFlags.cold) && !look.baby) pushBreath(headM, seed, ky);
      pushVisible(id, wx, wy + 0.15 * ky, wz, kx);
      if (bubbles && bubblesOn) {
        const icon =
          flags & AgentFlags.wish
            ? 0
            : flags & AgentFlags.unhappy
              ? 1
              : flags & AgentFlags.sleepy
                ? 2
                : flags & AgentFlags.happy
                  ? 3
                  : -1;
        if (icon >= 0) bubbles.push(wx, wy + 0.36 * ky + bob, wz, icon, seed);
      }
    }

    if (posing.length > 0) drawFreeProps();
    for (const pl of pools.values()) pl.finish();
    for (const pl of bundles.values()) pl.finish();
    wolves.finish();
    if (breath) {
      breath.count = breathCount;
      breath.instanceMatrix.needsUpdate = true;
    }
    if (tips) {
      tips.count = tipCount;
      tips.visible = tipCount > 0;
      tips.instanceMatrix.needsUpdate = true;
    }
    if (shadows) {
      shadows.count = shadowCount;
      shadows.instanceMatrix.clearUpdateRanges();
      shadows.instanceMatrix.addUpdateRange(0, shadowCount * 16);
      shadows.instanceMatrix.needsUpdate = true;
    }
    bubbles?.end();
    // Forget residents that went indoors a while ago.
    if (serial % 120 === 0) {
      for (const [id, t] of tracks) {
        if (t.seen >= serial - 600) continue;
        if (t.seat >= 0 && seatOwner.get(t.seat) === id) seatOwner.delete(t.seat);
        tracks.delete(id);
      }
      // A seat whose sitter went indoors is free again.
      for (const [i, owner] of seatOwner)
        if ((tracks.get(owner)?.seen ?? 0) < serial - 30) seatOwner.delete(i);
      for (const [key, until] of waved) if (until < clock) waved.delete(key);
    }
    return L.length > 0 || visibleCount > 0;
  }

  return {
    id: 'agents',
    motion: 'moving',
    town: true,
    drawn,
    // A lamplighter's light after dark passes the bloom's threshold, so it keeps its halo at rest.
    glowing: () => tipCount > 0 && (ctx?.env?.night.value ?? 0) > 0.3,
    init(c) {
      ctx = c;
      if (c.env) {
        bindResidentMaterial(material, kitUniforms(c.env), kitLamp(c.env));
        bindResidentMaterial(nearMaterial, kitUniforms(c.env), kitLamp(c.env));
      }
      // Canvas textures need the DOM, so they are made here rather than in the factory.
      shadowTex = shadowTexture();
      shadowMaterial.alphaMap = shadowTex;
      bubbles = new IconSprites(c.scene, iconAtlas(BUBBLE_ICONS), BUBBLE_ICONS.length, 0.32);
      // Warm the pools so the first resident does not stall a frame on shader compiles.
      pool('body:full', () => bodyGeometry('full'));
      for (const style of HAIR_STYLES) pool(`head:${style}`, () => headGeometry(style));
      for (const kind of EXTRA_KINDS) pool(`extra:${kind}`, () => extraGeometry(kind));
    },
    update(change) {
      if (change.residents || change.buildings) lookRevision = -1;
      if (change.decor || change.full) seatsDirty = true;
    },
    frame(dt) {
      return draw(dt);
    },
    setDetail(distance) {
      detail = distance;
      ctx?.invalidate();
    },
    setNear(distance) {
      near = distance;
      // The small details are all there at two thirds of the distance and gone at its edge.
      nearRange.value.set(distance * 0.65, Math.max(distance, 0.001));
      ctx?.invalidate();
    },
    setBubbles(on) {
      bubblesOn = on;
      ctx?.invalidate();
    },
    pick(origin, dir) {
      let best: number | null = null;
      let bestT = Infinity;
      for (let i = 0; i < visibleCount; i++) {
        const o = i * 5;
        const vx = visible[o + 1]! - origin.x;
        const vy = visible[o + 2]! - origin.y;
        const vz = visible[o + 3]! - origin.z;
        const tt = vx * dir.x + vy * dir.y + vz * dir.z;
        if (tt <= 0) continue;
        const dx = vx - dir.x * tt;
        const dy = vy - dir.y * tt;
        const dz = vz - dir.z * tt;
        const r = 0.2 * visible[o + 4]!;
        // Only residents open an inspector (circus visitors are passing through).
        if (!ctx?.mirror.residents.has(visible[o]!)) continue;
        if (dx * dx + dy * dy + dz * dz < r * r && tt < bestT) {
          bestT = tt;
          best = visible[o]!;
        }
      }
      return best;
    },
    setWalkers(w) {
      walkers = w;
    },
    setCarts(c) {
      carts = c;
    },
    positionOf(id) {
      const t = tracks.get(id);
      return t && t.seen >= serial - 1 ? new Vector3(t.wx, t.wy, t.wz) : null;
    },
    dispose() {
      for (const pl of pools.values()) pl.dispose();
      for (const pl of bundles.values()) pl.dispose();
      wolves.dispose();
      pools.clear();
      bundles.clear();
      if (shadows) {
        ctx?.scene.remove(shadows);
        shadows.dispose();
      }
      bubbles?.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      if (breath) {
        ctx?.scene.remove(breath);
        breath.dispose();
      }
      breathGeometry.dispose();
      breathMaterial.dispose();
      if (tips) {
        ctx?.scene.remove(tips);
        tips.dispose();
      }
      tipGeometry.dispose();
      tipMaterial.dispose();
      shadowTex?.dispose();
      material.dispose();
    },
  };
}
