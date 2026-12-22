// The Town Charter on the board (docs/spec/15-progression.md, Ranks and Charters;
// docs/build/i4-wave-notes.md, Rulings 8 and 9): it goes up the morning after the Village Charter is
// sealed, and for a valley already sealed on its first hourly pass; the claim opens only when every
// goal holds; the claim grants the rank, opens Merchants and sets the trial.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { boardWaiting, charter, refreshCharter } from '../../src/systems/charter';
import { stepTrial } from '../../src/systems/trials';
import { createTickCtx } from '../../src/turn';
import { charterView } from '../../src/view/village';
import { tickAt } from '../fixtures/seasonsPlace';
import { villageFixture } from '../fixtures/village';
import { winterFixture } from '../fixtures/winter';
import { rejection, run } from '../helpers';
import { claimTown, meetTownGoals, openTown, sealedVillage, TOWN_GOALS } from './town';

/** The hourly Charter pass. */
function pass(state: WorldState) {
  const ctx = createTickCtx(state);
  charter.tick(state, ctx);
  return ctx;
}

const letters = (ctx: ReturnType<typeof createTickCtx>) =>
  ctx.events.filter((e) => e.e === 'notify' && e.kind === 'letter');

describe('the Town Charter goes up after the seal', () => {
  it('stays off the board while the Village waits for its First Winter', () => {
    const { state } = villageFixture();
    const ctx = pass(state);
    expect(state.charter.charter).toBe('');
    expect(boardWaiting(state)).toBe('seal');
    expect(charterView(state)).toMatchObject({ charter: '', next: null, waiting: 'seal', goals: [] });
    expect(letters(ctx)).toHaveLength(0);
  });

  it('goes up the morning the First Winter is weathered, with a County letter', () => {
    const f = winterFixture();
    const s = f.state;
    s.warmth = { winter: 1, coldHouseholdDays: 0, coldHouseholds: [] };
    s.tick = tickAt(2, 0, 1, 0) + 8;
    const ctx = createTickCtx(s);
    stepTrial(s, ctx);
    expect(s.charter.sealed).toEqual(['village']);
    expect(s.charter.charter).toBe('town');
    expect(s.charter.progress).toHaveLength(content.charterById.get('town')!.goals.length);
    expect(boardWaiting(s)).toBeNull();
    // Two letters: the seal's, then the County pinning the next Charter up.
    const texts = letters(ctx).map((e) => (e.e === 'notify' ? e.text : ''));
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain('sealed');
    expect(texts[1]).toContain('rank of town');
    const board = ctx.events.filter((e) => e.e === 'charter.updated');
    expect(board).toHaveLength(1);
    expect(board[0]).toMatchObject({ c: { charter: 'town', next: 'town', sealed: ['village'] } });
    // The era is the Village's own: only the Town's seal turns it.
    expect(s.era.now).toBe('old');
    expect(ctx.events.some((e) => e.e === 'era.changed')).toBe(false);
  });

  it('a failed First Winter leaves the board as it was', () => {
    const f = winterFixture();
    const s = f.state;
    s.warmth = { winter: 1, coldHouseholdDays: 6, coldHouseholds: [...f.cold] };
    s.tick = tickAt(2, 0, 1, 0) + 8;
    stepTrial(s, createTickCtx(s));
    expect(s.charter.charter).toBe('');
    expect(boardWaiting(s)).toBe('seal');
  });

  it('a valley already sealed gets it on its first hourly pass, once', () => {
    const { state } = sealedVillage();
    expect(state.charter.charter).toBe('');
    const ctx = pass(state);
    expect(state.charter.charter).toBe('town');
    expect(letters(ctx)).toHaveLength(1);
    expect(ctx.events.filter((e) => e.e === 'charter.updated')).toHaveLength(1);
    // The next pass writes nothing more.
    const again = pass(state);
    expect(letters(again)).toHaveLength(0);
    expect(state.charter.charter).toBe('town');
  });

  it('counts the goals the town already meets as it goes up', () => {
    const { state } = sealedVillage();
    openTown(state);
    const view = charterView(state);
    expect(view.goals.map((g) => g.id)).toEqual(TOWN_GOALS);
    expect(view.goals.find((g) => g.id === 'residents')!.value).toBe(state.residents.length);
    expect(view.sealed).toEqual(['village']);
    expect(view.waiting).toBeUndefined();
    expect(view.era).toBeUndefined();
  });
});

