// Resident figures for the gallery: a species mesh plus the clothes it wears, each a one-instance
// InstancedMesh with the same per-instance attributes the game's agents layer uses.
// And the motion page (?scene=motion, below): figures played through the game's own gait
// (apps/client/src/render/gait.ts) and laid out as a contact sheet.
import {
  extraGeometry,
  FUR_ATTRIBUTE,
  GAIT_ATTRIBUTE,
  GAIT_NONE,
  GAIT_SIZE,
  GREET,
  HOLD_PAPER,
  GESTURE,
  GESTURE_LEFT,
  kitById,
  MANNER,
  MOTION,
  packFur,
  propGeometry,
  residentGeometry,
  residentLook,
  SEATED,
  SEATED_LOW,
  SIT_GROUND,
  SIT_MOUTH,
  SLEEP,
  SLEEP_LIFT,
  STAND,
  TASK,
  TASKS,
  WALK_HELD,
  WAY,
  WAY_IDS,
  WAYS,
  wearCoat,
  writeGait,
  type ExtraKind,
  type Gait,
  type Manner,
  type PropKind,
  type ResidentDetail,
  type ResidentLook,
  type ResidentLookInput,
  type StandAct,
  type Way,
} from '@qoti/art';
import {
  CanvasTexture,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Scene,
  type WebGLRenderer,
} from 'three';
import {
  actAt,
  angleDelta,
  followStep,
  gaitMotion,
  gaitStep,
  gaitTraits,
  mannerHand,
  newBodyPose,
  newGaitFrame,
  newGaitState,
  poseBody,
  SEAT_DROP,
  SEAT_LOW,
  type ActOptions,
  type GaitInput,
  type GaitTraits,
  type Person,
  type RigMotion,
  type Stage,
} from '../../client/src/render/gait';
import { chatStep, newSay, sayAlone, sayAt, sayMotion } from '../../client/src/render/chat';
import { hash2 } from '../../client/src/render/coords';
import { clip } from './clip';
import { makePerson, oneOfTwelve } from './people';

const geoCache = new Map<string, BufferGeometry>();

function geometry(key: string, make: () => BufferGeometry): BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

export interface Figure {
  group: Group;
  meshes: InstancedMesh[];
  /**
   * Sets the animation: anim (AgentAnim number), walk phase, the arm held out, 1 or 2, and
   * (P9E0) the gait, the plain walk when left out.
   */
  pose(anim: number, phase: number, hold?: number, gait?: Readonly<Gait>): void;
}

function one(
  g: BufferGeometry,
  material: Material,
  fur: number,
  furLight: number,
  color: number,
): InstancedMesh {
  const geo = g.clone();
  geo.setAttribute(
    FUR_ATTRIBUTE,
    new InstancedBufferAttribute(
      new Float32Array([packFur(new Color(fur)), packFur(new Color(furLight))]),
      2,
    ),
  );
  geo.setAttribute('iMotion', new InstancedBufferAttribute(new Float32Array([0, 0, 0, 0]), 4));
  geo.setAttribute(GAIT_ATTRIBUTE, new InstancedBufferAttribute(new Float32Array(GAIT_SIZE), GAIT_SIZE));
  const mesh = new InstancedMesh(geo, material, 1);
  mesh.setMatrixAt(0, new Matrix4());
  mesh.setColorAt(0, new Color(color));
  mesh.frustumCulled = false;
  return mesh;
}

export function makeFigure(
  input: ResidentLookInput,
  material: Material,
  detail: ResidentDetail = 'full',
  seed = 0,
  more: { kind: ExtraKind; color: number }[] = [],
): Figure {
  const look = residentLook(input);
  look.extras.push(...more);
  const group = new Group();
  const meshes: InstancedMesh[] = [];
  const body = geometry(`${look.species}:${detail}`, () => residentGeometry(look.species, detail));
  meshes.push(one(body, material, look.fur, look.furLight, look.cloth));
  if (detail === 'full' || detail === 'near') {
    for (const e of look.extras) {
      const g = geometry(`${e.kind}:${detail}`, () => extraGeometry(e.kind as ExtraKind, detail));
      meshes.push(one(g, material, look.fur, look.furLight, e.color));
    }
  }
  for (const m of meshes) group.add(m);
  group.scale.set(look.scale[0], look.scale[1], look.scale[2]);
  return {
    group,
    meshes,
    pose(anim, phase, hold = 0, gait = GAIT_NONE) {
      for (const m of meshes) {
        const a = m.geometry.getAttribute('iMotion') as InstancedBufferAttribute;
        a.setXYZW(0, anim, phase, seed, hold);
        a.needsUpdate = true;
        const g = m.geometry.getAttribute(GAIT_ATTRIBUTE) as InstancedBufferAttribute;
        writeGait(g.array as Float32Array, 0, gait);
        g.needsUpdate = true;
      }
    },
  };
}

// ---------------------------------------------------------------- The motion page
//
// ?scene=motion&sheet=walk|stops|turn|stand|motions: how people move, as a contact sheet. Every
// figure is moved by the game's own gait: a made-up path stands in for the sim, `followStep` eases
// the drawn place after it, `gaitStep` gives the walk and the standing about, `gaitMotion` and
// `poseBody` say what the rig and the body do, exactly as the agents layer asks them. The ground is
// a checker a tenth of a tile to the square, and the camera keeps the figure in the middle of its
// cell, so a foot on the ground can be seen to keep its square while the body passes over it.
//   &sheet=walk    eight frames a stride, from the side and three-quarter, for &who=child,adult,elder
//                  (&speed=1 tiles a second; &run=1 the sim's run; &carry=1; &mood=unhappy|sleepy;
//                  &held=1|2|3 a full left hand, right hand or both)
//   &sheet=stops   a stop and a start, eight frames each (&who=adult&speed=1)
//   &sheet=turn    a corner walked, from above and from in front
//   &sheet=stand   standing at ease: the weight on each leg, and each small act
//   &sheet=motions &list=hop,hammer,dig,stir,sweep,dance,talk,wave,sit,paper,pipe,clap (four frames each)
//   &sheet=spine   P11C: the spine's part in each motion: the bare figure in each, from the side and
//                  from in front (&list= the motions, as for &sheet=motions; two frames each)
//   &views=side,quarter,front,above,back  the rows of a walk or stand sheet; &zoom=0.6 nearer, &high=0.15 looking at that height
//   &sheet=play    moving pictures (`&clip=1`, clip.ts): everyone in `&cast=0,1,4` (of the people sheet's
//                  twelve, dressed) doing each of `&list=walk,stand,talk,sweep`, a cell each and view
//   &sheet=talk    two of `&cast=0,1` and so on in each cell, one with the word and the other listening (`&clip=1`)
//   &sheet=sit     how people sit: every way of it on a bench and on the ground (`&cast=0,1,3,4` in turn)
//   &sheet=ways    every way of walking, a cell each and view, on one body (`&cast=0`) or each on the next of the cast
//   &sheet=crowd   the twelve going up a street, and coming down it, from the play camera (`&pitch=52&far=9`)
//   &sheet=gestures  every gesture of a talker at its height; &sheet=manners every way of carrying the arms (`&on=walk`)
//   &way=brisk     everybody walks this way; &manner=behind everybody carries their arms so
//   &frames=16     a stride in so many frames on the walk sheet
//   &bare=0        dressed as the look says (bare bodies by default); &level=near the near level;
//                  &wear=skirt,apron more to wear, &coat=1 a coat, &id=7 another resident

