// The card on the table while the first days run (docs/spec/17-presentation.md, The first hour): one thing to do,
// in a sentence, and how far along it is; the next when that is done. The whole list is behind a fold, for whoever
// would rather choose. What the sentence is about is worked out by ui/firstDays/coach.ts from the valley as it
// stands, chalked out on the ground, and pointed at (ui/firstDays/Pointer.tsx). It lies where the card lies, on the
// same stock, and turns over to the same back (ui/table/TableCard.tsx).
import type { GuideTaskView, GuideView, Lens } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { setGroundLayer } from '../groundHighlight';
import { guideCopy, guideList, LANE_INK, listCount, otherLens, remark } from '../guide';
import { openBook, takeOut } from '../table/openAsk';
import { CardFoot, CardStock, TableCorner, useCorner } from '../table/TableCard';
import { lookAt } from './camera';
import { groundRev } from './chalk';
import { coachNow, lensFor, onTheWay, type Hands, type Turn } from './coach';
import { halfOf, usePartner } from './partner';
import { Pointer } from './Pointer';

const FOLD_KEY = 'qoti.guide.fold.v1';
const EMPTY_HANDS: Hands = {
  lens: 'hearth',
  tool: 'inspect',
  variant: undefined,
  panel: null,
  paused: false,
};
/** The surveyor ticks a thing in the turn it is done. This long without, and the card goes on without him, ms. */
const LATE = 5000;

/** What the player has in hand now. Read in a render, it follows them. */
export function handsOf(session: Session): Hands {
  const tool = session.tools?.active.value ?? 'inspect';
  return {
    lens: session.ui.lens.value,
    tool,
    variant: session.tools?.tool(tool)?.variant?.value,
    panel: session.ui.panel.value,
    paused: session.mirror.clock.value.speed === 0,
  };
}

/** Takes up what a turn asks for, in the lens it lives in, and goes to where it is wanted. */
export function takeMeThere(session: Session, turn: Turn): void {
  const { take, chalk } = turn;
  if (take && 'panel' in take) openBook(session, take.panel);
  else if (take && turn.targets.length > 0) {
    const lens = lensFor(take);
    if (lens) session.ui.lens.value = lens;
    takeOut(session, take);
  }
  // Once the tool's tray is laid out, so that the place comes to rest where it can be seen.
  if (chalk) setTimeout(() => lookAt(session, chalk), 60);
}

