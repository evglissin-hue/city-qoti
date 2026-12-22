// Playtest round seven ("overall goal should be clearer"): the next thing the County asks, in words
// with a slim progress bar, beside the rank pennant in both lenses. It follows the Charter goals,
// then the trial that seals the Charter, then rests. Hover lists every goal; a click opens the
// board (or the trial card).
import { calendar, DAYS_PER_SEASON, TRIAL_RAID_DAY, type CharterView, type TrialView } from '@qoti/sim';
import type { Session } from '../app/session';
import { isQuiet, openCard } from './cards';
import { CHAPTER_CHARTER, chapterName } from './chapter';
import { Glyph } from './icons';
import { daysToDusk, duskWords, isMuster } from './panels/trialWords';
import { whenWord } from './seasons';
import { RANK_WORD } from './village';

export interface GoalLine {
  /** The whole sentence, for the hover: "Village Charter: 22 of 30 residents". */
  text: string;
  /** Line one, small and muted: the Charter's name ("Village Charter"). It is what ellipsizes. */
  name: string;
  /** Line two, never cut short for a Charter goal: "22 of 30 residents". */
  words: string;
  /** Compact count at the right of line one: "3/5". Empty when there is none. */
  count: string;
  /** 0 to 1. */
  progress: number;
  /** Everything the hover lists, one line each. */
  detail: string[];
  ready: boolean;
  /** Where a click goes. */
  opens: 'charter' | 'trial' | 'chapter';
  /** The chapter a click reads again (its Charter), when `opens` is 'chapter'. */
  chapter?: string;
  tone: 'charter' | 'trial' | 'rest';
}

const TRIAL_KEEP: Record<TrialView['kind'], string> = {
  winter: 'keep every home warm and fed',
  raid: 'keep the stores and the Watch ready',
  flood: 'keep to the high ground',
};

/** "22 of 30 residents" from a goal whose text already carries its target. */
function goalWords(g: CharterView['goals'][number]): string {
  const value = Math.min(g.value, g.target);
  return g.text.startsWith(`${g.target} `) ? `${value} of ${g.text}` : g.text;
}

/** The goal closest to done (ties in content order); null when every goal is met. */
export function nextGoal(c: CharterView): CharterView['goals'][number] | null {
  let best: CharterView['goals'][number] | null = null;
  let bestFrac = -1;
  for (const g of c.goals) {
    if (g.done) continue;
    const frac = Math.min(1, g.value / Math.max(1, g.target));
    if (frac > bestFrac) {
      best = g;
      bestFrac = frac;
    }
  }
  return best;
}

/** The Town's trial in the pill's few words: when the gang (or the muster) comes. */
export function raidTrialWords(trial: TrialView, tick: number, peaceful: boolean): string {
  const muster = isMuster(trial, peaceful);
  const left = daysToDusk(trial, tick);
  const what = muster ? 'the muster is' : 'the gang comes';
  if (trial.status !== 'running' || left === null) {
    return trial.status === 'running'
      ? 'the County is counting what is left'
      : `${muster ? 'a muster' : 'a gang'} at ${duskWords(trial)}`;
  }
  return left === 0 ? `${what} this evening` : `${what} ${whenWord(left)}`;
}

