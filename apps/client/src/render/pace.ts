// The pace folk are drawn walking at. The sim's day is eight minutes long and its walkers cross a tile of road in half
// a second, six times their own height: kept up with, that is a sprint, and a street of it is a race with everybody
// level. So a figure goes the way its resident went, at a walk of its own, and gets there when it gets there. The
// resident is indoors and at work by then; the figure is still coming up the lane, and goes in at the door when it
// comes to it: through the doorway and past the wall before it is gone, as it is there behind the wall before it comes
// out (the sim's own people are indoors from the tile before the door, half a tile and more short of it).
//
// Pure sums over the sim's frames (view/agents.ts rows in, rows out), for looks only: nothing here is told to the
// sim, and the two players' streets may differ by a step or two. Whoever runs in the sim runs here (a raid, the Watch
// turning out), and nobody lags whom somebody waits on: the lamplighter's lamps light as he comes to them.
import { AGENT_STRIDE, AgentAnim, AgentFlags } from '@qoti/sim';
import { hash2 } from './coords';
import { festivalHolds, festivalNear } from './festivalDance';

/** A walk (tiles a second at 1x), and how much one person's differs from another's either way. */
export const STROLL = 0.57;
const STROLL_SPREAD = 0.17;
/** The unwell and the unhappy drag their feet: their share of a walk. */
const SLOW = 0.8;
/** With this far still to go (tiles) one steps out, by the second number at most `HURRY` times as fast. */
const BEHIND = [8, 28] as const;
/** And with this far to go to a festival: one can hear the band from here. */
const CALLED = [1.5, 12] as const;
const HURRY = 1.8;
/** Running, skating, and catching up with a lamp to light (tiles a second at 1x): a little over the sim's own. */
const QUICK = 2.7;
/**
 * Further behind than this (tiles), whoever has been somewhere and come back the same way need not go there: a carrier
 * on the tenth round of the day leaves one out.
 */
const LOOP_AFTER = 22;
/** Two places on a way this near are one (tiles), when at least this many points lie between them. */
const SAME_SPOT = 0.6;
const LOOP_POINTS = 10;
/** Whoever is out of sight and further behind than this (tiles) is simply further on, up to where they would be seen. */
const UNSEEN = 2.5;
/** How briskly a walk comes in, and how early it eases off before a stop (tiles a second, a second). */
const SET_OFF = 1.4;
const EASE_OFF = 1.1;
/** Two who are called out together do not leave together: up to this long between them (seconds at 1x). */
const LINGER = 2.4;
/** Points of a way are kept this far apart (tiles). */
const STEP = 0.3;
/** A move longer than this between two frames is no walk (tiles); but from the spot the sim has somebody on to the bench it seats them on, and up again, is one however far. */
const JUMP = 2.5;
const TO_A_SEAT = 7;
/** How far past the doorway somebody is gone from (tiles): whatever of them hangs back on the way is behind the wall by then. */
const INDOORS = 0.6;
/** Doorways are looked for this far from where a resident went in or came out (tiles). */
export const AT_A_DOOR = 1.1;
/** The lanes walkers take to one side of the way, by id (tiles; layers/agents.ts draws them so): a doorway has only the middle. */
const LANES = [-0.18, 0, 0.18] as const;
/** Near enough to where the resident is to be staged in a scene there (tiles), and near enough to have stopped. */
const THERE = 0.9;
const STOPPED = 0.03;
/** A baby this near its people is in their sling (tiles; layers/agents.ts has them take it up). */
const IN_ARMS = 0.75;
/** Whoever keeps up and is this near (tiles) has caught up: from here on it is just where the sim has it. */
const CLOSE = 0.25;

/** Somebody waits on where they are, or they are no walkers: always where the sim has them. */
const KEEPS_UP = AgentFlags.wolf | AgentFlags.raider | AgentFlags.lamplighter;
/** No door of the town's is theirs to come and go by. */
const STRANGERS = AgentFlags.wolf | AgentFlags.raider;
/** What a row says of a place come to, not of the way there. */
const AT_A_PLACE = AgentFlags.skating | AgentFlags.festival;

/** A point of a way: x, z, height level, what is carried from there, and whether it is run or skated. */
const POINT = 5;

/** A doorway: the middle of the opening, at the front of the house, and the way out of it (a unit vector). */
export interface Doorway {
  x: number;
  z: number;
  fx: number;
  fz: number;
}

