// The season report's line about the card on the table: how many of the season's cards were stamped
// clear. Pure: reads saved state. A season with none says nothing about it.
import { DAYS_PER_SEASON } from '../../constants';
import type { SeasonReportLine, WorldState } from '../../contracts';
import { tableDay, tableSeason } from '../../systems/table/lines';
import { countWord } from '../../systems/table/words';

export function tableSeasonLines(state: WorldState): SeasonReportLine[] {
  const { season, days } = state.table.clearSeason;
  if (days <= 0 || season !== tableSeason(tableDay(state.tick))) return [];
  const all = countWord(DAYS_PER_SEASON);
  const text =
    days >= DAYS_PER_SEASON
      ? `The table was clear on all ${all} evenings, and the stamp wants a new pad.`
      : `The table was clear on ${countWord(days)} ${days === 1 ? 'evening' : 'evenings'} of the ${all}.`;
  return [{ track: 'evening', text, value: days }];
}
