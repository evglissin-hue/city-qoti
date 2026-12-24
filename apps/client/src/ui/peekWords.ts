// What the ground says when the pointer rests on it with the inspect tool in hand: a road, a
// zoned lot, a field, water, a tree, a decor piece or a note. A heading and one or two short lines,
// warm and dry. Pure functions of the Mirror, so every kind is tested.
import { content } from '@qoti/content';
import { Flags, MAP_SIZE, Road, Terrain, treeStage, Water } from '@qoti/sim';
import { treeDefAt } from '../render/treeTable';
import type { Mirror } from '../state/mirror';
import { decorLine } from './panels/buildingWords';
import { placeName } from './format';
import { boardWords } from './meeting/boardWords';
import { callsLine, lotCalls, patternName } from './callWords';

/** A ground hover's words. `glyph` is an icon id from icons.tsx. */
export interface PeekWords {
  glyph: string;
  title: string;
  lines: string[];
}

/** What a resting pointer can name besides buildings and residents. */
export type GroundKind = 'road' | 'lot' | 'field' | 'water' | 'tree' | 'decor' | 'note' | 'board';

const ROAD_WORDS: Record<number, { glyph: string; title: string; line: string }> = {
  [Road.path]: { glyph: 'path', title: 'Footpath', line: 'For feet, not carts.' },
  [Road.lane]: { glyph: 'road', title: 'Lane', line: 'Carts keep to lanes and streets.' },
  [Road.street]: { glyph: 'street', title: 'Street', line: 'Cobbled, quick and kind to carts.' },
  [Road.avenue]: {
    glyph: 'street',
    title: 'Avenue',
    line: 'Broad, tree-lined and rather pleased with itself.',
  },
};

const TREE_LINE = [
  'A sapling. Give it a season or two.',
  'Young, and in no hurry.',
  'Nearly grown.',
  'Grown: a forester would call it timber.',
];

/** Which ground kind is on a tile, for a pointer that found no building, piece, note or tree on it. */
export function groundKind(m: Mirror, x: number, z: number): GroundKind | null {
  if (x < 0 || z < 0 || x >= MAP_SIZE || z >= MAP_SIZE) return null;
  const i = z * MAP_SIZE + x;
  if (m.road(x, z)) return 'road';
  if (m.water(x, z)) return 'water';
  // A tended field says how its crop stands, even on Farmland.
  if ((m.layers.fieldOwner?.[i] ?? 0) > 0) return 'field';
  if ((m.layers.lot?.[i] ?? 0) > 0 || (m.layers.zone?.[i] ?? 0) > 0) return 'lot';
  if (m.terrain(x, z) === Terrain.field) return 'field';
  return null;
}

/** A road tile: its kind, and what carts make of it. A named street gives its name. */
export function roadWords(m: Mirror, x: number, z: number): PeekWords | null {
  const v = m.road(x, z);
  const w = ROAD_WORDS[v];
  if (!w) return null;
  const i = z * MAP_SIZE + x;
  const flags = m.layers.flags?.[i] ?? 0;
  const lines = [w.line];
  if (flags & Flags.stairs) lines[0] = 'Steps. Feet manage; carts do not.';
  if (flags & Flags.evening) lines.push('An evening street: no deliveries from 17:00 to 21:00.');
  const street = v !== Road.path ? m.streetAt(i) : undefined;
  return {
    glyph: w.glyph,
    title: street?.name ? `${street.name}, a ${w.title.toLowerCase()}` : w.title,
    lines,
  };
}

/** A zoned tile: the zone, and whether a family or a business has taken the lot. */
export function lotWords(m: Mirror, x: number, z: number): PeekWords | null {
  const i = z * MAP_SIZE + x;
  const zone = content.zoneByValue.get(m.layers.zone?.[i] ?? 0);
  const lotId = m.layers.lot?.[i] ?? 0;
  const lot = lotId ? m.lots.get(lotId) : undefined;
  const def = zone ?? (lot ? content.zones.find((zz) => zz.id === lot.zone) : undefined);
  if (!def) return null;
  const homes = def.id.startsWith('homes');
  const title = `${def.name} lot`;
  const glyph = homes ? 'home' : def.id === 'farms' ? 'field' : def.id === 'shops' ? 'market' : 'trade';
  if (!lot)
    return {
      glyph,
      title: `${def.name} zone`,
      lines: ['Painted, but no lot cut yet: lots are cut along a road.'],
    };
  if (lot.kind === 'garden')
    return { glyph: 'flowers', title, lines: ['The garden behind the row. Nothing is built here.'] };
  const b = lot.buildingId ? m.buildings.get(lot.buildingId) : undefined;
  if (!b) {
    const who = homes ? 'a family' : def.id === 'farms' ? 'a farmer' : 'a business';
    // A place nearby calling a trade the town needs to this lot.
    const calls = lotCalls(m, lot.id);
    const called = callsLine(calls);
    if (!called) return { glyph, title, lines: [`Waiting for ${who}.`] };
    return {
      glyph,
      title,
      lines: [`Waiting for ${who}.`, `${called.slice(0, -1)}, from ${patternName(calls[0]!.pattern)}.`],
    };
  }
  if (b.stage === 'construction')
    return { glyph: 'building', title, lines: [`A ${placeName(b).toLowerCase()} is going up.`] };
  if (homes || content.buildingById.get(b.def)?.housing) {
    let family: string | undefined;
    for (const h of m.households.values()) if (h.homeId === b.id) family = h.family;
    return {
      glyph,
      title,
      lines: [family ? `Home to the ${family} family.` : 'Built, and waiting for a family.'],
    };
  }
  const biz = m.businesses.get(b.id);
  const keeper = biz?.keeperId ? m.residents.get(biz.keeperId)?.family : undefined;
  return {
    glyph,
    title,
    lines: [
      keeper
        ? `Taken by the ${keeper} family's ${placeName(b).toLowerCase()}.`
        : `Taken by a ${placeName(b).toLowerCase()}.`,
    ],
  };
}

