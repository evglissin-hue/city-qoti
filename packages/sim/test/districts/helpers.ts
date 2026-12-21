// Helpers for the district tests: the village fixture at Town rank, districts drawn by command, and
// the era turned by hand (the Town's seal turns it in play).
import type { DistrictPolicyId } from '@qoti/content';
import type { Rect, SeatId, WorldState } from '../../src/contracts';
import { TICKS_PER_DAY } from '../../src/constants';
import { villageFixture, type VillageFixture } from '../fixtures/village';
import { rejection, run } from '../helpers';

/** The village fixture, a Town by rank. */
export function townFixture(): VillageFixture {
  const f = villageFixture();
  f.state.charter.rank = 'town';
  return f;
}

function must(state: WorldState, cmd: Parameters<typeof run>[1], seat: SeatId = 0) {
  const ctx = run(state, cmd, seat);
  const why = rejection(ctx);
  if (why) throw new Error(`${cmd.t} refused: ${why}`);
  return ctx;
}

/** Paints a rectangle (inclusive) into district `id` by command. */
export function paintDistrict(state: WorldState, id: number, rect: Rect, seat: SeatId = 0) {
  const tiles: [number, number][] = [];
  for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) tiles.push([x, z]);
  // A stroke carries 256 tiles at most: a larger rectangle goes in as several.
  let ctx = must(state, { t: 'district.paint', id, tiles: tiles.slice(0, 256) }, seat);
  for (let k = 256; k < tiles.length; k += 256)
    ctx = must(state, { t: 'district.paint', id, tiles: tiles.slice(k, k + 256) }, seat);
  return ctx;
}

export function setPolicy(state: WorldState, id: number, policy: DistrictPolicyId | null) {
  return must(state, { t: 'district.setPolicy', id, policy });
}

export function setStyle(state: WorldState, id: number, style: string | null, restyle = false) {
  return must(state, { t: 'district.setStyle', id, style, ...(restyle && { restyle }) });
}

/** The Age of Steam, since today. */
export function turnEra(state: WorldState): void {
  state.era = { now: 'steam', since: Math.floor(state.tick / TICKS_PER_DAY) };
}

export const row = (state: WorldState, id: number) => state.districts.list.find((d) => d.id === id)!;
