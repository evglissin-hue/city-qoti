// The camera of an evening walk (docs/spec/23-two-at-the-table.md, 3): at the height of your own people, a
// step or two behind your shoulder, on the way you came by, so that it never goes through a wall. It looks
// where you are going, turns with a drag as a head turns and drifts back. Pure: it is told where you are
// and hands back a pose; the renderer sets the lens by it.
import { MathUtils } from 'three';
import { smoothDamp } from './camera';
import type { OnPath, StrollPath } from '../render/strollPath';

/** How the walk is framed. All tiles, but for the lens and the angles. */
export const STROLL: StrollFraming = {
  /** The lens: wider than the valley's, as an eye is. Degrees, top to bottom. */
  fov: 44,
  /** Behind you, and off to the side the other of you is on, so that you stand at the edge of the picture. */
  back: 1.62,
  aside: 0.34,
  /** Over the ground: a little above a grown-up's hat. */
  height: 0.66,
  /** What it looks at: this far ahead along the way, this high. */
  ahead: 3.4,
  gaze: 0.47,
  /** Seated: further back and round to the side, to have the two of you and what you are looking at. */
  satBack: 2.1,
  satHeight: 0.72,
};

export interface StrollFraming {
  fov: number;
  back: number;
  aside: number;
  height: number;
  ahead: number;
  gaze: number;
  satBack: number;
  satHeight: number;
}

/** How far a head turns, and how long it stays turned before it drifts back (radians, seconds). */
const LOOK_YAW = 2.4;
const LOOK_UP = 0.55;
const LOOK_DOWN = 0.32;
const LOOK_STAYS = 2.2;
const LOOK_BACK = 1.1;
/** Smoothing times (seconds): the way it faces is slower than where it stands, as a head is. */
const SMOOTH_PLACE = 0.35;
const SMOOTH_YAW = 0.75;
const SMOOTH_HEIGHT = 0.4;

export interface StrollPose {
  x: number;
  y: number;
  z: number;
  /** The way it looks: round from +z, and up. */
  yaw: number;
  pitch: number;
  fov: number;
}