describe('the claim', () => {
  it('opens when every goal holds', () => {
    const { state } = sealedVillage();
    openTown(state);
    expect(state.charter.ready).toBe(false);
    expect(rejection(run(state, { t: 'charter.claim' }))).toBe('NOT_READY');
    meetTownGoals(state);
    expect(charterView(state).goals.every((g) => g.done)).toBe(true);
    expect(state.charter.ready).toBe(true);
  });

  it.each(TOWN_GOALS)('stays shut with %s short', (goal) => {
    const { state } = sealedVillage();
    // Short from the start: a goal the town already meets is ticked off as the board goes up.
    meetTownGoals(state, goal);
    openTown(state);
    const short = charterView(state)
      .goals.filter((g) => !g.done)
      .map((g) => g.id);
    expect(short).toEqual([goal]);
    expect(state.charter.ready).toBe(false);
    expect(rejection(run(state, { t: 'charter.claim' }))).toBe('NOT_READY');
  });

  it('keeps a goal once met, so the last one opens the claim whatever the others have slid to', () => {
    const { state } = sealedVillage();
    openTown(state);
    meetTownGoals(state, 'residents');
    const goal = (id: string) => charterView(state).goals.find((g) => g.id === id)!;
    expect(goal('craftsfolk').done).toBe(true);
    // A hard winter: no Craftsfolk left, and the last goal is met in the same hour.
    meetTownGoals(state, 'craftsfolk');
    expect(state.residents.some((r) => r.tier === 'craftsfolk')).toBe(false);
    expect(goal('craftsfolk')).toMatchObject({ done: true, value: goal('craftsfolk').target });
    expect(state.charter.ready).toBe(true);
    expect(rejection(run(state, { t: 'charter.claim' }))).toBeUndefined();
  });

  it('asks a Village for every goal in the same hour, as it always has', () => {
    const { state } = villageFixture();
    const def = content.charterById.get('village')!;
    state.charter.charter = 'village';
    state.charter.progress = def.goals.map((g) => g.target);
    state.residents.length = 5;
    refreshCharter(state, null);
    expect(state.charter.progress[def.goals.findIndex((g) => g.id === 'residents')]).toBe(5);
    expect(state.charter.ready).toBe(false);
  });

  it('the County writes once when the last goal is met', () => {
    const { state } = sealedVillage();
    openTown(state);
    meetTownGoals(state, 'watch');
    expect(letters(pass(state))).toHaveLength(0);
    meetTownGoals(state);
    state.charter.ready = false;
    const ctx = pass(state);
    expect(letters(ctx)).toHaveLength(1);
    expect(letters(pass(state))).toHaveLength(0);
  });

  it('grants the rank, opens Merchants, and proclaims it', () => {
    const { state } = sealedVillage();
    const ctx = claimTown(state);
    expect(rejection(ctx)).toBeUndefined();
    expect(state.charter.rank).toBe('town');
    expect(state.hearth.unlocked).toContain('merchant');
    expect(state.charter.history.map((h) => h.rank)).toEqual(['village', 'town']);
    expect(state.charter.sealed).toEqual(['village']);
    expect(ctx.events.some((e) => e.e === 'rank.up' && e.rank === 'town')).toBe(true);
    expect(state.chronicle.some((c) => c.kind === 'rank-up' && c.text.includes('is a town'))).toBe(true);
    // Everyone has a spring in the step for two days.
    expect(state.residents.every((r) => r.modifiers.some((m) => m.kind === 'rank-up'))).toBe(true);
  });

  it('leaves the board bare until the trial seals it, and says why', () => {
    const { state } = sealedVillage();
    claimTown(state);
    expect(state.charter.charter).toBe('');
    expect(boardWaiting(state)).toBe('seal');
    expect(charterView(state)).toMatchObject({ rank: 'town', next: null, waiting: 'seal' });
    // The hourly pass does not pin a Charter that content does not hold.
    pass(state);
    expect(state.charter.charter).toBe('');
  });

  it('cannot be claimed twice', () => {
    const { state } = sealedVillage();
    claimTown(state);
    expect(rejection(run(state, { t: 'charter.claim' }))).toBe('NOT_FOUND');
  });
});
