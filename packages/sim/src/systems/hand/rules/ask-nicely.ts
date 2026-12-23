// Ask Nicely: four wishes a morning, kept two days, each granted one worth a heart more and each let go a
// sulk the street hears about. The wishes system asks for the terms (`wishTerms`) and tells of a wish let
// go (`sulk`).
import type { CardRule } from './rule';
import { wishCap } from '../../hearth/wishes';

const GRANTED = 0;

export const askNicely: CardRule = {
  ask(state, def) {
    // A town of sixty has the wishes for it: fewer folk than that and there are not enough to go round.
    if (wishCap(state.residents.length) < def.n.morning! + 2) return null;
    return { target: def.n.wishes!, data: [state.stats.wishesGranted] };
  },
  begin(state, _ctx, u) {
    u.data[GRANTED] = state.stats.wishesGranted;
  },
  count: (state, u) => state.stats.wishesGranted - u.data[GRANTED]!,
};
