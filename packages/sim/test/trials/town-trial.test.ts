// The Town's trial (docs/build/i4-wave-notes.md, Rulings 10 to 12): set at the claim for the
// season after it, a bandit raid booked on day 1 of that season for dusk on day 5 as the season's
// one raid, judged from the raid's record the morning it is over. Repelled seals the Charter and
// turns the era; failed returns next season and takes nothing else. On the Peaceful dial a muster.
import { content, raidTrial } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/constants';
import type { RaidRecord, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { scheduleOverride } from '../../src/systems/residents/overrides';
import { raidStartTick } from '../../src/systems/threats/api';
import { threatDay, THRESHOLD, warningDays } from '../../src/systems/threats/pressure';
import { TRIAL_RAID_DAY, TRIAL_RAIDERS, trialRaidRecord } from '../../src/systems/threats/trial';
import { stepTrial, TRIAL_RENOWN, trials } from '../../src/systems/trials';
import { musterHall, MUSTER_HOURS, musterTile } from '../../src/systems/trials/muster';
import { createTickCtx, type SimCtx } from '../../src/turn';
import { trialView, threatView } from '../../src/view/seasons';
import { charterView } from '../../src/view/village';
import { claimTown, sealedVillage } from '../charter/town';
import { tickAt } from '../fixtures/seasonsPlace';

/** The trials pass (00:08) on a day of year 2. */
function trialsAt(state: WorldState, season: number, day: number): SimCtx {
  state.tick = tickAt(1, season, day, 0) + 8;
  const ctx = createTickCtx(state);
  stepTrial(state, ctx);
  return ctx;
}

/** The threat pass (00:40) on a day of year 2. */
function threatsAt(state: WorldState, season: number, day: number): SimCtx {
  state.tick = tickAt(1, season, day, 0) + 133;
  const ctx = createTickCtx(state);
  threatDay(state, ctx);
  return ctx;
}

/** A Town claimed on Spring day 2 of year 2: its trial is the summer's. */
function claimed(): WorldState {
  const { state } = sealedVillage();
  claimTown(state);
  return state;
}

/** The trial's season begun and its raid booked (Summer day 1). */
function booked(): WorldState {
  const state = claimed();
  trialsAt(state, 1, 1);
  threatsAt(state, 1, 1);
  return state;
}

/** The raid came at dusk on day 5 and is over: its record, as the raids system writes it. */
function raidOver(state: WorldState, repelled: boolean, stolen = repelled ? 0 : 12): RaidRecord {
  const r = state.threats.scheduled!;
  const rec: RaidRecord = {
    tick: raidStartTick(r),
    band: r.band,
    side: r.side,
    stolen,
    captured: 0,
    repelled,
  };
  state.threats.history.push(rec);
  state.threats.scheduled = null;
  state.threats.pressure = 0;
  return rec;
}

const letters = (ctx: SimCtx): string[] =>
  ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'letter' ? [e.text] : []));

describe('the trial is set at the claim', () => {
  it('for the season after it, with a County letter', () => {
    const { state } = sealedVillage();
    const ctx = claimTown(state);
    expect(state.trial).toMatchObject({
      kind: 'raid',
      charter: 'town',
      season: 1,
      year: 1,
      status: 'upcoming',
      measured: [],
    });
    expect(ctx.events.some((e) => e.e === 'trial.updated')).toBe(true);
    const text = letters(ctx).find((t) => t.includes("The Town's Trial"))!;
    expect(text).toContain('day 5 of next season');
    expect(text).toContain('bandit gang');
    expect(trialView(state)).toMatchObject({ kind: 'raid', name: "The Town's Trial", status: 'upcoming' });
  });

  it('claimed on the last evening of a season, it is still the very next season', () => {
    const { state } = sealedVillage(0, 6, 22);
    claimTown(state);
    expect(state.trial).toMatchObject({ season: 1, year: 1 });
    // And over the year's end.
    const late = sealedVillage(3, 4, 10).state;
    claimTown(late);
    expect(late.trial).toMatchObject({ season: 0, year: 2 });
  });

  it('the morning pass leaves a trial set at the claim alone', () => {
    const state = claimed();
    const ctx = trialsAt(state, 0, 3);
    expect(ctx.events).toHaveLength(0);
    expect(state.trial).toMatchObject({ season: 1, year: 1, status: 'upcoming' });
  });

  it('on the Peaceful dial the letter promises a muster', () => {
    const { state } = sealedVillage();
    state.settings.threat = 'peaceful';
    const text = letters(claimTown(state)).find((t) => t.includes("The Town's Trial"))!;
    expect(text).toContain('muster');
    expect(text).not.toContain('gang');
  });
});

