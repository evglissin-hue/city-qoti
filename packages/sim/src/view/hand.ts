// The hand of undertakings as a client sees it (docs/spec/23-two-at-the-table.md, 6): every card printed
// for this town, the table as it stands, and the season's two with how each is getting on.
import { type UndertakingDef, undertakingById } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../constants';
import type {
  Asked,
  CardFace,
  Draft,
  DraftView,
  HandView,
  PastHand,
  SeasonHand,
  SeasonHandView,
  Undertaken,
  UndertakenView,
  WorldState,
} from '../contracts';
import { HAND } from '@qoti/content';
import { findById } from '../state/entities';
import { homeDoor, placeOf } from '../systems/hand/measure';
import { ruleOf } from '../systems/hand/rules';
import { isMet } from '../systems/hand/season';
import { closesAt, sitsInAt } from '../systems/hand/sides';
import { figures, fullName, sentence, wordsOf } from '../systems/hand/words';
import { wouldLeave } from '../systems/hand/leave';

/** Where a card plays out, for the map to point at: its place, or the door of whoever it is about. */
function pointAt(state: WorldState, u: Asked): [number, number] | undefined {
  const place = placeOf(state, u.place);
  const one = !place && u.who?.length === 1 ? findById(state.residents, u.who[0]!) : undefined;
  const tile = place ? place.tile : one ? homeDoor(state, one) : -1;
  if (tile < 0) return undefined;
  return [tile % MAP_SIZE, Math.floor(tile / MAP_SIZE)];
}

/** A card's face, printed for this town as it stands. */
export function cardFace(
  state: WorldState,
  u: Asked & { value?: number; left?: number },
  def: UndertakingDef,
): CardFace {
  const words = wordsOf(state, u, def);
  const face: CardFace = {
    card: def.id,
    says: sentence(def.says, words),
    edge: sentence(def.edge, words),
    snag: sentence(def.snag, words),
    ask: sentence(def.ask, words),
    left: sentence(def.left[u.left ?? wouldLeave(state, def)] ?? '', words),
  };
  const at = pointAt(state, u);
  if (at) face.at = at;
  return face;
}

function draftView(state: WorldState, d: Draft): DraftView {
  const helper = d.helper ? findById(state.residents, d.helper) : undefined;
  const said = d.says ? undertakingById.get(d.says) : undefined;
  return {
    season: d.season,
    opened: d.opened,
    round: d.round,
    sits: [...d.sits],
    hands: [[...d.hands[0]], [...d.hands[1]]],
    kept: [[...d.kept[0]], [...d.kept[1]]],
    picked: [...d.picked],
    lent: [...d.lent],
    faces: d.dealt.map((c) => cardFace(state, c, undertakingById.get(c.card)!)),
    ...(helper && {
      helper: {
        id: helper.id,
        name: fullName(helper),
        // Two ways of saying it, one a season, so the same card passed again is not the same remark.
        ...(said && { says: said.passed[d.season % 2]!, about: said.id }),
      },
    }),
    sitsIn: sitsInAt(d),
    closes: closesAt(d),
  };
}

function undertakenView(state: WorldState, u: Undertaken): UndertakenView[] {
  const def = undertakingById.get(u.card);
  if (!def) return [];
  const words = wordsOf(state, u, def);
  const give = ruleOf(u.card)?.give;
  return [
    {
      ...cardFace(state, u, def),
      by: u.by,
      value: u.value,
      target: u.target,
      ...(def.fewer && { fewer: true as const }),
      count: figures(def.count, words),
      how: sentence(def.how, words),
      met: u.kept ?? isMet(state, u),
      ...(u.broken && { broken: true as const }),
      ...(u.kept !== undefined && { kept: u.kept }),
      ...(give &&
        u.kept === undefined && {
          give: { what: give.what, step: def.n.step ?? 1, most: give.most(state, u, def) },
        }),
    },
  ];
}

function seasonView(state: WorldState, s: SeasonHand): SeasonHandView {
  return {
    season: s.season,
    laid: s.laid,
    name: s.name,
    ...(s.pairing && { pairing: s.pairing }),
    ...(s.helper && { helper: s.helper }),
    cards: s.cards.flatMap((u) => undertakenView(state, u)),
    judged:
      (s.season * DAYS_PER_SEASON + DAYS_PER_SEASON - 1) * TICKS_PER_DAY +
      (HAND.judgeHour - START_HOUR) * TICKS_PER_HOUR,
  };
}

export function handView(state: WorldState): HandView {
  const h = state.hand;
  return {
    draft: h.draft ? draftView(state, h.draft) : null,
    season: h.season ? seasonView(state, h.season) : null,
    past: h.past.map((p): PastHand => ({ ...p, cards: p.cards.map(([id, kept]) => [id, kept]) })),
  };
}
