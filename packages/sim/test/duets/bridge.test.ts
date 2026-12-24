// Open the bridge (docs/spec/23-two-at-the-table.md, 8): in step from both banks, neither more than a step
// ahead, and then a bow with a loop from each of them that ought to match.
import { BRIDGE, DUETS } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Duet, WorldState } from '../../src/contracts';
import { bridgeAt, bridgeLong, bridgeTile, longestBridge } from '../../src/rules/bridgeRun';
import { hashState } from '../../src/state/hash';
import {
  begun,
  BRIDGE_AT,
  BRIDGE_NOW,
  BRIDGE_WORD,
  bridgeVillage,
  does,
  look,
  loopAt,
  playOn,
  refused,
  walker,
} from './kit';

const row = (s: WorldState) => s.duets.done[0]!;
const act = (s: WorldState): Duet => s.duets.now!;

describe('a bridge', () => {
  it('is a straight road over the water with dry road at both ends, and the longest of them is the one', () => {
    const { map } = bridgeVillage(['Ada'], 4);
    const b = longestBridge(map, 2)!;
    expect(b).toEqual({ axis: 0, row: 80, from: 60, to: 63 });
    expect(bridgeLong(b)).toBe(4);
    expect(bridgeAt(map, bridgeTile(b))).toEqual(b);
    // A road that stops in the water is a jetty.
    map.road[80 * MAP_SIZE + 64] = 0;
    expect(longestBridge(map, 2)).toBeNull();
  });

  it('that was never opened is offered, and one that is too short to walk out on is not', () => {
    const s = bridgeVillage();
    look(s);
    const bridge = s.duets.ready.find((r) => r[0] === 'bridge')!;
    expect(bridgeAt(s.map, bridge[2])).not.toBeNull();
    const ditch = bridgeVillage(['Ada', 'Bo'], 1);
    look(ditch);
    expect(ditch.duets.ready.some((r) => r[0] === 'bridge')).toBe(false);
  });
});

describe('out from both banks', () => {
  it.each([
    [0, 0],
    [100, 100],
    [0, 250],
    [250, 250],
  ])('they come in step and tie a bow, %i ms and %i ms from the relay', (a, b) => {
    const s = bridgeVillage();
    begun(s, 'bridge');
    const events = playOn(s, [walker(0, a), walker(1, b, 74)]);
    expect(refused(events).length).toBeLessThan(6);
    expect(row(s)).toMatchObject({ act: 'bridge', seats: [0, 1], missed: 0, thing: 'the bridge' });
    expect(row(s).took).toBeLessThan(520);
    const [left, right] = row(s).kept!;
    expect(Math.abs(left! - right!)).toBeLessThanOrEqual(BRIDGE.even);
    expect(Math.min(left!, right!)).toBeGreaterThanOrEqual(BRIDGE.least);
  });

  it('nobody gets more than a step ahead, and nobody walks on one foot', () => {
    const s = bridgeVillage();
    begun(s, 'bridge');
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.left }, 0)).toBe('NOT_READY');
    playOn(s, [], DUETS.settle + 1);
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.right }, 0)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.left }, 0)).toBeNull();
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.right }, 0)).toBe('NOT_READY');
    expect(act(s).beat).toBe(0);
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.left }, 1)).toBeNull();
    expect(act(s).beat).toBe(1);
    expect(does(s, { t: 'duet.act', n: BRIDGE_WORD.right }, 0)).toBeNull();
  });
});

