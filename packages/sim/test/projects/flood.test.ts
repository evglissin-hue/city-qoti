// P12D: a turn-out against a flood (docs/build/cycle-p12-one-valley.md, Turn-out days). Two hands
// sandbag one floodplain building over the full day, the richest store first; the flood spares what
// they sandbagged and nothing else; a call at 12:30 on the eve spares in proportion; the workplaces
// that lose the day are the ones the preview named; the edition tells it.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import type { EntityId, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { planVolunteers } from '../../src/systems/projects/api';
import { floodRanking, turnOutView, TURN_OUT_ASK, TURN_OUT_PAIR } from '../../src/systems/projects/turnout';
import { turnOutHand } from '../../src/systems/projects/override';
import { scheduleOverride } from '../../src/systems/residents/overrides';
import { eveningView } from '../../src/view/evening';
import { rejection, run } from '../helpers';
import { fairMood, floodTown, runTo } from './forecasts';

const CALL = { t: 'turnOut.call', kind: 'flood' } as const;

/** Workplaces the volunteers come from, [building, hands], by building id. */
function workplacesOf(state: WorldState, ids: readonly EntityId[]): [EntityId, number][] {
  const n = new Map<EntityId, number>();
  for (const id of ids) {
    const r = findById(state.residents, id)!;
    if (r.jobId) n.set(r.jobId, (n.get(r.jobId) ?? 0) + 1);
  }
  return [...n].sort((a, b) => a[0] - b[0]);
}

describe('a turn-out against a flood', () => {
  it('previews who would come, who loses the day and what would be spared, before the call', () => {
    const { state, plain } = floodTown();
    const offer = turnOutView(state).offers.find((o) => o.kind === 'flood')!;
    expect(offer).toBeDefined();
    expect(offer.blocked).toBeUndefined();
    expect(offer.volunteers.length).toBe(TURN_OUT_ASK);
    expect(offer.hours).toBe(7);
    // Eight hands over the full day: four buildings, the four stores.
    const stores = plain.slice(0, 4).map((b) => b.id);
    expect(offer.buildings).toEqual([...stores].sort((a, b) => a - b));
    expect(offer.left).toBe(plain.length - 4);
    expect(offer.losing).toEqual(workplacesOf(state, offer.volunteers));
  });

  it('8 hands spare the four richest floodplain buildings and no others', { tags: ['long'] }, () => {
    const { state, plain, eve, troubleDay } = floodTown();
    expect(rejection(run(state, CALL, 1))).toBeUndefined();
    const t = state.projects.turnOut.active!;
    expect(t).toMatchObject({
      kind: 'flood',
      calledBy: 1,
      day: eve,
      troubleDay,
      volunteers: [],
      buildings: [],
    });
    // Called: a second call is refused, and the view offers nothing more.
    expect(rejection(run(state, CALL, 0))).toBe('ALREADY_SET');
    expect(turnOutView(state).offers).toEqual([]);

    // The preview the last hour before the hands come names the workplaces that lose the day.
    runTo(state, eve, 8, 50);
    fairMood(state);
    const preview = planVolunteers(state, { name: 'x', goods: [], volunteers: TURN_OUT_ASK }, eve);
    runTo(state, eve, 9);
    expect(t.volunteers.length).toBe(TURN_OUT_ASK);
    expect(t.volunteers).toEqual(preview.ids);
    expect(workplacesOf(state, t.volunteers)).toEqual(preview.losing);

    // The work accrues through the day: at noon, one building done (8 hands x 3 hours / 14).
    runTo(state, eve, 12);
    expect(t.buildings.length).toBe(1);
    // The hands stand at the spots, not at work.
    const r = findById(state.residents, t.volunteers[0]!)!;
    expect(turnOutHand(state, r, 12)).toMatchObject({ kind: 'leisure' });
    expect(scheduleOverride(state, r, 12)).toEqual(turnOutHand(state, r, 12));
    runTo(state, eve, 16);
    const spared = plain
      .slice(0, 4)
      .map((b) => b.id)
      .sort((a, b) => a - b);
    expect(t.buildings).toEqual(spared);
    expect(t.buildings.length).toBe((TURN_OUT_ASK / TURN_OUT_PAIR) | 0);
    // The hands go home at four.
    expect(turnOutHand(state, r, 16)).toBeNull();

    // The eve's edition says what they did.
    runTo(state, eve, 21, 30);
    expect(eveningView(state)!.lines.some((l) => l.text.includes('sandbags along the bank'))).toBe(true);

    // The water comes: the sandbagged four stay dry and keep their cloth; the rest stand in it.
    const cloth = content.goodIndex.get('cloth')!;
    const before = plain.map((b) => b.rt!.store[cloth]!);
    runTo(state, troubleDay, 1);
    plain.forEach((b, i) => {
      const dry = spared.includes(b.id);
      expect(!!b.rt!.flooded, `${b.def} ${b.id}`).toBe(!dry);
      if (dry) expect(b.rt!.store[cloth]).toBe(before[i]);
    });
    // The trouble's evening edition tells it.
    runTo(state, troubleDay, 21, 30);
    const line = eveningView(state)!.lines.find((l) => l.text.includes('sandbags.'));
    expect(line?.text).toMatch(/^Eight hands and forty sandbags\. .+ stayed dry; .+ did not\.$/);
    expect(line?.seats).toEqual([1]);
    // Cleared the morning after; the season's call is spent.
    runTo(state, troubleDay + 1, 7);
    expect(state.projects.turnOut.active).toBeNull();
    expect(state.projects.turnOut.lastSeason).toBeGreaterThanOrEqual(0);
  });

  it(
    'called at 12:30 on the eve, the hands get the hours left and spare in proportion',
    { tags: ['long'] },
    () => {
      const { state, plain, eve, troubleDay } = floodTown();
      runTo(state, eve, 12, 30);
      fairMood(state);
      const offer = turnOutView(state).offers.find((o) => o.kind === 'flood')!;
      expect(offer.hours).toBe(3);
      // 8 hands x 3.5 hours / 14 hand-hours a building: two.
      expect(offer.buildings.length).toBe(2);
      expect(rejection(run(state, CALL, 0))).toBeUndefined();
      const t = state.projects.turnOut.active!;
      // They come at once, the ones the preview named.
      expect(t.volunteers).toEqual(offer.volunteers);
      expect(workplacesOf(state, t.volunteers)).toEqual(offer.losing);
      runTo(state, eve, 16);
      expect(t.buildings).toEqual(offer.buildings);
      expect(t.buildings).toEqual(
        plain
          .slice(0, 2)
          .map((b) => b.id)
          .sort((a, b) => a - b),
      );
      runTo(state, troubleDay, 1);
      for (const b of plain) expect(!!b.rt!.flooded).toBe(!t.buildings.includes(b.id));
    },
  );

  it('ranks the stores first, the richest first, then the rest by value, ties by id', () => {
    const { state, plain } = floodTown();
    expect(floodRanking(state).map((b) => b.id)).toEqual(plain.map((b) => b.id));
  });

  it('works the hours in ticks: called a full day ahead, nothing is done before nine', () => {
    const { state, eve } = floodTown();
    run(state, CALL, 0);
    runTo(state, eve, 8);
    expect(state.projects.turnOut.active!.buildings).toEqual([]);
    expect(state.projects.turnOut.active!.volunteers).toEqual([]);
  });
});
