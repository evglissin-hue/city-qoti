// Saves (docs/spec/21-networking-and-saves.md, Version changes): the 14-to-15 migration run on a real
// version 14 Village.
//
// The fixture packages/sim/test/golden/v14-grown-village.json is a real version 14 valley: the client's
// grown village, opened and played on for a day at 5ae45e1 (the last commit before version 15), saved
// there and wrapped as { format, commit, save }.
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { migrate14to15 } from '../../src/state/migrate15';
import { deserialize, serialize } from '../../src/state/serialize';
import { emptyTableSlices } from '../../src/state/table';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import v14 from '../golden/v14-grown-village.json';

const bytes14 = (): Uint8Array => base64ToBytes(v14.save);
const parse14 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes14()))) as SaveObject;
const SLICES = ['table', 'walk', 'keepsakes', 'riddle', 'meeting', 'hand', 'wilds', 'duets'] as const;

function run(state: WorldState, ticks: number): void {
  state.time.connected = [0, 1];
  const ctx = createTickCtx(state);
  const to = state.tick + ticks;
  let guard = 0;
  while (state.tick < to) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (++guard > 100_000) throw new Error('time does not pass');
  }
}

describe('the version 14 fixture', () => {
  it('is a real version 14 Village with none of the new slices', () => {
    const raw = parse14();
    expect(raw.saveVersion).toBe(14);
    for (const k of SLICES) expect(raw[k], k).toBeUndefined();
    expect((raw.residents as unknown[]).length).toBeGreaterThan(100);
    expect(bytes14().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 14 to 15 (two at the table)', () => {
  it('takes version 15', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(15);
  });

  it('adds the eight slices, as empty as a fresh valley has them, and changes nothing else', () => {
    const raw = parse14();
    const migrated = migrate14to15(JSON.parse(JSON.stringify(raw)) as SaveObject);
    expect(migrated.saveVersion).toBe(15);
    const fresh = emptyTableSlices();
    for (const k of SLICES) expect(migrated[k], k).toEqual(fresh[k]);
    for (const k of Object.keys(raw)) if (k !== 'saveVersion') expect(migrated[k], k).toEqual(raw[k]);
  });

  it('is idempotent: a slice already there is left alone', () => {
    const once = migrate14to15(parse14());
    const kept = { ...once, walk: { ...(once.walk as object), walks: 3 } } as SaveObject;
    expect((migrate14to15(kept).walk as { walks: number }).walks).toBe(3);
  });

  it('opens, plays an hour, and saves and loads to the same hash', () => {
    const state = deserialize(bytes14());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    run(state, 200);
    const again = deserialize(serialize(state));
    expect(hashState(again)).toBe(hashState(state));
    expect(buildView(state).table).toMatchObject({ clear: false });
  });

  it('a fresh valley of either mode holds the same empty slices', () => {
    for (const mode of ['sandbox', 'standard'] as const) {
      const w = createWorld('willow', { ...defaultSettings(), mode });
      const fresh = emptyTableSlices();
      for (const k of SLICES) expect(w[k], k).toEqual(fresh[k]);
    }
  });
});
