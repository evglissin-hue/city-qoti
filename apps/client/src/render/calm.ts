// P6A: calmer world icons. Over a grown village about twenty small marks (P4C's signs over buildings,
// P4B's gap pins) floated over the town at once and read as a dashboard laid over the picture. This
// is the pure rule that picks the few that show: a budget by the camera's distance, a rank (blocking
// troubles first, then the newest, then the nearest the view's middle), neighbors merged into one
// mark with a small count, and everything opening up as the camera comes in or the pointer rests
// over an area. No Three, no DOM (docs/build/cycle-p6a-icons.md).

/** A mark as the rule sees it: where it stands (tiles) and what ranks it. */
export interface CalmMark {
  id: number;
  x: number;
  z: number;
  /** 0 for what blocks (a building stopped, a gap the player can act on now), 1 for the rest. */
  tier: number;
  /** When it began (a tick, or a day); the newer rank first. */
  since: number;
}

/** What the camera and pointer say about the view, in tiles. */
export interface CalmView {
  distance: number;
  cx: number;
  cz: number;
  /** The ground point the pointer rests over, or null. */
  hover?: { x: number; z: number } | null;
  /** A mark the pointer rests on (its group opens), or null. */
  hoverId?: number | null;
  /**
   * Whether a mark stands inside the frame. A group out of sight spends none of the budget (it would
   * show nothing for it); with no test, every mark counts as in sight.
   */
  inSight?: (m: CalmMark) => boolean;
  /**
   * The marks showing last time. A group with one of them keeps showing one place past the budget's
   * edge and a little past the middle's reach, so a mark that shows keeps showing until it is clearly
   * out. Ranking and grouping never read it (that would let two views chase each other).
   */
  showing?: ReadonlySet<number>;
}

/** How much farther (as a factor of the reach) a showing mark stays counted as near the middle. */
export const CALM_HOLD = 1.4;

/** The opening camera sits about here (tiles); past it the budget holds at its least. */
export const CALM_FAR = 60;
/** At or inside this distance every mark shows on its own. */
export const CALM_NEAR = 16;

/**
 * How many groups may show for a camera distance (marks near the view's middle and under the
 * pointer come on top): `least` at the opening camera, a few more each step in, and all of them at
 * street level.
 */
export function markBudget(distance: number, least: number): number {
  if (distance <= CALM_NEAR) return Infinity;
  if (distance >= CALM_FAR) return least;
  return Math.round(least + ((CALM_FAR - distance) / (CALM_FAR - CALM_NEAR)) * least * 2);
}

/** Neighbors closer than this (tiles) merge into one mark; none merge at street level. */
export function groupRadius(distance: number): number {
  if (distance <= CALM_NEAR) return 0;
  return Math.min(6, 1.5 + (distance - CALM_NEAR) / 12);
}

/** Every group whose mark stands this close (tiles) to the view's middle shows, past the budget. */
export function centerRadius(distance: number): number {
  return Math.max(3, distance / 12);
}

/** How near (tiles) the pointer's ground point must rest to open a group. */
export function hoverRadius(distance: number): number {
  return Math.max(2.5, groupRadius(distance) + 1);
}

const d2 = (ax: number, az: number, bx: number, bz: number): number => (ax - bx) ** 2 + (az - bz) ** 2;

/** Marks in rank order: blocking first, then the newest, then the nearest the middle, then by id. */
export function rankMarks(marks: readonly CalmMark[], cx: number, cz: number): CalmMark[] {
  return [...marks].sort(
    (a, b) =>
      a.tier - b.tier || b.since - a.since || d2(a.x, a.z, cx, cz) - d2(b.x, b.z, cx, cz) || a.id - b.id,
  );
}

/** A group: its lead (the best ranked) and every mark in it, the lead first. */
export interface CalmGroup {
  lead: CalmMark;
  members: CalmMark[];
}

/** Merges ranked marks: each joins the first group whose lead stands within `radius`, or leads its own. */
export function groupMarks(ranked: readonly CalmMark[], radius: number): CalmGroup[] {
  const groups: CalmGroup[] = [];
  const r2 = radius * radius;
  for (const m of ranked) {
    const g = radius > 0 ? groups.find((g) => d2(g.lead.x, g.lead.z, m.x, m.z) <= r2) : undefined;
    if (g) g.members.push(m);
    else groups.push({ lead: m, members: [m] });
  }
  return groups;
}

/**
 * The marks that show for a view, each with the count it carries (1 alone, more for a group's lead).
 * Groups show in rank order up to the budget; a group near the view's middle always shows; a group
 * under the pointer opens, every member on its own.
 */
export function calmMarks(
  marks: readonly CalmMark[],
  view: CalmView,
  least: number,
  /** P8D: when given, filled with each group's members by its lead's id (the lead first). */
  members?: Map<number, number[]>,
): Map<number, number> {
  const out = new Map<number, number>();
  if (marks.length === 0) return out;
  const groups = groupMarks(rankMarks(marks, view.cx, view.cz), groupRadius(view.distance));
  const budget = markBudget(view.distance, least);
  const c2 = centerRadius(view.distance) ** 2;
  const h = view.hover;
  const h2 = hoverRadius(view.distance) ** 2;
  let shown = 0;
  for (const g of groups) {
    members?.set(
      g.lead.id,
      g.members.map((m) => m.id),
    );
    const open =
      (view.hoverId != null && g.members.some((m) => m.id === view.hoverId)) ||
      (h != null && g.members.some((m) => d2(m.x, m.z, h.x, h.z) <= h2));
    if (open) {
      for (const m of g.members) out.set(m.id, 1);
      continue;
    }
    const held = view.showing !== undefined && g.members.some((m) => view.showing!.has(m.id));
    const near = d2(g.lead.x, g.lead.z, view.cx, view.cz) <= c2 * (held ? CALM_HOLD * CALM_HOLD : 1);
    if (!near && view.inSight && !view.inSight(g.lead)) {
      // Out of sight: nothing to show, so it spends nothing; it fades in when the view turns to it.
      continue;
    }
    if (near || shown < budget || (held && shown < budget + 1)) {
      if (!near) shown++;
      out.set(g.lead.id, g.members.length);
    }
  }
  return out;
}