describe("the trial raid is the season's one raid", () => {
  it('is booked on day 1 of the trial season for dusk on day 5: a Medium band of seven', () => {
    const state = claimed();
    // Nothing is booked before the season.
    threatsAt(state, 0, 5);
    expect(state.threats.scheduled).toBeNull();
    trialsAt(state, 1, 1);
    expect(state.trial!.status).toBe('running');
    const ctx = threatsAt(state, 1, 1);
    expect(state.threats.scheduled).toMatchObject({
      season: 1,
      year: 1,
      day: TRIAL_RAID_DAY,
      band: 'medium',
      strength: TRIAL_RAIDERS,
      signs: [],
    });
    expect(ctx.events.some((e) => e.e === 'threat.updated')).toBe(true);
  });

  it('is telegraphed as any raid: the signs come two days ahead, three with the watchtower', () => {
    const state = booked();
    const r = state.threats.scheduled!;
    expect(warningDays(state)).toBe(3);
    expect(r.telegraphTick).toBe(raidStartTick(r) - 3 * TICKS_PER_DAY);
    // Hidden until then, shown from then.
    expect(threatView(state).band).toBeNull();
    state.tick = r.telegraphTick;
    expect(threatView(state)).toMatchObject({ band: 'medium', side: r.side, daysLeft: 3 });
  });

  it('takes the slot even when the pressure is over the threshold, and no second raid is booked', () => {
    const state = claimed();
    state.threats.pressure = THRESHOLD * 2;
    trialsAt(state, 1, 1);
    threatsAt(state, 1, 1);
    expect(state.threats.scheduled).toMatchObject({ day: TRIAL_RAID_DAY, strength: TRIAL_RAIDERS });
    const first = state.threats.scheduled;
    threatsAt(state, 1, 2);
    expect(state.threats.scheduled).toBe(first);
  });

  it('comes half again as strong on Fierce: a Large band', () => {
    const { state } = sealedVillage();
    state.settings.threat = 'fierce';
    claimTown(state);
    trialsAt(state, 1, 1);
    threatsAt(state, 1, 1);
    expect(state.threats.scheduled).toMatchObject({ strength: 10, band: 'large' });
  });

  it('draws its side from the threats stream, the same on both machines', () => {
    const a = booked();
    const b = booked();
    expect(a.threats.scheduled!.side).toBe(b.threats.scheduled!.side);
    expect(hashState(a)).toBe(hashState(b));
  });

  it('books nothing on Peaceful, and catches up when the dial leaves Peaceful in time', () => {
    const { state } = sealedVillage();
    state.settings.threat = 'peaceful';
    claimTown(state);
    trialsAt(state, 1, 1);
    threatsAt(state, 1, 1);
    expect(state.threats.scheduled).toBeNull();
    state.settings.threat = 'standard';
    threatsAt(state, 1, 3);
    const r = state.threats.scheduled!;
    expect(r).toMatchObject({ day: TRIAL_RAID_DAY, strength: TRIAL_RAIDERS });
    // Never a surprise: the signs are out at once.
    expect(r.telegraphTick).toBe(state.tick);
    // Too late on the day itself: no raid without its evening of warning.
    const late = sealedVillage().state;
    late.settings.threat = 'peaceful';
    claimTown(late);
    trialsAt(late, 1, 1);
    late.settings.threat = 'standard';
    threatsAt(late, 1, TRIAL_RAID_DAY);
    expect(late.threats.scheduled).toBeNull();
  });

  it('an ordinary season keeps its own raids', () => {
    const { state } = sealedVillage();
    state.threats.pressure = THRESHOLD * 2;
    threatsAt(state, 1, 1);
    const r = state.threats.scheduled!;
    expect(r.strength).not.toBe(TRIAL_RAIDERS);
    expect([3, 4, 5]).toContain(r.day);
  });
});

