// A headless Town played through its trial, every system running (docs/build/i4-wave-notes.md,
// Rulings 10 to 12). The Village fixture claims the Town on the last day of spring (the claim is
// scripted: the fixture's sixty folk do not meet the goals, which the Charter's own tests count),
// and the sim plays on: the raid is booked on Summer day 1 for dusk on day 5, telegraphed, met by
// what the town built, and the trial is judged from the raid's record within the hour it is over.
//
// The town that passes stands a watchtower beside each of its three richest doors: a tower's crew
// keeps its post through the night, so a raider who reaches the door finds it kept (the Watch that
// only stands at a door walks out to meet the gang and is run past). The town that fails has no
// Watch, no walls and no lanterns.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { SimEvent, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import { buildingEra } from '../../src/systems/era/api';
import { raidTargets } from '../../src/systems/raids/run';
import { frontOf, raidStartTick } from '../../src/systems/threats/api';
import { TRIAL_RAID_DAY, TRIAL_RAIDERS } from '../../src/systems/threats/trial';
import { MUSTER_HOURS, musterHall, musterTile } from '../../src/systems/trials/muster';
import { applyTurn, createTickCtx } from '../../src/turn';
import { openTown, sealedVillage } from '../charter/town';
import { placeFree, tickAt } from '../fixtures/seasonsPlace';
import type { ThreatFixture } from '../fixtures/threat';
import { rejection, run } from '../helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';

const S = 192;

/** Plays to `tick`, gathering every event on the way. */
function playTo(state: WorldState, tick: number, events: SimEvent[] = []): SimEvent[] {
  const ctx = createTickCtx(state);
  while (state.tick < tick) applyTurn(state, { t: state.lastTurn + 1, cmds: [] }, ctx);
  events.push(...ctx.events);
  return events;
}

/** The Village on Spring day 6 of year 2, sealed; the Town claimed at 10:00 (the trial is the summer's). */
function claimedTown(prepare?: (f: ThreatFixture) => void): { state: WorldState; events: SimEvent[] } {
  const f = sealedVillage(0, 6, 10);
  const state = f.state;
  // Everyone knows everyone: the Watch finds its volunteers.
  for (const r of state.residents) r.bond = 5;
  prepare?.(f);
  openTown(state);
  state.charter.ready = true;
  const ctx = run(state, { t: 'charter.claim' });
  expect(rejection(ctx)).toBeUndefined();
  return { state, events: [...ctx.events] };
}

/** A watchtower beside each of the three doors the gang will go for, and a Watch of ten to crew them. */
function towersAtDoors({ state }: ThreatFixture): void {
  expect(rejection(run(state, { t: 'watch.setTarget', size: 10 }))).toBeUndefined();
  placeFree(state, 'watchtower', 40, 51, 2);
  placeFree(state, 'watchtower', 85, 71, 2);
  placeFree(state, 'watchtower', 70, 48, 0);
}

/** No Watch House, no tower, no palisade, no lanterns: nothing between the gang and the stores. */
function undefended(f: ThreatFixture): void {
  const state = f.state;
  expect(
    rejection(run(state, { t: 'build.remove', ids: [f.watchHouse, f.watchtower, f.gate, ...f.palisade] })),
  ).toBeUndefined();
  state.decor = state.decor.filter((d) => !f.lanterns.includes(d.id));
  state.watch.members = [];
  state.watch.target = 0;
  state.watch.posture = [];
}

/** The day of the raid as a player spends it: the Watch posted at the doors, the bell and the lanterns at dusk. */
function raidDay(state: WorldState, events: SimEvent[]): void {
  playTo(state, tickAt(1, 1, TRIAL_RAID_DAY, 10), events);
  const guards = raidTargets(state).map((b) => {
    const t = frontOf(b);
    return [t % S, Math.floor(t / S)] as [number, number];
  });
  run(state, { t: 'watch.setPosture', guards });
  playTo(state, tickAt(1, 1, TRIAL_RAID_DAY, 18) + 5, events);
  run(state, { t: 'watch.ringBell' });
  run(state, { t: 'watch.lightLanterns' });
}

