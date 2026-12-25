import { MAP_SIZE, type MapReader } from '@qoti/sim';
import { MathUtils, Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { levelY } from '../render/coords';
import { WheelClassifier } from './gesture';
import { isTyping } from './typing';

// Camera rules from docs/spec/17-presentation.md: FOV 30, pitch 30 to 65 (default 45), free yaw,
// distance 4.5 to 320 tiles (the zoom curve brings the view down to the street below 20),
// smooth damping, clamped to the valley, never inside the ground or a roof.
export const FOV = 30;
const PLAY = {
  pitchMin: MathUtils.degToRad(30),
  pitchMax: MathUtils.degToRad(65),
  distMin: 4.5,
  distMax: 320,
  margin: 0,
};
// Photo mode's free camera, beyond the play clamp (17-presentation.md, Camera).
const FREE = {
  pitchMin: MathUtils.degToRad(8),
  pitchMax: MathUtils.degToRad(85),
  distMin: 3,
  distMax: 420,
  margin: 48,
};
let limits = PLAY;

/**
 * The zoom curve: from STREET_FROM tiles in, the view comes down toward the street. The
 * player's pitch (30 to 65 degrees) eases toward STREET_PITCH plus a share of their own tilt, so
 * at the nearest (STREET_AT) the default 45 stands at 18 degrees and the range is 9 to 30, and
 * the gaze lifts from the ground toward the horizon so the sky and the far valley come into view.
 */
export const STREET_FROM = 20;
export const STREET_AT = PLAY.distMin;
export const STREET_PITCH = MathUtils.degToRad(18);
/** How much of the player's own tilt (away from 45 degrees) still shows at street level. */
const STREET_TILT_SHARE = 0.6;
/** The lowest a curved pitch goes (photo mode's 8 degrees, curved). */
const STREET_PITCH_FLOOR = MathUtils.degToRad(5);
/** At the nearest, the gaze rises by up to this share of the camera's height over the focus. */
export const GAZE_LIFT = 0.65;
/** The focus stays at most this far under the middle of the view (radians; half the view is 15 degrees). */
const FOCUS_BELOW = MathUtils.degToRad(11);
/** Walking with someone, the focus sits at most this far under the middle of the view. */
const WALK_FOCUS_BELOW = MathUtils.degToRad(4);
/** The camera keeps this far above whatever is under it (ground, roof or tree), in tiles. */
export const CLEARANCE = 0.35;
/** A tree's crown, for the clearance (leaf-card trees stand up to about this, in tiles). */
const TREE_TOP = 1.7;

/** At the nearest, the renderer's detail distances shrink by this share (renderer.ts). */
export const STREET_DETAIL_CUT = 0.6;

/** Following a resident from farther out than this comes in to FOLLOW_NEAR, beside them. */
export const FOLLOW_NEAR = 10;

/** How far into the street the camera has come at `distance`: 0 from STREET_FROM out, 1 at STREET_AT. */
export function streetShare(distance: number): number {
  const x = MathUtils.clamp((STREET_FROM - distance) / (STREET_FROM - STREET_AT), 0, 1);
  return x * x * (3 - 2 * x);
}

/** The pitch shown for the player's `pitch` at `distance` (the zoom curve). Pure, for tests. */
export function curvedPitch(pitch: number, distance: number): number {
  const street = Math.max(STREET_PITCH_FLOOR, STREET_PITCH + (pitch - ORBIT_PITCH) * STREET_TILT_SHARE);
  return pitch + (Math.min(street, pitch) - pitch) * streetShare(distance);
}

/** The share of the camera's height over the focus the gaze rises by at `distance`. */
export function gazeLift(distance: number): number {
  const t = streetShare(distance);
  return GAZE_LIFT * t * t;
}

/**
 * The camera's height at (x, z) clear of what stands under it: the ground, and from
 * `obstacle` (a roof's or a tree's top, absent none) whichever is higher, plus CLEARANCE.
 */
export function clearHeight(ground: number, obstacle: number | null): number {
  return Math.max(ground, obstacle ?? ground) + CLEARANCE;
}
/** Photo mode lifts the play clamp (pitch, distance and the valley's edge); off restores it. */
export function setFreeCamera(on: boolean): void {
  limits = on ? FREE : PLAY;
}
// Critically damped smoothing times in seconds: hands-on input settles fast, a focus glides.
const SMOOTH_INPUT = 0.16;
const SMOOTH_FOCUS = 0.42;
const SMOOTH_REDUCED = 0.04;
/**
 * A tea break's glide (`setDrift`): long enough that following a resident looks like a slow
 * walk beside them and the move from the player's view to the busiest place takes a few seconds.
 */
export const SMOOTH_DRIFT = 1.6;
/** While a tea break follows a resident the view turns about them, a full turn in four minutes. */
export const DRIFT_TURN = (2 * Math.PI) / 240;
/** A tea break circles at the play camera's default pitch, inside the play clamp. */
export const ORBIT_PITCH = MathUtils.degToRad(45);
/** Walking with a villager, the camera glides after them a touch slower than a focus. */
export const SMOOTH_WALK = 0.6;
/** A tea break never circles faster than a full turn in a minute. */
const ORBIT_MAX_SPEED = (2 * Math.PI) / 60;

/**
 * The pose a tea break's circle asks for, kept inside the play clamp whatever it is given (a
 * pitch of 45 degrees and a distance from 4.5 to 320 tiles; P6C: the zoom curve and the clearance
 * keep a close circle above the roofs and never inside a wall), and its speed kept slow. Pure, for tests.
 */
export function orbitGoal(around: CameraOrbit): {
  x: number;
  z: number;
  pitch: number;
  distance: number;
  speed: number;
} {
  return {
    x: MathUtils.clamp(around.x, 0, MAP_SIZE),
    z: MathUtils.clamp(around.z, 0, MAP_SIZE),
    pitch: MathUtils.clamp(ORBIT_PITCH, PLAY.pitchMin, PLAY.pitchMax),
    distance: MathUtils.clamp(around.distance, PLAY.distMin, PLAY.distMax),
    speed: MathUtils.clamp(
      Number.isFinite(around.speed) ? around.speed : 0,
      -ORBIT_MAX_SPEED,
      ORBIT_MAX_SPEED,
    ),
  };
}

/** Where the clearance looks round the camera: its spot and four points a third of a tile out. */
const CLEAR_SAMPLES: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.35, 0.35],
  [-0.35, 0.35],
  [0.35, -0.35],
  [-0.35, -0.35],
];

