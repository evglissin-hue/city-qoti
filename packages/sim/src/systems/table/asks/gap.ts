// A gap the town wrote itself (docs/spec/23-two-at-the-table.md, 1; 19-evenings.md, Gaps). Its lane is the
// gap's. The gap closes of an evening, when folk have really come; the card is done when the thing that
// closes it has been put down, since that is the part that was yours. A gap whose remedy is already
// standing there waits for its evening and is not asked about again.
import { content, TABLE } from '@qoti/content';
import { GOOD_FAMILIES } from '../../../constants';
import type { Ask, AskRef, AskTool, EntityId, Gap, Place, WorldState } from '../../../contracts';
import { decorTileX, decorTileZ } from '../../../conditions/geo';
import { findById } from '../../../state/entities';
import { placeState, shownName } from '../../../state/evenings';
import { hasTag } from '../../../state/zones';
import { outletName } from '../../../view/gaps';
import { darkDoorFront, darkDoorStore, doorLanternSeats, doorWatched } from '../../gaps/darkDoor';
import { gapAchievable } from '../../gaps/achievable';
import { treatsOnShelf } from '../../market/round';
import { doorTile } from '../../movement/api';
import { placeById } from '../../places/api';
import { streetDistance } from '../../places/streets';
import { shortGapWords } from '../../supplies/gapChecks';
import { ask } from '../ask';
import {
  buildingNear,
  type Doing,
  laidSince,
  pieceNear,
  raisedSince,
  roomFor,
  stepsFrom,
  tileRect,
  pieceToTake,
} from '../credit';
import { lineOf } from '../lines';
import { canSpend, fitsNear, PIECE_COINS, plotNear, zonedNear, zoneOpen } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';
import { countWord, type Fills, placeWord } from '../words';

const TREATS = GOOD_FAMILIES.indexOf('treats');

/** What a gap comes to on the card: its words, what it is about, and what counts as done. */
interface Reading {
  words: string;
  lever?: string;
  about: string;
  fills: Fills;
  ref: AskRef;
  take?: AskTool | null;
  base?: number;
}

function buildingOf(state: WorldState, gap: Gap) {
  return findById(state.buildings, Number(gap.subject.slice('building:'.length)));
}

function streetOf(state: WorldState, gap: Gap) {
  return findById(state.streets, Number(gap.subject.slice('street:'.length)));
}

function named(state: WorldState, gap: Gap): string {
  const row = placeState(state, gap.subject);
  return row ? placeWord(shownName(row)) : 'that corner';
}

/** Seats laid since `from` within the evening's reach of whatever the gap is about. */
function seatsFor(state: WorldState, gap: Gap, from: EntityId): Doing {
  if (gap.kind === 'nobodyPasses') {
    const b = buildingOf(state, gap);
    if (!b) return { n: 0, by: [] };
    const door = doorTile(b);
    return laidSince(
      state,
      from,
      (d, def) => (def.seats ?? 0) > 0 && stepsFrom(d, door) <= content.places.placeNearShopRadius,
    );
  }
  const street = streetOf(state, gap);
  if (!street) return { n: 0, by: [] };
  return laidSince(
    state,
    from,
    (d, def) =>
      (def.seats ?? 0) > 0 &&
      streetDistance(state, street, decorTileX(d), decorTileZ(d)) <= content.places.radius,
  );
}

/** Outlets put down since `from` within reach of the place, sites and all. */
function outletsFor(state: WorldState, place: Place, from: EntityId): Doing {
  const at = tileRect(place.tile);
  return raisedSince(
    state,
    from,
    (b, def) =>
      hasTag(b, 'outlet') && !hasTag(b, 'storehouse') && buildingNear(b, def, at, content.places.serveRadius),
  );
}

