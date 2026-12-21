// A real valley turned into a Town with districts, for the year-long checks: willow after 60
// autoplayed days (packages/sim/test/golden/v13-willow-day60.json, a Village, migrated on load), given
// Town rank and the Age of Steam by hand (the Town Charter and its seal are another cycle's), with
// four districts drawn round the Town Hall by command, one of each policy: a market quarter being
// restyled to Brick Terrace, a mill quarter, a garden quarter in Stucco Crescent and an old town.
import { content, type DistrictPolicyId } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY } from '../../src/constants';
import type { Command, Rect, WorldState } from '../../src/contracts';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize } from '../../src/state/serialize';
import { applyTurn, createTickCtx } from '../../src/turn';
import v13 from '../golden/v13-willow-day60.json';

/** Tiles each district reaches from the Town Hall, along x and z. */
const REACH = 22;

function send(state: WorldState, cmd: Command): void {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat: 0, seq: 1, cmd }] }, ctx);
  const refused = ctx.events.find((e) => e.e === 'command.rejected');
  if (refused && refused.e === 'command.rejected') throw new Error(`${cmd.t} refused: ${refused.reason}`);
}

function paint(state: WorldState, id: number, rect: Rect): void {
  const tiles: [number, number][] = [];
  for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) tiles.push([x, z]);
  for (let k = 0; k < tiles.length; k += 256)
    send(state, { t: 'district.paint', id, tiles: tiles.slice(k, k + 256) });
}

/** The four quarters round the Town Hall: [policy, style, restyle]. */
const QUARTERS: readonly [DistrictPolicyId, string | null, boolean][] = [
  ['market', 'terrace', true],
  ['mill', null, false],
  ['garden', 'crescent', false],
  ['old-town', null, false],
];

export function districtTown(): WorldState {
  const state = deserialize(base64ToBytes(v13.save));
  state.time.connected = [0, 1];
  state.charter.rank = 'town';
  state.era = { now: 'steam', since: Math.floor(state.tick / TICKS_PER_DAY) };
  // Brick and glass for the restyle, as Port Amberly's cart would bring them.
  for (const b of state.buildings) {
    if (b.def !== 'storehouse' || !b.rt) continue;
    b.rt.store[content.goodIndex.get('brick')!] = 300;
    b.rt.store[content.goodIndex.get('glass')!] = 100;
  }
  const hall = state.buildings.find((b) => b.def === 'town-hall');
  if (!hall) throw new Error('the fixture has no Town Hall');
  const lo = (v: number) => Math.max(1, v - REACH);
  const hi = (v: number) => Math.min(MAP_SIZE - 2, v + REACH);
  const rects: Rect[] = [
    [lo(hall.x), lo(hall.z), hall.x - 1, hall.z - 1],
    [hall.x, lo(hall.z), hi(hall.x), hall.z - 1],
    [lo(hall.x), hall.z, hall.x - 1, hi(hall.z)],
    [hall.x, hall.z, hi(hall.x), hi(hall.z)],
  ];
  QUARTERS.forEach(([policy, style, restyle], k) => {
    const id = k + 1;
    paint(state, id, rects[k]!);
    send(state, { t: 'district.setPolicy', id, policy });
    if (style) send(state, { t: 'district.setStyle', id, style, ...(restyle && { restyle }) });
  });
  return state;
}
