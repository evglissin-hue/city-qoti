// The card on the table (docs/spec/23-two-at-the-table.md, 1): a small printed card in the lower left
// corner with the day's three asks on it, one in the Hearth's ink, one in the Ledger's and one for both.
// The sim deals it, stamps it and clears it; this draws it. Its back is the feed: everything else the
// town has thought of. It draws when the card, the corner's room or the player's hand changes, and does
// nothing at all on a frame.
import { useComputed, untracked } from '@preact/signals';
import { TICKS_PER_HOUR, type TableLine, type TableView } from '@qoti/sim';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { audio } from '../../audio/api';
import { alertsForLens, computeAlerts } from '../alerts';
import { useGoalLine } from '../GoalPill';
import { guideCopy } from '../guide';
import { Glyph } from '../icons';
import { panels } from '../panels';
import { AlertsPanel } from '../panels/Alerts';
import { holdAsk, lightAsk, openAsk } from './openAsk';
import {
  askGlyph,
  behindWords,
  clearWords,
  countMark,
  countWords,
  FULL_SIZE_MOST,
  guideOnTable,
  isOpen,
  laneWords,
  lineId,
  stampWords,
  waitingWords,
} from './reading';
import { CORNER, useTableRoom, type Room } from './room';
import { Stamp } from './Stamp';
import { layingWay } from '../walk/evening';
import { TableThings } from './Things';
import { foldCard, readFold, tableArrows, turnCard } from './turn';
import './table.css';

/** How long a stamp takes to land and settle, how long a new card takes to be laid down, and how long the
 * last stamp is looked at before the card clears. */
const LAND_MS = 900;
const DEAL_MS = 700;
const LAST_LOOK_MS = 1900;
/** How long the ground stays lit under a place one has only been taken to look at. */
const LOOK_MS = 4000;

/**
 * The corner of the table: the things that lie there, and the card over their lower edges. `bare` leaves
 * the things out, while a book or a tray needs the corner.
 */
export function TableCorner({
  session,
  room,
  bare = false,
  children,
}: {
  session: Session;
  room: Room;
  bare?: boolean;
  children: ComponentChildren;
}) {
  return (
    <div
      class="table-corner"
      data-testid="table-corner"
      style={{ '--card-width': `${room.width}px`, left: `${CORNER.left}px`, bottom: `${room.bottom}px` }}
      onKeyDown={tableArrows}
    >
      {!bare && <TableThings session={session} />}
      {children}
    </div>
  );
}

/** The card itself: a piece of cream stock, lying a little crooked, that straightens when it is taken up. */
export function CardStock({
  session,
  face,
  dealt = false,
  children,
}: {
  session: Session;
  face: 'asks' | 'back' | 'clear' | 'guide' | 'strip' | 'waiting';
  /** It is being laid on the table this moment. */
  dealt?: boolean;
  children: ComponentChildren;
}) {
  const turning = session.ui.tableTurning.value;
  return (
    <section
      class={`table-card face-${face} ${turning ? `turning-${turning}` : ''} ${dealt ? 'dealt' : ''}`}
      data-testid="table-card"
      data-face={face}
      aria-label={face === 'back' ? 'The back of the card' : 'The card on the table'}
    >
      <div class="card-sheet">{children}</div>
    </section>
  );
}

/** What the corner has to go by, for the card and for the guide's list when that is the card. */
export function useCorner(session: Session): { room: Room; tucked: boolean; folded: boolean } {
  const room = useTableRoom();
  const ui = session.ui;
  if (ui.tableFolded.peek() === null) {
    const kept = readFold();
    if (kept !== null) ui.tableFolded.value = kept;
  }
  const open = ui.panel.value;
  const book = !!open && panels.some((p) => p.id === open && p.side === 'book');
  return {
    room,
    tucked: book || room.covered || layingWay.value,
    folded: ui.tableFolded.value ?? room.narrow,
  };
}

