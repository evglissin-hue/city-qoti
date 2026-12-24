// What a place remembers of a thing that took two (docs/spec/23-two-at-the-table.md, 2 and 8): somewhere to sit
// near the spot keeps it with the rest of what happened there, and says who was in it.
import { duets, memoryKindById } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { PlaceMemory, WorldState } from '../../src/contracts';
import { remember } from '../../src/systems/keepsakes/api';
import { recheckPlaces } from '../../src/systems/places/index';
import { createTickCtx } from '../../src/turn';
import { begun, framedVillage, look, playOn, puller } from './kit';

/** A bench three tiles from a spot, and the town knowing it for somewhere to sit. */
function benchBy(s: WorldState, tile: number): void {
  const x = (tile % MAP_SIZE) + 3;
  const z = Math.floor(tile / MAP_SIZE) + 3;
  s.decor.push({
    id: s.nextId++,
    def: 'bench',
    fx: x * TILE_FP + TILE_FP / 2,
    fz: z * TILE_FP + TILE_FP / 2,
    rot: 0,
    builtBy: 0,
  });
  recheckPlaces(s);
}

const kept = (s: WorldState): PlaceMemory[] => s.places.flatMap((p) => p.memories ?? []);

/** The frame raised beside a bench, by whoever is there to do it. */
function raised(names: readonly string[]): WorldState {
  const s = framedVillage(names);
  look(s);
  benchBy(s, s.duets.ready[0]![2]);
  begun(s, 'frame');
  playOn(
    s,
    names.map((_, i) => puller(i as 0 | 1, 100)),
  );
  return s;
}

describe('the bench beside it', () => {
  it('remembers the frame, and both of them', () => {
    const s = raised(['Ada', 'Bo']);
    expect(kept(s).map((m) => m.kind)).toEqual(['duet-frame']);
    const [memory] = kept(s);
    expect(memory!.text).toMatch(/Ada/);
    expect(memory!.text).toMatch(/Bo/);
    expect(memory!.day).toBe(s.duets.done[0]!.day);
    expect(memory!.who).toEqual([]);
  });

  it('remembers who lent a founder alone the other hand, and that they were in it', () => {
    const s = raised(['Ada']);
    const { helper } = s.duets.done[0]!;
    const who = s.residents.find((r) => `${r.given} ${r.family}` === helper)!;
    const [memory] = kept(s);
    expect(memory!.who).toEqual([who.id]);
    expect(memory!.text).toContain(who.given);
  });

  it('has a sentence for each of the five, with nothing left to fill in', () => {
    const s = framedVillage();
    look(s);
    const tile = s.duets.ready[0]![2];
    benchBy(s, tile);
    const words = { who: 'Ada', other: 'Bo', thing: 'the village sign', n: 8 };
    for (const { id } of duets) {
      expect(memoryKindById.has(`duet-${id}`), id).toBe(true);
      expect(remember(s, createTickCtx(s), tile, `duet-${id}`, [], words), id).toBe(true);
    }
    expect(kept(s)).toHaveLength(duets.length);
    for (const m of kept(s)) {
      expect(m.text).not.toMatch(/[{}]/);
      expect(m.text).toMatch(/Ada/);
    }
  });

  it('is no part of it: with nowhere to sit near, there is still the plate and the page', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 100), puller(1, 100)]);
    expect(s.duets.done[0]!.plaque).toBeDefined();
    expect(s.chronicle.some((e) => e.kind === 'duet-frame')).toBe(true);
  });
});