/** What the pill says, from the Charter and the trial. Pure, so it can be tested. */
export function goalLine(
  c: CharterView | null,
  trial: TrialView | null,
  tick: number,
  peaceful = false,
): GoalLine | null {
  if (!c) return null;
  if (c.next) {
    const done = c.goals.filter((g) => g.done).length;
    const detail = c.goals.map(
      (g) =>
        `${g.done ? '✓' : '○'} ${g.text}${g.done ? '' : ` (${Math.min(g.value, g.target)} of ${g.target})`}`,
    );
    const name = `${RANK_WORD[c.next]} Charter`;
    const count = `${done}/${c.goals.length}`;
    if (c.ready) {
      return {
        text: 'The Charter is ready to sign',
        name,
        words: 'Ready to sign',
        count,
        progress: 1,
        detail,
        ready: true,
        opens: 'charter',
        tone: 'charter',
      };
    }
    const g = nextGoal(c);
    return {
      text: g ? `${name}: ${goalWords(g)}` : name,
      name,
      words: g ? goalWords(g) : 'Every goal met',
      count,
      progress: g ? g.value / Math.max(1, g.target) : 1,
      detail,
      ready: false,
      opens: 'charter',
      tone: 'charter',
    };
  }
  // Playtest item 13: a trial weathered closes its chapter (the Village's at the First Winter, the
  // Town's at its seal); the pill reopens it until the next Charter is on the board.
  if (trial && trial.status === 'passed') {
    const chapter = chapterName(trial.charter).replace(/^The /, '');
    const words = `${chapter} complete`;
    return {
      text: words,
      name: 'Read it again',
      words,
      count: '',
      progress: 1,
      detail: [`${trial.name} is weathered and the Charter is sealed.`],
      ready: false,
      opens: 'chapter',
      chapter: trial.charter,
      tone: 'rest',
    };
  }
  if (trial && trial.status !== 'failed') {
    const cal = calendar(tick);
    const running = trial.status === 'running';
    const day = running && cal.season === trial.season ? Math.min(DAYS_PER_SEASON, cal.day) : 0;
    const raid = trial.kind === 'raid';
    const words = raid
      ? raidTrialWords(trial, tick, peaceful)
      : running
        ? `day ${Math.max(1, day)} of ${DAYS_PER_SEASON}, ${TRIAL_KEEP[trial.kind]}`
        : 'comes with the snow';
    return {
      text: `${trial.name}: ${words}`,
      name: trial.name,
      words,
      count: '',
      // The raid's bar fills toward its dusk; the winter's through its season.
      progress: running ? (raid ? Math.min(1, day / TRIAL_RAID_DAY) : day / DAYS_PER_SEASON) : 0,
      detail: [trial.blurb],
      ready: false,
      opens: 'trial',
      tone: 'trial',
    };
  }
  if (trial && trial.status === 'failed') {
    return {
      text: `${trial.name}: not this time, it comes round again`,
      name: trial.name,
      words: 'not this time, it comes round again',
      count: '',
      progress: 0,
      detail: [trial.blurb],
      ready: false,
      opens: 'trial',
      tone: 'trial',
    };
  }
  return {
    text: 'The County has nothing more to ask, for now',
    name: 'The County',
    words: 'Nothing more to ask, for now',
    count: '',
    progress: 1,
    detail: [],
    ready: false,
    opens: 'charter',
    tone: 'rest',
  };
}

/** "Mill Town" or "Mill Town and Garden Village" or "A, B and C". */
function joinWords(list: string[]): string {
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

export function GoalPill({ session }: { session: Session }) {
  const m = session.mirror;
  const line = goalLine(m.charter.value, m.trial.value, m.tick.value, m.settings.value.threat === 'peaceful');
  if (!line) return null;
  const open = line.opens === 'chapter' ? session.ui.chapter.value : session.ui.panel.value === line.opens;
  const callings = m.charter.value?.callings ?? [];
  const title = [
    line.text + (line.count ? ` (${line.count.replace('/', ' of ')} goals)` : ''),
    ...line.detail,
    ...(callings.length ? [`Callings: ${joinWords(callings.map((c) => c.name))}.`] : []),
  ].join('\n');
  return (
    <button
      type="button"
      class={`goal-pill tone-${line.tone} ${line.ready ? 'ready' : ''} ${open ? 'open' : ''}`}
      data-testid="goal-pill"
      title={`${title}\nClick for the ${line.opens === 'trial' ? 'trial' : line.opens === 'chapter' ? 'chapter' : 'Charter board'}.`}
      onClick={() => {
        if (line.opens === 'chapter') {
          // A chapter waiting in the pile opens on this click; an open one closes.
          const waiting = isQuiet(session, 'chapter');
          openCard(session.ui, 'chapter');
          if (!waiting && !open) session.ui.chapterOf.value = line.chapter ?? CHAPTER_CHARTER;
          session.ui.chapter.value = waiting ? true : !open;
        } else session.ui.panel.value = open ? null : line.opens;
      }}
    >
      <Glyph id={line.tone === 'trial' ? 'trial' : 'charter'} />
      <span class="goal-body">
        <span class="goal-head">
          <span class="goal-name">{line.name}</span>
          {line.count && <span class="goal-count">{line.count}</span>}
        </span>
        <span class="goal-words">{line.words}</span>
        <span class="goal-bar" aria-hidden="true">
          <i style={{ width: `${Math.round(Math.min(1, Math.max(0, line.progress)) * 100)}%` }} />
        </span>
      </span>
    </button>
  );
}
