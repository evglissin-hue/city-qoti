// The Players Are Coming: six of them, on the second day. They play four evenings wherever most folk went
// the night before; whoever of them had a bed plays the better for it; and they eat, and keep the houses
// round the stage awake.
import { content, handWords } from '@qoti/content';
import { TICKS_PER_DAY } from '../../../constants';
import type { Place, Undertaken, WorldState } from '../../../contracts';
import { rngFromSeed } from '../../../rng/streams';
import { findById } from '../../../state/entities';
import { fillText, residentName } from '../../../view/hamlet';
import { moveResident } from '../../movement/api';
import { addMoodModifier } from '../../residents/api';
import { createHousehold } from '../../residents/generate';
import { gateTile } from '../../residents/lifecycle';
import { doorOf, vacantHomes } from '../../residents/places';
import { announceHousehold, announceResident, announceTown } from '../../residents/records';
import { guestsAt, innsStanding, roomsOfDef } from '../../tourism/inns';
import { takeFood } from '../larder';
import {
  companies,
  homeDoor,
  lastCrowd,
  manhattan,
  openPlaces,
  placeName,
  placeOf,
  record,
  seasonNow,
  seatsAt,
  visitorsAt,
  withSeats,
} from '../measure';
import { countEvening, drawAt } from './crowd';
import type { CardRule } from './rule';

/**
 * `data`: how big a full house is, the day one was last counted, how many had a bed last night, and the
 * seats within earshot of the stage on the morning it was first set up there.
 */
const FOLK = 0;
const HELD = 1;
const BEDS = 2;
const SEATS = 3;
/** The hour they set up, and the hour they sit down to breakfast. */
const SETS_UP = 6;
const EATS = 7;
/** The hour it is over and the street has not slept. */
const OVER = 23;

/** A home puts one of them up when it has a bed to spare and is glad of the company. */
const GLAD = 72;

/** Beds in town for somebody passing through: an empty home, a room at an inn, a spare bed in a glad house. */
export function spareBeds(state: WorldState): number {
  let n = 0;
  for (const v of vacantHomes(state)) n += v.residents;
  for (const inn of innsStanding(state)) n += Math.max(0, roomsOfDef(inn.def) - guestsAt(state, inn.id));
  for (const h of state.households) {
    const home = findById(state.buildings, h.homeId);
    const room = home ? (content.buildingById.get(home.def)?.housing?.residents ?? 0) : 0;
    if (h.members.length >= room || h.members.length === 0) continue;
    let mood = 0;
    for (const id of h.members) mood += findById(state.residents, id)?.mood ?? 0;
    if (mood / h.members.length >= GLAD) n++;
  }
  return n;
}

function playing(state: WorldState, n: Readonly<Record<string, number>>): boolean {
  const { day, today } = seasonNow(state);
  return day >= n.from! && day <= n.to! && today > (state.hand.season?.laid ?? today);
}

/** Where most folk went on the last evening. */
function stage(state: WorldState): Place | undefined {
  let best: Place | undefined;
  let most = -1;
  for (const c of companies(state)) {
    if (c.place.id.startsWith('ice:')) continue;
    let n = 0;
    for (const p of c.all) n += lastCrowd(state, p.id);
    if (n > most) {
      most = n;
      best = c.place;
    }
  }
  return best;
}

/** Steps from the stage that the words still carry. */
const EARSHOT = 4;

/** The house: everywhere within earshot, whoever's bench it is. */
export function house(state: WorldState, stage: Place | undefined): Place[] {
  if (!stage) return [];
  return openPlaces(state).filter(
    (p) => p.id === stage.id || [p.tile, ...p.tiles].some((t) => manhattan(t, stage.tile) <= EARSHOT),
  );
}

/** Sets the stage where most folk went last, and counts what there is to sit on. */
function setUp(state: WorldState, u: Undertaken): void {
  const at = stage(state);
  if (!at || at.id === u.place) return;
  u.place = at.id;
  u.data[SEATS] = seatsAt(house(state, at));
}

/** Seats put out for them since. */
function putOut(state: WorldState, u: Pick<Undertaken, 'data' | 'place'>): number {
  return Math.max(0, seatsAt(house(state, placeOf(state, u.place))) - (u.data[SEATS] ?? 0));
}

export const players: CardRule = {
  ask(state, def) {
    const best = record(state);
    const at = stage(state);
    if (!at || best < 6) return null;
    const folk = Math.max(best + def.n.more!, Math.round((best * def.n.percent!) / 100));
    return {
      target: def.n.shows!,
      data: [Math.max(def.n.least!, Math.min(def.n.most!, folk)), -1, 0, seatsAt(house(state, at))],
      place: at.id,
    };
  },
  hour(state, _ctx, u, def, hour) {
    const n = def.n;
    if (!playing(state, n)) {
      // Before they come, the card says where they would play if it were tonight.
      if (hour === SETS_UP && seasonNow(state).day < n.from!) setUp(state, u);
      return;
    }
    if (hour === SETS_UP || !placeOf(state, u.place)) {
      setUp(state, u);
      u.data[BEDS] = Math.min(n.players!, spareBeds(state));
    }
    if (hour === EATS) takeFood(state, n.food!);
    const at = placeOf(state, u.place);
    if (!at) return;
    const full = visitorsAt(state, house(state, at)) >= u.data[FOLK]!;
    countEvening(state, u, HELD, full && putOut(state, u) >= n.seats!);
    if (hour !== OVER) return;
    for (const r of state.residents) {
      const door = homeDoor(state, r);
      if (door >= 0 && manhattan(door, at.tile) <= n.near!)
        addMoodModifier(state, r.id, { kind: 'players', value: n.cross!, ticks: TICKS_PER_DAY });
    }
  },
  bends(state, u, def) {
    const at = playing(state, def.n) ? placeOf(state, u.place) : undefined;
    return at && u.data[BEDS]! > 0 ? drawAt(withSeats(state, at), def.n.bed! * u.data[BEDS]!) : [];
  },
  words: (state, u, def) => [
    ['folk', String(u.data[FOLK])],
    ['near', String(def.n.near)],
    ['place', placeName(state, u.place)],
    ['out', String(Math.min(def.n.seats!, putOut(state, u)))],
    ['seats', String(def.n.seats)],
    ['beds', String(Math.min(def.n.players!, playing(state, def.n) ? u.data[BEDS]! : spareBeds(state)))],
    ['players', String(def.n.players)],
  ],
  // One of them stays, when there is a home standing empty.
  stays(state, ctx, u) {
    const home = vacantHomes(state)[0]?.building;
    if (!home) return false;
    // A generator of its own, seeded as an arrival wave's is, so nobody else's dice move.
    const rng = rngFromSeed(`${state.seed}@${state.tick}`, 'players');
    const { household, members } = createHousehold(state, rng, {
      species: content.species[rng.int(content.species.length)]!.id,
      stages: ['adult'],
      homeId: home.id,
      tile: gateTile(state),
      inside: 0,
      activity: { kind: 'arrive' },
    });
    const r = members[0]!;
    if (!r.traits.includes('artistic')) r.traits = [r.traits[0]!, 'artistic'];
    r.bond = 1;
    u.who = [r.id];
    moveResident(state, r, doorOf(state, home.id), 'arrive');
    announceResident(state, ctx, r);
    announceHousehold(state, ctx, household.id, true);
    announceTown(state, ctx);
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillText(handWords.stayed, [['name', residentName(r)]]),
    });
    return true;
  },
};
