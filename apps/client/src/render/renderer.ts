import { FIGURE_INK, type Season } from '@qoti/art';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentField,
  calendar,
  MAP_SIZE,
  TILE_FP,
  type SeatId,
  type WeatherKind,
} from '@qoti/sim';
import {
  Color,
  DirectionalLight,
  DepthTexture,
  DoubleSide,
  Euler,
  FloatType,
  Fog,
  HalfFloatType,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  SRGBColorSpace,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
  type Object3D,
} from 'three';
import { endpaperStill } from './endpaper';
import {
  CameraController,
  FOLLOW_NEAR,
  FOV,
  GAZE_LIFT,
  setFreeCamera,
  STREET_AT,
  STREET_DETAIL_CUT,
  streetShare,
  type CameraView,
} from '../input/camera';
import { STROLL, StrollCamera, type StrollFraming, type StrollPose } from '../input/stroll';
import { WalkTracker, type SimWay, type WalkPhase } from '../input/walk';

/** The agent frame's gaits that count as on the move, for the walk. */
const WALK_ANIMS: ReadonlySet<number> = new Set([
  AgentAnim.walk,
  AgentAnim.carry,
  AgentAnim.hop,
  AgentAnim.cart,
  AgentAnim.run,
]);
import type { Mirror } from '../state/mirror';
import type { CaptureOptions, EntityPick, Ghost, RenderApi, TilePick } from './api';
import { Ahead, type Coming } from './ahead';
import { bubblesFor, overlayKindFor } from './bubbles';
import { fpToWorld, levelY } from './coords';
import { groundY } from './surface';
import { applySeasonBlend, createWorldEnv, SEASONS, setPatternAnisotropy, type WorldEnv } from './env';
import { disposeLightMap, drawLightMap, lampQuality, resizeLightMap } from './lightMap';
import { CLEAR_WEATHER, easeWeather, seasonBlendAt, weatherLookFor, type WeatherLook } from './seasons';
import {
  layerFactories,
  type AgentsLayer,
  type BuildingsLayer,
  type CartsLayer,
  type CustomsLayer,
  type EffectsLayer,
  type GhostLayer,
  type HighlightArea,
  type OverlaysLayer,
  type PetsLayer,
  type PresenceLayer,
  type RenderLayer,
  type StrollersLayer,
} from './layers';
import type { StrollScene } from './strollScene';
import {
  StillCache,
  stillChange,
  stillKeyOf,
  type RefineContext,
  type StillChange,
  type StillKeyParts,
} from './cache';
import { GpuTimer } from './gpuTimer';
import { INK_LEAVES_OUT, InkPass, inkScale } from './ink';
import { layerRoot, MOVING_LAYER, STATIC_LAYER } from './layerTags';
import {
  airDayOf,
  CLOUD_SPEED,
  pinShower,
  cloudShadeAt,
  mistAt,
  rainbowAt,
  shaftsAt,
  sinceShower,
  skyCoverAt,
  weatherOfDay,
  type HoursWeather,
} from './air';
import {
  AIR,
  AIR_SUN,
  applyShower,
  applySun,
  CLOUD,
  CLOUD_SCALE,
  hazeFor,
  lightingAt,
  STREET_AIR,
  sunDiscAt,
  underCloud,
} from './lighting';
import { applyMoon, moonAt, moonDay, moonLightDir } from './moon';
import { applySnowLie } from './snowLie';
import { BOLT, thunderAt } from './storm';
import { windAt } from './wind';
import { eraEveningWarmth, LOOK_TONE_MAPPING, toneMapColor } from './look';
import { eraEveningAt } from './eraMoment';
import { createFigureMaterial, createWorldMaterial } from './material';
import { pickTileFromRay } from './picking';
import { setPen } from './pen';
import { smallPrint } from './smallPrint';
import { untilDeveloped } from './photoSave';
import { LeanFrame, type RestLens } from './post';
import { buildingDetailNow, closeUpNow, pixelRatios, QUALITY_PRESETS, type Quality } from './quality';
import {
  lensAperture,
  PHOTO_SAMPLES,
  refineAllFromUrl,
  refineGoal,
  refineJitter,
  refineOffFromUrl,
  SampleMeter,
  sampleProjection,
  SUN_DISC,
  type RefineGovernorInput,
  type RefineJitter,
} from './refine';
import { DynamicResolution } from './resolution';
import { shaderChecks } from './shaderChecks';
import {
  discDirection,
  halfFor,
  MAX_HALF,
  SampleSun,
  sampleShadowSize,
  ShadowCache,
  type ShadowView,
} from './shadows';
import { CaptureAccum, captureJitterIndices, captureSampleCount } from './captureAccum';
import { shadowContentDue, StaticRevisions } from './statics';

export type { Quality } from './quality';

/** Where a developed capture's sample sun fits its shadow frustum (`drawSample`'s `fit`). */
interface CaptureFit {
  center: Vector3;
  half: number;
  distance: number;
}

export interface RenderStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  /** Pixel ratio the frame is drawn at, after dynamic resolution. */
  pixelRatio: number;
  /**
   * GPU time per drawn frame in ms (an average of the last 30), from
   * `EXT_disjoint_timer_query_webgl2`; null where the browser has no GPU timer.
   */
  gpuMs: number | null;
  /**
   * What the last frame drew: `moving` (the whole scene), `still` (the static layers into the
   * still-frame cache, then as idle) or `idle` (the cache plus the moving layers). `sample` (a
   * sample of the developing picture folded into the cache, then as idle; none until V4A).
   */
  mode: 'moving' | 'still' | 'idle' | 'sample';
  /** Sun shadow map renders so far (cached shadows; the `?debug` overlay counts them). */
  shadowRenders: number;
  /** Still frames drawn so far (the still-frame cache drawn again). */
  stillRenders: number;
  /** The engine drawing; always `lean` since V1X retired the classic chain. */
  engine: Engine;
  /** Frames drawn so far (perf runs count modes per drawn frame). */
  drawn: number;
  /**
   * Samples folded into the still frame on screen (0 while moving, and 0 everywhere until V4A),
   * and the samples this rest develops to (`refineGoal`); settled once they are equal.
   */
  samples: number;
  sampleGoal: number;
  /** Why the last still frame was drawn (cache.ts `StillChange`), or null before the first. */
  stillChange: StillChange | null;
}

/** The engine drawing. V1X retired the classic chain (`?engine=classic`), so only the lean one. */
export type Engine = 'lean';

