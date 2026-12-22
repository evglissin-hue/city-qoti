// The Age of Steam's innovations and works (docs/build/i4-wave-notes.md, Rulings 23 to 25): the
// Steam Engine comes once the Brickworks has fired 20 brick since the era turned, never in the Old
// Age; the Glassworks stands only on the river's edge once its innovation holds and a Brickworks
// stands, and makes glass from firewood; the Printing Press opens with its own innovation.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { canPlaceBuilding } from '../../src/rules/building';
import { hasInnovation } from '../../src/state/village';
import { updateInnovations } from '../../src/systems/innovations';
import { meetsRequires } from '../../src/systems/innovations/api';
import { shortages } from '../../src/systems/residents/jobs';
import { printingPressStands } from '../../src/systems/steam/api';
import { createTickCtx } from '../../src/turn';
import { reader } from '../helpers';
import { standardWorld } from '../hearth/helpers';
import { raise } from './fixture';

const BRICK = content.goodIndex.get('brick')!;

/** At `hour`, at the innovations' minute, on day `day`. */
function at(state: WorldState, day: number, hour: number): void {
  state.tick = day * TICKS_PER_DAY + ((hour - START_HOUR + 24) % 24) * TICKS_PER_HOUR + 170;
}

function pass(state: WorldState): void {
  updateInnovations(state, createTickCtx(state));
}

const row = (s: WorldState, id: string) => s.innovations.find((i) => i.id === id)!;

/** A Town with a working Brickworks that fired `brick` today. */
function town(era: 'old' | 'steam'): { w: WorldState; fire: (n: number) => void } {
  const w = standardWorld();
  w.charter.rank = 'town';
  w.era = { now: era, since: 0 };
  const works = raise(w, 'brickworks', 60, 60);
  return { w, fire: (n) => (works.rt!.producedToday[BRICK] = n) };
}

describe('the Steam Engine', () => {
  it('waits in the Old Age, however much brick is fired', () => {
    const { w, fire } = town('old');
    for (let day = 1; day <= 6; day++) {
      fire(10);
      at(w, day, 23);
      pass(w);
    }
    expect(hasInnovation(w, 'steam-engine')).toBe(false);
    expect(row(w, 'steam-engine').counter).toBe(0);
  });

  it('comes once the Brickworks has fired 20 brick since the era turned, its bar filling on the way', () => {
    const { w, fire } = town('steam');
    fire(8);
    at(w, 1, 12);
    pass(w);
    // Counted at the day's last pass only.
    expect(row(w, 'steam-engine').counter).toBe(0);
    at(w, 1, 23);
    pass(w);
    expect(row(w, 'steam-engine').counter).toBe(8);
    expect(row(w, 'steam-engine').progress).toBe(40);
    fire(8);
    at(w, 2, 23);
    pass(w);
    expect(hasInnovation(w, 'steam-engine')).toBe(false);
    fire(4);
    at(w, 3, 23);
    pass(w);
    // The pass that brings the count to 20 finds the condition met.
    expect(hasInnovation(w, 'steam-engine')).toBe(true);
    expect(meetsRequires(w, content.buildingById.get('steam-mill')!.requires, 'steam-mill')).toBe(true);
  });

  it('keeps the Brickworks wanted until it is learned, however full the shelf', () => {
    const brickShort = (era: 'old' | 'steam', learned = false) => {
      const { w } = town(era);
      raise(w, 'storehouse', 50, 60).rt!.store[BRICK] = 60;
      if (learned) row(w, 'steam-engine').unlockedTick = w.tick;
      return shortages(w).goods.has('brick');
    };
    expect(brickShort('old')).toBe(false);
    expect(brickShort('steam')).toBe(true);
    expect(brickShort('steam', true)).toBe(false);
  });
});

describe('the Glassworks', () => {
  it('opens with its innovation and a Brickworks standing, on the river bank only, and makes glass from firewood', () => {
    const { w } = town('steam');
    const def = content.buildingById.get('glassworks')!;
    expect(meetsRequires(w, def.requires, 'glassworks')).toBe(false);
    at(w, 1, 9);
    pass(w);
    expect(hasInnovation(w, 'glassworks')).toBe(true);
    expect(meetsRequires(w, def.requires, 'glassworks')).toBe(true);
    // The flat world's river runs down x 100 and 101.
    expect(canPlaceBuilding(reader(w), def, 60, 40, 0).reason).toBe('NEEDS_RIVER');
    expect(canPlaceBuilding(reader(w), def, 97, 40, 0).ok).toBe(true);
    const method = def.methods![0]!;
    expect(method.inputs).toEqual([['firewood', 2]]);
    expect(method.outputs.map(([g]) => g)).toEqual(['glass']);
    // It makes no smoke in the sim (its chimney smokes on screen).
    expect(method.inputs.some(([g]) => g === 'coal')).toBe(false);
  });

  it('waits in the Old Age', () => {
    const { w } = town('old');
    at(w, 1, 9);
    pass(w);
    expect(hasInnovation(w, 'glassworks')).toBe(false);
  });
});

describe('the Printing Press', () => {
  it('opens with a library and a Sawmill standing, and once one stands the town has a paper', () => {
    const { w } = town('steam');
    const def = content.buildingById.get('printing-press')!;
    at(w, 1, 9);
    pass(w);
    expect(hasInnovation(w, 'printing-press')).toBe(false);
    raise(w, 'library', 40, 40);
    raise(w, 'sawmill', 98, 60);
    pass(w);
    expect(hasInnovation(w, 'printing-press')).toBe(true);
    expect(meetsRequires(w, def.requires, 'printing-press')).toBe(true);
    expect(def.methods ?? []).toEqual([]);
    expect(printingPressStands(w)).toBe(false);
    raise(w, 'printing-press', 50, 40);
    expect(printingPressStands(w)).toBe(true);
  });
});