/** How many wants and how much news lie on the back for this lens. Looked up on the hour, never on a tick. */
function useBehind(session: Session): { wants: number; news: number } {
  const m = session.mirror;
  const ui = session.ui;
  const hour = useComputed(() => Math.floor(m.tick.value / TICKS_PER_HOUR)).value;
  const lens = ui.lens.value;
  const dismissed = ui.dismissed.value;
  const gaps = m.gaps.value;
  const charter = m.charter.value;
  return useMemo(
    () =>
      untracked(() => {
        const who = {
          seat: session.seat,
          lettersRead: ui.lettersRead.value,
          solo: session.target.mode === 'solo',
        };
        const all = alertsForLens(computeAlerts(m, ui.letters.value, who), lens, dismissed);
        const news = all.filter((a) => a.news).length;
        return { wants: all.length - news, news };
      }),
    [hour, lens, dismissed, gaps, charter],
  );
}

/** The foot of the card: how much more there is, and the turn to it. `quiet` leaves it out while there is nothing. */
export function CardFoot({
  session,
  clear = false,
  quiet = false,
}: {
  session: Session;
  clear?: boolean;
  quiet?: boolean;
}) {
  const { wants, news } = useBehind(session);
  if (quiet && wants + news === 0) return null;
  return (
    <button
      type="button"
      class="card-foot"
      data-testid="card-turn"
      title="Turn the card over: everything else the town has thought of is on its back. (T)"
      onClick={() => turnCard(session, true)}
    >
      <span class="card-behind">{behindWords(wants, news, clear)}</span>
      <svg class="card-turn-mark" viewBox="0 0 16 14" aria-hidden="true">
        <path d="M2.2 8.6 C2.2 4.6 5 2.6 8 2.6 C11.2 2.6 13.4 4.8 13.4 7.6" />
        <path d="M10.6 6 L13.5 8.6 L15.4 5.4" />
      </svg>
    </button>
  );
}

/** What this seat has seen on the table already: the stamps that landed, and the day of the card. */
interface Seen {
  stamps: Set<string>;
  day: number;
}

const seenTables = new WeakMap<Session, Seen>();

/** What was seen, or, the first time the seat sits down, what lies there now: it is dry already. */
function seenOf(session: Session, view: TableView): Seen {
  let seen = seenTables.get(session);
  if (!seen) {
    seen = { stamps: new Set(view.lines.filter((l) => !isOpen(l)).map(lineId)), day: view.day };
    seenTables.set(session, seen);
  }
  return seen;
}

const NONE: ReadonlySet<string> = new Set();

/**
 * What happens on the table while this seat looks on: the stamps that come down now, each once and with
 * its thump whenever the seat first sees it, and whether the card itself was dealt just now. `up` is
 * whether the card's face is in view.
 */
function useArrivals(
  session: Session,
  view: TableView | null,
  up: boolean,
): { landing: ReadonlySet<string>; dealt: boolean } {
  const seen = view && up ? seenOf(session, view) : null;
  const fresh = seen ? view!.lines.filter((l) => !isOpen(l) && !seen.stamps.has(lineId(l))).map(lineId) : [];
  const newDay = !!seen && view!.day !== seen.day;
  const [landing, setLanding] = useState<ReadonlySet<string>>(NONE);
  const [dealt, setDealt] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const later = (ms: number, then: () => void) => setTimeout(() => alive.current && then(), ms);
  const key = fresh.join('|');
  useEffect(() => {
    if (!key) return;
    for (const id of fresh) seen!.stamps.add(id);
    audio().cue('stamp');
    setLanding(new Set(fresh));
    later(LAND_MS, () => setLanding(NONE));
  }, [key]);
  useEffect(() => {
    if (!newDay) return;
    seen!.day = view!.day;
    setDealt(true);
    later(DEAL_MS, () => setDealt(false));
  }, [newDay]);
  return { landing: key ? new Set([...fresh, ...landing]) : landing, dealt: dealt || newDay };
}

/** Whether the card shows itself cleared: a moment after the last stamp has landed, so it can be looked at. */
function useCleared(clear: boolean, landing: boolean): boolean {
  const [shown, setShown] = useState(clear && !landing);
  useEffect(() => {
    if (!clear) {
      setShown(false);
      return;
    }
    if (shown) return;
    const t = setTimeout(() => setShown(true), landing ? LAST_LOOK_MS : 0);
    return () => clearTimeout(t);
    // `landing` only says how long to wait: once waiting, its end changes nothing.
  }, [clear]);
  return clear && shown;
}