describe('a repelled raid seals the Charter and turns the era', () => {
  function sealed(): { state: WorldState; ctx: SimCtx; renown: number } {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    raidOver(state, true);
    const renown = state.renown.points;
    const ctx = trialsAt(state, 1, 6);
    return { state, ctx, renown };
  }

  it("is judged the morning after its dusk, from the raid's record", () => {
    const { state, ctx, renown } = sealed();
    expect(state.trial).toMatchObject({ status: 'passed', charter: 'town' });
    expect(Object.fromEntries(state.trial!.measured)).toEqual({
      muster: 0,
      raid: 1,
      repelled: 1,
      stolen: 0,
      captured: 0,
    });
    expect(state.charter.sealed).toEqual(['village', 'town']);
    expect(state.renown.points).toBe(renown + TRIAL_RENOWN);
    expect(ctx.events.some((e) => e.e === 'trial.updated' && e.t.status === 'passed')).toBe(true);
  });

  it("writes the raid's own Chronicle line, not the winter's", () => {
    const { state } = sealed();
    const page = state.chronicle.find((c) => c.kind === 'trial-passed')!;
    const town = state.settings.townName;
    const lines = raidTrial.passed.map((l) =>
      l.split('{town}').join(town).split('{trial}').join("The Town's Trial").split('{charter}').join('Town'),
    );
    expect(lines).toContain(page.text);
    expect(page.text).not.toMatch(/hearth|belly|warm/);
  });

  it('turns the era to the Age of Steam, with the day', () => {
    const { state, ctx } = sealed();
    const day = tickAt(1, 1, 6, 0) / TICKS_PER_DAY + 0.25;
    expect(state.era).toEqual({ now: 'steam', since: Math.floor(day) });
    const changed = ctx.events.filter((e) => e.e === 'era.changed');
    expect(changed).toHaveLength(1);
    const steam = content.era.eras.find((e) => e.id === 'steam')!;
    expect(changed[0]).toMatchObject({ v: { era: 'steam', since: state.era.since, opens: steam.opens } });
    // The chapter's first page, for the storybook, after the seal's own page.
    const kinds = state.chronicle.map((c) => c.kind);
    expect(kinds.indexOf('era-began')).toBeGreaterThan(kinds.indexOf('trial-passed'));
    expect(state.chronicle.find((c) => c.kind === 'era-began')!.text).toContain('The Age of Steam');
    // The County's letter is the era's.
    expect(letters(ctx)).toEqual([steam.letter.split('{town}').join(state.settings.townName)]);
  });

  it("leaves the board at the top: no Charter follows the Town's yet, and the view says so", () => {
    const { state } = sealed();
    expect(state.charter.charter).toBe('');
    const view = charterView(state);
    expect(view).toMatchObject({ rank: 'town', waiting: 'top', sealed: ['village', 'town'] });
    expect(view.era).toMatchObject({ era: 'steam' });
    expect(view.era!.opens.hearth.length).toBeGreaterThan(0);
    expect(view.era!.opens.ledger.length).toBeGreaterThan(0);
  });

  it('is sealed for good: the next seasons bring no trial and the era turns once', () => {
    const { state } = sealed();
    const since = state.era.since;
    for (const [season, day] of [
      [2, 1],
      [2, 5],
      [2, 6],
      [3, 1],
    ] as const) {
      const ctx = trialsAt(state, season, day);
      expect(ctx.events).toHaveLength(0);
      threatsAt(state, season, day);
    }
    expect(state.trial!.status).toBe('passed');
    expect(state.era).toEqual({ now: 'steam', since });
    expect(state.chronicle.filter((c) => c.kind === 'era-began')).toHaveLength(1);
  });

  it('waits while the raid is still on the map at the morning pass', () => {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    // Day 6, 00:08: the gang is still about, so there is no record yet.
    trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('running');
    raidOver(state, true);
    trialsAt(state, 2, 1);
    expect(state.trial!.status).toBe('passed');
    expect(state.era.now).toBe('steam');
  });
});

