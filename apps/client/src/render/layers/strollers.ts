// The two of you out for the evening (docs/spec/23-two-at-the-table.md, 3): figures of the residents' own
// kit at the near level, walking with the gait the whole town walks with, a lantern each whose light lies
// on the street, the walls and whoever you pass. Whoever came along on a walk of one is drawn here too, as
// the resident they are, so the pair keeps step. Where everybody is comes of the way and the tick
// (render/strollScene.ts); nothing here is sent or kept.
import {
  bindResidentMaterial,
  bodyGeometry,
  createResidentMaterial,
  extraGeometry,
  hatMatrix,
  HAND_R,
  headGeometry,
  headMatrix,
  headSwitches,
  MOTION,
  packFur,
  packScale,
  residentLook,
  ridesHead,
  WALK_HELD,
  type Gait,
} from '@qoti/art';
import type { SeatId } from '@qoti/sim';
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
  type GaitInput,
  type GaitState,
  type RigMotion,
} from '../gait';
import { kitLamp, type LightDisc } from '../lightMap';
import { lookInput } from '../lookInput';
import { kitUniforms } from '../material';
import { StrollScene, type Stroller } from '../strollScene';
import { groundY } from '../surface';
import { dressFor, FIGURE_SCALE, Pool } from './agents';
import type { LayerContext, RenderLayer } from './types';

/** A lantern's pool of light: warm, and wide enough for two people to walk in. */
const LIGHT = { radius: 3.1, color: 0xffc46e, intensity: 0.95 } as const;
/** How far a lantern goes before its light is drawn again (tiles). */
const LIGHT_STEP = 0.02;
/** How bright it is in the hand by day and by night. */
const DAY_SHARE = 0.25;

export interface StrollersLayer extends RenderLayer {
  readonly walk: StrollScene;
  /** The seat whose eyes these are, or null while nobody on this screen is out: its own figure is always drawn. */
  setOwn(seat: SeatId | null): void;
}

interface Body {
  key: string;
  look: FigureLook;
  g: GaitState;
  seen: number;
  own: boolean;
  /** Where the lantern hangs, this frame. */
  lamp: Vector3;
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

const MOST = 4;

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
  let shadows: InstancedMesh | null = null;
  let glow: Mesh[] = [];
  let glowMaterial: MeshBasicMaterial | null = null;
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
  const discs: LightDisc[] = [];

  function pool(key: string, make: () => BufferGeometry): Pool {
    let pl = pools.get(key);
    if (!pl) {
      const g = make();
      pl = new Pool(ctx!.scene, g, g.hasAttribute('grow') ? nearMaterial : material, MOST);
      pools.set(key, pl);
    }
    return pl;
  }

