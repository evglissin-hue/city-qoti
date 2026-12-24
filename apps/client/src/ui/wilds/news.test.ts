import { TICKS_PER_DAY, TICKS_PER_HOUR, tickOfTurn, type WildsView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { turnLine } from './news';

const due = 45;
const move = (power: string, tile: number, standing = 'foretold', name?: string) =>
  ({
    power,
    turn: 'x',
    tile,
    tiles: [tile],
    parts: [0],
    due,
    told: due - 8,
    standing,
    count: [0, 0, 1],
    ...(name && { name }),
  }) as unknown as WildsView['moves'][number];
const three = [move('river', 192 * 40 + 60), move('wood', 192 * 50 + 70), move('hill', 192 * 60 + 80)];
const at = (day: number, hour: number): number => day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;

describe('what the feed says of the night', () => {
  it('says nothing for the rest of the year', () => {
    expect(turnLine([], at(due, 8))).toBeNull();
    for (const [day, hour] of [
      [due - 8, 9],
      [due - 1, 14],
      [due + 2, 7],
    ] as const)
      expect(turnLine(three, at(day, hour))).toBeNull();
  });

  it('says who goes when, that afternoon, and shows the way to the first of them', () => {
    const line = turnLine(three, at(due - 1, 16))!;
    expect(line.text).toBe(
      'Tonight: the river at eleven, the wood at one and the hill at three. Bring a lantern.',
    );
    expect(line.action).toEqual({ kind: 'place', x: 60, z: 40 });
  });

  it('says who is at it while they are, and who is left after', () => {
    expect(turnLine(three, tickOfTurn(three, 0))!.text).toMatch(/^The river is at it now/);
    const one = [move('river', 5, 'made', 'New Elbow'), three[1]!, three[2]!];
    expect(turnLine(one, at(due, 0))!.text).toBe(
      'Tonight: the wood at one and the hill at three. Bring a lantern.',
    );
    // One that has thought better of it is not waited for.
    const none = [move('river', 5, 'made', 'New Elbow'), three[1]!, move('hill', 5, 'stayed')];
    expect(turnLine(none, at(due, 2))).toBeNull();
  });

  it('says in the morning what there is, and opens the page it is on', () => {
    const done = [
      move('river', 5, 'made', 'New Elbow'),
      move('wood', 6, 'made', 'The Nursery'),
      move('hill', 7, 'stayed'),
    ];
    const line = turnLine(done, at(due, 8))!;
    expect(line.text).toBe(
      'The river and company took their turns in the night: New Elbow and The Nursery. The Field Guide has it before and after.',
    );
    expect(line.action).toMatchObject({ kind: 'panel', panel: 'field-guide' });
    expect(turnLine([move('hill', 7, 'stayed')], at(due, 8))!.text).toMatch(/nothing moved/);
    expect(turnLine(done, at(due + 1, 20))!.key).toBe(line.key);
  });
});
