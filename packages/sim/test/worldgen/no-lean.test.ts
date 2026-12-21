import { describe, expect, it } from 'vitest';
import pinned from './nolean.snapshot.json';
import { pin, PINNED_SEEDS } from './pinned';

// The lean must never move a valley that has none. The snapshot was taken with worldgen as it
// stood on main before P12H; regenerate it only if the no-lean generator is meant to change. The
// district layer's hash (all zeros at founding) was added when save version 14 appended the layer.
describe('P12H: a valley with no lean', () => {
  for (const seed of PINNED_SEEDS) {
    it(`generates "${seed}" exactly as before the lean`, () => {
      expect(pin(seed)).toEqual((pinned as Record<string, unknown>)[seed]);
    });
  }
});