describe('judged the hour the raid is over', () => {
  /** The trials system's own tick, as the pipeline calls it (the clock has moved on a tick). */
  function hourly(state: WorldState, season: number, day: number, hour: number): SimCtx {
    state.tick = tickAt(1, season, day, hour) + 9;
    const ctx = createTickCtx(state);
    trials.tick(state, ctx);
    return ctx;
  }

  it('the gang gone at three in the morning, the seal comes at eight past', () => {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    // Midnight and the small hours: still on the map, nothing to judge.
    for (const h of [0, 1, 2])
      expect(hourly(state, 1, 6, h).events.some((e) => e.e === 'era.changed')).toBe(false);
    expect(state.trial!.status).toBe('running');
    raidOver(state, true);
    const ctx = hourly(state, 1, 6, 3);
    expect(state.trial!.status).toBe('passed');
    expect(state.era.now).toBe('steam');
    expect(ctx.events.filter((e) => e.e === 'era.changed')).toHaveLength(1);
    // The hours after write nothing more.
    expect(hourly(state, 1, 6, 4).events).toHaveLength(0);
  });

  it('a winter trial is never judged between its days', () => {
    const { state } = sealedVillage(3, 3, 10);
    state.trial = { kind: 'winter', charter: 'village', season: 3, year: 1, status: 'running', measured: [] };
    state.charter.sealed = [];
    for (const h of [1, 9, 17]) expect(hourly(state, 3, 3, h).events).toHaveLength(0);
    expect(state.trial.status).toBe('running');
  });
});

