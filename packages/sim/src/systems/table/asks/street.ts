// Streets walked in the dark, and streets with nothing kind on them (docs/spec/23-two-at-the-table.md, 1).
// The Hearth's. The footfall layers know where people really went: the evening's, a few evenings running
// (halved each night), against the lanterns that burn; and the day's, against the charm of the road.
import { TABLE } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Ask, EntityId, Street, WorldState } from '../../../contracts';
import { findById } from '../../../state/entities';
import { shownName } from '../../../state/evenings';
import { streetTiles } from '../../places/streets';
import { litTiles } from '../../threats/api';
import { ask } from '../ask';
import { laidSince, pieceNear, piecesOpen, roomFor, tileRect, tilesRect, pieceToTake } from '../credit';
import { lineOf } from '../lines';
import { canSpend, PIECE_COINS } from '../means';
import { type AskSource, subjectOf } from '../source';

const S = MAP_SIZE;
/** How near a street a piece stands to be of it. */
const REACH = 2;

interface Stretch {
  street: Street;
  /** The tile the ask points at: the middle of what is dark, or of the street. */
  tile: number;
  /** Steps from it to its furthest tile. */
  radius: number;
  /** People on it: of an evening, or of a day. */
  n: number;
}

/** The middle one of some tiles in order, and how far the rest reach from it. */
function middle(tiles: readonly number[]): { tile: number; radius: number } {
  const tile = tiles[tiles.length >> 1]!;
  const x = tile % S;
  const z = (tile - x) / S;
  let radius = 1;
  for (const t of tiles) {
    const tx = t % S;
    radius = Math.max(radius, Math.abs(tx - x), Math.abs((t - tx) / S - z));
  }
  return { tile, radius };
}

/** The street most walked in the dark: its longest stretch with no lantern's light on it. */
function darkest(state: WorldState): Stretch | null {
  const eve = state.map.footfallEve;
  const lit = litTiles(state);
  let best: Stretch | null = null;
  for (const street of state.streets) {
    let run: number[] = [];
    let walked = 0;
    let most: number[] = [];
    let mostWalked = 0;
    const close = (): void => {
      if (run.length >= TABLE.darkTiles && walked * most.length > mostWalked * run.length) {
        most = run;
        mostWalked = walked;
      } else if (run.length >= TABLE.darkTiles && most.length === 0) {
        most = run;
        mostWalked = walked;
      }
      run = [];
      walked = 0;
    };
    for (const t of streetTiles(state, street)) {
      if (lit.has(t) || eve[t]! < TABLE.darkSteps) {
        close();
        continue;
      }
      run.push(t);
      walked += eve[t]!;
    }
    close();
    if (most.length === 0) continue;
    const n = Math.floor(mostWalked / most.length);
    if (best && best.n >= n) continue;
    best = { street, n, ...middle(most) };
  }
  return best;
}

/** The busiest street with nothing kind to look at along it. */
function barest(state: WorldState): Stretch | null {
  const day = state.map.footfallDay;
  const charm = state.map.charm;
  let best: Stretch | null = null;
  for (const street of state.streets) {
    const tiles = streetTiles(state, street);
    if (tiles.length < TABLE.darkTiles) continue;
    let walked = 0;
    let kind = 0;
    for (const t of tiles) {
      walked += day[t]!;
      kind += charm[t]!;
    }
    const n = Math.floor(walked / tiles.length);
    if (n < TABLE.bareSteps || kind >= TABLE.bareCharm * tiles.length) continue;
    if (best && best.n >= n) continue;
    best = { street, n, ...middle(tiles) };
  }
  return best;
}

export const streetAsks: AskSource = {
  id: 'street',
  asks(state) {
    const out: Ask[] = [];
    if (!canSpend(state, PIECE_COINS)) return out;
    const W = TABLE.weight;
    const dark = piecesOpen(state, 'lantern').length > 0 ? darkest(state) : null;
    if (dark && roomFor(state, 'lantern', tileRect(dark.tile), REACH)) {
      out.push(
        ask(state, {
          source: 'street',
          subject: `dark.${dark.street.id}`,
          lane: 'hearth',
          weight: W.dark + Math.min(W.darkMost, dark.n),
          words: 'street-dark',
          fills: [
            ['street', shownName(dark.street)],
            ['n', dark.n],
          ],
          ref: { kind: 'tile', tile: dark.tile, radius: dark.radius },
          take: pieceToTake(state, 'lantern'),
          about: 'light',
        }),
      );
    }
    const bare = barest(state);
    if (bare && roomFor(state, 'flower', tileRect(bare.tile), REACH + 2)) {
      out.push(
        ask(state, {
          source: 'street',
          subject: `bare.${bare.street.id}`,
          lane: 'hearth',
          weight: W.bare + Math.min(W.bareMost, Math.floor(bare.n / 4)),
          words: 'street-bare',
          fills: [
            ['street', shownName(bare.street)],
            ['n', bare.n],
            ['pieces', TABLE.barePieces],
          ],
          ref: { kind: 'street', id: bare.street.id },
          take: pieceToTake(state, 'flower'),
          about: 'charm',
          value: 0,
          target: TABLE.barePieces,
        }),
      );
    }
    return out;
  },
  look(state, key) {
    const [kind, id] = subjectOf(key).split('.') as [string, string];
    const street = findById(state.streets, Number(id) as EntityId);
    if (!street) return { standing: 'gone' };
    const line = lineOf(state, key);
    const at = tilesRect(streetTiles(state, street));
    if (kind === 'dark') {
      const laid = laidSince(
        state,
        line?.from ?? state.nextId,
        (d, def) => def.tags.includes('lantern') && pieceNear(d, at, REACH),
      );
      return laid.n > 0 ? { standing: 'done', by: laid.by } : { standing: 'open' };
    }
    const target = line?.target ?? TABLE.barePieces;
    const laid = laidSince(
      state,
      line?.from ?? state.nextId,
      (d, def) => (def.charm ?? []).some((c) => c.value > 0) && pieceNear(d, at, REACH),
    );
    const value = Math.min(target, laid.n);
    return value >= target
      ? { standing: 'done', value, target, by: laid.by }
      : { standing: 'open', value, target };
  },
};
