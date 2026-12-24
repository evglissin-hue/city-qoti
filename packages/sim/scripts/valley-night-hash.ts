// A night of the valley's own, replayed in Node: the grown village at ten in the evening before it, with the
// river, the wood and the hill each about to make a move, run on till the morning has found them. Prints JSON:
// the starting snapshot (base64), the turn to run to and the hash there; the browser determinism e2e spec
// replays it in a sim worker.
import { advanceTo, bytesToBase64, createTickCtx, deserialize, hashState, serialize } from '../src/index';
import { eve } from '../test/wilds/kit';

/** Turns enough at 1x for the rest of the night, a third of it at the pace of a day. */
const TURNS = 1500;

const { s } = eve('village', ['bank', 'saplings', 'ledge']);
const data = serialize(s);
const world = deserialize(data);
const to = world.lastTurn + TURNS;
advanceTo(world, to, createTickCtx(world));
console.error(
  `valley night: tick ${world.tick}, ${world.wilds.moves.map((m) => `${m.turn} ${m.standing} (${m.name})`).join(', ')}`,
);
console.log(JSON.stringify({ data: bytesToBase64(data), to, hash: hashState(world) }));
