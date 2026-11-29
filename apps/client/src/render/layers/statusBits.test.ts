// P4C: the Status overlay shows every bit; with no overlay out the signs (render/signs.ts) decide.
import { BuildingStatus } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { shownStatusBits } from './overlays';

describe('shownStatusBits', () => {
  it('shows every bit with the Status overlay out', () => {
    const bits = BuildingStatus.noRoad | BuildingStatus.paused | BuildingStatus.waitingMaterials;
    expect(shownStatusBits('status', bits)).toBe(bits);
  });

  it('shows none with no overlay out, or another one (the signs are a separate layer of the rule)', () => {
    const bits = BuildingStatus.noRoad | BuildingStatus.noWorkers;
    expect(shownStatusBits(null, bits)).toBe(0);
    expect(shownStatusBits('resources', bits)).toBe(0);
  });
});
