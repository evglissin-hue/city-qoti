// What has opened (docs/spec/23-two-at-the-table.md, How they arrive): the hand of undertakings on the
// first morning of the first whole season as a Village, the town meeting on that season's third day, the
// riddle the season after. One at a time and a couple of days apart at the least, so that a town that was
// a Village long before it first saw the card is not handed everything at once.
import { TABLE } from '@qoti/content';
import { DAYS_PER_SEASON } from '../../constants';
import type { TableFeature, WorldState } from '../../contracts';
import { rankAtLeast } from '../../state/village';
import { dayIndex } from '../economy/time';

/** The order they arrive in, and how many days into the first whole season as a Village each is due. */
const DUE: readonly (readonly [TableFeature, number])[] = [
  ['hand', 0],
  ['meeting', 2],
  ['riddle', DAYS_PER_SEASON],
];

/** The day index a feature opened, or -1 while it has not. */
export function openedOn(state: WorldState, feature: TableFeature): number {
  for (const [f, day] of state.table.opened) if (f === feature) return day;
  return -1;
}

export function hasOpened(state: WorldState, feature: TableFeature): boolean {
  return openedOn(state, feature) >= 0;
}

/** The first day of the first season that began with the valley a Village, or 0 when nobody wrote it down. */
function firstWholeSeason(state: WorldState): number {
  const claim = state.charter.history.find((h) => h.rank === 'village');
  if (!claim) return 0;
  return (Math.floor(dayIndex(claim.tick) / DAYS_PER_SEASON) + 1) * DAYS_PER_SEASON;
}

/** Opens the next feature when its day has come (the morning's deal asks; at most one a morning). */
export function openFeatures(state: WorldState, day: number): void {
  if (!rankAtLeast(state, 'village')) return;
  const opened = state.table.opened;
  const next = DUE[opened.length];
  if (!next) return;
  const [feature, into] = next;
  let last = -TABLE.openApart;
  for (const [, d] of opened) last = Math.max(last, d);
  if (day < firstWholeSeason(state) + into || day < last + TABLE.openApart) return;
  opened.push([feature, day]);
  opened.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