const count = (events: SimEvent[], e: SimEvent['e']): number => events.filter((x) => x.e === e).length;

describe('a headless Town meets its trial', () => {
  it(
    'claims, is raided at dusk on day 5 of the next season, repels it, is sealed and enters the Age of Steam once',
    { timeout: 240_000 },
    () => {
      const { state, events } = claimedTown(towersAtDoors);
      const money = moneySnapshot(state);
      expect(state.trial).toMatchObject({ kind: 'raid', season: 1, year: 1, status: 'upcoming' });
      // Summer day 1: the trial runs and its raid holds the season's slot.
      playTo(state, tickAt(1, 1, 1, 2), events);
      expect(state.trial!.status).toBe('running');
      const raid = { ...state.threats.scheduled! };
      expect(raid).toMatchObject({
        season: 1,
        year: 1,
        day: TRIAL_RAID_DAY,
        band: 'medium',
        strength: TRIAL_RAIDERS,
      });
      // Telegraphed like any raid: the signs are out days before, never hidden on the eve.
      expect(raid.telegraphTick).toBeLessThanOrEqual(raidStartTick(raid) - 2 * TICKS_PER_DAY);
      playTo(state, raid.telegraphTick + 1, events);
      expect(state.threats.scheduled!.signs.length).toBeGreaterThan(0);
      // No second raid is booked beside it.
      playTo(state, tickAt(1, 1, 4, 2), events);
      expect(state.threats.scheduled).toMatchObject({ day: TRIAL_RAID_DAY });
      expect(state.threats.history).toHaveLength(0);

      raidDay(state, events);
      expect(state.raid).not.toBeNull();
      expect(state.raid!.startTick).toBe(raidStartTick(raid));
      // The gang takes most of the night; the seal comes within the hour it has gone.
      playTo(state, tickAt(1, 1, 6, 7), events);
      expect(state.raid).toBeNull();
      expect(state.threats.history).toHaveLength(1);
      expect(state.threats.history[0]).toMatchObject({ tick: raidStartTick(raid), repelled: true });
      expect(state.trial).toMatchObject({ status: 'passed', charter: 'town' });
      expect(state.charter.sealed).toEqual(['village', 'town']);
      const sealedDay = (tickAt(1, 1, 6, 0) + 6 * 200) / TICKS_PER_DAY;
      expect(state.era).toEqual({ now: 'steam', since: sealedDay });
      expect(dayIndex(state.tick)).toBe(sealedDay);
      expect(count(events, 'era.changed')).toBe(1);
      expect(state.chronicle.filter((c) => c.kind === 'era-began')).toHaveLength(1);
      expect(state.chronicle.filter((c) => c.kind === 'trial-passed')).toHaveLength(1);
      expectMoneyInvariant(money, state);

      // The next site is of the era; everything standing keeps the Old Age.
      const before = state.buildings.map((b) => b.id);
      expect(state.buildings.every((b) => buildingEra(b) === 'old')).toBe(true);
      expect(rejection(run(state, { t: 'build.place', def: 'well', x: 88, z: 51, rot: 0 }))).toBeUndefined();
      const site = state.buildings.find((b) => !before.includes(b.id))!;
      expect(buildingEra(site)).toBe('steam');

      // It stays sealed: the autumn brings no trial, no second turn of the era, and its own raids.
      playTo(state, tickAt(1, 2, 2, 2), events);
      expect(state.trial!.status).toBe('passed');
      expect(count(events, 'era.changed')).toBe(1);
      expect(state.era.since).toBe(sealedDay);
      expect(
        state.buildings.filter((b) => before.includes(b.id)).every((b) => buildingEra(b) === 'old'),
      ).toBe(true);
    },
  );

  it(
    'with no Watch and no walls the trial fails, takes only what the gang carried off, and returns next season',
    { timeout: 240_000 },
    () => {
      const { state, events } = claimedTown(undefended);
      const unlocked = [...state.hearth.unlocked];
      const money = moneySnapshot(state);
      raidDay(state, events);
      playTo(state, tickAt(1, 1, 6, 7), events);
      const rec = state.threats.history[0]!;
      expect(rec.repelled).toBe(false);
      expect(rec.stolen).toBeGreaterThan(0);
      expect(state.trial).toMatchObject({ status: 'failed', charter: 'town', season: 1 });
      // Nothing else is lost: the rank, what it opened, the money, the era.
      expect(state.charter.rank).toBe('town');
      expect(state.charter.sealed).toEqual(['village']);
      expect(state.hearth.unlocked).toEqual(expect.arrayContaining(unlocked));
      expect(state.era).toEqual({ now: 'old', since: 0 });
      expect(count(events, 'era.changed')).toBe(0);
      expectMoneyInvariant(money, state);
      // Autumn day 1: it is set again and the gang is booked for day 5.
      playTo(state, tickAt(1, 2, 1, 2), events);
      expect(state.trial).toMatchObject({ status: 'upcoming', season: 2, year: 1 });
      expect(state.threats.scheduled).toMatchObject({
        season: 2,
        day: TRIAL_RAID_DAY,
        strength: TRIAL_RAIDERS,
      });
      playTo(state, tickAt(1, 2, 2, 2), events);
      expect(state.trial!.status).toBe('running');
    },
  );

  it(
    'on the Peaceful dial the Watch musters at the Town Hall at dusk on day 5 and the Charter is sealed',
    { timeout: 240_000 },
    () => {
      const { state, events } = claimedTown((f) => {
        f.state.settings.threat = 'peaceful';
      });
      playTo(state, tickAt(1, 1, TRIAL_RAID_DAY, 2), events);
      expect(state.threats.scheduled).toBeNull();
      expect(Object.fromEntries(state.trial!.measured)).toMatchObject({ muster: 1 });
      // An hour into the muster the Watch is on its way to its row, or standing in it.
      playTo(state, tickAt(1, 1, TRIAL_RAID_DAY, MUSTER_HOURS[0] + 1), events);
      const hall = musterHall(state)!;
      expect(state.watch.members.length).toBeGreaterThan(0);
      state.watch.members.forEach((id, k) => {
        const r = state.residents.find((x) => x.id === id)!;
        expect(r.activity).toEqual({ kind: 'leisure', tile: musterTile(state, hall, k) });
      });
      expect(state.raid).toBeNull();
      // They go home after it.
      playTo(state, tickAt(1, 1, TRIAL_RAID_DAY, MUSTER_HOURS[1] + 1), events);
      const first = state.residents.find((x) => x.id === state.watch.members[0])!;
      expect(first.activity).not.toEqual({ kind: 'leisure', tile: musterTile(state, hall, 0) });
      playTo(state, tickAt(1, 1, 6, 1), events);
      expect(state.threats.history).toHaveLength(0);
      expect(state.trial!.status).toBe('passed');
      expect(state.charter.sealed).toEqual(['village', 'town']);
      expect(state.era.now).toBe('steam');
      expect(count(events, 'era.changed')).toBe(1);
    },
  );
});

describe('a year with a sealed Town', () => {
  it('hashes the same twice, and the same for a seat that joined at the seal', { timeout: 600_000 }, () => {
    const { state } = claimedTown(towersAtDoors);
    const events: SimEvent[] = [];
    raidDay(state, events);
    playTo(state, tickAt(1, 1, 6, 7), events);
    expect(state.era.now).toBe('steam');
    const snapshot = serialize(state);
    const a = deserialize(snapshot);
    const b = deserialize(snapshot);
    expect(hashState(a)).toBe(hashState(state));
    // Season by season for a year: the first seat, a second run of it, and the one that joined.
    for (let season = 1; season <= 4; season++) {
      const to = state.tick + 6 * TICKS_PER_DAY;
      playTo(state, to);
      playTo(a, to);
      playTo(b, to);
      expect(hashState(a), `season ${season}`).toBe(hashState(state));
      expect(hashState(b), `season ${season}`).toBe(hashState(a));
    }
    expect(state.era.now).toBe('steam');
    expect(state.trial!.status).toBe('passed');
    expect(state.charter.sealed).toEqual(['village', 'town']);
  });
});
