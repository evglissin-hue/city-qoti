// Debug only (`?debug&fixture=grown&gathering=<spec>`, P9I): the grown village on a fine morning, or
// with a picnic or a tea party set out near the town hall at a chosen point of its day, for the e2e
// and for shots. The sim runs here, in the page, before the valley is written. Specs:
//   morning                      11:00 on a fine day with a full larder, nothing set and the clock
//                                stopped (the e2e hosts, and counts the larder before and after)
//   picnic:set | tea:set         set out, waiting for its hour
//   picnic:on | tea:on           an hour into it, the guests at their seats
//   picnic:rain                  rain at its hour: called off, the food back in the stores
//   picnic:over                  just over, the site waiting to be packed up
// The gathering is hosted through `gathering.host`, as a player's is.
import { content, gatheringById } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  gatheringBlocked,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Command,
  type WorldState,
} from '@qoti/sim';

const clockOf = (state: WorldState): number => (state.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY;

function send(state: WorldState, cmd: Command, seat: 0 | 1 = 0): void {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
}

/** Runs the sim to `hour` (fractional) on day `day`, keeping the day fine (or wet) as it goes. */
function runTo(state: WorldState, day: number, hour: number, wet = false): void {
  const target = day + hour / 24;
  for (let i = 0; i < TICKS_PER_DAY * 3 && clockOf(state) < target; i++) {
    state.weather.today = wet ? 'rain' : 'clear';
    runTick(state, createTickCtx(state));
  }
}

/** A full larder: plenty of the food and treats families in the first storehouse. */
function stock(state: WorldState): void {
  const store = state.buildings.find((b) => b.def === 'storehouse' && b.stage === 'built' && b.rt);
  if (!store?.rt) return;
  for (const g of content.goods)
    if (g.family === 'food' || g.family === 'treats') {
      const i = content.goodIndex.get(g.id)!;
      store.rt.store[i] = (store.rt.store[i] ?? 0) + 40;
    }
}

/** The first spot ringing the town hall, four tiles out or further, where a gathering of `kind` goes. */
export function gatheringSite(state: WorldState, kind: string): [number, number] | null {
  const hall = state.buildings.find((b) => b.def === 'town-hall') ?? state.buildings[0]!;
  for (let r = 4; r < 24; r++)
    for (let i = -r; i <= r; i++)
      for (const [x, z] of [
        [hall.x + i, hall.z - r],
        [hall.x + r, hall.z + i],
        [hall.x - i, hall.z + r],
        [hall.x - r, hall.z - i],
      ] as const)
        if (gatheringBlocked(state, kind, x, z) === null) return [x, z];
  return null;
}

export function gatheringFixture(state: WorldState, spec: string): void {
  stock(state);
  state.weather.events = [];
  // 11:00 today, or tomorrow when the morning has gone.
  const now = clockOf(state);
  const day = Math.floor(now) + (now - Math.floor(now) > 10.5 / 24 ? 1 : 0);
  runTo(state, day, 11);
  if (spec === 'morning') {
    // The clock stopped. The larder a page shows is a report the sim sends once an hour, so in a town
    // left running the bakers and the breakfast tables come between a count and a click. Stopped, the
    // page opens with the larder as it stands, and it stands until someone presses play.
    state.time.desired = [0, 0];
    return;
  }
  const [kind, stage] = spec.split(':');
  const def = kind ? gatheringById.get(kind) : undefined;
  if (!def) return;
  const spot = gatheringSite(state, def.id);
  if (!spot) return;
  send(state, { t: 'gathering.host', kind: def.id as 'picnic' | 'tea', x: spot[0], z: spot[1] });
  if (stage === 'on') runTo(state, day, def.from + 1);
  else if (stage === 'rain') runTo(state, day, def.from + 0.5, true);
  else if (stage === 'over') runTo(state, day, def.to + 0.25);
}