/** The short way round from `a` to `b`. */
export function turnTo(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface StrollWhere {
  path: StrollPath;
  /** The step of the way the walk is at. */
  step: number;
  /** Which side of the way you walk (tiles, right is positive), and whether somebody is beside you. */
  side: number;
  /** Seated: where, and the way the seat faces, and how far into sitting down (0 to 1). */
  seat?: { x: number; z: number; heading: number; share: number };
  /** The ground's height at a point. */
  ground(x: number, z: number): number;
}

export class StrollCamera {
  /** Where the look has been turned to by hand, and since when it has been let be. */
  private lookYaw = 0;
  private lookPitch = 0;
  private still = 0;
  private held = false;
  private readonly v = { x: { v: 0 }, z: { v: 0 }, y: { v: 0 }, yaw: { v: 0 }, pitch: { v: 0 } };
  private pose: StrollPose | null = null;
  private readonly a: OnPath = { x: 0, z: 0, heading: 0 };
  private readonly b: OnPath = { x: 0, z: 0, heading: 0 };

  /** Reduced motion: it cuts to each new framing and never glides. */
  reduced = false;

  /** Starts from a pose already on the screen, to come down from it (null cuts to the street). */
  from(pose: StrollPose | null): void {
    this.pose = pose ? { ...pose } : null;
    for (const v of Object.values(this.v)) v.v = 0;
  }

  /** Turns the head (radians); `holding` while a button or a key is down. */
  look(yaw: number, pitch: number, holding = false): void {
    this.lookYaw = MathUtils.clamp(this.lookYaw + yaw, -LOOK_YAW, LOOK_YAW);
    this.lookPitch = MathUtils.clamp(this.lookPitch + pitch, -LOOK_DOWN, LOOK_UP);
    this.still = 0;
    this.held = holding;
  }

  /** The button is up: in a while it looks ahead again. */
  release(): void {
    this.held = false;
  }

  get turned(): { yaw: number; pitch: number } {
    return { yaw: this.lookYaw, pitch: this.lookPitch };
  }

  /** Where the camera means to be, before any easing. */
  goal(w: StrollWhere): StrollPose {
    const { path, step, side } = w;
    // Behind you on the way you came, not straight back: at a corner that would be somebody's parlor.
    const stand = path.beside(step - STROLL.back, 0, this.a);
    const lead = path.at(step + STROLL.ahead, this.b);
    const across = side === 0 ? STROLL.aside * 0.8 : side < 0 ? STROLL.aside : -STROLL.aside;
    // Near the start and the end the line stands still, and the camera goes on straight.
    const short = Math.max(0, STROLL.back - step);
    const h = stand.heading;
    let x = stand.x - Math.sin(h) * short - Math.cos(h) * across;
    let z = stand.z - Math.cos(h) * short + Math.sin(h) * across;
    const over = Math.max(0, step + STROLL.ahead - path.end);
    let tx = lead.x + Math.sin(lead.heading) * over;
    let tz = lead.z + Math.cos(lead.heading) * over;
    let up: number = STROLL.height;
    let gaze: number = STROLL.gaze;
    const seat = w.seat;
    if (seat && seat.share > 0) {
      // Behind the seat and a little to one side, looking where they look.
      const k = seat.share * seat.share * (3 - 2 * seat.share);
      const sx = seat.x - Math.sin(seat.heading + 0.32) * STROLL.satBack;
      const sz = seat.z - Math.cos(seat.heading + 0.32) * STROLL.satBack;
      x += (sx - x) * k;
      z += (sz - z) * k;
      tx += (seat.x + Math.sin(seat.heading) * 5 - tx) * k;
      tz += (seat.z + Math.cos(seat.heading) * 5 - tz) * k;
      up += (STROLL.satHeight - up) * k;
      gaze += (0.5 - gaze) * k;
    }
    const y = w.ground(x, z) + up;
    const ty = w.ground(tx, tz) + gaze;
    const far = Math.max(0.5, Math.hypot(tx - x, tz - z));
    return {
      x,
      y,
      z,
      yaw: Math.atan2(tx - x, tz - z),
      pitch: Math.atan2(ty - y, far),
      fov: STROLL.fov,
    };
  }

  /** So nearly there that the rest would only keep the picture from settling. */
  private near(p: StrollPose, g: StrollPose): boolean {
    const off = Math.abs(p.x - g.x) + Math.abs(p.y - g.y) + Math.abs(p.z - g.z);
    const turn =
      Math.abs(turnTo(p.yaw, g.yaw)) + Math.abs(p.pitch - g.pitch) + Math.abs(p.fov - g.fov) * 0.02;
    const going = Object.values(this.v).reduce((sum, v) => sum + Math.abs(v.v), 0);
    if (off > 2e-3 || turn > 2e-3 || going > 4e-3) return false;
    for (const v of Object.values(this.v)) v.v = 0;
    return true;
  }

  /** Moves on by `dt` seconds. */
  step(w: StrollWhere, dt: number): StrollPose {
    const g = this.goal(w);
    if (!this.held) {
      this.still += dt;
      if (this.still > LOOK_STAYS) {
        const k = 1 - Math.exp(-dt / LOOK_BACK);
        this.lookYaw = Math.abs(this.lookYaw) < 1e-3 ? 0 : this.lookYaw * (1 - k);
        this.lookPitch = Math.abs(this.lookPitch) < 1e-3 ? 0 : this.lookPitch * (1 - k);
      }
    }
    const p = this.pose;
    if (!p || this.reduced) {
      this.pose = g;
    } else {
      const d = Math.min(dt, 0.1);
      p.x = smoothDamp(p.x, g.x, this.v.x, SMOOTH_PLACE, d);
      p.z = smoothDamp(p.z, g.z, this.v.z, SMOOTH_PLACE, d);
      p.y = smoothDamp(p.y, g.y, this.v.y, SMOOTH_HEIGHT, d);
      p.yaw = smoothDamp(p.yaw, p.yaw + turnTo(p.yaw, g.yaw), this.v.yaw, SMOOTH_YAW, d);
      p.pitch = smoothDamp(p.pitch, g.pitch, this.v.pitch, SMOOTH_YAW, d);
      p.fov += (g.fov - p.fov) * (1 - Math.exp(-d / 0.8));
      if (this.near(p, g)) this.pose = g;
    }
    const at = this.pose!;
    return { ...at, yaw: at.yaw - this.lookYaw, pitch: at.pitch + this.lookPitch };
  }
}
