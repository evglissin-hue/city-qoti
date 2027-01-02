// The first look at a valley has the town in it and what the valley is known for, clear of the card, the map and the
// bars, in windows of every shape; and a shrine, which is a small thing in a wood, has a look of its own first.
import { buildView, LEAN_IDS, type LeanId } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { CameraView } from '../../input/camera';
import { Mirror } from '../../state/mirror';
import type { Rect } from '../guide';
import { firstMorning } from './byTheCard';
import { seenAt, sightsOf, viewOfBoth, viewOfOne, type Window } from './opening';

const DEG = Math.PI / 180;
/** As the game opens, looking north and a little west. */
const USUAL: CameraView = { x: 0, z: 0, yaw: 0.5, pitch: 45 * DEG, distance: 60 };
const SEEDS = ['willow', 'hazel', 'bramble', 'thistle'];

function window(w: number, h: number): Window {
  const card: Rect = { x: 0, y: h - 250, w: Math.min(w, 320), h: 250 };
  const map: Rect = { x: w - 165, y: h - 230, w: 155, h: 155 };
  return {
    w,
    h,
    clear: { x: 26, y: 88, w: w - 52, h: h - 218 },
    ...(w > 600 && { over: [card, map] }),
  };
}

const within = (p: { x: number; y: number }, r: Rect): boolean =>
  p.x >= r.x && p.y >= r.y && p.x <= r.x + r.w && p.y <= r.y + r.h;

const mirrors = new Map<string, Mirror>();
function valley(lean: LeanId | undefined, seed: string): Mirror {
  const key = `${lean}:${seed}`;
  let m = mirrors.get(key);
  if (!m) {
    m = new Mirror();
    m.load(buildView(firstMorning(lean, seed).state));
    mirrors.set(key, m);
  }
  return m;
}

describe('the first look at a valley', () => {
  for (const [w, h] of [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [1024, 700],
    [390, 844],
  ] as const)
    it(`has the town and what it is known for in one picture: ${w} by ${h}`, { timeout: 60_000 }, () => {
      const win = window(w, h);
      for (const lean of [undefined, ...LEAN_IDS])
        for (const seed of SEEDS) {
          const name = `${lean ?? 'ordinary'} ${seed}`;
          const { town, mark } = sightsOf(valley(lean, seed));
          const v = viewOfBoth(USUAL, town, mark!, win)!;
          expect(v, name).toBeTruthy();
          const a = seenAt(v, town.y, town, w, h);
          const b = seenAt(v, town.y, mark!, w, h);
          for (const p of [a, b]) {
            expect(within(p, win.clear), name).toBe(true);
            expect(win.over?.some((r) => within(p, r)) ?? false, name).toBe(false);
          }
          // The town about the middle, and the other behind it: one looks past the one to the other.
          expect(Math.abs(a.x / w - 0.5), name).toBeLessThan(0.1);
          expect(Math.abs(a.y / h - 0.5), name).toBeLessThan(0.12);
          expect(b.y, name).toBeLessThan(a.y);
        }
    });

  it('keeps the camera turned as it is, where it is told to', () => {
    const { town, mark } = sightsOf(valley('river', 'willow'));
    const win = window(1280, 720);
    const wide = viewOfBoth(USUAL, town, mark!, win)!;
    const beside = viewOfBoth(wide, town, mark!, { ...win, clear: { x: 480, y: 88, w: 774, h: 502 } }, wide)!;
    expect(beside.yaw).toBe(wide.yaw);
    expect(seenAt(beside, town.y, town, 1280, 720).x).toBeGreaterThan(480);
  });

  it('goes up to a shrine, which nobody would make out from the town, and not to a lake or a river', () => {
    const { mark } = sightsOf(valley('shrine', 'willow'));
    expect(mark!.small).toBe(true);
    for (const lean of ['garden', 'river', undefined] as const)
      expect(sightsOf(valley(lean, 'willow')).mark!.small).toBeUndefined();
    const win = { w: 1280, h: 800, clear: { x: 480, y: 88, w: 774, h: 582 } };
    const v = viewOfOne(USUAL, mark!, win);
    const at = seenAt(v, mark!.y, mark!, 1280, 800);
    expect(Math.abs(at.x - (480 + 774 / 2))).toBeLessThan(12);
    expect(Math.abs(at.y - (88 + 582 / 2))).toBeLessThan(12);
    expect(v.distance).toBeLessThan(25);
  });
});
