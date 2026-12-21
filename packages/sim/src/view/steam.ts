// The steam mill in the inspector (docs/build/i4-wave-notes.md, Ruling 19; I4G words it): its coal,
// its smoke, the mill it drives and why it rests, since `restsFor` never rests a specialized
// building and production only stalls without its coal. A driven windmill or sawmill names its engine.
import { content } from '@qoti/content';
import type { Building, BuildingDetail, SteamMillDetail, WorldState } from '../contracts';
import { engineMayBurn, engineTarget, millDriver, STEAM_MILL, steamRoom } from '../systems/steam/api';
import { townStock } from './hamlet';

const COAL = content.goodIndex.get('coal') ?? -1;

/** The steam mill's detail, or the engine that drives a mill; empty for any other building. */
export function steamDetail(state: WorldState, b: Building): Pick<BuildingDetail, 'steam' | 'drivenBy'> {
  if (b.def !== STEAM_MILL) {
    const e = millDriver(state, b);
    return e ? { drivenBy: { id: e.id, room: steamRoom(state, b) } } : {};
  }
  const rt = b.rt;
  const steam: SteamMillDetail = {
    coal: COAL >= 0 ? (rt?.input[COAL] ?? 0) : 0,
    burnedToday: rt?.burned ?? 0,
    perDay: content.steam.coalPerDay,
    inStore: COAL >= 0 ? (townStock(state)[COAL] ?? 0) : 0,
    smoke: b.smoke ?? 0,
  };
  const mill = engineTarget(state, b);
  if (mill) steam.drives = { id: mill.id, def: mill.def, room: steamRoom(state, mill) };
  if (b.stage === 'built' && rt) {
    if (!mill) steam.resting = 'no-mill';
    else if (rt.paused) steam.resting = 'paused';
    else if (rt.workers.length === 0) steam.resting = 'no-hands';
    else if (engineMayBurn(state, b) && steam.coal < content.steam.coalPerDay) steam.resting = 'no-coal';
  }
  return { steam };
}
