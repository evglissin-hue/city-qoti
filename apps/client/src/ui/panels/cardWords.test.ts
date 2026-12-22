// The words the cards put back: a batch's time to go, a plain rest's reason, the thread's ends.
import { describe, expect, it } from 'vitest';
import { batchLeft, restReason } from './BuildingInspector';
import { chipTone, chipWords } from './cardWords';
import { threadEnds } from './Thread';

describe('the words back on the cards', () => {
  it('says what is left of a batch in game time, or that it waits', () => {
    expect(batchLeft(0.9, 1, true)).toBe('about 10 min to go');
    expect(batchLeft(0.5, 1, true)).toBe('about 30 min to go');
    expect(batchLeft(0, 1, true)).toBe('about an hour to go');
    expect(batchLeft(0.25, 4, true)).toBe('about 3 hours to go');
    expect(batchLeft(0.6, 1, false)).toBe('on hold');
    expect(batchLeft(0, 1, false)).toBe('not started');
  });

  it('gives a bare rest its reason, by the hour, and leaves any other status be', () => {
    const rt = { jobs: 2, workers: 2, present: 0 };
    expect(restReason('Resting', rt, 2)).toBe('Shut for the night');
    expect(restReason('Resting', rt, 11)).toBe('Hands out on errands');
    expect(restReason('Resting', { ...rt, present: 1 }, 11)).toBe('Resting');
    expect(restReason('Resting', { ...rt, workers: 0 }, 2)).toBe('Resting');
    expect(restReason('Resting: no fruit this season', rt, 2)).toBe('Resting: no fruit this season');
    expect(chipTone('Shut for the night', false)).toBe('quiet');
    expect(chipTone('Hands out on errands', false)).toBe('quiet');
  });

  it('puts the store a full workplace waits for on its chip', () => {
    expect(chipWords('Output is piling up, waiting for a porter')).toBe('Output piling up');
    expect(chipWords('Output is piling up: no granary in reach; a storehouse keeps no food')).toBe(
      'No granary in reach',
    );
    expect(chipWords('Output is piling up: every granary in reach is full')).toBe(
      'Every granary in reach is full',
    );
  });

  it("names the thread's ends from the subject's place in it", () => {
    const me = { ref: 'building:1', name: 'the cider maker' };
    const orchard = { ref: 'building:2', name: 'the orchard' };
    const home = { ref: 'building:3', name: 'the Hale home' };
    expect(threadEnds('building:1', [me, home], 3)).toBe('To 3 folk');
    expect(threadEnds('building:1', [me, home], null)).toBe('To the Hale home');
    expect(threadEnds('building:1', [orchard, me, home], 14)).toBe('From the orchard, to 14 folk');
    expect(threadEnds('building:1', [orchard, me, home], null)).toBe('From the orchard, to the Hale home');
    expect(threadEnds('building:1', [orchard, me], null)).toBe('From the orchard');
    expect(threadEnds(null, [orchard], null)).toBe('With the orchard');
    expect(threadEnds('building:1', [me], null)).toBeNull();
  });
});

describe('money on the cards', () => {
  it('says a sum in whole coins, signed', async () => {
    const { wholeCoins } = await import('./BuildingInspector');
    expect(wholeCoins(6931)).toBe('+69');
    expect(wholeCoins(-1260)).toBe('−13');
    expect(wholeCoins(-1779)).toBe('−18');
    expect(wholeCoins(450)).toBe('+4.5');
    expect(wholeCoins(-20)).toBe('−0.2');
    expect(wholeCoins(-2)).toBe('+0');
    expect(wholeCoins(0)).toBe('+0');
  });
});
