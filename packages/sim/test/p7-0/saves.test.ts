// P7.0 saves (docs/spec/21-networking-and-saves.md, Version changes): the 9-to-10 migration run on a
// real version 9 valley, the older fixtures carried through every step, and the empty P7 slices.
//
// The fixture packages/sim/test/golden/v9-ember-day84.json is a real version 9 valley (a Village, rank
// 1, in its fourth summer), written at 63d32a68 (the last commit before P7.0) by the autoplayer's tune
// run from a scratch worktree of that commit:
//   TUNE_SAVE=<file> npm run tune -w @qoti/bench 84 ember
// (seed ember, 84 days, then wrapped as { format, commit, save }).
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { migrate9to10 } from '../../src/state/migrate10';
import { deserialize, serialize } from '../../src/state/serialize';
import { checkSaveVersion, SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import v6 from '../golden/v6-hazel-day3.json';
import v8 from '../golden/v8-willow-day70.json';
import v9 from '../golden/v9-ember-day84.json';

const bytes9 = (): Uint8Array => base64ToBytes(v9.save);
const parse9 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes9()))) as SaveObject;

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

// P12.0 (save version 13): a valley on the current version also has no turn-out called.
const EMPTY = {
  wishMemory: [],
  projects: { active: null, done: [], turnOut: { active: null, lastSeason: -1 } },
  show: { results: [] },
};
const slices = (s: WorldState): unknown => ({
  wishMemory: s.wishMemory,
  projects: s.projects,
  show: s.show,
});

describe('the version 9 fixture', () => {
  it('is a real version 9 Village with no P7 state', () => {
    const raw = parse9();
    expect(raw.saveVersion).toBe(9);
    expect((raw.charter as { rank: string }).rank).toBe('village');
    for (const k of ['wishMemory', 'projects', 'show']) expect(raw[k]).toBeUndefined();
    expect(bytes9().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 9 to 10 (P7.0) on the real valley', () => {
  const raw = parse9();
  const state = deserialize(bytes9());

  it('lands on the current version with the three slices empty', () => {
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(slices(state)).toEqual(EMPTY);
  });

  it('leaves everything else as it was', () => {
    const migrated = migrate9to10(JSON.parse(JSON.stringify(raw)) as SaveObject);
    const { saveVersion: _a, wishMemory: _b, projects: _c, show: _d, ...rest } = migrated;
    const { saveVersion: _e, ...before } = raw;
    // P7G: and the week's wishes gone with their season, empty, in the stats.
    expect((rest.stats as { digestGone: unknown }).digestGone).toEqual([]);
    expect((raw.stats as { digestGone?: unknown }).digestGone).toBeUndefined();
    expect(rest).toEqual({ ...before, stats: { ...(raw.stats as object), digestGone: [] } });
    expect(state.stats.digestGone).toEqual([]);
    expect(state.tick).toBe(raw.tick);
    expect(state.buildings.length).toBe((raw.buildings as unknown[]).length);
    expect(state.residents.length).toBe((raw.residents as unknown[]).length);
    expect(state.charter.rank).toBe('village');
  });

  it('is idempotent', () => {
    const once = migrate9to10(parse9());
    const twice = migrate9to10(JSON.parse(JSON.stringify(once)) as SaveObject);
    expect(twice).toEqual(once);
    const kept = migrate9to10({
      saveVersion: 9,
      wishMemory: [{ template: 'x', offeredTick: 5, restsUntil: 0 }],
    });
    expect(kept.wishMemory).toHaveLength(1);
  });

  it('re-serializes and deserializes to an equal hash', () => {
    const again = deserialize(serialize(state));
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(hashState(again)).toBe(hashState(state));
  });

  it('refuses a save newer than this game', () => {
    expect(() => checkSaveVersion({ saveVersion: SAVE_VERSION + 1 })).toThrow(/newer/);
  });
});

describe('older fixtures, through every step to the current version', () => {
  it('the version 6 fixture lands on the current version with empty slices', () => {
    const s = deserialize(base64ToBytes(v6.save));
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(slices(s)).toEqual(EMPTY);
  });

  it('the version 8 fixture lands on the current version with empty slices and the R3 slices kept', () => {
    const s = deserialize(base64ToBytes(v8.save));
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(slices(s)).toEqual(EMPTY);
    expect(s.masters).toBeDefined();
    expect(s.townBook.pages).toEqual([]);
  });
});

describe('a fresh valley', () => {
  it('has the empty slices, standard and sandbox', () => {
    for (const mode of ['standard', 'sandbox'] as const) {
      const s = createWorld('p7', { ...defaultSettings(), mode });
      expect(s.saveVersion).toBe(SAVE_VERSION);
      expect(slices(s), mode).toEqual(EMPTY);
    }
  });
});

describe('running on the migrated valley', { tags: ['long'] }, () => {
  it(
    'runs three days, and a save and load mid-way ends at the same hash as running straight',
    { timeout: 600_000 },
    () => {
      const straight = deserialize(bytes9());
      const t0 = straight.tick;
      runTo(straight, t0 + 3 * TICKS_PER_DAY);
      const split = deserialize(bytes9());
      runTo(split, t0 + Math.floor(1.5 * TICKS_PER_DAY));
      const resumed = deserialize(serialize(split));
      runTo(resumed, straight.tick);
      expect(resumed.tick).toBe(straight.tick);
      expect(hashState(resumed)).toBe(hashState(straight));
    },
  );
});
