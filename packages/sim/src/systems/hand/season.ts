// The season two cards make (docs/spec/23-two-at-the-table.md, 6): turned over together, in force from
// that moment, counted every hour and after whatever a player does, judged at eleven on the last evening
// when the festival is over, and put away at midnight. What the two bend is one list, made again only when
// it changes, so the town's effects stand while it does not.
import { HAND, type SeasonTerm, type TownEffect, type UndertakingDef, undertakingById } from '@qoti/content';
import { SEASON_NAMES } from '../../constants';
import type { Draft, SeasonHand, TickCtx, Undertaken, WorldState } from '../../contracts';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { chronicle } from '../chronicle/api';
import { effectsChanged } from '../effects/api';
import { addRenown } from '../renown/api';
import { leaveBehind } from './leave';
import { openPlaces, placeOf, seasonNow } from './measure';
import { pairingOf, seasonName } from './names';
import { ruleOf } from './rules';
import type { CardRule } from './rules/rule';
import { helped, SIDES } from './sides';
import { saltOf } from './taste';
import { fullName, wordsOf, sentence } from './words';

/** Each undertaking of the season with its card and its rule. */
export function inHand(season: SeasonHand): { u: Undertaken; def: UndertakingDef; rule: CardRule }[] {
  const out: { u: Undertaken; def: UndertakingDef; rule: CardRule }[] = [];
  for (const u of season.cards) {
    const def = undertakingById.get(u.card);
    const rule = ruleOf(u.card);
    if (def && rule) out.push({ u, def, rule });
  }
  return out;
}

/** Whether it would be brought off if it were judged as it stands. */
export function isMet(state: WorldState, u: Undertaken): boolean {
  const def = undertakingById.get(u.card);
  if (!def || u.broken) return false;
  const rule = ruleOf(u.card);
  if (rule?.met) return rule.met(state, u, def);
  return def.fewer ? u.value <= u.target : u.value >= u.target;
}

// --- Turned over ---------------------------------------------------------------------------------

/** Both have laid one down: they are turned over, and that is the season. */
export function layDown(state: WorldState, ctx: TickCtx, d: Draft): void {
  const cards = SIDES.map((side): Undertaken => {
    const dealt = d.dealt.find((c) => c.card === d.picked[side])!;
    return {
      ...dealt,
      data: [...dealt.data],
      by: helped(d, side) ? -1 : d.sits[side],
      value: 0,
    };
  });
  const helper = cards.some((u) => u.by === -1) ? fullName(findById(state.residents, d.helper)) : undefined;
  state.hand.draft = null;
  const season = turnOver(state, ctx, cards, helper);
  const [a, b] = cards.map((u) => undertakingById.get(u.card)!) as [UndertakingDef, UndertakingDef];
  chronicle(state, ctx, 'season-named', {
    text: [
      ['a', a.name],
      ['b', b.name],
      ['name', season.name],
      ['season', SEASON_NAMES[d.season % 4]!.toLowerCase()],
    ],
    seats: state.seats.map((s) => s.seat),
    variant: roll(state, 'hand-page', 3, d.season),
  });
}

/** These are the season from now on: they begin, are counted, and what they bend is in force. */
function turnOver(state: WorldState, ctx: TickCtx, cards: Undertaken[], helper?: string): SeasonHand {
  const [a, b] = cards.map((u) => undertakingById.get(u.card)!);
  const now = seasonNow(state);
  const season: SeasonHand = {
    season: now.index,
    laid: now.today,
    name: seasonName(state, now.index, a!, b ?? a!),
    cards,
    force: [],
    terms: [],
  };
  const pairing = b ? pairingOf(a!, b) : null;
  if (pairing) season.pairing = pairing;
  if (helper) season.helper = helper;
  state.hand.season = season;
  for (const { u, def, rule } of inHand(season)) rule.begin?.(state, ctx, u, def);
  recount(state);
  return season;
}

/**
 * Puts these cards in force without a draft, as this town can be asked for them now (a bench trying each
 * alone, a page set up for a picture). False, and nothing done, when it cannot be asked for one of them.
 */
export function undertake(state: WorldState, ctx: TickCtx, ids: readonly string[]): boolean {
  const cards: Undertaken[] = [];
  for (const card of ids) {
    const def = undertakingById.get(card);
    const asked = def && ruleOf(card)?.ask(state, def);
    if (!asked) return false;
    cards.push({ card, by: state.seats[cards.length]?.seat ?? -1, value: 0, ...asked });
  }
  if (cards.length === 0) return false;
  if (state.hand.season) putAway(state, ctx);
  state.hand.draft = null;
  turnOver(state, ctx, cards);
  return true;
}

// --- In force ------------------------------------------------------------------------------------