/** What the card would say of a gap, or null when it is no business of today's. */
function read(state: WorldState, gap: Gap): Reading | null {
  switch (gap.kind) {
    case 'nothingToSell': {
      const place = placeById(state, gap.subject);
      if (!place) return null;
      const ref: AskRef = { kind: 'place', id: place.id };
      const fills: Fills = [
        ['place', named(state, gap)],
        ['n', gap.n],
      ];
      const bare = place.outlets
        .map((id) => findById(state.buildings, id))
        .find((b) => b && !treatsOnShelf(state, b));
      if (place.outlets.length > 0) {
        // Somebody sells here, and had nothing on the shelf: that is the carrier's business, or a maker's.
        if (!bare || state.carrier.families[TREATS]!.rule === 'always') return null;
        return {
          words: 'gap-empty-shelf',
          about: 'treats',
          fills: [...fills, ['shop', outletName(state, bare)]],
          ref: { kind: 'panel', panel: 'balances', page: 'treats' },
        };
      }
      // Somewhere within three steps for one or the other, or there is nothing to be done here.
      const at = tileRect(place.tile);
      const shops = zoneOpen(state, 'shops') && plotNear(state, at, content.places.serveRadius);
      if (!shops && !fitsNear(state, 'market-stall', at, content.places.serveRadius)) return null;
      if (outletsFor(state, place, gap.id).n > 0) return null;
      return {
        words: 'gap-nothing',
        lever: shops ? 'gap-nothing' : 'gap-nothing-hamlet',
        about: 'selling',
        fills,
        ref,
        take: shops ? { tool: 'zone', variant: 'shops' } : { tool: 'building', variant: 'market-stall' },
        base: zonedNear(state, 'shops', tileRect(place.tile), content.places.serveRadius),
      };
    }
    case 'nobodyPasses': {
      const b = buildingOf(state, gap);
      if (!b || seatsFor(state, gap, gap.id).n > 0) return null;
      const near = content.places.placeNearShopRadius;
      if (!canSpend(state, PIECE_COINS) || !roomFor(state, 'seat', tileRect(doorTile(b)), near)) return null;
      return {
        words: 'gap-nobody',
        about: 'seats',
        fills: [
          ['shop', outletName(state, b)],
          ['folk', gap.n <= 0 ? 'nobody' : gap.n === 1 ? 'one soul' : `${countWord(gap.n)} people`],
        ],
        ref: { kind: 'building', id: b.id },
        take: pieceToTake(state, 'seat'),
      };
    }
    case 'nowhereToGo': {
      const street = streetOf(state, gap);
      if (!street || seatsFor(state, gap, gap.id).n > 0 || !canSpend(state, PIECE_COINS)) return null;
      if (!roomFor(state, 'seat', tileRect(street.anchor), 6)) return null;
      return {
        words: 'gap-nowhere',
        about: 'seats',
        fills: [
          ['street', shownName(street)],
          ['n', gap.n],
        ],
        ref: { kind: 'street', id: street.id },
        take: pieceToTake(state, 'seat'),
      };
    }
    case 'shortOfSupplies': {
      const words = shortGapWords(state, gap);
      const good = content.goods.find((g) => g.label === words.good);
      if (!good) return null;
      const family = GOOD_FAMILIES.indexOf(good.family as (typeof GOOD_FAMILIES)[number]);
      const terms = state.carrier.families[family];
      // Told to buy for places already, or kept first: it is on its way.
      if (
        !terms ||
        (terms.places && terms.rule !== 'never') ||
        placeState(state, gap.subject)?.priority === 'keep'
      )
        return null;
      return {
        words: 'gap-supplies',
        about: 'supplies',
        fills: [
          ['place', named(state, gap)],
          ['n', gap.n],
          ['good', gap.n === 1 && words.good.endsWith('s') ? words.good.slice(0, -1) : words.good],
          ['when', words.when],
        ],
        ref: { kind: 'panel', panel: 'balances', page: good.family },
      };
    }
    case 'darkDoor': {
      const store = darkDoorStore(state, gap.subject);
      if (!store || doorWatched(state, darkDoorFront(store)) || !canSpend(state, PIECE_COINS)) return null;
      if (!roomFor(state, 'lantern', tileRect(darkDoorFront(store)), 1)) return null;
      return {
        words: 'gap-dark-door',
        about: 'light',
        fills: [['shop', outletName(state, store)]],
        ref: { kind: 'building', id: store.id },
        take: pieceToTake(state, 'lantern'),
      };
    }
    default:
      return null;
  }
}

