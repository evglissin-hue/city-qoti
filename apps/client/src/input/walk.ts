// P7F: walk with a villager (docs/build/cycle-p7f-evening-walk.md). The camera comes down to about
// WALK_DISTANCE tiles behind them and a little to one side, looking along their way; it turns with
// their heading, smoothed and rate limited so it never swings; while they stand or sit it eases into
// a slow half circle about them, and when they go indoors it waits at the door. All of it is per seat
// and pure: the renderer feeds positions and the local frame time, the camera rig eases onto the pose.
import { MathUtils } from 'three';

/** How far the walking camera stands from the villager, in tiles. */
export const WALK_DISTANCE = 6;
/** The camera stands this far round from straight behind them (radians), so they are not a back in the middle. */
export const WALK_SIDE = 0.32;
/** The view's middle sits this far ahead of them along their way (tiles): you look where they are going. */
export const WALK_AHEAD = 1;
/** Faster than this (tiles a second, smoothed) is walking; slower is standing about. */
export const WALK_MOVING = 0.35;
/** The velocity's smoothing time (seconds): a stagger round a neighbor is not a new heading. */
const VEL_SMOOTH = 0.6;
/** The heading eases toward their way over about this long (seconds)... */
const HEADING_SMOOTH = 1.4;
/** ...and never turns faster than this (radians a second): a corner is a turn, not a swing. */
export const WALK_TURN_MAX = 0.7;
/** Standing still this long (seconds) starts the half circle about them. */
export const LINGER_AFTER = 2.5;
/** The half circle: half a turn over this many seconds, then it holds. */
export const LINGER_SECONDS = 50;
export const LINGER_SPEED = Math.PI / LINGER_SECONDS;
/** At a place the camera steps back a little to take in where they sit. */
export const LINGER_DISTANCE = 7.5;
/** Indoors this long (seconds): the walk offers someone else who is out. */
export const DOOR_WAIT = 4;
/** Reduced motion: the camera cuts to a new framing only when they walk this far from the last one. */
export const STILL_BOX = 3;
/** The sides the walking camera may take (radians off straight behind). */
const WALK_SIDES = [WALK_SIDE, -WALK_SIDE, 0] as const;
/** Another side (or start round a place) must need this much less raise (tiles) to be taken. */
const SIDE_KEEP = 0.6;
/** The half circle waits while the next step round would lift it this much more (tiles). */
const ORBIT_BLOCK = 1;
/** A friend this close (tiles) counts as met, for the hand over. */
export const MEET_RANGE = 2.5;

export type WalkPhase = 'walk' | 'linger' | 'door';

/**
 * The sim's own account of the villager, from the agent frame: their heading (radians, 0 faces +z,
 * as `headingOf`; it looks a little ahead along their path) and whether they are on the move.
 */
export interface SimWay {
  heading: number;
  moving: boolean;
}

/** Where the walking camera wants to be: the rig's goal (ground point, yaw and distance). */
export interface WalkPose {
  x: number;
  z: number;
  yaw: number;
  distance: number;
}

/** The yaw that puts the camera behind someone going along `heading` (the rig's yaw convention). */
export function yawBehind(heading: number, side = WALK_SIDE): number {
  // The rig stands at focus + (sin yaw, cos yaw) * reach; behind is opposite the way they go.
  return heading + Math.PI + side;
}

