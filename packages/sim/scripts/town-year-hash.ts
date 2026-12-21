// A year of a Town with trade contracts, replayed in Node. The grown willow Village (the version 8
// golden, its stores stocked as the carrier's inert run has them) is raised to Town rank with a post office and three contracts taken on, due through the
// year, so the cart loads them, Port Amberly trades, the neighbors offer more (left to lapse) and
// the deadlines are judged. Prints JSON: the starting snapshot (base64), the turn to run to and the
// hash there; the browser determinism e2e spec replays it in a sim worker.
import { content } from '@qoti/content';
import {
  advanceTo,
  bytesToBase64,
  createTickCtx,
  deserialize,
  hashState,
  serialize,
  TICKS_PER_DAY,
} from '../src/index';
import { DAYS_PER_YEAR } from '../src/constants';
import { dayIndex } from '../src/systems/economy/time';
import { stockedWillow } from '../test/carrier/inert';
import { placeAnywhere } from '../test/agreements/helpers';

const start = stockedWillow();
start.charter.rank = 'town';
placeAnywhere(start, 'post-office');
const today = dayIndex(start.tick);
const contracts: [neighbor: string, good: string, amount: number, days: number][] = [
  ['stonecross', 'cheese', 30, 3],
  ['port-amberly', 'honey', 40, 10],
  ['millhaven', 'furniture', 500, 20],
];
for (const [neighbor, good, amount, days] of contracts) {
  start.agreements.list.push({
    id: start.agreements.next++,
    neighbor,
    good: content.goodIndex.get(good)!,
    amount,
    price: 400,
    fee: 200,
    offeredDay: today,
    deadline: today + days,
    status: 'accepted',
    delivered: 0,
    acceptedBy: 0,
  });
}
const data = serialize(start);
const world = deserialize(data);
// At 1x a turn is a tick.
const to = world.lastTurn + DAYS_PER_YEAR * TICKS_PER_DAY;
advanceTo(world, to, createTickCtx(world));
const a = world.agreements;
console.error(
  `town year: tick ${world.tick}, contracts kept ${a.kept}, short ${a.short}, on the list ${a.list.length}`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
