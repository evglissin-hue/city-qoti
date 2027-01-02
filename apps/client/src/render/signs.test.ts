// The signs' rule, without a renderer.
import { BuildingStatus, TICKS_PER_HOUR } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  FIRST_HIRES,
  holdTicks,
  signBits,
  signIcon,
  SIGN_BITS,
  SIGN_FADE_IN,
  SIGN_FADE_OUT,
  SIGN_HOLD_TICKS,
  SITE_HOLD_TICKS,
  signsVisibility,
  stepFade,
  STATUS_ORDER,
  STATUS_PRIORITY,
  trackTroubles,
  type SinceMap,
} from './signs';

const B = BuildingStatus;
const home = (status: number, id = 1) => ({ id, stage: 'built', rt: { status } });
const site = (status: number, id = 2) => ({ id, stage: 'construction', rt: { status } });

describe('which troubles may show', () => {
  it('never shows paused, and shows the troubles a player can act on', () => {
    expect(signBits('built', B.paused)).toBe(0);
    expect(SIGN_BITS & B.paused).toBe(0);
    for (const bit of [B.noWorkers, B.missingInput, B.outputFull, B.noRoad, B.noPorters, B.disrepair])
      expect(signBits('built', bit)).toBe(bit);
    expect(signBits('built', B.noTrees)).toBe(B.noTrees);
    expect(signBits('built', B.noFields)).toBe(B.noFields);
  });

  it('shows a site its waits only, and a finished building never those', () => {
    expect(signBits('construction', B.waitingMaterials | B.waitingBuilders)).toBe(
      B.waitingMaterials | B.waitingBuilders,
    );
    expect(signBits('built', B.waitingMaterials | B.waitingBuilders)).toBe(0);
    expect(signBits('construction', B.noWorkers)).toBe(0);
  });

  it('ignores the bits that are not troubles to act on (resting, fallow, upgrading)', () => {
    expect(signBits('built', B.resting | B.fallow | B.upgrading)).toBe(0);
  });
});

describe('how long a trouble must hold', () => {
  it('is two game hours, and four for a site wait', () => {
    expect(SIGN_HOLD_TICKS).toBe(2 * TICKS_PER_HOUR);
    expect(SITE_HOLD_TICKS).toBe(4 * TICKS_PER_HOUR);
    expect(holdTicks(B.noWorkers)).toBe(SIGN_HOLD_TICKS);
    expect(holdTicks(B.waitingMaterials)).toBe(SITE_HOLD_TICKS);
    expect(holdTicks(B.waitingBuilders)).toBe(SITE_HOLD_TICKS);
  });

  it('shows a sign only once the trouble has held that long', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [home(B.noWorkers)], 1000);
    const icon = STATUS_ORDER.indexOf(B.noWorkers);
    expect(signIcon(since.get(1), 1000)).toBe(-1);
    expect(signIcon(since.get(1), 1000 + SIGN_HOLD_TICKS - 1)).toBe(-1);
    expect(signIcon(since.get(1), 1000 + SIGN_HOLD_TICKS)).toBe(icon);
  });

  it('has nothing to say of an empty hall while the first families are still on the lane', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [home(B.noWorkers | B.noRoad)], 0);
    const held = since.get(1);
    expect(signIcon(held, SIGN_HOLD_TICKS)).toBe(STATUS_ORDER.indexOf(B.noRoad));
    held!.delete(B.noRoad);
    expect(signIcon(held, FIRST_HIRES + SIGN_HOLD_TICKS - 1)).toBe(-1);
    expect(signIcon(held, FIRST_HIRES + SIGN_HOLD_TICKS)).toBe(STATUS_ORDER.indexOf(B.noWorkers));
  });

  it('waits four hours over a site', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [site(B.waitingMaterials)], 0);
    expect(signIcon(since.get(2), SIGN_HOLD_TICKS)).toBe(-1);
    expect(signIcon(since.get(2), SITE_HOLD_TICKS)).toBe(STATUS_ORDER.indexOf(B.waitingMaterials));
  });

  it('never shows a trouble that clears within the hold, and counts a returning one afresh', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [home(B.missingInput)], 0);
    trackTroubles(since, [home(0)], SIGN_HOLD_TICKS - 10);
    expect(since.has(1)).toBe(false);
    trackTroubles(since, [home(B.missingInput)], SIGN_HOLD_TICKS - 5);
    expect(signIcon(since.get(1), SIGN_HOLD_TICKS + 20)).toBe(-1);
    expect(signIcon(since.get(1), SIGN_HOLD_TICKS - 5 + SIGN_HOLD_TICKS)).toBe(
      STATUS_ORDER.indexOf(B.missingInput),
    );
  });

  it('keeps the start of a trouble that goes on, and forgets a building that leaves', () => {
    const since: SinceMap = new Map();
    expect(trackTroubles(since, [home(B.noRoad)], 50)).toBe(true);
    expect(trackTroubles(since, [home(B.noRoad)], 90)).toBe(false);
    expect(since.get(1)!.get(B.noRoad)).toBe(50);
    trackTroubles(since, [], 100);
    expect(since.size).toBe(0);
  });

  it('never tracks paused', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [home(B.paused)], 0);
    expect(since.size).toBe(0);
    expect(signIcon(since.get(1), 99999)).toBe(-1);
  });
});

describe('one sign at a time', () => {
  it('shows the most pressing trouble that has held long enough', () => {
    const since: SinceMap = new Map();
    trackTroubles(since, [home(B.outputFull)], 1000);
    trackTroubles(since, [home(B.outputFull | B.noWorkers)], 1100);
    // The shelves have held two hours; the missing hands have not: the shelves show.
    expect(signIcon(since.get(1), 1000 + SIGN_HOLD_TICKS)).toBe(STATUS_ORDER.indexOf(B.outputFull));
    // Once both have, no hands outranks full shelves (today's priority).
    expect(signIcon(since.get(1), 1100 + SIGN_HOLD_TICKS)).toBe(STATUS_ORDER.indexOf(B.noWorkers));
  });

  it('keeps the priority list a permutation of the atlas', () => {
    expect([...STATUS_PRIORITY].sort((a, b) => a - b)).toEqual(STATUS_ORDER.map((_, i) => i));
  });
});

describe('the fade', () => {
  it('rises over 0.6 s and falls over 0.5 s, and stays within 0 to 1', () => {
    let a = 0;
    for (let i = 0; i < 6; i++) a = stepFade(a, true, SIGN_FADE_IN / 6);
    expect(a).toBeCloseTo(1, 6);
    expect(stepFade(1, true, 5)).toBe(1);
    expect(stepFade(1, false, SIGN_FADE_OUT / 2)).toBeCloseTo(0.5, 6);
    expect(stepFade(0.1, false, 5)).toBe(0);
  });
});

describe('when the signs hide', () => {
  it('shows at and near the default camera, and fades out far away', () => {
    expect(signsVisibility({ distance: 70, photo: false, teaBreak: false })).toBe(1);
    expect(signsVisibility({ distance: 14, photo: false, teaBreak: false })).toBe(1);
    const mid = signsVisibility({ distance: 105, photo: false, teaBreak: false });
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(signsVisibility({ distance: 200, photo: false, teaBreak: false })).toBe(0);
  });

  it('hides in photo mode and in a tea break', () => {
    expect(signsVisibility({ distance: 40, photo: true, teaBreak: false })).toBe(0);
    expect(signsVisibility({ distance: 40, photo: false, teaBreak: true })).toBe(0);
  });
});
