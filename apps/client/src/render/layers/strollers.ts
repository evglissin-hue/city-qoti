// The two of you out for the evening (docs/spec/23-two-at-the-table.md, 3): figures of the residents' own
// kit at the near level, walking with the gait the whole town walks with, a lantern each whose light lies
// on the street, the walls and whoever you pass. Whoever came along on a walk of one is drawn here too, as
// the resident they are, so the pair keeps step. Where everybody is comes of the way and the tick
// (render/strollScene.ts); nothing here is sent or kept.
import {
  ShapeBuilder,
  bindResidentMaterial,
  bodyGeometry,
  createResidentMaterial,
  extraGeometry,
  hatMatrix,
  HAND_R,
  headGeometry,
  headMatrix,
  headTint,
  MOTION,
  packFur,
  packScale,
  packShape,
  residentLook,
  ridesHead,
  STAND_HIP,
  WALK_HELD,
  type Gait,
} from '@qoti/art';
import { WALK } from '@qoti/content';
import type { LifeStage, SeatId } from '@qoti/sim';
import type { Vector2 } from 'three';
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type PerspectiveCamera,
} from 'three';
import { surfaceAt } from '../../audio/footsteps';
import { wetDamp } from '../../audio/street';
import { founderLook, type FigureLook } from '../founderLook';
import {
  gaitMotion,
  gaitStep,
  gaitTraits,
  newBodyPose,
  newGaitFrame,
  newGaitState,
  poseBody,
  SEAT_DROP,
  seatedAs,
  type ActOptions,
  type GaitInput,
  type GaitState,
  type Person,
  type RigMotion,
} from '../gait';
import { kitLamp, type LightDisc } from '../lightMap';
import { lookInput } from '../lookInput';
import { kitUniforms } from '../material';
import { SIGHT_HEIGHT, StrollScene, type Stroller } from '../strollScene';
import { registerSoundSpots } from '../soundSpots';
import { groundY } from '../surface';
import { dressFor, FIGURE_SCALE, Pool, type WalkersOut } from './agents';
import type { DogCompany } from './pets';
import { lampShades } from './lampShades';
import type { LayerContext, RenderLayer } from './types';

/** A lantern's pool of light: warm, and wide enough for two people to walk in. */
const LIGHT = { radius: 3.1, color: 0xffc46e, intensity: 0.95 } as const;
/** How far over the street a lantern hangs from a walker's hand (tiles), about. */
const HANGS = 0.115;
/** How far a lantern goes before its light is drawn again (tiles). */
const LIGHT_STEP = 0.02;
/** How bright it is in the hand by day and by night. */
const DAY_SHARE = 0.25;

export interface StrollersLayer extends RenderLayer, WalkersOut, DogCompany {
  readonly walk: StrollScene;
  /** The seat whose eyes these are, or null while nobody on this screen is out: its own figure is always drawn. */
  setOwn(seat: SeatId | null): void;
  /** Which of the walk's sights this seat is looking at, or -1. */
  setLooked(i: number): void;
}

interface Body {
  key: string;
  /** Known by: a resident's id, or a number of their own for the two of you. */
  id: number;
  stage: LifeStage;
  look: FigureLook;
  /** What their walk goes by (render/gait.ts), as the town's own streets have it. */
  person: Person;
  g: GaitState;
  seen: number;
  /** Holds a lantern, and one whose light lies on the street. */
  lit: boolean;
  bright: boolean;
  /** Where the lantern hangs, this frame. */
  lamp: Vector3;
}

/** Where a figure is this frame and what it is about. */
interface Standing {
  x: number;
  z: number;
  heading: number;
  walking: boolean;
  sit: number;
  seatY: number;
  shown: number;
  running?: boolean;
  /** 0 to 1 through a wave, or -1. */
  wave?: number;
}

function glowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 63);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.12, 'rgba(255,240,205,0.62)');
    grad.addColorStop(0.35, 'rgba(255,205,130,0.2)');
    grad.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

function blobTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#8a8a8a');
    grad.addColorStop(1, '#000000');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(c);
}