/**
 * The line in hand stays lit on the ground until it is done, and is put down with the tool or the book it was
 * taken up for. One that is only a place to look at is in hand for as long as a look takes.
 */
function useInHand(session: Session, line: TableLine | undefined, tucked: boolean): void {
  const busy = tucked || (session.tools?.active.value ?? 'inspect') !== 'inspect';
  const id = line && lineId(line);
  const open = !!line && isOpen(line);
  const used = useRef(false);
  useEffect(() => {
    const putDown = (): void => void (session.ui.tableInHand.value = null);
    if (!id) used.current = false;
    else if (busy) {
      used.current = true;
      if (open) holdAsk(session, line!);
      return () => holdAsk(session, null);
    } else if (used.current || !open) {
      used.current = false;
      putDown();
    } else {
      holdAsk(session, line!);
      const t = setTimeout(putDown, LOOK_MS);
      return () => {
        clearTimeout(t);
        holdAsk(session, null);
      };
    }
    return undefined;
  }, [id, open, busy]);
  // Whatever else was lit goes out with the card.
  useEffect(() => () => holdAsk(session, null), []);
}

/** The first days, in a line, while their list waits for something and this card has their corner: the way back to it. */
function GuideWaits({ session }: { session: Session }) {
  const waits = session.ui.guideQuiet.value;
  if (!waits) return null;
  return (
    <button
      type="button"
      class="card-first-days"
      data-testid="card-first-days"
      title={guideCopy.waitsHint}
      onClick={() => (session.ui.guideList.value = true)}
    >
      <span class="card-days-count">{guideCopy.pill(waits.done, waits.of)}</span>
      {waits.waiting[0] && <span class="card-days-for">{guideCopy.waitsFor(waits.waiting[0])}</span>}
    </button>
  );
}

export function TableCard({ session }: { session: Session }) {
  const m = session.mirror;
  const ui = session.ui;
  const { room, tucked, folded } = useCorner(session);
  const view = m.table.value;
  const solo = session.target.mode === 'solo';
  const standard = m.settings.value.mode === 'standard';
  const guide = guideOnTable(session);
  const back = ui.tableBack.value;
  // The guide's list folds by itself (ui/panels/Guide.tsx); only its back is drawn here.
  const strip = tucked || (folded && !guide);
  const hidden = !standard || (guide && (strip || !back)) || (tucked && room.narrow);
  const { landing, dealt } = useArrivals(session, view, !hidden && (strip || !back));
  const cleared = useCleared(view?.clear ?? false, landing.size > 0);
  const lines = view?.lines ?? [];
  const inHand = lines.find((l) => lineId(l) === ui.tableInHand.value);
  useInHand(session, inHand, tucked);
  if (hidden) return null;

  const day = view?.day ?? -1;
  const look = { session, solo, landing };
  if (strip) {
    return (
      <TableCorner session={session} room={room} bare={tucked}>
        <CardStock session={session} face="strip" dealt={dealt}>
          {inHand && tucked ? (
            <InHand {...look} line={inHand} />
          ) : (
            <>
              {lines.length === 0 && <span class="card-title">On the table</span>}
              {lines.map((l) => (
                <Token key={lineId(l)} {...look} line={l} />
              ))}
              {!tucked && (
                <button
                  type="button"
                  class="card-fold up"
                  data-testid="card-fold"
                  aria-expanded="false"
                  title="Unfold the card."
                  onClick={() => foldCard(session, false)}
                >
                  <FoldMark />
                </button>
              )}
            </>
          )}
        </CardStock>
      </TableCorner>
    );
  }
  if (back) {
    return (
      <TableCorner session={session} room={room}>
        <CardStock session={session} face="back">
          <AlertsPanel session={session} />
        </CardStock>
      </TableCorner>
    );
  }
  const face = cleared ? 'clear' : lines.length > 0 ? 'asks' : 'waiting';
  return (
    <TableCorner session={session} room={room}>
      <CardStock session={session} face={face} dealt={dealt}>
        <header class="card-head">
          <button
            type="button"
            class="card-title"
            data-testid="card-fold"
            aria-expanded="true"
            title="Fold the card down to its marks."
            onClick={() => foldCard(session, true)}
          >
            {isWalkMorning(lines) ? 'What you noticed' : 'On the table'}
          </button>
        </header>
        {face === 'clear' && (
          <>
            <div class="card-stamps" data-testid="card-stamps">
              {lines.map((l) => (
                <Token key={lineId(l)} {...look} line={l} />
              ))}
            </div>
            <p class="card-dry" data-testid="card-clear" role="status">
              {clearWords(day)}
            </p>
          </>
        )}
        {face === 'asks' && (
          <ol class={`card-lines ${lines.length > 3 ? 'many' : ''}`}>
            {lines.map((l) => (
              <AskLine key={lineId(l)} {...look} line={l} held={l === inHand} />
            ))}
          </ol>
        )}
        {face === 'waiting' && (
          <p class="card-dry" data-testid="card-waiting">
            {day < 0 ? waitingWords : 'Nothing wants you today. It cannot last.'}
          </p>
        )}
        <GuideWaits session={session} />
        <CardFoot session={session} clear={face === 'clear'} />
      </CardStock>
    </TableCorner>
  );
}