/** The agents layer's FIGURE_SCALE: the one scale of the folk (tiles a figure unit). */
const GAME_SCALE = 1.7;
const DT = 1 / 120;
const TAU = Math.PI * 2;

/** One drawn frame of one figure: where it is, how its body rides, and what its rig is told. */
interface Shot {
  who: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lean: number;
  roll: number;
  sy: number;
  sxz: number;
  motion: number;
  phase: number;
  kind: number;
  hold: number;
  gait: Gait;
  /** The rig's clock (seconds). */
  time: number;
  prop?: PropKind;
  /** Stand the bench under it (a seated shot). */
  bench?: boolean;
}

/** A frame of a played take: the shot, when it was, and the walk's own phase (not wrapped). */
interface Frame extends Shot {
  t: number;
  walkPhase: number;
  walking: boolean;
  act: StandAct;
  /** How far through an act of standing (0 to 1). */
  u: number;
}

/** Where the camera stands for a cell: round the figure from in front (radians), above level, and how far. */
interface View {
  yaw: number;
  pitch: number;
  dist: number;
}

const SIDE: View = { yaw: -Math.PI / 2, pitch: 0.06, dist: 2.3 };
const QUARTER: View = { yaw: -0.75, pitch: 0.3, dist: 2.3 };
const FRONT: View = { yaw: 0, pitch: 0.08, dist: 2.3 };
/** A sitter on the bench (which faces the other way), from in front and above as the game looks down. */
const BENCH: View = { yaw: Math.PI - 0.75, pitch: 0.5, dist: 2.3 };
const ABOVE: View = { yaw: -0.6, pitch: 0.72, dist: 2.6 };
/** From behind, to see the hips and the shoulders on a walk. */
const BACK: View = { yaw: Math.PI, pitch: 0.12, dist: 2.3 };
const NAMED_VIEWS: Record<string, View> = {
  side: SIDE,
  quarter: QUARTER,
  front: FRONT,
  above: ABOVE,
  back: BACK,
};
/** From the side and further off, for a camera that stays put while the figure walks through. */
const FAR: View = { yaw: -Math.PI / 2, pitch: 0.06, dist: 3.4 };

interface Cell {
  shot: Shot;
  /** On a sheet of moving pictures: the shot at a time (seconds), or everybody's in the cell. */
  live?: (t: number) => Shot | Shot[];
  view: View;
  label: string;
  /** Where the camera looks, when it is not at the figure. */
  at?: { x: number; z: number };
}

interface Actor {
  fig: Figure;
  id: number;
  stage: Stage;
  traits: GaitTraits;
  person: Person;
  scale: [number, number, number];
  props: Map<PropKind, InstancedMesh>;
}

/** What the game's gait goes by, of a look (the agents layer's own reading of it). */
function personOf(look: ResidentLook): Person {
  return {
    woman: look.woman,
    build: look.build,
    skirt: look.extras.some((e) => e.kind === 'skirt'),
    apron: look.extras.some((e) => e.kind === 'apron'),
  };
}

/** What the sim would say of a walker at a time: where it is, where it is heading, whether it moves. */
type Path = (t: number) => { x: number; z: number; heading: number; moving: boolean };

interface PlayOptions {
  carrying?: boolean;
  running?: boolean;
  unhappy?: boolean;
  sleepy?: boolean;
  /** Full hands on a walk (`WALK_HELD`). */
  held?: number;
  /** A hand held out to a partner (1 or 2) or up (3). */
  hold?: number;
  /** A wave to a friend from this time. */
  waveAt?: number;
  /** The weather turns at this time. */
  skyAt?: number;
  /** Start having stood this long, so a chosen act is at hand. */
  stood?: number;
  prop?: PropKind;
  /** In a talk with this other of the cast (their id): who has the word, and what the other does meanwhile. */
  with?: number;
}

const HANDS: ActOptions = { hands: true, hat: true, fidget: 1, dull: false };

/** Plays an actor along a path for `seconds` as the agents layer would, a frame each 1/120 s. */
function play(who: number, a: Actor, path: Path, o: PlayOptions, seconds: number): Frame[] {
  const p0 = path(0);
  const g = newGaitState(p0.x, p0.z, p0.heading);
  if (o.stood) g.still = o.stood;
  const gf = newGaitFrame();
  const rm: RigMotion = { motion: 0, phase: 0, kind: 0 };
  let heading = p0.heading;
  const frames: Frame[] = [];
  const gin: GaitInput = {
    id: a.id,
    x: p0.x,
    z: p0.z,
    fresh: true,
    simMoving: false,
    free: true,
    led: false,
    heading,
    lookHeading: heading,
    scaleY: a.scale[1],
    scaleZ: a.scale[2],
    traits: a.traits,
    unhappy: !!o.unhappy,
    sleepy: !!o.sleepy,
    carrying: !!o.carrying,
    running: !!o.running,
    act: { ...HANDS, hands: !o.held && !o.hold && !o.carrying, dull: !!o.unhappy || !!o.sleepy },
    clock: 0,
    neighborAct: -1e9,
    waveU: -1,
    hands: !o.held && !o.hold && !o.carrying && !o.prop,
  };
  const say = newSay();
  const chat = newSay();
  for (let n = 0; n * DT <= seconds; n++) {
    const t = n * DT;
    const p = path(t);
    followStep(g, p.x, p.z, DT, n === 0);
    // The layer's own smoothing of the sim's heading.
    heading += angleDelta(heading, p.heading) * (1 - Math.exp(-DT * 10));
    gin.x = g.x;
    gin.z = g.z;
    gin.fresh = n === 0;
    gin.simMoving = p.moving;
    gin.heading = heading;
    gin.lookHeading = p.heading;
    gin.clock = t + (o.stood ?? 0);
    const waving = o.waveAt !== undefined && t >= o.waveAt && t < o.waveAt + 1.3;
    gin.waveU = waving ? (t - o.waveAt!) / 1.3 : -1;
    if (o.skyAt !== undefined && Math.abs(t - o.skyAt) < DT / 2) g.skyAt = gin.clock;
    if (o.with !== undefined) {
      sayAt(a.id, o.with, t, mannerHand(g.manner), say);
      chatStep(chat, say, DT);
      gin.talk = chat.speaks ? 'speaks' : 'listens';
      gin.act = { ...HANDS, busy: true };
    }
    gaitStep(g, gin, DT, gf);
    gaitMotion(gf, o.with !== undefined && chat.speaks, o.held ?? WALK_HELD.none, rm);
    if (o.with !== undefined && !gf.walking) sayMotion(chat, rm, gf.gait);
    frames.push({
      who,
      x: g.x,
      y: gf.y,
      z: g.z,
      yaw: gf.yaw,
      lean: gf.lean,
      roll: gf.roll,
      sy: gf.sy,
      sxz: gf.sxz,
      motion: rm.motion,
      phase: rm.phase,
      kind: rm.kind,
      hold: o.hold ?? 0,
      gait: { ...gf.gait },
      time: gin.clock,
      ...(o.prop ? { prop: o.prop } : {}),
      t,
      walkPhase: g.phase,
      walking: gf.walking,
      act: gf.act,
      u: gf.act === STAND.still ? 0 : gf.gait.damp,
    });
  }
  return frames;
}