/** A catch of light at something there is to notice: a small star that comes and goes. */
function starTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const soft = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    soft.addColorStop(0, 'rgba(255,252,240,1)');
    soft.addColorStop(0.16, 'rgba(255,244,210,0.55)');
    soft.addColorStop(0.5, 'rgba(255,224,160,0.12)');
    soft.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,250,232,0.95)';
    for (const [w, h] of [
      [30, 1.7],
      [1.7, 30],
      [11, 1.3],
      [1.3, 11],
    ] as const) {
      g.beginPath();
      g.ellipse(32, 32, w, h, w === h ? 0 : 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return new CanvasTexture(c);
}

/** The tags of whoever came along: plain brown paper. */
const COMPANY = 0xb99a6a;
const WOOD = 0x8a6a48;
const PAPER = 0xf6ecd6;
const STRING = 0xd8c9a8;

/** The tags of what was noticed, each on a peg by the thing itself, in its seat's color; all in one piece. */
function tagGeometry(
  tags: readonly { x: number; y: number; z: number; color: number; lean: number }[],
): BufferGeometry {
  const s = new ShapeBuilder();
  for (const t of tags) {
    const y = t.y - SIGHT_HEIGHT;
    s.cylinder(t.x, t.z, 0.011, 0.008, y, y + 0.34, WOOD, 5);
    // The string's loop, and the tag it holds: colored paper with a cream edge and a hole.
    s.box(t.x - 0.004, y + 0.27, t.z - 0.004, t.x + 0.004, y + 0.33, t.z + 0.004, STRING);
    const w = 0.052;
    const dx = Math.cos(t.lean) * w;
    const dz = Math.sin(t.lean) * w;
    const e = 0.004;
    for (const [k, color, h0, h1] of [
      [1, PAPER, 0.135, 0.285],
      [0.82, t.color, 0.148, 0.272],
    ] as const) {
      const g = k === 1 ? e : e * 1.7;
      s.box(
        t.x - Math.abs(dx) * k - g * Math.abs(Math.sin(t.lean)),
        y + h0,
        t.z - Math.abs(dz) * k - g * Math.abs(Math.cos(t.lean)),
        t.x + Math.abs(dx) * k + g * Math.abs(Math.sin(t.lean)),
        y + h1,
        t.z + Math.abs(dz) * k + g * Math.abs(Math.cos(t.lean)),
        color,
      );
    }
  }
  return s.build();
}

/** Figures at once: the two of you, two children, and a street that has come to its doors. */
const MOST = 20;
/** They walk this share of the last of the way to a seat, and go down into it over the rest. */
const TO_THE_SEAT = 0.4;
/** Lanterns with a glow of their own, and those of a street whose light lies on the ground. */
const GLOWS = 14;
const DOOR_LIGHTS = 8;
const DOOR_RADIUS = 1.7;
const GLINTS = 5;
/** Somebody with nothing in their hands, who may wave. */
const HANDS_FREE: ActOptions = { hands: true, hat: false, fidget: 1, dull: false };
/** Hearts from which somebody raises a hand to you in the street, and how near you have to come (tiles). */
const GREET_HEARTS = 1;
const GREET_REACH = 1.9;

export function strollersLayer(): StrollersLayer {
  let ctx: LayerContext | null = null;
  let scene: StrollScene | null = null;
  let own: SeatId | null = null;
  const material = createResidentMaterial();
  const nearMaterial = createResidentMaterial(undefined, undefined, true);
  const time = material.userData.time as { value: number };
  const nearTime = nearMaterial.userData.time as { value: number };
  const nearRange = nearMaterial.userData.near as { value: Vector2 };
  const pools = new Map<string, Pool>();
  const bodies = new Map<string, Body>();
  let clock = 0;
  let serial = 0;
  let shown = false;
  /** The step of the way as last drawn, and when it last moved on: nobody's feet are heard on a stopped clock. */
  let wentTo = 0;
  let wentAt = -1;
  let offSpots: (() => void) | null = null;
  let shadows: InstancedMesh | null = null;
  let glow: Mesh[] = [];
  let glowMaterial: MeshBasicMaterial | null = null;
  let glints: Mesh[] = [];
  let tags: Mesh | null = null;
  let tagKey = '';
  /** Which of the walk's sights is looked at (layers draw it brighter), or -1. */
  let looked = -1;
  const textures: CanvasTexture[] = [];

  const gf = newGaitFrame();
  const rig: RigMotion = { motion: 0, phase: 0, kind: 0 };
  const pose = newBodyPose();
  const gin: GaitInput = {
    id: 0,
    x: 0,
    z: 0,
    fresh: false,
    simMoving: false,
    free: true,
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
  };
  const m = new Matrix4();
  const headM = new Matrix4();
  const hatM = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const s = new Vector3();
  const eye = new Vector3();
  const discs: LightDisc[] = [];
  const at: Standing = {
    x: 0,
    z: 0,
    heading: 0,
    walking: false,
    sit: 0,
    seatY: 0,
    shown: 1,
    running: false,
    wave: -1,
  };
  const room: { x: number; z: number; heading: number }[] = [];
  /** Who has said good evening on this walk already. */
  const greeted = new Set<number>();

  function pool(key: string, make: () => BufferGeometry): Pool {
    let pl = pools.get(key);
    if (!pl) {
      const g = make();
      pl = new Pool(ctx!.scene, g, g.hasAttribute('grow') ? nearMaterial : material, MOST);
      pools.set(key, pl);
    }
    return pl;
  }

  /** Somebody of the town, as they look about it, with a lantern in the hand or without. */
  function residentFigure(id: number, winter: boolean, raining: boolean, lit: boolean): FigureLook | null {
    const r = ctx!.mirror.residents.get(id);
    if (!r) return null;
    const look = residentLook(lookInput(ctx!.mirror, r));
    dressFor(look, id, 0, winter, raining);
    look.extras = look.extras.filter((x) => x.kind !== 'lantern' && x.kind !== 'staff');
    if (lit) look.extras.push({ kind: 'lantern', color: 0x3b3229 });
    const [beard, mustache, crown] = headTint(look);
    return {
      cloth: new Color(look.cloth),
      bodySkin: packFur(new Color(look.skin), look.sleeves),
      bodyLegs: packFur(new Color(look.legs), look.vest),
      skinTint: packFur(new Color(look.skin)),
      hairTint: packFur(new Color(look.hair)),
      headColor: new Color(beard, mustache, crown),
      headAt: headMatrix(look),
      hatAt: hatMatrix(look),
      headPack: packScale(look.headScale),
      shapePack: packShape(look.shape),
      hatPack: packScale(look.hatScale),
      hairStyle: look.hairStyle,
      scale: look.scale,
      extras: look.extras.map((x) => ({ kind: x.kind, color: new Color(x.color), head: ridesHead(x.kind) })),
      seed: (id % 400) / 10,
    };
  }

  /** The body kept for somebody, made as they come on. */
  function bodyFor(
    key: string,
    id: number,
    stage: Body['stage'],
    f: Standing,
    make: () => FigureLook | null,
  ): Body | null {
    const known = bodies.get(key);
    if (known) return known;
    const look = make();
    if (!look) return null;
    const b: Body = {
      key,
      id,
      stage,
      look,
      person: personOf(id, look),
      g: newGaitState(f.x, f.z, f.heading),
      seen: -9,
      lit: look.extras.some((x) => x.kind === 'lantern'),
      bright: true,
      lamp: new Vector3(),
    };
    bodies.set(key, b);
    return b;
  }

  function weatherNow(): { winter: boolean; raining: boolean } {
    const today = ctx!.mirror.weather.value?.today;
    return {
      winter: (ctx!.env?.snow.value ?? 0) > 0.4,
      raining: today === 'rain' || today === 'storm',
    };
  }

  function bodyOf(f: Stroller): Body | null {
    const { winter, raining } = weatherNow();
    if ('resident' in f.who) return residentBody(f.who.resident, f, true);
    const seat = f.who.seat;
    const row = ctx!.mirror.seats.value.find((x) => x.seat === seat);
    const name = row?.name ?? '';
    const color = row?.color ?? 0xd9822b;
    return bodyFor(`seat:${seat}:${name}:${color}:${winter}:${raining}`, 900_001 + seat, 'adult', f, () =>
      founderLook(seat, name, color, winter, raining),
    );
  }

  function residentBody(id: number, f: Standing, lit: boolean): Body | null {
    const { winter, raining } = weatherNow();
    const stage = ctx!.mirror.residents.get(id)?.stage ?? 'adult';
    return bodyFor(`resident:${id}:${winter}:${raining}:${lit}`, id, stage, f, () =>
      residentFigure(id, winter, raining, lit),
    );
  }

  function drawFigure(f: Standing, b: Body, dt: number, i: number): void {
    const { look } = b;
    const k = FIGURE_SCALE * (0.6 + 0.4 * f.shown);
    const kx = look.scale[0] * k;
    const ky = look.scale[1] * k;
    const kz = look.scale[2] * k;
    gin.id = b.id;
    gin.x = f.x;
    gin.z = f.z;
    gin.fresh = b.seen < serial - 1;
    gin.simMoving = f.walking;
    gin.free = f.sit < TO_THE_SEAT;
    gin.heading = f.heading;
    gin.lookHeading = f.heading;
    gin.scaleY = ky;
    gin.scaleZ = kz;
    gin.traits = traitsOf(b.id, b.stage, b.person);
    gin.running = f.running === true;
    gin.waveU = f.wave ?? -1;
    gin.act = f.wave === undefined ? null : HANDS_FREE;
    gin.clock = clock;
    gaitStep(b.g, gin, dt, gf);
    b.seen = serial;
    const ground = groundY(ctx!.mirror, f.x, f.z);
    let motion: number;
    let phase: number;
    let kind: number;
    let gait: Readonly<Gait> = gf.gait;
    if (gin.free) {
      gaitMotion(gf, false, false, b.lit ? WALK_HELD.right : 0, rig);
      motion = rig.motion;
      phase = rig.phase;
      kind = rig.kind;
      e.set(gf.lean, gf.yaw, gf.roll);
      p.set(f.x, ground + gf.y, f.z);
      s.set(kx * gf.sxz, ky * gf.sy, kz * gf.sxz);
    } else {
      // Each sits in a way of their own, and goes down into it as they come to the seat (the rig eases by the damp).
      motion = MOTION.sit;
      phase = seatedAs(b.id, b.stage, b.person, false);
      kind = 0;
      poseBody(motion, kind, phase, clock, look.seed, 0, false, false, pose);
      const down = (f.sit - TO_THE_SEAT) / (1 - TO_THE_SEAT);
      const leg = b.g.stood === 0 ? 1 : b.g.stood;
      gf.gait.damp = 1 - down;
      gf.gait.from = down < 1 ? leg : 0;
      gait = gf.gait;
      e.set(
        gf.lean + (pose.lean - 0.06 - gf.lean) * down,
        f.heading + pose.turn,
        pose.roll * down + leg * STAND_HIP.tilt * (1 - down),
      );
      p.set(f.x, ground + pose.y + (f.seatY - SEAT_DROP * ky) * down, f.z);
      s.set(kx * pose.sxz, ky * pose.sy, kz * pose.sxz);
    }
    q.setFromEuler(e);
    m.compose(p, q, s);
    headM.multiplyMatrices(m, look.headAt);
    hatM.multiplyMatrices(m, look.hatAt);
    const held = 4 * kind;
    pool('body', () => bodyGeometry('near')).pushTints(
      m,
      look.cloth,
      look.bodySkin,
      look.bodyLegs,
      motion,
      phase,
      look.seed,
      held,
      gait,
      look.shapePack,
    );
    pool(`head:${look.hairStyle}`, () => headGeometry(look.hairStyle, 'near')).pushTints(
      headM,
      look.headColor,
      look.skinTint,
      look.hairTint,
      motion,
      phase,
      look.seed,
      held,
      gait,
      look.headPack,
    );
    for (const x of look.extras)
      pool(`extra:${x.kind}`, () => extraGeometry(x.kind, 'near')).pushTints(
        x.head ? hatM : m,
        x.color,
        look.skinTint,
        look.hairTint,
        motion,
        phase,
        look.seed,
        held,
        gait,
        x.head ? look.headPack : look.shapePack,
        x.head ? look.hatPack : 0,
      );
    // The lantern hangs from the hand that the walk keeps still.
    b.lamp.set(HAND_R[0] - 0.003, HAND_R[1] - 0.036, HAND_R[2] + 0.004).applyMatrix4(m);
    // By a street lamp's light they have a long one too, that swings round them as they pass it.
    lampShades(ctx!.mirror).push(f.x, ground, f.z, 0.29 * kx, 0.052 * kx);
    if (shadows) {
      const r = 0.25 * kx;
      m.makeScale(r, 1, r).setPosition(f.x, ground + 0.012, f.z);
      shadows.setMatrixAt(i, m);
    }
  }

  const traits = new Map<number, GaitInput['traits']>();
  function traitsOf(id: number, stage: Body['stage'], who: Readonly<Person>): GaitInput['traits'] {
    let t = traits.get(id);
    if (!t) traits.set(id, (t = gaitTraits(id, stage, who)));
    return t;
  }

  /** What somebody's walk goes by: a resident's build and whether they are a woman, and what they have on. */
  function personOf(id: number, look: FigureLook): Person {
    const r = ctx!.mirror.residents.get(id);
    const own = r ? residentLook(lookInput(ctx!.mirror, r)) : null;
    return {
      ...(own ? { woman: own.woman, build: own.build } : {}),
      skirt: look.extras.some((x) => x.kind === 'skirt'),
      apron: look.extras.some((x) => x.kind === 'apron'),
    };
  }

  /**
   * The lanterns' light on the street, and a glow round each. The street's is drawn again only as a lantern
   * has gone a little way: a flame may tremble, but a street that trembles is never at rest, and the picture
   * would not settle while the two of you stand and look.
   */
  function lampLight(night: number): void {
    const k = Math.round((DAY_SHARE + (1 - DAY_SHARE) * night) * 24) / 24;
    let i = 0;
    let g = 0;
    let doors = 0;
    for (const b of bodies.values()) {
      if (b.seen !== serial || !b.lit) continue;
      // A street at its doors: the nearest of them light the ground they stand on, all of them glow.
      if (b.bright || doors++ < DOOR_LIGHTS) {
        const was = discs[i];
        const radius = b.bright ? LIGHT.radius : DOOR_RADIUS;
        const intensity = LIGHT.intensity * k * (b.bright ? 1 : 0.7);
        if (
          !was ||
          Math.hypot(was.x - b.lamp.x, was.z - b.lamp.z) > LIGHT_STEP ||
          was.intensity !== intensity ||
          was.radius !== radius
        )
          // (It hangs low, so whatever one passes throws a long shadow from it, and the shadows go by.)
          discs[i] = {
            x: b.lamp.x,
            z: b.lamp.z,
            radius,
            color: LIGHT.color,
            intensity,
            high: HANGS * 1.5,
          };
        i++;
      }
      const halo = glow[g];
      if (!halo) continue;
      g++;
      const flicker =
        1 + Math.sin(clock * 7.3 + b.look.seed) * 0.03 + Math.sin(clock * 12.7 + b.look.seed * 3) * 0.025;
      halo.visible = true;
      halo.position.copy(b.lamp);
      halo.quaternion.copy((ctx!.camera as PerspectiveCamera).quaternion);
      halo.scale.setScalar((0.34 + 0.3 * night) * flicker);
    }
    discs.length = i;
    for (; g < glow.length; g++) glow[g]!.visible = false;
    if (glowMaterial) glowMaterial.opacity = 0.35 + 0.5 * night;
    ctx!.env?.lightWriter.set('strollers', discs);
  }

  /** The catches of light ahead, each at the thing itself, brightening as you come to it. */
  function shine(): void {
    const w = scene!.walk;
    const step = scene!.step;
    const noticed = ctx!.mirror.walk.value?.noticed ?? [];
    let i = 0;
    if (w && own !== null)
      for (const [k, s] of w.sights.entries()) {
        const off = Math.abs(s.at - step);
        if (i >= glints.length || off > WALK.notice || !scene!.canSee(s)) continue;
        if (noticed.some((n) => !n.done && n.kind === s.kind && n.subject === s.subject)) continue;
        const g = glints[i++]!;
        const at = scene!.sightPoint(s);
        const near = 1 - Math.max(0, off - 2) / (WALK.notice - 2);
        const beat = 0.5 + 0.5 * Math.sin(clock * 2.1 + s.tile * 1.7);
        const on = k === looked ? 1 : 0.35 + 0.65 * beat * beat;
        g.visible = true;
        g.position.set(at.x, at.y + 0.04, at.z);
        g.quaternion.copy((ctx!.camera as PerspectiveCamera).quaternion);
        g.rotateZ(clock * 0.15 + s.tile);
        g.scale.setScalar((k === looked ? 0.3 : 0.15 + 0.12 * beat) * (0.5 + 0.5 * near));
        (g.material as MeshBasicMaterial).opacity = on * near;
      }
    for (; i < glints.length; i++) glints[i]!.visible = false;
  }

  /** Puts a tag by everything noticed that still waits, and takes them up as it is put right. */
  function setTags(): boolean {
    const v = ctx!.mirror.walk.value;
    const waiting = v?.noticed.filter((n) => !n.done) ?? [];
    const key = waiting.map((n) => `${n.id}:${n.tile}:${n.by}`).join(',');
    if (key === tagKey) return false;
    tagKey = key;
    if (tags) {
      ctx!.scene.remove(tags);
      tags.geometry.dispose();
      tags = null;
    }
    if (waiting.length === 0) return true;
    const seats = ctx!.mirror.seats.value;
    tags = new Mesh(
      tagGeometry(
        waiting.map((n) => ({
          ...scene!.sightPoint(n),
          color: n.by === -1 ? COMPANY : (seats.find((s) => s.seat === n.by)?.color ?? COMPANY),
          lean: ((n.tile * 37) % 60) / 100 - 0.3,
        })),
      ),
      ctx!.material,
    );
    tags.castShadow = false;
    tags.userData.noCast = true;
    ctx!.scene.add(tags);
    return true;
  }

  return {
    id: 'strollers',
    motion: 'moving',
    get walk() {
      return scene!;
    },
    get companion() {
      return scene?.walk?.companion ?? 0;
    },
    room() {
      room.length = 0;
      const folk = scene?.folk;
      const line = scene?.line;
      if (!folk?.length || !line) return room;
      const mid = line.at(scene!.step);
      room.push({ x: mid.x, z: mid.z, heading: mid.heading });
      // And whoever looks over your shoulder: nobody stands in front of the lens.
      if (own !== null) {
        const c = (ctx!.camera as PerspectiveCamera).position;
        const near = Math.hypot(c.x - mid.x, c.z - mid.z);
        if (near < 4) room.push({ x: c.x, z: c.z, heading: Math.atan2(mid.x - c.x, mid.z - c.z) });
      }
      return room;
    },
    lens() {
      if (own === null || !scene?.folk.length) return null;
      const c = (ctx!.camera as PerspectiveCamera).position;
      const mid = scene.line?.at(scene.step);
      return mid && Math.hypot(c.x - mid.x, c.z - mid.z) < 4 ? eye.set(c.x, c.y, c.z) : null;
    },
    kept: () => scene?.kept ?? [],
    dogWith: (household) => scene?.dogWith(household) ?? null,
    greeting(id, x, z) {
      const folk = scene?.folk;
      if (!folk?.length || greeted.has(id)) return null;
      const r = ctx!.mirror.residents.get(id);
      if (!r || r.bond < GREET_HEARTS) return null;
      let best = GREET_REACH;
      let to: number | null = null;
      for (const f of folk) {
        const d = Math.hypot(f.x - x, f.z - z);
        if (d >= best) continue;
        best = d;
        to = Math.atan2(f.x - x, f.z - z);
      }
      if (to !== null) greeted.add(id);
      return to;
    },
    setOwn(seat) {
      own = seat;
    },
    setLooked(i) {
      looked = i;
    },
    init(c) {
      ctx = c;
      scene = new StrollScene(c.mirror);
      // Your own feet, and whoever walks beside you, on whatever you are walking on.
      offSpots = registerSoundSpots('strollers', () => {
        if (own === null || !scene || clock - wentAt > 0.5) return [];
        const damp = wetDamp(c.mirror.weather.value?.today);
        const snow = (c.env?.snow.value ?? 0) > 0.4;
        return scene.folk
          .filter((f) => f.walking)
          .map((f, i) => {
            const on = surfaceAt(c.mirror, f.x, f.z, snow);
            return {
              key: `strollers:${i}:${on}`,
              sound: `steps-${on}`,
              x: f.x,
              z: f.z,
              play: 'loop' as const,
              gain: ('seat' in f.who && f.who.seat === own ? 0.42 : 0.3) * damp,
              range: 8,
              priority: 3,
            };
          });
      });
      nearRange.value.set(6, 9);
      if (c.env) {
        bindResidentMaterial(material, kitUniforms(c.env), kitLamp(c.env));
        bindResidentMaterial(nearMaterial, kitUniforms(c.env), kitLamp(c.env));
      }
      const blob = blobTexture();
      const halo = glowTexture();
      textures.push(blob, halo);
      shadows = new InstancedMesh(
        new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({
          color: 0x1e2a1a,
          alphaMap: blob,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
        MOST,
      );
      shadows.instanceMatrix.setUsage(DynamicDrawUsage);
      shadows.frustumCulled = false;
      shadows.renderOrder = 1;
      shadows.count = 0;
      shadows.userData.noCast = true;
      c.scene.add(shadows);
      glowMaterial = new MeshBasicMaterial({
        map: halo,
        color: 0xffc878,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      });
      // The glow is a card turned to the eye, and its lower half goes into the street: it is let fade before it
      // gets there, or the light at one's feet is cut off along a line.
      glowMaterial.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vRise;')
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nvRise = (modelMatrix * vec4(transformed, 1.0)).y - modelMatrix[3].y;',
          );
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vRise;')
          .replace(
            '#include <opaque_fragment>',
            `diffuseColor.a *= smoothstep(${(-HANGS).toFixed(3)}, 0.0, vRise);\n#include <opaque_fragment>`,
          );
      };
      const quad = new PlaneGeometry(1, 1);
      const star = starTexture();
      textures.push(star);
      glints = Array.from({ length: GLINTS }, () => {
        const g = new Mesh(
          quad,
          new MeshBasicMaterial({
            map: star,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
          }),
        );
        g.visible = false;
        g.frustumCulled = false;
        g.renderOrder = 7;
        g.userData.noCast = true;
        c.scene.add(g);
        return g;
      });
      glow = Array.from({ length: GLOWS }, () => {
        const g = new Mesh(quad, glowMaterial!);
        g.visible = false;
        g.frustumCulled = false;
        g.renderOrder = 6;
        g.userData.noCast = true;
        c.scene.add(g);
        return g;
      });
    },
    update() {},
    frame(dt) {
      if (!ctx || !scene) return false;
      clock += dt;
      time.value = clock;
      nearTime.value = clock;
      serial++;
      const folk = scene.folk;
      const tagged = setTags();
      for (const pl of pools.values()) pl.n = 0;
      if (folk.length === 0) {
        if (!shown) return tagged;
        shown = false;
        for (const pl of pools.values()) pl.finish();
        if (shadows) shadows.count = 0;
        for (const g of glow) g.visible = false;
        for (const g of glints) g.visible = false;
        bodies.clear();
        greeted.clear();
        ctx.env?.lightWriter.clear('strollers');
        return true;
      }
      shown = true;
      if (Math.abs(scene.step - wentTo) > 1e-5) wentAt = clock;
      wentTo = scene.step;
      let i = 0;
      for (const f of folk) {
        const b = bodyOf(f);
        if (b) drawFigure(f, b, dt, i++);
      }
      for (const c of scene.company) {
        if (i >= MOST) break;
        at.x = c.x;
        at.z = c.z;
        at.heading = c.heading;
        at.walking = c.walking;
        at.running = c.running;
        at.wave = c.wave;
        at.shown = c.shown;
        const b = residentBody(c.id, at, c.lit);
        if (!b) continue;
        b.bright = false;
        drawFigure(at, b, dt, i++);
      }
      for (const pl of pools.values()) pl.finish();
      if (shadows) {
        shadows.count = i;
        shadows.instanceMatrix.needsUpdate = true;
      }
      lampLight(ctx.env?.night.value ?? 0);
      shine();
      return true;
    },
    glowing: () => shown && (ctx?.env?.night.value ?? 0) > 0.2,
    dispose() {
      offSpots?.();
      offSpots = null;
      for (const pl of pools.values()) pl.dispose();
      pools.clear();
      if (shadows) {
        ctx?.scene.remove(shadows);
        shadows.geometry.dispose();
        (shadows.material as MeshBasicMaterial).dispose();
        shadows.dispose();
      }
      for (const g of [...glow, ...glints]) ctx?.scene.remove(g);
      for (const g of glints) (g.material as MeshBasicMaterial).dispose();
      glow[0]?.geometry.dispose();
      glow = [];
      glints = [];
      if (tags) {
        ctx?.scene.remove(tags);
        tags.geometry.dispose();
        tags = null;
      }
      glowMaterial?.dispose();
      for (const t of textures) t.dispose();
      ctx?.env?.lightWriter.clear('strollers');
      shadows = null;
      material.dispose();
      nearMaterial.dispose();
      ctx = null;
      scene = null;
    },
  };
}
