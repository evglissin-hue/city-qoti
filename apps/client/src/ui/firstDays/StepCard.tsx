// The card on the table while the first days run (docs/spec/17-presentation.md, The first hour): one thing that is
// wanted, in the words of whoever wants it, and how far along it is; the next when that is done. The whole list is
// behind a fold, for whoever would rather choose. What is wanted now is worked out by ui/firstDays/coach.ts from the
// valley as it stands; where it goes and which button it is come later, to whoever is still looking (ladder.ts),
// chalked out on the ground and pointed at (Pointer.tsx). It lies where the card lies, on the same stock, and turns
// over to the same back (ui/table/TableCard.tsx); and while it has nothing to ask it makes room for that card
// (quiet.ts).
import type { FirstAskView, GuideTaskView, GuideView, Lens } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { toggleWalk, walkUi } from '../../app/walk';
import { lookInput } from '../../render/lookInput';
import { setGroundLayer } from '../groundHighlight';
import { guideCopy, guideList, LANE_INK, listCount, otherLens, remark } from '../guide';
import { Portrait } from '../Portrait';
import { openBook, takeOut } from '../table/openAsk';
import { CardFoot, CardStock, TableCorner, useCorner } from '../table/TableCard';
import { lookAt } from './camera';
import { groundRev } from './chalk';
import { coachNow, lensFor, onTheWay, type Hands, type Now, type Turn } from './coach';
import { overHead } from './FirstVoice';
import { useLadder, type Rung } from './ladder';
import { halfOf, usePartner } from './partner';
import { Pointer } from './Pointer';
import { useQuiet } from './quiet';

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
/** How long an evening is offered before the card goes back to work. */
const OFFERED = 40_000;
/** How long the thanks of whoever asked wait to be heard: they may be half way up the lane yet. */
const THANKS_MS = 60_000;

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
  if (take && 'follow' in take) {
    if (walkUi.peek()?.id !== take.follow) toggleWalk(session, take.follow);
    return;
  }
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
  const ui = session.ui;
  const [folded, setFolded] = useState(readFolded);
  const [picked, setPicked] = useState<string | null>(null);
  const listOpen = ui.guideList.value;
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
  /** The task a tool has been taken out for. */
  const held = useRef<string | null>(null);
  const now = coachNow(m, list, hands, picked, late, held.current);
  held.current = hands.tool === 'inspect' || !now ? null : now.task.id;
  const done = (g.tasks ?? []).filter((t) => ticked.includes(t.id));
  // In a narrow window a tool's tray takes the corner, and the strip lies on the tray: that is when it is wanted.
  const onTray = tucked && room.narrow ? room.onTray : undefined;
  const hidden = ui.tableBack.value ? !tucked : tucked && room.narrow && onTray === undefined;
  const resting = done.length > 0;
  const turn = resting ? undefined : now?.turn;
  const lane = resting ? done[0]!.lens : (now?.task.lens ?? 'both');
  const count = listCount(list);
  const quiet = useQuiet(
    session,
    turn?.kind === 'wait' && !listOpen && !folded
      ? { done: count.done, of: count.of, waiting: waitingOn(now!) }
      : null,
    hands.paused,
  );
  // Whoever takes up something else once they have been asked is busy, and is let be. (What they had in hand when it
  // was asked is only the last thing they did.)
  const asked = turn ? `${now!.task.id}:${turn.kind}` : '';
  const had = useRef({ asked: '', tool: '' });
  if (had.current.asked !== asked) had.current = { asked, tool: hands.tool };
  const busy = !!turn && hands.tool !== had.current.tool && !onTheWay(hands, turn);
  const seems = turn?.kind === 'done' || turn?.kind === 'go' ? now!.task.id : null;
  const along = turn?.kind === 'go' && !!walkUi.value;
  useEffect(() => {
    if (!seems || along) return;
    const t = setTimeout(
      () => setLate((was) => new Set([...was, seems])),
      turn?.kind === 'go' ? OFFERED : LATE,
    );
    return () => clearTimeout(t);
  }, [seems, along]);
  const read = !!turn && !hidden && !folded && !busy;
  const { rung, all } = useLadder(now?.task.id ?? '', turn, read);
  useChalk(session, !hidden && !folded && rung > 0 ? turn?.chalk?.tiles : undefined, lane);
  const show = (t: Turn) => {
    all();
    takeMeThere(session, t);
  };
  const [thanks, heard] = useThanks(g, half);
  useVoice(
    session,
    thanks ?? (read && turn.kind === 'take' ? turn.ask : undefined),
    turn && turn.kind === 'take' ? () => show(turn) : undefined,
    heard,
  );
  if (hidden || quiet) return null;
  const fold = (on: boolean) => {
    setFolded(on);
    saveFolded(on);
  };
  const pointer = read && rung > 0 && (
    <Pointer key={asked} session={session} turn={turn} point={rung === 2} paused={hands.paused} />
  );
  const face = {
    'data-testid': 'guide-card',
    'data-step': now?.task.id ?? '',
    'data-turn': resting ? 'ticked' : (turn?.kind ?? ''),
    'data-rung': rung,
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
                    <span class="card-text">{resting ? titles(done) : lineOf(turn!, rung)}</span>
                    <Along turn={turn} rung={rung} />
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
                <Remark session={session} thanks={thanks} done={done} said={remark(count.done)} />
              </div>
            ) : (
              now && (
                <Step
                  key={now.task.id}
                  session={session}
                  task={now.task}
                  turn={now.turn}
                  rung={rung}
                  paused={hands.paused}
                  onShow={() => show(now.turn)}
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
              onClick={() => (ui.guideList.value = !listOpen)}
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

/** Everything the list is waiting for, the one on the card first. */
const waitingOn = (now: Now): string[] => [now.task.title, ...now.underWay.map(({ task }) => task.title)];

/** How it is done is said at the top of the ladder, and at once where it is the news: a lane, an evening, a wait. */
const saysHow = (turn: Turn, rung: Rung): boolean =>
  rung === 2 || (turn.kind !== 'take' && turn.kind !== 'use');

/** The one line there is room for. */
const lineOf = (turn: Turn, rung: Rung): string => (saysHow(turn, rung) ? turn.say : turn.want);

/** Whoever has just been given what they asked for, until they have said what they make of it. */
function useThanks(g: GuideView, half: Lens | undefined): [FirstAskView | undefined, () => void] {
  const asks = (g.asks ?? []).filter((a) => !half || a.lens === half);
  const had = asks.filter((a) => a.at !== undefined);
  const before = useRef<readonly number[] | null>(null);
  const [now, setNow] = useState<FirstAskView>();
  useEffect(() => {
    const was = before.current;
    before.current = had.map((a) => a.residentId);
    // (Whoever had it before this screen looked has said their thanks.)
    const fresh = was && had.find((a) => !was.includes(a.residentId));
    if (!fresh) return;
    setNow(fresh);
    const t = setTimeout(() => setNow(undefined), THANKS_MS);
    return () => clearTimeout(t);
  }, [had.length]);
  return [now, () => setNow(undefined)];
}

/** Hangs somebody's words over their own head (FirstVoice.tsx): their thanks, or what they would like. */
function useVoice(
  session: Session,
  ask: FirstAskView | undefined,
  take: (() => void) | undefined,
  heard: () => void,
): void {
  const act = useRef({ take, heard });
  act.current = { take, heard };
  const line = ask && (ask.at === undefined ? ask.said : ask.thanks);
  useEffect(() => {
    if (!ask || !line) return;
    session.ui.voice.value = {
      id: ask.residentId,
      name: ask.name,
      line,
      ...(ask.at === undefined ? { take: () => act.current.take?.() } : { heard: () => act.current.heard() }),
    };
    return () => void (session.ui.voice.value = null);
  }, [session, ask?.residentId, line]);
}

/** A founder's own words, beside their face. */
function Said({ session, ask, line }: { session: Session; ask: FirstAskView; line: string }) {
  const m = session.mirror;
  const r = m.residents.get(ask.residentId);
  return (
    <div class="guide-said" data-testid="guide-said">
      {r && <Portrait who={lookInput(m, r)} mood={r.moodBand} size={42} />}
      <q>{line}</q>
    </div>
  );
}

/** What is said of a thing just done: by whoever asked for it, unless they are in sight and saying it themselves. */
function Remark({
  session,
  thanks,
  done,
  said,
}: {
  session: Session;
  thanks: FirstAskView | undefined;
  done: readonly GuideTaskView[];
  said: string;
}) {
  const [own] = useState(
    () => !!thanks && done.some((t) => t.id === thanks.task) && !overHead(session, thanks.residentId),
  );
  return own && thanks ? (
    <Said session={session} ask={thanks} line={thanks.thanks} />
  ) : (
    <p class="guide-say">{said}</p>
  );
}

/** Lights what is chalked out on the ground for as long as the card asks for it. */
function useChalk(session: Session, tiles: [number, number][] | undefined, tone: GuideView['lens']): void {
  const key = tiles?.map(([x, z]) => `${x},${z}`).join(' ') ?? '';
  useEffect(() => {
    if (!tiles || tiles.length === 0) return;
    setGroundLayer(session, 'chalk', { tiles, tone, lit: true });
    return () => setGroundLayer(session, 'chalk', null);
  }, [session, key, tone]);
}

/**
 * The one thing to do: its name, what is wanted and by whom, how far along it is, and a hand there for whoever wants
 * one. How it is done comes at the top of the ladder.
 */
function Step({
  session,
  task,
  turn,
  rung,
  paused,
  onShow,
  onWhy,
}: {
  session: Session;
  task: GuideTaskView;
  turn: Turn;
  rung: Rung;
  paused: boolean;
  onShow: () => void;
  onWhy: () => void;
}) {
  const { ask } = turn;
  const go = turn.targets.length > 0 || (turn.take && 'panel' in turn.take && turn.kind === 'take');
  const label =
    turn.kind === 'go' && ask ? guideCopy.goWith(ask.name) : go ? guideCopy.takeMe : guideCopy.showWhere;
  // Their own words stay as long as they wait for it; anybody else's make way for how it is done.
  const theirs = ask && ask.at === undefined;
  const line = theirs && !saysHow(turn, rung) ? '' : lineOf(turn, rung);
  return (
    <div class="guide-step" data-testid={`guide-step-${task.id}`}>
      <p class="guide-title">
        <span class="guide-tick" aria-hidden="true" />
        <span>{task.title}</span>
      </p>
      {theirs && <Said session={session} ask={ask} line={ask.said} />}
      {line && (
        <p key={line} class="guide-say" role="status" data-testid="guide-say">
          {line}
        </p>
      )}
      <Along turn={turn} rung={rung} />
      {paused && turn.kind === 'wait' && (
        <p class="guide-paused" data-testid="guide-paused">
          {guideCopy.paused}
        </p>
      )}
      <div class="guide-buttons">
        {(go || turn.chalk || turn.kind === 'go') && turn.kind !== 'wait' && turn.kind !== 'done' && (
          <button
            type="button"
            class={`guide-button ${go || turn.kind === 'go' ? 'show' : ''}`}
            data-testid="guide-show"
            onClick={onShow}
          >
            {label}
          </button>
        )}
        <button type="button" class="guide-button quiet" data-testid="guide-why" onClick={onWhy}>
          {guideCopy.why}
        </button>
      </div>
    </div>
  );
}

/** How far along: a row of marks for a few of something, and a line of print for a way, once it is chalked out. */
function Along({ turn, rung }: { turn: Turn | undefined; rung: Rung }) {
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
  if (turn?.paces === undefined || turn.paces === 0 || rung === 0) return null;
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