/** The frame nearest a time. */
function at(frames: Frame[], t: number): Frame {
  return frames[Math.min(frames.length - 1, Math.max(0, Math.round(t / DT)))]!;
}

/** `count` frames evenly through one stride, from the first right heel strike after `from` seconds. */
function stride(frames: Frame[], from: number, count: number): Frame[] {
  const out: Frame[] = [];
  let i = Math.round(from / DT);
  const start = Math.ceil((frames[i]!.walkPhase - Math.PI / 2) / TAU) * TAU + Math.PI / 2;
  for (let k = 0; k < count; k++) {
    const want = start + (k / count) * TAU;
    while (i < frames.length - 1 && frames[i]!.walkPhase < want) i++;
    out.push(frames[i]!);
  }
  return out;
}

/** A straight walk north (+z) at a speed, standing until `go` and stopping at `stop` (seconds). */
function straight(speed: number, go = 0, stop = Infinity): Path {
  return (t) => {
    const walked = Math.max(0, Math.min(t, stop) - go);
    return { x: 0, z: walked * speed, heading: 0, moving: t >= go && t < stop };
  };
}

/**
 * A corner: north to (0, `leg`), then east. The sim's heading looks 0.75 tiles ahead along the path
 * and snaps to its eight directions, so it says north-east and then east before the corner is reached.
 */
function corner(speed: number, leg: number): Path {
  const along = (d: number): [number, number] => (d < leg ? [0, d] : [d - leg, leg]);
  return (t) => {
    const d = t * speed;
    const [x, z] = along(d);
    const [ax, az] = along(d + 0.75);
    const way = Math.atan2(ax - x, az - z);
    return { x, z, heading: Math.round(way / (Math.PI / 4)) * (Math.PI / 4), moving: true };
  };
}

/** A motion the gait does not move: a rig motion at frames through its cycle, with the body's part. */
interface Staged {
  motion: number;
  kind?: number;
  /** Frames through `span` radians of phase, or seconds of the rig's clock. */
  by: 'phase' | 'time';
  span: number;
  from?: number;
  hop?: 0 | 1 | 2;
  prop?: PropKind;
  /** Stand the game's bench under it; `seatTop` is how high the seat is (tiles). */
  bench?: boolean;
  seatTop?: number;
  /** Figure units off the ground (a sleeper's `SLEEP_LIFT`), times the figure's height. */
  lift?: number;
  view?: View;
  /** Seated: how (`SEATED`, `SEATED_LOW`). */
  seated?: number;
}

/** A way of sitting on the game's bench, or on the grass. */
const onBench = (seated: number): Staged => ({
  motion: MOTION.sit,
  by: 'time',
  span: 3,
  bench: true,
  seatTop: 0.12,
  seated,
});
const onGrass = (seated: number, more: Partial<Staged> = {}): Staged => ({
  motion: MOTION.sit,
  kind: SIT_GROUND,
  by: 'time',
  span: 3,
  seatTop: 0.01,
  seated,
  ...more,
});

