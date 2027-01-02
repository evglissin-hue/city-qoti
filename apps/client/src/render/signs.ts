// The signs over buildings. A building's own lasting trouble (no hands, an input missing, shelves
// full, no road, no porters, disrepair, a site waiting, no trees, no fields) shows as one small, soft
// sign over its roof, with no overlay chosen, but only once the trouble has held a while. This file is
// the rule, pure: no Three, no DOM. The overlays layer feeds it the Mirror's buildings and the tick and
// draws what it answers (docs/build/cycle-p4c-signs.md).
import { BuildingStatus, TICKS_PER_HOUR } from '@qoti/sim';

/** Status bits in the order of the icon atlas (`STATUS_ICONS`). */
export const STATUS_ORDER: readonly number[] = [
  BuildingStatus.noWorkers,
  BuildingStatus.missingInput,
  BuildingStatus.outputFull,
  BuildingStatus.noRoad,
  BuildingStatus.noPorters,
  BuildingStatus.paused,
  BuildingStatus.disrepair,
  BuildingStatus.waitingMaterials,
  BuildingStatus.waitingBuilders,
  BuildingStatus.noTrees,
  BuildingStatus.noFields,
];

/** Which statuses to show first when a building has several (blockers before warnings), as atlas indices. */
export const STATUS_PRIORITY: readonly number[] = [3, 6, 0, 1, 8, 7, 4, 2, 9, 10, 5];

/** A site's waits: a delivery or a crew that is late, shown over a site only. */
export const SITE_WAITS = BuildingStatus.waitingMaterials | BuildingStatus.waitingBuilders;

/**
 * The troubles a player can act on, and so the only ones a sign shows. Never `paused` (the player's
 * own choice). The Status overlay still shows every bit.
 */
export const SIGN_BITS =
  BuildingStatus.noWorkers |
  BuildingStatus.missingInput |
  BuildingStatus.outputFull |
  BuildingStatus.noRoad |
  BuildingStatus.noPorters |
  BuildingStatus.disrepair |
  SITE_WAITS |
  BuildingStatus.noTrees |
  BuildingStatus.noFields;

/** How long a trouble must hold before its sign appears, in sim ticks: two game hours. */
export const SIGN_HOLD_TICKS = 2 * TICKS_PER_HOUR;
/** The same for a site's waits: four game hours (a delivery on its way is no trouble yet). */
export const SITE_HOLD_TICKS = 4 * TICKS_PER_HOUR;
/** Before nine on a valley's first morning its families are still on the lane, and an empty hall is no trouble yet. */
export const FIRST_HIRES = 3 * TICKS_PER_HOUR;
const WANTS_HANDS = BuildingStatus.noWorkers | BuildingStatus.noPorters;

/** Seconds for a sign to fade in, and to fade out once its trouble clears. */
export const SIGN_FADE_IN = 0.6;
export const SIGN_FADE_OUT = 0.5;

/** Signs fade out between these camera distances (tiles); the default camera sits at 70. */
export const SIGN_FAR_FROM = 95;
export const SIGN_FAR_TO = 120;

/** A building as the rule sees it. */
export interface SignBuilding {
  id: number;
  stage: string;
  /** The building's runtime (`BuildingView.rt`), whose `status` bits are the troubles. */
  rt?: { status: number } | null;
}

/** Per building, the tick each live trouble bit was first seen. */
export type SinceMap = Map<number, Map<number, number>>;

/** The status bits of a building that may get a sign (a site's waits only while it is a site). */
export function signBits(stage: string, status: number): number {
  const site = stage === 'construction';
  return status & SIGN_BITS & (site ? SITE_WAITS : ~SITE_WAITS);
}

/**
 * Brings the since-map in step with the Mirror: a bit seen for the first time starts at `tick`, a bit
 * that cleared (or a building that left) is forgotten, so a gap that closes before the hold is up
 * never shows. Returns whether anything was added or removed.
 */
export function trackTroubles(since: SinceMap, buildings: Iterable<SignBuilding>, tick: number): boolean {
  let changed = false;
  const live = new Set<number>();
  for (const b of buildings) {
    const bits = signBits(b.stage, b.rt?.status ?? 0);
    if (!bits) continue;
    live.add(b.id);
    let held = since.get(b.id);
    if (!held) {
      held = new Map();
      since.set(b.id, held);
    }
    for (const bit of STATUS_ORDER) {
      if (!(bits & bit)) {
        if (held.delete(bit)) changed = true;
      } else if (!held.has(bit)) {
        held.set(bit, bit & WANTS_HANDS ? Math.max(tick, FIRST_HIRES) : tick);
        changed = true;
      }
    }
  }
  for (const id of [...since.keys()]) {
    if (live.has(id)) continue;
    since.delete(id);
    changed = true;
  }
  return changed;
}

/** Ticks a trouble must hold before it shows. */
export function holdTicks(bit: number): number {
  return bit & SITE_WAITS ? SITE_HOLD_TICKS : SIGN_HOLD_TICKS;
}

/**
 * The icon (an atlas index) a building's sign shows now, or -1 for none: its most pressing trouble
 * (`STATUS_PRIORITY`) among those that have held long enough.
 */
export function signIcon(held: ReadonlyMap<number, number> | undefined, tick: number): number {
  if (!held) return -1;
  for (const icon of STATUS_PRIORITY) {
    const bit = STATUS_ORDER[icon]!;
    const at = held.get(bit);
    if (at !== undefined && tick - at >= holdTicks(bit)) return icon;
  }
  return -1;
}

/** One step of a sign's alpha toward 1 (wanted) or 0, over `SIGN_FADE_IN` or `SIGN_FADE_OUT` seconds. */
export function stepFade(alpha: number, wanted: boolean, dt: number): number {
  if (wanted) return Math.min(1, alpha + dt / SIGN_FADE_IN);
  return Math.max(0, alpha - dt / SIGN_FADE_OUT);
}

/**
 * How much of the signs show for a view: 0 in photo mode, a tea break, or far out (past the default
 * camera's reach; they read as noise from on high), fading through the far band.
 */
export function signsVisibility(view: { distance: number; photo: boolean; teaBreak: boolean }): number {
  if (view.photo || view.teaBreak) return 0;
  const t = (view.distance - SIGN_FAR_FROM) / (SIGN_FAR_TO - SIGN_FAR_FROM);
  return t <= 0 ? 1 : t >= 1 ? 0 : 1 - t;
}
