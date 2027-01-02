import { TABLE } from '@qoti/content';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldState } from '../../src/contracts';
import { hasOpened, openedOn, openFeatures } from '../../src/systems/table/features';
import { guiding } from '../../src/systems/table';
import { applyTurn, createTickCtx } from '../../src/turn';
import { insertBuilding } from '../../src/state/place';
import { content } from '@qoti/content';
import { keys, morning, sent, strike, voices, type Voices } from './harness';

/** Wakes the valley every morning from `from` for `days` days. */
function mornings(w: WorldState, from: number, days: number): void {
  for (let d = from; d < from + days; d++) openFeatures(w, d);
}

function village(claimed: number): WorldState {
  const w = morning();
  w.charter.rank = 'village';
  w.charter.history = [{ rank: 'village', tick: claimed * 4800 + 3 * 200, seats: [0, 1] }];
  return w;
}

describe('what opens, and when', () => {
  it('opens nothing in a Hamlet', () => {
    const w = morning();
    mornings(w, 0, 30);
    expect(w.table.opened).toEqual([]);
    expect(hasOpened(w, 'hand')).toBe(false);
    expect(openedOn(w, 'hand')).toBe(-1);
  });

  it('opens the hand on the first whole season as a Village, the meeting on its day 3, the riddle a season on', () => {
    // Claimed on day 9, the fourth day of a season: the next begins on day 12.
    const w = village(9);
    mornings(w, 10, 20);
    expect(w.table.opened).toEqual([
      ['hand', 12],
      ['meeting', 14],
      ['riddle', 18],
    ]);
  });

  it('gives a valley that was a Village long ago one at a time, days apart', () => {
    const w = village(9);
    mornings(w, 90, 1);
    expect(w.table.opened).toEqual([['hand', 90]]);
    mornings(w, 91, 10);
    expect(w.table.opened).toEqual([
      ['hand', 90],
      ['meeting', 90 + TABLE.openApart],
      ['riddle', 90 + 2 * TABLE.openApart],
    ]);
  });

  it('opens them for a valley whose claim nobody wrote down', () => {
    const w = village(9);
    w.charter.history = [];
    mornings(w, 40, 5);
    expect(w.table.opened).toHaveLength(3);
  });
});

describe('the first card', () => {
  let v: Voices;
  beforeEach(() => {
    v = voices();
    v.offer({ key: 'wish:1' });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const letters = (ctx: ReturnType<typeof createTickCtx>): string[] =>
    ctx.events.flatMap((e) => (e.e === 'notify' && e.kind === 'letter' ? [e.text] : []));

  it('comes with a letter, once, that speaks to as many as there are', () => {
    const w = morning();
    const [first] = letters(strike(w, 0, 6));
    expect(first).toMatch(/the two of you/);
    expect(first).toMatch(/\nThe clerk at the Town Hall$/);
    expect(letters(strike(w, 1, 6))).toEqual([]);
    const alone = morning();
    alone.seats.pop();
    const [solo] = letters(strike(alone, 0, 6));
    expect(solo).not.toMatch(/both|the two of you/);
  });

  it('is dealt from the first morning on, with no letter to say so while the first days guide is out', () => {
    const w = morning();
    w.guide = { step: 0, doneTicks: [], hidden: [false, false], over: false, asks: [] };
    const first = strike(w, 0, 6);
    expect(guiding(w)).toBe(true);
    expect(keys(w)).toEqual(['wish:1']);
    expect(letters(first)).toEqual([]);
    // Nor afterward: whoever was shown round has had it since they came.
    w.guide.hidden = [true, true];
    expect(guiding(w)).toBe(false);
    expect(letters(strike(w, 1, 6))).toEqual([]);
  });

  it('is on the table at once for whoever sits down, though the clock stand still', () => {
    const w = morning(3);
    w.time.desired = [0, 0, 0, 0];
    const ctx = createTickCtx(w);
    applyTurn(w, { t: 1, cmds: [{ seat: 0, seq: 1, cmd: { t: 'sys.seatJoined', seat: 0 } }] }, ctx);
    expect(keys(w)).toEqual(['wish:1']);
    expect(sent(ctx)).toHaveLength(1);
    expect(w.tick).toBe(3 * 4800);
  });

  it('is never dealt in a sandbox', () => {
    const w = morning();
    w.settings.mode = 'sandbox';
    strike(w, 0, 6);
    expect(w.table.day).toBe(-1);
  });
});

describe('a stamp', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lands with the deed, in the turn that did it, while the clock stands still', () => {
    const v = voices();
    const w = morning();
    insertBuilding(w, createTickCtx(w), content.buildingById.get('town-hall')!, 50, 50, 0, 0);
    v.offer({ key: 'wish:1' });
    strike(w, 0, 6);
    w.time.desired = [0, 0, 0, 0];
    v.look('wish:1', { standing: 'done' });
    const ctx = createTickCtx(w);
    applyTurn(
      w,
      {
        t: 1,
        cmds: [
          {
            seat: 1,
            seq: 1,
            cmd: { t: 'decor.place', def: 'bench', fx: 70 * 256 + 128, fz: 60 * 256 + 128, rot: 0 },
          },
        ],
      },
      ctx,
    );
    expect(w.decor).toHaveLength(1);
    expect(sent(ctx)[0]!.t.lines[0]).toMatchObject({ key: 'wish:1', by: [1], done: w.tick });
  });
});
