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
import { goalLine } from '../GoalPill';
import { Glyph } from '../icons';
import { panels } from '../panels';
import { AlertsPanel } from '../panels/Alerts';
import { lightAsk, openAsk } from './openAsk';
import {
  askGlyph,
  behindWords,
  clearWords,
  countWords,
  guideOnTable,
  isOpen,
  laneWords,
  lineId,
  stampWords,
  waitingWords,
} from './reading';
import { CORNER, useTableRoom, type Room } from './room';
import { Stamp } from './Stamp';
import { TableThings } from './Things';
import { foldCard, readFold, tableArrows, turnCard } from './turn';
import './table.css';

/** How long a stamp takes to land and settle, and how long the last one is looked at before the card clears. */
const LAND_MS = 900;
const LAST_LOOK_MS = 1900;

/** The corner of the table: the things that lie there, and the card under them. */
export function TableCorner({
  session,
  room,
  children,
}: {
  session: Session;
  room: Room;
  children: ComponentChildren;
}) {
  return (
    <div
      class="table-corner"
      data-testid="table-corner"
      style={{ '--card-width': `${room.width}px`, left: `${CORNER.left}px`, bottom: `${room.bottom}px` }}
      onKeyDown={tableArrows}
    >
      <TableThings session={session} />
      {children}
    </div>
  );
}

/** The card itself: a piece of cream stock, lying a little crooked, that straightens when it is taken up. */
export function CardStock({
  session,
  face,
  children,
}: {
  session: Session;
  face: 'asks' | 'back' | 'clear' | 'guide' | 'strip' | 'waiting';
  children: ComponentChildren;
}) {
  const turning = session.ui.tableTurning.value;
  return (
    <section
      class={`table-card face-${face} ${turning ? `turning-${turning}` : ''}`}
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
  return { room, tucked: book || room.covered, folded: ui.tableFolded.value ?? room.narrow };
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

/** The foot of the card: how much more there is, and the turn to it. */
export function CardFoot({ session, clear = false }: { session: Session; clear?: boolean }) {
  const { wants, news } = useBehind(session);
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

/** The stamps already seen to land, by session: each lands once, whenever this seat first sees it. */
const landed = new WeakMap<Session, Set<string>>();

/** The lines whose stamp comes down now, with its thump. `up` is whether the card's face is in view. */
function useLanding(session: Session, view: TableView | null, up: boolean): ReadonlySet<string> {
  const done = (view?.lines ?? []).filter((l) => !isOpen(l)).map(lineId);
  let book = landed.get(session);
  if (!book && view) {
    // What was stamped before this seat sat down is dry already.
    book = new Set(done);
    landed.set(session, book);
  }
  const fresh = up && book ? done.filter((id) => !book.has(id)) : [];
  const [landing, setLanding] = useState<ReadonlySet<string>>(NONE);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const key = fresh.join('|');
  useEffect(() => {
    if (!key) return;
    for (const id of fresh) book!.add(id);
    audio().cue('stamp');
    setLanding(new Set(fresh));
    setTimeout(() => {
      if (alive.current) setLanding(NONE);
    }, LAND_MS);
  }, [key]);
  return fresh.length > 0 ? new Set([...fresh, ...landing]) : landing;
}

const NONE: ReadonlySet<string> = new Set();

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

/** The first days guide is still out on the partner's table, and this seat has put it away. */
function partnerGuided(session: Session): boolean {
  const g = session.mirror.guide.value;
  if (!g || g.over || session.target.mode === 'solo') return false;
  return session.mirror.seats.value.some((s) => s.seat !== session.seat && !g.hidden[s.seat]);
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
  const landing = useLanding(session, view, !hidden && (strip || !back));
  const cleared = useCleared(view?.clear ?? false, landing.size > 0);
  // The line in hand is put down with the book or the tool it was taken up for.
  useEffect(() => {
    if (!tucked) ui.tableInHand.value = null;
  }, [tucked]);
  // Whatever was lit goes out with the card.
  useEffect(() => () => lightAsk(session, null), []);
  if (hidden) return null;

  const lines = view?.lines ?? [];
  const day = view?.day ?? -1;
  const look = { session, solo, landing };
  if (strip) {
    const inHand = tucked ? lines.find((l) => lineId(l) === ui.tableInHand.value) : undefined;
    return (
      <TableCorner session={session} room={room}>
        <CardStock session={session} face="strip">
          {inHand ? (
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
      <CardStock key={`${day}`} session={session} face={face}>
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
              <AskLine key={lineId(l)} {...look} line={l} />
            ))}
          </ol>
        )}
        {face === 'waiting' && (
          <p class="card-dry" data-testid="card-waiting">
            {day < 0 ? waitingWords(partnerGuided(session)) : 'Nothing wants you today. It cannot last.'}
          </p>
        )}
        <CardFoot session={session} clear={face === 'clear'} />
      </CardStock>
    </TableCorner>
  );
}

/** The morning after a walk the card holds what was noticed on it, and only that. */
function isWalkMorning(lines: readonly TableLine[]): boolean {
  return lines.length > 0 && lines.every((l) => l.key.startsWith('walk:'));
}

interface Look {
  session: Session;
  solo: boolean;
  landing: ReadonlySet<string>;
  line: TableLine;
}

/** Takes a line up: does what a click on it does, and keeps it in hand while its book or tool is out. */
function takeUp(session: Session, line: TableLine): void {
  lightAsk(session, null);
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

/** One ask: its picture and its sentence, and under them, while it is looked at, what would do it. */
function AskLine({ session, line, solo, landing }: Look) {
  const id = lineId(line);
  const open = isOpen(line);
  const count = open ? countWords(line) : null;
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
      class={`card-line lane-${line.lane} ${open ? '' : 'done'} ${landing.has(id) ? 'landing' : ''} ${folding ? 'folding' : ''}`}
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
          {count && <span class="card-count">{count}</span>}
        </span>
        <span class="card-words">
          <span class="card-text">{line.text}</span>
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
      {line.lane === 'both' && open && <Toward session={session} />}
      {stamp && <Stamp id={id} words={stamp} landing={landing.has(id)} />}
    </li>
  );
}

/** Under the line for both: how far along the Charter is, which is what the two lanes are for. */
function Toward({ session }: { session: Session }) {
  const m = session.mirror;
  const g = goalLine(m.charter.value, m.trial.value, m.tick.peek(), m.settings.value.threat === 'peaceful');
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
  const count = open ? countWords(line) : null;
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
        {count && <span class="card-count">{count}</span>}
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
