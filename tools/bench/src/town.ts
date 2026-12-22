// Small readings of the town the planner, the advisors and the day lines share (gathered
// from the I1 and I2 players, unchanged).
import { content } from '@qoti/content';
import { evaluate, MAP_SIZE, rankAtLeast, type Lot, type WorldState } from '@qoti/sim';

/** A garden lot is courtyard ground between rows; nothing ever grows on it, so no reader offers or counts it. */
export function isGarden(lot: Pick<Lot, 'kind'>): boolean {
  return lot.kind === 'garden';
}

/** The lots something could grow on: every lot but the garden lots. */
export function growableLots(w: WorldState): Lot[] {
  return w.lots.filter((l) => !isGarden(l));
}

/** Good indexes of the Food family (`GoodDef.family`, grain is porridge). */
export const FOODS = content.goods.flatMap((g, i) => (g.family === 'food' ? [i] : []));
export const G = (id: string) => content.goodIndex.get(id)!;
export const S = MAP_SIZE;
export const idx = (x: number, z: number) => z * S + x;

/** Buildings of a def, standing or going up (only standing with `built`). */
export function count(w: WorldState, def: string, built = false): number {
  return w.buildings.filter((b) => b.def === def && (!built || b.stage === 'built')).length;
}

/** Businesses of a trade (a grown workshop or farmstead with `Building.trade`); only standing with `built`. */
export function countTrade(w: WorldState, trade: string, built = false): number {
  return w.buildings.filter((b) => b.trade === trade && (!built || b.stage === 'built')).length;
}

/** Construction sites under way: the build queue. */
export function sites(w: WorldState): number {
  return w.buildings.filter((b) => b.stage === 'construction').length;
}

export function vacantHomes(w: WorldState): number {
  const homes = w.buildings.filter((b) => content.buildingById.get(b.def)?.housing && b.stage === 'built');
  return homes.filter((b) => !w.households.some((h) => h.homeId === b.id)).length;
}

export function craftsfolk(w: WorldState): number {
  return w.residents.filter((r) => r.tier === 'craftsfolk').length;
}

/** Ids of the Charter goals still open. */
export function charterOpen(w: WorldState): string[] {
  const goals = content.charterById.get(w.charter.charter)?.goals ?? [];
  return goals.filter((g, i) => (w.charter.progress[i] ?? 0) < g.target).map((g) => g.id);
}

/** The Town Charter is on the board, or the valley is a Town already: the pair plays for a Town. */
export function townAhead(w: WorldState): boolean {
  return w.charter.charter === 'town' || rankAtLeast(w, 'town');
}

/** "3/5 food": goals met, and the first one still open. */
export function charterLine(w: WorldState): string {
  const goals = content.charterById.get(w.charter.charter)?.goals ?? [];
  const open = charterOpen(w);
  return `${goals.length - open.length}/${goals.length}${open[0] ? ` ${open[0]}` : ''}`;
}

/** A story character whose arrival condition holds is waiting for a home. */
export function storyWaiting(w: WorldState): boolean {
  return w.stories.some((s) => {
    const arc = content.storyById.get(s.arc);
    return !!arc && s.residentId === 0 && evaluate(w, arc.arrival, {});
  });
}

/** Story letters sent so far (arrivals and steps, across arcs). */
export function storyLetters(w: WorldState): number {
  let n = 0;
  for (const s of w.stories) if (s.residentId) n += s.step + 2;
  return n;
}
