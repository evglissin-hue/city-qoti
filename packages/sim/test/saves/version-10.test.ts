// P8 saves (docs/spec/21-networking-and-saves.md, Version changes): the 10-to-11 migration run on a
// real version 10 valley three days in, with the old guide six steps along.
//
// The fixture packages/sim/test/golden/v10-hazel-day3.json is a real version 10 valley, written at
// 68098bb7 (the last commit before P8) by the autoplayer's tune run from a scratch worktree of that
// commit:
//   TUNE_SAVE=<file> npm run tune -w @qoti/bench 3 hazel
// (seed hazel, 3 days, then wrapped as { format, commit, save }).
import { content } from '@qoti/content';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { hashState } from '../../src/state/hash';
import { migrate10to11 } from '../../src/state/migrate11';
import { deserialize, serialize } from '../../src/state/serialize';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import v10 from '../golden/v10-hazel-day3.json';
import v9 from '../golden/v9-ember-day84.json';

const bytes10 = (): Uint8Array => base64ToBytes(v10.save);
const parse10 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes10()))) as SaveObject;
type RawGuide = { step: number; doneTicks: number[]; hidden: boolean[]; over: boolean };

/** Runs until the tick reaches `target`. */
function runTo(state: WorldState, target: number): void {
  state.time.connected = [0, 1];
  const ctx = createTickCtx(state);
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (++guard > 1_000_000) throw new Error('time does not pass');
  }
}

describe('the version 10 fixture', () => {
  it('is a real version 10 valley with the one-step guide six steps along', () => {
    const raw = parse10();
    expect(raw.saveVersion).toBe(10);
    const g = raw.guide as RawGuide;
    expect(g.over).toBe(false);
    expect(g.step).toBe(6);
    expect(g.doneTicks).toHaveLength(6);
    expect(bytes10().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 10 to 11 (P8)', () => {
  it('is version 11 or later (P9I took 12)', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(11);
  });

  it('starts an open guide over, and leaves everything else as it was', () => {
    const raw = parse10();
    const migrated = migrate10to11(JSON.parse(JSON.stringify(raw)) as SaveObject);
    expect(migrated.saveVersion).toBe(11);
    expect(migrated.guide).toEqual({ ...(raw.guide as RawGuide), step: 0, doneTicks: [] });
    const { saveVersion: _a, guide: _b, ...rest } = migrated;
    const { saveVersion: _c, guide: _d, ...before } = raw;
    expect(rest).toEqual(before);
  });

  it('keeps a guide that is over over, and who hid it', () => {
    const over = migrate10to11({
      saveVersion: 10,
      guide: { step: 10, doneTicks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], hidden: [true, false], over: true },
    });
    expect(over.guide).toEqual({ step: 0, doneTicks: [], hidden: [true, false], over: true });
    // A save with no guide slice is left without one (deserialize fills the rest).
    expect(migrate10to11({ saveVersion: 10 }).guide).toBeUndefined();
  });

  it('is idempotent on the slice', () => {
    const once = migrate10to11(parse10());
    const twice = migrate10to11({ ...(JSON.parse(JSON.stringify(once)) as SaveObject), saveVersion: 10 });
    expect(twice).toEqual(once);
  });

  it('loads the real valley: the lists are open, and the first check ticks what already stands', () => {
    const state = deserialize(bytes10());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.guide).toMatchObject({ step: 0, doneTicks: [], over: false });
    const before = buildView(state).town!.guide!;
    expect(before.tasks).toHaveLength(content.guide.steps.length);
    expect(before.tasks!.every((t) => !t.done)).toBe(true);
    // An hour on, the tasks whose goals the three days already met are ticked, by their own index.
    runTo(state, state.tick + TICKS_PER_DAY / 12);
    const after = buildView(state).town!.guide!;
    const done = after.tasks!.filter((t) => t.done).map((t) => t.id);
    expect(done).toContain('lane-to-gate');
    expect(done).toContain('first-homes');
    expect(after.step).toBe(done.length);
    for (let i = 0; i < after.tasks!.length; i++)
      expect((state.guide.doneTicks[i] ?? 0) > 0, after.tasks![i]!.id).toBe(after.tasks![i]!.done);
    const again = deserialize(serialize(state));
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(hashState(again)).toBe(hashState(state));
  });

  it('a grown valley whose guide finished long ago stays closed, with no farewell to read again', () => {
    const state = deserialize(base64ToBytes(v9.save));
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.guide.over).toBe(true);
    expect(state.guide.doneTicks).toEqual([]);
    expect(buildView(state).town?.guide).toBeUndefined();
  });
});