/** From where along the way from the focus (0) to the camera (1) a roof may block the sight line. */
const SIGHT_FROM = 0.25;
/** How far over a roof the sight line passes, in tiles. */
const SIGHT_MARGIN = 0.15;
/** Walking, the sight line is checked from this share of the way out (a villager has no roof of their own). */
const WALK_SIGHT_FROM = 0.1;
/** Walking with someone, the sight line is this wide either side (tiles). */
const SIGHT_BAND = 0.25;
/** At most this share of the distance in raise (the view tips to about 60 degrees at most). */
const SIGHT_RAISE_MAX = 1.3;

/** A set piece's near plane, and the glide home from one, in seconds. */
const STAGE_NEAR = 0.15;
const STAGE_HOME = 0.7;

type Field = 'x' | 'z' | 'yaw' | 'pitch' | 'distance';
const FIELDS: readonly Field[] = ['x', 'z', 'yaw', 'pitch', 'distance'];

/**
 * One step of a critically damped spring toward `target` (the SmoothDamp closed form). Smooth
 * start, no overshoot, frame rate independent. Returns the new value; writes the new velocity.
 */
export function smoothDamp(
  current: number,
  target: number,
  vel: { v: number },
  smoothTime: number,
  dt: number,
): number {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * decay;
  return target + (change + temp) * decay;
}

function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

interface View {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}

/**
 * A camera pose to put back exactly (tea-break mode keeps the player's view while it drifts,
 * and any input restores it): the ground point looked at, yaw and pitch in radians, the distance.
 */
export type CameraView = View;

/**
 * A set piece's camera (the things that take two): where it stands and what it looks at, in tiles and world
 * heights, clear of the play clamp, the street's curve and the roofs. `ease` is the glide's time in seconds.
 */
export interface StageShot {
  eye: readonly [x: number, y: number, z: number];
  look: readonly [x: number, y: number, z: number];
  ease: number;
}

/** What tea-break mode's camera circles: a ground point, at a distance, once a while. */
export interface CameraOrbit {
  x: number;
  z: number;
  distance: number;
  /** Radians a second; tea-break mode keeps it slow (V4C tunes it). */
  speed: number;
}

/**
 * The keys held down to move the view. They are the camera's alone: one press must never do two
 * things, so nothing else in the valley may answer to them (`app/keys.test.ts`).
 */
export const CAMERA_KEYS: readonly string[] = [
  ...['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'],
  ...['q', 'e', 'f', 'g', '+', '=', '-', '_'],
];

