// P7F: the card's next stop line.
import { RoundFlags, type RoundStopView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { nextStop } from './walkWords';

const stop = (name: string, arrived: number, flags = 0): RoundStopView => ({
  place: `seats:${name}`,
  kind: 'sit',
  tile: 0,
  draw: 0,
  flags,
  arrived,
  name,
});

describe('P7F: where they are going next', () => {
  const round = [
    stop('the Market', 100, RoundFlags.arrived),
    stop('the Reading Nook', -1),
    stop('the Green', -1),
  ];

  it('is the first stop still ahead tonight', () => {
    expect(nextStop(round, false, 18)?.name).toBe('the Reading Nook');
  });

  it('skips a stop the rain or a full house took', () => {
    const r = [
      stop('the Bandstand', -1, RoundFlags.rained),
      stop('the Cafe', -1, RoundFlags.turnedAway),
      stop('the Well', -1),
    ];
    expect(nextStop(r, false, 19)?.name).toBe('the Well');
  });

  it('says nothing outside the round, on an earlier round, or with every stop reached', () => {
    expect(nextStop(round, false, 12)).toBeNull();
    expect(nextStop(round, false, 21)).toBeNull();
    expect(nextStop(round, true, 18)).toBeNull();
    expect(nextStop([stop('the Market', 100, RoundFlags.arrived)], false, 18)).toBeNull();
    expect(nextStop(undefined, false, 18)).toBeNull();
  });
});
