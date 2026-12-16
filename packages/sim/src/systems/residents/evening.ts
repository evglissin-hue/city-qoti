// A resident's evening and the evenings need (docs/spec/19-evenings.md, Good evenings). R2B owns the
// score and the need; R2A fills `Resident.round` with what happened at each stop.
//
// P12B (docs/build/cycle-p12-one-valley.md, Danger in both lenses): while a raid's signs are out, a
// household whose door is far from ground the town will watch tonight keeps its door shut. Judged once
// at 17:00, before anyone plans, from tonight's reading of watched ground (never the live crowd), and
// written on the working-age members' rounds as one stop (`KEPT_IN`), so both seats and a seat that
// joins mid-evening read the same night. Their evening counts no more than a storm night does.
import { content } from '@qoti/content';
import { RoundFlags, WATCHED_TONIGHT } from '../../constants';
import type {
  EditionLine,
  EntityId,
  EveningWeather,
  Household,
  Resident,
  RoundStop,
  TickCtx,
  WorldState,
} from '../../contracts';
import { findById } from '../../state/entities';
import { eveningsNeed, EVENINGS_NEED, shownName } from '../../state/evenings';
import { numberWord } from '../chronicle/text';
import { calendar } from '../clock/calendar';
import { streetOfHome, streetsByTile } from '../gaps/homeStreet';
import { watchedDistance } from '../threats/watched';
import { addBond } from './api';
import { householdKeptIn, KEPT_IN, keptIn } from './keptIn';
import { doorOf, isWorkingAge } from './places';
import { tonightStops } from './round';
import { dayIndex, HOUR, tickOfDay } from './time';

// P12B's numbers, all _(tune)_.
/** A household whose door is more than this many tiles from ground watched tonight stays in _(tune)_. */
export const STAY_IN_DISTANCE = 6;
/** The most of the town's households that stay in, permille _(tune)_: never more than half. */
export const STAY_IN_SHARE = 500;
/** How far the ranking looks when more households qualify than may stay in (farthest first). */
const STAY_IN_RANK_LIMIT = 40;

/**
 * The stops of tonight's round (R2A's `tonightStops`: the evening round planned today), or for an
 * elder, who has no evening window, today's afternoon round (R2X: their outing is the afternoon, and
 * scoring them the floor every evening would hold back every household with an elder in it).
 */
export function tonightOrAfternoon(state: WorldState, r: Resident): readonly RoundStop[] {
  if (isWorkingAge(r)) return tonightStops(state, r);
  return r.roundDay === dayIndex(state.tick) && r.round ? r.round : [];
}

/** The stops of tonight's round a resident got to today (arrived today, not turned away). */
function arrivedTonight(state: WorldState, r: Resident): RoundStop[] {
  const today = dayIndex(state.tick);
  const out: RoundStop[] = [];
  for (const s of tonightOrAfternoon(state, r)) {
    if (!(s.flags & RoundFlags.arrived) || s.flags & RoundFlags.turnedAway) continue;
    if (s.arrived < 0 || dayIndex(s.arrived) !== today) continue;
    out.push(s);
  }
  return out;
}

/**
 * The score of the resident's evening now, 0 to 100: the draw of their best stop as found, plus a
 * friend met there, a treat, a second kind of stop, less standing; staying in scores
 * `PLACES.stayInScore`, which is also every evening's floor.
 */
export function eveningScore(state: WorldState, r: Resident): number {
  const P = content.places;
  const stops = arrivedTonight(state, r);
  let score = P.stayInScore;
  if (stops.length > 0) {
    let best = -Infinity;
    for (const s of stops) {
      const v =
        s.draw +
        (s.flags & RoundFlags.friend && s.kind !== 'visit' ? P.friendScore : 0) -
        (s.flags & RoundFlags.standing ? P.standingPenalty : 0);
      if (v > best) best = v;
    }
    score = best;
  }
  // A treat bought passing sits on a stop they have not reached yet: it counts when they got
  // somewhere tonight (tonight's stops only, so a plan left from an evening they skipped never
  // scores a treat).
  for (const s of tonightOrAfternoon(state, r)) {
    if (!(s.flags & RoundFlags.treat)) continue;
    if (s.arrived >= 0 ? dayIndex(s.arrived) !== dayIndex(state.tick) : stops.length === 0) continue;
    score += P.treatScore;
    break;
  }
  const kinds = new Set<string>();
  for (const s of stops) if (s.kind !== 'shop') kinds.add(s.kind);
  if (kinds.size >= 2) score += P.secondKindScore;
  return Math.max(P.stayInScore, Math.min(100, score));
}

