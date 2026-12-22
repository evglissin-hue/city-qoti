// Saves (docs/spec/21-networking-and-saves.md, Version changes): the 12-to-13 migration run on a
// real version 12 valley fourteen days in.
//
// The fixture packages/sim/test/golden/v12-hazel-day14.json is a real version 12 valley, written at
// 635c093d (the last commit before P12.0's bump) by the autoplayer's tune run:
//   TUNE_SAVE=<file> npm run tune -w @qoti/bench 14 hazel
// (seed hazel, 14 days, then wrapped as { format, commit, save }).
import { content } from '@qoti/content';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { migrate12to13 } from '../../src/state/migrate13';
import { deserialize, serialize } from '../../src/state/serialize';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import v12 from '../golden/v12-hazel-day14.json';

const bytes12 = (): Uint8Array => base64ToBytes(v12.save);
const parse12 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes12()))) as SaveObject;
const NO_TURN_OUT = { active: null, lastSeason: -1 };

function runTo(state: WorldState, target: number): void {
  state.time.connected = [0, 1];
  const ctx = createTickCtx(state);
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (++guard > 1_000_000) throw new Error('time does not pass');
  }
}

describe('the version 12 fixture', () => {
  it('is a real version 12 valley, with none of the P12 fields', () => {
    const raw = parse12();
    expect(raw.saveVersion).toBe(12);
    expect(raw.marks).toBeUndefined();
    expect((raw.projects as { turnOut?: unknown }).turnOut).toBeUndefined();
    expect((raw.carrier as { shipped?: unknown }).shipped).toBeUndefined();
    expect((raw.carrier as { first?: unknown }).first).toBeUndefined();
    expect((raw.settings as { lean?: unknown }).lean).toBeUndefined();
    expect((raw.residents as unknown[]).length).toBeGreaterThan(0);
    expect(bytes12().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 12 to 13 (P12.0)', () => {
  it('is version 13 or later', () => {
    // 14: the Town (the 13-to-14 step is in version-13.test.ts).
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(13);
  });

  it('declares every P12 field, empty, and leaves everything else as it was', () => {
    const raw = parse12();
    const migrated = migrate12to13(JSON.parse(JSON.stringify(raw)) as SaveObject);
    expect(migrated.saveVersion).toBe(13);
    expect(migrated.marks).toEqual([]);
    const projects = migrated.projects as Record<string, unknown>;
    expect(projects.turnOut).toEqual(NO_TURN_OUT);
    const carrier = migrated.carrier as Record<string, unknown>;
    // Version 13 knew 25 goods; the Town's three are padded in by the 13-to-14 step.
    expect(carrier.shipped).toEqual(new Array(25).fill(0));
    expect(carrier.first).toEqual([]);
    // An older valley has no lean.
    expect((migrated.settings as { lean?: unknown }).lean).toBeUndefined();
    const { turnOut: _t, ...projectsRest } = projects;
    const { shipped: _s, first: _f, ...carrierRest } = carrier;
    const { saveVersion: _a, marks: _m, projects: _p, carrier: _c, ...rest } = migrated;
    const { saveVersion: _b, projects: projectsBefore, carrier: carrierBefore, ...before } = raw;
    expect(rest).toEqual(before);
    expect(projectsRest).toEqual(projectsBefore);
    expect(carrierRest).toEqual(carrierBefore);
  });

  it('is idempotent, and keeps fields already there', () => {
    const once = migrate12to13(parse12());
    const twice = migrate12to13({ ...(JSON.parse(JSON.stringify(once)) as SaveObject), saveVersion: 12 });
    expect(twice).toEqual(once);
    const turnOut = { active: null, lastSeason: 5 };
    const mark = { kind: 'flood', tile: 9, buildingId: 0, lines: [{ day: 3 }], memorialId: 0, kept: [] };
    const kept = migrate12to13({
      saveVersion: 12,
      marks: [mark],
      projects: { active: null, done: [], turnOut },
      carrier: { bought: [[0, 0]], shipped: [4, 1], first: [1] },
    });
    expect(kept.marks).toEqual([mark]);
    expect((kept.projects as { turnOut: unknown }).turnOut).toEqual(turnOut);
    expect((kept.carrier as { shipped: unknown }).shipped).toEqual([4, 1]);
    expect((kept.carrier as { first: unknown }).first).toEqual([1]);
  });

  it('loads the real valley, which then plays on, saves and loads to the same hash', () => {
    const state = deserialize(bytes12());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.marks).toEqual([]);
    expect(state.projects.turnOut).toEqual(NO_TURN_OUT);
    expect(state.carrier.shipped).toHaveLength(content.goods.length);
    expect(state.carrier.first).toEqual([]);
    expect(state.settings.lean).toBeUndefined();
    expect(buildView(state).watched?.flags).toHaveLength(state.map.flags.length);
    runTo(state, state.tick + TICKS_PER_DAY / 6);
    const again = deserialize(serialize(state));
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(hashState(again)).toBe(hashState(state));
  });

  it('a migrated valley and a fresh one hold the same P12 fields', () => {
    const fresh = createWorld('hazel', { ...defaultSettings(), mode: 'standard' });
    const old = deserialize(bytes12());
    expect(old.projects.turnOut).toEqual(fresh.projects.turnOut);
    expect(fresh.carrier.shipped).toEqual(old.carrier.shipped);
    expect(fresh.carrier.first).toEqual(old.carrier.first);
    expect(fresh.marks).toEqual(old.marks);
  });
});
