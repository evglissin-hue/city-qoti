// Places and the seats they have, or have not (docs/spec/23-two-at-the-table.md, 3): somebody on their
// feet for want of a seat, a place nobody came to, and a view with nowhere to look at it from.
import { content, WALK } from '@qoti/content';
import { MAP_SIZE, RoundFlags } from '../../../constants';
import type { Decor, Noticed, Place, Resident, WorldState } from '../../../contracts';
import { decorTileX, decorTileZ } from '../../../conditions/geo';
import { Water } from '../../../map/layers';
import { placeState, shownName } from '../../../state/evenings';
import { dayIndex, hourOf } from '../../economy/time';
import { placeById, placeDraw } from '../../places/api';
import { placeIndex } from '../../places';
import { stopNow } from '../../places/occupancy';
import { seatRoom } from '../../table/asks/seats';
import {
  laidSince,
  pieceNear,
  pieceToTake,
  roomFor,
  stepsFrom,
  tileRect,
  tilesFor,
  tilesRect,
} from '../../table/credit';
import { canSpend, PIECE_COINS } from '../../table/means';
import { placeWord } from '../../table/words';
import { neighborOf, type Along, type Found, type SightRule } from './along';

const S = MAP_SIZE;

const sits = (d: Decor): boolean => (content.decorById.get(d.def)?.seats ?? 0) > 0;

/** The places of the open air by the way, each with the step it is nearest to. */
function* placesBy(state: WorldState, a: Along): Generator<[Place, number]> {
  for (const p of placeIndex(state).places) {
    if (p.source !== 'site' && p.source !== 'seats') continue;
    const at = a.step[p.tile]!;
    if (at >= 0) yield [p, at];
  }
}

/** Two of the folk standing at a place, a couple or friends if there are any, else the first two. */
function pairOf(folk: readonly Resident[]): [Resident, Resident] | null {
  if (folk.length < 2) return null;
  for (const r of folk) {
    const mate = folk.find((o) => o.id === r.partner);
    if (mate) return [r, mate];
  }
  for (const r of folk) {
    const mate = folk.find((o) => r.friends.some((f) => f.id === o.id));
    if (mate) return [r, mate];
  }
  return [folk[0]!, folk[1]!];
}

export const stood: SightRule = {
  id: 'stood',
  find(state, a) {
    if (!canSpend(state, PIECE_COINS)) return [];
    const standing = new Map<string, Resident[]>();
    for (const r of state.residents) {
      if (r.stage === 'child' || !r.round || r.activity.kind !== 'leisure' || r.move) continue;
      const stop = stopNow(state, r);
      if (!stop || !(stop.flags & RoundFlags.standing)) continue;
      const list = standing.get(stop.place);
      if (list) list.push(r);
      else standing.set(stop.place, [r]);
    }
    if (standing.size === 0) return [];
    const out: Found[] = [];
    for (const [p, at] of placesBy(state, a)) {
      const pair = pairOf(standing.get(p.id) ?? []);
      const row = placeState(state, p.id);
      if (!pair || !row || !seatRoom(state, p)) continue;
      out.push({
        kind: 'stood',
        tile: p.tile,
        at,
        subject: p.id,
        more: Math.min(16, standing.get(p.id)!.length * 3),
        fills: [
          ['name', pair[0].given],
          ['other', pair[1].given],
          ['place', placeWord(shownName(row))],
        ],
        who: pair[0].id,
        n: standing.get(p.id)!.length,
        ref: { kind: 'place', id: p.id },
        take: () => pieceToTake(state, 'seat'),
      });
    }
    return out;
  },
  right(state, s) {
    const at = tileRect(s.tile);
    const place = placeById(state, s.subject);
    const laid = laidSince(
      state,
      s.from,
      (d) => sits(d) && (pieceNear(d, at, WALK.by) || (place?.members.includes(d.id) ?? false)),
    );
    return laid.n > 0 ? { by: laid.by } : null;
  },
};

/** Evenings begun since the one a thing was noticed on: how many entries of a place's rows are new. */
function eveningsSince(state: WorldState, s: Noticed): number {
  const begun = hourOf(state.tick) >= content.places.eveningHour ? 0 : 1;
  return Math.max(0, dayIndex(state.tick) - s.day - begun);
}

/** What has been put by a place since to give folk a reason to come: a light, something in flower, a tree. */
function kindlyLaid(state: WorldState, s: Noticed, place: Place): ReturnType<typeof laidSince> {
  const at = tilesRect(place.tiles);
  return laidSince(
    state,
    s.from,
    (d, def) =>
      ((def.charm ?? []).some((c) => c.value > 0) || def.tags.includes('lantern')) && pieceNear(d, at, 1),
  );
}