const CROP_LINE = ['Just sown.', 'Coming up green.', 'Growing tall.', 'Ripe for cutting.'];

/** A field tile: whose it is and how the crop stands. */
export function fieldWords(m: Mirror, x: number, z: number): PeekWords | null {
  const i = z * MAP_SIZE + x;
  const owner = m.layers.fieldOwner?.[i] ?? 0;
  const farm = owner ? m.buildings.get(owner) : undefined;
  if (!farm) {
    if (m.terrain(x, z) !== Terrain.field) return null;
    return { glyph: 'field', title: 'Old field', lines: ['Nobody tends it. A farm beside it would.'] };
  }
  const crop = m.layers.crop?.[i] ?? 0;
  const winter = m.clock.value.season === 3;
  const stage = Math.min(3, Math.floor(crop / 64));
  const line =
    crop === 0
      ? winter
        ? 'Resting under the frost till spring.'
        : 'Bare for now, waiting on the plow.'
      : CROP_LINE[stage]!;
  return {
    glyph: 'field',
    title: 'Field',
    lines: [line, `Worked from the ${placeName(farm).toLowerCase()}.`],
  };
}

/** A water tile: the river, a pond or a canal, and whether it is frozen. */
export function waterWords(m: Mirror, x: number, z: number): PeekWords | null {
  const v = m.water(x, z);
  if (!v) return null;
  const frozen = !!m.weather.value?.frozen;
  const ice = 'Frozen over until the thaw.';
  if (v === Water.pond)
    return {
      glyph: 'pond',
      title: 'A pond',
      lines: [frozen ? ice : 'Still water. Ducks have opinions about it.'],
    };
  if (v === Water.canal)
    return { glyph: 'dock', title: 'The canal', lines: [frozen ? ice : 'Dug straight and kept tidy.'] };
  return {
    glyph: 'seaside',
    title: 'The river',
    lines: [
      frozen
        ? ice
        : v === Water.riverDeep
          ? 'Deep in the middle. A bridge gets you over.'
          : 'Shallow at the edge and chatty about it.',
    ],
  };
}

/** A tree: its kind and how grown it is. */
export function treeWords(m: Mirror, x: number, z: number): PeekWords | null {
  const v = m.tree(x, z);
  if (!v) return null;
  return {
    glyph: 'tree',
    // The species' name and line from the tree table.
    title: treeDefAt(v)?.name ?? 'Tree',
    lines: [TREE_LINE[treeStage(v)] ?? '', ...(treeDefAt(v) ? [treeDefAt(v)!.line] : [])],
  };
}

/** A decor piece: its name and what it adds. */
export function decorWords(m: Mirror, id: number): PeekWords | null {
  const d = m.decor.get(id);
  if (!d) return null;
  const def = content.decorById.get(d.def);
  const does = decorLine(def);
  const seats = def?.seats ? `Seats ${def.seats}${def.childSeats ? ', children only' : ''}.` : null;
  const lines = [does ?? 'Here for the look of the thing.'];
  if (seats && !/seat/i.test(lines[0]!)) lines.push(seats);
  return { glyph: def?.linear ? 'fence' : 'decor', title: def?.name ?? 'A piece', lines };
}

/** A note: its words and who pinned it. */
export function noteWords(m: Mirror, id: number, mySeat?: number): PeekWords | null {
  const n = m.notes.get(id);
  if (!n) return null;
  const who = n.by === mySeat ? 'you' : (m.seats.value.find((s) => s.seat === n.by)?.name ?? 'your partner');
  return { glyph: 'note', title: 'Note', lines: [`“${n.text}”`, `Pinned by ${who}.`] };
}

/** The words for any ground kind; `id` is the entity id for decor and notes, else the tile index. */
export function peekWords(m: Mirror, kind: GroundKind, id: number, mySeat?: number): PeekWords | null {
  const x = id % MAP_SIZE;
  const z = Math.floor(id / MAP_SIZE);
  switch (kind) {
    case 'road':
      return roadWords(m, x, z);
    case 'lot':
      return lotWords(m, x, z);
    case 'field':
      return fieldWords(m, x, z);
    case 'water':
      return waterWords(m, x, z);
    case 'tree':
      return treeWords(m, x, z);
    case 'decor':
      return decorWords(m, id);
    case 'note':
      return noteWords(m, id, mySeat);
    case 'board':
      return boardWords(m);
  }
}