function eveningWeather(state: WorldState): EveningWeather {
  const w = state.weather.today;
  return w === 'storm' ? 'storm' : w === 'rain' ? 'rain' : 'fair';
}

/**
 * Whether a grown-up's evening tonight counts toward the evenings need and the evening's tally. One
 * rule for the two nights that do not: a storm keeps the whole town in, and a household kept in while
 * a raid's signs are out (P12B) is treated exactly as a storm night, unless they got somewhere after
 * all (the festival gathers everyone).
 */
export function eveningCounts(state: WorldState, r: Resident): boolean {
  if (eveningWeather(state) === 'storm') return false;
  if (keptIn(state, r) && arrivedTonight(state, r).length === 0) return false;
  return true;
}

/**
 * 21:00, as folk set off home: scores each grown-up's evening (eveningScore), moves the evenings
 * need a third of the way to it, keeps `Resident.evening` (this season's good evenings and the bond
 * heart) and adds the scores to `state.evenings.tonight`. An evening lost to weather, or kept in
 * while a raid's signs are out, does not count (eveningCounts).
 */
export function closeEvening(state: WorldState, _ctx: TickCtx): void {
  const P = content.places;
  const today = dayIndex(state.tick);
  const tonight = state.evenings.tonight;
  const counted = tonight.day === today;
  const weather = eveningWeather(state);
  if (counted) tonight.weather = weather;
  if (weather === 'storm') return;
  const cal = calendar(state.tick);
  const season = cal.year * 4 + cal.season;
  for (const r of state.residents) {
    // Every grown-up's evening counts, elders' too (their afternoon round's best stop, or the floor
    // for staying in): an elder left unscored kept a newcomer's 50 and passed the tiers' evenings.
    if (r.stage === 'child') continue;
    if (!eveningCounts(state, r)) continue;
    const score = eveningScore(state, r);
    const need = eveningsNeed(r);
    r.needs[EVENINGS_NEED] = Math.max(0, Math.min(100, need + Math.round((score - need) / P.needStepOneIn)));
    let ev = r.evening;
    if (!ev || ev.season !== season) ev = { score, day: today, good: 0, season };
    if (score >= P.goodEvening) ev.good++;
    if (ev.good >= P.goodForHeart && !ev.heart) {
      if (r.bond < P.heartsMax) addBond(state, r.id, 1, 'other');
      ev.heart = true;
    }
    ev.score = score;
    ev.day = today;
    r.evening = ev;
    if (counted) tonight.scoreSum += score;
  }
}

// --- P12B: homes that stay in while a raid's signs are out ---------------------------------------

/** A raid's signs are out (a raid is telegraphed, and the valley is not Peaceful). */
export function signsOut(state: WorldState): boolean {
  const r = state.threats.scheduled;
  return state.settings.threat !== 'peaceful' && r !== null && r.signs.length > 0;
}

/** A household judged to stay in: its door and how far it is from watched ground. */
export interface KeptHousehold {
  household: EntityId;
  door: number;
  distance: number;
}

function hasEvening(state: WorldState, h: Household): boolean {
  for (const id of h.members) {
    const r = findById(state.residents, id);
    if (r && isWorkingAge(r)) return true;
  }
  return false;
}

/**
 * The households that would stay in tonight, farthest from watched ground first (ties by household
 * id): those with a grown-up to go out whose door is over STAY_IN_DISTANCE tiles from ground the town
 * will watch tonight (WATCHED_TONIGHT), while a raid's signs are out; never more than STAY_IN_SHARE
 * of the town's housed households. A pure function of state at the tick it is read.
 */
