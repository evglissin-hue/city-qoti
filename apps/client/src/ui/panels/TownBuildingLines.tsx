// The Town's lines in the building inspector (townBuildingWords.ts has the words): the body's
// working lines for a steam mill, clinic, inn, theater, bandstand, library and the rest, and the
// fold's era and style lines. Plain quiet ink in the masters' lines style; a name in a line is a link.
import { calendar, type BuildingDetail, type BuildingView } from '@qoti/sim';
import { content } from '@qoti/content';
import type { Session } from '../../app/session';
import { townBuildingLines, townEraLines, type TownFacts, type TownLine } from './townBuildingWords';
import './masters.css';

function factsOf(session: Session, b: BuildingView, detail: BuildingDetail | null | undefined): TownFacts {
  const m = session.mirror;
  const c = calendar(m.tick.value);
  return {
    def: content.buildingById.get(b.def),
    b,
    detail,
    place: m.placeOf(b.id),
    tourism: m.tourism.value,
    now: { season: c.season, day: c.day },
    valleyEra: m.era.value?.era,
  };
}

function LineText({ session, line }: { session: Session; line: TownLine }) {
  const [before, after] = line.link ? line.text.split('{link}') : [line.text, ''];
  return (
    <p data-testid={`town-${line.id}`}>
      {before}
      {line.link && (
        <button
          type="button"
          class="link"
          onClick={() => (session.ui.selection.value = { kind: 'building', id: line.link!.id })}
        >
          {line.link.name}
        </button>
      )}
      {after}
    </p>
  );
}

/** The working lines of a Town building: coal and smoke, rooms and guests, the next show. */
export function TownBuildingLines({
  session,
  b,
  detail,
}: {
  session: Session;
  b: BuildingView;
  detail: BuildingDetail | null | undefined;
}) {
  void session.mirror.placesRevision.value;
  const lines = townBuildingLines(factsOf(session, b, detail));
  if (lines.length === 0) return null;
  return (
    <div class="master-lines small" data-testid="town-lines">
      {lines.map((l) => (
        <LineText key={l.id} session={session} line={l} />
      ))}
    </div>
  );
}

/** The fold's lines: what opened it, the age it was built in and its style. */
export function TownEraLines({
  session,
  b,
  detail,
}: {
  session: Session;
  b: BuildingView;
  detail: BuildingDetail | null | undefined;
}) {
  const lotSaid = !!detail?.lot && !!(detail.b.style || detail.lot.style);
  const lines = townEraLines(factsOf(session, b, detail), lotSaid);
  if (lines.length === 0) return null;
  return (
    <div class="master-lines small muted" data-testid="town-era-lines">
      {lines.map((l) => (
        <LineText key={l.id} session={session} line={l} />
      ))}
    </div>
  );
}
