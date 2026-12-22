import type { CharterView, EraView } from '@qoti/sim';
import { useEffect } from 'preact/hooks';
import type { Session } from '../../app/session';
import { postQuietly } from '../cards';
import {
  chapterDone,
  chapterOpen,
  CHAPTERS,
  chaptersDone,
  chapterStory,
  chapterUnseen,
  markChapterSeen,
} from '../chapter';
import { eraName, pastOldAge } from '../era';
import { Glyph } from '../icons';
import { rankAtLeast } from '../village';

const FLAGS = ['#d07f6c', '#e0b84a', '#7f9c6c', '#5f93b3', '#8a5d78', '#c48a3f'];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The Town chapter's lede when its trial was a muster. */
const MUSTER_LEDE = "The County's inspector counted the Watch twice and sealed the Charter.";

/** Whose work the chapter counts: the pair's, or in a solo valley (`solo`) the one founder's. */
export function chapterMade(solo: boolean): string {
  return solo ? 'Here is what you made in' : 'Here is what the two of you made in';
}

/** The Town's trial was a muster (the Peaceful dial), read from what the trial measured. */
function mustered(m: Session['mirror']): boolean {
  const t = m.trial.value;
  return !!t && t.charter === 'town' && t.measured.some(([name, v]) => name === 'muster' && v === 1);
}

/**
 * What comes after a chapter, in one or two lines and at most one button: the Town Charter after the
 * Village's (once the County has pinned it up), the new age after the Town's.
 */
export function chapterNext(
  charter: string,
  c: CharterView | null,
  era: EraView | null,
): { text: string; opens?: 'charter'; button?: string } {
  if (charter === 'town') {
    const age = pastOldAge(era) ? `${eraName(era.era)} has begun, and the board says what it opened. ` : '';
    return {
      text: `${age}The Market Town Charter comes in a later update, and we would rather say so than invent a goal. Until then the valley is yours.`,
      ...(pastOldAge(era) && { opens: 'charter' as const, button: 'See what the age opened' }),
    };
  }
  if (c && c.charter === 'town')
    return {
      text: 'The Town Charter is pinned to the board at the Town Hall. It is longer.',
      opens: 'charter',
      button: 'See the Town Charter',
    };
  if (c && rankAtLeast(c.rank, 'town'))
    return { text: 'The Town Charter has been claimed since, and the story goes on in the Town chapter.' };
  return { text: 'The County is writing out the Town Charter. It goes on the board when the ink is dry.' };
}

/**
 * A chapter card (playtest item 13, then the Town's): once a Charter is sealed, a card in the
 * rank-up style with the story so far, what is still open, what comes next and the way to a new
 * valley. Each seat sees each chapter once on its own (remembered per valley, seat and chapter); the
 * Charter board reads them again.
 */