export const quiet: SightRule = {
  id: 'quiet',
  find(state, a) {
    const out: Found[] = [];
    if (!canSpend(state, PIECE_COINS)) return out;
    const today = dayIndex(state.tick);
    for (const [p, at] of placesBy(state, a)) {
      const row = placeState(state, p.id);
      if (!row || p.seats - p.childSeats < 1 || today - row.firstDay < WALK.emptyEvenings) continue;
      // Tonight's entry stands last, and nobody has come to it yet either.
      const last = row.visitors.slice(-(WALK.emptyEvenings + 1));
      if (last.length <= WALK.emptyEvenings || last.some((n) => n > 0)) continue;
      if ((row.guests?.[row.guests.length - 1] ?? 0) > 0) continue;
      const lit = p.parts.lit > 0;
      // Nobody is asked to make more of a place that has no room left for it.
      const room = tilesFor(state, lit ? 'flower' : 'lantern', tilesRect(p.tiles), 1, WALK.quietPieces);
      if (room < WALK.quietPieces) continue;
      out.push({
        kind: 'quiet',
        tile: p.tile,
        at,
        subject: p.id,
        more: Math.min(14, today - row.firstDay),
        fills: [['place', placeWord(shownName(row))]],
        who: neighborOf(state, p.tile),
        n: placeDraw(state, p),
        ref: { kind: 'place', id: p.id },
        take: () => pieceToTake(state, lit ? 'flower' : 'lantern'),
      });
    }
    return out;
  },
  right(state, s) {
    const place = placeById(state, s.subject);
    if (!place) return null;
    const laid = kindlyLaid(state, s, place);
    const row = placeState(state, place.id);
    const since = eveningsSince(state, s);
    if (row && since > 0 && row.visitors.slice(-since).some((n) => n > 0)) return { by: laid.by };
    if (laid.n >= WALK.quietPieces) return { by: laid.by };
    return laid.n > 0 && placeDraw(state, place) >= (s.n ?? 0) + WALK.drawUp ? { by: laid.by } : null;
  },
  count(state, s) {
    const place = placeById(state, s.subject);
    return [place ? Math.min(WALK.quietPieces, kindlyLaid(state, s, place).n) : 0, WALK.quietPieces];
  },
  gone: (state, s) => !placeById(state, s.subject),
};

/** Water to look at from a tile: how much of it lies near, and what it is called. */
function waterBy(state: WorldState, tile: number): { n: number; name: string } {
  const water = state.map.water;
  const x = tile % S;
  const z = (tile - x) / S;
  const R = WALK.viewWater;
  let n = 0;
  let river = 0;
  for (let dz = -R; dz <= R; dz++)
    for (let dx = -R; dx <= R; dx++) {
      const tx = x + dx;
      const tz = z + dz;
      if (tx < 0 || tz < 0 || tx >= S || tz >= S) continue;
      const w = water[tz * S + tx]!;
      if (w === Water.none) continue;
      n++;
      if (w === Water.river || w === Water.riverDeep) river++;
    }
  return { n, name: river * 2 >= n ? 'river' : 'water' };
}

/** Tiles of water near enough to be worth sitting down for. */
const ENOUGH_WATER = 9;

export const view: SightRule = {
  id: 'view',
  find(state, a) {
    if (!canSpend(state, PIECE_COINS)) return [];
    const seats = state.decor.filter(sits);
    let best: { at: number; tile: number; n: number; name: string } | null = null;
    for (let i = 0; i < a.way.length; i += 2) {
      const tile = a.way[i]!;
      if (state.map.water[tile]) continue; // On the bridge itself nobody puts a bench.
      const w = waterBy(state, tile);
      if (w.n < ENOUGH_WATER || (best && w.n <= best.n)) continue;
      if (seats.some((d) => stepsFrom(d, tile) <= WALK.viewSeat)) continue;
      if (!roomFor(state, 'seat', tileRect(tile), 2)) continue;
      best = { at: i, tile, ...w };
    }
    if (!best) return [];
    return [
      {
        kind: 'view',
        tile: best.tile,
        at: best.at,
        subject: `tile:${best.tile}`,
        more: Math.min(16, best.n - ENOUGH_WATER),
        fills: [['water', best.name]],
        who: neighborOf(state, best.tile),
        ref: { kind: 'tile', tile: best.tile, radius: 3 },
        take: () => pieceToTake(state, 'seat'),
      },
    ];
  },
  right(state, s) {
    const x = s.tile % S;
    const z = (s.tile - x) / S;
    const laid = laidSince(
      state,
      s.from,
      (d) => sits(d) && Math.max(Math.abs(decorTileX(d) - x), Math.abs(decorTileZ(d) - z)) <= WALK.by + 1,
    );
    return laid.n > 0 ? { by: laid.by } : null;
  },
};