export function StepCard({
  session,
  g,
  ticked,
  onNote,
}: {
  session: Session;
  g: GuideView;
  /** The tasks ticked a moment ago, for as long as that is news. */
  ticked: string[];
  /** Asks to read one of his notes. */
  onNote: (id: string) => void;
}) {
  const m = session.mirror;
  const [folded, setFolded] = useState(readFolded);
  const [picked, setPicked] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const { room, tucked } = useCorner(session);
  // Whatever could move the card on: the ground, who lives there, what they want, what is planned.
  void groundRev(m);
  void m.hamletRevision.value;
  void m.villageRevision.value;
  const partner = usePartner(session);
  const half = partner ? halfOf(session) : undefined;
  const list = guideList(g, half);
  const hands = handsOf(session);
  const [late, setLate] = useState<ReadonlySet<string>>(new Set());
  const now = coachNow(m, list, hands, picked, late);
  const done = (g.tasks ?? []).filter((t) => ticked.includes(t.id));
  // In a narrow window a tool's tray takes the corner, and the strip lies on the tray: that is when it is wanted.
  const onTray = tucked && room.narrow ? room.onTray : undefined;
  const hidden = session.ui.tableBack.value ? !tucked : tucked && room.narrow && onTray === undefined;
  const resting = done.length > 0;
  const turn = resting ? undefined : now?.turn;
  const chalk = !hidden && !folded ? turn?.chalk : undefined;
  const lane = resting ? done[0]!.lens : (now?.task.lens ?? 'both');
  // Whoever takes up something else once they have been asked is busy, and is let be. (What they had in hand when it
  // was asked is only the last thing they did.)
  const asked = turn ? `${now!.task.id}:${turn.kind}` : '';
  const had = useRef({ asked: '', tool: '' });
  if (had.current.asked !== asked) had.current = { asked, tool: hands.tool };
  const busy = !!turn && hands.tool !== had.current.tool && !onTheWay(hands, turn);
  const seems = turn?.kind === 'done' ? now!.task.id : null;
  useEffect(() => {
    if (!seems) return;
    const t = setTimeout(() => setLate((was) => new Set([...was, seems])), LATE);
    return () => clearTimeout(t);
  }, [seems]);
  useChalk(session, chalk?.tiles, lane);
  if (hidden) return null;
  const count = listCount(list);
  const fold = (on: boolean) => {
    setFolded(on);
    saveFolded(on);
  };
  const pointer = turn && !folded && !busy && (
    <Pointer key={asked} session={session} turn={turn} paused={hands.paused} />
  );
  const face = {
    'data-testid': 'guide-card',
    'data-step': now?.task.id ?? '',
    'data-turn': resting ? 'ticked' : (turn?.kind ?? ''),
    'data-half': half ?? 'all',
    style: { '--lane': LANE_INK[lane] },
  };
  if (folded || tucked) {
    return (
      <>
        <TableCorner
          session={session}
          room={onTray === undefined ? room : { ...room, bottom: onTray }}
          bare={tucked}
        >
          <CardStock session={session} face="strip">
            <div class={`guide-card folded lane-${lane}`} {...face}>
              {tucked && !folded && (turn || resting) ? (
                <p class="card-in-hand guide-in-hand" data-testid="guide-in-hand">
                  <span class="card-side">
                    <span class={`guide-tick${resting ? ' ticked' : ''}`} aria-hidden="true" />
                  </span>
                  <span class="card-words">
                    <span class="card-text">{resting ? titles(done) : turn!.say}</span>
                    <Along turn={turn} />
                  </span>
                </p>
              ) : (
                <button
                  type="button"
                  class="guide-pill"
                  data-testid="guide-fold"
                  aria-expanded="false"
                  aria-label={guideCopy.unfold}
                  onClick={() => fold(false)}
                >
                  {guideCopy.pill(count.done, count.of)}
                </button>
              )}
            </div>
          </CardStock>
        </TableCorner>
        {pointer}
      </>
    );
  }
  return (
    <>
      <TableCorner session={session} room={room}>
        <CardStock session={session} face="guide">
          <div class={`guide-card lane-${lane}`} {...face} role="group" aria-label={guideCopy.heading}>
            <header class="guide-head">
              <h2 class="guide-heading">{guideCopy.heading}</h2>
              {half && <span class="guide-lane-tag">{guideCopy.lane[half]}</span>}
              <span class="guide-count" data-testid="guide-count">
                {guideCopy.count(count.done, count.of)}
              </span>
              <button
                type="button"
                class="guide-fold"
                data-testid="guide-fold"
                aria-expanded="true"
                aria-label={guideCopy.fold}
                title={guideCopy.fold}
                onClick={() => fold(true)}
              >
                <span aria-hidden="true">&#8211;</span>
              </button>
            </header>
            {resting ? (
              <div class="guide-step ticked" role="status" data-testid="guide-ticked">
                <p class="guide-title">
                  <span class="guide-tick ticked" aria-hidden="true" />
                  <span>{titles(done)}</span>
                </p>
                <p class="guide-say">{remark(count.done)}</p>
              </div>
            ) : (
              now && (
                <Step
                  key={now.task.id}
                  session={session}
                  task={now.task}
                  turn={now.turn}
                  paused={hands.paused}
                  onWhy={() => onNote(now.task.id)}
                />
              )
            )}
            {!resting && now && now.underWay.length > 0 && (
              <ul class="guide-under-way" aria-label={guideCopy.underWay} data-testid="guide-under-way">
                {now.underWay.map(({ task, count: n }) => (
                  <li key={task.id}>
                    <span>{task.title}</span>
                    {n && <span class="guide-so-far">{guideCopy.count(n[0], n[1])}</span>}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              class="guide-list-line"
              data-testid="guide-list"
              aria-expanded={listOpen}
              onClick={() => setListOpen(!listOpen)}
            >
              <span class="guide-caret" aria-hidden="true" />
              {guideCopy.list}
            </button>
            {listOpen && (
              <TaskList
                list={list}
                ticked={ticked}
                now={now?.task.id}
                onPick={(t) => (t.done ? onNote(t.id) : setPicked(t.id))}
                onLetter={() => onNote('welcome')}
              />
            )}
            {half && (
              <Partner
                session={session}
                g={g}
                name={partner!.name}
                lens={otherLens(half)}
                ticked={ticked}
                onNote={onNote}
              />
            )}
          </div>
          <CardFoot session={session} quiet />
        </CardStock>
      </TableCorner>
      {pointer}
    </>
  );
}

const titles = (tasks: readonly GuideTaskView[]): string => guideCopy.ticked(tasks.map((t) => t.title));

/** Lights what is chalked out on the ground for as long as the card asks for it. */
function useChalk(session: Session, tiles: [number, number][] | undefined, tone: GuideView['lens']): void {
  const key = tiles?.map(([x, z]) => `${x},${z}`).join(' ') ?? '';
  useEffect(() => {
    if (!tiles || tiles.length === 0) return;
    setGroundLayer(session, 'chalk', { tiles, tone, lit: true });
    return () => setGroundLayer(session, 'chalk', null);
  }, [session, key, tone]);
}

/** The one thing to do: its name, the sentence, how far along it is, and a hand there for whoever wants one. */
function Step({
  session,
  task,
  turn,
  paused,
  onWhy,
}: {
  session: Session;
  task: GuideTaskView;
  turn: Turn;
  paused: boolean;
  onWhy: () => void;
}) {
  const go = turn.targets.length > 0 || (turn.take && 'panel' in turn.take && turn.kind === 'take');
  return (
    <div class="guide-step" data-testid={`guide-step-${task.id}`}>
      <p class="guide-title">
        <span class="guide-tick" aria-hidden="true" />
        <span>{task.title}</span>
      </p>
      <p key={turn.say} class="guide-say" role="status" data-testid="guide-say">
        {turn.say}
      </p>
      <Along turn={turn} />
      {paused && turn.kind === 'wait' && (
        <p class="guide-paused" data-testid="guide-paused">
          {guideCopy.paused}
        </p>
      )}
      <div class="guide-buttons">
        {(go || turn.chalk) && turn.kind !== 'wait' && turn.kind !== 'done' && (
          <button
            type="button"
            class={`guide-button ${go ? 'show' : ''}`}
            data-testid="guide-show"
            onClick={() => takeMeThere(session, turn)}
          >
            {go ? guideCopy.takeMe : guideCopy.showWhere}
          </button>
        )}
        <button type="button" class="guide-button quiet" data-testid="guide-why" onClick={onWhy}>
          {guideCopy.why}
        </button>
      </div>
    </div>
  );
}

/** How far along: a row of marks for a few of something, a line of print for a way still to be laid. */
function Along({ turn }: { turn: Turn | undefined }) {
  if (turn?.count) {
    const [n, of] = turn.count;
    return (
      <p class="guide-along" data-testid="guide-along" data-n={n} data-of={of}>
        <span class="guide-pips" aria-hidden="true">
          {Array.from({ length: of }, (_, i) => (
            <i key={i} class={i < n ? 'done' : ''} />
          ))}
        </span>
        <span>{guideCopy.count(n, of)}</span>
      </p>
    );
  }
  if (turn?.paces === undefined || turn.paces === 0) return null;
  return (
    <p class="guide-along" data-testid="guide-along" data-paces={turn.paces}>
      {guideCopy.paces(turn.paces)}
    </p>
  );
}

/** The whole list, in the order it is taken up. Any open one can be taken first; a done one's note can be read again. */
function TaskList({
  list,
  ticked,
  now,
  onPick,
  onLetter,
}: {
  list: readonly GuideTaskView[];
  ticked: readonly string[];
  now?: string | undefined;
  onPick: (t: GuideTaskView) => void;
  onLetter?: () => void;
}) {
  return (
    <ul class="guide-tasks">
      {list.map((t) => (
        <li
          key={t.id}
          class={`guide-task lane-${t.lens}${t.done ? ' done' : ''}${ticked.includes(t.id) ? ' fresh' : ''}`}
        >
          <button
            type="button"
            class={`guide-row${t.id === now ? ' open' : ''}`}
            data-testid={`guide-task-${t.id}`}
            data-done={t.done ? 'true' : 'false'}
            aria-current={t.id === now ? 'step' : undefined}
            onClick={() => onPick(t)}
          >
            <span class={`guide-tick${t.done ? ' ticked' : ''}`} aria-hidden="true" />
            <span class="guide-row-title">
              {t.title}
              {t.done && <span class="sr-only"> (ticked off)</span>}
            </span>
          </button>
        </li>
      ))}
      {onLetter && (
        <li>
          <button type="button" class="guide-letter-line" data-testid="guide-read" onClick={onLetter}>
            {guideCopy.letter}
          </button>
        </li>
      )}
    </ul>
  );
}

/** The partner's half, in a line under one's own: what they are at. Opened out, it is all of theirs. */
function Partner({
  session,
  g,
  name,
  lens,
  ticked,
  onNote,
}: {
  session: Session;
  g: GuideView;
  name: string;
  lens: Lens;
  ticked: readonly string[];
  onNote: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const half = guideList(g, lens);
  // (What the two do together is on one's own list already.)
  const theirs = half.filter((t) => t.lens !== 'both');
  if (theirs.length === 0) return null;
  const count = listCount(half);
  // What they are asked for goes by the valley, as it does here; what they have in hand is theirs to know.
  const at = coachNow(session.mirror, half, EMPTY_HANDS);
  return (
    <div class={`guide-partner lane-${lens}`} style={{ '--lane': LANE_INK[lens] }}>
      <button
        type="button"
        class="guide-partner-line"
        data-testid="guide-partner"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span class="guide-caret" aria-hidden="true" />
        <span class="guide-partner-at">{guideCopy.partner(name, at?.task.title)}</span>
        <span class="guide-partner-count">{guideCopy.count(count.done, count.of)}</span>
      </button>
      {open && <TaskList list={theirs} ticked={ticked} onPick={(t) => onNote(t.id)} />}
    </div>
  );
}

/** The card folded to its pill, remembered per browser. */
function readFolded(): boolean {
  try {
    return localStorage.getItem(FOLD_KEY) === '1';
  } catch {
    return false;
  }
}

function saveFolded(on: boolean): void {
  try {
    localStorage.setItem(FOLD_KEY, on ? '1' : '0');
  } catch {
    // Optional storage.
  }
}
