// A picnic or a tea party (docs/build/cycle-p9-people-and-plenty.md, P9I). A pose provider
// (render/poses.ts, priority 16: under the festival (0), the moments (10) and a project's work day
// (15), over the doings by the hour (20)). While a gathering is under way the sim walks each guest
// to the tile under their seat (content `gatherings`, `seats`); here a guest who has arrived sits on
// it: on a stool at the tea table, or on the blanket at a picnic, facing the middle and now and then
// turning to a neighbor. Who sits where comes from the shared Mirror alone (the gathering's guest
// list, sorted by id, gives each their seat), so both players see the same seats; the local clock
// only turns heads.
import { MOTION, TEA_TABLE } from '@qoti/art';
import { gatheringById } from '@qoti/content';
import type { GatheringView } from '@qoti/sim';
import { hash2 } from './coords';
import { SEAT_DROP } from './gait';
import { SIT_LIFT } from './momentPoses';
import type { PoseFrame, PoseProvider, StagedPose } from './poses';
import { actPose, guestAct, type GuestAct } from './gatheringActs';

/** Under the festival, the moments and a project's work day; over the doings by the hour. */
export const GATHERING_POSE_PRIORITY = 16;
/** A guest this close (tiles) to their seat has arrived and sits; further off they are still walking. */
export const SEAT_REACH = 1;
/**
 * How high a seated figure's origin rides: on a stool, the bench's lift (the stool's seat is a
 * bench's height); on a blanket, low enough that they sit on the cloth, whose folds stand so high off the grass
 * (`picnicBlanket`, at the scale the gathering lays it).
 */
const CLOTH = 0.018;
export const STOOL_LIFT = SIT_LIFT + (TEA_TABLE.seat - 0.12);
export const BLANKET_LIFT = 0.01 + CLOTH - (SEAT_DROP - 0.008) * 1.7;

/** One guest's seat: where they sit (tiles), which way they face, how high. */
export interface GuestSeat {
  x: number;
  z: number;
  heading: number;
  lift: number;
  /** The gathering's id and the seat's index, for the turn of the head. */
  gathering: number;
  index: number;
}

/** Every seat taken at a gathering under way, by resident id, into `out` (cleared first). */
export function planSeats(gatherings: readonly GatheringView[], out: Map<number, GuestSeat>): void {
  out.clear();
  for (const g of gatherings) {
    if (g.state !== 'on') continue;
    const def = gatheringById.get(g.kind);
    if (!def || def.seats.length === 0) continue;
    const lift = g.kind === 'tea' ? STOOL_LIFT : BLANKET_LIFT;
    g.guests.forEach((id, index) => {
      const seat = def.seats[index % def.seats.length]!;
      out.set(id, {
        x: g.x + 0.5 + seat[0],
        z: g.z + 0.5 + seat[1],
        heading: seat[2],
        lift,
        gathering: g.id,
        index,
      });
    });
  }
}

/**
 * A seated guest's pose: still facing the middle mostly, with a turn of the head toward a neighbor
 * now and then (a beat of their own from the seat, so a table does not turn as one).
 */
export function seatedPose(s: GuestSeat, now: number): StagedPose {
  const beat = hash2(s.gathering, s.index, 97);
  const slot = Math.floor(now / 3.2 + beat * 5);
  const turn = hash2(s.index, slot, 41);
  const look = turn < 0.3 ? -0.45 : turn > 0.7 ? 0.45 : 0;
  return {
    x: s.x,
    z: s.z,
    heading: s.heading + look + Math.sin(now * 0.7 + beat * 6) * 0.04,
    motion: MOTION.sit,
    phase: now * 1.3 + beat * 6,
    lift: s.lift,
  };
}

const seats = new Map<number, GuestSeat>();
let planned: readonly GatheringView[] | null = null;

export const gatheringPoses: PoseProvider = {
  id: 'gatherings',
  priority: GATHERING_POSE_PRIORITY,
  frame(f: PoseFrame): boolean {
    const list = f.mirror.gatherings.value;
    if (list !== planned) {
      planned = list;
      planSeats(list, seats);
    }
    return seats.size > 0;
  },
  pose(id: number, x: number, z: number, f: PoseFrame): StagedPose | null {
    const s = seats.get(id);
    if (!s) return null;
    // Still on the way: the sim walks them in; they sit once they are at their seat's tile.
    if (Math.abs(s.x - x) > SEAT_REACH || Math.abs(s.z - z) > SEAT_REACH) return null;
    // Eating, a cup, a word with a neighbor, a tune (render/gatheringActs.ts).
    const g = planned?.find((v) => v.id === s.gathering);
    const base = seatedPose(s, f.now);
    return g ? actPose(base, guestAct(g, s.index, f.mirror.tick.value), f.now, g.day) : base;
  },
};

/** What a seated guest is doing at `tick` (their gathering and act), or null when not seated at one. */
export function seatedAct(id: number, tick: number): { gathering: GatheringView; act: GuestAct } | null {
  const s = seats.get(id);
  const g = s ? planned?.find((v) => v.id === s.gathering) : undefined;
  return s && g ? { gathering: g, act: guestAct(g, s.index, tick) } : null;
}

/** Tests and debug: the seats now. */
export function gatheringSeats(): ReadonlyMap<number, GuestSeat> {
  return seats;
}

/** Tests: forget the plan. */
export function resetGatheringPoses(): void {
  seats.clear();
  planned = null;
}
