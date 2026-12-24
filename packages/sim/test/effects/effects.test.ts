// What bends the town's rules (docs/spec/23-two-at-the-table.md, Shared machinery): nothing in force bends
// nothing, the sum is held whatever is stacked, an amount too small to round comes out right over many,
// and what changes in the middle of a turn is read in the same turn. Each key's own rule is held by
// readers.test.ts.
import { EFFECTS, PERCENT_EFFECTS, type TownEffect } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  bend,
  bendSmall,
  effectsChanged,
  placeEffect,
  townEffect,
  withEffects,
} from '../../src/systems/effects/api';
import { CHUNKS } from '../../src/systems/nature/habitats';
import { placeIndex } from '../../src/systems/places';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { hamletFixture } from '../fixtures/hamlet';
import { villageFixture } from '../fixtures/village';
import { decor } from '../hearth/helpers';

describe('town effects', () => {
  it('are nothing in a valley with no custom, no undertaking and no turn taken', () => {
    const { state } = hamletFixture();
    for (const key of PERCENT_EFFECTS) {
      expect(townEffect(state, key), key).toBe(0);
      expect(bend(state, key, 37), key).toBe(37);
      expect(bendSmall(state, key, 1, 5, 7), key).toBe(1);
    }
    for (const place of placeIndex(state).places) expect(placeEffect(state, place)).toBe(0);
  });

  it('are held to half either way, and points to fifteen', () => {
    expect(EFFECTS.percentMost).toBeLessThanOrEqual(50);
    expect(EFFECTS.pointsMost).toBeLessThanOrEqual(15);
    const { state } = hamletFixture();
    const four = (n: number): TownEffect[] => [1, 2, 3, 4].map(() => ({ key: 'crops', n }));
    expect(withEffects(four(30), () => townEffect(state, 'crops'))).toBe(EFFECTS.percentMost);
    expect(withEffects(four(-30), () => townEffect(state, 'crops'))).toBe(-EFFECTS.percentMost);
    expect(withEffects([{ key: 'mood', n: 40 }], () => townEffect(state, 'mood'))).toBe(EFFECTS.pointsMost);
  });

  it('small amounts are whole, never move the other dice, and come out at the percent over many', () => {
    const { state } = hamletFixture();
    const before = [...state.rng];
    withEffects([{ key: 'friendship', n: 30 }], () => {
      let sum = 0;
      for (let i = 0; i < 2000; i++) {
        const n = bendSmall(state, 'friendship', 1, i, 3);
        expect([1, 2]).toContain(n);
        expect(bendSmall(state, 'friendship', 1, i, 3)).toBe(n);
        sum += n;
      }
      expect(sum).toBeGreaterThan(2500);
      expect(sum).toBeLessThan(2700);
    });
    expect([...state.rng]).toEqual(before);
  });

  it('draw where they say: at a host, a kind of place, by water, under a grown tree, at one spot', () => {
    const { state } = villageFixture();
    decor(state, 'bench', 98.5, 40.5);
    decor(state, 'bench', 50.5, 40.5);
    bumpPlaceInputs(state);
    const places = placeIndex(state).places;
    const wet = places.find((p) => p.source === 'seats' && p.parts.water > 0)!;
    const dry = places.find((p) => p.source === 'seats' && p.parts.water === 0)!;
    const well = places.find((p) => p.hosts?.includes('well'))!;
    const at = (e: TownEffect, p: (typeof places)[number]) => withEffects([e], () => placeEffect(state, p));
    expect(at({ key: 'draw', n: 4, where: { by: 'water' } }, wet)).toBe(4);
    expect(at({ key: 'draw', n: 4, where: { by: 'water' } }, dry)).toBe(0);
    expect(at({ key: 'draw', n: 5, where: { host: 'well' } }, well)).toBe(5);
    expect(at({ key: 'draw', n: 5, where: { host: 'well' } }, dry)).toBe(0);
    expect(at({ key: 'draw', n: -3, where: { kind: 'sit' } }, dry)).toBe(-3);
    expect(at({ key: 'draw', n: 6, where: { tile: dry.tiles[0]! } }, dry)).toBe(6);
    expect(at({ key: 'draw', n: 6, where: { tile: dry.tiles[0]! } }, wet)).toBe(0);
    // A sapling is not shade.
    const tree = { key: 'draw', n: 4, where: { by: 'tree' } } as const;
    state.map.tree[dry.tiles[0]!] = 8;
    expect(at(tree, dry)).toBe(0);
    state.map.tree[dry.tiles[0]!] = 8 + 3;
    expect(at(tree, dry)).toBe(4);
    // Everywhere and here add up, and the sum is held.
    const both: TownEffect[] = [
      { key: 'draw', n: 9 },
      { key: 'draw', n: 9, where: { kind: 'sit' } },
    ];
    expect(withEffects(both, () => placeEffect(state, dry))).toBe(EFFECTS.pointsMost);
  });

  it('a change of noise has the whole map listened to again; a change of anything else does not', () => {
    const { state } = villageFixture();
    state.hearth.dirtyChunks = [];
    effectsChanged(state, [{ key: 'mood', n: 1 }]);
    expect(state.hearth.dirtyChunks).toEqual([]);
    effectsChanged(state, [{ key: 'noise', n: -2 }]);
    expect(state.hearth.dirtyChunks).toHaveLength(CHUNKS);
    state.hearth.dirtyChunks = [];
    effectsChanged(state);
    expect(state.hearth.dirtyChunks).toHaveLength(CHUNKS);
  });
});
