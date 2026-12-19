// P9I saves (docs/spec/21-networking-and-saves.md, Version changes): the 11-to-12 migration run on a
// real version 11 valley three days in.
//
// The fixture packages/sim/test/golden/v11-hazel-day3.json is a real version 11 valley, written at
// e8e94fc2 (the last commit before P9I's bump, on the P9 branch) by the autoplayer's tune run:
//   TUNE_SAVE=<file> npm run tune -w @qoti/bench 3 hazel
// (seed hazel, 3 days, then wrapped as { format, commit, save }).
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { hashState } from '../../src/state/hash';
import { migrate11to12 } from '../../src/state/migrate12';
import { deserialize, serialize } from '../../src/state/serialize';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import v11 from '../golden/v11-hazel-day3.json';

const bytes11 = (): Uint8Array => base64ToBytes(v11.save);
const parse11 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes11()))) as SaveObject;
const EMPTY = { list: [], last: [], firsts: [] };

function runTo(state: WorldState, target: number): void {
  state.time.connected = [0, 1];
  const ctx = createTickCtx(state);
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (++guard > 1_000_000) throw new Error('time does not pass');
  }
}

describe('the version 11 fixture', () => {
  it('is a real version 11 valley, with no gatherings slice', () => {
    const raw = parse11();
    expect(raw.saveVersion).toBe(11);
    expect(raw.gatherings).toBeUndefined();
    expect((raw.residents as unknown[]).length).toBeGreaterThan(0);
    expect(bytes11().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 11 to 12 (P9I)', () => {
  it('is version 12 or later', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(12);
  });

  it('adds an empty gatherings slice, and leaves everything else as it was', () => {
    const raw = parse11();
    const migrated = migrate11to12(JSON.parse(JSON.stringify(raw)) as SaveObject);
    expect(migrated.saveVersion).toBe(12);
    expect(migrated.gatherings).toEqual(EMPTY);
    const { saveVersion: _a, gatherings: _b, ...rest } = migrated;
    const { saveVersion: _c, ...before } = raw;
    expect(rest).toEqual(before);
  });

  it('is idempotent, and keeps a slice already there', () => {
    const once = migrate11to12(parse11());
    const twice = migrate11to12({ ...(JSON.parse(JSON.stringify(once)) as SaveObject), saveVersion: 11 });
    expect(twice).toEqual(once);
    const kept = migrate11to12({
      saveVersion: 11,
      gatherings: { list: [], last: [['tea', 4]], firsts: ['tea'] },
    });
    expect(kept.gatherings).toEqual({ list: [], last: [['tea', 4]], firsts: ['tea'] });
  });

  it('loads the real valley, which then plays on, saves and loads to the same hash', () => {
    const state = deserialize(bytes11());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.gatherings).toEqual(EMPTY);
    expect(buildView(state).gatherings).toEqual([]);
    runTo(state, state.tick + TICKS_PER_DAY / 6);
    const again = deserialize(serialize(state));
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(hashState(again)).toBe(hashState(state));
  });
});
