// Where a line on the card leads: a click goes to the thing on the ground, or takes out the tool, or
// opens the book on its page; the pointer resting on it lights what it is about. One case a kind of ref
// (`AskRef`, packages/sim/src/contracts/table.ts), so a new source needs nothing here.
import { content, type GoodFamily } from '@qoti/content';
import { footprintSize, GOOD_FAMILIES, MAP_SIZE, type Lens, type TableLine } from '@qoti/sim';
import type { Session } from '../../app/session';
import { lensOffering } from '../../input/catalog';
import { setGroundLayer, tilePairs, type GroundArea } from '../groundHighlight';
import { panels } from '../panels';

/** Tiles of quiet round a building or a place that light up with it, so the ring clears its walls. */
const ROUND = 1.6;

/** The middle of a tile index, as the ground point the camera and the highlight take. */
function tileSpot(tile: number): { x: number; z: number } {
  return { x: tile % MAP_SIZE, z: Math.floor(tile / MAP_SIZE) };
}

function buildingSpot(session: Session, id: number): { x: number; z: number; radius: number } | null {
  const b = session.mirror.buildings.get(id);
  const def = b && content.buildingById.get(b.def);
  if (!b || !def) return null;
  const [w, d] = footprintSize(def, b.rot);
  return { x: b.x + w / 2 - 0.5, z: b.z + d / 2 - 0.5, radius: Math.max(w, d) / 2 + ROUND };
}

/** The home of a resident: where somebody can be found whatever the hour. */
function homeOf(session: Session, id: number): number | null {
  return session.mirror.residents.get(id)?.homeId ?? null;
}

/** What a line lights on the ground, or null for one that is about no place in particular. */
export function askArea(session: Session, line: TableLine): GroundArea | null {
  const ref = line.ref;
  const tone = line.lane;
  const m = session.mirror;
  switch (ref?.kind) {
    case 'building': {
      const at = buildingSpot(session, ref.id);
      return at && { ...at, tone };
    }
    case 'resident': {
      const home = homeOf(session, ref.id);
      const at = home === null ? null : buildingSpot(session, home);
      return at && { ...at, tone };
    }
    case 'place': {
      const p = m.places.get(ref.id);
      return p ? { ...tileSpot(p.tile), radius: 1.5 + ROUND, tone } : null;
    }
    case 'tile':
      return { ...tileSpot(ref.tile), radius: ref.radius ?? 1 + ROUND, tone };
    case 'street': {
      const s = m.streets.get(ref.id);
      return s && s.tiles.length ? { tiles: tilePairs(s.tiles), tone } : null;
    }
    case 'wish': {
      const area = m.wishes.get(ref.id)?.area;
      return area ? { x: area.x, z: area.z, radius: area.radius, tone } : null;
    }
    default:
      return null;
  }
}

/** Where the camera goes for a line, or null when it is about no place. */
export function askSpot(session: Session, line: TableLine): { x: number; z: number } | null {
  const area = askArea(session, line);
  if (!area) return null;
  if (!('tiles' in area)) return { x: area.x + 0.5, z: area.z + 0.5 };
  // A street is looked at from its middle tile, the one nearest the middle of them all.
  const mean = area.tiles.reduce(([x, z], [tx, tz]) => [x + tx, z + tz] as [number, number], [0, 0]);
  const cx = mean[0] / area.tiles.length;
  const cz = mean[1] / area.tiles.length;
  let best = area.tiles[0]!;
  for (const t of area.tiles) {
    if (Math.abs(t[0] - cx) + Math.abs(t[1] - cz) < Math.abs(best[0] - cx) + Math.abs(best[1] - cz)) best = t;
  }
  return { x: best[0] + 0.5, z: best[1] + 0.5 };
}

/** The tool that puts a building down: the building tool, but for walls, which are drawn in a run. */
function toolOf(tool: string, variant: string | undefined): string {
  if (tool !== 'building' || !variant) return tool;
  const tags = content.buildingById.get(variant)?.tags ?? [];
  return tags.includes('wall') && !tags.includes('gate') ? 'wall' : tool;
}

/** The lens a tool is worked in: a zone's or a road's the Ledger's, a piece the Hearth's, a building's own. */
function toolLens(session: Session, tool: string, variant: string | undefined): Lens | null {
  if (tool === 'building' && variant) {
    const def = content.buildingById.get(variant);
    return def ? lensOffering(def) : null;
  }
  const lane = session.tools?.tool(tool)?.lane;
  return lane === 'hearth' || lane === 'ledger' ? lane : null;
}

/** Opens a book on its page, in the lens it belongs to. */
function openBook(session: Session, id: string, page: string | undefined): void {
  const ui = session.ui;
  const lens = panels.find((p) => p.id === id)?.lens;
  if (lens === 'hearth' || lens === 'ledger') ui.lens.value = lens;
  if (id === 'balances' && page) {
    if (page === 'families' || page === 'trade' || page === 'neighbors') ui.balancesTab.value = page;
    else if ((GOOD_FAMILIES as readonly string[]).includes(page)) {
      ui.balancesTab.value = 'families';
      ui.balancesFamily.value = page as GoodFamily;
    }
  }
  if (id === 'patterns') ui.bookPage.value = page ?? null;
  ui.panel.value = id;
}

/** Does what a click on a line does: goes there, takes out the tool, or opens the book on its page. */
export function openAsk(session: Session, line: TableLine): void {
  const ref = line.ref;
  if (!ref) return;
  const ui = session.ui;
  const spot = askSpot(session, line);
  if (spot) session.render?.focus(spot.x, spot.z);
  switch (ref.kind) {
    case 'building':
      if (session.mirror.buildings.has(ref.id)) ui.selection.value = { kind: 'building', id: ref.id };
      break;
    case 'place':
      if (session.mirror.places.has(ref.id)) ui.selection.value = { kind: 'place', id: ref.id };
      break;
    case 'resident':
      if (session.mirror.residents.has(ref.id)) ui.selection.value = { kind: 'resident', id: ref.id };
      break;
    case 'wish':
      openBook(session, 'wishes', undefined);
      if (session.mirror.wishes.has(ref.id)) ui.wishFocus.value = ref.id;
      break;
    case 'panel':
      openBook(session, ref.panel, ref.page);
      break;
    case 'tool': {
      const tool = toolOf(ref.tool, ref.variant);
      const lens = toolLens(session, tool, ref.variant);
      if (lens) ui.lens.value = lens;
      session.tools?.select(tool, ref.variant);
      break;
    }
    // A tile and a street are looked at: the light on the ground says the rest.
    case 'tile':
    case 'street':
      break;
  }
}

/** Lights a line on the ground while the pointer or the keyboard rests on it (null puts it out). */
export function lightAsk(session: Session, line: TableLine | null): void {
  const area = line && askArea(session, line);
  setGroundLayer(session, 'card', area && { ...area, lit: true });
}
