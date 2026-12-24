// The camera of an evening walk (docs/spec/23-two-at-the-table.md, 3): at the height of your own people, a
// step or two behind your shoulder, on the way you came by, so that it never goes through a wall. It looks
// where you are going, turns with a drag as a head turns and drifts back. Pure: it is told where you are
// and hands back a pose; the renderer sets the lens by it.
import { MathUtils } from 'three';
import { smoothDamp } from './camera';
import type { OnPath, StrollPath } from '../render/strollPath';

/** The tool that lays a way (input/tools/way.ts), taken out by the lantern on the table. */
export const WAY_TOOL = 'way';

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
const SMOOTH_STAND = 0.8;
/** Seconds between looks about for a clearer place to stand. */
const LOOK_EVERY = 0.35;
/** The two of you are at most this far off the middle of the picture (radians). */
const LEAD_MOST = 0.34;
/** How much higher it goes over your heads where you turn on your heel (tiles). */
const OVER = 0.75;
/** How far down the picture your feet may be, as a share of its lower half. */
const FEET_IN = 0.9;

export interface StrollPose {
  x: number;
  y: number;
  z: number;
  /** The way it looks: round from +z, and up. */
  yaw: number;
  pitch: number;
  fov: number;
  /** How much of what is right before the lens is looked through (0 to 1): it could find nowhere clear to stand. */
  through: number;
}

/** Something as tall as an eye that stands by the way: a lamp post, a tree with its crown. */
export interface Tall {
  x: number;
  z: number;
  /** How wide it is at the height of an eye (tiles, from its middle). */
  r: number;
}

/** Where the camera may stand off the middle of the way (shares of `aside`), the one it likes best first. */
const STANDS = [1, 0.5, 0, -0.5, -1] as const;
/** And how far back, as shares of `back`. */
const BACKS = [1, 0.72, 0.52] as const;
/**
 * Where it may stand round the two of you when you sit (radians, from straight behind you), the one it likes
 * best first: behind a shoulder and looking where you look; then from the side; then, on a seat with its
 * back to a wall or a hedge, from in front, with the two of you in the picture and the house behind you.
 */
const SEAT_VIEWS = [0.32, -0.32, 0.72, -0.72, 1.25, -1.25, 2.5, -2.5, 2.05, -2.05] as const;
const SEAT_BACKS = [1, 0.76] as const;
/** Past this angle it looks at you and not at what you look at. */
const BEFORE = 1.6;
/** What each place further down that list costs, one inside a wall, and what stands between it and you. */
const LESS_LIKED_VIEW = 0.05;
const IN_WALL = 20;
const BETWEEN = 1.5;
/** What a stand costs that is not the one it likes, and what a new one must save before it is taken. */
const LESS_LIKED = 0.05;
const KEEP = 0.06;
/** Nothing stands nearer the lens than this (tiles). */
const ELBOW = 0.3;
/** From this wide a tall thing is a crown and not a post, and seconds for its nearest leaves to give way. */
const CROWN = 0.25;
const LEAVES = 0.22;
/** Half of what the picture shows across, near enough (radians). */
const HALF_ACROSS = 0.62;

/**
 * How much of the picture is taken up by what stands before a camera at (x, z) looking along `yaw`: every
 * tall thing by the angle it fills, the middle of the picture counted double, and anything against the lens
 * ruled out. Pure, for tests.
 */