interface Walker {
  /** The way still to go, `POINT` numbers a point, the next one first (from `at`). */
  way: number[];
  at: number;
  /** Tiles still to go, along the way. */
  left: number;
  x: number;
  z: number;
  y: number;
  heading: number;
  speed: number;
  /** The sim's place last frame, and the last frame it was out of doors in. */
  sx: number;
  sz: number;
  seen: number;
  /** Seconds before it sets off. */
  wait: number;
  moving: boolean;
  /** The stretch it is on is run or skated. */
  quick: boolean;
  /** What the figure carries where it is, and what the row said last (for one whose resident has gone in). */
  carry: number;
  flags: number;
  load: number;
  sat: boolean;
  /** Its resident has gone in, and the way through the door is laid. */
  going: boolean;
}

export interface PaceInput {
  /** The sim's newer frame and its older one, and how far between them the moment is. */
  frame: Float32Array;
  prev: Float32Array;
  prevIndex: ReadonlyMap<number, number> | undefined;
  alpha: number;
  /** Seconds of the town's own time since the last call (none while it is paused). */
  dt: number;
  /** The game's speed, 1 to 3. */
  speed: number;
  /** The game's hour count: two who set off in the same one at the same moment linger alike. */
  hour: number;
  /** Whether a figure at a place could be seen: one that cannot may skip ahead. */
  inView(x: number, z: number): boolean;
  /** Whose walk somebody walks: their own, or the one they keep step with (a partner's, a parent's). */
  inStepWith(id: number): number;
  /** Whether somebody is drawn just where the sim has them, whatever their row says. */
  exact(id: number): boolean;
  /**
   * The doorway somebody goes in or (`out`) comes out by at a place on the ground before it (doorways.ts), or null:
   * without it they are gone, and there, in the open. Null too for one who comes out of doors when a scene has them drawn
   * there already.
   */
  door?(id: number, x: number, z: number, out: boolean): Doorway | null;
}

