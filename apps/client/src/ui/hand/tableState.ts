// The card table as one seat sees it (docs/spec/23-two-at-the-table.md, 6): what is in whose hand, what is
// put by, what is waiting to go across. The sim's view has every card in it for both screens; what a seat
// is not to see yet, it is only not shown. Plain functions of the view, so the whole table can be tested
// without one.
import type { DraftRound, DraftView, HandView, SeasonHandView, SeatId, Sitter } from '@qoti/sim';

/** One side of the table. */
export interface SideView {
  sits: Sitter;
  /** What is held: the hand of the round, or the three kept, once it is time to lay one down. */
  hand: readonly string[];
  /** What is put by, face down to the other side. */
  kept: readonly string[];
  /** What has been chosen this round, while the other side is still at it. */
  picked: string | null;
  /** The town's own is playing it: nobody's chair, or one being kept warm. */
  helped: boolean;
}

/** The table with this seat on the near side of it. */
export interface Table {
  season: number;
  round: DraftRound;
  mine: SideView;
  theirs: SideView;
}

/** The side of the table a seat is at (0 for whoever only looks on). */
export function sideOf(sits: readonly Sitter[], seat: SeatId): 0 | 1 {
  return sits[1] === seat ? 1 : 0;
}

function sideView(d: DraftView, side: 0 | 1): SideView {
  const laying = d.round === 4;
  const sits = d.sits[side];
  return {
    sits,
    hand: laying ? d.kept[side] : d.hands[side],
    kept: laying ? [] : d.kept[side],
    picked: d.picked[side],
    helped: sits === -1 || d.lent.includes(sits),
  };
}

export function tableOf(d: DraftView, seat: SeatId): Table {
  const me = sideOf(d.sits, seat);
  return {
    season: d.season,
    round: d.round,
    mine: sideView(d, me),
    theirs: sideView(d, me === 0 ? 1 : 0),
  };
}

/** What is left of a hand when the one chosen is taken out of it: the cards that go across. */
export function toPass(s: SideView): readonly string[] {
  return s.picked === null ? [] : s.hand.filter((c) => c !== s.picked);
}

/**
 * How the table stood a moment before `next`, when that was never seen here: the second choice of a round
 * and the pass it brings come in one message, and so do the last card laid and the season. Both are
 * worth a look at two finished choices first. Null when there is nothing to stop at on the way.
 */
export function between(was: HandView | null, next: HandView | null): HandView | null {
  const d = was?.draft;
  if (!was || !d || !next) return null;
  const n = next.draft;
  if (n) {
    if (n.season !== d.season || n.round !== d.round + 1) return null;
    const at = d.round - 1;
    const picked: DraftView['picked'] = [n.kept[0][at] ?? null, n.kept[1][at] ?? null];
    return { ...was, draft: { ...d, picked } };
  }
  const s = next.season;
  if (!s || s.season !== d.season || d.round !== 4) return null;
  return { ...was, draft: { ...d, picked: [s.cards[0]?.card ?? null, s.cards[1]?.card ?? null] } };
}

/** The two halves a season's name was made of, and which card gave which; null for one that will not part. */
export function halvesOf(
  s: Pick<SeasonHandView, 'name' | 'season' | 'cards'>,
  leadOf: (card: string, season: number) => string,
): { lead: string; tail: string; first: 0 | 1 } | null {
  for (const first of [0, 1] as const) {
    const card = s.cards[first];
    if (!card) continue;
    const lead = leadOf(card.card, s.season);
    if (lead && s.name.startsWith(`${lead} `)) return { lead, tail: s.name.slice(lead.length + 1), first };
  }
  return null;
}

/** How far along an undertaking is, 0 to 1: how full its gauge is, and for one where fewer is better, how near. */
export function along(u: { value: number; target: number; fewer?: true }): number {
  if (!u.fewer) return u.target <= 0 ? 1 : Math.max(0, Math.min(1, u.value / u.target));
  if (u.value <= u.target) return 1;
  return Math.max(0, Math.min(1, u.target / u.value));
}
