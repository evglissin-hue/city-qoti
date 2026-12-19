// P12A and P12D together: the door a raid turn-out keeps is on the raid's own held list from the
// moment the raid starts, its store is no target, and the raid's card names it.
import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../../src/contracts';
import { raidTargets } from '../../src/systems/raids/run';
import { judgeHeld } from '../../src/systems/raids/held';
import { keptDoor, richestStore } from '../../src/systems/projects/turnout';
import { rejection, run } from '../helpers';
import { raidTown, runTo } from '../projects/forecasts';

describe('a kept door on a raid night', () => {
  it('holds from the raid start: on the held list, off the targets, on the card', () => {
    const { state, raidDay } = raidTown();
    const store = richestStore(state)!;
    expect(rejection(run(state, { t: 'turnOut.call', kind: 'raid' }, 0))).toBeUndefined();
    runTo(state, raidDay, 17, 59);
    expect(state.raid).toBeNull();
    expect(keptDoor(state)).toBeNull();
    const hands = [...state.projects.turnOut.active!.volunteers].sort((a, b) => a - b);
    expect(hands.length).toBeGreaterThan(0);
    const events: SimEvent[] = [];
    runTo(state, raidDay, 18, 0, events);
    const started = events.find((e) => e.e === 'raid.started');
    expect(started && started.e === 'raid.started' && started.r.held).toEqual([
      expect.objectContaining({ id: `door:${store.id}`, folk: hands.length }),
    ]);
    // What the raid judged is what the turn-out offers, and the store behind the door is spared.
    const door = judgeHeld(state).find((h) => h.id === `door:${store.id}`)!;
    expect(door.folk).toEqual(hands);
    expect(raidTargets(state, [door]).map((b) => b.id)).not.toContain(store.id);
    const ended = events.find((e) => e.e === 'raid.ended');
    if (ended && ended.e === 'raid.ended')
      expect(ended.r.held?.map((h) => h.id)).toEqual([`door:${store.id}`]);
    else expect(state.raid!.held!.map((h) => h.id)).toEqual([`door:${store.id}`]);
  });
});