export function ChapterPanel({ session }: { session: Session }) {
  const m = session.mirror;
  // The counts move as plaques, patterns and the Field Guide fill in, so follow those revisions.
  void m.hamletRevision.value;
  void m.seasonsRevision.value;
  void m.revision.value;
  const open = session.ui.chapter.value;
  const { valleyId } = session.target;
  const unseen = chapterUnseen(m, valleyId, session.seat);
  useEffect(() => {
    if (!unseen || session.ui.chapter.value) return;
    // A seat that never saw an older chapter reads it from the board: only the latest arrives.
    for (const c of chaptersDone(m)) markChapterSeen(valleyId, session.seat, c);
    // The chapter arrives as post, in the pile; it opens when the player asks.
    session.ui.chapterOf.value = unseen;
    session.ui.chapter.value = true;
    postQuietly(session.ui, 'chapter');
  }, [unseen, valleyId, open]);
  const charter = session.ui.chapterOf.value;
  const def = CHAPTERS.find((c) => c.charter === charter) ?? CHAPTERS[0]!;
  if (!open || !chapterDone(m, def.charter)) return null;
  const close = () => (session.ui.chapter.value = false);
  const story = chapterStory(m);
  const more = chapterOpen(m);
  const found = () => {
    close();
    session.onNewValley?.();
  };
  const next = chapterNext(def.charter, m.charter.value, m.era.value);
  const muster = def.charter === 'town' && mustered(m);
  return (
    <div class="modal-backdrop letter-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        class="rank-card chapter-card"
        role="dialog"
        aria-label={`${def.name} of ${story.town}`}
        data-testid="chapter"
        data-chapter={def.charter}
      >
        <svg class="bunting" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 6 Q150 30 300 6" fill="none" stroke="var(--ink-line)" stroke-width="1.4" />
          {Array.from({ length: 11 }, (_, i) => {
            const x = 14 + i * 27;
            const y = 6 + 24 * (1 - ((x - 150) / 150) ** 2) * 0.5;
            return (
              <path
                key={i}
                class="flag"
                style={{ animationDelay: `${(i % 4) * 0.35}s` }}
                d={`M${x - 9} ${y} L${x + 9} ${y} L${x} ${y + 16} Z`}
                fill={FLAGS[i % FLAGS.length]}
                stroke="var(--ink-line)"
                stroke-width="1"
              />
            );
          })}
        </svg>
        <p class="kicker">{def.name}</p>
        <h2>{muster ? `${story.town} stood its muster` : def.headline(story.town)}</h2>
        <p class="proclamation">
          {muster ? MUSTER_LEDE : def.lede} {chapterMade(session.target.mode === 'solo')} {story.valley}.
        </p>
        <p class="chapter-print">
          <button
            type="button"
            class="link"
            data-testid="chapter-storybook"
            onClick={() => (close(), (session.ui.panel.value = 'storybook'))}
          >
            <Glyph id="chronicle" /> Print the storybook
          </button>
        </p>

        <h4 class="chapter-head">The story so far</h4>
        <ul class="chapter-story" data-testid="chapter-story">
          <li data-testid="chapter-founded">
            {story.founded === story.now
              ? `Founded in ${story.founded}, and still going.`
              : `Founded in ${story.founded}; it is ${story.now} now.`}
          </li>
          <li data-testid="chapter-people">
            {plural(story.residents, 'resident', 'residents')} in{' '}
            {plural(story.households, 'household', 'households')}, under{' '}
            {plural(story.homes, 'roof', 'roofs')}.
          </li>
          <li data-testid="chapter-festivals">
            {story.festivalsHeld === 0
              ? 'No festivals yet; the bunting has been patient.'
              : `${plural(story.festivalsHeld, 'festival', 'festivals')} held, the best of them at ${plural(story.bestStars, 'star', 'stars')}.`}
          </li>
          <li data-testid="chapter-found">
            {plural(story.species, 'creature', 'creatures')} in the Field Guide,{' '}
            {plural(story.patterns, 'pattern', 'patterns')} found,{' '}
            {plural(story.plaques, 'plaque', 'plaques')} on the wall.
          </li>
          <li data-testid="chapter-wishes">
            {plural(story.wishes, 'wish', 'wishes')} granted. Renown: {story.renownName}, with{' '}
            {plural(story.renownPoints, 'point', 'points')}.
          </li>
        </ul>
        {story.headline && (
          <p class="chapter-quote small muted" data-testid="chapter-headline">
            From the Chronicle: {story.headline}
          </p>
        )}

        <h4 class="chapter-head">Keep going</h4>
        <ul class="chapter-story" data-testid="chapter-open">
          <li>
            {more.renownToNext === null
              ? 'Renown has nowhere higher to go.'
              : `${plural(more.renownToNext, 'point', 'points')} of renown to ${more.renownNext ?? 'the next level'}.`}
          </li>
          <li>
            Plaques: {more.plaques.have} of {more.plaques.of}. Field Guide: {more.species.have} of{' '}
            {more.species.of}. Patterns: {more.patterns.have} of {more.patterns.of}.
          </li>
          <li>
            {more.commissionsOpen === 0
              ? 'No commissions waiting; visitors turn up with them now and then.'
              : `${plural(more.commissionsOpen, 'commission', 'commissions')} still open.`}
          </li>
        </ul>
        <p class="small muted" data-testid="chapter-next">
          {next.text}
          {next.opens && (
            <>
              {' '}
              <button
                type="button"
                class="link"
                data-testid="chapter-next-open"
                onClick={() => (close(), (session.ui.panel.value = next.opens!))}
              >
                <Glyph id="charter" /> {next.button}
              </button>
            </>
          )}
        </p>

        <h4 class="chapter-head">Found a new valley</h4>
        <p class="small">
          Every valley&apos;s land is new: other hills, another river, different places to put the windmill.
          Yours stays right here, and you can come back to it.
        </p>
        <div class="actions">
          <button type="button" class="primary" data-testid="chapter-close" onClick={close}>
            <Glyph id="rank" /> Keep going
          </button>
          <button type="button" data-testid="chapter-new-valley" onClick={found}>
            <Glyph id="charter" /> Found a new valley
          </button>
        </div>
      </div>
    </div>
  );
}
