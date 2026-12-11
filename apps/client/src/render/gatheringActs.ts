// P9J: what a guest does through a gathering (docs/build/cycle-p9-people-and-plenty.md, P9J, the
// gatherings). P9I seats them; here each seated guest eats, lifts a cup, talks to a neighbor or just
// sits, a turn of a few game minutes at a time, and at a picnic one guest plays a tune now and then.
// Data, not motion: a pure function of the gathering, the seat and the game's tick, so both seats
// see the same table. The seated rig brings a crust or a cup to the mouth; the player has the day's
// fiddle or concertina.
import { MOTION, SIT_MOUTH } from '@qoti/art';
import { TICKS_PER_HOUR } from '@qoti/sim';
import { TRACKS } from '../audio/tracks.data';
import { hash2 } from './coords';
import type { StagedPose } from './poses';

export type GuestAct = 'sit' | 'eat' | 'cup' | 'talk' | 'tune';

/** A guest keeps to one act this long (ticks: about nine game minutes). */
export const ACT_TICKS = Math.round(TICKS_PER_HOUR * 0.15);
/** A picnic tune lasts this long, and the player rests one in three. */
export const TUNE_TICKS = Math.round(TICKS_PER_HOUR * 0.5);

/** The gathering as the acts read it (a `GatheringView`'s slice). */
export interface ActGathering {
  id: number;
  kind: string;
  day: number;
  from: number;
  guests: readonly number[];
}

/** Which guest (an index into `guests`) plays at a picnic: one, by a hash of the gathering. */
export function picnicPlayer(g: ActGathering): number {
  return g.kind === 'picnic' && g.guests.length >= 3
    ? Math.floor(hash2(g.id, g.day, 811) * g.guests.length)
    : -1;
}

/** Whether the picnic's player is playing at `tick` (two tunes in three). */
export function tunePlaying(g: ActGathering, tick: number): boolean {
  if (picnicPlayer(g) < 0) return false;
  const k = Math.floor((tick - g.from) / TUNE_TICKS);
  return k >= 0 && k % 3 !== 2;
}

/** What the guest in seat `index` is doing at `tick`. */
export function guestAct(g: ActGathering, index: number, tick: number): GuestAct {
  if (index === picnicPlayer(g) && tunePlaying(g, tick)) return 'tune';
  const beat = Math.floor((tick - g.from) / ACT_TICKS);
  const roll = hash2(g.id * 31 + index, beat, 813);
  if (g.kind === 'tea') return roll < 0.45 ? 'cup' : roll < 0.6 ? 'eat' : roll < 0.85 ? 'talk' : 'sit';
  return roll < 0.38 ? 'eat' : roll < 0.48 ? 'cup' : roll < 0.8 ? 'talk' : 'sit';
}

/**
 * The picnic player's instrument on a day: the one that plays that day's tune (`picnicTune`: the
 * fiddle's on even days, the concertina's on odd ones), as the rig's play kind and the prop.
 */
export function picnicInstrument(day: number): { kind: number; prop: 'fiddle' | 'concertina' } {
  return ((day % 2) + 2) % 2 === 0 ? { kind: 0, prop: 'fiddle' } : { kind: 1, prop: 'concertina' };
}

/**
 * A seated guest's pose for their act, from P9I's seated pose: a crust or a cup to the mouth (the
 * rig's seated `SIT_MOUTH`, the crust or the cup in the hand), a turn to a neighbor, or sitting; never
 * the bench's paper or pipe. The picnic's player stands at the blanket's edge with the day's
 * instrument (`day`, the gathering's).
 */
export function actPose(base: StagedPose, act: GuestAct, now: number, day = 0): StagedPose {
  const seated: StagedPose = { ...base, noHabit: true };
  switch (act) {
    case 'eat':
      return { ...seated, kind: SIT_MOUTH, prop: 'crust' };
    case 'cup':
      return { ...seated, kind: SIT_MOUTH, prop: 'cup' };
    case 'talk':
      // Turned a little further to the neighbor, the hands at rest.
      return { ...seated, heading: base.heading + Math.sin(now * 0.4) * 0.25 };
    case 'tune': {
      const play = picnicInstrument(day);
      return {
        ...seated,
        motion: MOTION.play,
        kind: play.kind,
        prop: play.prop,
        phase: (now * 2.4) % (Math.PI * 2),
        lift: 0,
      };
    }
    default:
      return seated;
  }
}

/** The card's words for a guest's act (null leaves P9I's "At the picnic" or "Taking tea"). */
export function actWords(kind: string, act: GuestAct): string | null {
  if (act === 'tune') return 'Playing a tune at the picnic';
  if (act === 'cup')
    return kind === 'tea' ? 'Taking tea, little finger out' : 'At the picnic, with a cup of something';
  if (act === 'eat')
    return kind === 'tea' ? 'Taking tea and a second slice' : 'At the picnic, on a second sandwich';
  return null;
}

/** The picnic's tune for a day (P9M2's two loops by the day's parity), or null when it is not recorded. */
export function picnicTune(day: number, tracks: readonly { id: string }[] = TRACKS): string | null {
  const id = `picnic-tune-${(((day % 2) + 2) % 2) + 1}`;
  return tracks.some((t) => t.id === id) ? id : null;
}
