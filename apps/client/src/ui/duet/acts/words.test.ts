// What is said while hands are on each of the acts, all the way through one: something at every turn of it, by
// name where somebody is named, never shouted, and to a founder alone never a word about another founder.
import { residentName, type Duet, type WorldState } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import {
  begun,
  bellVillage,
  bridgeVillage,
  greenVillage,
  lighter,
  litVillage,
  planter,
  playOn,
  ringer,
  walker,
  type Player,
} from '../../../../../../packages/sim/test/duets/kit';
import type { Session } from '../../../app/session';
import { keeperSays } from './Bells';
import { banksSay } from './Bridge';
import { lamplighterSays } from './Lamps';
import { calledOut, treeSays } from './Oak';

type M = Session['mirror'];
type Says = (m: M, d: Duet, hand: 0 | 1, count: number) => string;

/** As much of the Mirror as words are made from. */
function reads(s: WorldState): M {
  return {
    seats: { value: s.seats.map((x) => ({ ...x, connected: true })) },
    residents: new Map(s.residents.map((r) => [r.id, { ...r, name: residentName(r) }])),
  } as unknown as M;
}

const ACTS: readonly [string, (names?: readonly string[]) => WorldState, (who: 0 | 1) => Player, Says][] = [
  ['bells', bellVillage, (who) => ringer(who, 0), keeperSays],
  ['bridge', bridgeVillage, (who) => walker(who, 0), (m, d, _hand, count) => banksSay(m, d, count)],
  ['lamps', litVillage, (who) => lighter(who, 0), (m, d, _hand, count) => lamplighterSays(m, d, count)],
  ['oak', greenVillage, (who) => planter(who, 0), treeSays],
];

/** Plays an act through and keeps every line of it, either hand's. */
function heard(act: string, s: WorldState, players: Player[], says: Says): { lines: string[]; last: string } {
  begun(s, act);
  const m = reads(s);
  const lines = new Set<string>();
  let last = '';
  playOn(s, players, 1200, () => {
    const d = s.duets.now;
    if (!d) return [];
    for (const hand of [0, 1] as const) {
      last = says(m, d, hand, d.count);
      if (last) lines.add(last);
    }
    const call = act === 'oak' && calledOut(d, d.count);
    if (call) lines.add(call);
    return [];
  });
  return { lines: [...lines], last };
}

describe.each(ACTS)('%s', (act, valley, player, says) => {
  it('is talked through from the first of it to the last, to a pair', () => {
    const { lines, last } = heard(act, valley(), [player(0), player(1)], says);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(last.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).not.toMatch(/[{}!]|undefined/);
  });

  it('and to a founder alone, by the name of whoever has the other end', () => {
    const s = valley(['Ada']);
    const { lines } = heard(act, s, [player(0)], says);
    expect(s.duets.done).toHaveLength(1);
    for (const line of lines) {
      expect(line).not.toMatch(/[{}!]|undefined/);
      expect(line).not.toMatch(/partner|Player \d|Bo\b/);
    }
  });
});