export function inTheView(x: number, z: number, yaw: number, talls: readonly Tall[]): number {
  let sum = 0;
  for (const t of talls) {
    const dx = t.x - x;
    const dz = t.z - z;
    const d = Math.hypot(dx, dz);
    if (d > 4.5) continue;
    if (d < t.r + ELBOW) sum += 2 * (1 + (t.r + ELBOW - d));
    if (d < 0.05) continue;
    const off = Math.abs(turnTo(yaw, Math.atan2(dx, dz)));
    const half = Math.asin(Math.min(1, t.r / d));
    if (off - half > HALF_ACROSS) continue;
    // What is far off is scenery: it is what is near that stands in the way.
    const near = MathUtils.clamp((3.2 - d) / 2.4, 0, 1);
    sum += near * half * (2 - Math.min(1, off / HALF_ACROSS) * 1.4);
  }
  return sum;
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
  /** Seated: the middle of the two of you, the way you look from there, and how far into sitting down (0 to 1). */
  seat?: { x: number; z: number; heading: number; share: number };
  /** The ground's height at a point. */
  ground(x: number, z: number): number;
  /** What stands by the way as tall as an eye. */
  talls?: readonly Tall[];
  /** Whether a point is inside somebody's wall. */
  walled?(x: number, z: number): boolean;
}

type Seat = NonNullable<StrollWhere['seat']>;

/** Where a camera stands to look at a seat, and what it looks at. */
function seatPose(
  seat: Pick<Seat, 'x' | 'z' | 'heading'>,
  angle: number,
  back: number,
): { x: number; z: number; tx: number; tz: number; gaze: number } {
  const h = seat.heading + angle;
  const x = seat.x - Math.sin(h) * STROLL.satBack * back;
  const z = seat.z - Math.cos(h) * STROLL.satBack * back;
  if (Math.abs(angle) > BEFORE)
    return { x, z, tx: seat.x - Math.sin(h + 0.5) * 0.12, tz: seat.z - Math.cos(h + 0.5) * 0.12, gaze: 0.36 };
  // From the side it looks past you, not away from you.
  const on = 5 * Math.cos(angle) + 0.4;
  return {
    x,
    z,
    tx: seat.x + Math.sin(seat.heading) * on,
    tz: seat.z + Math.cos(seat.heading) * on,
    gaze: 0.5,
  };
}