/**
 * Orbit-style camera around a ground target. Mouse: right-drag rotates, middle-drag pans, wheel
 * zooms. Trackpad: two-finger pan, pinch zoom, Shift+two-finger rotate. Keys: WASD or arrows pan,
 * Q and E rotate, F and G tilt, + and - zoom. Left clicks belong to tools.
 */
export class CameraController {
  private readonly view: View = {
    x: MAP_SIZE / 2,
    z: MAP_SIZE / 2,
    yaw: 0.5,
    pitch: MathUtils.degToRad(45),
    distance: 70,
  };
  private readonly goal: View = { ...this.view };
  private readonly vel: Record<Field, { v: number }> = {
    x: { v: 0 },
    z: { v: 0 },
    yaw: { v: 0 },
    pitch: { v: 0 },
    distance: { v: 0 },
  };
  private readonly groundVel = { v: 0 };
  private smooth = SMOOTH_INPUT;
  /** A tea break's slow glide is on. */
  private drift = false;
  /** The tea break's circle, while it turns. */
  private around: ReturnType<typeof orbitGoal> | null = null;
  /** Walking with a villager (`walkTo`): trees count on the sight line too. */
  private walking = false;
  private readonly wheel = new WheelClassifier();
  private readonly ray = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly hit = new Vector3();
  private readonly plane = new Plane(new Vector3(0, 1, 0), 0);
  private gestureScale = 1;
  /** Follows `prefers-reduced-motion`; the settings panel may also set it. */
  reducedMotion = prefersReducedMotion();
  private groundY = 0;
  /** How far the camera is eased up over a roof or a rise (clearance), and its velocity. */
  private raise = 0;
  private readonly raiseVel = { v: 0 };
  /** Something else has the camera (an evening walk): hands and keys leave this view where it is. */
  asleep = false;
  /** The top of whatever stands on a tile (a building's roof), absent none; the renderer sets it. */
  obstacleTop: ((x: number, z: number) => number | null) | null = null;
  /** A set piece has the camera (`stage`): where it is now and how fast it is moving, eye then look. */
  private staged: { shot: StageShot | null; at: number[]; vel: { v: number }[] } | null = null;
  private shake = 0;
  private shakeAt = 0;
  private drag: { mode: 'rotate' | 'pan'; x: number; y: number; id: number } | null = null;
  private readonly keys = new Set<string>();
  private readonly cleanup: (() => void)[] = [];

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly reader: MapReader,
    private readonly el: HTMLElement,
  ) {
    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement | Window,
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
      opts?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    on(el, 'pointerdown', (e) => {
      if (this.asleep || (e.button !== 1 && e.button !== 2)) return;
      e.preventDefault();
      // Shift+right-drag pans too, for mice without a middle button.
      const mode = e.button === 2 && !e.shiftKey ? 'rotate' : 'pan';
      this.drag = { mode, x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    });
    on(el, 'pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      if (this.drag.mode === 'rotate') this.rotateBy(-dx * 0.006, dy * 0.004);
      else this.panByPixels(dx, dy);
    });
    on(el, 'pointerup', (e) => {
      if (this.drag && e.pointerId === this.drag.id) this.drag = null;
    });
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'auxclick', (e) => e.preventDefault());
    on(
      el,
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.asleep) return;
        const g = this.wheel.classify(e, performance.now());
        if (g.kind === 'zoom') this.zoomAt(g.factor, e.clientX, e.clientY);
        else if (g.kind === 'rotate') this.rotateBy(g.dYaw, 0);
        else this.panByPixels(g.dx, g.dy);
      },
      { passive: false },
    );
    // Safari reports trackpad pinches as gesture events instead of ctrl+wheel.
    const gesture = (e: Event) => {
      e.preventDefault();
      if (this.asleep) return;
      const g = e as Event & { scale?: number; clientX?: number; clientY?: number };
      const scale = g.scale ?? 1;
      if (e.type === 'gesturestart') this.gestureScale = scale;
      else if (scale > 0) {
        const r = el.getBoundingClientRect();
        this.zoomAt(
          this.gestureScale / scale,
          g.clientX ?? r.left + r.width / 2,
          g.clientY ?? r.top + r.height / 2,
        );
        this.gestureScale = scale;
      }
    };
    for (const type of ['gesturestart', 'gesturechange']) {
      el.addEventListener(type, gesture, { passive: false });
      this.cleanup.push(() => el.removeEventListener(type, gesture));
    }
    on(window, 'keydown', (e) => {
      if (this.asleep || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (CAMERA_KEYS.includes(key)) this.keys.add(key);
    });
    on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.keys.clear());
  }

  /** The ground point the camera turns about (with the gaze lifted it no longer looks at it). */
  get focusPoint(): { x: number; y: number; z: number; lift: number } {
    const v = this.view;
    if (this.staged) {
      const [, , , x, y, z] = this.staged.at as [number, number, number, number, number, number];
      return { x, y, z, lift: GAZE_LIFT };
    }
    return { x: v.x, y: this.groundY, z: v.z, lift: gazeLift(v.distance) };
  }

  /** Where the camera looks, for the ambience: ground focus, yaw and distance. */
  get look(): { x: number; z: number; yaw: number; distance: number } {
    const v = this.view;
    if (this.staged) {
      const [ex, ey, ez, x, y, z] = this.staged.at as [number, number, number, number, number, number];
      return { x, z, yaw: Math.atan2(ex - x, ez - z), distance: Math.hypot(ex - x, ey - y, ez - z) };
    }
    return { x: v.x, z: v.z, yaw: v.yaw, distance: v.distance };
  }

  private get worldPerPixel(): number {
    const height = this.el.clientHeight || 1;
    return (2 * this.view.distance * Math.tan(MathUtils.degToRad(FOV / 2))) / height;
  }

  /** Drag the ground: the point under the cursor follows it. */
  panByPixels(dx: number, dy: number): void {
    this.smooth = SMOOTH_INPUT;
    this.around = null;
    const s = this.worldPerPixel;
    const forwardScale = s / Math.max(0.5, Math.sin(curvedPitch(this.view.pitch, this.view.distance)));
    const yaw = this.goal.yaw;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    this.goal.x -= rightX * dx * s - fwdX * dy * forwardScale;
    this.goal.z -= rightZ * dx * s - fwdZ * dy * forwardScale;
    this.clamp();
  }

  rotateBy(dYaw: number, dPitch: number): void {
    this.smooth = SMOOTH_INPUT;
    this.around = null;
    this.goal.yaw += dYaw;
    this.goal.pitch = MathUtils.clamp(this.goal.pitch + dPitch, limits.pitchMin, limits.pitchMax);
  }

  zoomBy(factor: number): void {
    this.smooth = SMOOTH_INPUT;
    this.around = null;
    this.goal.distance = MathUtils.clamp(this.goal.distance * factor, limits.distMin, limits.distMax);
  }

  /** Zooms toward (or away from) the ground point under the cursor, so it stays put. */
  zoomAt(factor: number, clientX: number, clientY: number): void {
    const before = this.goal.distance;
    this.zoomBy(factor);
    const ratio = this.goal.distance / before;
    if (ratio === 1) return;
    const p = this.groundAt(clientX, clientY);
    if (!p) return;
    let px = p.x;
    let pz = p.z;
    // With the gaze lifted toward the horizon, the ground under the screen's middle lies past
    // the focus; measure the cursor from there, so zooming at the middle never drifts the view.
    if (gazeLift(this.view.distance) > 0) {
      const r = this.el.getBoundingClientRect();
      const mx = p.x;
      const mz = p.z;
      const mid = this.groundAt(r.left + r.width / 2, r.top + r.height / 2);
      if (!mid) return;
      px = this.view.x + (mx - mid.x);
      pz = this.view.z + (mz - mid.z);
    }
    this.goal.x = px + (this.goal.x - px) * ratio;
    this.goal.z = pz + (this.goal.z - pz) * ratio;
    this.clamp();
  }

  /** The point on the ground plane under a canvas pixel, if the ray reaches it. */
  private groundAt(clientX: number, clientY: number): Vector3 | null {
    const r = this.el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    this.plane.constant = -this.groundY;
    const p = this.ray.ray.intersectPlane(this.plane, this.hit);
    if (!p) return null;
    const far = this.view.distance * 6;
    if (Math.abs(p.x - this.view.x) > far || Math.abs(p.z - this.view.z) > far) return null;
    return p;
  }

  /**
   * Glides to a spot (go to partner, inspector links). Instant when motion is reduced. An
   * optional pitch (radians, kept inside the clamp) for the tea break's follow.
   */
  focus(x: number, z: number, distance?: number, pitch?: number): void {
    // While a tea break drifts, a follow glides slowly, like a walk beside the resident.
    this.smooth = this.drift ? SMOOTH_DRIFT : SMOOTH_FOCUS;
    this.around = null;
    this.goal.x = x;
    this.goal.z = z;
    if (distance !== undefined)
      this.goal.distance = MathUtils.clamp(distance, limits.distMin, limits.distMax);
    if (pitch !== undefined) this.goal.pitch = MathUtils.clamp(pitch, limits.pitchMin, limits.pitchMax);
    this.clamp();
    if (this.reducedMotion) {
      Object.assign(this.view, this.goal);
      for (const f of FIELDS) this.vel[f].v = 0;
    }
  }

  /**
   * The ground point that puts (x, z) `dx` pixels right of the screen's center, and `up` pixels above it, at the
   * goal's view (a card on the left, the town beside it; a tray along the bottom, the site above it). Moving the
   * look point left along the screen's right axis moves everything on screen to the right, and moving it toward the
   * eye moves everything up; the ground lies away from the eye, so it takes more of it to go up than across.
   */
  offsetFocus(x: number, z: number, dx: number, up = 0): { x: number; z: number } {
    const height = this.el.clientHeight || 1;
    const perPixel = (2 * this.goal.distance * Math.tan(MathUtils.degToRad(FOV / 2))) / height;
    const { yaw, pitch } = this.goal;
    const back = (up * perPixel) / Math.max(0.2, Math.sin(pitch));
    return {
      x: x - Math.cos(yaw) * dx * perPixel + Math.sin(yaw) * back,
      z: z + Math.sin(yaw) * dx * perPixel + Math.cos(yaw) * back,
    };
  }

  /** The view the camera is settling on (its goal), to put back after a tea break. */
  saveView(): CameraView {
    return { ...this.goal };
  }

  /**
   * Puts a saved view back exactly: the goal and the shown view both, at once (any input during
   * a tea break restores the view where it was; no glide back, so nothing lands a pixel off).
   */
  restoreView(v: CameraView): void {
    this.around = null;
    this.walking = false;
    this.drift = false;
    this.smooth = SMOOTH_INPUT;
    Object.assign(this.goal, v);
    this.snap();
  }

  /**
   * Tea-break mode's slow circle about a point, or null to stop (the view stays
   * where the circle left it). The circle's center, distance and the play camera's 45 degree pitch
   * are the goal (inside the play clamp, `orbitGoal`), the yaw turns at `speed`, and the camera eases
   * onto it with the drift's long glide. Any hands-on move, a `focus` or a `restoreView` ends it.
   * With reduced motion the circle holds still (V4C's host never asks for one then).
   */
  orbit(around: CameraOrbit | null): void {
    if (!around) {
      this.around = null;
      return;
    }
    const o = orbitGoal(around);
    this.smooth = this.drift ? SMOOTH_DRIFT : SMOOTH_FOCUS;
    this.goal.x = o.x;
    this.goal.z = o.z;
    this.goal.pitch = o.pitch;
    this.goal.distance = o.distance;
    this.around = o;
  }

  /**
   * Walk with a villager. Eases onto `pose` (the ground point, yaw and distance; the player's
   * pitch, curved for the street, stays theirs) with the walk's glide, the yaw the short way round,
   * and keeps trees as well as roofs off the sight line. Reduced motion cuts to it. null stops
   * (the view stays where it is; `restoreView` puts the player's back).
   */
  walkTo(pose: { x: number; z: number; yaw: number; distance: number } | null): void {
    if (!pose) {
      this.walking = false;
      this.smooth = SMOOTH_INPUT;
      return;
    }
    this.walking = true;
    this.around = null;
    this.smooth = SMOOTH_WALK;
    this.goal.x = pose.x;
    this.goal.z = pose.z;
    const turn = 2 * Math.PI;
    this.goal.yaw = pose.yaw + Math.round((this.view.yaw - pose.yaw) / turn) * turn;
    this.goal.distance = MathUtils.clamp(pose.distance, limits.distMin, limits.distMax);
    this.clamp();
    if (this.reducedMotion) {
      Object.assign(this.view, this.goal);
      for (const f of FIELDS) this.vel[f].v = 0;
    }
  }

  /** Whether a walk is framing the view. */
  get walkingWith(): boolean {
    return this.walking;
  }

  /**
   * How far (tiles) the camera would have to rise over its street curve to stand clear and see
   * the focus, were it at `pose` (the walk's sight line: roofs and crowns). The walk asks this of a
   * few yaws to pick the clearest side. Leaves the camera as it was.
   */
  raiseFor(pose: { x: number; z: number; yaw: number; distance: number }): number {
    const v = this.view;
    const keep = {
      x: v.x,
      z: v.z,
      yaw: v.yaw,
      distance: v.distance,
      ground: this.groundY,
      walking: this.walking,
    };
    v.x = pose.x;
    v.z = pose.z;
    v.yaw = pose.yaw;
    v.distance = pose.distance;
    this.groundY = this.targetGround();
    this.walking = true;
    const need = this.clearance().total;
    v.x = keep.x;
    v.z = keep.z;
    v.yaw = keep.yaw;
    v.distance = keep.distance;
    this.groundY = keep.ground;
    this.walking = keep.walking;
    return need;
  }

  /**
   * Hands the camera to a set piece, or takes it back with null: it glides from wherever it is to the shot,
   * and from the shot back to the player's own view, which it kept. With reduced motion it cuts.
   */
  stage(shot: StageShot | null): void {
    if (!this.staged) {
      if (!shot) return;
      const p = this.camera.position;
      const d = this.camera.getWorldDirection(new Vector3());
      // What it looks at now, taken as far off as what it is about to look at.
      const far = Math.hypot(p.x - shot.look[0], p.y - shot.look[1], p.z - shot.look[2]);
      const at = [p.x, p.y, p.z, p.x + d.x * far, p.y + d.y * far, p.z + d.z * far];
      this.staged = { shot, at, vel: at.map(() => ({ v: 0 })) };
    }
    this.staged.shot = shot;
    if (this.reducedMotion) {
      if (shot) this.applyStage((this.staged.at = [...shot.eye, ...shot.look]));
      else {
        this.staged = null;
        this.apply();
      }
    }
  }

  /** Something heavy came down near a set piece's camera: it is felt, `size` tiles of it, and dies away. */
  jolt(size: number): void {
    if (this.reducedMotion) return;
    this.shake = Math.max(this.shake, size);
    this.shakeAt = 0;
  }

  /** Whether a set piece has the camera (or is still handing it back). */
  get onStage(): boolean {
    return this.staged !== null;
  }

  private applyStage(at: readonly number[]): void {
    const jolt = this.shake * Math.cos(this.shakeAt * 46) * Math.exp(-this.shakeAt * 7);
    this.camera.position.set(at[0]!, at[1]! + jolt, at[2]!);
    this.camera.lookAt(at[3]!, at[4]! + jolt * 0.4, at[5]!);
    if (this.camera.near !== STAGE_NEAR) {
      this.camera.near = STAGE_NEAR;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /** A step of a set piece's glide; true while it moves. */
  private stageStep(dt: number): boolean {
    const s = this.staged!;
    let to: readonly number[];
    let ease = STAGE_HOME;
    if (s.shot) {
      to = [...s.shot.eye, ...s.shot.look];
      ease = s.shot.ease;
    } else {
      // Home: to where the player's own view stands now, looking where it looks.
      this.apply();
      const p = this.camera.position;
      const d = this.camera.getWorldDirection(new Vector3());
      const far = Math.max(1, this.view.distance);
      to = [p.x, p.y, p.z, p.x + d.x * far, p.y + d.y * far, p.z + d.z * far];
    }
    let left = 0;
    const step = Math.min(dt, 0.1);
    if (this.shake > 0) {
      this.shakeAt += step;
      if (this.shakeAt > 0.8) this.shake = 0;
      left += 1;
    }
    for (let i = 0; i < 6; i++) {
      s.at[i] = smoothDamp(s.at[i]!, to[i]!, s.vel[i]!, ease, step);
      left += Math.abs(to[i]! - s.at[i]!) + Math.abs(s.vel[i]!.v);
    }
    if (left < 0.004) {
      if (!s.shot) {
        this.staged = null;
        this.apply();
        return true;
      }
      const still = s.vel.every((v) => v.v === 0);
      for (const v of s.vel) v.v = 0;
      for (let i = 0; i < 6; i++) s.at[i] = to[i]!;
      this.applyStage(s.at);
      return !still;
    }
    this.applyStage(s.at);
    return true;
  }

  /** Whether a tea break's circle is turning. */
  get orbiting(): boolean {
    return this.around !== null;
  }

  /**
   * Tea-break mode's slow glide: while it is on, `focus` and `orbit` ease with
   * `SMOOTH_DRIFT` instead of the interface's quicker glide. Off goes back to the hands-on glide.
   */
  setDrift(on: boolean): void {
    this.drift = on;
    this.smooth = on ? SMOOTH_DRIFT : SMOOTH_INPUT;
  }

  /** Jumps straight to a view, skipping the animation (first frame, tests). */
  snap(): void {
    Object.assign(this.view, this.goal);
    for (const f of FIELDS) this.vel[f].v = 0;
    this.groundY = this.targetGround();
    this.raise = this.raiseNeeded();
    this.raiseVel.v = 0;
    this.apply();
  }

  /** Puts the camera back where the view has it, after something else has moved it. */
  settle(): void {
    this.apply();
  }

  private clamp(): void {
    this.goal.x = MathUtils.clamp(this.goal.x, -limits.margin, MAP_SIZE + limits.margin);
    this.goal.z = MathUtils.clamp(this.goal.z, -limits.margin, MAP_SIZE + limits.margin);
  }

  private targetGround(): number {
    const tx = MathUtils.clamp(Math.floor(this.view.x), 0, MAP_SIZE - 1);
    const tz = MathUtils.clamp(Math.floor(this.view.z), 0, MAP_SIZE - 1);
    return levelY(this.reader.height(tx, tz));
  }

  /** Advances held keys and damping. Returns true while the camera is still moving. */
  update(dt: number): boolean {
    if (this.staged) return this.stageStep(dt);
    const k = this.keys;
    const pan = this.view.distance * 0.9 * dt;
    const px = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const pz = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
    if (px || pz) {
      this.smooth = SMOOTH_INPUT;
      const yaw = this.goal.yaw;
      this.goal.x += (Math.cos(yaw) * px + Math.sin(yaw) * pz) * pan;
      this.goal.z += (-Math.sin(yaw) * px + Math.cos(yaw) * pz) * pan;
      this.clamp();
    }
    if (k.has('q')) this.rotateBy(1.6 * dt, 0);
    if (k.has('e')) this.rotateBy(-1.6 * dt, 0);
    if (k.has('f')) this.rotateBy(0, 0.9 * dt);
    if (k.has('g')) this.rotateBy(0, -0.9 * dt);
    if (k.has('+') || k.has('=')) this.zoomBy(Math.exp(-1.4 * dt));
    if (k.has('-') || k.has('_')) this.zoomBy(Math.exp(1.4 * dt));
    // The tea break's circle turns the goal's yaw; the drift's glide follows it round. A drift
    // with no circle (a follow) turns too, slower, so the view never comes to rest during a tea break
    // (a tea break is a moving camera: the still frame and its refinement never run under one).
    const turn = this.around ? this.around.speed : this.drift ? DRIFT_TURN : 0;
    if (turn !== 0 && !this.reducedMotion) this.goal.yaw += turn * Math.min(dt, 0.1);

    const v = this.view;
    const g = this.goal;
    const delta =
      Math.abs(g.x - v.x) +
      Math.abs(g.z - v.z) +
      Math.abs(g.yaw - v.yaw) * 20 +
      Math.abs(g.pitch - v.pitch) * 20 +
      Math.abs(g.distance - v.distance);
    const speed = FIELDS.reduce((sum, f) => sum + Math.abs(this.vel[f].v), 0);
    const ground = this.targetGround();
    const groundDelta = Math.abs(ground - this.groundY);
    const need = this.raiseNeeded();
    const raiseDelta = Math.abs(need - this.raise);
    if (delta < 0.001 && speed < 0.001 && groundDelta < 0.001 && raiseDelta < 0.001) {
      for (const f of FIELDS) this.vel[f].v = 0;
      this.raiseVel.v = 0;
      return false;
    }
    const smooth = this.reducedMotion ? SMOOTH_REDUCED : this.smooth;
    const step = Math.min(dt, 0.1);
    for (const f of FIELDS) v[f] = smoothDamp(v[f], g[f], this.vel[f], smooth, step);
    this.groundY = smoothDamp(this.groundY, ground, this.groundVel, SMOOTH_FOCUS, step);
    // Ease up over a roof or a rise (and back down past it); apply() never lets it clip.
    this.raise = smoothDamp(this.raise, this.raiseNeeded(), this.raiseVel, SMOOTH_INPUT, step);
    if (Math.abs(this.raise) < 1e-4 && this.raiseNeeded() === 0) this.raise = 0;
    this.apply();
    return true;
  }

  /** The camera's place on its curve before any clearance: x, height over the focus, z. */
  private pose(): { x: number; h: number; z: number } {
    const v = this.view;
    const pitch = curvedPitch(v.pitch, v.distance);
    const horizontal = v.distance * Math.cos(pitch);
    return {
      x: v.x + Math.sin(v.yaw) * horizontal,
      h: v.distance * Math.sin(pitch),
      z: v.z + Math.cos(v.yaw) * horizontal,
    };
  }

  /** The highest clear height over the camera's spot (its tile and a little round it). */
  private clearAt(x: number, z: number): number {
    let top = -Infinity;
    for (const [ox, oz] of CLEAR_SAMPLES) {
      const tx = Math.floor(x + ox);
      const tz = Math.floor(z + oz);
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
      const ground = levelY(this.reader.height(tx, tz));
      const roof = this.obstacleTop?.(tx, tz) ?? null;
      const tree = this.reader.tree(tx, tz) ? ground + TREE_TOP : null;
      top = Math.max(top, clearHeight(ground, roof === null ? tree : Math.max(roof, tree ?? roof)));
    }
    return top;
  }

  /**
   * How far the camera must rise over its curve to clear what is under it, and to see over
   * any roof between it and the ground point it turns about (0 when clear). Capped so a tall
   * building right by the focus tips the view down steeply rather than flying it up.
   */
  private raiseNeeded(): number {
    return this.clearance().total;
  }

  /** The raise under the camera alone (`under`, a hard floor) and with the sight line (`total`). */
  private clearance(): { under: number; total: number } {
    // The wide views stand far above any roof; skip the lookups there.
    const v = this.view;
    if (v.distance > STREET_FROM * 1.5) return { under: 0, total: 0 };
    const p = this.pose();
    const under = this.clearAt(p.x, p.z) - (this.groundY + p.h);
    let need = under;
    if (this.obstacleTop) {
      // A sample every 0.4 tiles from a quarter of the way out (a roof right by the focus is the
      // focus's own building) to the camera. Walking with someone, every 0.2 tiles and a band
      // a quarter tile either side of the line, so an eave's corner never clips them.
      const len = Math.hypot(p.x - v.x, p.z - v.z);
      // Walking, the focus is the villager, not a building: look from much nearer them.
      const from = this.walking ? WALK_SIGHT_FROM : SIGHT_FROM;
      const steps = Math.ceil((len * (1 - from)) / (this.walking ? 0.2 : 0.4));
      const wide = this.walking && len > 0 ? SIGHT_BAND / len : 0;
      const sx = (p.z - v.z) * wide;
      const sz = -(p.x - v.x) * wide;
      for (let i = 0; i < steps; i++) {
        const share = from + ((1 - from) * i) / steps;
        const cx = v.x + (p.x - v.x) * share;
        const cz = v.z + (p.z - v.z) * share;
        for (let side = wide > 0 ? -1 : 0; side <= (wide > 0 ? 1 : 0); side++) {
          const tx = Math.floor(cx + sx * side);
          const tz = Math.floor(cz + sz * side);
          if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
          let top = this.obstacleTop(tx, tz);
          // Walking with someone, a tree's crown on the line counts as a roof does.
          if (this.walking && this.reader.tree(tx, tz)) {
            const crown = levelY(this.reader.height(tx, tz)) + TREE_TOP;
            top = top === null ? crown : Math.max(top, crown);
          }
          // The sight line from the focus rises share * height by here: lift it over the roof.
          if (top !== null) need = Math.max(need, (top + SIGHT_MARGIN - this.groundY) / share - p.h);
        }
      }
    }
    return {
      under: Math.max(0, under),
      total: MathUtils.clamp(need, Math.max(0, under), v.distance * SIGHT_RAISE_MAX + Math.max(0, under)),
    };
  }

  /**
   * How high over the focus the gaze aims: a share of the camera's height (as it stands, a
   * raise over a roof or a crown included, so the horizon keeps its place), but never so high that
   * the focus drops further than FOCUS_BELOW under the middle of the view.
   */
  private liftHeight(p: { x: number; z: number }, height: number): number {
    const share = gazeLift(this.view.distance);
    if (share <= 0 || height <= 0) return 0;
    const across = Math.max(0.5, Math.hypot(p.x - this.view.x, p.z - this.view.z));
    const focus = Math.atan(height / across);
    // Walking with someone, they stay nearer the middle (clear of the toolbar).
    const below = this.walking ? WALK_FOCUS_BELOW : FOCUS_BELOW;
    const gaze = Math.max(Math.atan((height * (1 - share)) / across), focus - below);
    return height - across * Math.tan(gaze);
  }

  private apply(): void {
    const v = this.view;
    const p = this.pose();
    // The eased raise, but never below the hard floor (a little under the clearance): no clipping.
    const floor = Math.max(0, this.clearance().under - CLEARANCE * 0.7);
    const y = this.groundY + p.h + Math.max(this.raise, floor);
    this.camera.position.set(p.x, y, p.z);
    // Closer in, the gaze rises off the ground toward the horizon (by a share of the curve's
    // height, so a raise over a roof looks down at the street instead).
    this.camera.lookAt(v.x, this.groundY + this.liftHeight(p, y - this.groundY), v.z);
    // The near plane comes in with the camera, so a roof just under it is never cut.
    const near = MathUtils.clamp(v.distance * 0.06, 0.15, 0.5);
    if (Math.abs(near - this.camera.near) > 0.005) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  dispose(): void {
    for (const fn of this.cleanup) fn();
  }
}