/** Their way as a heading (radians; 0 is +z, as `Math.atan2(dx, dz)`). */
export function headingOf(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

/** `a` moved to within half a turn of `near`, so easing between them takes the short way round. */
export function unwrapNear(a: number, near: number): number {
  const turn = 2 * Math.PI;
  return a + Math.round((near - a) / turn) * turn;
}

/**
 * One walk: feed it where the villager is each frame (null while indoors or out of sight) and the
 * frame time; it keeps a smoothed velocity and heading, the phase, and the pose the camera should
 * ease onto. The rig's own glide does the rest.
 */
export class WalkTracker {
  phase: WalkPhase = 'walk';
  /** Seconds in the present phase (for the door's offer). */
  inPhase = 0;
  heading: number;
  /** The yaw the half circle has reached, while lingering. */
  private orbitYaw = 0;
  private orbitLeft = 0;
  private vx = 0;
  private vz = 0;
  private last: { x: number; z: number } | null = null;
  private still = 0;
  /** Reduced motion: the framed point, kept until they leave its box. */
  private framed: WalkPose | null = null;
  /** Which side of them the camera walks (radians off straight behind), chosen and as eased. */
  private side = WALK_SIDE;
  private sideNow = WALK_SIDE;
  /** The half circle's way round (+1 or -1), whether it waits out a blocked arc, and whether its start is still to choose. */
  private orbitDir = 1;
  private orbitHeld = false;
  private orbitFresh = false;
  /** The last pose's ground point, for `consider`. */
  private focus: { x: number; z: number } | null = null;

  /** The present focus (the ground point the pose looks about), for `consider`'s caller. */
  get focusPoint(): { x: number; z: number } | null {
    return this.focus ? { ...this.focus } : null;
  }

  /** `yaw` is the camera's yaw when the walk begins, so the first heading is the view's own. */
  constructor(yaw: number) {
    this.heading = yaw - Math.PI - WALK_SIDE;
  }

  /**
   * Where to wait when the walk begins with them indoors (their home's door, near enough), until
   * they are first seen. No effect once they have been.
   */
  seed(x: number, z: number): void {
    if (!this.last) this.last = { x, z };
  }

  /** Where they were last seen (the door, once they go in). */
  get lastSeen(): { x: number; z: number } | null {
    return this.last ? { ...this.last } : null;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  /**
   * Advances by `dt` seconds with the villager at `at` (null indoors). Returns the pose for the
   * rig, or null when there is nothing to frame yet. With `reduced`, the pose only changes when they
   * leave the box or the phase changes (the caller cuts to it).
   */
  step(
    at: { x: number; z: number } | null,
    dt: number,
    reduced = false,
    sim?: SimWay | null,
  ): WalkPose | null {
    const d = Math.max(0, Math.min(dt, 0.25));
    if (!at) {
      this.setPhase('door');
      this.inPhase += d;
      this.vx = this.vz = 0;
      if (!this.last) return null;
      return this.pose(this.last, WALK_DISTANCE, yawBehind(this.heading, this.sideNow), reduced, true);
    }
    if (this.phase === 'door') this.setPhase('walk');
    if (this.last && d > 0) {
      const k = 1 - Math.exp(-d / VEL_SMOOTH);
      const ix = (at.x - this.last.x) / d;
      const iz = (at.z - this.last.z) / d;
      // A jump (a teleport, a new frame after a pause) is not a velocity.
      if (Math.hypot(ix, iz) < 8) {
        this.vx += (ix - this.vx) * k;
        this.vz += (iz - this.vz) * k;
      }
    }
    this.last = { x: at.x, z: at.z };
    // The sim's word on it when there is one (it holds at any game speed and frame rate).
    const moving = sim ? sim.moving : this.speed > WALK_MOVING;
    this.still = moving ? 0 : this.still + d;
    if (moving) {
      // Ease the heading toward their way, the short way round, never faster than the turn cap.
      const way = sim ? sim.heading : headingOf(this.vx, this.vz);
      const want = unwrapNear(way, this.heading);
      const ease = (want - this.heading) * (1 - Math.exp(-d / HEADING_SMOOTH));
      const cap = WALK_TURN_MAX * d;
      this.heading += MathUtils.clamp(ease, -cap, cap);
      if (this.phase === 'linger') this.setPhase('walk');
    } else if (this.phase === 'walk' && this.still >= LINGER_AFTER) {
      this.setPhase('linger');
      this.orbitYaw = yawBehind(this.heading, this.sideNow);
      this.orbitLeft = Math.PI;
      this.orbitDir = 1;
      this.orbitHeld = false;
      this.orbitFresh = true;
    }
    this.inPhase += d;
    // A change of side eases over, never faster than the turn cap allows.
    const sideCap = WALK_TURN_MAX * 0.5 * d;
    this.sideNow += MathUtils.clamp(this.side - this.sideNow, -sideCap, sideCap);
    if (this.phase === 'linger') {
      if (!reduced && !this.orbitHeld && this.orbitLeft > 0) {
        const turn = Math.min(this.orbitLeft, LINGER_SPEED * d);
        this.orbitYaw += turn * this.orbitDir;
        this.orbitLeft -= turn;
      }
      return this.pose(at, LINGER_DISTANCE, this.orbitYaw, reduced, false);
    }
    return this.pose(at, WALK_DISTANCE, yawBehind(this.heading, this.sideNow), reduced, false);
  }

  /**
   * Picks the clearest framing, given `raise` (how far the camera would have to rise over its
   * street curve at a yaw and distance about the present focus; the rig's `raiseFor`). Walking, it
   * keeps to one of three sides (behind, or WALK_SIDE either way), moving only for a clearly lower
   * one; at a place, the half circle starts from the clearest of eight ways round, turns toward the
   * clearer neighbor, and waits while the arc ahead would lift it more than a tile. Call it a couple
   * of times a second; the yaw it settles on eases over through `step`.
   */
  consider(raise: (yaw: number, distance: number) => number): void {
    if (!this.focus) return;
    if (this.phase === 'walk') {
      const cost = (side: number) => raise(yawBehind(this.heading, side), WALK_DISTANCE);
      let best = this.side;
      let bestCost = cost(this.side) - SIDE_KEEP;
      for (const side of WALK_SIDES) {
        if (side === this.side) continue;
        const c = cost(side);
        if (c < bestCost) {
          best = side;
          bestCost = c;
        }
      }
      this.side = best;
      return;
    }
    if (this.phase !== 'linger') return;
    if (this.orbitFresh) {
      this.orbitFresh = false;
      let best = this.orbitYaw;
      let bestCost = raise(best, LINGER_DISTANCE) - SIDE_KEEP;
      for (let k = 1; k < 8; k++) {
        const yaw = this.orbitYaw + (k * Math.PI) / 4;
        const c = raise(yaw, LINGER_DISTANCE);
        if (c < bestCost) {
          best = yaw;
          bestCost = c;
        }
      }
      this.orbitYaw = best;
      this.orbitDir =
        raise(best + Math.PI / 4, LINGER_DISTANCE) <= raise(best - Math.PI / 4, LINGER_DISTANCE) ? 1 : -1;
      return;
    }
    const here = raise(this.orbitYaw, LINGER_DISTANCE);
    this.orbitHeld = raise(this.orbitYaw + this.orbitDir * 0.35, LINGER_DISTANCE) > here + ORBIT_BLOCK;
  }

  private setPhase(p: WalkPhase): void {
    if (p === this.phase) return;
    this.phase = p;
    this.inPhase = 0;
    this.framed = null;
  }

  private pose(
    at: { x: number; z: number },
    distance: number,
    yaw: number,
    reduced: boolean,
    door: boolean,
  ): WalkPose {
    // The view's middle sits a little ahead of them along their way (not at a door or a seat).
    const ahead = door || this.phase === 'linger' ? 0 : WALK_AHEAD;
    const pose = {
      x: at.x + Math.sin(this.heading) * ahead,
      z: at.z + Math.cos(this.heading) * ahead,
      yaw,
      distance,
    };
    this.focus = { x: pose.x, z: pose.z };
    if (!reduced) return pose;
    const f = this.framed;
    if (f && Math.hypot(at.x - f.x, at.z - f.z) < STILL_BOX) return f;
    this.framed = pose;
    return pose;
  }
}

/** An agent out of doors, as the walk reads them from the latest agent frame. */
export interface OutdoorFolk {
  id: number;
  x: number;
  z: number;
}

/**
 * Who to hand over to: of the folk out of doors, a friend within MEET_RANGE of the walked villager,
 * or, while they are stopped at a place (`stopped`), anyone sharing it (`placeOf` gives a tile's
 * place id, absent none); friends first, then nearest. Up to `max`, never the walked villager.
 * Passers-by on the same evening street are not a hand over. Pure, for tests.
 */
export function handOverCandidates(
  walked: OutdoorFolk,
  folk: readonly OutdoorFolk[],
  friends: ReadonlySet<number>,
  placeOf: (x: number, z: number) => string | undefined,
  stopped: boolean,
  max = 2,
): number[] {
  const here = stopped ? placeOf(walked.x, walked.z) : undefined;
  const picks: { id: number; friend: boolean; d: number }[] = [];
  for (const f of folk) {
    if (f.id === walked.id) continue;
    const d = Math.hypot(f.x - walked.x, f.z - walked.z);
    if (d > 12) continue;
    const friend = friends.has(f.id);
    const shared = here !== undefined && placeOf(f.x, f.z) === here;
    if ((friend && d <= MEET_RANGE) || shared) picks.push({ id: f.id, friend, d });
  }
  picks.sort((a, b) => Number(b.friend) - Number(a.friend) || a.d - b.d || a.id - b.id);
  return picks.slice(0, max).map((p) => p.id);
}

/**
 * Someone else to walk with when the villager stays in: the nearest grown-up out of doors to the
 * door (`grown` says who is grown), not the one who went in. Pure, for tests.
 */
export function someoneElse(
  door: { x: number; z: number },
  walkedId: number,
  folk: readonly OutdoorFolk[],
  grown: (id: number) => boolean,
): number | null {
  let best: { id: number; d: number } | null = null;
  for (const f of folk) {
    if (f.id === walkedId || !grown(f.id)) continue;
    const d = Math.hypot(f.x - door.x, f.z - door.z);
    if (!best || d < best.d || (d === best.d && f.id < best.id)) best = { id: f.id, d };
  }
  return best ? best.id : null;
}