  /** Whoever came along, as they look about town, with a lantern in the hand. */
  function residentFigure(id: number, winter: boolean, raining: boolean): FigureLook | null {
    const r = ctx!.mirror.residents.get(id);
    if (!r) return null;
    const look = residentLook(lookInput(ctx!.mirror, r));
    dressFor(look, id, 0, winter, raining);
    look.extras = look.extras.filter((x) => x.kind !== 'lantern' && x.kind !== 'staff');
    look.extras.push({ kind: 'lantern', color: 0x3b3229 });
    const [beard, mustache, crown] = headSwitches(look.beard, look.bald);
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
      hatPack: packScale(look.hatScale),
      hairStyle: look.hairStyle,
      scale: look.scale,
      extras: look.extras.map((x) => ({ kind: x.kind, color: new Color(x.color), head: ridesHead(x.kind) })),
      seed: (id % 400) / 10,
    };
  }

  function bodyOf(f: Stroller): Body | null {
    const mirror = ctx!.mirror;
    const winter = (ctx!.env?.snow.value ?? 0) > 0.4;
    const today = mirror.weather.value?.today;
    const raining = today === 'rain' || today === 'storm';
    let key: string;
    let make: () => FigureLook | null;
    if ('seat' in f.who) {
      const seat = f.who.seat;
      const row = mirror.seats.value.find((x) => x.seat === seat);
      const name = row?.name ?? '';
      const color = row?.color ?? 0xd9822b;
      key = `seat:${seat}:${name}:${color}:${winter}`;
      make = () => founderLook(seat, name, color, winter);
    } else {
      const id = f.who.resident;
      key = `resident:${id}:${winter}:${raining}`;
      make = () => residentFigure(id, winter, raining);
    }
    let b = bodies.get(key);
    if (!b) {
      const look = make();
      if (!look) return null;
      b = {
        key,
        look,
        g: newGaitState(f.x, f.z, f.heading),
        seen: -9,
        own: false,
        lamp: new Vector3(),
      };
      bodies.set(key, b);
    }
    b.own = own !== null && 'seat' in f.who && f.who.seat === own;
    return b;
  }

  function drawFigure(f: Stroller, b: Body, dt: number, i: number): void {
    const { look } = b;
    const k = FIGURE_SCALE * (0.6 + 0.4 * f.shown);
    const kx = look.scale[0] * k;
    const ky = look.scale[1] * k;
    const kz = look.scale[2] * k;
    const id = 'seat' in f.who ? 900_001 + f.who.seat : f.who.resident;
    gin.id = id;
    gin.x = f.x;
    gin.z = f.z;
    gin.fresh = b.seen < serial - 1;
    gin.simMoving = f.walking;
    gin.free = f.sit < 0.4;
    gin.heading = f.heading;
    gin.lookHeading = f.heading;
    gin.scaleY = ky;
    gin.scaleZ = kz;
    gin.traits = traitsOf(id);
    gin.clock = clock;
    gaitStep(b.g, gin, dt, gf);
    b.seen = serial;
    const ground = groundY(ctx!.mirror, f.x, f.z);
    let motion: number;
    let phase: number;
    let kind: number;
    let gait: Readonly<Gait> = gf.gait;
    if (gin.free) {
      gaitMotion(gf, false, false, false, WALK_HELD.right, rig);
      motion = rig.motion;
      phase = rig.phase;
      kind = rig.kind;
      e.set(gf.lean, gf.yaw, gf.roll);
      p.set(f.x, ground + gf.y, f.z);
      s.set(kx * gf.sxz, ky * gf.sy, kz * gf.sxz);
    } else {
      motion = MOTION.sit;
      phase = 0;
      kind = 0;
      poseBody(motion, kind, phase, clock, look.seed, 0, false, false, pose);
      gait = gf.gait;
      e.set(pose.lean - 0.06, f.heading + pose.turn, pose.roll);
      p.set(f.x, ground + pose.y + (f.seatY - SEAT_DROP * ky) * f.sit, f.z);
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
        x.head ? look.headPack : 0,
        x.head ? look.hatPack : 0,
      );
    // The lantern hangs from the hand that the walk keeps still.
    b.lamp.set(HAND_R[0] - 0.003, HAND_R[1] - 0.036, HAND_R[2] + 0.004).applyMatrix4(m);
    if (shadows) {
      const r = 0.25 * kx;
      m.makeScale(r, 1, r).setPosition(f.x, ground + 0.012, f.z);
      shadows.setMatrixAt(i, m);
    }
  }

  const traits = new Map<number, GaitInput['traits']>();
  function traitsOf(id: number): GaitInput['traits'] {
    let t = traits.get(id);
    if (!t) traits.set(id, (t = gaitTraits(id, 'adult')));
    return t;
  }

  /**
   * The lanterns' light on the street, and a glow round each. The street's is drawn again only as a lantern
   * has gone a little way: a flame may tremble, but a street that trembles is never at rest, and the picture
   * would not settle while the two of you stand and look.
   */
  function lampLight(night: number): void {
    const k = Math.round((DAY_SHARE + (1 - DAY_SHARE) * night) * 24) / 24;
    let i = 0;
    for (const b of bodies.values()) {
      if (b.seen !== serial) continue;
      const was = discs[i];
      if (
        !was ||
        Math.hypot(was.x - b.lamp.x, was.z - b.lamp.z) > LIGHT_STEP ||
        was.intensity !== LIGHT.intensity * k
      )
        discs[i] = {
          x: b.lamp.x,
          z: b.lamp.z,
          radius: LIGHT.radius,
          color: LIGHT.color,
          intensity: LIGHT.intensity * k,
        };
      const g = glow[i++];
      if (!g) continue;
      const flicker =
        1 + Math.sin(clock * 7.3 + b.look.seed) * 0.03 + Math.sin(clock * 12.7 + b.look.seed * 3) * 0.025;
      g.visible = true;
      g.position.copy(b.lamp);
      g.quaternion.copy((ctx!.camera as PerspectiveCamera).quaternion);
      g.scale.setScalar((0.34 + 0.3 * night) * flicker);
    }
    discs.length = i;
    for (; i < glow.length; i++) glow[i]!.visible = false;
    if (glowMaterial) glowMaterial.opacity = 0.35 + 0.5 * night;
    ctx!.env?.lightWriter.set('strollers', discs);
  }

  return {
    id: 'strollers',
    motion: 'moving',
    get walk() {
      return scene!;
    },
    setOwn(seat) {
      own = seat;
    },
    init(c) {
      ctx = c;
      scene = new StrollScene(c.mirror);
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
      const quad = new PlaneGeometry(1, 1);
      glow = Array.from({ length: MOST }, () => {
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
      for (const pl of pools.values()) pl.n = 0;
      if (folk.length === 0) {
        if (!shown) return false;
        shown = false;
        for (const pl of pools.values()) pl.finish();
        if (shadows) shadows.count = 0;
        for (const g of glow) g.visible = false;
        bodies.clear();
        ctx.env?.lightWriter.clear('strollers');
        return true;
      }
      shown = true;
      let i = 0;
      for (const f of folk) {
        const b = bodyOf(f);
        if (b) drawFigure(f, b, dt, i++);
      }
      for (const pl of pools.values()) pl.finish();
      if (shadows) {
        shadows.count = i;
        shadows.instanceMatrix.needsUpdate = true;
      }
      lampLight(ctx.env?.night.value ?? 0);
      return true;
    },
    glowing: () => shown && (ctx?.env?.night.value ?? 0) > 0.2,
    dispose() {
      for (const pl of pools.values()) pl.dispose();
      pools.clear();
      if (shadows) {
        ctx?.scene.remove(shadows);
        shadows.geometry.dispose();
        (shadows.material as MeshBasicMaterial).dispose();
        shadows.dispose();
      }
      for (const g of glow) ctx?.scene.remove(g);
      glow[0]?.geometry.dispose();
      glow = [];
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
