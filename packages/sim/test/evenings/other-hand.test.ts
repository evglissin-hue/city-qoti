// The other hand (docs/spec/23-two-at-the-table.md, Solo is first class): who lends theirs when two are
// wanted and one seat is here.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import { alone, otherHand, otherSeat } from '../../src/systems/table/standIn';
import { hamletFixture } from '../fixtures/hamlet';

describe('the other hand', () => {
  it('is somebody grown up with the most hearts, the same all day, and not two days running', () => {
    const { state } = hamletFixture();
    const grown = state.residents.filter((r) => r.stage !== 'child');
    expect(grown.length).toBeGreaterThan(2);
    for (const r of state.residents) r.bond = 0;
    grown[1]!.bond = 4;
    grown[2]!.bond = 4;
    const days = Array.from({ length: 6 }, (_, i) => {
      state.tick = i * TICKS_PER_DAY;
      const morning = otherHand(state)!;
      state.tick += TICKS_PER_DAY / 2;
      expect(otherHand(state)!.id).toBe(morning.id);
      return morning.id;
    });
    for (let i = 1; i < days.length; i++) expect(days[i], `day ${i}`).not.toBe(days[i - 1]);
    // Three take it in turns, the two with hearts among them.
    expect(new Set(days).size).toBeLessThanOrEqual(3);
    expect(days.filter((id) => id === grown[1]!.id || id === grown[2]!.id).length).toBeGreaterThanOrEqual(4);
  });

  it('is wanted when a seat is alone, and nobody stands in for a partner who is here', () => {
    const { state } = hamletFixture();
    state.time.connected = [0, 1];
    expect(alone(state)).toBe(state.seats.length < 2);
    state.time.connected = [0];
    expect(alone(state)).toBe(true);
    if (state.seats.length > 1) expect(otherSeat(state, 0)).toBe(1);
    state.seats = state.seats.slice(0, 1);
    expect(otherSeat(state, 0)).toBeNull();
  });

  it('is nobody in a valley with nobody grown up in it', () => {
    const { state } = hamletFixture();
    state.residents = [];
    expect(otherHand(state)).toBeNull();
  });
});
