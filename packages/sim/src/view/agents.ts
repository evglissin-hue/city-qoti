// Agent frames (C3.0 contract): one Float32Array row of AGENT_STRIDE per resident outdoors,
// [id, x, z, y, heading, anim, carryGood + 1, flags]. x and z are in tile units (tile centers at
// +0.5), y in height levels, heading in radians (0 faces +z, increasing clockwise seen from above).
// The client interpolates between frames. View code: floats are fine, nothing feeds back.
// Walks are smoothed (diagonals and rounded corners), walkers keep left, residents sharing a
// tile spread round it, and idle residents face what they came to see.
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  AgentFlags,
  DECOR_ROTATIONS,
  MAP_SIZE,
  ResidentFlags,
  RoundFlags,
  TICKS_PER_HOUR,
  TILE_FP,
} from '../constants';
import type { AgentPose, AgentView, Cart, Decor, PlaceId, Resident, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { placeById } from '../systems/places/api';
import { tickOfDay } from '../systems/residents/time';
import { stopNow } from '../systems/places/occupancy';
import { isSkating } from '../systems/seasons/river';
import { lamplighterPose } from '../systems/supplies/lamplighter';
import { moodBand } from './hamlet';
import { writeRaiderRows } from './season/raiders';
import { seatTriedOut } from '../systems/guide/asking';
import { writeDayVisitorRows, writeScoutRow, writeVisitorRows } from './season/visitors';
import { writeGuestRows } from './tourism';
import { DANCE_HOUR } from '../systems/festivals';
import { atFestival } from '../systems/festivals/override';
import { bothConnected } from '../systems/festivals/together';
import { hourOf } from '../systems/economy/time';

/** Headings for the four grid directions: +x, +z, -x, -z. */
const HEAD_PX = Math.PI / 2;
const HEAD_PZ = 0;
const HEAD_NX = -Math.PI / 2;
const HEAD_NZ = Math.PI;

/** Walkers keep to the left of the way they are going (tiles), easing in and out at the ends. */
const LANE = 0.16;
/** Residents standing on a shared tile spread round it (tiles). */
const SCATTER = 0.24;
const RING: readonly [number, number][] = [
  [0.7, 0.7],
  [-0.7, -0.7],
  [0.7, -0.7],
  [-0.7, 0.7],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

let scratch = new Float32Array(AGENT_STRIDE * 64);

/** Writes the frame; returns a fresh array sized to the residents outdoors (transferable). */
export function agentFrame(state: WorldState): Float32Array {
  const S = MAP_SIZE;
  const h = state.map.height;
  const night = isNight(state.tick);
  const standing = new Map<number, number>();
  // Cold households show a shiver, and skaters skate.
  let cold: Set<number> | null = null;
  for (const hh of state.households)
    if (hh.warmth && hh.warmth.coldHours > 0) (cold ??= new Set()).add(hh.id);
  const frozen = state.weather.river.frozen;
  const festive = state.festival.live;
  const dancing = festive && hourOf(state.tick) >= DANCE_HOUR && bothConnected(state);
  const lampers = state.supplies.lamplighters.length > 0 ? state.supplies.lamplighters : null;
  let seated: Sitter[] | null = null;
  let n = 0;
  for (const r of state.residents) {
    if (r.inside) continue;
    let extra = 0;
    if (cold?.has(r.householdId)) extra |= AgentFlags.cold;
    if (frozen && r.activity.kind === 'leisure' && isSkating(state, r)) extra |= AgentFlags.skating;
    // A resident on a stop of the round: seated on a seat, or skating on the ice.
    const stop = r.round ? stopNow(state, r) : null;
    if (stop?.place.startsWith('ice:')) extra |= AgentFlags.skating;
    // Festival guests on the site; in the closing dance's hour, with both seats here, they dance.
    const guest = festive && atFestival(state, r);
    if (guest) extra |= AgentFlags.festival;
    // The Watch on its feet (duty or a raid).
    if (r.watch && (state.raid || state.watch.duty.includes(r.id))) extra |= AgentFlags.watch;
    // The lamplighter on his round (pose 2: at a lamp).
    const pose = lampers && lampers.includes(r.id) ? lamplighterPose(state, r) : 0;
    if (pose > 0) extra |= AgentFlags.lamplighter;
    if ((n + 1) * AGENT_STRIDE > scratch.length) {
      const bigger = new Float32Array(scratch.length * 2);
      bigger.set(scratch);
      scratch = bigger;
    }
    let crowd = 0;
    if (!r.move) {
      crowd = standing.get(r.tile) ?? 0;
      standing.set(r.tile, crowd + 1);
    }
    writeRow(scratch, n * AGENT_STRIDE, r, S, h, crowd, night, extra);
    if (stop && stop.flags & RoundFlags.seated) {
      scratch[n * AGENT_STRIDE + 5] = AgentAnim.sit;
      // Remember the row, so the sitter can be put on the seat piece itself below.
      (seated ??= []).push({ place: stop.place, id: r.id, row: n, child: r.stage === 'child' });
    } else if (!stop) {
      // Whoever asked for a seat this morning is trying it out, at an hour with no round to seat them.
      const d = seatTriedOut(state, r);
      if (d) {
        const o = n * AGENT_STRIDE;
        scratch[o + 1] = d.fx / TILE_FP;
        scratch[o + 2] = d.fz / TILE_FP;
        scratch[o + 4] = seatHeading(d.rot);
        scratch[o + 5] = AgentAnim.sit;
      }
    }
    if (guest && dancing && !r.move) scratch[n * AGENT_STRIDE + 5] = AgentAnim.dance;
    if (pose === 2) scratch[n * AGENT_STRIDE + 5] = AgentAnim.lightLamp;
    n++;
  }
  if (seated) placeSitters(state, seated, scratch);
  // Carts out on the roads, as rows with anim `cart` and their first load good.
  for (const c of state.carts) {
    if (c.parked) continue;
    if ((n + 1) * AGENT_STRIDE > scratch.length) {
      const bigger = new Float32Array(scratch.length * 2);
      bigger.set(scratch);
      scratch = bigger;
    }
    writeCartRow(scratch, n * AGENT_STRIDE, c, S, h);
    n++;
  }
  // Circus visitors walking in from the valley gate, view only.
  const v = writeVisitorRows(state, scratch, n, (rows) => {
    let size = scratch.length;
    while (rows * AGENT_STRIDE > size) size *= 2;
    const bigger = new Float32Array(size);
    bigger.set(scratch);
    scratch = bigger;
    return scratch;
  });
  scratch = v.out;
  n = v.n;
  // The scout on the eve of a raid, view only.
  const sc = writeScoutRow(state, scratch, n, (rows) => {
    let size = scratch.length;
    while (rows * AGENT_STRIDE > size) size *= 2;
    const bigger = new Float32Array(size);
    bigger.set(scratch);
    scratch = bigger;
    return scratch;
  });
  scratch = sc.out;
  n = sc.n;
  // A Garden or Shrine valley's day visitors to its landmark, view only.
  const dv = writeDayVisitorRows(state, scratch, n, (rows) => {
    let size = scratch.length;
    while (rows * AGENT_STRIDE > size) size *= 2;
    const bigger = new Float32Array(size);
    bigger.set(scratch);
    scratch = bigger;
    return scratch;
  });
  scratch = dv.out;
  n = dv.n;
  // Raiders on the map and the wolves on a wolf night.
  const w = writeRaiderRows(state, scratch, n, (rows) => {
    let size = scratch.length;
    while (rows * AGENT_STRIDE > size) size *= 2;
    const bigger = new Float32Array(size);
    bigger.set(scratch);
    scratch = bigger;
    return scratch;
  });
  scratch = w.out;
  n = w.n;
  // Guests at the inn on their way between stops, view only.
  const gu = writeGuestRows(state, scratch, n, (rows) => {
    let size = scratch.length;
    while (rows * AGENT_STRIDE > size) size *= 2;
    const bigger = new Float32Array(size);
    bigger.set(scratch);
    scratch = bigger;
    return scratch;
  });
  scratch = gu.out;
  n = gu.n;
  return scratch.slice(0, n * AGENT_STRIDE);
}

/** A resident seated on the round (their place, their id and their row in the frame). */
interface Sitter {
  place: PlaceId;
  id: number;
  row: number;
  child: boolean;
}

/**
 * Where a seated resident sits. The round counts a place's seats, not which one is whose, so the
 * view hands them out: the place's seat pieces (`DecorDef.seats`; the children's own, a swing or a
 * see-saw, to children first) in id order, to its sitters in id order, a piece's seats filled before
 * the next. A sitter's row is
 * moved onto their piece's middle and turned the way its seat faces (the client puts them on the
 * exact place on it); a place with no seat piece (a porch, a host's doorstep) leaves the row where it
 * was. View only: nothing here is saved, hashed or read back by the sim.
 */
function placeSitters(state: WorldState, sitters: Sitter[], out: Float32Array): void {
  const byPlace = new Map<PlaceId, Sitter[]>();
  for (const s of sitters) {
    let list = byPlace.get(s.place);
    if (!list) byPlace.set(s.place, (list = []));
    list.push(s);
  }
  for (const [placeId, list] of byPlace) {
    const place = placeById(state, placeId);
    if (!place) continue;
    const grown: { d: Decor; seats: number }[] = [];
    const small: { d: Decor; seats: number }[] = [];
    for (const id of place.members) {
      const d = findById(state.decor, id);
      const def = d ? content.decorById.get(d.def) : undefined;
      if (d && def?.seats) (def.childSeats ? small : grown).push({ d, seats: def.seats });
    }
    list.sort((a, b) => a.id - b.id);
    const fill = { grown: [0, 0], small: [0, 0] };
    for (const s of list) {
      // Children take the children's seats first; grown-ups never do.
      const pool = s.child && small.length > 0 ? small : grown;
      if (pool.length === 0) continue;
      const at = pool === small ? fill.small : fill.grown;
      while (at[0]! < pool.length - 1 && at[1]! >= pool[at[0]!]!.seats) {
        at[0]!++;
        at[1] = 0;
      }
      // More sitters than seats (a seat freed and taken in one tick): the rest share the last piece.
      const p = pool[at[0]!]!;
      at[1]!++;
      const o = s.row * AGENT_STRIDE;
      out[o + 1] = p.d.fx / TILE_FP;
      out[o + 2] = p.d.fz / TILE_FP;
      out[o + 4] = seatHeading(p.d.rot);
    }
  }
}

/**
 * The way a seat piece's sitters face, as the client's bench seats do: out from the piece's
 * back (kit +z), so a rotation of 0 faces -z. Pi less the piece's turn, in (-pi, pi].
 */
export function seatHeading(rot: number): number {
  const h = Math.PI - (rot * 2 * Math.PI) / DECOR_ROTATIONS;
  return h > Math.PI ? h - 2 * Math.PI : h <= -Math.PI ? h + 2 * Math.PI : h;
}

const CART_HEADINGS = [HEAD_NZ, HEAD_PX, HEAD_PZ, HEAD_NX] as const;

/** A cart row: straight along its route, no smoothing yet (C4B and C4E refine). */
function writeCartRow(out: Float32Array, o: number, c: Cart, S: number, h: Uint8Array): void {
  let x = (c.tile % S) + 0.5;
  let z = Math.floor(c.tile / S) + 0.5;
  let y = h[c.tile] ?? 0;
  let heading: number = CART_HEADINGS[c.dir & 3]!;
  const m = c.move;
  if (m && m.step < m.path.length) {
    const next = m.path[m.step]!;
    const t = m.progress / 256;
    const nx = (next % S) + 0.5;
    const nz = Math.floor(next / S) + 0.5;
    heading = headingFor8(nx - x, nz - z);
    x += (nx - x) * t;
    z += (nz - z) * t;
    y += ((h[next] ?? 0) - y) * t;
  }
  out[o] = c.id;
  out[o + 1] = x;
  out[o + 2] = z;
  out[o + 3] = y;
  out[o + 4] = heading;
  out[o + 5] = AgentAnim.cart;
  out[o + 6] = c.load.length > 0 ? c.load[0]![0] + 1 : 0;
  out[o + 7] = 0;
}

function isNight(tick: number): boolean {
  const tod = tickOfDay(tick);
  return tod < 6 * TICKS_PER_HOUR || tod >= 22 * TICKS_PER_HOUR;
}

/** Where an idle resident looks: at what they came for, else somewhere of their own choosing. */
function idleHeading(r: Resident, S: number): number {
  const a = r.activity;
  const target = a.kind === 'leisure' || a.kind === 'stroll' || a.kind === 'play' ? a.tile : -1;
  if (target >= 0 && target !== r.tile) {
    const dx = (target % S) - (r.tile % S);
    const dz = Math.floor(target / S) - Math.floor(r.tile / S);
    return headingFor8(dx, dz);
  }
  return ((r.look >>> 24) & 7) * (Math.PI / 4);
}

/** Half-width of the path smoothing window, and how far ahead and behind the heading looks (tiles). */
const SMOOTH = 0.45;
const LOOK = 0.75;
const P0 = [0, 0];
const P1 = [0, 0];
const P2 = [0, 0];

/** Path node i as a tile: -1 the tile before the current one, 0 the current tile, 1 path[step]... */
function nodeTile(r: Resident, m: NonNullable<Resident['move']>, i: number): number {
  if (i <= -1) return m.path[m.step - 2] ?? r.tile;
  if (i === 0) return r.tile;
  return m.path[Math.min(m.path.length - 1, m.step + i - 1)]!;
}

/** The tile-center polyline point q tiles along the walk from the current tile (center coordinates). */
function pointAt(r: Resident, m: NonNullable<Resident['move']>, S: number, q: number, out: number[]): void {
  const i = Math.floor(q);
  const f = q - i;
  const a = nodeTile(r, m, i);
  const b = nodeTile(r, m, i + 1);
  out[0] = (a % S) + 0.5 + ((b % S) - (a % S)) * f;
  out[1] = Math.floor(a / S) + 0.5 + (Math.floor(b / S) - Math.floor(a / S)) * f;
}

/** Heading for any direction, snapped to eight (0 faces +z, clockwise from above). */
export function headingFor8(dx: number, dz: number): number {
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  // tan(22.5 degrees) is about 0.414: within that of an axis, face along the axis.
  if (az <= 0.414 * ax) return dx > 0 ? HEAD_PX : HEAD_NX;
  if (ax <= 0.414 * az) return dz > 0 ? HEAD_PZ : HEAD_NZ;
  if (dx > 0) return dz > 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
  return dz > 0 ? -Math.PI / 4 : (-3 * Math.PI) / 4;
}

function writeRow(
  out: Float32Array,
  o: number,
  r: Resident,
  S: number,
  h: Uint8Array,
  crowd: number,
  night: boolean,
  extra = 0,
): void {
  const x0 = r.tile % S;
  const z0 = Math.floor(r.tile / S);
  let x = x0 + 0.5;
  let z = z0 + 0.5;
  let y = h[r.tile] ?? 0;
  let heading: number;
  const m = r.move;
  if (m && m.step < m.path.length) {
    const next = m.path[m.step]!;
    const t = m.progress / 256;
    y += ((h[next] ?? 0) - y) * t;
    // Smooth the grid walk: average the point with points a little behind and ahead on the path,
    // so diagonal staircases read as a diagonal stroll and corners are rounded. The window shrinks
    // to nothing at either end of the walk, so nobody pops at a door.
    const back = m.step >= 2 ? 1 + t : t;
    const ahead = m.path.length - m.step - t;
    const w = Math.min(SMOOTH, back, ahead);
    pointAt(r, m, S, t - w, P0);
    pointAt(r, m, S, t, P1);
    pointAt(r, m, S, t + w, P2);
    x = (P0[0]! + P1[0]! + P2[0]!) / 3;
    z = (P0[1]! + P1[1]! + P2[1]!) / 3;
    pointAt(r, m, S, t - Math.min(LOOK, back), P0);
    pointAt(r, m, S, t + Math.min(LOOK, Math.max(ahead, 0.01)), P2);
    let dx = P2[0]! - P0[0]!;
    let dz = P2[1]! - P0[1]!;
    if (dx === 0 && dz === 0) {
      dx = (next % S) - x0;
      dz = Math.floor(next / S) - z0;
    }
    heading = headingFor8(dx, dz);
    // Keep left; ease onto the lane over the first tile and off it over the last.
    const len = Math.sqrt(dx * dx + dz * dz) || 1;
    let lane = LANE;
    if (m.step === 0 && m.path.length > 1) lane *= t;
    if (m.step === m.path.length - 1) lane *= 1 - t;
    x += (dz / len) * lane;
    z -= (dx / len) * lane;
  } else {
    heading = idleHeading(r, S);
    if (crowd > 0) {
      const [rx, rz] = RING[(crowd - 1) % RING.length]!;
      x += rx * SCATTER;
      z += rz * SCATTER;
    }
  }
  const band = moodBand(r.mood);
  let flags = extra;
  if (r.wishId) flags |= AgentFlags.wish;
  if (band >= 4) flags |= AgentFlags.happy;
  if (band <= 1) flags |= AgentFlags.unhappy;
  const owl = r.species === 'hedgehog' || r.traits.includes('night-owl');
  if (r.activity.kind === 'sleep' || (night && !owl)) flags |= AgentFlags.sleepy;
  if (r.stage === 'child') flags |= AgentFlags.child;
  if (band <= 1) flags |= AgentFlags.slow;
  const anim =
    r.flags & ResidentFlags.hop
      ? AgentAnim.hop
      : m
        ? r.carry
          ? AgentAnim.carry
          : AgentAnim.walk
        : r.activity.kind === 'work' || r.activity.kind === 'task'
          ? AgentAnim.work
          : AgentAnim.idle;
  out[o] = r.id;
  out[o + 1] = x;
  out[o + 2] = z;
  out[o + 3] = y;
  out[o + 4] = heading;
  out[o + 5] = anim;
  out[o + 6] = r.carry ? r.carry[0] + 1 : 0;
  out[o + 7] = flags;
}

/**
 * How a resident on the round is posed (AgentPose), from an agent row's anim and carry
 * fields: seated (AgentAnim.sit), carrying what they bought (a good in the carry field), else standing.
 * V3 draws it; R2A sets the seat's anim and R2B the carried treat.
 */
export function agentPose(anim: number, carryField: number): AgentPose {
  if (anim === AgentAnim.sit) return 'sit';
  if (carryField > 0) return 'carry';
  return 'stand';
}

/** One agent row decoded (AgentView), `offset` its start in the frame. */
export function readAgentRow(frame: Float32Array, offset: number): AgentView {
  const anim = frame[offset + 5]!;
  const carryField = frame[offset + 6]!;
  return {
    id: frame[offset]!,
    x: frame[offset + 1]!,
    z: frame[offset + 2]!,
    y: frame[offset + 3]!,
    heading: frame[offset + 4]!,
    anim,
    carry: carryField - 1,
    flags: frame[offset + 7]!,
    pose: agentPose(anim, carryField),
  };
}
