import { calendar, SEASON_NAMES, TICKS_PER_DAY, type ChronicleEntryView, type EraView } from '@qoti/sim';
import { Fragment } from 'preact';
import type { Session } from '../../app/session';
import { chroniclePictures } from '../chroniclePictures';
import { eraChapter, pastOldAge } from '../era';
import { formatDate } from '../format';
import { SeasonsSoFar } from '../hand/SeasonLines';
import { dayOfTick } from '../storybook';
import { Empty, Frame } from './parts';

const KIND_MARK: Record<string, string> = {
  founding: 'Founded',
  'household-arrived': 'Arrivals',
  'household-left': 'Farewells',
  'first-of': 'Firsts',
  'pattern-discovered': 'The Pattern Book',
  achievement: 'Plaques',
  'wishes-digest': 'Wishes',
  'season-named': 'The season',
  'season-summary': 'The season',
  festival: 'Festivities',
  raid: 'The Watch',
  'trial-passed': 'The County',
  'trial-failed': 'The County',
  'cold-snap': 'Weather',
  'first-frost': 'Weather',
  circus: 'Visitors',
  trial: 'The County',
  flood: 'High water',
  'rank-up': 'Proclaimed',
  sighting: 'Nature notes',
  'species-sighted': 'Nature notes',
  'first-winter': 'Winter',
  'settings-threat': 'Notices',
  'era-began': 'A new age',
  undertaking: 'Undertaken',
};

/**
 * The entry a new era's chapter opens at (docs/spec/18-eras.md: the Chronicle opens a chapter page):
 * the Chronicle's own line for the day the era began, else the first entry written on or after that
 * day, else none (the era is too new to have news, or the valley is still in the Old Age).
 */
export function eraTitleEntry(
  entries: readonly ChronicleEntryView[],
  era: EraView | null | undefined,
): number | null {
  if (!pastOldAge(era)) return null;
  let first: ChronicleEntryView | null = null;
  for (const e of entries) {
    if (dayOfTick(e.tick) < era.since) continue;
    if (e.kind === 'era-began') return e.id;
    if (!first || e.tick < first.tick || (e.tick === first.tick && e.id < first.id)) first = e;
  }
  return first ? first.id : null;
}

/** Groups entries by in-game day, newest day first, entries in order within a day. */
export function chronicleDays(
  entries: readonly ChronicleEntryView[],
): { day: number; entries: ChronicleEntryView[] }[] {
  const days = new Map<number, ChronicleEntryView[]>();
  for (const e of entries) {
    const day = Math.floor(e.tick / TICKS_PER_DAY);
    const list = days.get(day) ?? [];
    list.push(e);
    days.set(day, list);
  }
  return [...days].sort((a, b) => b[0] - a[0]).map(([day, list]) => ({ day, entries: list }));
}

function dayLine(tick: number): string {
  const c = calendar(tick);
  return `${SEASON_NAMES[c.season]}, day ${c.day}, Year ${c.year}`;
}

/** The town's history as a small gazette, newest news first. */
export function ChroniclePanel({ session }: { session: Session }) {
  const m = session.mirror;
  const entries = m.chronicle.value;
  const town = m.settings.value.townName;
  const days = chronicleDays(entries);
  // In display order (newest day first), a picture that repeats the one above it is left out.
  const pictures = chroniclePictures(
    days.flatMap((d) => d.entries),
    session.ui.snapshots.value,
  );
  const era = m.era.value;
  const titleAt = eraTitleEntry(entries, era);
  const close = () => (session.ui.panel.value = null);
  return (
    <Frame id="chronicle" class="book-panel chronicle" onClose={close} title={<Masthead town={town} />}>
      <p class="gazette-dateline">
        <span>{formatDate(m.tick.value)}</span>
        <span>
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
        </span>
      </p>
      <SeasonsSoFar session={session} />
      {days.length === 0 ? (
        <Empty>Nothing has happened yet. Give it a morning.</Empty>
      ) : (
        <div class="gazette" data-testid="chronicle-entries">
          {days.map(({ day, entries: list }, i) => (
            <section key={day} class={`gazette-day ${i === 0 ? 'lead' : ''}`}>
              <h4 class="gazette-day-head">{dayLine(list[0]!.tick)}</h4>
              {list.map((e) => (
                <Fragment key={e.id}>
                  {e.id === titleAt && era && <ChapterTitle era={era.era} />}
                  <article class={`gazette-entry kind-${e.kind} ${pictures.has(e.id) ? 'with-picture' : ''}`}>
                    {KIND_MARK[e.kind] && <span class="gazette-kind">{KIND_MARK[e.kind]}</span>}
                    {pictures.has(e.id) && (
                      <figure class="gazette-picture" data-testid={`chronicle-picture-${e.id}`}>
                        <img src={pictures.get(e.id)} alt="" loading="lazy" />
                      </figure>
                    )}
                    <p>{e.text}</p>
                  </article>
                </Fragment>
              ))}
            </section>
          ))}
        </div>
      )}
    </Frame>
  );
}

/** A chapter's title page in the gazette: where the Old Age's news ends and the new age's begins. */
function ChapterTitle({ era }: { era: string }) {
  return (
    <div class="gazette-chapter" data-testid="chronicle-chapter" data-era={era}>
      <span class="gazette-chapter-rule" aria-hidden="true" />
      <p class="kicker">A new chapter</p>
      <h3>{eraChapter(era)}</h3>
      <span class="gazette-chapter-rule" aria-hidden="true" />
    </div>
  );
}

function Masthead({ town }: { town: string }) {
  return (
    <span class="masthead">
      <span class="masthead-the">The</span> {town} Chronicle
    </span>
  );
}
