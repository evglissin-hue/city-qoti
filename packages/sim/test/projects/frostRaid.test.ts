// A turn-out against an early frost (straw over the ripest wheat; the frost passes the covered
// tiles by) and against a raid (the hands keep the richest store's door from dusk, as a held spot).
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { createTickCtx } from '../../src/turn';
import { frostFields, HARVEST_MIN } from '../../src/systems/production/fields';
import { turnOutHand } from '../../src/systems/projects/override';
import {
  doorTiles,
  keptDoor,
  richestStore,
  turnOutView,
  TURN_OUT_ASK,
  TURN_OUT_STRAW,
} from '../../src/systems/projects/turnout';
import { frontOf, richestStores } from '../../src/systems/threats/api';
import { eveningView } from '../../src/view/evening';
import { rejection, run } from '../helpers';
import { fairMood, frostTown, raidTown, runTo } from './forecasts';

/** The frost's rule for an uncovered tile (fields.ts). */
function frosted(c: number): number {
  return c >= HARVEST_MIN ? HARVEST_MIN + ((c - HARVEST_MIN) >> 1) : Math.max(1, c >> 1);
}

describe('a turn-out against an early frost', () => {
  it('covers TURN_OUT_STRAW tiles a hand over the full day, ripest first', { tags: ['long'] }, () => {
    // 120 tiles of wheat at ripeness 1 to 120: eight hands cover the 96 ripest.
    const crops = Array.from({ length: 120 }, (_, i) => i + 1);
    const { state, tiles, eve } = frostTown(crops);
    const offer = turnOutView(state).offers.find((o) => o.kind === 'frost')!;
    expect(offer.blocked).toBeUndefined();
    expect(offer.tiles).toBe(TURN_OUT_ASK * TURN_OUT_STRAW);
    expect(offer.left).toBeGreaterThanOrEqual(120 - 96);
    expect(rejection(run(state, { t: 'turnOut.call', kind: 'frost' }, 0))).toBeUndefined();
    runTo(state, eve, 8, 50);
    fairMood(state);
    runTo(state, eve, 16);
    const t = state.projects.turnOut.active!;
    expect(t.volunteers.length).toBe(TURN_OUT_ASK);
    expect(t.tiles.length).toBe(96);
    // The ripest 96 of ours (the town's own fields are greener, if it has any standing).
    for (const tile of tiles.slice(120 - 96)) expect(t.tiles).toContain(tile);
    for (const tile of tiles.slice(0, 120 - 96)) expect(t.tiles).not.toContain(tile);
    runTo(state, eve, 21, 30);
    expect(eveningView(state)!.lines.some((l) => l.text.includes('spread straw over ninety-six'))).toBe(true);
  });

  it('the covered tiles keep their crop, the rest are halved as before', () => {
    const { state, tiles } = frostTown([200, 150, 90, 40, 10]);
    state.projects.turnOut.active = {
      kind: 'frost',
      calledBy: 0,
      calledTick: 0,
      day: 0,
      troubleDay: 1,
      volunteers: [1],
      buildings: [],
      tiles: [tiles[0]!, tiles[2]!],
    };
    const before = tiles.map((t) => state.map.crop[t]!);
    frostFields(state, createTickCtx(state));
    tiles.forEach((t, i) => {
      const covered = i === 0 || i === 2;
      expect(state.map.crop[t]).toBe(covered ? before[i] : frosted(before[i]!));
    });
  });

  it('with no turn-out, every standing tile takes the frost', () => {
    const { state, tiles } = frostTown([200, 150, 90]);
    const before = tiles.map((t) => state.map.crop[t]!);
    frostFields(state, createTickCtx(state));
    tiles.forEach((t, i) => expect(state.map.crop[t]).toBe(frosted(before[i]!)));
  });
});

function raidCall(state: WorldState, seat: 0 | 1 = 0) {
  return rejection(run(state, { t: 'turnOut.call', kind: 'raid' }, seat));
}

