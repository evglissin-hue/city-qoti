// A petition nobody settled, in a real grown village: it comes back the next season about the very same
// tree on the very same street, brought by the same two, until one of them or the tree is gone.
import { petitions } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { removeById } from '../../src/state/entities';
import { passTo } from './kit';
import { grownTown } from './seasons';

/** The village with one petition left to hear, on the first morning of a season. */
function onlyThis(id: string): { state: WorldState; first: number } {
  const state = grownTown('village', true);
  state.meeting.heard = petitions.map((p) => p.id).filter((p) => p !== id);
  const first = Math.ceil((state.tick / 4800 + 1) / DAYS_PER_SEASON) * DAYS_PER_SEASON;
  passTo(state, first, 7);
  return { state, first };
}

describe('the old tree, put off', () => {
  it('is the same tree when it comes round again, from the same two people', () => {
    const { state, first } = onlyThis('oak-or-lane');
    const was = JSON.parse(JSON.stringify(state.meeting.now!)) as NonNullable<WorldState['meeting']['now']>;
    expect(was.tile).toBeDefined();
    passTo(state, first + DAYS_PER_SEASON, 7);
    const now = state.meeting.now!;
    expect(now.tile).toBe(was.tile);
    expect(now.words).toEqual(was.words);
    expect(now.sides.map((s) => s.by)).toEqual(was.sides.map((s) => s.by));
    // Counted on from wherever it stood, from the day it first went up.
    expect(now.again).toEqual({ times: (was.again?.times ?? 0) + 1, since: was.again?.since ?? was.posted });
  });

  it('is another tree when somebody has had that one down since, and the count goes on', () => {
    const { state, first } = onlyThis('oak-or-lane');
    const tile = state.meeting.now!.tile!;
    const times = state.meeting.now!.again?.times ?? 0;
    passTo(state, first + DAYS_PER_SEASON - 1, 12);
    expect(state.meeting.back?.tile).toBe(tile);
    state.map.tree[tile] = 0;
    passTo(state, first + DAYS_PER_SEASON, 7);
    const now = state.meeting.now;
    // Some towns have only the one tree in the way.
    if (now) {
      expect(now.tile).not.toBe(tile);
      expect(now.again?.times).toBe(times + 1);
    } else expect(state.meeting.back?.petition).toBe('oak-or-lane');
  });

  it('is brought by somebody else when one of the two has moved away', () => {
    const { state, first } = onlyThis('oak-or-lane');
    const gone = state.meeting.now!.sides[0].by;
    const times = state.meeting.now!.again?.times ?? 0;
    passTo(state, first + DAYS_PER_SEASON - 1, 12);
    removeById(state.residents, gone);
    passTo(state, first + DAYS_PER_SEASON, 7);
    const now = state.meeting.now!;
    expect(now.sides.map((s) => s.by)).not.toContain(gone);
    expect(now.again?.times).toBe(times + 1);
  });
});
