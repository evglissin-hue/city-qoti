import type { FestivalView } from '@qoti/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import { beatsAt, festivalPose, resetFestivalDance, setFestivalBeat } from './festivalDance';
import { festivalSite } from './festivalSite';

const view = (live: boolean): FestivalView =>
  ({
    festival: { id: 'x', name: 'x', season: 0 },
    day: 6,
    plan: { site: { rect: [40, 40, 52, 50] } },
    pieces: [],
    live,
  }) as unknown as FestivalView;
const f = view(true);
const site = festivalSite(f)!;
const ids = Array.from({ length: 40 }, (_, i) => 100 + i * 3);

/** Poses for everyone at one instant, after a first frame so the roster is known. */
function frame(t: number) {
  ids.forEach((id) => festivalPose(id, site.x, site.z, t - 0.016, f));
  return ids.map((id) => festivalPose(id, site.x, site.z, t, f)!);
}

describe('festivalPose', () => {
  beforeEach(() => {
    resetFestivalDance();
    setFestivalBeat(null);
  });

  it('poses nobody outside a live festival or away from its site', () => {
    expect(festivalPose(1, site.x, site.z, 5, view(false))).toBeNull();
    expect(festivalPose(1, site.x, site.z, 5, null)).toBeNull();
    expect(festivalPose(1, 5, 5, 5, f)).toBeNull();
  });

  it('is deterministic from the id and the clock', () => {
    const a = frame(12.5);
    resetFestivalDance();
    expect(frame(12.5)).toEqual(a);
  });

  it('keeps everyone inside the site and gives dancers their own places on the rings', () => {
    for (const t of [3, 7.3, 19.9, 40]) {
      const poses = frame(t);
      for (const p of poses) {
        expect(Math.hypot(p.x - site.x, p.z - site.z)).toBeLessThanOrEqual(site.radius);
        expect(p.x).toBeGreaterThanOrEqual(site.rect[0]);
        expect(p.x).toBeLessThanOrEqual(site.rect[2] + 1);
      }
      const dancers = poses.filter((p) => p.motion === 'dance');
      expect(dancers.length).toBeGreaterThan(8);
      // No two dancers on the same spot.
      for (let i = 0; i < dancers.length; i++)
        for (let j = i + 1; j < dancers.length; j++)
          expect(Math.hypot(dancers[i]!.x - dancers[j]!.x, dancers[i]!.z - dancers[j]!.z)).toBeGreaterThan(
            0.15,
          );
    }
  });

  it('has three in the band, folk clapping and folk dancing', () => {
    const poses = frame(9);
    expect(poses.filter((p) => p.motion === 'play').length).toBe(3);
    expect(new Set(poses.filter((p) => p.motion === 'play').map((p) => p.instrument)).size).toBe(3);
    expect(poses.some((p) => p.motion === 'clap')).toBe(true);
  });

  it('steps in time with the band: one step a beat, and the beat moves with the band', () => {
    setFestivalBeat({ bpm: 120, t0: 10 });
    expect(beatsAt(10)).toBe(0);
    expect(beatsAt(11)).toBeCloseTo(2, 6);
    const a = frame(10.0).find((p) => p.motion === 'dance')!;
    const b = frame(10.5).find((p) => p.motion === 'dance')!;
    expect(a.phase).toBeCloseTo(0, 5);
    expect(b.phase).toBeCloseTo(0, 5);
    expect(frame(10.25)[0]!.phase).toBeGreaterThan(0.3);
  });
});
