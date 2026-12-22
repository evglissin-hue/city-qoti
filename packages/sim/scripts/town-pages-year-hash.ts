// A full year of the Town pages fixture (the village fixture made a Town with all seven of its Pattern Book
// pages laid out beside it), replayed in Node. Prints JSON: the starting snapshot (base64), the turn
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
import { townFixture } from '../test/hearth/townScenes';

const data = serialize(townFixture());
const world = deserialize(data);
// At 1x a turn is a tick.
const to = world.lastTurn + DAYS_PER_SEASON * SEASONS_PER_YEAR * TICKS_PER_DAY;
advanceTo(world, to, createTickCtx(world));
console.error(
  `town year replay: tick ${world.tick}, pages ${world.hearth.discovered.length}, sites ${world.hearth.sites.length}`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
