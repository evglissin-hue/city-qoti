// Open the bridge (docs/spec/23-two-at-the-table.md, 8): each of the two has half a ribbon and one end of it.
// They walk out to the crown a step at a time, and neither can be more than a step ahead; there they tie the
// halves in a bow, each pulling out a loop, and it is a bow when both hands are still and the loops match. It
// is their own pace and not a drum's: what is judged is each other.
import { BRIDGE, DUETS } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Duet, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { type BridgeRun, bridgeAt, bridgeLong, bridgeTile, longestBridge } from '../../../rules/bridgeRun';
import { BRIDGE_AT, BRIDGE_NOW, BRIDGE_WORD, loopAt } from '../../../rules/duets';
import { dayIndex } from '../../economy/time';
import type { DuetAct } from '../act';
import { type HandIndex, HANDS } from '../hands';
import { foremanOf } from '../people';

const other = (hand: number): HandIndex => (hand === 0 ? 1 : 0);

function phase(d: Duet, now: number, next: number): void {
  d.data[BRIDGE_AT.now] = now;
  d.data[BRIDGE_AT.next] = next;
  d.data[BRIDGE_AT.last] = d.count;
}

/** One of them puts a foot down: the left first, and then the other, and so on over. */
function step(d: Duet, hand: HandIndex): void {
  const { data } = d;
  data[BRIDGE_AT.steps + hand]!++;
  data[BRIDGE_AT.stepAt + hand] = d.count;
  data[BRIDGE_AT.last] = d.count;
  // A beat is a step that both of them have taken.
  const both = Math.min(data[BRIDGE_AT.steps]!, data[BRIDGE_AT.steps + 1]!);
  if (both > d.beat) {
    d.beat = both;
    d.struck = { count: d.count, why: 'true', off: [null, null] };
  }
  if (both >= BRIDGE.steps) phase(d, BRIDGE_NOW.tie, d.count + BRIDGE.ties);
}

/** A hand starts to pull its loop out, or leaves off. */
function hold(d: Duet, hand: HandIndex, pulls: boolean, at: number): void {
  const { data } = d;
  // By the clock of whoever has hold of it, both times: the wire must not pull it for them, nor keep any of it.
  data[BRIDGE_AT.loop + hand] = Math.round(loopAt(d, hand, at));
  data[BRIDGE_AT.since + hand] = pulls ? Math.min(at, d.count) : d.count;
  data[BRIDGE_AT.pulls + hand] = pulls ? 1 : 0;
  data[BRIDGE_AT.last] = d.count;
}

/** The two loops as they stand: a bow, or not one yet, or come undone. */
function judge(state: WorldState, d: Duet): boolean {
  const { data } = d;
  const loops = HANDS.map((i) => loopAt(d, i, d.count));
  // A hand that let go in time may still be on the wire: it has come undone when it had by then as well.
  const gone = HANDS.map((i) => loopAt(d, i, d.count - DUETS.lag) >= BRIDGE.most);
  const says = (): void => {
    data[BRIDGE_AT.says] = roll(state, 'duet-bridge-says', 97, d.missed, dayIndex(state.tick));
  };
  if (gone.includes(true)) {
    d.missed++;
    d.struck = { count: d.count, why: 'late', hand: gone[0] ? 0 : 1, off: [null, null] };
    for (const i of HANDS) {
      data[BRIDGE_AT.loop + i] = 0;
      data[BRIDGE_AT.since + i] = d.count;
      data[BRIDGE_AT.pulls + i] = 0;
    }
    says();
    phase(d, BRIDGE_NOW.tie, d.count + BRIDGE.again);
    return true;
  }
  if (data[BRIDGE_AT.pulls] || data[BRIDGE_AT.pulls + 1]) return false;
  const still = d.count - Math.max(data[BRIDGE_AT.since]!, data[BRIDGE_AT.since + 1]!);
  if (still !== BRIDGE.still || loops.some((l) => l < BRIDGE.least)) return false;
  const apart = Math.abs(loops[0]! - loops[1]!);
  if (apart <= BRIDGE.even) {
    d.beat = d.beats;
    d.struck = { count: d.count, why: 'true', off: [null, null] };
    return true;
  }
  // Told whose side it is on: more from the other, and it will do.
  d.struck = { count: d.count, why: 'alone', hand: loops[0]! > loops[1]! ? 0 : 1, off: [null, null] };
  says();
  return true;
}

