// Guests coming and going (docs/build/i4-wave-notes.md, Ruling 38). At the arrival hour guests come to
// the valley gate and take rooms: how many from renown's level, the season (summer most), an Old Town
// and a printing press standing, never more than the rooms free; none while the pass is closed or a
// raid's signs are out. Each stays one to three nights and leaves at the leaving hour. Everything is
// chosen by a hash of the seed, the day and the inn: no RNG stream is drawn.
import { content } from '@qoti/content';
import type { Guest, WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { findById } from '../../state/entities';
import { seasonAt } from '../../state/seasons';
import { passClosed } from '../carrier/api';
import { dayIndex } from '../economy/time';
import { mix } from '../growth/desirability';
import { signsOut } from '../residents/evening';
import { printingPressStands } from '../steam/api';
import { bend } from '../effects/api';
import { guestsAt, guestsOpen, innsStanding, roomsOfDef } from './inns';

const T = content.tourism;

/** The pattern whose site brings more guests. */
export const OLD_TOWN = 'old-town';

/** A word for the day's choices, from the seed and the day. */
export function dayWord(state: WorldState, day = dayIndex(state.tick)): number {
  return cyrb128(`${state.seed}:guests:${day}`)[0]! >>> 0;
}

/** True while an Old Town stands (a pattern site). */
function oldTownStands(state: WorldState): boolean {
  for (const s of state.hearth.sites) if (s.pattern === OLD_TOWN) return true;
  return false;
}

/** True while no guest sets out for the valley: the pass is closed, a raid's signs are out or a raid is on. */
export function roadShut(state: WorldState): boolean {
  return passClosed(state) || signsOut(state) || state.raid !== null;
}

/**
 * Guests who would come today, before rooms: renown's level, more with an Old Town and a printing
 * press, times the season's share and what the town's rules do to it. The part of a guest left over
 * comes on that share of days, by the day's word.
 */
export function arrivalsToday(state: WorldState): number {
  if (!guestsOpen(state) || roadShut(state)) return 0;
  const byRenown = T.arrivalsByRenown;
  const level = Math.max(0, Math.min(byRenown.length - 1, state.renown.level));
  let base = byRenown[level] ?? 0;
  if (oldTownStands(state)) base += T.oldTownMore;
  if (printingPressStands(state)) base += T.pressMore;
  if (base <= 0) return 0;
  const permille = bend(state, 'guests', base * (T.seasonPermille[seasonAt(state.tick).season] ?? 1000));
  const whole = Math.floor(permille / 1000);
  const part = permille - whole * 1000;
  return whole + (mix(dayWord(state), 1) % 1000 < part ? 1 : 0);
}

/** The first night a guest no longer stays: they leave on this day's morning. */
export function leavesOn(g: Guest): number {
  return g.arrived + g.nights;
}

/**
 * The arrival hour: today's guests take the rooms free, an inn at a time in the day's order of the
 * inns (a hash of the day and the inn), so two inns share the guests. Returns how many came.
 */
export function arrive(state: WorldState): number {
  const want = arrivalsToday(state);
  if (want <= 0) return 0;
  const inns = innsStanding(state);
  if (inns.length === 0) return 0;
  const day = dayIndex(state.tick);
  const word = dayWord(state, day);
  const order = inns
    .map((b) => ({ id: b.id, free: roomsOfDef(b.def) - guestsAt(state, b.id), key: mix(word, b.id) }))
    .sort((a, b) => a.key - b.key || a.id - b.id);
  const t = state.tourism;
  const span = Math.max(1, T.nightsMax - T.nightsMin + 1);
  let came = 0;
  while (came < want) {
    let took = false;
    for (const inn of order) {
      if (came >= want) break;
      if (inn.free <= 0) continue;
      inn.free -= 1;
      const id = t.next++;
      // Ids only grow, so the list stays sorted by id.
      t.guests.push({
        id,
        inn: inn.id,
        arrived: day,
        nights: T.nightsMin + (mix(word, id) % span),
        stops: [],
      });
      came += 1;
      took = true;
    }
    if (!took) break;
  }
  t.season.guests += came;
  return came;
}

/**
 * The leaving hour: guests whose nights are done go by the gate, and those who stay on put last
 * night's stops behind them. A guest whose inn no longer stands leaves at any hour (`leaveLostInns`).
 * Returns how many left.
 */
export function leave(state: WorldState): number {
  const t = state.tourism;
  const day = dayIndex(state.tick);
  const before = t.guests.length;
  if (before === 0) return 0;
  t.guests = t.guests.filter((g) => leavesOn(g) > day);
  for (const g of t.guests) if (g.stops.length > 0) g.stops = [];
  return before - t.guests.length;
}

/** Guests whose inn was pulled down (or is no longer built) go at once. Returns how many. */
export function leaveLostInns(state: WorldState): number {
  const t = state.tourism;
  let lost = 0;
  for (const g of t.guests) {
    const inn = findById(state.buildings, g.inn);
    if (!inn || inn.stage !== 'built' || roomsOfDef(inn.def) <= 0) lost++;
  }
  if (lost === 0) return 0;
  t.guests = t.guests.filter((g) => {
    const inn = findById(state.buildings, g.inn);
    return !!inn && inn.stage === 'built' && roomsOfDef(inn.def) > 0;
  });
  return lost;
}