/** The morning after a walk what is each one's own on the card is what was noticed on it. */
export function isWalkMorning(lines: readonly TableLine[]): boolean {
  const own = lines.filter((l) => l.lane !== 'both');
  return own.length > 0 && own.every((l) => l.key.startsWith('walk:'));
}

interface Look {
  session: Session;
  solo: boolean;
  landing: ReadonlySet<string>;
  line: TableLine;
}

/** Takes a line up: does what a click on it does, and keeps it in hand while its book or tool is out. */
function takeUp(session: Session, line: TableLine): void {
  openAsk(session, line);
  session.ui.tableInHand.value = lineId(line);
}

/** Lights a line's subject on the ground while the pointer or the keyboard rests on it. */
const lights = (session: Session, line: TableLine) => ({
  onMouseEnter: () => lightAsk(session, line),
  onMouseLeave: () => lightAsk(session, null),
  onFocusIn: () => lightAsk(session, line),
  onFocusOut: () => lightAsk(session, null),
});

function Mark({ session, line }: { session: Session; line: TableLine }) {
  return (
    <span class="card-mark one-ink" aria-hidden="true">
      <Glyph id={askGlyph(line, session.mirror.gaps.value?.open)} />
    </span>
  );
}

/** How far along an open line is, under its picture; in full for a reader of the text. */
function Count({ line }: { line: TableLine }) {
  const said = isOpen(line) ? countWords(line) : null;
  if (!said) return null;
  return (
    <>
      <span class="card-count" aria-hidden="true">
        {countMark(line)}
      </span>
      <span class="sr-only">{said}. </span>
    </>
  );
}

/** One ask: its picture and its sentence, and under them, while it is looked at, what would do it. */
function AskLine({ session, line, solo, landing, held }: Look & { held: boolean }) {
  const id = lineId(line);
  const open = isOpen(line);
  const stamp = open ? null : stampWords(line, session.mirror.seats.value, solo);
  const [folding, setFolding] = useState(false);
  const setAside = () => {
    setFolding(true);
    // The corner is seen to fold before the line is gone.
    setTimeout(() => session.submit({ t: 'table.setAside', lane: line.lane, key: line.key }), 170);
    setTimeout(() => setFolding(false), 1500);
  };
  return (
    <li
      class={`card-line lane-${line.lane} ${open ? '' : 'done'} ${landing.has(id) ? 'landing' : ''} ${folding ? 'folding' : ''} ${held && open ? 'held' : ''}`}
      data-testid={`card-line-${line.lane}`}
      data-key={line.key}
      data-done={!open}
      {...lights(session, line)}
    >
      <button
        type="button"
        class="card-ask"
        data-testid={`card-ask-${line.lane}`}
        onClick={() => takeUp(session, line)}
      >
        <span class="card-side">
          <Mark session={session} line={line} />
          <Count line={line} />
        </span>
        <span class="card-words">
          <span class={`card-text ${line.text.length > FULL_SIZE_MOST ? 'long' : ''}`}>{line.text}</span>
          <span class="card-more">
            <span class="card-closes">{stamp ? `${stamp.label}.` : line.closes}</span>
          </span>
        </span>
        <span class="sr-only">, {laneWords(line.lane, solo)}</span>
      </button>
      {open && (
        <button
          type="button"
          class="card-corner"
          data-testid={`card-aside-${line.lane}`}
          title="Not tonight: this one goes away for three days, and another turns up."
          aria-label={`Not tonight: ${line.text}`}
          disabled={folding}
          onClick={setAside}
        >
          <i aria-hidden="true" />
        </button>
      )}
      {line.lane === 'both' && open && !isWalkMorning([line]) && <Toward session={session} />}
      {stamp && <Stamp id={id} words={stamp} landing={landing.has(id)} />}
    </li>
  );
}

