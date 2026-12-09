// Gatherings (P9I; docs/build/cycle-p9-people-and-plenty.md, P9I): `gathering.host` sets out a
// picnic or a tea party on the three by three tiles of open ground round (x, z) (the festival site's
// open-ground rule: no water, building or tree), for today when it is set before its hour, else for
// tomorrow. Refused: not open ground (or another gathering's ground); one of that kind already set
// out or under way; that kind already held that day; a winter day; the stores cannot spare its goods
// (food never below the festival's floor of a day's eating for the town). Its goods leave the stores
// at once, most plentiful first, and are kept on the gathering so they can go back if it is called
// off. Either seat may host, together or apart. The pass (systems/gatherings) does the rest.
import { gatheringById } from '@qoti/content';
import type { Gathering, RejectReason, WorldState } from '../contracts';
import { isInt } from '../rules/geometry';
import { isStandard } from '../state/hamlet';
import { worldIndex } from '../state/worldIndex';
import { emitReports } from '../systems/economy/emit';
import { openGround } from '../systems/festivals/site';
import {
  canSpare,
  gatheringRect,
  hostDay,
  lastHeld,
  pendingOf,
  rectOnMap,
  rectsMeet,
  seasonOfDay,
  takeGoods,
} from '../systems/gatherings/api';
import { emitGatherings } from '../systems/gatherings';
import type { HandlerFor } from './util';

/** Winter's season index: nobody picnics in the snow. */
const WINTER = 3;

/** Why a gathering of `kind` cannot be set round (x, z) now, or null. The client's tool asks the same. */
export function gatheringBlocked(
  state: WorldState,
  kind: unknown,
  x: unknown,
  z: unknown,
): RejectReason | null {
  if (!isStandard(state)) return 'NOT_ALLOWED';
  const def = typeof kind === 'string' ? gatheringById.get(kind) : undefined;
  if (!def || !isInt(x) || !isInt(z)) return 'INVALID';
  const rect = gatheringRect(x, z);
  if (!rectOnMap(rect)) return 'OUT_OF_BOUNDS';
  const reader = worldIndex(state).reader;
  for (let tz = rect[1]; tz <= rect[3]; tz++)
    for (let tx = rect[0]; tx <= rect[2]; tx++) if (!reader.parcelUnlocked(tx, tz)) return 'LOCKED_PARCEL';
  const ground = openGround(state, rect);
  if (ground) return ground;
  if (pendingOf(state, def.id)) return 'ALREADY_SET';
  // Another gathering's ground (one still being packed up included).
  for (const g of state.gatherings.list) if (rectsMeet(rect, gatheringRect(g.x, g.z))) return 'OCCUPIED';
  const day = hostDay(state, def);
  if (lastHeld(state, def.id) === day) return 'HELD_TODAY';
  if (seasonOfDay(day) === WINTER) return 'TOO_COLD';
  return canSpare(state, def) ? null : 'LARDER_SHORT';
}

export const host: HandlerFor<'gathering.host'> = {
  type: 'gathering.host',
  validate: (state, _seat, cmd) => gatheringBlocked(state, cmd.kind, cmd.x, cmd.z),
  apply(state, seat, cmd, ctx) {
    const def = gatheringById.get(cmd.kind)!;
    const g: Gathering = {
      id: state.nextId++,
      kind: def.id,
      x: cmd.x,
      z: cmd.z,
      day: hostDay(state, def),
      by: seat,
      tick: state.tick,
      stage: 'set',
      food: takeGoods(state, def),
      guests: [],
      came: [],
    };
    state.gatherings.list.push(g);
    ctx.events.push({ e: 'notify', kind: 'gathering', text: def.news.set, seat, at: [g.x, g.z] });
    emitGatherings(state, ctx);
    emitReports(state, ctx, false);
  },
};
