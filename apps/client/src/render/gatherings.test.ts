// P9I: the look of a gathering. Guests sit on the seats content gives (inside the tile the sim walks
// them to, never two on one spot), on a stool at tea and on the blanket at a picnic, only once they
// have arrived; the provider sits between the moments and the doings; the site is dressed from set
// to cleared; and a picnic chatters while a tea party clinks.
import { MOTION } from '@qoti/art';
import { gatherings } from '@qoti/content';
import type { GatheringView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { TRACKS } from '../audio/tracks.data';
import { Mirror } from '../state/mirror';
import {
  BLANKET_LIFT,
  GATHERING_POSE_PRIORITY,
  gatheringPoses,
  gatheringSeats,
  planSeats,
  resetGatheringPoses,
  SEAT_REACH,
  seatedPose,
  STOOL_LIFT,
  type GuestSeat,
} from './gatherings';
import { buildGatherings, gatheringSpots, gatheringsKey } from './layers/gatherings';
import { POSE_ORDER } from './poseProviders';
import type { PoseFrame } from './poses';

function view(kind: 'picnic' | 'tea', state: GatheringView['state'], guests: number[]): GatheringView {
  return {
    id: kind === 'picnic' ? 900 : 901,
    kind,
    x: 40,
    z: 30,
    day: 3,
    from: kind === 'picnic' ? 12 : 15,
    to: kind === 'picnic' ? 15 : 18,
    state,
    guests,
    by: 0,
    food: [['bread', 6]],
  };
}

function frame(list: GatheringView[]): PoseFrame {
  const mirror = new Mirror();
  mirror.gatherings.value = list;
  return { mirror, now: 12.5, outdoors: new Set() };
}

afterEach(() => resetGatheringPoses());

describe('seats', () => {
  it('give every guest a seat of their own inside the tile the sim walks them to', () => {
    for (const def of gatherings) {
      const ids = def.seats.map((_, i) => 100 + i);
      const out = new Map<number, GuestSeat>();
      planSeats([view(def.id as 'picnic' | 'tea', 'on', ids)], out);
      expect(out.size).toBe(def.seats.length);
      const spots = new Set<string>();
      ids.forEach((id, i) => {
        const s = out.get(id)!;
        const [dx, dz, heading] = def.seats[i]!;
        // The sim's seat tile: floor(g.x + 0.5 + dx).
        expect(Math.floor(s.x)).toBe(Math.floor(40 + 0.5 + dx));
        expect(Math.floor(s.z)).toBe(Math.floor(30 + 0.5 + dz));
        expect(s.heading).toBe(heading);
        spots.add(`${s.x.toFixed(2)},${s.z.toFixed(2)}`);
      });
      expect(spots.size).toBe(def.seats.length);
    }
  });

  it('seat nobody before it starts or after it ends', () => {
    const out = new Map<number, GuestSeat>();
    planSeats([view('picnic', 'set', [1, 2]), view('tea', 'over', [3, 4])], out);
    expect(out.size).toBe(0);
  });

  it('sit on a stool at tea and on the cloth at a picnic, facing the middle mostly', () => {
    const out = new Map<number, GuestSeat>();
    planSeats([view('picnic', 'on', [1]), { ...view('tea', 'on', [2]), x: 50 }], out);
    expect(out.get(1)!.lift).toBe(BLANKET_LIFT);
    expect(out.get(2)!.lift).toBe(STOOL_LIFT);
    for (let t = 0; t < 60; t += 0.7) {
      const p = seatedPose(out.get(2)!, t);
      expect(p.motion).toBe(MOTION.sit);
      expect(Math.abs(p.heading - out.get(2)!.heading)).toBeLessThan(0.5);
    }
  });
});

describe('the pose provider', () => {
  it('is asked after the moments and the work day, before the doings', () => {
    expect(GATHERING_POSE_PRIORITY).toBeGreaterThan(10);
    expect(GATHERING_POSE_PRIORITY).toBeLessThan(20);
    const ids = POSE_ORDER.map((p) => p.id);
    expect(ids.indexOf('gatherings')).toBeGreaterThan(ids.indexOf('moments'));
    expect(ids.indexOf('gatherings')).toBeGreaterThan(ids.indexOf('projects'));
    expect(ids.indexOf('gatherings')).toBeLessThan(ids.indexOf('doings'));
  });

  it('seats a guest who has arrived, and leaves one on the way to walk', () => {
    const f = frame([view('picnic', 'on', [7, 8])]);
    expect(gatheringPoses.frame(f)).toBe(true);
    const s = gatheringSeats().get(7)!;
    expect(gatheringPoses.pose(7, s.x + 0.3, s.z - 0.2, f)?.motion).toBe(MOTION.sit);
    expect(gatheringPoses.pose(7, s.x + SEAT_REACH + 1, s.z, f)).toBeNull();
    expect(gatheringPoses.pose(99, s.x, s.z, f)).toBeNull();
    // Over: the list changes and the seats go.
    const g = frame([view('picnic', 'over', [7, 8])]);
    expect(gatheringPoses.frame(g)).toBe(false);
  });
});

describe('the site', () => {
  it('is dressed from set to cleared, and changes key only when the sites do', () => {
    const m = new Mirror();
    for (const kind of ['picnic', 'tea'] as const)
      for (const state of ['set', 'on', 'over'] as const) {
        const geo = buildGatherings(m, [view(kind, state, [])]);
        expect(geo).not.toBeNull();
        expect(geo!.getAttribute('position').count).toBeGreaterThan(0);
        geo!.dispose();
      }
    expect(buildGatherings(m, [])).toBeNull();
    expect(gatheringsKey([view('picnic', 'set', [])])).toBe(gatheringsKey([view('picnic', 'on', [1, 2])]));
    expect(gatheringsKey([view('picnic', 'set', [])])).not.toBe(gatheringsKey([view('tea', 'set', [])]));
  });

  it('chatters at a picnic and clinks at tea, only while it is under way', () => {
    expect(gatheringSpots([view('picnic', 'set', [1, 2])])).toEqual([]);
    const spots = gatheringSpots([view('picnic', 'on', [1, 2]), { ...view('tea', 'on', [3, 4]), x: 60 }]);
    expect(spots.map((s) => s.sound)).toEqual(['picnic-chatter', 'tea-clink']);
    expect(spots[0]).toMatchObject({ x: 40.5, z: 30.5, play: 'loop' });
    expect(new Set(spots.map((s) => s.key)).size).toBe(2);
    // P9M's recordings: every sound a gathering plays is a spot track the audio side can fetch.
    for (const s of spots) expect(TRACKS.find((t) => t.id === s.sound)?.kind).toBe('spot');
  });
});
