// Things that take two (docs/spec/23-two-at-the-table.md, 8). Once an hour this looks for acts whose moment
// has come, or gone again; between those it is asleep. While hands are on one its counts go by with the
// turns (course.ts), not with the ticks, so an evening that lingers does not slow the beat.
import { duetById, DUETS, duetWords } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../constants';
import type { DuetReady, System, TickCtx, WorldState } from '../../contracts';
import { isStandard } from '../../state/hamlet';
import { fillText, residentName } from '../../view/hamlet';
import { dayIndex, hourOf } from '../economy/time';
import { soloValley } from '../guide/tasks';
import { guiding } from '../table';
import { otherHand } from '../table/standIn';
import { doneRow } from './act';
import { acts } from './acts';
import { changed } from './course';
import { lineOf, waitingWords } from './words';

export { duetTurn } from './course';
export { handsOn } from './hands';

/** The hours the news may bring one: nobody is told about a rope at three in the morning. */
const NEWS_HOURS = [7, 21] as const;

/** The letter with the first moment a valley ever has, from whoever would take the other end. */
function introduce(state: WorldState, ctx: TickCtx): void {
  const who = otherHand(state);
  const w = duetWords.letter;
  ctx.events.push({
    e: 'notify',
    kind: 'letter',
    text: fillText(soloValley(state) ? w.solo : w.pair, [['name', who ? residentName(who) : w.nobody]]),
  });
}

function arrive(state: WorldState, ctx: TickCtx, row: DuetReady): void {
  const s = state.duets;
  s.ready.push(row);
  s.ready.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (s.came === 0) introduce(state, ctx);
  s.came++;
  const def = duetById.get(row[0])!;
  ctx.events.push({
    e: 'notify',
    kind: 'duet',
    text: lineOf(state, def, def.news, 'news', row[1], waitingWords(state, row)),
    at: [row[2] % MAP_SIZE, Math.floor(row[2] / MAP_SIZE)],
  });
}

/** Looks at every act that is neither done nor on: what has come is told, what has gone is taken away. */
export function lookForMoments(state: WorldState, ctx: TickCtx): void {
  const s = state.duets;
  const day = dayIndex(state.tick);
  const hour = hourOf(state.tick);
  let news = false;
  for (const act of acts) {
    if (s.now?.act === act.id || doneRow(state, act.id)) continue;
    const at = act.moment(state);
    const i = s.ready.findIndex((r) => r[0] === act.id);
    if (i >= 0) {
      const r = s.ready[i]!;
      if (at && at.tile === r[2] && at.subject === r[3]) continue;
      // What it was to be done to is gone, or it is another one now.
      if (at) s.ready[i] = [act.id, r[1], at.tile, at.subject];
      else s.ready.splice(i, 1);
      news = true;
      continue;
    }
    if (!at || hour < NEWS_HOURS[0] || hour >= NEWS_HOURS[1]) continue;
    // One at a time, a couple of days apart, but for a moment that will not wait.
    if (!act.passing && s.ready.some((r) => day < r[1] + DUETS.apart)) continue;
    arrive(state, ctx, [act.id, day, at.tile, at.subject]);
    news = true;
  }
  // The name of whoever would lend a hand turns with the day.
  if (news || (hour === NEWS_HOURS[0] && s.ready.length > 0)) changed(state, ctx);
}

export const duets: System = {
  id: 'duets',
  order: 55,
  every: TICKS_PER_HOUR,
  offset: 0,
  tick(state, ctx) {
    if (!isStandard(state) || guiding(state)) return;
    lookForMoments(state, ctx);
  },
};