/** Shortest signed angle from a to b. */
function turn(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** One person's own walk, tiles a second at 1x. */
export function strollOf(id: number, flags = 0): number {
  const v = STROLL * (1 - STROLL_SPREAD + 2 * STROLL_SPREAD * hash2(id, 61, 1201));
  return flags & (AgentFlags.slow | AgentFlags.unhappy | AgentFlags.sleepy) ? v * SLOW : v;
}

export class Pace {
  private readonly walkers = new Map<number, Walker>();
  private serial = 0;
  /** The town has been seen: whoever is new to it from now on has come from somewhere. */
  private open = false;
  private out = new Float32Array(AGENT_STRIDE * 64);

  /** Whether somebody is out of doors as drawn, or on their way home. */
  has(id: number): boolean {
    return this.walkers.has(id);
  }

  /** Whether a figure is on the move now. */
  moving(id: number): boolean {
    return this.walkers.get(id)?.moving ?? false;
  }

  /**
   * Whether a figure has come to where its resident is (somebody never seen has). A festival's guest has as soon as it
   * comes to the crowd: from there the festival shows it to a place of its own (festivalDance.ts), not the sim's tile.
   */
  there(id: number): boolean {
    const w = this.walkers.get(id);
    // (One who is going in at a door is on the way in, whatever scene wants them next.)
    if (!w || w.going) return !w;
    return w.left < THERE || ((w.flags & AgentFlags.festival) !== 0 && festivalNear(id, w.x, w.z));
  }

  /** How far behind its resident a figure is, along the way (tiles). */
  behind(id: number): number {
    return this.walkers.get(id)?.left ?? 0;
  }

  /** Forgets everybody (another valley, a jump in time). */
  clear(): void {
    this.walkers.clear();
    this.open = false;
  }

  /**
   * The frame as it is drawn: every row of the sim's at its figure's own place, and a row more for each figure
   * still on its way to a door its resident has gone in by. The array is this object's own, good until the next call.
   */
  step(i: PaceInput): Float32Array {
    const { frame, prev, prevIndex, alpha } = i;
    this.serial++;
    const rows = frame.length / AGENT_STRIDE;
    if (this.out.length < (rows + this.walkers.size) * AGENT_STRIDE)
      this.out = new Float32Array((rows + this.walkers.size) * AGENT_STRIDE * 2);
    const { out } = this;
    let n = 0;
    for (let o = 0; o < frame.length; o += AGENT_STRIDE) {
      const id = frame[o]!;
      let x = frame[o + 1]!;
      let z = frame[o + 2]!;
      let y = frame[o + 3]!;
      let heading = frame[o + 4]!;
      const anim = frame[o + 5]!;
      const flags = frame[o + 7]!;
      const po = prevIndex?.get(id);
      let moved = false;
      if (po !== undefined) {
        const px = prev[po + 1]!;
        const pz = prev[po + 2]!;
        moved = Math.abs(px - x) + Math.abs(pz - z) > 0.0005;
        x = px + (x - px) * alpha;
        z = pz + (z - pz) * alpha;
        y = prev[po + 3]! + (y - prev[po + 3]!) * alpha;
        heading = prev[po + 4]! + turn(prev[po + 4]!, heading) * alpha;
      }
      const at = n++ * AGENT_STRIDE;
      for (let k = 0; k < AGENT_STRIDE; k++) out[at + k] = frame[o + k]!;
      out[at + 1] = x;
      out[at + 2] = z;
      out[at + 3] = y;
      out[at + 4] = heading;
      if (anim === AgentAnim.cart) continue;
      const carry = frame[o + 6]!;
      const runs = anim === AgentAnim.run;
      const keepsUp = runs || (flags & KEEPS_UP) !== 0 || i.exact(id);
      let w = this.walkers.get(id);
      const held = w && (flags & AgentFlags.festival) !== 0 ? festivalHolds(id, w.x, w.z) : null;
      if (w && held && Math.hypot(held.x - w.x, held.z - w.z) < IN_ARMS) {
        // At a festival somebody is where the dance has them, and goes home from there.
        put(w, held.x, held.z, y);
        w.seen = this.serial;
        w.sx = x;
        w.sz = z;
        w.flags = flags;
        w.carry = w.load = carry;
        w.sat = w.going = false;
        w.moving = false;
        out[at + 1] = held.x;
        out[at + 2] = held.z;
        continue;
      }
      const gap = w ? Math.hypot(x - w.sx, z - w.sz) : 0;
      const sits = anim === AgentAnim.sit;
      if (!w) {
        const door =
          this.open && !(flags & STRANGERS) && !i.exact(id) ? (i.door?.(id, x, z, true) ?? null) : null;
        w = stand(x, z, y, heading);
        this.walkers.set(id, w);
        if (door) comeOut(w, id, door, carry);
      } else if (gap > (sits || w.sat ? TO_A_SEAT : JUMP) || (keepsUp && w.left < CLOSE)) put(w, x, z, y);
      else if (gap > 1e-6) {
        if (w.left < STOPPED) w.wait = LINGER * hash2(i.inStepWith(id), i.hour, 1213);
        lay(w, x, z, y, carry, runs || (flags & AgentFlags.skating) !== 0);
      }
      w.seen = this.serial;
      w.sx = x;
      w.sz = z;
      w.flags = flags;
      w.load = carry;
      w.sat = sits;
      w.going = false;
      // (A baby on the far side of the green from whoever has it toddles over.)
      if (held && w.left < STOPPED) on(w, held.x, held.z, 0);
      walk(w, i, i.inStepWith(id), keepsUp);
      out[at + 1] = w.x;
      out[at + 2] = w.z;
      out[at + 3] = w.y;
      if (w.left < STOPPED) {
        // There: it does whatever its resident does.
        w.moving = keepsUp && moved && i.dt > 0;
        w.carry = carry;
        w.heading = heading;
        continue;
      }
      out[at + 4] = w.heading;
      out[at + 5] = onTheWay(w);
      out[at + 6] = w.carry;
      if (w.left >= THERE && !w.quick) out[at + 7] = flags & ~AT_A_PLACE;
    }
    this.open ||= n > 0;
    // Whoever's resident has gone in is still coming to the door, and goes in at it.
    for (const [id, w] of this.walkers) {
      if (w.seen === this.serial) continue;
      if (!w.going) {
        w.going = true;
        const door = w.flags & STRANGERS ? null : (i.door?.(id, w.sx, w.sz, false) ?? null);
        if (door) goIn(w, id, door);
      }
      walk(w, i, i.inStepWith(id), false);
      if (w.left < STOPPED) {
        this.walkers.delete(id);
        continue;
      }
      const at = n++ * AGENT_STRIDE;
      out[at] = id;
      out[at + 1] = w.x;
      out[at + 2] = w.z;
      out[at + 3] = w.y;
      out[at + 4] = w.heading;
      out[at + 5] = onTheWay(w);
      out[at + 6] = w.carry;
      out[at + 7] = w.flags & ~AT_A_PLACE;
    }
    return out.subarray(0, n * AGENT_STRIDE);
  }
}

/** What a figure does with its legs and arms on its way. */
function onTheWay(w: Walker): number {
  if (w.quick && !(w.flags & AgentFlags.skating)) return AgentAnim.run;
  return w.carry > 0 ? AgentAnim.carry : AgentAnim.walk;
}

function stand(x: number, z: number, y: number, heading: number): Walker {
  return {
    way: [],
    at: 0,
    left: 0,
    x,
    z,
    y,
    heading,
    speed: 0,
    sx: x,
    sz: z,
    seen: 0,
    wait: 0,
    moving: false,
    quick: false,
    carry: 0,
    flags: 0,
    load: 0,
    sat: false,
    going: false,
  };
}

/** Puts a figure where its resident is. */
function put(w: Walker, x: number, z: number, y: number): void {
  w.way.length = 0;
  w.at = 0;
  w.left = 0;
  w.x = x;
  w.z = z;
  w.y = y;
  w.speed = 0;
  w.wait = 0;
  w.quick = false;
}

/** The lane somebody is drawn in, to the left of the way they go (tiles; the agents layer's own sum). */
const laneOf = (id: number): number => LANES[Math.min(2, Math.floor(hash2(id, 7, 29) * 3))]!;

/** Lays the way on to (x, z), as it is and not a hair short. */
function on(w: Walker, x: number, z: number, carry: number): void {
  const { way } = w;
  const last = way.length - POINT;
  const [lx, lz] = way.length / POINT > w.at ? [way[last]!, way[last + 1]!] : [w.x, w.z];
  w.left += Math.hypot(x - lx, z - lz);
  way.push(x, z, w.y, carry, 0);
}

/** In at a door: to the middle of the doorway, whichever lane they came in, and on past the wall. */
function goIn(w: Walker, id: number, d: Doorway): void {
  const lane = laneOf(id);
  const [x, z] = [d.x + lane * d.fz, d.z - lane * d.fx];
  on(w, x, z, w.load);
  on(w, x - d.fx * INDOORS, z - d.fz * INDOORS, w.load);
}

/** Out at a door: from behind the wall through the doorway to where the resident is, who is out already. */
function comeOut(w: Walker, id: number, d: Doorway, carry: number): void {
  const [x, z] = [w.x, w.z];
  const lane = laneOf(id);
  w.x = d.x - lane * d.fz - d.fx * INDOORS;
  w.z = d.z + lane * d.fx - d.fz * INDOORS;
  w.heading = Math.atan2(d.fx, d.fz);
  w.carry = carry;
  on(w, d.x - lane * d.fz, d.z + lane * d.fx, carry);
  on(w, x, z, carry);
}

/** The resident has gone on to (x, z): the way grows by that. */
function lay(w: Walker, x: number, z: number, y: number, carry: number, quick: boolean): void {
  const { way } = w;
  const q = quick ? 1 : 0;
  const ahead = way.length / POINT - w.at;
  const last = way.length - POINT;
  const before = last - POINT;
  // The last point goes with the resident until it is a step from the one before it.
  if (ahead > 0 && way[last + 3] === carry && way[last + 4] === q) {
    const [bx, bz] = ahead > 1 ? [way[before]!, way[before + 1]!] : [w.x, w.z];
    const was = Math.hypot(way[last]! - bx, way[last + 1]! - bz);
    if (was < STEP) {
      w.left += Math.hypot(x - bx, z - bz) - was;
      way[last] = x;
      way[last + 1] = z;
      way[last + 2] = y;
      return;
    }
  }
  const [lx, lz] = ahead > 0 ? [way[last]!, way[last + 1]!] : [w.x, w.z];
  w.left += Math.hypot(x - lx, z - lz);
  way.push(x, z, y, carry, q);
  if (w.left > LOOP_AFTER) leaveOut(w);
}

/** The resident is back at a place its figure has yet to come to: the round it made from there is left out. */
function leaveOut(w: Walker): void {
  const { way } = w;
  const end = way.length - POINT;
  const [x, z] = [way[end]!, way[end + 1]!];
  for (let k = w.at * POINT; k < end - LOOP_POINTS * POINT; k += POINT) {
    const [dx, dz] = [way[k]! - x, way[k + 1]! - z];
    if (dx * dx + dz * dz > SAME_SPOT * SAME_SPOT) continue;
    let round = 0;
    for (let j = k; j < end; j += POINT)
      round += Math.hypot(way[j + POINT]! - way[j]!, way[j + POINT + 1]! - way[j + 1]!);
    way.splice(k + POINT, end - k - POINT);
    w.left += Math.hypot(dx, dz) - round;
    return;
  }
}

/** Nobody is looking: the figure is as far along its way as it can be without being seen to get there. */
function skip(w: Walker, i: PaceInput): void {
  if (i.inView(w.x, w.z)) return;
  const { way } = w;
  while (w.left > UNSEEN && w.at * POINT < way.length) {
    const k = w.at * POINT;
    if (i.inView(way[k]!, way[k + 1]!)) break;
    w.left = Math.max(0, w.left - Math.hypot(way[k]! - w.x, way[k + 1]! - w.z));
    arrive(w, k);
    w.wait = 0;
  }
  trim(w);
}

/** The figure is at the point at offset `k` of its way. */
function arrive(w: Walker, k: number): void {
  const { way } = w;
  w.x = way[k]!;
  w.z = way[k + 1]!;
  w.y = way[k + 2]!;
  w.carry = way[k + 3]!;
  w.at++;
}

/** Drops the points already passed. */
function trim(w: Walker): void {
  if (w.at * POINT >= w.way.length) {
    w.way.length = 0;
    w.at = 0;
    w.left = 0;
  } else if (w.at > 64) {
    w.way.splice(0, w.at * POINT);
    w.at = 0;
  }
}

/** Moves a figure on along its way by the time that has gone. `own` is whose walk it walks. */
function walk(w: Walker, i: PaceInput, own: number, keepsUp: boolean): void {
  const { dt, speed } = i;
  w.moving = false;
  if (dt <= 0) return;
  if (w.left > UNSEEN) skip(w, i);
  if (keepsUp) w.wait = 0;
  if (w.wait > 0) {
    w.wait -= dt * speed;
    return;
  }
  const { way } = w;
  if (w.at * POINT >= way.length) {
    w.speed = 0;
    w.quick = false;
    return;
  }
  w.quick = way[w.at * POINT + 4] === 1;
  let want: number;
  if (keepsUp) want = Math.max(QUICK * speed, w.left * 4);
  else if (w.quick) want = QUICK * speed;
  else {
    const [near, far] = w.flags & AgentFlags.festival ? CALLED : BEHIND;
    const k = Math.min(1, Math.max(0, (w.left - near) / (far - near)));
    want = strollOf(own, w.flags) * speed * (1 + (HURRY - 1) * k * k * (3 - 2 * k));
    // The last step or two are slower, as one arrives (nobody arrives on the way through a door).
    if (!w.going) want = Math.min(want, Math.sqrt(2 * EASE_OFF * speed * w.left) + 0.02);
  }
  w.speed =
    want > w.speed ? Math.min(want, w.speed + SET_OFF * speed * (keepsUp || w.quick ? 4 : 1) * dt) : want;
  let go = Math.min(w.left, w.speed * dt);
  const [ox, oz] = [w.x, w.z];
  while (go > 0 && w.at * POINT < way.length) {
    const k = w.at * POINT;
    const [nx, nz] = [way[k]!, way[k + 1]!];
    const d = Math.hypot(nx - w.x, nz - w.z);
    if (d <= go) {
      arrive(w, k);
      go -= d;
      w.left = Math.max(0, w.left - d);
    } else {
      w.x += ((nx - w.x) / d) * go;
      w.z += ((nz - w.z) / d) * go;
      w.left = Math.max(0, w.left - go);
      go = 0;
    }
  }
  trim(w);
  const [dx, dz] = [w.x - ox, w.z - oz];
  if (dx * dx + dz * dz > 1e-12) {
    w.moving = true;
    w.heading = Math.atan2(dx, dz);
  }
}