const STAGED: Record<string, Staged> = {
  sitback: onBench(SEATED.back),
  sitelbows: onBench(SEATED.elbows),
  sitankles: onBench(SEATED.ankles),
  sitswing: onBench(SEATED.swing),
  knees: onGrass(SEATED_LOW.knees),
  legsout: onGrass(SEATED_LOW.out),
  crossed: onGrass(SEATED_LOW.crossed),
  sideways: onGrass(SEATED_LOW.side),
  eatout: onGrass(SEATED_LOW.out, { kind: SIT_MOUTH + SIT_GROUND, prop: 'crust', from: 2, span: 8 }),
  eatcrossed: onGrass(SEATED_LOW.crossed, { kind: SIT_MOUTH + SIT_GROUND, prop: 'crust', from: 2, span: 8 }),
  eatsideways: onGrass(SEATED_LOW.side, { kind: SIT_MOUTH + SIT_GROUND, prop: 'cup', from: 2, span: 8 }),
  hop: { motion: 3, by: 'time', span: Math.PI / 5.5, hop: 1 },
  hammer: { motion: 4, kind: 0, by: 'time', span: TAU / 9, prop: 'hammer' },
  dig: { motion: 4, kind: 1, by: 'time', span: TAU / 4.5 },
  stir: { motion: 4, kind: 2, by: 'time', span: TAU / 6 },
  sweep: { motion: 4, kind: 3, by: 'time', span: TAU / 3.6, prop: 'broom' },
  dance: { motion: MOTION.dance, by: 'phase', span: TAU },
  talk: { motion: MOTION.talk, by: 'time', span: 2.1 },
  wave: { motion: MOTION.waveStill, by: 'time', span: TAU / 10 },
  sit: { motion: MOTION.sit, by: 'time', span: 3, bench: true, seatTop: 0.12 },
  paper: { motion: MOTION.sit, kind: 1, by: 'time', span: 3, prop: 'paper', bench: true, seatTop: 0.12 },
  pipe: {
    motion: MOTION.sit,
    kind: 2,
    by: 'time',
    span: 6,
    from: 0.5,
    prop: 'pipe',
    bench: true,
    seatTop: 0.12,
  },
  ground: { motion: MOTION.sit, kind: SIT_GROUND, by: 'time', span: 3, seatTop: 0.01 },
  clap: { motion: MOTION.clap, by: 'phase', span: Math.PI },
  fiddle: { motion: MOTION.play, kind: 0, by: 'phase', span: Math.PI },
  accordion: { motion: MOTION.play, kind: 1, by: 'phase', span: Math.PI },
  drum: { motion: MOTION.play, kind: 2, by: 'phase', span: Math.PI },
  lute: { motion: MOTION.play, kind: 3, by: 'phase', span: Math.PI, prop: 'lute' },
  recorder: { motion: MOTION.play, kind: 4, by: 'phase', span: Math.PI, prop: 'recorder' },
  whistle: { motion: MOTION.play, kind: 5, by: 'phase', span: Math.PI },
  reach: { motion: MOTION.reach, by: 'time', span: 3.9, prop: 'laundry' },
  throw: { motion: MOTION.throw, by: 'phase', span: TAU },
  skip: { motion: MOTION.skip, by: 'phase', span: TAU },
  puff: { motion: MOTION.puff, by: 'time', span: 6, from: 0.5, prop: 'pipe' },
  rope: { motion: MOTION.turn, by: 'phase', span: TAU },
  hold: { motion: MOTION.hold, by: 'time', span: 3, prop: 'plank' },
  crier: { motion: MOTION.hold, kind: HOLD_PAPER, by: 'time', span: 3, prop: 'paper' },
  // The things people do (a stroke over its four frames), asleep, a bite and a sip, a greeting.
  ...taskStaged('cast', TASK.cast, 'rod'),
  ...taskStaged('scatter', TASK.scatter, 'crust'),
  ...taskStaged('pour', TASK.pour, 'can'),
  ...taskStaged('snip', TASK.snip, 'shears'),
  ...taskStaged('draw', TASK.draw),
  ...taskStaged('chop', TASK.chop, 'axe'),
  ...taskStaged('saw', TASK.saw, 'saw'),
  ...taskStaged('sow', TASK.sow, 'seedbag'),
  ...taskStaged('hoe', TASK.hoe, 'hoe'),
  ...taskStaged('scythe', TASK.scythe, 'scythe'),
  ...taskStaged('bind', TASK.bind, 'sheaf'),
  ...taskStaged('warm', TASK.warm),
  ...taskStaged('browse', TASK.browse, 'marketbasket'),
  sleep: { motion: MOTION.sleep, kind: SLEEP.trunk, by: 'time', span: 6, lift: SLEEP_LIFT[0] },
  sleepflat: { motion: MOTION.sleep, kind: SLEEP.flat, by: 'time', span: 6, lift: SLEEP_LIFT[1] },
  eat: {
    motion: MOTION.sit,
    kind: SIT_MOUTH + SIT_GROUND,
    by: 'time',
    span: 8,
    from: 2,
    prop: 'crust',
    seatTop: 0.01,
  },
  sip: {
    motion: MOTION.sit,
    kind: SIT_MOUTH,
    by: 'time',
    span: 8,
    from: 2,
    prop: 'cup',
    bench: true,
    seatTop: 0.12,
  },
  hatlift: { motion: MOTION.wave, kind: 4 * GREET.hat, by: 'phase', span: TAU },
  nod: { motion: MOTION.wave, kind: 4 * GREET.nod, by: 'phase', span: TAU },
  fiddler: { motion: MOTION.play, kind: 0, by: 'phase', span: Math.PI, prop: 'fiddle' },
  concertina: { motion: MOTION.play, kind: 1, by: 'phase', span: Math.PI, prop: 'concertina' },
};

/** A task's line for the sheet: its four frames run through one stroke. */
function taskStaged(name: string, kind: number, prop?: PropKind): Record<string, Staged> {
  const def = TASKS[kind as keyof typeof TASKS];
  return {
    [name]: { motion: MOTION.task, kind, by: 'time', span: def.duty / def.rate, ...(prop ? { prop } : {}) },
  };
}

const BODY = newBodyPose();

/** Has an actor walk some other way than theirs, by somebody's traits who does (the first id found). */
function asWay(t: GaitTraits, way: Way): void {
  for (let id = 1; id < 4000; id++) {
    const like = gaitTraits(id, way === WAY.child ? 'child' : way === WAY.old ? 'elder' : 'adult');
    if (like.way !== way) continue;
    const { stride, arms, posture, bounce, lean } = like;
    Object.assign(t, {
      way,
      stride,
      arms,
      posture,
      bounce,
      lean,
      sway: WAYS[way].hips[1],
      twist: WAYS[way].hips[0],
      bend: WAYS[way].bend,
    });
    return;
  }
}

function stagedShots(who: number, a: Actor, def: Staged, count: number): Shot[] {
  return Array.from({ length: count }, (_, k) =>
    stagedShot(who, a, def, (def.from ?? 0) + (k / count) * def.span),
  );
}

/** A staged motion at `v` through it: radians of its phase, or seconds of the clock. */
function stagedShot(who: number, a: Actor, def: Staged, v: number): Shot {
  const phase = def.by === 'phase' ? v : (def.seated ?? 0);
  const time = def.by === 'time' ? v : 0;
  const b = poseBody(def.motion, def.kind ?? 0, phase, time, 0, def.hop ?? 0, false, false, BODY);
  // Seated, the body rests on the seat (the layer's SEAT_DROP below its top) and leans back a little;
  // On the ground as the game seats it (`GROUND_LIFT` in leisure.ts).
  const seat =
    (def.seatTop !== undefined
      ? def.seatTop - (SEAT_DROP - (def.seatTop < SEAT_LOW ? 0.008 : 0)) * a.scale[1]
      : 0) +
    (def.lift ?? 0) * a.scale[1];
  return {
    who,
    x: def.bench ? 0.085 : 0,
    y: b.y + seat,
    z: def.bench ? -0.012 : 0,
    yaw: (def.bench ? Math.PI : 0) + b.turn,
    lean: def.bench ? -0.06 : b.lean,
    roll: b.roll,
    sy: b.sy,
    sxz: b.sxz,
    motion: def.motion,
    phase,
    kind: def.kind ?? 0,
    hold: 0,
    gait: { damp: 0, stride: 0, posture: a.traits.posture, way: a.traits.way },
    time,
    ...(def.prop ? { prop: def.prop } : {}),
    ...(def.bench ? { bench: true } : {}),
  };
}

