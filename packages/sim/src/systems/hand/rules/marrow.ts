// The Marrow: it grows by night, and goes by how its gardener is, who came to look at it and whether there
// was any noise. Folk like to see how it is getting on.
import { handWords } from '@qoti/content';
import type { Place, Resident, WorldState } from '../../../contracts';
import { PLACE_EVENINGS } from '../../../constants';
import { roll } from '../../../rng/roll';
import { findById } from '../../../state/entities';
import { crowdsLately, homeDoor, livedIn, manhattan, openPlaces, roomWithin, seasonNow } from '../measure';
import { drawAt, EVENING_OVER, visitsTo } from './crowd';
import type { CardRule } from './rule';

/** `data`: what it put on last night, and what it had to say about it (an index into `REASONS`). */
const GAIN = 0;
const WHY = 1;
const REASONS = ['well', 'loud', 'cross', 'alone'] as const;
/** A garden wants neighbors within sight of it, or nobody would come and look. */
const NEIGHBORS = 4;
const SIGHT = 9;

/** Places near enough to the garden to be somewhere to look at it from. */
function around(state: WorldState, door: number, near: number): Place[] {
  return door < 0 ? [] : openPlaces(state).filter((p) => manhattan(p.tile, door) <= near);
}

/** Visits of an evening to anywhere near enough to look at it from, as the last few have gone. */
function passing(state: WorldState, open: readonly Place[], door: number, near: number): number {
  let n = 0;
  for (const p of open) if (manhattan(p.tile, door) <= near) n += crowdsLately(state, p.id);
  return n / PLACE_EVENINGS;
}

/** Steps from the door that seats would be handy. */
const HANDY = 3;

/**
 * Somebody with neighbors, somewhere quiet that few folk pass of an evening, with ground by the door for a
 * seat or two: green-fingered if there is one such, else as the seed has it.
 */
function gardener(state: WorldState, n: Readonly<Record<string, number>>): Resident | undefined {
  const doors = livedIn(state);
  const open = openPlaces(state);
  const { index } = seasonNow(state);
  /** Whether a garden behind this door would do: asked once a door, however many live behind it. */
  const known = new Map<number, boolean>();
  const suits = (door: number): boolean => {
    if ((state.map.charmNoise[door] ?? 0) >= n.noise! || passing(state, open, door, n.near!) > n.few!)
      return false;
    let near = 0;
    for (const d of doors) if (d !== door && manhattan(d, door) <= SIGHT) near++;
    return near >= NEIGHBORS && roomWithin(state, 'bench', door, HANDY);
  };
  let best: Resident | undefined;
  let most = -1;
  for (const r of state.residents) {
    if (r.stage === 'child' || r.activity.kind === 'arrive') continue;
    const door = homeDoor(state, r);
    if (door < 0) continue;
    const fits = known.get(door) ?? suits(door);
    known.set(door, fits);
    if (!fits) continue;
    const lot = roll(state, 'marrow', 1000, index, r.id) + (r.traits.includes('green-fingered') ? 2000 : 0);
    if (lot > most) {
      most = lot;
      best = r;
    }
  }
  return best;
}

/** What it put on last night and why no more, or that it has not had a night yet. */
function lastNight(gain: number, why: number, grown: boolean): string {
  if (!grown && gain === 0) return handWords.marrow.first;
  return handWords.marrow.night
    .replace('{gain}', gain > 0 ? String(gain) : 'nothing')
    .replace('{lack}', handWords.marrow[REASONS[why]!]);
}

export const marrow: CardRule = {
  ask(state, def) {
    const who = gardener(state, def.n);
    return who ? { target: def.n.pounds!, data: [0, 0], who: [who.id] } : null;
  },
  begin(_state, _ctx, u, def) {
    u.value = def.n.start!;
  },
  hour(state, _ctx, u, def, hour) {
    const n = def.n;
    if (!findById(state.residents, u.who?.[0] ?? 0)) {
      const next = gardener(state, n);
      if (next) u.who = [next.id];
    }
    if (hour !== EVENING_OVER) return;
    const who = findById(state.residents, u.who?.[0] ?? 0);
    const door = who ? homeDoor(state, who) : -1;
    if (!who || door < 0) return;
    const happy = who.mood >= n.mood!;
    const folk = visitsTo(state, around(state, door, n.near!));
    const loud = (state.map.charmNoise[door] ?? 0) >= n.noise!;
    const company = Math.min(n.folkMost!, Math.floor(folk / n.folk!));
    const gain = Math.max(0, n.base! + (happy ? n.happy! : 0) + company + (loud ? n.loud! : 0));
    u.value += gain;
    u.data[GAIN] = gain;
    u.data[WHY] = loud ? 1 : !happy ? 2 : company < n.folkMost! / 2 ? 3 : 0;
  },
  bends(state, u, def) {
    const who = findById(state.residents, u.who?.[0] ?? 0);
    return who ? drawAt(around(state, homeDoor(state, who), def.n.near!), def.n.draw!) : [];
  },
  words(state, u, def) {
    const who = findById(state.residents, u.who?.[0] ?? 0);
    return [
      ['family', who?.family ?? 'back'],
      ['near', String(def.n.near)],
      ['night', lastNight(u.data[GAIN] ?? 0, u.data[WHY] ?? 0, (u.value ?? 0) > def.n.start!)],
    ];
  },
};
