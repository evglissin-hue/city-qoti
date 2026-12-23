// A festival with no plan (docs/spec/23-two-at-the-table.md, 1). For both: the site and the music are the
// Hearth's, what is on the table is the Ledger's. A plan with a site is the deed, and its seat's.
import { content, TABLE } from '@qoti/content';
import { FESTIVAL } from '../../../constants';
import type { WorldState } from '../../../contracts';
import { currentPlan, isFestivalEvening } from '../../festivals/api';
import { seasonNow } from '../../seasons/api';
import { ask } from '../ask';
import type { AskSource } from '../source';
import { countWord } from '../words';

/** This season's festival, by its key: one ask a season. */
function subject(state: WorldState): string {
  const { season, year } = seasonNow(state);
  return `${year}.${season}`;
}

/** The Town's Charter asks for stars, and the best so far has not had them. */
function starsWanted(state: WorldState): number {
  const def = content.charterById.get(state.charter.charter);
  const i = def?.goals.findIndex((g) => g.measure.what === 'festivalStars') ?? -1;
  if (!def || i < 0) return 0;
  const goal = def.goals[i]!;
  return (state.charter.progress[i] ?? 0) < goal.target ? goal.target : 0;
}

export const festivalAsks: AskSource = {
  id: 'festival',
  asks(state) {
    const { season, day } = seasonNow(state);
    const id = content.seasons[season]?.festival;
    const name = id === undefined ? undefined : content.festivalById.get(id)?.name;
    if (name === undefined || day < TABLE.festivalFrom || day > FESTIVAL.day) return [];
    if (state.festival.live || isFestivalEvening(state) || currentPlan(state)?.site) return [];
    const left = FESTIVAL.day - day;
    const stars = left > 0 ? starsWanted(state) : 0;
    return [
      ask(state, {
        source: 'festival',
        subject: subject(state),
        lane: 'both',
        weight: TABLE.weight.festival[left === 0 ? 2 : left === 1 ? 1 : 0],
        words:
          stars > 0
            ? 'festival-stars'
            : left === 0
              ? 'festival-today'
              : left === 1
                ? 'festival-eve'
                : 'festival-days',
        fills: [
          ['festival', name],
          ['days', countWord(left)],
          ['when', left === 1 ? 'tomorrow' : `in ${countWord(left)} days`],
          ['stars', countWord(stars)],
        ],
        ref: { kind: 'panel', panel: 'festival' },
      }),
    ];
  },
  look(state, key) {
    if (key !== `festival:${subject(state)}`) return { standing: 'gone' };
    const plan = currentPlan(state);
    if (plan?.site) return { standing: 'done', by: [plan.by] };
    return isFestivalEvening(state) || state.festival.live ? { standing: 'gone' } : { standing: 'open' };
  },
};