export function stayInTonight(state: WorldState): KeptHousehold[] {
  if (!signsOut(state)) return [];
  let housed = 0;
  const out: KeptHousehold[] = [];
  for (const h of state.households) {
    const door = doorOf(state, h.homeId);
    if (door < 0) continue;
    housed++;
    if (!hasEvening(state, h)) continue;
    const distance = watchedDistance(state, door, WATCHED_TONIGHT, STAY_IN_DISTANCE);
    if (distance > STAY_IN_DISTANCE) out.push({ household: h.id, door, distance });
  }
  const most = Math.floor((housed * STAY_IN_SHARE) / 1000);
  if (out.length > most) {
    for (const k of out) k.distance = watchedDistance(state, k.door, WATCHED_TONIGHT, STAY_IN_RANK_LIMIT);
  }
  out.sort((a, b) => b.distance - a.distance || a.household - b.household);
  if (out.length > most) out.length = most;
  return out;
}

/**
 * 17:00, after the evening starts and before anyone plans (residents' index): the households that
 * stay in tonight (stayInTonight) get one `KEPT_IN` stop on each working-age member's round, planned
 * as the evening's, so nobody in them plans a round and the 21:00 score passes them by.
 */
export function keepDoorsShut(state: WorldState): void {
  if (eveningWeather(state) === 'storm') return;
  const day = dayIndex(state.tick);
  for (const k of stayInTonight(state)) {
    const h = findById(state.households, k.household);
    if (!h) continue;
    for (const id of h.members) {
      const r = findById(state.residents, id);
      if (!r || !isWorkingAge(r)) continue;
      if (r.roundDay !== day || !r.round) r.round = [];
      r.roundDay = day;
      r.roundEvening = r.round.length;
      r.round.push({
        place: KEPT_IN,
        kind: 'visit',
        tile: k.door,
        draw: 0,
        flags: RoundFlags.turnedAway,
        arrived: -1,
        at: tickOfDay(state.tick),
      });
    }
  }
}

/** "Mill Lane": the street a home stands on, or null. */
function streetName(state: WorldState, homeId: EntityId): string | null {
  const street = streetOfHome(state, homeId);
  return street ? shownName(street) : null;
}

/** Why the household's door is shut, for the inspector, while tonight's evening is on. */
export function keptInWhy(state: WorldState, r: Resident): string | null {
  const tod = tickOfDay(state.tick);
  const P = content.places;
  if (tod < P.eveningHour * HOUR || tod >= P.homeHour * HOUR || !keptIn(state, r)) return null;
  const h = findById(state.households, r.householdId);
  const street = h ? streetName(state, h.homeId) : null;
  return street
    ? `Staying in tonight, door bolted. This end of ${street} is a long way from a lantern, and there is talk of bandits.`
    : 'Staying in tonight, door bolted. It is a long way to a lantern from here, and there is talk of bandits.';
}

/**
 * The evening edition's line for the households kept in on the tally's evening, or null when none
 * were: how many, and the street most of them stand on.
 */
export function keptInLine(state: WorldState): EditionLine | null {
  const day = state.evenings.tonight.day;
  if (day < 0) return null;
  let n = 0;
  const byStreet = new Map<EntityId, number>();
  let byTile: Map<number, EntityId> | null = null;
  for (const h of state.households) {
    if (!householdKeptIn(state, h, day)) continue;
    n++;
    const street = streetOfHome(state, h.homeId, (byTile ??= streetsByTile(state)));
    if (street) byStreet.set(street.id, (byStreet.get(street.id) ?? 0) + 1);
  }
  if (n === 0) return null;
  let top: EntityId | undefined;
  let most = 0;
  for (const [id, c] of byStreet) {
    if (c > most || (c === most && top !== undefined && id < top)) {
      top = id;
      most = c;
    }
  }
  const street = top !== undefined ? findById(state.streets, top) : undefined;
  const count = numberWord(n);
  const first =
    n === 1
      ? 'One household kept its door shut.'
      : `${count[0]!.toUpperCase()}${count.slice(1)} households kept their doors shut.`;
  const second = street
    ? `The dark end of ${shownName(street)} is a long way from a lantern.`
    : 'The far doors are a long way from a lantern.';
  return { text: `${first} ${second}`, seats: [], refs: street ? [`street:${street.id}`] : [] };
}
