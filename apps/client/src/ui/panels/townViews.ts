// The Town's building fields that the hub does not carry yet, read through one place. The steam
// mill's detail (`BuildingDetail.steam`) and the mill it drives (`BuildingDetail.drivenBy`) come
// from the steam works' sim; until they sit on `BuildingDetail` itself these two functions cast
// once, and they become direct reads (`detail.steam`, `detail.drivenBy`) the day the hub has them.
import type { BuildingDetail, EntityId } from '@qoti/sim';

/** A steam mill in the inspector: numbers and reasons only (the sim's `SteamMillDetail`). */
export interface SteamMillView {
  /** The windmill or sawmill it drives, and the room it gives today (0 when it did not run yesterday). */
  drives?: { id: EntityId; def: string; room: number };
  /** Coal in its bunker and coal burned since the morning. */
  coal: number;
  burnedToday: number;
  /** Coal a day of work, and the coal in the town's stores. */
  perDay: number;
  inStore: number;
  /** Today's smoke, 0 to 100. */
  smoke: number;
  /** Why it is not burning; absent while it burns (or has burned its day's coal). */
  resting?: 'no-mill' | 'no-coal' | 'no-hands' | 'paused';
}

/** A windmill or sawmill a steam mill drives: which mill, and the room it gives today. */
export interface DrivenByView {
  id: EntityId;
  room: number;
}

type WithSteam = { steam?: SteamMillView; drivenBy?: DrivenByView };

/** The steam mill's detail, when the sim sends it. */
export function steamOf(detail: BuildingDetail | null | undefined): SteamMillView | undefined {
  return (detail as (BuildingDetail & WithSteam) | null | undefined)?.steam;
}

/** The steam mill that drives this windmill or sawmill, when the sim says one does. */
export function drivenByOf(detail: BuildingDetail | null | undefined): DrivenByView | undefined {
  return (detail as (BuildingDetail & WithSteam) | null | undefined)?.drivenBy;
}