/** `?debug&dpr=2`: overrides the preset's cap on moving frames (to compare caps on one screen). */
function dprCapFromUrl(): number | undefined {
  const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const v = q.has('debug') ? Number(q.get('dpr') ?? NaN) : NaN;
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

/**
 * The Three.js scene for one valley. Draws on demand: when the camera moves or something changes.
 *
 * The lean renderer (docs/spec/20-architecture.md, Lean renderer): each drawn frame is one
 * scene pass into a float target, the quarter resolution blur chain and one final pass (post.ts).
 * While the camera moves the scene pass draws every layer; once it has rested for REST_MS the
 * static layers are drawn once into the still-frame cache (cache.ts) and each idle frame restores
 * them and draws only the moving layers. The sun's shadow map renders only when it has to
 * (shadows.ts), and dynamic resolution judges only moving frames (resolution.ts).
 */
/** How much of the fog stays on the ground while a tool is out. */
const WORKING_FOG = 0.3;
/** The paler air the far land hazes toward from the street, and how much of it (lighting.ts). */
const PALE_AIR = new Color(0xeef2f4);

/** The earliest light a valley's founding day shows (the hour of the lighting table). */
export const FIRST_LIGHT = 7.5;

/** Seconds the view takes down to the street when a walk sets off, and up again at the end of it. */
const STROLL_DOWN = 2.8;
const STROLL_UP = 1.8;
/** The near plane at the height of a hat, and how far ahead on the street a walk's picture is about (tiles). */
const STROLL_NEAR = 0.07;
/** And how far it looks through the leaves it stands in: not to the ground before it, nor to your back. */
const STROLL_THROUGH = 1.15;
const STROLL_BACK = 0.35;
const STROLL_FOCUS = 5;
/** Over a grown-up's hat, where a word of theirs hangs (tiles). */
const HEAD_ROOM = 0.56;
/** Where the room about the camera is felt for on a walk (tiles off its spot). */
const ELBOWS: readonly (readonly [number, number])[] = [
  [0.14, 0],
  [-0.14, 0],
  [0, 0.14],
  [0, -0.14],
];

export class Renderer implements RenderApi {
  readonly three: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 2000);
  readonly rig: CameraController;
  /** Which engine draws (only the lean one since V1X). */
  readonly engine: Engine = 'lean';
  readonly stats: RenderStats = {
    fps: 0,
    frameMs: 0,
    drawCalls: 0,
    triangles: 0,
    pixelRatio: 1,
    gpuMs: null,
    mode: 'moving',
    shadowRenders: 0,
    stillRenders: 0,
    engine: this.engine,
    drawn: 0,
    samples: 0,
    sampleGoal: 0,
    stillChange: null,
  };
  /** GPU time per drawn frame, where the browser offers a timer (`?debug` overlay, perf). */
  readonly gpuTimer: GpuTimer;
  /** The kit material every layer shares (material.ts), and its twin for beasts and birds. */
  private readonly material: MeshLambertMaterial;
  private readonly figures: MeshLambertMaterial;
  private readonly layers: RenderLayer[];
  /** Each render layer's root, and whether it is a moving layer. */
  private readonly roots: { root: Scene; moving: boolean }[] = [];
  private readonly hemi = new HemisphereLight(0xffffff, 0x444444, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1.5);
  private readonly fill = new DirectionalLight(0x9cc4ff, 0.4);
  private readonly night = { value: 0 };
  /** Shared look state for world layers (time, night, sky, ground lights, camera). */
  readonly env: WorldEnv;
  private quality: Quality = 'medium';
  /** The preset's pixel ratio for this screen; dynamic resolution scales it down when frames lag. */
  private basePixelRatio = 1;
  /** Moving frames aim at the close-up ratio (camera near the ground, or following). */
  private closeUp = false;
  private readonly resolution = ((): DynamicResolution => {
    const r = new DynamicResolution();
    const q = new URLSearchParams(location.search);
    r.enabled = !(q.has('debug') && q.has('fixedres'));
    return r;
  })();
  /** The lean frame graph (targets, blur chain, final pass). */
  private readonly lean: LeanFrame;
  /** The still-frame cache and the cached sun shadows. */
  private readonly still: StillCache;
  private readonly shadowCache = new ShadowCache();
  /** `?debug&dpr=2` overrides the moving cap (17-presentation.md, Quality presets). */
  private readonly dprCap = dprCapFromUrl();
  /** Bumped whenever the light changes (the still picture depends on it). */
  private lightRevision = 0;
  /** The key parts of the kept still frame, so the next one can say what changed. */
  private keptParts: StillKeyParts | null = null;
  /** `?debug&refine=0`, refinement off on this build (the before for the laptop tables). */
  private readonly refineOff = refineOffFromUrl(location.search);
  /** `?debug&refine=all`, the governor without the measured times (tests on software renderers). */
  private readonly refineAll = refineAllFromUrl(location.search);
  /** What the still-frame cache's `refine` draws a sample with. */
  private readonly refineContext: RefineContext;
  /** The GPU ms of sample frames (the governor's `sampleGpuMs`). */
  private readonly sampleMeter = new SampleMeter();
  /** A sample's own sun (inside its disc, or a part of the sky) and shadow map. */
  private readonly sampleSun = new SampleSun();
  private readonly sampleDir = new Vector3();
  private readonly sampleEye = new Vector3();
  private readonly sampleColor = new Color();
  /** Who makes what the beasts are drawn from in the moments between frames. */
  readonly ahead = new Ahead();
  /** The static-change counters (statics.ts): the still frame's and the shadow map's. */
  private readonly statics = new StaticRevisions();
  /** When shadows last rendered (ms). */
  private shadowAt = -Infinity;
  /** `statics.casters` when the shadow map last rendered. */
  private shadowStatic = -1;
  private viewDistance = 60;
  private readonly target = new Vector3();
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  /**
   * Smoothness: the canvas's client rect, measured once and dropped on a resize. The world's
   * labels (gap pins, blueprints, partners' names) project every frame after writing their own
   * transforms, so measuring the canvas each time forced a full page layout per label per frame.
   */
  private canvasRect: DOMRect | null = null;
  private readonly projected = new Vector3();
  private needsRender = true;
  private raf = 0;
  private last = performance.now();
  private frames = 0;
  private fpsWindow = performance.now();
  private lightHour = -1;
  /**
   * Debug only: `?debug&wind=0.9` pins the wind's gustiness, and `?debug&shower=15` puts a rain
   * day's shower end at that hour (render/air.ts), for shots of a gust and of the after-rain moments.
   */
  private readonly airPin = ((): { wind: number | null; shower: number | null } => {
    const q = new URLSearchParams(location.search);
    const num = (k: string): number | null => {
      const v = q.has('debug') && q.has(k) ? Number(q.get(k)) : NaN;
      return Number.isFinite(v) ? v : null;
    };
    return { wind: num('wind'), shower: num('shower') };
  })();

  /** Debug only (?debug&hour=19): pins the light to an hour for screenshots and look checks. */
  private hourOverride = ((): number | null => {
    const q = new URLSearchParams(location.search);
    const v = q.has('debug') ? Number(q.get('hour') ?? NaN) : NaN;
    return Number.isFinite(v) ? v : null;
  })();
  /**
   * Debug only: `?debug&season=autumn&day=3` pins the season's look and `&weather=storm` (or
   * `drought`, `frozen`) the weather's, for screenshots and look checks; the sim is untouched. (The
   * title pins its weather and its day here too, `pinWeather` and `pinDay`.)
   */
  private readonly lookOverride = ((): { season: number | null; day: number; weather: string | null } => {
    const q = new URLSearchParams(location.search);
    if (!q.has('debug')) return { season: null, day: 1, weather: null };
    const si = SEASONS.indexOf((q.get('season') ?? '') as Season);
    return {
      season: si >= 0 ? si : null,
      day: Math.max(1, Math.min(6, Number(q.get('day') ?? 3) || 3)),
      weather: q.get('weather'),
    };
  })();
  private readonly unsubscribe: () => void;
  private readonly resizeObserver: ResizeObserver;
  /** After each drawn frame: logs any shader program that failed to link (shaderChecks.ts). */
  private readonly checkLinks: () => void;

  constructor(
    private readonly container: HTMLElement,
    readonly mirror: Mirror,
    quality: Quality = 'medium',
  ) {
    this.env = createWorldEnv(this.camera);
    this.env.night = this.night;
    // Animation inside static layers runs on a clock of its own, which stops while the camera
    // rests so the still-frame cache stays true (docs/build/v1-wave-notes.md). Set before any
    // material or layer binds it.
    this.env.staticTime = { value: 0 };
    // Debug only: the env for shot scripts (stepping the sway's clock between frames).
    if (location.search.includes('debug')) (globalThis as { __qotiEnv?: WorldEnv }).__qotiEnv = this.env;
    // And a walk's framing, to try a lens or a height from the console.
    if (location.search.includes('debug'))
      (globalThis as { __qotiStroll?: StrollFraming }).__qotiStroll = STROLL;
    pinShower(this.airPin.shower);
    this.material = createWorldMaterial(this.env);
    this.figures = createFigureMaterial(this.env);
    // Only the final pass draws to the canvas, so it needs no antialiasing, depth or stencil;
    // multisampling lives on the scene target.
    this.three = new WebGLRenderer({
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    // Three's own shader check waits on the GPU process three more times per program; on a shared
    // software GPU each wait is a frame of the other page (shaderChecks.ts). Only with ?debug&shaders.
    this.checkLinks = shaderChecks(this.three, location.search);
    this.gpuTimer = new GpuTimer(this.three.getContext() as WebGL2RenderingContext);
    this.three.domElement.className = 'game-canvas';
    this.three.domElement.tabIndex = 0;
    this.three.toneMapping = LOOK_TONE_MAPPING;
    this.three.outputColorSpace = SRGBColorSpace;
    this.three.shadowMap.type = PCFShadowMap;
    this.three.shadowMap.autoUpdate = false;
    container.appendChild(this.three.domElement);
    // The sky layer's dome covers the whole view, so the scene has no background under it.
    this.scene.background = null;
    this.scene.fog = new Fog(0xcfe6ef, 120, 400);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.fill.position.set(-1, 0.6, -0.8);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill);
    // Layers draw on Three.js layer 1 (static) or 2 (moving); the camera and lights see both.
    for (const o of [this.camera, this.hemi, this.sun, this.fill]) {
      o.layers.enable(STATIC_LAYER);
      o.layers.enable(MOVING_LAYER);
    }
    this.still = new StillCache(this.scene, this.camera);
    this.lean = new LeanFrame(this.three, QUALITY_PRESETS.ultra.msaa);
    this.refineContext = {
      renderer: this.three,
      frame: this.lean,
      draw: (jitter, target) => this.drawSample(jitter, target),
      drawSky: (jitter, target) => this.drawSky(jitter, target),
    };
    this.lean.useEndpaper(this.env.endpaper);
    this.setQuality(quality);
    this.rig = new CameraController(this.camera, mirror, this.three.domElement);

    this.layers = layerFactories.map((make) => make());
    for (const layer of this.layers) {
      // Each layer adds to a root of its own, which tags what it holds static or moving, and
      // its invalidate says which kind of layer changed.
      const root = layerRoot(layer);
      const moving = layer.motion === 'moving';
      this.scene.add(root);
      this.roots.push({ root, moving });
      layer.init({
        scene: root,
        mirror,
        material: this.material,
        figures: this.figures,
        invalidate: () =>
          moving ? this.invalidate() : this.invalidateStatic(layer.id, layer.shadowless === true),
        camera: this.camera,
        env: this.env,
        ahead: this.ahead,
      });
    }
    this.layer<EffectsLayer>('effects').setSmoke(QUALITY_PRESETS[quality].ambientMotion);
    this.layer<AgentsLayer>('agents').setDetail(QUALITY_PRESETS[quality].residentDetail);
    this.setFigureNear(QUALITY_PRESETS[quality].figureNear);
    this.layer<AgentsLayer>('agents').setCarts(this.layer<CartsLayer>('carts'));
    // And make room for the two of you on an evening walk.
    this.layer<AgentsLayer>('agents').setWalkers(this.layer<StrollersLayer>('strollers'));
    // Dogs walk with whoever of their family the agents layer draws out of doors.
    this.layer<PetsLayer>('pets').setAgents(this.layer<AgentsLayer>('agents'));
    this.layer<PetsLayer>('pets').setWalkers(this.layer<StrollersLayer>('strollers'));
    // The camera keeps clear of roofs as drawn (the ground and trees it reads itself).
    const buildings = this.layer<BuildingsLayer>('buildings');
    if (buildings?.topOf)
      this.rig.obstacleTop = (x, z) => {
        const id = mirror.occupant(x, z);
        return id ? buildings.topOf(id) : null;
      };
    this.unsubscribe = mirror.onChange((change) => {
      for (const layer of this.layers) layer.update(change);
      this.invalidate();
    });

    const [x0, z0, x1, z1] = mirror.meta.startArea;
    this.rig.focus((x0 + x1 + 1) / 2, (z0 + z1 + 1) / 2, 60);
    this.rig.snap();
    this.markStartView();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.loop();
  }

  /** The view the valley opened on, until the player moves the camera (`atStartView`). */
  private startView: CameraView | null = null;

  /** True while the camera still stands where the valley opened it (or where the welcome put it). */
  atStartView(): boolean {
    const v = this.startView;
    if (!v) return false;
    const g = this.rig.saveView();
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-3;
    return (
      near(g.x, v.x) &&
      near(g.z, v.z) &&
      near(g.yaw, v.yaw) &&
      near(g.pitch, v.pitch) &&
      near(g.distance, v.distance)
    );
  }

  /** The camera's goal as it stands is the valley's opening view. */
  markStartView(): void {
    this.startView = this.rig.saveView();
  }

  /** The figures' near level (residents, farm animals, dogs, the carts' ponies) inside `distance` tiles; 0 is off. */
  setFigureNear(distance: number): void {
    for (const l of this.layers as (RenderLayer & { setNear?: (d: number) => void })[]) l.setNear?.(distance);
  }

  private layer<T extends RenderLayer>(id: string): T {
    return this.layers.find((l) => l.id === id) as T;
  }

  invalidate(): void {
    this.needsRender = true;
  }

  /**
   * Bumped whenever a static layer changes (it called its context's `invalidate`, or its
   * `frame` reported a change). The still-frame cache keeps the revision it drew at and draws
   * again when it differs; at rest a change also re-renders the sun's shadows, unless it
   * came from a `shadowless` layer.
   */
  get staticRevision(): number {
    return this.statics.revision;
  }

  /**
   * What bumped `staticRevision`, per static layer id (its `invalidate` or a `frame()` that
   * returned true) and `renderer` for changes from outside a layer, so a resting view that keeps
   * drawing still frames can be traced (`__qoti.staticChanges()` in a `?debug` valley).
   */
  get staticChanges(): ReadonlyMap<string, number> {
    return this.statics.bySource;
  }

  /**
   * A change to the static picture (a static layer's `ctx.invalidate()`, or, from outside a
   * layer, a texture or material uniform that changes what static layers look like, such as a
   * ground AO swap): drops the still-frame cache, re-renders shadows at rest, and draws again.
   * A `shadowless` change (light only, nothing that casts moved) drops the still frame and
   * leaves the shadow map alone.
   */
  invalidateStatic(source = 'renderer', shadowless = false): void {
    this.statics.note(source, shadowless, performance.now());
    this.needsRender = true;
  }

  private resize(): void {
    this.canvasRect = null;
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyLayout();
    this.invalidate();
  }

  /**
   * Sizes the canvas (at the still ratio) and the frame's targets (moving frames at the
   * preset's ratio times the dynamic resolution step) for the container and preset.
   */
  private applyLayout(): void {
    const lean = this.lean;
    const preset = QUALITY_PRESETS[this.quality];
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const r = pixelRatios(preset, window.devicePixelRatio || 1, this.dprCap, this.closeUp);
    r.still *= this.photoBoost;
    this.basePixelRatio = r.moving;
    const moving = r.moving * this.resolution.scale;
    // Without the still-frame cache every frame is a moving one: one target, and the canvas follows.
    const still = preset.stillCache ? r.still : moving;
    this.three.setPixelRatio(still);
    this.three.setSize(w, h, false);
    lean.configure({
      width: w,
      height: h,
      movingRatio: moving,
      stillRatio: still,
      msaa: preset.msaa,
      stillDepth: preset.stillCache,
      movingDepth: true,
    });
    this.stats.pixelRatio = moving;
    this.invalidate();
  }

  private updateLighting(): void {
    const cal = calendar(this.mirror.tick.value);
    const { hour, minute } = cal;
    const season = this.lookOverride.season ?? cal.season;
    const day = this.lookOverride.season !== null ? this.lookOverride.day : cal.day;
    const quarter = hour + Math.floor(minute / 15) / 4;
    // The day the air's moments are seeded from (the same on both laptops).
    this.airDay = airDayOf({ year: cal.year, season, day });
    // The valley's very first day (no look override) has no winter behind it.
    const founding = this.lookOverride.season === null && cal.year === 1 && season === 0 && day === 1;
    const firstYear = this.lookOverride.season === null && cal.year === 1;
    this.applySeason(SEASONS[season]!, season, day, quarter, founding, firstYear);
    // The founding morning opens in daylight. A valley starts at 06:00 and the welcome letter
    // holds the clock there, so a new player's first look was the valley in the half dark; its
    // light now waits at FIRST_LIGHT until the clock catches up (two game hours, well under a minute).
    const lit = founding ? Math.max(quarter, FIRST_LIGHT) : quarter;
    const h = this.timeOfDay ?? this.hourOverride ?? lit;
    this.env.shown.season = season;
    this.env.shown.day = day;
    this.env.shown.hour = h;
    // The moon's own clock (render/moon.ts): the night's light follows its phase and its side.
    const moonT = moonDay(cal.year, season, day, h);
    if (h === this.lightHour && moonT === this.moonT) return;
    this.lightHour = h;
    this.moonT = moonT;
    this.lightRevision++;
    const moon = moonAt(moonT);
    applyMoon(moon);
    const l = underCloud(
      lightingAt(h, { dir: moonLightDir(moon), light: moon.light, warm: moon.harvest }),
      this.env.overcast.value,
    );
    this.lean.setNight(l.night);
    // A new era's first evening is graded warmer (render/eraMoment.ts).
    this.lean.setWarmth(eraEveningWarmth(l.warmth, eraEveningAt(this.mirror, this.mirror.tick.value, h)));
    this.lean.setExposure(l.exposure);
    this.three.setClearColor(l.sky);
    (this.scene.fog as Fog).color.copy(l.sky);
    this.fogBase.copy(l.sky);
    this.three.toneMappingExposure = l.exposure;
    this.night.value = l.night;
    this.fill.color.copy(l.fill);
    this.fill.intensity = l.fillIntensity;
    this.hemi.color.copy(l.hemiSky);
    this.hemi.groundColor.copy(l.hemiGround);
    this.hemi.intensity = l.hemiIntensity;
    this.sun.color.copy(l.sun);
    // An overcast sky softens the sun and lifts the sky's fill, so rain and storms read as
    // soft grey days with gentle shadows.
    const over = this.env.overcast.value;
    this.sun.intensity = l.sunIntensity * (1 - 0.7 * over);
    // By night the cloud hides the moon and the stars, so an overcast night is darker.
    this.hemi.intensity = l.hemiIntensity * (1 + 0.35 * over * (1 - l.night) - 0.3 * over * l.night);
    this.sunDir.set(l.sunDir[0], l.sunDir[1], l.sunDir[2]).normalize();
    // The light's direction for shading. Where the shadow camera sits is set when the shadow map
    // renders (shadows.ts), along the same direction;
    // the map's own matrix only changes when it renders, so moving the light here never shifts it.
    this.sun.position.set(
      MAP_SIZE / 2 + l.sunDir[0] * 100,
      l.sunDir[1] * 100,
      MAP_SIZE / 2 + l.sunDir[2] * 100,
    );
    this.sun.target.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
    this.env.sky.value.copy(l.sky);
    this.env.skyTop.value.copy(l.skyTop);
    this.env.sunDir.value.copy(this.sunDir);
    this.env.sunColor.value.copy(l.sun);
    // The sun's cloud shadows (lighting.ts CLOUD) replace the old albedo shade, which ground.ts
    // still multiplies in: it stays at 0.
    this.env.clouds.value = 0;
    // The snow's age, its thaw and its slush go by the same hour (render/snowLie.ts).
    applySnowLie({ season, day, hour: h, today: this.airKind, frozen: this.env.frozen.value > 0.5 });
    this.env.windowShare.value = l.windowShare;
    this.env.smokeShare.value = l.smokeShare;
    applySun(l, h);
    this.applyAir(h, l.night);
    this.invalidate();
  }

  /** The moon day the light was last set for. */
  private moonT = -1;
  /** The day the air's moments are seeded from, and today's weather kind as shown. */
  private airDay = 0;
  private airKind: WeatherKind | null | undefined = null;

  /**
   * The air on the light step (render/air.ts): cloud shadows' strength and cover, the low
   * mist, the golden hour's shafts and the rainbow. Their drift runs in the frame loop, on the
   * clock that stops at rest.
   */
  private applyAir(h: number, night: number): void {
    const e = this.env;
    const since = sinceShower(this.airKind, this.airDay, h);
    applyShower(this.hours, windAt(this.weatherNow, this.airDay, h, this.mirror.weather.value?.wind).angle);
    const over = e.overcast.value;
    const shade = cloudShadeAt(over, night);
    CLOUD.value.z = shade.strength;
    CLOUD.value.w = shade.cover;
    const sun = this.sunDir;
    AIR_SUN.value.set(sun.x, sun.y, sun.z, sunDiscAt(h));
    AIR.value.set(
      mistAt(h, e.shown.season, since, e.fog.value, e.storm.value),
      shaftsAt(h, over),
      Math.round(rainbowAt(this.airKind, this.airDay, h, sun.y, night) * 32) / 32,
      skyCoverAt(over),
    );
  }

  /** Eases the wind toward the weather's and drifts the cloud shadows, while the clock runs. */
  private stepAir(dt: number): void {
    const e = this.env;
    const n = this.weatherNow;
    // The way it blows is the sim's (the works' smoke drifts with it); the gusts are the hour's.
    const w = windAt(
      { ...n, shelf: this.hours.shelf },
      this.airDay,
      e.shown.hour,
      this.mirror.weather.value?.wind,
    );
    const k = this.airPin.wind !== null ? 1 : Math.min(1, dt * 0.4);
    if (this.airPin.wind !== null) w.gust = this.airPin.wind;
    e.windGust.value += (w.gust - e.windGust.value) * k;
    const dir = e.windDir.value;
    const tx = Math.cos(w.angle);
    const tz = Math.sin(w.angle);
    dir.set(dir.x + (tx - dir.x) * k, dir.y + (tz - dir.y) * k).normalize();
    // The shadows drift downwind (the texture moves against the ground's coordinates).
    CLOUD.value.x = (CLOUD.value.x - dir.x * dt * CLOUD_SPEED * CLOUD_SCALE) % 1;
    CLOUD.value.y = (CLOUD.value.y - dir.y * dt * CLOUD_SPEED * CLOUD_SCALE) % 1;
  }

  private readonly sunDir = new Vector3(0, 1, 0);

  /**
   * The season's look (snow, foliage tint, the grade); drops the still frame on a change.
   * Blended through the day (render/seasons.ts), stepping at most once a quarter hour.
   */
  private applySeason(
    name: Season,
    season: number,
    day: number,
    hour: number,
    founding: boolean,
    firstYear: boolean,
  ): void {
    const key = `${season}|${day}|${hour}|${founding ? 1 : 0}${firstYear ? 1 : 0}`;
    if (key === this.seasonKey) return;
    this.seasonKey = key;
    let changed = applySeasonBlend(this.env, seasonBlendAt(season, day, hour, founding, firstYear));
    if (name !== this.season) {
      this.season = name;
      this.lean.setSeason(name);
      changed = true;
    }
    if (changed) this.invalidateStatic('season');
  }

  private season: Season | null = null;
  private seasonKey = '';

  /** The weather's look, eased toward today's over a few seconds. */
  private readonly weatherNow: WeatherLook = { ...CLEAR_WEATHER };
  private weatherStep = '';
  /** The weather as it stands at the hour shown (render/air.ts `weatherOfDay`). */
  private hours: HoursWeather = { look: CLEAR_WEATHER, wet: 0, shelf: 0, gone: 0 };
  /** How wet the ground is after a shower, eased like the look. */
  private wetNow = 0;

  /** A tool is out: whoever builds in fog or driving snow has it lifted off the ground (`setWorking`). */
  private working = false;

  /** Thins the fog while a tool is in hand, so a lot, a lane and what stands on them can be told apart. */
  setWorking(on: boolean): void {
    if (on === this.working) return;
    this.working = on;
    this.invalidate();
  }

  /** Eases the weather's look and drops the still frame when a step shows. */
  private weatherAt = -1;

  private updateWeather(): boolean {
    // Wall time, not the frame's capped step: a slow frame must not stretch the change out.
    const now = performance.now();
    const dt = this.weatherAt < 0 ? 0 : Math.min(2, (now - this.weatherAt) / 1000);
    this.weatherAt = now;
    const w = this.mirror.weather.value;
    const pin = this.lookOverride.weather;
    const drought = pin === 'drought' || !!w?.events.some((e) => e.event === 'drought' && e.active);
    const kind = pin && pin !== 'drought' && pin !== 'frozen' ? (pin as WeatherKind) : w?.today;
    this.airKind = kind;
    // A rain day has a morning, a shower and an evening (render/air.ts).
    const winter = this.env.shown.season === 3;
    this.hours = weatherOfDay(weatherLookFor(kind, drought, winter), kind, this.airDay, this.env.shown.hour);
    const look = this.hours.look;
    const to = this.working && look.fog > 0 ? { ...look, fog: look.fog * WORKING_FOG } : look;
    const wetTo = this.hours.wet;
    // (A day pinned in another season has no ice on its river, whatever the valley was put away with.)
    const thawed = this.lookOverride.season !== null && this.lookOverride.season !== 3;
    const ice = pin === 'frozen' || (w?.frozen && !thawed) ? 1 : 0;
    const f = this.env.frozen;
    let iced = false;
    if (f.value !== ice) {
      f.value =
        Math.abs(ice - f.value) < 0.01
          ? ice
          : f.value + Math.sign(ice - f.value) * Math.min(Math.abs(ice - f.value), dt * 0.5);
      iced = true;
    }
    const wetFrom = this.wetNow;
    this.wetNow += Math.sign(wetTo - wetFrom) * Math.min(Math.abs(wetTo - wetFrom), dt * 0.25);
    // (It lifts for a tool in about a second, where the weather itself takes its time.)
    const rate = to === look ? undefined : 0.7;
    if (!easeWeather(this.weatherNow, to, dt, rate) && wetFrom === this.wetNow) return iced;
    const n = this.weatherNow;
    const e = this.env;
    e.wet.value = Math.max(n.rain, this.wetNow);
    e.rainfall.value = n.rain;
    e.snowfall.value = n.snowfall;
    e.fog.value = n.fog;
    e.storm.value = n.storm;
    e.overcast.value = n.overcast;
    e.dry.value = n.dry;
    this.lean.setWeather(n);
    // Static pictures read wetness, dryness and overcast: step them in twentieths.
    const step = [e.wet.value, n.dry, n.overcast, n.fog].map((v) => Math.round(v * 20)).join('|');
    if (step !== this.weatherStep) {
      this.weatherStep = step;
      // The light depends on the overcast: recompute it (a light change redraws the still frame).
      this.lightHour = -1;
      this.invalidateStatic('weather');
    }
    return true;
  }

  /** Photo mode's time of day (light only; the sim's clock never moves), or null. */
  private timeOfDay: number | null = null;

  /** Ground point the camera looks at (camera ray against the ground plane of its height). */
  private viewTarget(): Vector3 {
    const out = this.inStreet ? this.strollPose : null;
    if (out) {
      const x = out.x + Math.sin(out.yaw) * STROLL_FOCUS;
      const z = out.z + Math.cos(out.yaw) * STROLL_FOCUS;
      return this.target.set(x, groundY(this.mirror, x, z), z);
    }
    // Close in, the gaze lifts toward the horizon; the focus stays the ground point the camera
    // turns about, where the player looks.
    const f = this.rig.focusPoint;
    if (f.lift > 0) return this.target.set(f.x, f.y, f.z);
    const dir = this.camera.getWorldDirection(new Vector3());
    const pos = this.camera.position;
    const t = dir.y < -0.05 ? pos.y / -dir.y : 80;
    return this.target.copy(pos).addScaledVector(dir, t);
  }

  /** The preset's detail distances (buildings, and decor and trees), before the street's cut. */
  private readonly tiltProbe = new Vector3();
  /** The haze's color before the street's paler air (the light's sky). */
  private readonly fogBase = new Color(0xcfe6ef);
  private readonly detailBase = { building: 60, decor: 80 };
  private streetStep = -1;

  /**
   * At street level the camera stands inside the village, so the preset's detail distances
   * (meant for views from above) would put half the town at its full level, a few pixels tall at
   * the far end of the lane. They shrink with the zoom curve, in quarter steps (each a few swaps).
   */
  private applyStreetDetail(force = false): void {
    // The preset is first applied before the camera exists.
    const rig = this.rig as CameraController | undefined;
    const far = this.inStreet ? STREET_AT : rig ? rig.look.distance : Infinity;
    const step = Math.round(streetShare(far) * 4) / 4;
    if (!force && step === this.streetStep) return;
    this.streetStep = step;
    const k = 1 - STREET_DETAIL_CUT * step;
    this.env.buildingDetail = this.detailBase.building * k;
    this.env.detailDistance = this.detailBase.decor * k;
  }

  /** Keeps the haze tight around what the camera sees (the shadow frustum is shadows.ts's). */
  private fitView(): void {
    const target = this.viewTarget();
    const dist = this.camera.position.distanceTo(target);
    this.viewDistance = dist;
    // The close-up ratio follows the camera's distance (with hysteresis) and following;
    // targets are resized only when it flips. Dynamic resolution off (fixedres) keeps the preset's.
    const close =
      this.resolution.enabled && closeUpNow(this.closeUp, dist, this.followId !== null || this.inStreet);
    if (close !== this.closeUp) {
      this.closeUp = close;
      this.applyLayout();
    }
    const fog = this.scene.fog as Fog;
    this.env.focus.copy(target);
    this.lean.setViewDistance(dist);
    // With the gaze lifted the focus sits below the screen's middle; keep it in the sharp band.
    this.lean.setTiltCenter((this.tiltProbe.copy(target).project(this.camera).y + 1) / 2);
    this.applyStreetDetail();
    // Fog days pull the haze in (a weather step drops the still frame); P3C: by world distance.
    const horizon = this.inStreet ? 1 : this.rig.focusPoint.lift / GAZE_LIFT;
    Object.assign(fog, hazeFor(dist, this.env.fog.value, horizon));
    // From the street the far land hazes toward a paler sky (aerial perspective), not the
    // horizon's own color at full strength, which read as a murky lid over the lane by day.
    fog.color.copy(this.fogBase).lerp(PALE_AIR, STREET_AIR * horizon * (1 - this.night.value));
  }

  /**
   * Which meshes cast and receive the sun's shadows: solid ones, unless they opt out (scattered
   * grass and flowers, figures with their own blob shadows). Nothing in a moving layer casts,
   * since the shadow map is kept between frames.
   */
  private updateShadowFlags(): void {
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = o.material as Material;
      const solid = !m.transparent;
      const moving = o.layers.isEnabled(MOVING_LAYER);
      // Scattered grass and flowers opt out (userData.qotiShadows false); C3D-2: noCast.
      o.castShadow = solid && !moving && !o.userData.noCast && o.userData.qotiShadows !== false;
      o.receiveShadow = solid;
    });
  }

  private readonly lastCamPos = new Vector3(Number.NaN, 0, 0);
  private readonly lastCamQuat = new Quaternion();
  private lastCamProj = '';

  /** Whether the camera's pose or lens changed since the last call. */
  private cameraChanged(): boolean {
    const c = this.camera;
    const proj = `${c.fov}|${c.aspect}|${c.zoom}|${c.near}|${c.far}`;
    if (
      c.position.equals(this.lastCamPos) &&
      c.quaternion.equals(this.lastCamQuat) &&
      proj === this.lastCamProj
    )
      return false;
    this.lastCamPos.copy(c.position);
    this.lastCamQuat.copy(c.quaternion);
    this.lastCamProj = proj;
    return true;
  }

  // --- Out on an evening walk (input/stroll.ts, render/strollScene.ts). --------------------------

  private strollSeat: SeatId | null = null;
  private readonly strollCamera = new StrollCamera();
  /** How far the view has come down to the street: 0 is the player's own, 1 the walk's. */
  private strollShare = 0;
  private strollPose: StrollPose | null = null;
  private readonly strollAt = new Vector3();
  private readonly strollQuat = new Quaternion();
  private readonly strollEuler = new Euler(0, 0, 0, 'YXZ');

  /**
   * Goes out as a seat: the view comes down to the street behind that seat's own shoulder, for as long as
   * the walk has it. null goes home: it goes back up to where the player left it, which nothing has touched.
   */
  stroll(seat: SeatId | null): void {
    if (seat !== null && this.strollSeat === null) this.strollCamera.from(null);
    this.strollSeat = seat;
    this.rig.asleep = seat !== null;
    this.layer<StrollersLayer>('strollers').setOwn(seat);
    if (seat !== null) {
      if (this.walk) this.walkWith(null);
      this.followId = null;
    }
  }

  /** The walk as this screen draws it: who is where, and how far along. */
  get strollScene(): StrollScene {
    return this.layer<StrollersLayer>('strollers').walk;
  }

  /** A little over somebody's head, wherever they are drawn; null while they are not out of doors. */
  headOf(id: number): { x: number; y: number; z: number } | null {
    const f = this.strollScene.folk.find((x) => 'resident' in x.who && x.who.resident === id);
    const p = f
      ? { x: f.x, y: groundY(this.mirror, f.x, f.z), z: f.z }
      : this.layer<AgentsLayer>('agents').positionOf(id);
    return p && { x: p.x, y: p.y + HEAD_ROOM, z: p.z };
  }

  /** Residents out of doors within `reach` tiles of the walk, the nearest first. */
  nearWalk(reach: number): number[] {
    const line = this.strollScene.line;
    if (!line) return [];
    const at = line.at(this.strollScene.step);
    const L = this.mirror.folk;
    const near: [number, number][] = [];
    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
      const d = Math.hypot(L[o + AgentField.x]! - at.x, L[o + AgentField.z]! - at.z);
      if (d <= reach) near.push([L[o + AgentField.id]!, d]);
    }
    return near.sort((a, b) => a[1] - b[1]).map(([id]) => id);
  }

  /** Which of the walk's sights is looked at, or -1: it catches the light. */
  strollLooked(i: number): void {
    this.layer<StrollersLayer>('strollers').setLooked(i);
  }

  /** Turns the head on a walk; `holding` while a hand is on it. */
  strollLook(yaw: number, pitch: number, holding = false): void {
    this.strollCamera.look(yaw, pitch, holding);
  }

  strollRelease(): void {
    this.strollCamera.release();
  }

  /** How far the view is down in the street (0 to 1), for what gives way to it. */
  get strolling(): number {
    return this.strollShare;
  }

  /** Where the valley is heard from: the camera's focus, or your own ears while you are down in the street. */
  get ears(): { x: number; z: number; yaw: number; distance: number } {
    const pose = this.inStreet ? this.strollPose : null;
    return pose
      ? { x: pose.x, z: pose.z, yaw: pose.yaw + Math.PI, distance: STROLL.back * 2 }
      : this.rig.look;
  }

  /** Moves the walk on and, while this seat is out on it, has the camera. True while it does. */
  private strollStep(dt: number): boolean {
    const scene = this.strollScene;
    scene.advance(dt);
    const me = this.strollSeat === null ? undefined : scene.of(this.strollSeat);
    const path = scene.line;
    const reduced = this.rig.reducedMotion;
    const to = me && path ? 1 : 0;
    if (this.strollShare === 0 && to === 0) return false;
    const seconds = to === 1 ? STROLL_DOWN : STROLL_UP;
    this.strollShare = reduced
      ? to
      : MathUtils.clamp(this.strollShare + (to === 1 ? dt : -dt) / seconds, 0, 1);
    if (me && path) {
      this.strollCamera.reduced = reduced;
      const at = {
        path,
        step: scene.step,
        side: me.side,
        ground: (x: number, z: number) => groundY(this.mirror, x, z),
        talls: scene.talls,
        walled: (x: number, z: number) => this.walled(x, z),
        ...(me.sit > 0 && scene.bench && { seat: { ...scene.bench, share: me.sit } }),
      };
      this.strollPose = this.strollCamera.step(at, dt);
    }
    const cam = this.camera;
    this.rig.settle();
    const pose = this.strollPose;
    if (this.strollShare === 0 || !pose) {
      this.strollPose = null;
      this.setLens(FOV);
      return true;
    }
    const k = this.strollShare * this.strollShare * (3 - 2 * this.strollShare);
    // Down (and up again) by equal parts of the height, not equal steps: quick from afar, gentle at the end.
    const y = Math.exp(
      Math.log(Math.max(0.1, cam.position.y)) * (1 - k) + Math.log(Math.max(0.1, pose.y)) * k,
    );
    this.strollAt.set(
      cam.position.x + (pose.x - cam.position.x) * k,
      y,
      cam.position.z + (pose.z - cam.position.z) * k,
    );
    if (k < 0.97) {
      const top = this.rig.obstacleTop?.(Math.floor(this.strollAt.x), Math.floor(this.strollAt.z)) ?? null;
      if (top !== null) this.strollAt.y = Math.max(this.strollAt.y, top + 0.4);
    }
    this.strollEuler.set(pose.pitch, pose.yaw + Math.PI, 0);
    this.strollQuat.setFromEuler(this.strollEuler);
    cam.position.copy(this.strollAt);
    cam.quaternion.slerp(this.strollQuat, k);
    const off = me ? Math.hypot(me.x - pose.x, me.z - pose.z) - STROLL_BACK : STROLL_THROUGH;
    const close = MathUtils.lerp(
      STROLL_NEAR,
      MathUtils.clamp(off, STROLL_NEAR, STROLL_THROUGH),
      pose.through,
    );
    const near = cam.near + (close - cam.near) * k;
    this.setLens(FOV + (pose.fov - FOV) * k, near);
    cam.updateMatrixWorld();
    return true;
  }

  /** Inside a building's own tiles, or so near them that an eave would be in the lens. */
  private walled(x: number, z: number): boolean {
    for (const [ox, oz] of ELBOWS) {
      const tx = Math.floor(x + ox);
      const tz = Math.floor(z + oz);
      if (tx >= 0 && tz >= 0 && tx < MAP_SIZE && tz < MAP_SIZE && this.mirror.occupant(tx, tz)) return true;
    }
    return false;
  }

  private setLens(fov: number, near = this.camera.near): void {
    const cam = this.camera;
    if (Math.abs(cam.fov - fov) < 0.01 && Math.abs(cam.near - near) < 0.002) return;
    cam.fov = fov;
    cam.near = near;
    cam.updateProjectionMatrix();
  }

  /** The view is the street's: what is drawn about it goes by where the walk is, not by the player's own view. */
  private get inStreet(): boolean {
    return this.strollShare > 0.5 && this.strollPose !== null;
  }

  /** Something stands in front of the whole valley: nothing behind it is drawn. */
  private covered = false;

  cover(on: boolean): void {
    this.covered = on;
  }

  /** What the layers will want before long (render/ahead.ts). */
  private readonly coming = (): Coming[] => this.layers.flatMap((l) => l.coming?.() ?? []);

  /** Makes everything the beasts near the eye are drawn from now, and does not wait for idle moments (pictures). */
  makeAhead(): void {
    this.ahead.finish(this.coming());
  }

  private readonly loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    if (this.covered) {
      this.last = now;
      return;
    }
    const interval = now - this.last;
    const drawnBefore = this.stats.drawn;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.followStep(dt);
    // Any change to the camera counts, including jumps made outside the controller's glide
    // (a snap, a focus from the interface), or the still-frame cache would show the old view.
    const glided = this.rig.update(dt);
    this.strollStep(dt);
    const moved = this.cameraChanged() || glided;
    if (moved) {
      this.env.viewRevision++;
      this.still.noteMove(now);
    }
    const resting = this.still.resting(now);
    this.env.calm = this.rig.reducedMotion;
    if (this.env.motion) {
      this.env.time.value += dt;
      // Animation in static layers holds still while the camera rests (the cache is true).
      if (this.env.staticTime !== this.env.time && !resting) this.env.staticTime.value += dt;
      // The wind and the cloud shadows move on the same clock (still at rest).
      if (!resting) this.stepAir(dt);
    }
    let dirty = moved;
    const town = this.env.town.step(dt, this.mirror.clock.value.speed, now / 1000);
    for (const layer of this.layers) {
      if (!layer.frame?.(layer.town ? town : dt)) continue;
      dirty = true;
      if (layer.motion !== 'moving') this.statics.note(layer.id, layer.shadowless === true);
    }
    // The light map redraws only when a writer changed it (a static-layer event already).
    if (drawLightMap(this.three, this.env)) dirty = true;
    this.updateLighting();
    if (this.updateWeather()) dirty = true;
    // The storm's light (render/storm.ts): a blink of white and violet, a bolt over the hills, a glow behind
    // the cloud; for calm motion the glow alone, and nothing of it in a snowstorm.
    const thunder = thunderAt(
      this.env.time.value,
      this.env.motion ? this.env.storm.value * (1 - this.env.snowfall.value) : 0,
      this.rig.reducedMotion,
    );
    BOLT.value.set(thunder.bearing, thunder.seed, thunder.bolt, 0);
    if (this.env.storm.value > 0 && this.env.motion) dirty = true;
    this.lean.setWeatherFrame(thunder.glow, this.env.sky.value, this.env.time.value, thunder.flash);
    if (this.env.fog.value > 0 && this.env.motion) dirty = true;
    this.drawLean(now, dirty, resting);
    // With a picture on the screen there may be a moment to spare for what the next ones will want.
    if (this.stats.drawn > 0)
      this.ahead.frame(this.statics.revision, this.env.town.holds ? this.coming : null);
    this.stats.gpuMs = this.gpuTimer.ms;
    // The frame's interval and what it drew, for the frame-time sampler (app/frameSampler.ts).
    if (this.frameSink) {
      const mode = this.stats.drawn === drawnBefore ? 'idle' : this.stats.mode;
      this.frameSink(
        interval,
        mode === 'moving' ? 'moving' : mode === 'idle' ? 'idle' : 'still',
        this.quality,
      );
    }
    if (now - this.fpsWindow >= 1000) {
      this.stats.fps = Math.round((this.frames * 1000) / (now - this.fpsWindow));
      this.frames = 0;
      this.fpsWindow = now;
    }
  };

  /**
   * What the still-frame cache was drawn for: the targets, the preset, the view, every static
   * layer, the light, the shadow map and the light map. Any change means drawing it again.
   */
  private stillKey(): string {
    return stillKeyOf(this.stillKeyParts());
  }

  /** The still frame's key by part (cache.ts `StillKeyParts`), so a new one says what changed. */
  private stillKeyParts(): StillKeyParts {
    return {
      targets: this.lean?.revision ?? 0,
      quality: this.quality,
      view: this.env.viewRevision,
      content: this.statics.revision,
      light: this.lightRevision,
      shadows: this.shadowCache.renders,
      lamps: this.env.lightMapRevision,
    };
  }

  /**
   * Whether a capture may draw `samples` here: only where a resting frame develops at all (a
   * preset with the still-frame cache whose governor gives it samples; not on Low, not with
   * `?debug&refine=0`, not on a laptop whose sample frames the governor found too slow). A laptop
   * that never refines never pays for a developed picture either.
   */
  private captureDevelops(): boolean {
    return (
      QUALITY_PRESETS[this.quality].stillCache && refineGoal({ ...this.governorInput(), photo: false }) > 0
    );
  }

  /** What the refinement's governor reads when a rest keeps a still frame (refine.ts). */
  private governorInput(): RefineGovernorInput {
    const measured = !this.refineAll;
    return {
      quality: this.quality,
      presetSamples: QUALITY_PRESETS[this.quality].refineSamples,
      movingFrameMs: measured ? this.resolution.movingMs : null,
      resolutionStep: this.resolution.stepIndex,
      gpuMs: measured ? this.gpuTimer.ms : null,
      sampleGpuMs: measured ? this.sampleMeter.read(performance.now(), this.quality) : null,
      photo: this.photoOn,
      off: this.refineOff,
    };
  }

  /**
   * One sample of the static layers into `target` for the still-frame cache's `refine`. V4A:
   * the pixel moves by a sub-pixel offset of the projection and the eye about the focus (the lens,
   * refine.ts `sampleProjection`), and the sun moves inside its disc with a shadow map of its own
   * (shadows.ts `SampleSun`), so the cached map moving layers receive stays as it was. Everything is
   * put back after. Sky samples are `drawSky`'s. `camera` is the main one but for V4X's developed
   * captures (`capture`'s `samples`; no lens there). `which` is 'all' for a capture (residents,
   * carts and smoke too), and `fit` puts the sun's shadow frustum about the capture's aim, with
   * sample 0 drawn the same way (the undisturbed sun and pixel) so the mean's samples agree.
   * Sky-only indices (every fourth) are plain sun-disc samples here: the sky is the cache's.
   */
  private drawSample(
    jitter: RefineJitter,
    target: WebGLRenderTarget,
    camera = this.camera,
    which: 'all' | 'static' = 'static',
    fit?: CaptureFit,
  ): void {
    if (jitter.index <= 0 && !fit) {
      this.scenePass(target, which, camera);
      return;
    }
    const pm = camera.projectionMatrix.elements;
    const e8 = pm[8]!;
    const e9 = pm[9]!;
    const main = camera === this.camera;
    const focus = fit ? fit.distance : main ? this.viewDistance : camera.position.distanceTo(this.env.focus);
    // The lens: true depth of field under the tilt-shift (none for V4X's captures until it asks).
    const aperture = main
      ? lensAperture({
          samples: this.photoOn ? PHOTO_SAMPLES : QUALITY_PRESETS[this.quality].refineSamples,
          dof: this.lean.depthOfField,
          tilt: this.lean.tiltStrength,
          focus,
          width: target.width,
          p00: pm[0]!,
          tanPitch: this.tanPitch(camera),
          tanHalfFov: Math.tan(MathUtils.degToRad(camera.fov / 2)),
        })
      : 0;
    const { eye, shift } = sampleProjection(
      jitter,
      target.width,
      target.height,
      aperture,
      focus,
      pm[0]!,
      pm[5]!,
    );
    pm[8] = e8 + shift[0];
    pm[9] = e9 + shift[1];
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const moved = eye[0] !== 0 || eye[1] !== 0;
    if (moved) {
      this.sampleEye.copy(camera.position);
      camera.translateX(eye[0]);
      camera.translateY(eye[1]);
      camera.updateMatrixWorld();
    }
    // The sun inside its disc: never on a frame whose cached map is due (that render must be the
    // plain one, and the sample then keeps the plain sun).
    const shadows = this.three.shadowMap;
    let lit = false;
    const sun = this.sun;
    if (shadows.enabled && !shadows.needsUpdate) {
      const dir = discDirection(this.sunDir, jitter.sun, SUN_DISC, this.sampleDir);
      lit = this.sampleSun.begin(
        sun,
        this.shadowCache,
        dir,
        undefined,
        sampleShadowSize(sun.shadow.mapSize.x, fit ? fit.distance : this.viewDistance),
        fit,
      );
      if (lit) shadows.needsUpdate = true;
    }
    this.scenePass(target, which, camera);
    if (lit) this.sampleSun.end(sun);
    pm[8] = e8;
    pm[9] = e9;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    if (moved) {
      camera.position.copy(this.sampleEye);
      camera.updateMatrixWorld();
    }
  }

  /**
   * One sky sample for the still-frame cache (cache.ts `RefineContext.drawSky`): the static
   * layers in plain white (`skyMaterial`), lit only from the sample's part of the sky, in red
   * through a shadow map from there (`SampleSun`, its filter twice as soft) and in green without
   * one. The cache adds them up; red over green is how much of the sky a pixel sees. Every light,
   * the clear color and the override are put back after.
   */
  private drawSky(jitter: RefineJitter, target: WebGLRenderTarget): void {
    const sky = jitter.sky ?? [0, 1, 0];
    const dir = this.sampleDir.set(sky[0], sky[1], sky[2]).normalize();
    const three = this.three;
    const shadows = three.shadowMap;
    const sun = this.sun;
    const fill = this.fill;
    const clear = this.sampleColor;
    three.getClearColor(clear);
    const clearAlpha = three.getClearAlpha();
    three.setClearColor(0xffffff, 1);
    const lit =
      shadows.enabled &&
      !shadows.needsUpdate &&
      this.sampleSun.begin(
        sun,
        this.shadowCache,
        dir,
        Math.max(1, sun.shadow.radius) * 2,
        sampleShadowSize(sun.shadow.mapSize.x, this.viewDistance),
      );
    if (!lit) {
      // Nothing to cast from (or the cached map is due): an open sky, so the sum is unchanged in kind.
      three.setRenderTarget(target);
      three.clear();
      three.setClearColor(clear, clearAlpha);
      return;
    }
    shadows.needsUpdate = true;
    const saved = {
      sunIntensity: sun.intensity,
      fillColor: fill.color.clone(),
      fillIntensity: fill.intensity,
      fillPosition: fill.position.clone(),
      hemi: this.hemi.intensity,
    };
    const sunColor = sun.color.clone();
    sun.color.setRGB(1, 0, 0);
    sun.intensity = 1;
    fill.color.setRGB(0, 1, 0);
    fill.intensity = 1;
    fill.position.copy(dir).add(fill.target.position);
    this.hemi.intensity = 0;
    this.scene.overrideMaterial = this.skyMaterial;
    this.scenePass(target, 'static');
    this.scene.overrideMaterial = null;
    this.sampleSun.end(sun);
    sun.color.copy(sunColor);
    sun.intensity = saved.sunIntensity;
    fill.color.copy(saved.fillColor);
    fill.intensity = saved.fillIntensity;
    fill.position.copy(saved.fillPosition);
    this.hemi.intensity = saved.hemi;
    three.setClearColor(clear, clearAlpha);
  }

  /** What a sky sample draws everything in: plain white, both sides, no fog. */
  private readonly skyMaterial = new MeshLambertMaterial({ color: 0xffffff, fog: false, side: DoubleSide });

  /** The view's tilt below level, as a tangent. */
  private tanPitch(camera: PerspectiveCamera): number {
    const d = camera.getWorldDirection(this.pitchDir);
    return -d.y / Math.max(1e-6, Math.hypot(d.x, d.z));
  }

  private readonly pitchDir = new Vector3();

  /** The lens at rest for the final pass (post.ts `RestLens`), once the picture develops. */
  private restLens(): RestLens | undefined {
    const depth = this.still.depth;
    const ramp = this.still.lensRamp;
    if (!depth || ramp <= 0) return undefined;
    const c = this.camera;
    return {
      depth,
      ramp,
      near: c.near,
      far: c.far,
      focus: this.viewDistance,
      tanPitch: this.tanPitch(c),
      tanHalfFov: Math.tan(MathUtils.degToRad(c.fov / 2)),
    };
  }

  /** Sets the pen for the view and the hour (pen.ts), before anything draws with it. */
  private dipPen(): void {
    setPen(this.lean.pen, {
      near: this.camera.near,
      far: this.camera.far,
      distance: this.viewDistance,
      fov: this.camera.fov,
      width: this.container.clientWidth || 1,
      height: this.container.clientHeight || 1,
      night: this.night.value,
      light: this.lightOnPage(),
      // Fog takes the paint first, and lines left standing alone would be a coloring book.
      strength: this.penStrength * (1 - 0.65 * this.env.fog.value * Math.min(1, this.viewDistance / 30)),
    });
  }

  /** Where the sun or the moon stands on the page: to the right and up of its middle. */
  private lightOnPage(): [number, number] {
    const e = this.camera.matrixWorld.elements;
    const s = this.env.sunDir.value;
    return [s.x * e[0]! + s.y * e[1]! + s.z * e[2]!, s.x * e[4]! + s.y * e[5]! + s.z * e[6]!];
  }

  /** The player's pen (Settings), 0 (put down) to 1. */
  private penStrength = 1;

  /** Holds the sky at one weather whatever the valley's own is (the title's picture, under a clear one). */
  pinWeather(weather: string | null): void {
    this.lookOverride.weather = weather;
    this.lightHour = -1;
  }

  /** Shows a day of a season (0 spring to 3 winter; 1 to 6) whatever the valley's own is, or its own again. */
  pinDay(season: number | null, day = 1): void {
    this.lookOverride.season = season;
    this.lookOverride.day = day;
    this.lightHour = -1;
  }

  /** Takes up the pen or puts it down; the still frame is drawn again. */
  setPen(strength: number): void {
    const s = Math.min(1, Math.max(0, strength));
    // Folk walk over the still frame's lines and draw their own (materials.ts, FIGURE_INK).
    FIGURE_INK.value = s;
    if (s === this.penStrength) return;
    this.penStrength = s;
    this.still.invalidate();
    this.invalidate();
  }

  /** The lean engine's frame: a moving, still or idle scene pass, then the blur and final pass. */
  private drawLean(now: number, dirty: boolean, resting: boolean): void {
    const lean = this.lean;
    // At rest, the still frame is drawn once even if nothing else moves: it is the preset's own
    // sharpness (not the moving step's) and, on Ultra, has its ambient occlusion.
    const restKey = this.stillKey();
    const stillDue = resting && !this.still.valid(restKey);
    // While the still frame develops, every frame draws (one sample each) until it settles.
    const developing = resting && this.still.developing(restKey);
    // With the camera at rest, shadows catch up with static changes made while it moved (on Low,
    // with no still frame to draw, this is the only frame that would).
    const shadowsDue =
      this.three.shadowMap.enabled && this.still.rested(now) && this.statics.casters !== this.shadowStatic;
    // Under the full map nothing the scene does shows: at rest only a new map (a static
    // change, so the still frame is due), the view or a resize draws a frame.
    if (this.env.skipScene && resting && !stillDue) dirty = false;
    if (!dirty && !this.needsRender && !stillDue && !shadowsDue && !developing) {
      this.gpuTimer.poll();
      this.resolution.frame(now, false, this.basePixelRatio);
      return;
    }
    const start = performance.now();
    this.fitView();
    this.planShadows(now, this.still.rested(now));
    this.three.info.autoReset = false;
    this.three.info.reset();
    this.gpuTimer.begin();
    let target: WebGLRenderTarget;
    let mode: RenderStats['mode'];
    this.dipPen();
    if (!resting) {
      target = lean.target('moving');
      // The pen reads the frame's depth, so a moving frame resolves it (pen.ts).
      target.resolveDepthBuffer = lean.pen.uPenWeight.value.x > 0;
      this.scenePass(target, 'all');
      target.resolveDepthBuffer = false;
      mode = 'moving';
      lean.finish(target);
    } else {
      target = lean.target('still');
      const parts = this.stillKeyParts();
      const key = stillKeyOf(parts);
      mode = 'idle';
      if (!this.still.valid(key)) {
        target.resolveDepthBuffer = true;
        this.scenePass(target, 'static');
        target.resolveDepthBuffer = false;
        // What changed decides whether V4A restarts the development or folds samples in; a
        // forced redraw (a quality change, the AO's code arriving) starts over.
        this.still.keep(this.three, lean, target, key, stillChange(this.keptParts, parts) ?? 'targets');
        this.keptParts = parts;
        // A restart develops from 0, a fold-in develops the governor's samples again on top.
        this.still.goal = this.still.samples + refineGoal(this.governorInput());
        this.sampleMeter.start(this.gpuTimer.total);
        mode = 'still';
      } else if (this.still.developing(key) && this.still.refine(1, this.refineContext) > 0) {
        // A sample folded into the kept picture, then the idle frame over it.
        this.sampleMeter.sample(this.gpuTimer.total, this.gpuTimer.history, now, this.quality);
        mode = 'sample';
      }
      // Once developed, the picture goes into the frame's own format (idle frames as before).
      this.still.settle(lean);
      this.scenePass(target, 'idle');
      // At rest the night's bloom comes from the still frame, built once and reused; while a
      // moving layer glows (fireflies, fireworks) it is built from the whole frame every few frames.
      // From the picture on show, once per still frame and once more when it settles.
      const glowing = this.layers.some((l) => l.glowing?.() === true);
      lean.finish(target, {
        picture: this.still.picture,
        key: this.still.pictureKey(key),
        glowing,
        lens: this.restLens(),
      });
    }
    this.gpuTimer.end();
    this.checkLinks();
    this.needsRender = false;
    this.stats.frameMs = performance.now() - start;
    this.stats.drawCalls = this.three.info.render.calls;
    this.stats.triangles = this.three.info.render.triangles;
    this.stats.mode = mode;
    this.stats.pixelRatio = lean.ratio(mode === 'moving' ? 'moving' : 'still');
    this.stats.shadowRenders = this.shadowCache.renders;
    this.stats.stillRenders = this.still.renders;
    this.stats.samples = resting ? this.still.samples : 0;
    this.stats.sampleGoal = resting ? this.still.goal : 0;
    this.stats.stillChange = this.still.lastChange;
    this.stats.drawn++;
    this.frames++;
    if (this.resolution.frame(now, true, this.basePixelRatio, mode === 'moving')) this.applyLayout();
  }

  /**
   * Decides whether the sun's shadow map renders this frame (shadows.ts) and, if so, places the
   * light and asks three for one render. With the camera at rest (on any preset) any static change
   * counts; while it moves, only a content change that has settled (layers refill as the view
   * moves, which the frustum re-fit and the next rest catch up with).
   */
  private planShadows(now: number, resting: boolean): void {
    if (!this.three.shadowMap.enabled) return;
    const view: ShadowView = {
      target: this.target,
      distance: this.viewDistance,
      sunDir: this.sunDir,
      size: QUALITY_PRESETS[this.quality].shadowMap,
    };
    const content = shadowContentDue(this.statics, this.shadowStatic, this.shadowAt, now, resting);
    const reason = this.shadowCache.due(view, content);
    if (!reason) return;
    this.updateShadowFlags();
    this.shadowCache.apply(this.sun, view, reason);
    this.three.shadowMap.needsUpdate = true;
    this.shadowStatic = this.statics.casters;
    this.shadowAt = now;
  }

  /**
   * One scene pass into `target`: `all` layers (a moving frame), the `static` ones alone (the
   * still-frame cache), or `idle` (the cache restored, then the moving layers). Layers the pass
   * does not draw are hidden for it, so three does not even walk them.
   */
  /** Roots a developed ink capture leaves out of every sample (the page's marks and tufts). */
  private passHidden: Object3D[] | null = null;

  private scenePass(
    target: WebGLRenderTarget,
    which: 'all' | 'static' | 'idle',
    cam: PerspectiveCamera = this.camera,
  ): void {
    if (this.env.skipScene) return;
    if (which === 'static') cam.layers.set(STATIC_LAYER);
    else if (which === 'idle') cam.layers.set(MOVING_LAYER);
    for (const r of this.roots)
      r.root.visible =
        (which === 'all' || (which === 'static' ? !r.moving : r.moving)) &&
        !(this.passHidden !== null && this.passHidden.includes(r.root));
    this.still.restore.visible = which === 'idle';
    this.three.setRenderTarget(target);
    this.three.render(this.scene, cam);
    for (const r of this.roots) r.root.visible = true;
    this.still.restore.visible = false;
    cam.layers.set(STATIC_LAYER);
    cam.layers.enable(MOVING_LAYER);
  }

  /** The canvas's client rect, measured at most once between resizes (see `canvasRect`). */
  private rect(): DOMRect {
    return (this.canvasRect ??= this.three.domElement.getBoundingClientRect());
  }

  private ray(clientX: number, clientY: number): boolean {
    const rect = this.rect();
    if (rect.width === 0 || rect.height === 0) return false;
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return true;
  }

  pickTile(clientX: number, clientY: number): TilePick | null {
    if (!this.ray(clientX, clientY)) return null;
    return pickTileFromRay(this.mirror, this.raycaster.ray.origin, this.raycaster.ray.direction);
  }

  pickEntity(clientX: number, clientY: number): EntityPick | null {
    // Residents stand in front of everything, so they win when the ray passes close to one.
    if (this.ray(clientX, clientY)) {
      const r = this.layer<AgentsLayer>('agents').pick(
        this.raycaster.ray.origin,
        this.raycaster.ray.direction,
      );
      if (r !== null) return { kind: 'resident', id: r };
      // A sign over a roof counts as its building.
      const sign = this.layer<OverlaysLayer>('overlays').pickSign(this.ndc.x, this.ndc.y, this.camera.aspect);
      if (sign !== null) return { kind: 'building', id: sign };
    }
    const tile = this.pickTile(clientX, clientY);
    if (!tile) return null;
    const m = this.mirror;
    const occupant = m.occupant(tile.x, tile.z);
    if (occupant) return { kind: 'building', id: occupant };
    let best: EntityPick | null = null;
    let bestD = (TILE_FP * 0.45) ** 2;
    for (const d of m.decorNear(tile.fx, tile.fz, TILE_FP)) {
      const dist = (d.fx - tile.fx) ** 2 + (d.fz - tile.fz) ** 2;
      if (dist < bestD) {
        bestD = dist;
        best = { kind: 'decor', id: d.id };
      }
    }
    if (best) return best;
    for (const n of m.notes.values()) if (n.x === tile.x && n.z === tile.z) return { kind: 'note', id: n.id };
    if (m.tree(tile.x, tile.z)) return { kind: 'tree', id: tile.z * MAP_SIZE + tile.x };
    return null;
  }

  /** Whether the board outside the hall is under a pointer: it stands upright, so it is met as a wall is. */
  pickBoard(clientX: number, clientY: number): boolean {
    const b = this.layer<CustomsLayer>('customs').board();
    if (!b || !this.ray(clientX, clientY)) return false;
    const { origin: o, direction: d } = this.raycaster.ray;
    const nx = Math.sin(b.heading);
    const nz = Math.cos(b.heading);
    const into = d.x * nx + d.z * nz;
    if (Math.abs(into) < 1e-4) return false;
    const t = ((b.x - o.x) * nx + (b.z - o.z) * nz) / into;
    if (t <= 0) return false;
    const x = o.x + d.x * t;
    const z = o.z + d.z * t;
    const up = o.y + d.y * t - groundY(this.mirror, b.x, b.z);
    return Math.abs((x - b.x) * nz - (z - b.z) * nx) < 0.62 && up > 0 && up < 1.35;
  }

  /** The sign under a pointer and the buildings it stands for (a merged group's every one). */
  pickSign(clientX: number, clientY: number): { building: number; group: number[] } | null {
    if (!this.ray(clientX, clientY)) return null;
    const layer = this.layer<OverlaysLayer>('overlays');
    const id = layer.pickSign(this.ndc.x, this.ndc.y, this.camera.aspect);
    return id === null ? null : { building: id, group: layer.signGroup(id) };
  }

  setGhost(g: Ghost | null): void {
    this.layer<GhostLayer>('ghosts').set(g);
  }

  setOverlay(kind: string | null): void {
    this.layer<OverlaysLayer>('overlays').set(overlayKindFor(kind));
    this.layer<AgentsLayer>('agents').setBubbles(bubblesFor(kind));
  }

  setSiteMarkers(on: boolean): void {
    this.layer<OverlaysLayer>('overlays').setSiteMarkers(on);
  }

  /** The pointer rests here (or left): the signs near it, and a group under it, open up. */
  setHover(p: { clientX: number; clientY: number } | null): void {
    const layer = this.layer<OverlaysLayer>('overlays');
    if (!p) {
      layer.setHover(null, null);
      return;
    }
    const tile = this.pickTile(p.clientX, p.clientY);
    const sign = layer.pickSign(this.ndc.x, this.ndc.y, this.camera.aspect);
    layer.setHover(tile ? { x: tile.fx / TILE_FP, z: tile.fz / TILE_FP } : null, sign);
  }

  /** Photo mode and a tea break hide the signs over buildings. */
  setSignsQuiet(reason: 'duet' | 'photo' | 'stroll' | 'teaBreak', on: boolean): void {
    this.layer<OverlaysLayer>('overlays').setSignsQuiet(reason, on);
  }

  setPresence(seat: SeatId, p: { x: number; z: number; tool?: string } | null): void {
    this.layer<PresenceLayer>('presence').setPresence(seat, p);
  }

  presenceAt(seat: SeatId): { x: number; y: number; z: number; alpha: number } | null {
    return this.layer<PresenceLayer>('presence').presenceAt(seat);
  }

  ping(seat: SeatId, x: number, z: number, _kind: 'look' | 'help' | 'build'): void {
    this.layer<PresenceLayer>('presence').ping(seat, x, z);
  }

  focus(x: number, z: number, distance?: number): void {
    this.rig.focus(x + 0.5, z + 0.5, distance);
  }

  endpaperStill(size?: number): Promise<Blob | null> {
    return endpaperStill(this.mirror, { size });
  }

  setQuality(q: Quality): void {
    const preset = QUALITY_PRESETS[q];
    this.quality = q;
    this.env.endpaper.size = preset.endpaperSize;
    this.resolution.reset();
    const shadows = preset.shadowMap > 0;
    if (shadows !== this.three.shadowMap.enabled) {
      this.three.shadowMap.enabled = shadows;
      this.material.needsUpdate = true;
      this.scene.traverse((o) => {
        if (o instanceof Mesh) (o.material as Material).needsUpdate = true;
      });
    }
    this.sun.castShadow = shadows;
    if (setPatternAnisotropy(this.env, q, this.three.capabilities.getMaxAnisotropy()))
      this.invalidateStatic();
    resizeLightMap(this.env, q);
    // The preset's night switches (lamplight on the river, rooms behind lit windows).
    const lamps = lampQuality(this.env);
    lamps.uLampWater.value = preset.lampWater ? 1 : 0;
    lamps.uRooms.value = preset.rooms ? 1 : 0;
    smallPrint(this.env).value = preset.smallPrint ? 1 : 0;
    this.env.motion = preset.ambientMotion;
    this.detailBase.decor = preset.decorDistance;
    this.env.critters = preset.critters;
    this.env.meadowCarpet = preset.meadowCarpet;
    this.env.nearDetail = preset.nearDetail;
    this.env.dressing = preset.dressing;
    this.detailBase.building = buildingDetailNow(q);
    this.applyStreetDetail(true);
    this.env.viewRevision++;
    if (shadows && this.sun.shadow.mapSize.x !== preset.shadowMap) {
      this.sun.shadow.mapSize.set(preset.shadowMap, preset.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.lightHour = -1;
    this.still.enabled = preset.stillCache;
    this.still.ao = preset.stillAo;
    this.still.invalidate();
    this.shadowCache.force();
    this.lean.setBloom(preset.bloom);
    // The constructor applies the first preset before the container is laid out; resize() follows.
    if ((this.layers as RenderLayer[] | undefined) !== undefined) this.applyLayout();
    // Layers do not exist yet while the constructor applies the first preset.
    (this.layers as RenderLayer[] | undefined)
      ?.find((l): l is EffectsLayer => l.id === 'effects')
      ?.setSmoke(preset.ambientMotion);
    (this.layers as RenderLayer[] | undefined)
      ?.find((l): l is AgentsLayer => l.id === 'agents')
      ?.setDetail(preset.residentDetail);
    if ((this.layers as RenderLayer[] | undefined) !== undefined) this.setFigureNear(preset.figureNear);
    this.invalidate();
  }

  // --- Following residents and bubbles. ---------------------------------------------

  private followId: number | null = null;

  follow(residentId: number | null): void {
    const starting = residentId !== null && residentId !== this.followId;
    if (this.walk) this.walkWith(null);
    this.followId = residentId;
    // A follow from a wide view comes down beside the resident (the zoom curve's street view).
    if (starting && this.rig.look.distance > FOLLOW_NEAR * 1.4) {
      const p = this.layer<AgentsLayer>('agents').positionOf(residentId);
      if (p) this.rig.focus(p.x, p.z, FOLLOW_NEAR);
    }
    this.followStep(0);
  }

  // --- Walking with a villager (input/walk.ts). ------------------------------------------

  private walk: WalkTracker | null = null;
  private walkConsider = 0;

  /**
   * Walks with a resident (null stops): the camera comes down behind them and walks their way
   * (`WalkTracker`), on the follow's close-up path; `seed` is where to wait should they be indoors
   * (their home). Per seat; sends nothing. The caller keeps the
   * player's view to put back (`rig.saveView` / `restoreView`).
   */
  walkWith(residentId: number | null, seed?: { x: number; z: number } | null): void {
    if (residentId === null) {
      if (this.walk) this.followId = null;
      this.walk = null;
      this.rig.walkTo(null);
      return;
    }
    if (this.walk && this.followId === residentId) return;
    // A hand over keeps the heading the view already has, so the glide to them turns no further than it must.
    this.walk = new WalkTracker(this.rig.look.yaw);
    if (seed) this.walk.seed(seed.x, seed.z);
    this.followId = residentId;
    this.followStep(0);
  }

  /** The walk under way, for the interface: who, the phase, how long in it, where last seen. */
  get walking(): {
    id: number;
    phase: WalkPhase;
    inPhase: number;
    at: { x: number; z: number } | null;
  } | null {
    const w = this.walk;
    if (!w || this.followId === null) return null;
    return { id: this.followId, phase: w.phase, inPhase: w.inPhase, at: w.lastSeen };
  }

  /** The heading and gait of a resident out of doors, as drawn, or null. */
  private simWay(id: number): SimWay | null {
    const L = this.mirror.folk;
    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
      if (L[o + AgentField.id] !== id) continue;
      const anim = L[o + AgentField.anim]!;
      return { heading: L[o + AgentField.heading]!, moving: WALK_ANIMS.has(anim) };
    }
    return null;
  }

  /** Keeps the camera gliding after the followed resident (it waits at the door while they are inside). */
  private followStep(dt: number): void {
    if (this.followId === null) return;
    if (!this.mirror.residents.has(this.followId) && this.mirror.residents.size > 0) {
      this.followId = null;
      if (this.walk) this.walkWith(null);
      return;
    }
    const p = this.layer<AgentsLayer>('agents').positionOf(this.followId);
    if (this.walk) {
      const pose = this.walk.step(
        p ? { x: p.x, z: p.z } : null,
        dt,
        this.rig.reducedMotion,
        p ? this.simWay(this.followId) : null,
      );
      if (pose) this.rig.walkTo(pose);
      // Twice a second the walk looks for its clearest side (a few lookups along three sight lines).
      this.walkConsider += dt;
      if (this.walkConsider >= 0.5) {
        this.walkConsider = 0;
        const f = this.walk.focusPoint;
        if (f) this.walk.consider((yaw, distance) => this.rig.raiseFor({ x: f.x, z: f.z, yaw, distance }));
      }
      return;
    }
    if (p) this.rig.focus(p.x, p.z);
  }

  setBubbles(on: boolean): void {
    this.layer<AgentsLayer>('agents').setBubbles(on);
  }

  highlight(area: HighlightArea): void {
    this.layer<OverlaysLayer>('overlays').highlight(area);
  }

  /**
   * Debug only: pins the lighting phase to an hour of the day (fractional is fine), for screenshots
   * and look checks. null returns to the sim clock.
   */
  setDebugHour(hour: number | null): void {
    this.hourOverride = hour !== null && Number.isFinite(hour) ? hour : null;
    this.lightHour = -1;
    this.invalidate();
  }

  /**
   * Photo mode (17-presentation.md, Camera; C5F's strip drives it through `SeasonRender`): a
   * free camera beyond the play clamp, depth of field (a stronger tilt-shift about the focus), a
   * time of day for the light alone (the sim's clock never moves), and a PNG at one and a half times
   * the still frame's resolution (up to the GPU's limit).
   */
  readonly photo = {
    setPhoto: (on: boolean): void => {
      setFreeCamera(on);
      this.photoOn = on;
      this.layer<OverlaysLayer>('overlays').setSignsQuiet('photo', on);
      if (!on) {
        this.timeOfDay = null;
        this.lean.setDepthOfField(0);
        this.lightHour = -1;
      }
      this.invalidate();
    },
    setDepthOfField: (amount: number): void => {
      this.lean.setDepthOfField(Math.min(1, Math.max(0, amount)));
      this.invalidate();
    },
    setTimeOfDay: (hour: number | null): void => {
      this.timeOfDay = hour !== null && Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : null;
      this.lightHour = -1;
      this.invalidate();
    },
    savePng: (): Promise<Blob> => this.savePng(),
  };

  /**
   * Told each animation frame's interval in ms, what it drew (moving; still, a still frame or a
   * sample; idle, the cache or nothing) and the preset, while set. The frame-time sampler.
   */
  frameSink: ((ms: number, state: 'moving' | 'still' | 'idle', quality: Quality) => void) | null = null;

  /** Extra resolution for photo mode's PNG (1 otherwise). */
  private photoBoost = 1;
  /** Photo mode is on (the governor then develops to PHOTO_SAMPLES; V4A and V4B). */
  private photoOn = false;

  /**
   * Draws the picture at one and a half times the still frame's resolution and saves it.
   * When the governor develops photo mode's still (V4A's PHOTO_SAMPLES), it waits until the
   * samples reach the goal (`untilDeveloped`, at most `PHOTO_DEVELOP_TIMEOUT_MS`), then takes the
   * developed picture; with no refinement (V4.0's stub, Low) it saves at once, as before.
   */
  private async savePng(): Promise<Blob> {
    const canvas = this.three.domElement;
    const max = this.three.capabilities.maxTextureSize || 4096;
    const big = Math.max(canvas.width, canvas.height) || 1;
    this.photoBoost = Math.max(1, Math.min(1.5, (max * 0.9) / big));
    this.applyLayout();
    this.updateLighting();
    const cached = QUALITY_PRESETS[this.quality].stillCache;
    const develops = cached && refineGoal(this.governorInput()) > 0;
    if (develops && typeof requestAnimationFrame === 'function') {
      this.invalidate();
      await untilDeveloped(
        () => this.stats,
        () => new Promise((r) => requestAnimationFrame(r)),
        () => performance.now(),
      );
    }
    // Draw the picture now, at rest, and take the canvas in the same task (before it is cleared):
    // the developed still as it stands, or a fresh still frame where nothing develops.
    this.drawLean(performance.now(), !develops, cached);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    this.photoBoost = 1;
    this.applyLayout();
    this.invalidate();
    return blob ?? new Blob([], { type: 'image/png' });
  }

  /**
   * The view as the player sees it, small, for a note to the builders: a frame drawn now and
   * copied, in the same task, into a JPEG at most `maxWidth` pixels wide (null if the browser will
   * not). Cheaper than a photo: no extra resolution and no development wait.
   */
  snapshotJpeg(maxWidth: number, quality: number): string | null {
    try {
      const now = performance.now();
      this.drawLean(now, true, this.still.resting(now));
      const src = this.three.domElement;
      const scale = Math.min(1, maxWidth / Math.max(1, src.width));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(src.width * scale));
      out.height = Math.max(1, Math.round(src.height * scale));
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(src, 0, 0, out.width, out.height);
      return out.toDataURL('image/jpeg', quality);
    } catch {
      return null;
    } finally {
      this.invalidate();
    }
  }

  private captureTarget: WebGLRenderTarget | null = null;
  private readonly captureCamera = new PerspectiveCamera(FOV, 1.6, 0.5, 2000);
  /** The ink pass and its two targets, made on the first ink picture. */
  private inkPass: InkPass | null = null;
  private inkSource: WebGLRenderTarget | null = null;
  private inkOut: WebGLRenderTarget | null = null;
  /** Captures run one at a time, each at a rest. */
  private captureChain: Promise<unknown> = Promise.resolve();
  /** Pictures taken, frames waited for a rest, and the last one's cost in ms (main thread). */
  readonly captures = { taken: 0, waitedFrames: 0, lastMs: 0 };

  /**
   * A small picture of the valley about `focus` (tiles), `radius` tiles across, for the
   * Chronicle's snapshots. Drawn offscreen in one scene pass at twice the size into a float target,
   * then tone mapped, graded to sRGB and halved on the CPU into a PNG; the canvas never shows it.
   * The camera looks from the player's own bearing at 50 degrees. What the main view's culling has
   * put away (far chunks) may be missing from a snapshot of somewhere else.
   *
   * `CaptureOptions`: `style: 'ink'` is V4B's ink and wash for the books (`ink.ts`), and
   * `samples` the developed picture (V4X wires it through V4A's accumulation). A capture waits
   * for the camera to rest (`untilRest`) and captures run one at a time, so a picture never lands
   * on a moving frame; nothing asks for one while no book is open (`app/inkPictures.ts`).
   */
  capture(opts: CaptureOptions): Promise<Blob | null> {
    const run = this.captureChain.then(async () => {
      await this.untilRest();
      const t0 = performance.now();
      const blob = opts.style === 'ink' ? await this.captureInk(opts) : await this.capturePlain(opts);
      this.captures.taken++;
      this.captures.lastMs = performance.now() - t0;
      return blob;
    });
    this.captureChain = run.catch(() => null);
    return run;
  }

  /**
   * Resolves on the first frame the camera has held still for three frames (and no resident
   * is followed). Without animation frames (tests) it resolves at once.
   */
  private untilRest(): Promise<void> {
    if (typeof requestAnimationFrame !== 'function') return Promise.resolve();
    const last = new Float32Array(16);
    let still = 0;
    return new Promise((resolve) => {
      const step = () => {
        const m = this.camera.matrixWorld.elements;
        let same = true;
        for (let i = 0; i < 16; i++) if (Math.abs(m[i]! - last[i]!) > 1e-5) same = false;
        last.set(m);
        still = same && this.followId === null ? still + 1 : 0;
        if (still >= 3) resolve();
        else {
          this.captures.waitedFrames++;
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  private readonly captureAccum = new CaptureAccum();
  private inkScratch: WebGLRenderTarget | null = null;
  private readonly captureAim = new Vector3();

  /** A print's accumulation and scratch targets are large: let them go with the print's. */
  private releaseCaptureScratch(): void {
    this.captureAccum.dispose();
    this.inkScratch?.dispose();
    this.inkScratch = null;
  }

  /**
   * A developed capture. Sample 0 (the plain pixel and sun) goes into `first`, then the
   * jittered samples `refineJitter(1..n)` into `scratch` (or `first` again when nothing else of
   * sample 0 is wanted, as the plain picture), each drawn from the capture camera through
   * `drawSample` (every layer, no lens, the sun's shadow frustum fitted to the capture's aim) and
   * folded into a running mean on the GPU. Returns the mean's target; `first` keeps sample 0's depth.
   * The main view's shadow map, light, camera and render target are as they were after, and the
   * still frame is not touched (it is not even invalidated: no cache key reads any of this).
   */
  private developCapture(
    cam: PerspectiveCamera,
    dist: number,
    n: number,
    first: WebGLRenderTarget,
    scratch: WebGLRenderTarget | null,
    float: boolean,
    sky: Color | null,
  ): WebGLRenderTarget {
    const three = this.three;
    const shadows = three.shadowMap;
    const pending = shadows.needsUpdate;
    shadows.needsUpdate = false;
    const fit: CaptureFit = {
      center: this.captureAim,
      half: Math.min(MAX_HALF * 1.2, halfFor(dist) * 1.2),
      distance: dist,
    };
    const acc = this.captureAccum;
    acc.begin(first.width, first.height, float);
    for (const i of captureJitterIndices(n)) {
      const target = i === 0 || !scratch ? first : scratch;
      this.drawSample(refineJitter(i), target, cam, 'all', fit);
      acc.add(three, target.texture, sky);
    }
    shadows.needsUpdate = pending;
    return acc.target;
  }

  /** The capture camera about `opts.focus`, from the player's bearing at 50 degrees: its distance. */
  private aimCapture(opts: CaptureOptions): number {
    const [w, h] = opts.size;
    const cam = this.captureCamera;
    cam.aspect = w / h;
    cam.fov = FOV;
    const [fx, fz] = opts.focus;
    const tx = Math.min(MAP_SIZE - 1, Math.max(0, Math.floor(fx)));
    const tz = Math.min(MAP_SIZE - 1, Math.max(0, Math.floor(fz)));
    const y = levelY(this.mirror.height(tx, tz));
    const dist = (Math.max(10, opts.radius) / Math.tan(MathUtils.degToRad(FOV / 2))) * 0.62;
    const dir = this.camera.getWorldDirection(new Vector3());
    const yaw = Math.atan2(dir.x, dir.z);
    const pitch = MathUtils.degToRad(50);
    cam.position.set(
      fx - Math.sin(yaw) * Math.cos(pitch) * dist,
      y + Math.sin(pitch) * dist,
      fz - Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    cam.lookAt(fx, y, fz);
    this.captureAim.set(fx, y, fz);
    cam.near = Math.max(0.5, dist * 0.05);
    cam.far = dist * 6;
    cam.updateProjectionMatrix();
    cam.layers.mask = this.camera.layers.mask;
    return dist;
  }

  /** C5E's plain picture, exactly as before V4. */
  private async capturePlain(opts: CaptureOptions): Promise<Blob | null> {
    const [w, h] = opts.size;
    const sw = Math.max(2, Math.round(w * 2));
    const sh = Math.max(2, Math.round(h * 2));
    if (!this.captureTarget || this.captureTarget.width !== sw || this.captureTarget.height !== sh) {
      this.captureTarget?.dispose();
      this.captureTarget = new WebGLRenderTarget(sw, sh, { type: FloatType, depthBuffer: true });
    }
    const cam = this.captureCamera;
    const dist = this.aimCapture(opts);
    const three = this.three;
    const prev = three.getRenderTarget();
    const fog = this.scene.fog as Fog;
    const fogSave = { near: fog.near, far: fog.far };
    Object.assign(fog, hazeFor(dist));
    const n = this.captureDevelops() ? captureSampleCount(opts.samples, w, h) : 0;
    let source = this.captureTarget;
    if (n > 0) {
      source = this.developCapture(cam, dist, n, this.captureTarget, null, true, this.env.sky.value);
    } else {
      three.setRenderTarget(this.captureTarget);
      three.clear();
      three.render(this.scene, cam);
    }
    three.setRenderTarget(prev);
    Object.assign(fog, fogSave);
    const px = new Float32Array(sw * sh * 4);
    three.readRenderTargetPixels(source, 0, 0, sw, sh, px);
    if (n > 0 && w * h > 1_000_000) this.releaseCaptureScratch();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const img = g.createImageData(w, h);
    const exposure = this.lean.exposure;
    const sky = this.env.sky.value;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let r = 0;
        let gg = 0;
        let b = 0;
        for (let dj = 0; dj < 2; dj++)
          for (let di = 0; di < 2; di++) {
            const o = ((sh - 1 - (j * 2 + dj)) * sw + (i * 2 + di)) * 4;
            // Where nothing drew (beyond the valley), the sky's haze.
            const a = px[o + 3]!;
            r += a > 0 ? px[o]! : sky.r;
            gg += a > 0 ? px[o + 1]! : sky.g;
            b += a > 0 ? px[o + 2]! : sky.b;
          }
        const [tr, tg, tb] = toneMapColor([r / 4, gg / 4, b / 4], exposure);
        const q = (j * w + i) * 4;
        img.data[q] = srgb8(tr);
        img.data[q + 1] = srgb8(tg);
        img.data[q + 2] = srgb8(tb);
        img.data[q + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  /**
   * The ink picture. The valley is drawn once into a half float target with a depth texture
   * (twice the size for a slot, its own size with MSAA for a print, never a 3200 x 2400 float
   * buffer), inked on the GPU by `InkPass` into an 8-bit target the picture's size, and only those
   * bytes are read back (7.7 MB for a 1600 x 1200 print). A print's targets are let go at once.
   */
  private async captureInk(opts: CaptureOptions): Promise<Blob | null> {
    const [w, h] = opts.size.map((v) => Math.max(2, Math.round(v))) as [number, number];
    const k = inkScale(w, h);
    const sw = w * k;
    const sh = h * k;
    const three = this.three;
    if (!this.inkSource || this.inkSource.width !== sw || this.inkSource.height !== sh) {
      this.inkSource?.dispose();
      const depth = new DepthTexture(sw, sh, UnsignedIntType);
      this.inkSource = new WebGLRenderTarget(sw, sh, {
        type: HalfFloatType,
        depthBuffer: true,
        depthTexture: depth,
        samples: k === 1 ? Math.min(4, three.capabilities.maxSamples) : 0,
      });
    }
    if (!this.inkOut || this.inkOut.width !== w || this.inkOut.height !== h) {
      this.inkOut?.dispose();
      this.inkOut = new WebGLRenderTarget(w, h, { type: UnsignedByteType, depthBuffer: false });
    }
    const cam = this.captureCamera;
    const dist = this.aimCapture(opts);
    const prev = three.getRenderTarget();
    const fog = this.scene.fog as Fog;
    const fogSave = { near: fog.near, far: fog.far };
    Object.assign(fog, hazeFor(dist));
    // The page leaves out the interface's marks and the meadow's tufts (the wash says grass).
    const hidden = this.layers.flatMap((l, i) =>
      INK_LEAVES_OUT.includes(l.id) && this.roots[i]!.root.visible ? [this.roots[i]!.root] : [],
    );
    for (const root of hidden) root.visible = false;
    const n = this.captureDevelops() ? captureSampleCount(opts.samples, w, h) : 0;
    let color: WebGLRenderTarget = this.inkSource;
    if (n > 0) {
      if (!this.inkScratch || this.inkScratch.width !== sw || this.inkScratch.height !== sh) {
        this.inkScratch?.dispose();
        this.inkScratch = new WebGLRenderTarget(sw, sh, {
          type: HalfFloatType,
          depthBuffer: true,
          samples: k === 1 ? Math.min(4, three.capabilities.maxSamples) : 0,
        });
      }
      this.passHidden = hidden;
      color = this.developCapture(cam, dist, n, this.inkSource, this.inkScratch, false, null);
      this.passHidden = null;
    } else {
      three.setRenderTarget(this.inkSource);
      three.clear();
      three.render(this.scene, cam);
    }
    three.setRenderTarget(prev);
    for (const root of hidden) root.visible = true;
    Object.assign(fog, fogSave);
    this.inkPass ??= new InkPass();
    const [fx, fz] = opts.focus;
    const light = lightingAt(this.lightHour >= 0 ? this.lightHour : 12);
    this.inkPass.render(
      three,
      {
        color: color.texture,
        depth: this.inkSource.depthTexture!,
        src: [sw, sh],
        near: cam.near,
        far: cam.far,
        fov: cam.fov,
        focusZ: dist,
        exposure: this.lean.exposure,
        seed: Math.floor(fx) * 31 + Math.floor(fz) * 17,
        night: light.night,
        warmth: light.warmth,
      },
      this.inkOut,
    );
    const px = new Uint8Array(w * h * 4);
    three.readRenderTargetPixels(this.inkOut, 0, 0, w, h, px);
    if (k === 1) {
      // A print's targets are large: let them go rather than keep them for the next slot.
      this.inkSource.dispose();
      this.inkSource = null;
      this.inkOut.dispose();
      this.inkOut = null;
      this.releaseCaptureScratch();
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const img = g.createImageData(w, h);
    const row = w * 4;
    for (let j = 0; j < h; j++) img.data.set(px.subarray((h - 1 - j) * row, (h - j) * row), j * row);
    g.putImageData(img, 0, 0);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  }

  /** The active quality preset. */
  get qualityLevel(): Quality {
    return this.quality;
  }

  project(x: number, y: number, z: number): { x: number; y: number; onScreen: boolean } | null {
    const rect = this.rect();
    if (rect.width === 0 || rect.height === 0) return null;
    const p = this.projected.set(x, y, z).project(this.camera);
    const behind = p.z > 1 || p.z < -1;
    const onScreen = !behind && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
    // Behind the camera the projection flips; mirror it so off-screen arrows point the right way.
    const sx = behind ? -p.x : p.x;
    const sy = behind ? -p.y : p.y;
    return { x: ((sx + 1) / 2) * rect.width, y: ((1 - sy) / 2) * rect.height, onScreen };
  }

  /** Client coordinates of a tile's center, or null when it is off screen (used by tests). */
  screenOf(x: number, z: number): { x: number; y: number } | null {
    const p = new Vector3(x + 0.5, levelY(this.mirror.height(x, z)), z + 0.5).project(this.camera);
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    const rect = this.rect();
    return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
  }

  /** Client coordinates of a fixed point position (decor), or null when off screen. */
  screenOfFp(fx: number, fz: number): { x: number; y: number } | null {
    const x = fpToWorld(fx);
    const z = fpToWorld(fz);
    const p = new Vector3(x, levelY(this.mirror.height(Math.floor(x), Math.floor(z))), z).project(
      this.camera,
    );
    if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
    const rect = this.rect();
    return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
  }

  get canvas(): HTMLCanvasElement {
    return this.three.domElement;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.resizeObserver.disconnect();
    this.rig.dispose();
    for (const layer of this.layers) layer.dispose();
    this.material.dispose();
    this.figures.dispose();
    disposeLightMap(this.env);
    this.gpuTimer.dispose();
    this.lean.dispose();
    this.still.dispose();
    this.sampleSun.dispose();
    this.skyMaterial.dispose();
    this.inkPass?.dispose();
    this.inkSource?.dispose();
    this.inkOut?.dispose();
    this.inkScratch?.dispose();
    this.captureAccum.destroy();
    this.three.dispose();
    this.three.domElement.remove();
    this.scene.background = new Color(0);
  }
}

/** Linear to an sRGB byte. */
function srgb8(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(s * 255);
}
