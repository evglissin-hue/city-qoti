// A year of the Town fixture (apps/client/src/app/fixtures/town.qoti: sealed, in the Age of Steam, an
// engine at work, an inn with guests, districts), replayed in Node. Prints JSON: the starting snapshot
// (base64), the turn to run to and the hash there; the browser determinism e2e spec replays it in a
// sim worker.
import { readFileSync } from 'node:fs';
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

const file = new URL('../../../apps/client/src/app/fixtures/town.qoti', import.meta.url);
const start = deserialize(readFileSync(file));
start.time.connected = [0, 1];
const data = serialize(start);
const world = deserialize(data);
// At 1x a turn is a tick; the evenings linger, so the year's turns run a little short of its ticks.
const to = world.lastTurn + DAYS_PER_SEASON * SEASONS_PER_YEAR * TICKS_PER_DAY;
advanceTo(world, to, createTickCtx(world));
console.error(
  `town fixture year: tick ${world.tick}, ${world.residents.length} residents, rank ${world.charter.rank}, ` +
    `era ${world.era.now}, ${world.tourism.season.guests} guests this season`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