describe('a turn-out against a raid', () => {
  it('keeps the richest door the Watch has no guard point at, and the richest once every one is posted', () => {
    const { state } = raidTown();
    const offered = () => turnOutView(state).offers.find((o) => o.kind === 'raid')!.buildings[0];
    const [first, second, ...rest] = richestStores(state, 9);
    expect(second).toBeDefined();
    expect(offered()).toBe(first!.id);
    state.watch.posture = [frontOf(first!)];
    expect(offered()).toBe(second!.id);
    // A point set on the building itself is its door too.
    state.watch.posture = [first!.z * MAP_SIZE + first!.x];
    expect(offered()).toBe(second!.id);
    state.watch.posture = [first!, second!, ...rest].map(frontOf);
    expect(offered()).toBe(first!.id);
  });

  it(
    'keeps the richest store door on the raid evening, and nobody loses a working hour',
    { tags: ['long'] },
    () => {
      const { state, raidDay } = raidTown();
      const offer = turnOutView(state).offers.find((o) => o.kind === 'raid')!;
      const store = richestStore(state)!;
      expect(offer.blocked).toBeUndefined();
      expect(offer.losing).toEqual([]);
      expect(offer.buildings).toEqual([store.id]);
      expect(offer.day).toBe(raidDay);
      expect(raidCall(state, 1)).toBeUndefined();
      const t = state.projects.turnOut.active!;
      const coming = { ...state.threats.scheduled! };
      expect(t.day).toBe(raidDay);
      expect(t.troubleDay).toBe(raidDay);

      // Not the evening before.
      runTo(state, raidDay - 1, 19);
      expect(keptDoor(state)).toBeNull();
      // The hands are named at four on the day; the door is not kept till dusk.
      runTo(state, raidDay, 16);
      expect(t.volunteers.length).toBeGreaterThan(0);
      expect(t.buildings).toEqual([store.id]);
      for (const id of t.volunteers) expect(state.watch.members).not.toContain(id);
      runTo(state, raidDay, 17);
      expect(keptDoor(state)).toBeNull();
      // At dusk: the door, its tiles and the hands as folk.
      runTo(state, raidDay, 18);
      const held = keptDoor(state)!;
      expect(held.id).toBe(`door:${store.id}`);
      expect(held.tiles).toEqual(doorTiles(store));
      expect(held.tiles).toContain(frontOf(store));
      expect(held.folk).toEqual(t.volunteers);
      // The hands stand at the door from dusk for as long as the raid is still to come or under way,
      // and go home once it is over (in this small town the band is gone within the tick).
      const r = findById(state.residents, t.volunteers[0]!)!;
      expect(state.raid).toBeNull();
      expect(state.threats.scheduled).toBeNull();
      expect(turnOutHand(state, r, 18)).toBeNull();
      state.threats.scheduled = coming;
      expect(turnOutHand(state, r, 18)).toMatchObject({ kind: 'leisure' });
      state.threats.scheduled = null;
      // The evening edition tells it.
      runTo(state, raidDay, 21, 30);
      expect(eveningView(state)!.lines.some((l) => l.text.includes('all evening'))).toBe(true);
      // And the next evening it is no door at all.
      runTo(state, raidDay + 1, 18);
      expect(keptDoor(state)).toBeNull();
      expect(state.projects.turnOut.active).toBeNull();
    },
  );

  it('is never offered on Peaceful', () => {
    const { state } = raidTown();
    state.settings.threat = 'peaceful';
    expect(turnOutView(state).offers.some((o) => o.kind === 'raid')).toBe(false);
    expect(raidCall(state)).toBe('NOT_FOUND');
  });

  it('is not offered before the signs are out', () => {
    const { state } = raidTown();
    state.threats.scheduled!.signs = [];
    expect(raidCall(state)).toBe('NOT_FOUND');
  });

  it('with no store worth keeping, there is nothing to spare', () => {
    const { state } = raidTown();
    for (const b of state.buildings) {
      b.rt?.store.fill(0);
      b.rt?.output.fill(0);
    }
    expect(raidCall(state)).toBe('NOTHING_TO_SPARE');
  });
});
