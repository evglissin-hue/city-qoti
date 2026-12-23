// A Season in the Hedges: animals in the Field Guide that had nowhere to live here when the season began.
// What has a home here already turns up by itself, and is no part of what is asked.
import { content } from '@qoti/content';
import type { WorldState } from '../../../contracts';
import { inSeason, suitableChunks, watchedChunks } from '../../nature/wildlife';
import { seasonNow } from '../measure';
import type { CardRule } from './rule';

/** Whoever shows in this season, has not been seen and has nowhere to live here yet, by their place on the list. */
function homeless(state: WorldState): number[] {
  const { season } = seasonNow(state);
  const known = new Set(state.nature.guide.map((e) => e.species));
  const watched = watchedChunks(state);
  const out: number[] = [];
  content.wildlife.forEach((w, i) => {
    if (inSeason(w, season) && !known.has(w.id) && suitableChunks(state, w, watched).length === 0)
      out.push(i);
  });
  return out;
}

export const hedges: CardRule = {
  // `data` is who they are.
  ask(state, def) {
    const left = homeless(state);
    return left.length < def.n.left! ? null : { target: def.n.pages!, data: left };
  },
  begin(state, _ctx, u) {
    u.data = homeless(state);
  },
  count(state, u) {
    const known = new Set(state.nature.guide.map((e) => e.species));
    let n = 0;
    for (const i of u.data) if (known.has(content.wildlife[i]?.id ?? '')) n++;
    return n;
  },
};
