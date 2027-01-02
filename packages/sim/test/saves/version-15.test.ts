// Saves (docs/spec/21-networking-and-saves.md, Version changes): the 15-to-16 migration run on a real
// version 15 valley, one in the middle of its first days.
//
// The fixture packages/sim/test/golden/v15-willow-day2.json is a real version 15 valley: a river valley played by the
// card on the table until noon of its second day at a79b575 (the last commit before version 16), with half the
// surveyor's list ticked, saved there and wrapped as { format, commit, save }.
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { base64ToBytes } from '../../src/state/base64';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { migrate15to16 } from '../../src/state/migrate16';
import { deserialize, serialize } from '../../src/state/serialize';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { guideView } from '../../src/view/seasons';
import v15 from '../golden/v15-willow-day2.json';

const bytes15 = (): Uint8Array => base64ToBytes(v15.save);
const parse15 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes15()))) as SaveObject;

describe('the version 15 fixture', () => {
  it('is a real version 15 valley in its first days, where nobody was asked for anything', () => {
    const raw = parse15();
    expect(raw.saveVersion).toBe(15);
    expect(raw.guide).toMatchObject({ over: false, step: 6 });
    expect(raw.guide).not.toHaveProperty('asks');
    expect(raw.nature).not.toHaveProperty('missed');
    expect(bytes15().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 15 to 16 (the first asks, and sightings that come likelier)', () => {
  it('takes version 16', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(16);
  });

  it('adds the two lists, empty, and changes nothing else', () => {
    const raw = parse15();
    const migrated = migrate15to16(JSON.parse(JSON.stringify(raw)) as SaveObject);
    expect(migrated).toEqual({
      ...raw,
      saveVersion: 16,
      guide: { ...(raw.guide as object), asks: [] },
      nature: { ...(raw.nature as object), missed: [] },
    });
  });

  it('is idempotent: a list already there is left alone', () => {
    const once = migrate15to16(parse15());
    const kept = { ...once, nature: { ...(once.nature as object), missed: [['otter', 3]] } } as SaveObject;
    expect((migrate15to16(kept).nature as { missed: unknown }).missed).toEqual([['otter', 3]]);
  });

  it('opens with the same ticks on the same list, plays an hour, and saves and loads to the same hash', () => {
    const state = deserialize(bytes15());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    const g = guideView(state);
    const done = g.tasks!.filter((t) => t.done).map((t) => t.id);
    expect(done).toEqual(
      expect.arrayContaining(['timber', 'food-in-store', 'first-flowers', 'river-fishery', 'river-path']),
    );
    expect(done).toHaveLength(6);
    // Nobody asked for anything on the way in: anybody's wish will do, and the first evening has been.
    expect(g.asks).toBeUndefined();
    expect(g.tasks!.find((t) => t.id === 'first-wish')).toMatchObject({ done: false, title: 'Grant a wish' });
    state.time.connected = [0];
    const ctx = createTickCtx(state);
    const to = state.tick + 200;
    for (let i = 0; state.tick < to && i < 10_000; i++) advanceTo(state, state.lastTurn + 1, ctx);
    expect(guideView(state).tasks!.find((t) => t.id === 'first-evening')!.done).toBe(true);
    const again = deserialize(serialize(state));
    expect(hashState(again)).toBe(hashState(state));
  });

  it('a fresh valley of either mode holds the same empty lists', () => {
    for (const mode of ['sandbox', 'standard'] as const) {
      const w = createWorld('willow', { ...defaultSettings(), mode });
      expect(w.guide.asks, mode).toEqual([]);
      expect(w.nature.missed, mode).toEqual([]);
    }
  });
});