/** How much of a tall thing stands in the line from a camera to a seat (0 to 1). */
function between(from: { x: number; z: number }, to: { x: number; z: number }, t: Tall): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const u = MathUtils.clamp(((t.x - from.x) * dx + (t.z - from.z) * dz) / (dx * dx + dz * dz), 0, 0.92);
  const off = Math.hypot(t.x - from.x - dx * u, t.z - from.z - dz * u);
  return MathUtils.clamp((t.r + 0.24 - off) / 0.3, 0, 1);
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
  private readonly c: OnPath = { x: 0, z: 0, heading: 0 };

  /** Where it has chosen to stand, as shares of `aside` and `back`, as they are eased, and when it last looked. */
  private stand: { aside: number; back: number } = { aside: 1, back: 1 };
  private asideNow = 1;
  private backNow = 1;
  private readonly va = { v: 0 };
  private readonly vb = { v: 0 };
  private sinceLook = Infinity;
  private leaves = 0;
  /** How it looks at the seat at the end, once it has looked about there. */
  private viewed: { key: string; angle: number; back: number } | null = null;

  /** Reduced motion: it cuts to each new framing and never glides. */
  reduced = false;

  /** Starts from a pose already on the screen, to come down from it (null cuts to the street). */
  from(pose: StrollPose | null): void {
    this.pose = pose ? { ...pose } : null;
    if (!pose) this.sinceLook = Infinity;
    for (const v of Object.values(this.v)) v.v = 0;
  }

  /** Turns the head (radians, to the left and up); `holding` while a button or a key is down. */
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
    const { path, step } = w;
    const lead = path.at(step + STROLL.ahead, this.b);
    const at = this.standAt(w, this.asideNow, this.backNow);
    let x = at.x;
    let z = at.z;
    const over = Math.max(0, step + STROLL.ahead - path.end);
    let tx = lead.x + Math.sin(lead.heading) * over;
    let tz = lead.z + Math.cos(lead.heading) * over;
    let up: number = STROLL.height;
    let gaze: number = STROLL.gaze;
    const seat = w.seat;
    if (seat && seat.share > 0) {
      const k = seat.share * seat.share * (3 - 2 * seat.share);
      const v = this.seatView(w, seat);
      const s = seatPose(seat, v.angle, v.back);
      x += (s.x - x) * k;
      z += (s.z - z) * k;
      tx += (s.tx - tx) * k;
      tz += (s.tz - tz) * k;
      up += (STROLL.satHeight - up) * k;
      gaze += (s.gaze - gaze) * k;
    }
    const me = path.beside(step, w.side, this.a);
    // Where you have just turned round there is no room behind you: it goes up and over instead.
    if (at.near) up += Math.max(0, 1 - Math.hypot(me.x - x, me.z - z) / STROLL.back) * OVER;
    const y = w.ground(x, z) + up;
    const ty = w.ground(tx, tz) + gaze;
    const far = Math.max(0.5, Math.hypot(tx - x, tz - z));
    // Up or down a hill it looks where the street goes, but never so far that either of you walks out of the
    // bottom of the picture.
    let feet = 0;
    for (const s of w.side === 0 ? [0] : [w.side, -w.side]) {
      const p = path.beside(step, s, this.a);
      const off = Math.max(0.5, Math.hypot(p.x - x, p.z - z));
      feet = Math.min(feet, Math.atan2(w.ground(p.x, p.z) - y, off));
    }
    const most = feet + MathUtils.degToRad(STROLL.fov / 2) * FEET_IN;
    // It looks where you are going, but at a corner never so far round that you walk out of the picture.
    const pair = path.at(step, this.c);
    const to = Math.atan2(pair.x - x, pair.z - z);
    const ahead = turnTo(to, Math.atan2(tx - x, tz - z));
    const held = seat && seat.share > 0.5 ? ahead : MathUtils.clamp(ahead, -LEAD_MOST, LEAD_MOST);
    return {
      x,
      y,
      z,
      yaw: to + held,
      pitch: Math.min(most, Math.atan2(ty - y, far)),
      fov: STROLL.fov,
      through: 0,
    };
  }

  /** The clearest view of the two of you sitting, chosen once for a seat. */
  private seatView(w: StrollWhere, seat: Seat): { angle: number; back: number } {
    const key = `${seat.x.toFixed(2)},${seat.z.toFixed(2)},${seat.heading.toFixed(2)}`;
    if (this.viewed?.key === key) return this.viewed;
    let best = { angle: SEAT_VIEWS[0] as number, back: SEAT_BACKS[0] as number };
    let least = Infinity;
    for (const [j, back] of SEAT_BACKS.entries())
      for (const [i, angle] of SEAT_VIEWS.entries()) {
        const s = seatPose(seat, angle, back);
        let cost = (i + j * 3) * LESS_LIKED_VIEW;
        cost += inTheView(s.x, s.z, Math.atan2(s.tx - s.x, s.tz - s.z), w.talls ?? []);
        for (const t of w.talls ?? []) cost += BETWEEN * between(s, seat, t);
        for (let u = 0; u < 0.8; u += 0.2)
          if (w.walled?.(s.x + (seat.x - s.x) * u, s.z + (seat.z - s.z) * u)) cost += u === 0 ? IN_WALL : 2;
        if (cost >= least) continue;
        least = cost;
        best = { angle, back };
      }
    this.viewed = { key, ...best };
    return best;
  }

  /** The ground under a camera that stands `aside` and `back` (shares of the framing's own). */
  private standAt(
    w: StrollWhere,
    aside: number,
    back: number,
  ): { x: number; z: number; yaw: number; near: boolean } {
    const { path, step, side } = w;
    const behind = STROLL.back * back;
    // The last time you turned on your heel: what is behind you now is where you were going then.
    let turned: number | undefined;
    for (const t of path.turns) if (t <= step && t > step - behind) turned = t;
    // Behind you on the way you came, not straight back: at a corner that would be somebody's parlor.
    const at = path.at(turned === undefined ? step - behind : turned + 0.6, this.a);
    // Near the start the line stands still, and the camera goes on straight back; as it does, a little way,
    // past the end of a street you have just turned round in.
    const short =
      turned === undefined ? Math.max(0, behind - step) : Math.min(0.55, behind - (step - turned));
    const h = at.heading;
    // On the side the other of you is on, so that the two of you walk at the edge of the picture.
    let across = (side > 0 ? -1 : 1) * STROLL.aside * aside;
    const x = at.x - Math.sin(h) * short;
    const z = at.z - Math.cos(h) * short;
    // Never through a wall: as near the middle of the street as it takes.
    for (let i = 0; i < 4 && w.walled?.(x - Math.cos(h) * across, z + Math.sin(h) * across); i++)
      across *= 0.5;
    return { x: x - Math.cos(h) * across, z: z + Math.sin(h) * across, yaw: h, near: turned !== undefined };
  }

  /** Looks about for the clearest place to stand, a few times a second, and moves to it without hurry. */
  private consider(w: StrollWhere, dt: number): void {
    this.sinceLook += dt;
    if (w.talls && this.sinceLook > LOOK_EVERY) {
      // Judged where it is and a little ahead: by the time it has moved it is there, and it may be standing.
      const first = !Number.isFinite(this.sinceLook);
      this.sinceLook = 0;
      const taken = (at: StrollWhere, aside: number, back: number): number => {
        const lead = w.path.at(at.step + STROLL.ahead, this.b);
        const c = this.standAt(at, aside, back);
        return inTheView(c.x, c.z, Math.atan2(lead.x - c.x, lead.z - c.z), w.talls!);
      };
      const soon = { ...w, step: w.step + 0.5 };
      const cost = (aside: number, back: number, liked: number): number =>
        Math.max(taken(w, aside, back), first ? 0 : taken(soon, aside, back)) + liked * LESS_LIKED;
      let best = this.stand;
      let least = Infinity;
      for (const [j, back] of BACKS.entries())
        for (const [i, aside] of STANDS.entries()) {
          const c = cost(aside, back, i + j * 2);
          const own = aside === this.stand.aside && back === this.stand.back;
          if (c - (own && !first ? KEEP : 0) >= least) continue;
          least = c - (own && !first ? KEEP : 0);
          best = { aside, back };
        }
      this.stand = best;
      if (first) {
        this.asideNow = best.aside;
        this.backNow = best.back;
        this.va.v = this.vb.v = 0;
      }
    }
    const d = Math.min(dt, 0.1);
    this.asideNow = smoothDamp(this.asideNow, this.stand.aside, this.va, SMOOTH_STAND, d);
    this.backNow = smoothDamp(this.backNow, this.stand.back, this.vb, SMOOTH_STAND, d);
    if (Math.abs(this.asideNow - this.stand.aside) + Math.abs(this.va.v) < 2e-3)
      this.asideNow = this.stand.aside;
    if (Math.abs(this.backNow - this.stand.back) + Math.abs(this.vb.v) < 2e-3) this.backNow = this.stand.back;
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

  /** Under a tree whose boughs come down all round there is nowhere clear: then the nearest of them give way. */
  private lookThrough(w: StrollWhere, at: StrollPose, dt: number): void {
    const you = w.seat && w.seat.share > 0.5 ? w.seat : w.path.beside(w.step, w.side, this.c);
    const to = (w.talls ?? []).some(
      (t) => Math.hypot(t.x - at.x, t.z - at.z) < t.r + 0.1 || (t.r > CROWN && between(at, you, t) > 0.6),
    )
      ? 1
      : 0;
    this.leaves = this.reduced ? to : this.leaves + (to - this.leaves) * (1 - Math.exp(-dt / LEAVES));
    if (Math.abs(to - this.leaves) < 2e-3) this.leaves = to;
  }

  /** Moves on by `dt` seconds. */
  step(w: StrollWhere, dt: number): StrollPose {
    this.consider(w, dt);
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
    this.lookThrough(w, at, dt);
    return { ...at, yaw: at.yaw + this.lookYaw, pitch: at.pitch + this.lookPitch, through: this.leaves };
  }
}
