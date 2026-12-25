// The hand of undertakings on the day's card (docs/spec/23-two-at-the-table.md, 1 and 6): the cards while
// they lie on the table, and then the season's two, for both, each with its count and what would help
// today. One that is brought off as it stands, or cannot be any more, has nothing to ask of anybody.
import { handWords, TABLE, undertakingById } from '@qoti/content';
import { DAYS_PER_SEASON } from '../../../constants';
import type { Ask, Undertaken, WorldState } from '../../../contracts';
import { fillText } from '../../../view/hamlet';
import { findById } from '../../../state/entities';
import { placeOf, seasonNow } from '../../hand/measure';
import { isMet } from '../../hand/season';
import { figures, fullName, sentence, wordsOf } from '../../hand/words';
import type { AskLook, AskSource } from '../source';
import { subjectOf } from '../source';

/** What each weighs: the table laid, and an undertaking on the season's first day and its last. */
const DRAFT = 88;
const UNDER = [44, 58] as const;
/** The longest sentence the card has room for. */
const MOST = 95;

function draftAsk(state: WorldState): Ask | null {
  const d = state.hand.draft;
  if (!d) return null;
  const helper = findById(state.residents, d.helper);
  const W = handWords.asks;
  return {
    key: `hand:draft.${d.season}`,
    lane: 'both',
    weight: DRAFT,
    text: d.sits.includes(-1) ? fillText(W.draftSolo, [['helper', fullName(helper)]]) : W.draft,
    closes: W.draftCloses,
    ref: { kind: 'panel', panel: 'hand' },
  };
}

/** As many of a line's sentences as the card has room for, the first at the least. */
export function shortened(line: string, most = MOST): string {
  const parts = line.split(/(?<=[.?]) /);
  let out = parts[0]!;
  for (const p of parts.slice(1)) {
    if (out.length + 1 + p.length > most) break;
    out += ` ${p}`;
  }
  return out;
}

function underAsk(state: WorldState, u: Undertaken): Ask | null {
  const def = undertakingById.get(u.card);
  if (!def || u.kept !== undefined || u.broken || isMet(state, u)) return null;
  const words = wordsOf(state, u, def);
  const into = (seasonNow(state).day - 1) / (DAYS_PER_SEASON - 1);
  const place = placeOf(state, u.place);
  return {
    key: `hand:${u.card}`,
    lane: 'both',
    weight: Math.round(UNDER[0] + (UNDER[1] - UNDER[0]) * into),
    text: shortened(
      fillText(handWords.asks.under, [
        ['card', def.name],
        ['count', figures(def.count, words)],
      ]),
      TABLE.most,
    ),
    closes: shortened(sentence(def.how, words)),
    value: u.value,
    target: u.target,
    ref: place ? { kind: 'place', id: place.id } : { kind: 'panel', panel: 'hand' },
  };
}

function lookAt(state: WorldState, key: string): AskLook {
  const about = subjectOf(key);
  if (about.startsWith('draft.')) {
    const season = Number(about.slice(6));
    if (state.hand.draft?.season === season) return { standing: 'open' };
    const laid = state.hand.season;
    if (laid?.season !== season) return { standing: 'gone' };
    // Whoever came to the table had a hand in it; a hand nobody played is only over.
    const by = laid.cards.flatMap((u) => (u.by === -1 ? [] : [u.by]));
    return by.length > 0 ? { standing: 'done', by } : { standing: 'gone' };
  }
  const u = state.hand.season?.cards.find((x) => x.card === about);
  if (!u || u.broken || u.kept === false) return { standing: 'gone' };
  return { standing: u.kept || isMet(state, u) ? 'done' : 'open', value: u.value, target: u.target };
}

export const handAsks: AskSource = {
  id: 'hand',
  asks(state) {
    const draft = draftAsk(state);
    if (draft) return [draft];
    return (state.hand.season?.cards ?? []).flatMap((u) => underAsk(state, u) ?? []);
  },
  look: lookAt,
};