/** What a neighbor's feet and hands do on this count. */
function lendHand(state: WorldState, d: Duet, hand: HandIndex): boolean {
  const { data } = d;
  if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
    const mine = data[BRIDGE_AT.steps + hand]!;
    const theirs = data[BRIDGE_AT.steps + other(hand)]!;
    if (mine >= BRIDGE.steps || mine > theirs) return false;
    // Along with the other foot, near enough; and off by itself when nothing is happening.
    const with_ = theirs > mine ? data[BRIDGE_AT.stepAt + other(hand)]! + 2 : data[BRIDGE_AT.last]! + 9;
    const slow = roll(state, 'duet-bridge-slow', DUETS.late, mine, d.helper) === 0 ? 7 : 0;
    if (d.count < Math.max(with_ + slow, data[BRIDGE_AT.stepAt + hand]! + BRIDGE.step, data[BRIDGE_AT.next]!))
      return false;
    step(d, hand);
    return true;
  }
  if (d.count < data[BRIDGE_AT.next]! + 3) return false;
  const pulls = data[BRIDGE_AT.pulls + hand] === 1;
  const loop = loopAt(d, hand, d.count);
  const theirs = loopAt(d, other(hand), d.count);
  // As big as the other one's, by eye; and a fair size, where there is nothing yet to go by.
  const eye = roll(state, 'duet-bridge-eye', 15, d.missed, data[BRIDGE_AT.says]!, d.helper) - 7;
  const want = Math.min(88, Math.max(BRIDGE.least + 8, theirs) + eye);
  if (!pulls && loop < want - 5 && d.count >= data[BRIDGE_AT.since + hand]! + 6) hold(d, hand, true, d.count);
  else if (pulls && loop >= want) hold(d, hand, false, d.count);
  else return false;
  return true;
}

const run = (state: WorldState, tile: number): BridgeRun | null => bridgeAt(state.map, tile);

export const bridge: DuetAct = {
  id: 'bridge',

  moment(state) {
    const b = longestBridge(state.map, BRIDGE.long);
    return b && { tile: bridgeTile(b), subject: 0 };
  },

  thing: () => 'the bridge',

  begin(state, d) {
    d.beats = BRIDGE.steps + 1;
    d.things = [foremanOf(state, d)?.id ?? 0];
    d.data = Array.from({ length: BRIDGE_AT.length }, () => 0);
    phase(d, BRIDGE_NOW.walk, d.count + DUETS.settle);
  },

  may(_state, d, hand, n) {
    const { data } = d;
    if (d.count < data[BRIDGE_AT.next]!) return false;
    if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
      const mine = data[BRIDGE_AT.steps + hand]!;
      return (
        n === (mine % 2 === 0 ? BRIDGE_WORD.left : BRIDGE_WORD.right) &&
        mine < BRIDGE.steps &&
        mine <= data[BRIDGE_AT.steps + other(hand)]!
      );
    }
    if (n === BRIDGE_WORD.pull) return data[BRIDGE_AT.pulls + hand] === 0;
    return n === BRIDGE_WORD.leave && data[BRIDGE_AT.pulls + hand] === 1;
  },

  does(_state, _ctx, d, hand, n, at) {
    if (n === BRIDGE_WORD.left || n === BRIDGE_WORD.right) step(d, hand);
    else hold(d, hand, n === BRIDGE_WORD.pull, at);
  },

  tick(state, _ctx, d) {
    const { data } = d;
    let news = false;
    for (const i of HANDS) if (d.hands[i] === -1 && lendHand(state, d, i)) news = true;
    if (data[BRIDGE_AT.now] === BRIDGE_NOW.tie && d.count >= data[BRIDGE_AT.next]! && judge(state, d))
      news = true;
    if (d.count - data[BRIDGE_AT.last]! > BRIDGE.idle) d.idle = DUETS.idle;
    return news;
  },

  stands: (state, d) => run(state, d.tile) !== null,

  finish(state, _ctx, d) {
    const b = run(state, d.tile)!;
    const mid = (b.from + b.to + 1) / 2;
    const line = b.row + 0.5;
    // At the end the first of them set out from, beside the road.
    const foot = b.from - 0.9;
    return {
      thing: 'the bridge',
      plaque:
        b.axis === 0
          ? { x: foot, z: line + 0.85, rot: 0 }
          : { x: line + 0.85, z: foot, rot: 48 },
      picture: { focus: b.axis === 0 ? [mid, line] : [line, mid], radius: 1.5 + bridgeLong(b) },
      refs: d.things[0] ? [d.things[0]] : [],
      // What it was tied like: the bow on the plate is the bow they made.
      tune: HANDS.map((i) => Math.round(loopAt(d, i, d.count))),
    };
  },
};

/** The tile of the bank a hand sets out from, for whoever has to be stood there. */
export const bankOf = (b: BridgeRun, hand: HandIndex): number => {
  const along = hand === 0 ? b.from - 1 : b.to + 1;
  return b.axis === 0 ? b.row * MAP_SIZE + along : along * MAP_SIZE + b.row;
};