/** Under the line for both: how far along the Charter is, which is what the two lanes are for. */
function Toward({ session }: { session: Session }) {
  const g = useGoalLine(session);
  if (!g || g.opens !== 'charter' || !g.count) return null;
  const [met, of] = g.count.split('/').map(Number) as [number, number];
  return (
    <div class="card-more">
      <div>
        <button
          type="button"
          class="card-toward"
          data-testid="card-toward"
          title={`${g.text}\n${g.detail.join('\n')}\nOpens the Charter board.`}
          onClick={() => (session.ui.panel.value = 'charter')}
        >
          <span>
            {g.name}, {met} of {of}
          </span>
          <i class="toward-bar" aria-hidden="true">
            {Array.from({ length: of }, (_, i) => (
              <b key={i} class={i < met ? 'met' : ''} />
            ))}
          </i>
        </button>
      </div>
    </div>
  );
}

/** A line folded down to its mark: on the strip, and in the row of stamps on a clear card. */
function Token({ session, line, solo, landing }: Look) {
  const id = lineId(line);
  const open = isOpen(line);
  const stamp = open ? null : stampWords(line, session.mirror.seats.value, solo);
  const count = open ? countWords(line) : null;
  return (
    <button
      type="button"
      class={`card-token lane-${line.lane} ${open ? '' : 'done'} ${landing.has(id) ? 'landing' : ''}`}
      data-testid={`card-token-${line.lane}`}
      title={`${line.text}\n${stamp ? `${stamp.label}.` : `${line.closes}${count ? `\n${count}.` : ''}`}`}
      aria-label={`${line.text} ${stamp ? stamp.label : line.closes}`}
      onClick={() => takeUp(session, line)}
      {...lights(session, line)}
    >
      <Mark session={session} line={line} />
      {stamp && <Stamp id={id} words={stamp} landing={landing.has(id)} />}
    </button>
  );
}

/** The line in hand, while its book or its tool is out: what to do about it, and how far along it is. */
function InHand({ session, line, solo, landing }: Look) {
  const id = lineId(line);
  const open = isOpen(line);
  const stamp = open ? null : stampWords(line, session.mirror.seats.value, solo);
  return (
    <button
      type="button"
      class={`card-in-hand lane-${line.lane} ${open ? '' : 'done'}`}
      data-testid="card-in-hand"
      title={`${line.text}\n${stamp ? `${stamp.label}.` : line.closes}`}
      onClick={() => takeUp(session, line)}
      {...lights(session, line)}
    >
      <span class="card-side">
        <Mark session={session} line={line} />
        <Count line={line} />
      </span>
      <span class="card-words">
        <span class="card-text">{line.text}</span>
        <span class="card-closes">{line.closes}</span>
      </span>
      {stamp && <Stamp id={id} words={stamp} landing={landing.has(id)} />}
    </button>
  );
}

/** The small crease that folds the card down, or opens it again. */
function FoldMark() {
  return (
    <svg viewBox="0 0 14 10" aria-hidden="true">
      <path d="M2.4 7 L7 2.8 L11.6 7" />
    </svg>
  );
}
