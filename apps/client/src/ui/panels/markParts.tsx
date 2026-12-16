// P12E: scars and anniversaries in the panels. A building's card keeps every line of its mark,
// oldest first, and the anniversary's standing (what would make one, when the next is, the years
// kept); the Town Book keeps anniversaries kept two years at the back, outside its count.
import type { AnniversaryPageView, BuildingMarkView } from '@qoti/sim';

/** The mark on a building's card: its lines, then its standing, muted. */
export function BuildingMarkLines({ mark }: { mark: BuildingMarkView }) {
  return (
    <div class="mark-lines" data-testid="building-mark">
      {mark.lines.map((line, i) => (
        <p key={i} class="mark-line">
          {line}
        </p>
      ))}
      {mark.standing.map((line, i) => (
        <p key={`s${i}`} class="mark-standing small muted">
          {line}
        </p>
      ))}
    </div>
  );
}

/** "Kept in years 2 and 3." */
export function keptWords(kept: readonly number[]): string {
  const years = kept.map((y) => String(y + 1));
  const list =
    years.length <= 1 ? (years[0] ?? '') : `${years.slice(0, -1).join(', ')} and ${years[years.length - 1]}`;
  return `Kept in ${years.length === 1 ? 'year' : 'years'} ${list}.`;
}

/** What the back of the book says about itself. */
export const BACK_NOTE =
  'At the back, where the remembering goes. These pages count toward nothing; they are kept for their own sake.';

/** The anniversaries' contents at the back of the Town Book (no folio: they sit outside the count). */
export function AnniversaryContents({
  pages,
  current,
  pick,
}: {
  pages: readonly AnniversaryPageView[];
  current: string | null;
  pick: (def: string) => void;
}) {
  if (pages.length === 0) return null;
  return (
    <div class="tb-group tb-back" data-testid="town-book-back">
      <h4 class="tb-leaning">At the back</h4>
      <ol class="book-contents">
        {pages.map((p) => (
          <li key={p.def} class={p.def === current ? 'found here' : 'found'}>
            <button type="button" data-testid={`town-book-back-${p.def}`} onClick={() => pick(p.def)}>
              <span class="leader">
                <span class="entry">{p.name}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** An anniversary's page, opened. */
export function AnniversaryPage({ page }: { page: AnniversaryPageView }) {
  return (
    <article class="book-entry tb-anniversary" data-testid="town-book-anniversary">
      <p class="book-kicker">Remembered</p>
      <h3>{page.name}</h3>
      <p class="flavor">{page.text}</p>
      <dl class="book-facts">
        <div>
          <dt>Where</dt>
          <dd>{page.placeName}</dd>
        </div>
        <div>
          <dt>Kept</dt>
          <dd>{keptWords(page.kept)}</dd>
        </div>
      </dl>
      <p class="small muted">{BACK_NOTE}</p>
    </article>
  );
}
