// P9 contracts (P9I): gatherings, a picnic and a tea party (docs/build/cycle-p9-people-and-plenty.md,
// P9I). The Hearth sets one out with `gathering.host`; the gatherings pass picks the guests at its
// hour, a schedule override walks them to their seats, and at its end those who came are happier.
// Save version 12 adds the slice. Additive changes only. Every number that tunes play is in content
// (`GATHERING`, `gatherings`).
import type { EntityId, SeatId } from './ids';

/** A gathering's progress: set out and waiting for its hour, under way, or over (the site clears soon). */
export type GatheringStage = 'set' | 'on' | 'over';

/** Why a gathering was called off at its hour: rain, a storm or snow; too few came; the site was built on. */
export type GatheringOff = 'rain' | 'few' | 'site';

export interface Gathering {
  id: EntityId;
  /** Content gathering id ('picnic', 'tea'). */
  kind: string;
  /** The site's middle tile: the site is the three by three tiles round it. */
  x: number;
  z: number;
  /** The day (days since the valley began) it is held. */
  day: number;
  by: SeatId;
  /** The tick it was set out. */
  tick: number;
  stage: GatheringStage;
  /** Goods taken from the stores when it was set, [good index, units], by good index (empty once eaten or given back). */
  food: [good: number, qty: number][];
  /** Who was asked at its hour, sorted by id (empty while set); index in the list of seats is their order here. */
  guests: EntityId[];
  /** Guests seen in their seats while it ran, sorted by id: they get the mood lift at the end. */
  came: EntityId[];
  /** Set when it was called off. */
  off?: GatheringOff;
  /** Over: the tick the site clears. */
  clears?: number;
}

export interface GatheringsState {
  /** Set, running and just finished gatherings, sorted by id. */
  list: Gathering[];
  /** The last day each kind was held (went ahead or was called off at its hour), [kind, day], sorted by kind. */
  last: [kind: string, day: number][];
  /** Kinds held at least once (with someone there), sorted: the Chronicle's firsts. */
  firsts: string[];
}

/** A gathering as the client sees it. */
export interface GatheringView {
  id: EntityId;
  kind: string;
  x: number;
  z: number;
  day: number;
  /** Its hours that day. */
  from: number;
  to: number;
  state: GatheringStage;
  /** Who was asked, sorted by id; a guest's seat is their index here. */
  guests: EntityId[];
  by: SeatId;
  /** What it took from the stores, [good id, units]. */
  food: [good: string, qty: number][];
  off?: GatheringOff;
}