/** Whether what the gap wanted has been put there since the line was dealt. */
function deed(state: WorldState, gap: Gap, key: string): AskLook | null {
  const line = lineOf(state, key);
  if (!line) return null;
  const done = (d: Doing): AskLook | null => (d.n > 0 ? { standing: 'done', by: d.by } : null);
  switch (gap.kind) {
    case 'nothingToSell': {
      const place = placeById(state, gap.subject);
      if (!place) return { standing: 'gone' };
      if (line.about === 'treats') {
        const shelf = place.outlets.some((id) => {
          const b = findById(state.buildings, id);
          return !!b && treatsOnShelf(state, b);
        });
        return shelf || state.carrier.families[TREATS]!.rule === 'always' ? { standing: 'done' } : null;
      }
      const raised = done(outletsFor(state, place, line.from));
      if (raised) return raised;
      const zoned = zonedNear(state, 'shops', tileRect(place.tile), content.places.serveRadius);
      return zoned > (line.base ?? 0) ? { standing: 'done' } : null;
    }
    case 'nobodyPasses':
    case 'nowhereToGo':
      return done(seatsFor(state, gap, line.from));
    case 'shortOfSupplies': {
      const row = placeState(state, gap.subject);
      if (row?.priority === 'keep') return { standing: 'done' };
      const page = line.ref?.kind === 'panel' ? line.ref.page : undefined;
      const terms = state.carrier.families[GOOD_FAMILIES.indexOf(page as (typeof GOOD_FAMILIES)[number])];
      return terms?.places && terms.rule !== 'never' ? { standing: 'done' } : null;
    }
    case 'darkDoor': {
      const store = darkDoorStore(state, gap.subject);
      if (!store) return { standing: 'gone' };
      const front = darkDoorFront(store);
      if (doorWatched(state, front)) return { standing: 'done', by: doorLanternSeats(state, front) };
      // Hung by day, it lights at dusk: the hanging is the deed.
      const near = tileRect(front);
      return done(
        laidSince(state, line.from, (d, def) => def.tags.includes('lantern') && pieceNear(d, near, 1)),
      );
    }
    default:
      return null;
  }
}

/** How many of the heaviest gaps are read each morning: the rest have no chance of a line. */
const READ = 6;

export const gapAsks: AskSource = {
  id: 'gap',
  asks(state) {
    const W = TABLE.weight;
    const open = state.gaps.open
      .map((gap) => ({ gap, weight: W.gap + Math.min(W.gapMost, gap.n) }))
      .sort((a, b) => b.weight - a.weight || a.gap.id - b.gap.id)
      .slice(0, READ);
    const out: Ask[] = [];
    for (const { gap, weight } of open) {
      if (!gapAchievable(state, gap.kind)) continue;
      const r = read(state, gap);
      if (!r) continue;
      out.push(
        ask(state, {
          source: 'gap',
          subject: gap.id,
          lane: content.gapByKind.get(gap.kind)?.lane ?? 'hearth',
          weight,
          words: r.words,
          ...(r.lever !== undefined && { lever: r.lever }),
          fills: r.fills,
          ref: r.ref,
          ...(r.take && { take: r.take }),
          about: r.about,
          ...(r.base !== undefined && { base: r.base }),
        }),
      );
    }
    return out;
  },
  look(state, key) {
    const id = Number(subjectOf(key));
    const gap = findById(state.gaps.open, id);
    if (gap) return deed(state, gap, key) ?? { standing: 'open' };
    const closed = state.gaps.closed.find((g) => g.id === id);
    return closed?.closers ? { standing: 'done', by: closed.closers } : { standing: 'gone' };
  },
};