/**
 * A card keeps its place when that becomes part of something bigger. Whoever lays seats and a lantern by the
 * well the card is about may have made a Well Gathering Place of it, and it is still that well.
 */
function keepPlace(state: WorldState, u: Undertaken): void {
  const id = u.place;
  if (id === undefined) {
    delete u.spot;
    return;
  }
  const here = placeOf(state, id);
  if (here) {
    if (u.spot?.[0] !== id) u.spot = [id, here.tile];
    return;
  }
  if (u.spot?.[0] !== id) return;
  const tile = u.spot[1];
  const now = openPlaces(state).find((p) => p.tiles.includes(tile));
  if (!now) return;
  if (u.places) u.places = u.places.map((x) => (x === id ? now.id : x));
  u.place = now.id;
  u.spot = [now.id, tile];
}

/** Counts both undertakings as the town stands and puts in force what they bend now. */
export function recount(state: WorldState, onlyLive = false): void {
  const season = state.hand.season;
  if (!season) return;
  for (const { u, def, rule } of inHand(season)) {
    if (u.kept !== undefined) continue;
    keepPlace(state, u);
    if (!rule.count || (onlyLive && !rule.live)) continue;
    u.value = rule.count(state, u, def);
  }
  putInForce(state, season);
}

/** Makes the season's list of what it bends, and says so when it is not the one in force. */
function putInForce(state: WorldState, season: SeasonHand): void {
  const force: TownEffect[] = [];
  const terms: SeasonTerm[] = [];
  for (const { u, def, rule } of inHand(season)) {
    force.push(...def.effects, ...(rule.bends?.(state, u, def) ?? []));
    // A term may lapse with its undertaking: the carrier buys again once somebody has sent for flour.
    if (!u.broken) terms.push(...def.terms);
    terms.push(...(rule.terms?.(state, u, def) ?? []));
  }
  terms.sort();
  if (!same(terms, season.terms)) season.terms = terms;
  if (same(force, season.force)) return;
  const moved = [...season.force, ...force];
  season.force = force.map((e) => ({ ...e }));
  effectsChanged(state, moved);
}

function same(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
}

/** Every hour of the season: the cards' own rules, the counts, the judging, and what is in force. */
export function seasonHour(state: WorldState, ctx: TickCtx, hour: number): void {
  const season = state.hand.season;
  if (!season) return;
  if (season.cards.every((u) => u.kept !== undefined)) return;
  for (const { u, def, rule } of inHand(season)) {
    keepPlace(state, u);
    rule.hour?.(state, ctx, u, def, hour);
  }
  recount(state);
  if (seasonNow(state).day === LAST_DAY && hour >= HAND.judgeHour) judge(state, ctx, season);
}

/** The day of the season it is judged: its last. */
const LAST_DAY = 6;

// --- Judged --------------------------------------------------------------------------------------

/** The last evening: whether each was brought off, what it leaves behind, and its page in the Chronicle. */
function judge(state: WorldState, ctx: TickCtx, season: SeasonHand): void {
  const paired = season.pairing !== undefined;
  for (const { u, def, rule } of inHand(season)) {
    if (u.kept !== undefined) continue;
    u.kept = isMet(state, u);
    const words = wordsOf(state, u, def);
    if (u.kept) {
      const left = leaveBehind(state, ctx, u, def, rule, { paired, name: season.name });
      if (left >= 0) u.left = left;
      addRenown(state, ctx, more(def.renown, paired), 'undertaking');
    }
    chronicle(state, ctx, 'undertaking', {
      text: [],
      lines: (u.kept ? def.kept : def.missed).map((line) => sentence(line, words)),
      variant: roll(state, 'hand-page', 2, season.season, saltOf(def.id)),
      refs: [...(u.who ?? [])],
      seats: state.seats.map((s) => s.seat),
    });
    rule.judged?.(state, ctx, u, def);
  }
}

/** What a pairing makes of a reward: half as much again, rounded up. */
export function more(n: number, paired: boolean): number {
  return paired ? Math.ceil((n * HAND.pairing) / 100) : n;
}

// --- Put away ------------------------------------------------------------------------------------

/** The season is over: its cards go in the book, and nothing of them is in force. */
export function putAway(state: WorldState, ctx: TickCtx): void {
  const season = state.hand.season;
  if (!season) return;
  // A valley loaded past its last evening is judged on the way out.
  if (season.cards.some((u) => u.kept === undefined)) judge(state, ctx, season);
  for (const { u, def, rule } of inHand(season)) rule.end?.(state, ctx, u, def);
  state.hand.past.push({
    season: season.season,
    name: season.name,
    cards: season.cards.map((u) => [u.card, u.kept === true]),
  });
  while (state.hand.past.length > HAND.past) state.hand.past.shift();
  state.hand.season = null;
  if (season.force.length > 0) effectsChanged(state, season.force);
}
