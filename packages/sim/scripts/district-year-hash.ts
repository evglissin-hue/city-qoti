// A year of a Town with districts (test/districts/districtTown.ts: four quarters, one of each
// policy, one being restyled), replayed in Node. Prints JSON: the starting snapshot (base64), the turn
// to run to and the hash there; the browser determinism e2e spec replays it in a sim worker.
import {
  advanceTo,
  bytesToBase64,
  createTickCtx,
  deserialize,
  hashState,
  serialize,
  TICKS_PER_DAY,
} from '../src/index';
import { DAYS_PER_SEASON, SEASONS_PER_YEAR } from '../src/constants';
import { districtTown } from '../test/districts/districtTown';

const data = serialize(districtTown());
const world = deserialize(data);
world.time.connected = [0, 1];
const before = world.buildings.length;
// At 1x a turn is a tick; the evenings linger, so the year's turns run a little short of its ticks.
const to = world.lastTurn + DAYS_PER_SEASON * SEASONS_PER_YEAR * TICKS_PER_DAY;
advanceTo(world, to, createTickCtx(world));
const restyled = world.buildings.filter((b) => b.restyled).length;
console.error(
  `district year: tick ${world.tick}, ${restyled} restyled, buildings ${before} to ${world.buildings.length}, ` +
    `districts ${JSON.stringify(world.districts.list.map((d) => [d.name, d.policy, d.style, d.restyle ?? null]))}`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
