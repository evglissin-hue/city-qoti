// A full year of a Town with an inn (the tourism tests' fixture: the village at Town rank with
// benches worth the walk and cider in the inn's cellar), guests coming and going through every
// season, replayed in Node. Prints JSON: the starting snapshot (base64), the turn to run to and the
// hash there; the browser determinism e2e spec replays it in a sim worker.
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
import { BY_THE_INN, townFixture } from '../test/tourism/townFixture';

const start = townFixture({ spots: BY_THE_INN, cider: 400 }).s;
const data = serialize(start);
const world = deserialize(data);
// At 1x a turn is a tick.
const to = world.lastTurn + DAYS_PER_SEASON * SEASONS_PER_YEAR * TICKS_PER_DAY;
advanceTo(world, to, createTickCtx(world));
const stops = world.places.reduce((n, r) => n + (r.guests ?? []).reduce((a, b) => a + b, 0), 0);
console.error(
  `guests replay: tick ${world.tick}, guests staying ${world.tourism.guests.length}, guest ids given ${world.tourism.next - 1}, stops on the rows ${stops}`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