/** The first moment (seconds stood) at which an actor would begin an act of a kind by its own count. */
function actStart(a: Actor, kind: StandAct): number {
  let was: StandAct = STAND.still;
  for (let still = 2; still < 4000; still += 0.02) {
    const now = actAt(a.id, still, HANDS).kind;
    if (now === kind && was !== kind) return still;
    was = now;
  }
  return -1;
}

export interface MotionPage {
  group: Group;
  cols: number;
  rows: number;
  text: string;
  /** Draws the sheet into the whole canvas, a cell at a time; `setTime` sets the rig's clock. */
  draw(
    renderer: WebGLRenderer,
    scene: Scene,
    setTime: (t: number) => void,
    width: number,
    height: number,
  ): void;
}

/** The checker a tenth of a tile to the square that the folk walk on. */
function checker(): Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8fae78';
  g.fillRect(0, 0, 2, 2);
  g.fillStyle = '#7d9f68';
  g.fillRect(0, 0, 1, 1);
  g.fillRect(1, 1, 1, 1);
  const map = new CanvasTexture(c);
  map.magFilter = NearestFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(200, 200);
  map.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(new PlaneGeometry(40, 40), new MeshBasicMaterial({ map }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

const STAGES: Stage[] = ['child', 'young', 'adult', 'elder'];
const WEAR_COLORS = [0x8a5a3a, 0x4f6a3e, 0xc0523e, 0x46505c, 0xf3ead8];

export function buildMotionPage(
  q: URLSearchParams,
  material: Material,
  nearMaterial: Material,
  kitMaterial: Material,
): MotionPage {
  const group = new Group();
  group.add(checker());
  const level: ResidentDetail = q.get('level') === 'near' ? 'near' : 'full';
  const bare = q.get('bare') !== '0';
  const figureMaterial = level === 'near' ? nearMaterial : material;
  const actors: Actor[] = [];
  /** An actor's traits, as the game has them or as the page's address says (`&way=`, `&manner=`). */
  const traitsFor = (id: number, stage: Stage, person: Person): GaitTraits => {
    const t = gaitTraits(id, stage, person);
    const way = WAY[(q.get('way') ?? '') as keyof typeof WAY] as Way | undefined;
    if (way !== undefined) asWay(t, way);
    const manner = MANNER[(q.get('manner') ?? '') as keyof typeof MANNER] as Manner | undefined;
    if (manner !== undefined) t.walks = t.stands = t.listens = [[manner, 1]];
    return t;
  };
  const actor = (stage: Stage): number => {
    const found = actors.findIndex((a) => a.stage === stage);
    if (found >= 0) return found;
    // A resident the look function really gives: an id, a family name, a stage of life.
    const id = Number(q.get('id') ?? 100 + STAGES.indexOf(stage) * 3);
    const look = residentLook({
      species: 'rabbit',
      look: id,
      stage,
      id,
      family: 'Thistlewood',
      tier: 'settler',
    });
    if (bare) look.extras.length = 0;
    // `&wear=skirt,apron` adds pieces to everyone and `&coat=1` a winter coat, to see how cloth moves.
    for (const kind of (q.get('wear') ?? '').split(',').filter(Boolean))
      look.extras.push({
        kind: kind as ExtraKind,
        color: WEAR_COLORS[look.extras.length % WEAR_COLORS.length]!,
      });
    if (q.get('coat') === '1') wearCoat(look, 0x5a4a3c);
    const fig = makePerson(look, figureMaterial, level, 0);
    fig.group.visible = false;
    group.add(fig.group);
    actors.push({
      fig,
      id,
      stage,
      traits: traitsFor(id, stage, personOf(look)),
      person: personOf(look),
      scale: [look.scale[0] * GAME_SCALE, look.scale[1] * GAME_SCALE, look.scale[2] * GAME_SCALE],
      props: new Map(),
    });
    return actors.length - 1;
  };
  const whoList = (q.get('who') ?? 'child,adult,elder')
    .split(',')
    .filter((s): s is Stage => (STAGES as string[]).includes(s));
  const speed = Number(q.get('speed') ?? 1);
  const mood = q.get('mood');
  const options: PlayOptions = {
    ...(q.get('run') === '1' ? { running: true } : {}),
    ...(q.get('carry') === '1' ? { carrying: true } : {}),
    ...(mood === 'unhappy' ? { unhappy: true } : {}),
    ...(mood === 'sleepy' ? { sleepy: true } : {}),
    ...(q.get('held') ? { held: Number(q.get('held')) } : {}),
    ...(q.get('hold') ? { hold: Number(q.get('hold')) } : {}),
    ...(q.get('prop') ? { prop: q.get('prop') as PropKind } : {}),
  };
  const sheet = q.get('sheet') ?? 'walk';
  // The rows a walk or a stand sheet is seen from, and how near the camera stands.
  const views = (fallback: View[]): View[] => {
    const named = (q.get('views') ?? '').split(',').flatMap((n) => (NAMED_VIEWS[n] ? [NAMED_VIEWS[n]] : []));
    return named.length > 0 ? named : fallback;
  };
  const viewName = (v: View): string => Object.entries(NAMED_VIEWS).find(([, w]) => w === v)?.[0] ?? 'view';
  const zoom = Number(q.get('zoom') ?? 1);
  /** One of the people sheet's twelve, dressed. */
  const castActor = (n: number): number => {
    const input = oneOfTwelve(n);
    const look = residentLook(input);
    if (q.get('bare') === '1') look.extras.length = 0;
    for (const kind of (q.get('wear') ?? '').split(',').filter(Boolean))
      look.extras.push({
        kind: kind as ExtraKind,
        color: WEAR_COLORS[look.extras.length % WEAR_COLORS.length]!,
      });
    if (q.get('coat') === '1') wearCoat(look, 0x5a4a3c);
    const fig = makePerson(look, figureMaterial, level, n * 1.7);
    fig.group.visible = false;
    group.add(fig.group);
    const stage = (input.stage ?? 'adult') as Stage;
    actors.push({
      fig,
      id: input.id ?? n,
      stage,
      traits: traitsFor(input.id ?? n, stage, personOf(look)),
      person: personOf(look),
      scale: [look.scale[0] * GAME_SCALE, look.scale[1] * GAME_SCALE, look.scale[2] * GAME_SCALE],
      props: new Map(),
    });
    return actors.length - 1;
  };
  const cells: Cell[] = [];
  let cols = 8;
  let text: string;
  const row = (shots: Shot[], view: View, label: (k: number) => string): void => {
    shots.forEach((shot, k) => cells.push({ shot, view, label: label(k) }));
  };

  if (sheet === 'stops') {
    const who = actor(whoList.length === 1 ? whoList[0]! : 'adult');
    const a = actors[who]!;
    const stop = play(who, a, straight(speed, 0, 3), options, 4.2);
    const stopAt = [-0.1, 0, 0.07, 0.14, 0.21, 0.3, 0.45, 0.9];
    row(
      stopAt.map((d) => at(stop, 3 + d)),
      SIDE,
      (k) => `stop ${stopAt[k]! >= 0 ? '+' : ''}${stopAt[k]!.toFixed(2)} s`,
    );
    const start = play(who, a, straight(speed, 3), options, 4.2);
    const startAt = [-0.05, 0.05, 0.12, 0.2, 0.3, 0.42, 0.55, 0.8];
    row(
      startAt.map((d) => at(start, 3 + d)),
      SIDE,
      (k) => `start ${startAt[k]! >= 0 ? '+' : ''}${startAt[k]!.toFixed(2)} s`,
    );
    text = `a stop and a start at ${speed} tiles a second (${a.stage}), from the side`;
  } else if (sheet === 'turn') {
    const who = actor(whoList.length === 1 ? whoList[0]! : 'adult');
    const a = actors[who]!;
    const leg = 3;
    const frames = play(who, a, corner(speed, leg), options, (leg + 1.5) / speed);
    // From 0.7 tiles before the corner to 0.55 past it.
    const when = [-0.7, -0.5, -0.32, -0.16, 0, 0.16, 0.32, 0.55].map((d) => (leg + d) / speed);
    for (const view of [ABOVE, FRONT])
      row(
        when.map((t) => at(frames, t)),
        view,
        (k) => `${view === ABOVE ? 'above' : 'front'} ${k + 1}`,
      );
    text = `a corner at ${speed} tiles a second (${a.stage}): the head first, the body after, a roll into it`;
  } else if (sheet === 'stand') {
    const who = actor(whoList.length === 1 ? whoList[0]! : 'adult');
    const a = actors[who]!;
    const still: Path = () => ({ x: 0, z: 0, heading: 0, moving: false });
    const shots: Shot[] = [];
    const labels: string[] = [];
    // The weight on one leg and then the other.
    const weight = play(who, a, still, options, 30);
    const left = weight.find((f) => f.phase > 0.97) ?? weight[weight.length - 1]!;
    const right = weight.find((f) => f.phase < -0.97) ?? weight[weight.length - 1]!;
    shots.push(left, right);
    labels.push('weight left', 'weight right');
    const acts: [string, StandAct][] = [
      ['a look round', STAND.look],
      ['hands on hips', STAND.hips],
      ['a stretch', STAND.stretch],
      ['a hand to the hat', STAND.hat],
    ];
    for (const [name, kind] of acts) {
      const from = actStart(a, kind);
      if (from < 0) continue;
      const take = play(who, a, still, { ...options, stood: from - 0.1 }, 7);
      const mid = take.find((f) => f.act === kind && f.u >= (kind === STAND.look ? 0.25 : 0.5));
      if (mid) {
        shots.push(mid);
        labels.push(name);
      }
    }
    const sky = play(who, a, still, { ...options, stood: 3, skyAt: 0.2 }, 4);
    const up = sky.find((f) => f.act === STAND.sky && f.u >= 0.5);
    if (up) {
      shots.push(up);
      labels.push('a glance at the sky');
    }
    const wave = play(who, a, still, { ...options, stood: 3, waveAt: 0.2 }, 2);
    const hi = wave.find((f) => f.act === STAND.wave && f.u >= 0.5);
    if (hi) {
      shots.push(hi);
      labels.push('a wave');
    }
    cols = shots.length;
    for (const view of views([FRONT, QUARTER])) row(shots, view, (k) => labels[k]!);
    text = `standing at ease (${a.stage}): the weight on each leg, and the small acts`;
  } else if (sheet === 'play') {
    const cast = (q.get('cast') ?? '0,1,3,4').split(',').map(Number);
    const list = (q.get('list') ?? 'walk').split(',');
    const seen = views([QUARTER]);
    const seconds = Number(q.get('seconds') ?? 14);
    for (const name of list)
      for (const view of seen)
        for (const n of cast) {
          const who = castActor(n);
          const a = actors[who]!;
          const still: Path = () => ({ x: 0, z: 0, heading: 0, moving: false });
          const def = STAGED[name];
          let live: (t: number) => Shot;
          if (name === 'talk') {
            // Talking on alone, as a stallholder does.
            const take = play(who, a, still, { ...options, stood: 1.2 }, seconds);
            const say = newSay();
            live = (t) => {
              const f = { ...at(take, t) };
              sayAlone(a.id, t, 0, say);
              return { ...f, motion: MOTION.talk, kind: say.gesture, gait: { ...f.gait, damp: say.u } };
            };
          } else if (def) {
            // A staged motion at its own pace: by the clock, or a cycle of its phase in `TAU / 3` seconds or so.
            live = (t) => stagedShot(who, a, def, def.by === 'time' ? (def.from ?? 0) + t : t * 4.2);
          } else {
            const take = play(
              who,
              a,
              name === 'stand' ? still : straight(speed),
              name === 'stand' ? { ...options, stood: 1.2 } : options,
              seconds,
            );
            live = (t) => at(take, t);
          }
          cells.push({ shot: live(0), live, view, label: `${name} ${viewName(view)}` });
        }
    cols = Number(q.get('cols') ?? cast.length * seen.length);
    text = `moving: ${list.join(', ')}`;
  } else if (sheet === 'talk') {
    // Two to a cell, face to face at the distance two who meet on the green stop at, seen a little from one side.
    const cast = (q.get('cast') ?? '0,1,8,7,3,2').split(',').map(Number);
    const seconds = Number(q.get('seconds') ?? 14);
    const apart = Number(q.get('apart') ?? 0.42) / 2;
    const still = (x: number, heading: number): Path => {
      return () => ({ x, z: 0, heading, moving: false });
    };
    for (let k = 0; k + 1 < cast.length; k += 2) {
      const [w0, w1] = [castActor(cast[k]!), castActor(cast[k + 1]!)];
      const [a, b] = [actors[w0]!, actors[w1]!];
      const one = play(w0, a, still(-apart, Math.PI / 2), { ...options, stood: 1.2, with: b.id }, seconds);
      const two = play(w1, b, still(apart, -Math.PI / 2), { ...options, stood: 1.2, with: a.id }, seconds);
      for (const view of views([QUARTER]))
        cells.push({
          shot: one[0]!,
          live: (t) => [at(one, t), at(two, t)],
          view: { ...view, dist: view.dist * 1.25 },
          label: `talk ${viewName(view)}`,
          at: { x: 0, z: 0 },
        });
    }
    cols = Number(q.get('cols') ?? Math.min(3, cells.length));
    text = 'two who talk: one has the word, the other listens';
  } else if (sheet === 'sit') {
    const cast = (q.get('cast') ?? '0,8,1,4').split(',').map(Number);
    const list = (
      q.get('list') ??
      'sit,sitback,sitelbows,sitankles,sitswing,knees,legsout,crossed,sideways,eatcrossed,eatsideways'
    )
      .split(',')
      .filter((n) => STAGED[n]);
    cols = list.length;
    for (const n of cast) {
      const who = castActor(n);
      for (const view of views([QUARTER]))
        for (const name of list) {
          const def = STAGED[name]!;
          cells.push({
            shot: stagedShot(who, actors[who]!, def, (def.from ?? 0) + 1),
            live: (t) => stagedShot(who, actors[who]!, def, (def.from ?? 0) + t),
            view: def.bench ? { ...view, yaw: Math.PI + view.yaw } : view,
            label: name,
          });
        }
    }
    text = `how people sit: ${list.join(', ')}`;
  } else if (sheet === 'ways') {
    const cast = (q.get('cast') ?? '0').split(',').map(Number);
    const list = (q.get('list') ?? '').split(',').filter((n) => n in WAY) as (keyof typeof WAY)[];
    const ways = list.length > 0 ? list.map((n) => WAY[n]) : WAY_IDS;
    const seconds = Number(q.get('seconds') ?? 14);
    for (const view of views([QUARTER]))
      ways.forEach((way, k) => {
        const who = castActor(cast[k % cast.length]!);
        const a = actors[who]!;
        asWay(a.traits, way);
        const take = play(who, a, straight(speed), options, seconds);
        const name = Object.entries(WAY).find(([, w]) => w === way)![0];
        cells.push({ shot: at(take, 3), live: (t) => at(take, t), view, label: `${name} ${viewName(view)}` });
      });
    cols = Number(q.get('cols') ?? ways.length);
    text = 'ways of walking';
  } else if (sheet === 'crowd') {
    // Six going up the street and six coming down it, as the players see them.
    const cast = (q.get('cast') ?? '0,1,2,3,4,5,6,7,8,9,10,11').split(',').map(Number);
    const seconds = Number(q.get('seconds') ?? 20);
    // (At the town's own pace, but for one given.)
    const stroll = q.has('speed') ? speed : 0.6;
    const takes = cast.map((n, k) => {
      const who = castActor(n);
      const up = k % 2 === 0;
      const pace = stroll * (0.83 + 0.34 * hash2(actors[who]!.id, 61, 1201));
      const x = ((k % 6) - 2.5) * 0.42 + (k > 5 ? 0.21 : 0);
      const z0 = (up ? -1 : 1) * (0.5 + (k % 5) * 0.3) - (up ? 1 : -1) * stroll * seconds * 0.35;
      return play(
        who,
        actors[who]!,
        (t) => ({ x, z: z0 + (up ? 1 : -1) * pace * t, heading: up ? 0 : Math.PI, moving: true }),
        options,
        seconds,
      );
    });
    const pitch = (Number(q.get('pitch') ?? 52) * Math.PI) / 180;
    cells.push({
      shot: takes[0]![0]!,
      // (From where the two rows meet.)
      live: (t) => takes.map((k) => at(k, t + seconds * 0.35)),
      view: { yaw: Number(q.get('turn') ?? 0.6), pitch, dist: Number(q.get('far') ?? 9) },
      label: 'crowd',
      at: { x: 0, z: 0 },
    });
    cols = 1;
    text = 'a street of twelve from the play camera';
  } else if (sheet === 'gestures' || sheet === 'manners') {
    const cast = (q.get('cast') ?? '0,1').split(',').map(Number);
    const still: Path = () => ({ x: 0, z: 0, heading: 0, moving: false });
    const names = sheet === 'gestures' ? Object.keys(GESTURE) : Object.keys(MANNER);
    const path = q.get('on') === 'walk' ? straight(speed) : still;
    cols = names.length;
    for (const n of cast) {
      const who = castActor(n);
      const a = actors[who]!;
      for (const view of views([QUARTER, FRONT]))
        for (const name of names) {
          const m = MANNER[name as keyof typeof MANNER];
          a.traits.walks = a.traits.stands = sheet === 'gestures' || !m ? [] : [[m, 1]];
          const take = play(who, a, path, { ...options, stood: 1.2 }, 7);
          const live = (t: number): Shot => {
            const f = { ...at(take, t) };
            if (sheet !== 'gestures') return f;
            const g = GESTURE[name as keyof typeof GESTURE] + (q.get('left') === '1' ? GESTURE_LEFT : 0);
            return { ...f, motion: MOTION.talk, kind: g, gait: { ...f.gait, damp: (t / 2.2) % 1 } };
          };
          cells.push({
            shot: live(Number(q.get('t') ?? 1.05) + (sheet === 'manners' ? 3 : 0)),
            live,
            view,
            label: name,
          });
        }
    }
    text = sheet === 'gestures' ? 'what hands say' : 'how arms are carried';
  } else if (sheet === 'spine') {
    // A cell a motion at the middle of its stroke, the side above and the front below, so the
    // bend at the waist, the hips' share and the shoulders' turn can be read across every motion.
    const who = actor(whoList.length === 1 ? whoList[0]! : 'adult');
    const a = actors[who]!;
    const list = (
      q.get('list') ?? 'hammer,dig,sweep,chop,hoe,scythe,bind,reach,throw,dance,sit,ground,sleep,clap,fiddler'
    )
      .split(',')
      .filter((n) => STAGED[n]);
    cols = list.length;
    const mids = list.map((name) => stagedShots(who, a, STAGED[name]!, 2)[1]!);
    for (const view of views([SIDE, FRONT])) row(mids, view, (k) => `${list[k]} ${viewName(view)}`);
    text = `the spine's part in each motion (${a.stage}), the side and the front`;
  } else if (sheet === 'motions') {
    const who = actor(whoList.length === 1 ? whoList[0]! : 'adult');
    const a = actors[who]!;
    const list = (q.get('list') ?? 'hop,hammer,dig,sit,dance,clap').split(',').filter((n) => STAGED[n]);
    cols = Number(q.get('frames') ?? 4) * 2;
    for (const name of list) {
      const def = STAGED[name]!;
      const shots = stagedShots(who, a, def, cols / 2);
      row(shots, def.view ?? (def.bench ? BENCH : QUARTER), (k) => `${name} ${k + 1}`);
      row(shots, SIDE, (k) => `${name} ${k + 1} side`);
    }
    text = `motions (${a.stage}): ${list.join(', ')}; three-quarter then side`;
  } else {
    const notes: string[] = [];
    // &fixed=1: the stride from a camera that stays where it is, so a planted foot keeps its place
    // on the ground from one frame to the next (four frames to the row, two rows a figure).
    const fixed = q.get('fixed') === '1';
    const n = Number(q.get('frames') ?? 8);
    if (fixed) cols = 4;
    else cols = Number(q.get('cols') ?? n);
    for (const stage of whoList.length > 0 ? whoList : (['adult'] as Stage[])) {
      const who = actor(stage);
      const a = actors[who]!;
      const frames = play(who, a, straight(speed), options, 4 + 3 / Math.max(0.2, speed));
      const shots = stride(frames, 3, n) as Frame[];
      if (fixed) {
        const mid = { x: 0, z: (shots[0]!.z + shots[n - 1]!.z) / 2 };
        shots.forEach((shot, k) =>
          cells.push({ shot, view: FAR, label: `${stage}, the camera fixed ${k + 1}/${n}`, at: mid }),
        );
      } else
        for (const view of views([SIDE, QUARTER]))
          row(shots, view, (k) => `${stage} ${viewName(view)} ${k + 1}/${n}`);
      const first = shots[0]!;
      const last = shots[n - 1]!;
      const steps = ((last.walkPhase - first.walkPhase) / Math.PI / Math.max(1e-6, last.t - first.t)).toFixed(
        2,
      );
      const cycle = (((last.z - first.z) * n) / (n - 1)).toFixed(3);
      notes.push(
        `${stage}: stride ${first.gait.stride.toFixed(2)}, ${cycle} tiles a cycle, ${steps} steps a second, ` +
          `posture ${a.traits.posture.toFixed(2)}, arms ${a.traits.arms.toFixed(2)}, bounce ${a.traits.bounce.toFixed(2)}`,
      );
    }
    text = `a stride at ${speed} tiles a second, ${n} frames. ${notes.join('; ')}`;
  }
  const rows = Math.ceil(cells.length / cols);

  // The bench a seated shot sits on, the game's own kit.
  const bench = new Mesh(kitById.get('bench')?.build({ seed: 1 }) ?? new PlaneGeometry(0, 0), kitMaterial);
  bench.visible = false;
  group.add(bench);

  const prop = (a: Actor, kind: PropKind): InstancedMesh => {
    let mesh = a.props.get(kind);
    if (!mesh) {
      const geo = propGeometry(kind, level === 'near').clone();
      geo.setAttribute(
        FUR_ATTRIBUTE,
        new InstancedBufferAttribute(new Float32Array([0xffffff, 0xffffff]), 2),
      );
      geo.setAttribute('iMotion', new InstancedBufferAttribute(new Float32Array(4), 4));
      geo.setAttribute(GAIT_ATTRIBUTE, new InstancedBufferAttribute(new Float32Array(GAIT_SIZE), GAIT_SIZE));
      mesh = new InstancedMesh(geo, figureMaterial, 1);
      mesh.setMatrixAt(0, new Matrix4());
      mesh.setColorAt(0, new Color(0x7a9cc6));
      mesh.frustumCulled = false;
      a.props.set(kind, mesh);
      a.fig.meshes.push(mesh);
      a.fig.group.add(mesh);
    }
    return mesh;
  };

  const camera = new PerspectiveCamera(16, 1, 0.05, 60);
  const labels = document.createElement('div');
  labels.style.cssText =
    'position:fixed;inset:0;pointer-events:none;font:11px/1.2 system-ui,sans-serif;color:#1c2a16';
  document.body.appendChild(labels);
  let labeled = '';

  return {
    group,
    cols,
    rows,
    text,
    draw(renderer, scene, setTime, width, height) {
      const cw = width / cols;
      const ch = height / rows;
      const key = `${width}x${height}`;
      if (key !== labeled) {
        labeled = key;
        labels.replaceChildren(
          ...cells.map((c, i) => {
            const d = document.createElement('div');
            d.textContent = c.label;
            d.style.cssText = `position:absolute;left:${(i % cols) * cw + 5}px;top:${Math.floor(i / cols) * ch + 4}px`;
            return d;
          }),
        );
      }
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setScissorTest(true);
      cells.forEach((c, i) => {
        // (A still sheet of moving cells shows each at its own moment, `&t=` seconds in.)
        const now =
          c.live && (q.get('clip') === '1' || q.has('t'))
            ? c.live(q.get('clip') === '1' ? clip.t : Number(q.get('t')))
            : c.shot;
        const shots = Array.isArray(now) ? now : [now];
        const s = shots[0]!;
        actors.forEach((a, k) => (a.fig.group.visible = shots.some((x) => x.who === k)));
        bench.visible = shots.some((x) => x.bench);
        for (const x of shots) {
          const a = actors[x.who]!;
          for (const [kind, mesh] of a.props) mesh.visible = kind === x.prop;
          if (x.prop) prop(a, x.prop).visible = true;
          a.fig.group.position.set(x.x, x.y, x.z);
          a.fig.group.rotation.set(x.lean, x.yaw, x.roll, 'YXZ');
          a.fig.group.scale.set(a.scale[0] * x.sxz, a.scale[1] * x.sy, a.scale[2] * x.sxz);
          a.fig.pose(x.motion, x.phase, x.hold + 4 * x.kind, x.gait);
        }
        setTime(s.time);
        const v = c.view;
        const ty = Number(q.get('high') ?? 0.235);
        const dist = v.dist * zoom;
        const flat = Math.cos(v.pitch) * dist;
        const cx = c.at?.x ?? s.x;
        const cz = c.at?.z ?? s.z;
        camera.position.set(
          cx + Math.sin(v.yaw) * flat,
          ty + Math.sin(v.pitch) * dist,
          cz + Math.cos(v.yaw) * flat,
        );
        camera.lookAt(cx, ty, cz);
        const x = (i % cols) * cw;
        const y = height - (Math.floor(i / cols) + 1) * ch;
        renderer.setViewport(x, y, cw, ch);
        renderer.setScissor(x, y, cw, ch);
        renderer.render(scene, camera);
      });
      renderer.setScissorTest(false);
    },
  };
}