describe('a failed trial returns next season and takes nothing else', () => {
  it('keeps the rank, the unlocks, the treasury and the era', () => {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    raidOver(state, false);
    const unlocked = [...state.hearth.unlocked];
    const treasury = state.economy.treasury;
    const renown = state.renown.points;
    const ctx = trialsAt(state, 1, 6);
    expect(state.trial).toMatchObject({ status: 'failed', charter: 'town' });
    expect(state.charter.rank).toBe('town');
    expect(state.charter.sealed).toEqual(['village']);
    expect(state.hearth.unlocked).toEqual(unlocked);
    expect(state.economy.treasury).toBe(treasury);
    expect(state.renown.points).toBe(renown);
    expect(state.era).toEqual({ now: 'old', since: 0 });
    expect(ctx.events.some((e) => e.e === 'era.changed')).toBe(false);
    const page = state.chronicle.find((c) => c.kind === 'trial-failed')!;
    expect(page.text).not.toMatch(/hearth|woodpile|cold/i);
    expect(letters(ctx)).toEqual([raidTrial.letters.failed]);
  });

  it('comes round the very next season, booked again for day 5', () => {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    raidOver(state, false);
    trialsAt(state, 1, 6);
    const ctx = trialsAt(state, 2, 1);
    expect(state.trial).toMatchObject({ status: 'upcoming', season: 2, year: 1, measured: [] });
    expect(letters(ctx)[0]).toContain('day 5 of this season');
    threatsAt(state, 2, 1);
    expect(state.threats.scheduled).toMatchObject({
      season: 2,
      day: TRIAL_RAID_DAY,
      strength: TRIAL_RAIDERS,
    });
    // Last season's raid is not this trial's.
    expect(trialRaidRecord(state, state.trial!)).toBeUndefined();
    trialsAt(state, 2, 2);
    expect(state.trial!.status).toBe('running');
    // Repelled this time: sealed.
    for (let d = 3; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 2, d);
    raidOver(state, true);
    trialsAt(state, 2, 6);
    expect(state.charter.sealed).toEqual(['village', 'town']);
    expect(state.era.now).toBe('steam');
  });

  it('a raid that got away with goods but was mostly turned back is repelled, as any raid', () => {
    const state = booked();
    for (let d = 2; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    raidOver(state, true, 5);
    trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('passed');
  });
});

describe('the County muster on the Peaceful dial', () => {
  function peaceful(): WorldState {
    const { state } = sealedVillage();
    state.settings.threat = 'peaceful';
    claimTown(state);
    for (let d = 1; d < TRIAL_RAID_DAY; d++) {
      trialsAt(state, 1, d);
      threatsAt(state, 1, d);
    }
    return state;
  }

  it('is called on the morning of day 5, with a letter', () => {
    const state = peaceful();
    expect(state.threats.scheduled).toBeNull();
    const ctx = trialsAt(state, 1, TRIAL_RAID_DAY);
    expect(Object.fromEntries(state.trial!.measured)).toMatchObject({ muster: 1, raid: 0 });
    expect(letters(ctx)).toEqual([raidTrial.letters.musterToday]);
    expect(state.trial!.status).toBe('running');
  });

  it('turns the Watch out in a row at the Town Hall at dusk', () => {
    const state = peaceful();
    trialsAt(state, 1, TRIAL_RAID_DAY);
    const hall = musterHall(state)!;
    const members = state.watch.members.map((id) => state.residents.find((r) => r.id === id)!);
    // Signed on, as the 05:30 roster leaves them.
    for (const r of members) r.watch = { dutyDay: 0, shakenUntil: 0 };
    state.tick = tickAt(1, 1, TRIAL_RAID_DAY, MUSTER_HOURS[0]);
    const tiles = members.map((r, k) => {
      const a = scheduleOverride(state, r, MUSTER_HOURS[0]);
      expect(a).toEqual({ kind: 'leisure', tile: musterTile(state, hall, k) });
      return a!.kind === 'leisure' ? a!.tile : -1;
    });
    // A row: everyone on open ground, nobody on anyone's toes.
    expect(new Set(tiles).size).toBe(tiles.length);
    for (const t of tiles) expect(state.map.occupant[t]).toBe(0);
    // Not before, not after, and nobody who is not in the Watch.
    expect(scheduleOverride(state, members[0]!, MUSTER_HOURS[0] - 1)).toBeNull();
    expect(scheduleOverride(state, members[0]!, MUSTER_HOURS[1])).toBeNull();
    const other = state.residents.find((r) => !r.watch && r.stage === 'adult')!;
    expect(scheduleOverride(state, other, MUSTER_HOURS[0])).toBeNull();
    // A member shaken by an earlier night is let off.
    members[1]!.watch!.shakenUntil = state.tick + 1;
    expect(scheduleOverride(state, members[1]!, MUSTER_HOURS[0])).toBeNull();
  });

  it('always holds: sealed the next morning, and the era turns', () => {
    const state = peaceful();
    trialsAt(state, 1, TRIAL_RAID_DAY);
    const ctx = trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('passed');
    expect(state.charter.sealed).toEqual(['village', 'town']);
    expect(state.era.now).toBe('steam');
    expect(ctx.events.some((e) => e.e === 'era.changed')).toBe(true);
    const page = state.chronicle.find((c) => c.kind === 'trial-passed')!;
    expect(page.text).toMatch(/muster|inspector/i);
  });

  it('holds with no Watch at all', () => {
    const state = peaceful();
    state.watch.members = [];
    trialsAt(state, 1, TRIAL_RAID_DAY);
    trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('passed');
  });

  it('reads the dial on the day: a raid booked for that dusk stands down', () => {
    const state = booked();
    for (let d = 2; d < TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    expect(state.threats.scheduled).not.toBeNull();
    state.settings.threat = 'peaceful';
    const ctx = trialsAt(state, 1, TRIAL_RAID_DAY);
    expect(state.threats.scheduled).toBeNull();
    expect(ctx.events.some((e) => e.e === 'threat.updated')).toBe(true);
    // Back on Standard by noon: the muster was called, and no raid comes after it.
    state.settings.threat = 'standard';
    threatsAt(state, 1, 6);
    expect(state.threats.scheduled).toBeNull();
    trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('passed');
  });
});

describe('a season with nothing to judge', () => {
  it('sets the trial again for the next season and counts nothing against the town', () => {
    const { state } = sealedVillage();
    state.settings.threat = 'peaceful';
    claimTown(state);
    for (let d = 1; d < TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    // Off Peaceful on the day itself: too late for a raid, and no muster was called.
    state.settings.threat = 'standard';
    trialsAt(state, 1, TRIAL_RAID_DAY);
    threatsAt(state, 1, TRIAL_RAID_DAY);
    trialsAt(state, 1, 6);
    expect(state.trial!.status).toBe('running');
    const ctx = trialsAt(state, 2, 1);
    expect(state.trial).toMatchObject({ status: 'upcoming', season: 2, year: 1 });
    expect(state.chronicle.some((c) => c.kind === 'trial-failed')).toBe(false);
    expect(letters(ctx)[0]).toContain('nothing to judge');
    threatsAt(state, 2, 1);
    expect(state.threats.scheduled).toMatchObject({ day: TRIAL_RAID_DAY });
  });

  it('a valley loaded after its trial season slipped by is tried this season', () => {
    const state = claimed();
    const ctx = trialsAt(state, 3, 2);
    expect(state.trial).toMatchObject({ status: 'upcoming', season: 3, year: 1 });
    expect(letters(ctx)).toHaveLength(1);
    threatsAt(state, 3, 2);
    expect(state.threats.scheduled).toMatchObject({ season: 3, day: TRIAL_RAID_DAY });
  });
});

describe('a season with no room left for the trial', () => {
  it('set again on the raid day or after, it waits for the next season', () => {
    const state = claimed();
    trialsAt(state, 3, TRIAL_RAID_DAY);
    expect(state.trial).toMatchObject({ status: 'upcoming', season: 0, year: 2 });
  });

  it('is never judged from a raid that came before it was set', () => {
    const state = claimed();
    // The valley slept through its summer; the autumn had a raid of its own on day 3.
    state.threats.history.push({
      tick: tickAt(1, 2, 3, 18),
      band: 'small',
      side: 'n',
      stolen: 0,
      captured: 0,
      repelled: true,
    });
    trialsAt(state, 2, 4);
    expect(state.trial).toMatchObject({ status: 'upcoming', season: 3, year: 1 });
    trialsAt(state, 2, 5);
    trialsAt(state, 2, 6);
    expect(state.trial!.status).toBe('upcoming');
    expect(state.charter.sealed).toEqual(['village']);
  });
});

describe('a seat joining mid-trial', () => {
  it("reads its partner's trial and raid from the snapshot", () => {
    const state = booked();
    trialsAt(state, 1, 2);
    trialsAt(state, 1, 3);
    state.tick = state.threats.scheduled!.telegraphTick + 10;
    const joined = deserialize(serialize(state));
    expect(hashState(joined)).toBe(hashState(state));
    expect(trialView(joined)).toEqual(trialView(state));
    expect(threatView(joined)).toEqual(threatView(state));
    expect(charterView(joined)).toEqual(charterView(state));
    // And both judge the same morning the same way.
    for (const s of [state, joined]) {
      trialsAt(s, 1, 4);
      trialsAt(s, 1, 5);
      raidOver(s, true);
      trialsAt(s, 1, 6);
    }
    expect(hashState(joined)).toBe(hashState(state));
    expect(joined.era).toEqual(state.era);
  });

  it('reads the muster its partner reads', () => {
    const { state } = sealedVillage();
    state.settings.threat = 'peaceful';
    claimTown(state);
    for (let d = 1; d <= TRIAL_RAID_DAY; d++) trialsAt(state, 1, d);
    state.tick = tickAt(1, 1, TRIAL_RAID_DAY, MUSTER_HOURS[0]);
    const member = (s: WorldState) => s.residents.find((r) => r.id === s.watch.members[0])!;
    member(state).watch = { dutyDay: 0, shakenUntil: 0 };
    const joined = deserialize(serialize(state));
    expect(scheduleOverride(state, member(state), MUSTER_HOURS[0])).not.toBeNull();
    expect(scheduleOverride(joined, member(joined), MUSTER_HOURS[0])).toEqual(
      scheduleOverride(state, member(state), MUSTER_HOURS[0]),
    );
  });
});