describe('a bow', () => {
  /** Out on the crown, with the ribbon in both their hands and neither of them pulling. */
  function crown(): WorldState {
    const s = bridgeVillage();
    begun(s, 'bridge');
    playOn(s, [walker(0, 0, 0), walker(1, 0, 0)], DUETS.settle + 110);
    expect(act(s).data[BRIDGE_AT.now]).toBe(BRIDGE_NOW.tie);
    return s;
  }
  const say = (s: WorldState, hand: 0 | 1, n: number): string | null => does(s, { t: 'duet.act', n }, hand);
  /** Pulls a hand's loop out for so many counts. */
  function pull(s: WorldState, hand: 0 | 1, counts: number): void {
    expect(say(s, hand, BRIDGE_WORD.pull)).toBeNull();
    playOn(s, [], counts);
    expect(say(s, hand, BRIDGE_WORD.leave)).toBeNull();
  }

  it('is one when both loops are big enough and match, and both hands are still', () => {
    const s = crown();
    pull(s, 0, 18);
    pull(s, 1, 18);
    playOn(s, [], 200);
    expect(row(s).act).toBe('bridge');
    expect(row(s).missed).toBe(0);
  });

  it('that is all on one side is said to be, and a little more from the other will do', () => {
    const s = crown();
    pull(s, 0, 25);
    pull(s, 1, 15);
    playOn(s, [], BRIDGE.still + 1);
    expect(act(s).struck).toMatchObject({ why: 'early', hand: 0 });
    expect(act(s).missed).toBe(0);
    pull(s, 1, 8);
    playOn(s, [], 200);
    expect(row(s).act).toBe('bridge');
  });

  it('that is pulled too far comes undone, and they begin it again', () => {
    const s = crown();
    expect(say(s, 0, BRIDGE_WORD.pull)).toBeNull();
    playOn(s, [], 30 + DUETS.lag);
    expect(act(s).missed).toBe(1);
    expect(act(s).struck).toMatchObject({ why: 'late', hand: 0 });
    expect(loopAt(act(s), 0, act(s).count)).toBe(0);
    expect(act(s).data[BRIDGE_AT.now]).toBe(BRIDGE_NOW.tie);
  });
});

describe('with a hand from the town', () => {
  it('is opened by one founder and a neighbor, who is near enough in step', () => {
    for (let k = 0; k < 14; k++) {
      const s = bridgeVillage(['Ada']);
      s.seed += k * 7919;
      begun(s, 'bridge');
      playOn(s, [walker(0, 0)]);
      expect(row(s)?.helper, `seed ${k}`).toBeTruthy();
      expect(row(s).took).toBeLessThan(700);
      expect(row(s).missed).toBeLessThan(2);
    }
  }, 60_000);

  it('goes on when one of them drops with half a ribbon in their hand', () => {
    const s = bridgeVillage();
    begun(s, 'bridge');
    playOn(s, [walker(0, 0), walker(1, 0)], 60);
    s.time.connected = [1];
    playOn(s, [walker(1, 0)]);
    expect(row(s)).toMatchObject({ seats: [1] });
    expect(row(s).helper).toBeTruthy();
  });

  it('is put down when nobody walks anywhere, and keeps', () => {
    const s = bridgeVillage();
    begun(s, 'bridge');
    playOn(s, [], DUETS.settle + BRIDGE.idle + 10);
    expect(s.duets.now).toBeNull();
    expect(s.duets.ready.some((r) => r[0] === 'bridge')).toBe(true);
  });

  it('comes out the same twice over', () => {
    const play = (): string => {
      const s = bridgeVillage(['Ada']);
      begun(s, 'bridge');
      playOn(s, [walker(0, 0)]);
      return hashState(s);
    };
    expect(play()).toBe(play());
  });
});

describe('after', () => {
  it('there is a plate at the end of it, the bridge is still a bridge, and it is never offered again', () => {
    const s = bridgeVillage();
    begun(s, 'bridge');
    playOn(s, [walker(0, 0), walker(1, 0)]);
    const plate = s.decor.find((d) => d.id === row(s).plaque)!;
    expect(plate.def).toBe('plaque-bridge');
    expect(s.chronicle.at(-1)!.kind).toBe('duet-bridge');
    look(s);
    expect(s.duets.ready.some((r) => r[0] === 'bridge')).toBe(false);
  });
});
