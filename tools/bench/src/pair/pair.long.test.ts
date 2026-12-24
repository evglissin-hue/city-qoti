// Two people at the table of a grown village for two seasons, in every kind of company
// (docs/spec/23-two-at-the-table.md, Acceptance): nothing they come by leaves them stuck, each feature is
// really played, and the same evenings played again, with a save in the middle, are the same to the bit.
import { readFileSync } from 'node:fs';
import {
  advanceTo,
  applyTurns,
  createTickCtx,
  deserialize,
  hashState,
  serialize,
  type HealthKind,
  type Turn,
  type WorldState,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { autoplay } from '../autoplay';
import type { Hamlet } from '../hamlet';
import { COMPANIES, Pair, type CompanyId } from './index';

const GROWN = new URL('../../../../apps/client/src/app/fixtures/grown.qoti', import.meta.url);
const grown = (): WorldState => deserialize(readFileSync(GROWN));

/** What the hunt looks for at the table (packages/sim/src/view/healthTable.ts). */
const AT_THE_TABLE: ReadonlySet<HealthKind> = new Set<HealthKind>([
  'act-shut',
  'card-lies',
  'draft-stuck',
  'lane-empty',
  'memory-lost',
  'petition-nobody',
  'riddle-astray',
  'riddle-unopened',
  'riddle-unsolvable',
  'stand-in-gone',
  'turn-cut-off',
  'undertaking-lost',
  'walk-endless',
]);

/** Everything a pair sends from the moment it sits down, and the valley as it was then. */
class Recorded extends Pair {
  start!: Uint8Array;
  readonly turns: Turn[] = [];

  override sitDown(h: Hamlet): void {
    this.start = serialize(h.world);
    h.record = this.turns;
    super.sitDown(h);
  }
}

function play(company: CompanyId, days: number) {
  const pair = new Recorded(company);
  const r = autoplay('grown', days, { village: true, together: true, from: grown(), pair });
  return { pair, world: r.hamlet.world, health: r.health };
}

describe.each(COMPANIES)('two seasons at the table, %s', (company) => {
  it('leaves nobody stuck', { timeout: 300_000 }, () => {
    const { pair, health } = play(company, 12);
    const d = pair.table.diary;
    expect(pair.table.flags).toEqual([]);
    expect(health.filter((i) => AT_THE_TABLE.has(i.kind)).map((i) => i.text)).toEqual([]);
    // It was really played: a hand laid, a petition up, a riddle opened, whoever sits here.
    expect(d.count('hand.laid')).toBeGreaterThan(0);
    expect(d.count('meeting.posted')).toBeGreaterThan(0);
    expect(d.count('riddle.opened')).toBeGreaterThan(0);
    if (company === 'nobody') return;
    expect(d.count('walk.off')).toBeGreaterThan(5);
    expect(d.count('walk.right')).toBeGreaterThan(3);
    expect(d.count('riddle.named')).toBeGreaterThan(0);
    expect(d.count('duet.begun')).toBeGreaterThan(0);
  });
});

it('is the same played again, and with a save in the middle of it', { timeout: 300_000 }, () => {
  const { pair, world } = play('both', 6);
  const last = world.lastTurn;
  const again = deserialize(pair.start);
  applyTurns(again, pair.turns, createTickCtx(again));
  advanceTo(again, last, createTickCtx(again));
  expect(hashState(again)).toBe(hashState(world));

  const half = pair.turns[pair.turns.length >> 1]!.t;
  let saved = deserialize(pair.start);
  applyTurns(
    saved,
    pair.turns.filter((t) => t.t <= half),
    createTickCtx(saved),
  );
  saved = deserialize(serialize(saved));
  applyTurns(
    saved,
    pair.turns.filter((t) => t.t > half),
    createTickCtx(saved),
  );
  advanceTo(saved, last, createTickCtx(saved));
  expect(hashState(saved)).toBe(hashState(world));
});
