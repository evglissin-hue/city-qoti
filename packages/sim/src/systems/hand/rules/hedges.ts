// A Season in the Hedges: new pages in the Field Guide.
import { content } from '@qoti/content';
import { seasonNow } from '../measure';
import type { CardRule } from './rule';

const PAGES = 0;

export const hedges: CardRule = {
  ask(state, def) {
    // Enough still to be found that shows itself in this season, or there is nobody in the hedge.
    const { season } = seasonNow(state);
    const known = new Set(state.nature.guide.map((e) => e.species));
    const left = content.wildlife.filter((w) => w.seasons.includes(season) && !known.has(w.id)).length;
    return left < def.n.left! ? null : { target: def.n.pages!, data: [known.size] };
  },
  begin(state, _ctx, u) {
    u.data[PAGES] = state.nature.guide.length;
  },
  count: (state, u) => state.nature.guide.length - u.data[PAGES]!,
};
