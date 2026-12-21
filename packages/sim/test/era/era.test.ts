// The era (docs/spec/18-eras.md, Rules and The era moment; docs/build/i4-wave-notes.md, Ruling 12):
// it turns once, at the Town's seal, with the day; `era.changed` carries what it opened; a site laid
// out after it is of the era, and everything standing keeps its own.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { buildingEra, eraAtLeast, valleyEra } from '../../src/systems/era/api';
import { ERA_AT_SEAL, eraSealedBy, turnEra } from '../../src/systems/era/turn';
import { createTickCtx } from '../../src/turn';
import { buildingView } from '../../src/view';
import { eraView } from '../../src/view/era';
import { placeFree, tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { rejection, run } from '../helpers';

function village(): WorldState {
  const { state } = villageFixture();
  state.tick = tickAt(1, 1, 6, 0) + 8;
  return state;
}

describe('which seal opens which era', () => {
  it("the Town's opens the Age of Steam; the Village's opens none", () => {
    expect(eraSealedBy('town')).toBe('steam');
    expect(eraSealedBy('village')).toBeNull();
    expect(eraSealedBy('market-town')).toBeNull();
    // Every era a seal opens is an era content describes, with words for its moment.
    for (const [, era] of ERA_AT_SEAL) {
      const def = content.era.eras.find((e) => e.id === era)!;
      expect(def.chapter.length).toBeGreaterThan(0);
    }
    const steam = content.era.eras.find((e) => e.id === 'steam')!;
    expect(steam.letter).toContain('{town}');
    expect(steam.opens.hearth.length).toBeGreaterThan(0);
    expect(steam.opens.ledger.length).toBeGreaterThan(0);
  });
});

describe('the era turns once', () => {
  it('from the Old Age to the Age of Steam, with the day, the chapter and the event', () => {
    const state = village();
    expect(state.era).toEqual({ now: 'old', since: 0 });
    const ctx = createTickCtx(state);
    expect(turnEra(state, ctx, 'steam')).toBe(true);
    expect(state.era).toEqual({ now: 'steam', since: dayIndex(state.tick) });
    expect(valleyEra(state)).toBe('steam');
    expect(eraAtLeast(state, 'steam')).toBe(true);
    const page = state.chronicle.filter((c) => c.kind === 'era-began');
    expect(page).toHaveLength(1);
    expect(page[0]!.text).toContain('The Age of Steam');
    expect(page[0]!.text).toContain(state.settings.townName);
    const changed = ctx.events.filter((e) => e.e === 'era.changed');
    expect(changed).toEqual([{ e: 'era.changed', v: eraView(state) }]);
    expect(eraView(state).opens).toEqual(content.era.eras.find((e) => e.id === 'steam')!.opens);
    const letter = ctx.events.find((e) => e.e === 'notify' && e.kind === 'letter');
    expect(letter).toMatchObject({ text: expect.stringContaining(state.settings.townName) });
  });

  it('never twice, and never back', () => {
    const state = village();
    turnEra(state, createTickCtx(state), 'steam');
    const since = state.era.since;
    state.tick += 5 * 4800;
    const ctx = createTickCtx(state);
    expect(turnEra(state, ctx, 'steam')).toBe(false);
    expect(turnEra(state, ctx, 'old')).toBe(false);
    expect(ctx.events).toHaveLength(0);
    expect(state.era).toEqual({ now: 'steam', since });
    expect(state.chronicle.filter((c) => c.kind === 'era-began')).toHaveLength(1);
  });

  it('rolls no dice: the same page on both machines, whatever else drew from the streams', () => {
    const a = village();
    const b = village();
    const ctxB = createTickCtx(b);
    ctxB.rng('misc').int(1000);
    ctxB.rng('misc').int(1000);
    turnEra(a, createTickCtx(a), 'steam');
    turnEra(b, ctxB, 'steam');
    expect(a.chronicle[a.chronicle.length - 1]!.text).toBe(b.chronicle[b.chronicle.length - 1]!.text);
  });
});

describe('eras layer, never replace', () => {
  it('a site laid out after the turn is of the era; everything standing keeps its own', () => {
    const state = village();
    const before = state.buildings.map((b) => [b.id, buildingEra(b)] as const);
    expect(before.every(([, era]) => era === 'old')).toBe(true);
    const old = placeFree(state, 'cottage', 20, 20);
    expect(buildingEra(old)).toBe('old');
    turnEra(state, createTickCtx(state), 'steam');
    // Nothing standing changed.
    for (const [id, era] of before) expect(buildingEra(state.buildings.find((b) => b.id === id)!)).toBe(era);
    expect(buildingEra(old)).toBe('old');
    expect(buildingView(old).era).toBeUndefined();
    // The next site, placed by hand, is of the era, and stays so when built and saved.
    const ctx = run(state, { t: 'build.place', def: 'well', x: 88, z: 51, rot: 0 });
    expect(rejection(ctx)).toBeUndefined();
    const site = state.buildings[state.buildings.length - 1]!;
    expect(site.def).toBe('well');
    expect(buildingEra(site)).toBe('steam');
    expect(buildingView(site).era).toBe('steam');
    const loaded = deserialize(serialize(state));
    expect(hashState(loaded)).toBe(hashState(state));
    expect(loaded.era).toEqual(state.era);
    expect(buildingEra(loaded.buildings.find((b) => b.id === site.id)!)).toBe('steam');
    expect(buildingEra(loaded.buildings.find((b) => b.id === old.id)!)).toBe('old');
  });

  it('a home that upgrades after the turn keeps the era it was raised in', () => {
    const state = village();
    const cottage = state.buildings.find((b) => b.def === 'cottage')!;
    turnEra(state, createTickCtx(state), 'steam');
    cottage.def = 'townhouse';
    expect(buildingEra(cottage)).toBe('old');
  });
});
