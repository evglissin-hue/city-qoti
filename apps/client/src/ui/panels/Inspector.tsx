import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, treeStage, type PlaceView, type SeatId, type StreetView } from '@qoti/sim';
import { treeDefAt } from '../../render/treeTable';
import type { Session } from '../../app/session';
import { removeWithCare } from '../../input/removal';
import { madeTogether } from '../duet/madeTogether';
import { keptBy, Remembered } from '../memories/Remembered';
import { BuildingInspector } from './BuildingInspector';
import { decorLine } from './buildingWords';
import { PlaceCard, StreetLines } from './PlaceCard';
import { ResidentInspector } from './ResidentInspector';

const TERRAIN_NAMES = ['Grass', 'Meadow', 'Forest floor', 'Sand', 'Rock', 'Mountain', 'Water', 'Field'];
const STAGES = ['sapling', 'young', 'grown', 'mature'];

function seatName(session: Session, seat: SeatId): string {
  if (seat === session.seat) return 'you';
  return session.mirror.seats.value.find((s) => s.seat === seat)?.name ?? `Player ${seat + 1}`;
}

/**
 * What place a tile click landed in, noted the first time the selection is drawn. A tile that
 * was in a place when it was clicked opens the place card (that is asking); one that a place grew
 * over later keeps its own card, with a link to the place, so a card never turns into another.
 */
const askedPlace = new WeakMap<object, string | null>();

/** What is selected, who made it, and a way to remove it. */
export function InspectorPanel({ session }: { session: Session }) {
  const sel = session.ui.selection.value;
  void session.mirror.revision.value;
  if (!sel || session.ui.customize.value !== null) return null;
  // Buildings and residents have their own inspectors.
  if (sel.kind === 'building') return <BuildingInspector key={sel.id} session={session} id={sel.id} />;
  if (sel.kind === 'resident') return <ResidentInspector key={sel.id} session={session} id={sel.id} />;
  const m = session.mirror;
  void m.placesRevision.value;
  void m.streetsRevision.value;
  if (sel.kind === 'place')
    return <PlaceCard key={sel.id} session={session} id={sel.id} turned={sel.turned} />;
  let title = '';
  const lines: string[] = [];
  let remove: (() => void) | null = null;
  let street: StreetView | undefined;
  let tilePlace: PlaceView | undefined;

  if (sel.kind === 'decor') {
    const d = m.decor.get(sel.id);
    if (!d) return null;
    title = content.decorById.get(d.def)?.name ?? d.def;
    // What the piece does, then who placed it.
    const does = decorLine(content.decorById.get(d.def));
    if (does) lines.push(does);
    lines.push(`Placed by hand by ${seatName(session, d.builtBy)}.`);
    // Your partner's piece is asked about here as the clearing tool asks.
    const piece = { builtBy: d.builtBy, handmade: true, thing: title.toLowerCase() };
    const at = { x: Math.floor(d.fx / TILE_FP), z: Math.floor(d.fz / TILE_FP) };
    remove = () => void removeWithCare(session, { ...piece, ...at }, { t: 'decor.remove', ids: [d.id] });
    // A piece keeps its own card; the place it belongs to is a link on it, never a switch.
    tilePlace = m.placeOf(d.id);
  } else if (sel.kind === 'note') {
    const n = m.notes.get(sel.id);
    if (!n) return null;
    title = 'Note';
    lines.push(`"${n.text}"`, `Pinned by ${seatName(session, n.by)}.`);
    remove = () => session.submit({ t: 'note.remove', id: n.id });
  } else if (sel.kind === 'tree') {
    const v = m.tree(sel.x, sel.z);
    if (!v) return null;
    // The species' name and line from the tree table.
    const def = treeDefAt(v);
    title = def?.name ?? 'Tree';
    lines.push(`A ${STAGES[treeStage(v)] ?? ''} ${def ? def.name.toLowerCase() : 'tree'}.`);
    if (def) lines.push(def.line);
    remove = () => session.submit({ t: 'tree.remove', tiles: [[sel.x, sel.z]] });
  } else if (sel.kind === 'tile') {
    const idx = sel.z * MAP_SIZE + sel.x;
    street = m.road(sel.x, sel.z) ? m.streetAt(idx) : undefined;
    tilePlace = m.placeAt(idx);
    // A tile inside a place opens its card when clicked (a named street keeps the plain tile and
    // its rename). Only a place that was there at the click; one that forms later is a link.
    if (!askedPlace.has(sel)) askedPlace.set(sel, tilePlace && !street ? tilePlace.id : null);
    if (tilePlace && !street && askedPlace.get(sel) === tilePlace.id)
      return <PlaceCard key={tilePlace.id} session={session} id={tilePlace.id} />;
    title = TERRAIN_NAMES[m.terrain(sel.x, sel.z)] ?? 'Ground';
    lines.push(
      `Tile ${sel.x}, ${sel.z}. Level ${m.height(sel.x, sel.z)}, fertility ${m.fertility(sel.x, sel.z)}.`,
    );
    if (m.road(sel.x, sel.z))
      lines.push(
        ['', 'A footpath runs here.', 'A cart lane runs here.', 'A street runs here.'][
          m.road(sel.x, sel.z)
        ] ?? '',
      );
  }

  // A plate, and the oak on the green, have words of their own.
  const made = madeTogether(m, sel);
  if (made) {
    title = made.title;
    lines.splice(0, lines.length, ...made.lines);
  }

  return (
    <section class="panel inspector" data-testid="inspector">
      <header>
        <h3>{title}</h3>
        <button type="button" class="close" title="Close" onClick={() => (session.ui.selection.value = null)}>
          ×
        </button>
      </header>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      {street && sel.kind === 'tile' && (
        <StreetLines session={session} street={street} evening={m.eveningStreet(sel.x, sel.z)} />
      )}
      {sel.kind === 'decor' && <Remembered session={session} id={sel.id} />}
      {tilePlace && sel.kind === 'decor' && keptBy(m, sel.id).length > 0 && (
        <p class="place-link">
          <button
            type="button"
            class="link"
            data-testid="piece-happened"
            onClick={() => (session.ui.selection.value = { kind: 'place', id: tilePlace!.id, turned: true })}
          >
            What happened here
          </button>
        </p>
      )}
      {tilePlace && (
        <p class="place-link">
          <button
            type="button"
            class="link"
            onClick={() => (session.ui.selection.value = { kind: 'place', id: tilePlace!.id })}
          >
            Of an evening: {tilePlace.name}
          </button>
        </p>
      )}
      {remove && (
        <button type="button" class="danger" onClick={remove}>
          Remove
        </button>
      )}
    </section>
  );
}
