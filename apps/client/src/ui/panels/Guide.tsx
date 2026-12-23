import { MAP_SIZE, TICKS_PER_HOUR, type GuideTaskView, type GuideView, type Lens } from '@qoti/sim';
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadProfile } from '../../app/profile';
import type { Session } from '../../app/session';
import { isTyping } from '../../input/typing';
import type { RenderApi } from '../../render/api';
import { levelY } from '../../render/coords';
import { cardQueue } from '../cards';
import {
  edgeChip,
  founderName,
  guideCopy,
  guideList,
  guideShown,
  holdsClock,
  LANE_INK,
  letterParts,
  listCount,
  notePages,
  noteText,
  otherLens,
  placeName,
  pointDone,
  pointTargets,
  soloGuide,
  targetLabel,
  withPartner,
  type GuideUiNow,
  type Rect,
} from '../guide';
import { fillLetter, givenName } from '../letters';
import { SurveyorStamp } from '../SurveyorStamp';
import { CardFoot, CardStock, TableCorner, useCorner } from '../table/TableCard';
import './guide.css';

/** How long Show me points, unless its job is done first. */
const SHOW_MS = 12_000;
/** How long a fresh tick flourishes and its quiet line stays. */
const TICKED_MS = 9_000;

/** The note sheet: the pages it pages through and the one open. */
interface Sheet {
  pages: string[];
  at: number;
}

/** Per session: the clock held for the welcome ('held'), or already decided ('done'). */
const clockHold = new WeakMap<Session, 'held' | 'done'>();

/**
 * The first days guide (docs/build/cycle-p8-first-hour.md): the County surveyor's welcome
 * letter, then a list card per lens (the seat's own list, the partner's under it), notes to page
 * through, and Show me on request. Hidden per seat; the progress is shared. The welcome opens by
 * itself once per browser and valley, and the farewell at the end.
 */
export function GuidePanel({ session }: { session: Session }) {
  const view = session.mirror.guide.value;
  const g = view && withPartner(view, session.mirror.seats.value.length);
  const seat = session.seat;
  const ui = session.ui;
  const lens = ui.lens.value;
  const valley = session.target.valleyId;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [welcomeRead, setWelcomeRead] = useState(() => readSeen(WELCOME_KEY, valley));
  const [farewellRead, setFarewellRead] = useState(() => readSeen(FAREWELL_KEY, valley));
  const [showing, setShowing] = useState<{ id: string; n: number } | null>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const shown = guideShown(g, seat) && !(g.id === 'farewell' && farewellRead);
  // Only a card actually on show holds it back; post waiting in the pile does not.
  const busy = ui.inviteOpen.value || !!ui.dialog.value || cardQueue(session).length > 0;

  // The clock waits for the welcome: seat 0, once, the first hour at speed 1, even behind the invite.
  useEffect(() => {
    if (!shown || g.id === 'farewell' || clockHold.has(session)) return;
    const hold = holdsClock({
      seat,
      welcomeRead,
      tick: session.mirror.tick.value,
      speed: session.mirror.clock.value.speed,
      ticksPerHour: TICKS_PER_HOUR,
    });
    clockHold.set(session, hold ? 'held' : 'done');
    if (hold) session.submit({ t: 'time.setSpeed', speed: 0 });
  }, [shown, session]);

  // The welcome opens by itself once per browser and valley; the farewell at the end. Each waits
  // its turn behind the invite, the away letter, a story letter and any dialog.
  useEffect(() => {
    if (!shown || busy || sheet) return;
    if (g.id === 'farewell') setSheet({ pages: ['farewell'], at: 0 });
    else if (!welcomeRead) setSheet({ pages: notePages(guideList(g, lens)), at: 0 });
  }, [shown, busy, g?.id, welcomeRead]);

  // A tick lands: the rows flourish and one quiet line says so.
  const fresh = g?.fresh?.join(',') ?? '';
  useEffect(() => {
    if (!fresh) return;
    setTicked(fresh.split(','));
    const t = setTimeout(() => setTicked([]), TICKED_MS);
    return () => clearTimeout(t);
  }, [fresh, g?.step]);

  if (!shown) return null;
  const clockWaits = () => clockHold.get(session) === 'held' && session.mirror.clock.value.speed === 0;
  const release = () => {
    if (clockWaits()) session.submit({ t: 'time.setSpeed', speed: 1 });
    clockHold.set(session, 'done');
  };
  const close = () => {
    const pages = sheet?.pages ?? [];
    setSheet(null);
    if (pages.includes('farewell')) {
      setFarewellRead(true);
      saveSeen(FAREWELL_KEY, valley);
    }
    if (!welcomeRead) {
      setWelcomeRead(true);
      saveSeen(WELCOME_KEY, valley);
    }
    release();
  };
  const skip = () => {
    session.submit({ t: 'guide.setHidden', on: true });
    close();
  };
  const openNote = (list: GuideTaskView[], id: string) => {
    const pages = notePages(list);
    setSheet({ pages, at: Math.max(0, pages.indexOf(id)) });
  };
  const task = showing ? g.tasks?.find((t) => t.id === showing.id) : undefined;
  return (
    <>
      {!sheet && !g.over && (
        <GuideCard
          session={session}
          g={g}
          lens={lens}
          ticked={ticked}
          onNote={openNote}
          onShow={(id) => setShowing({ id, n: (showing?.n ?? 0) + 1 })}
        />
      )}
      {sheet && (
        <GuideNote
          session={session}
          g={g}
          sheet={sheet}
          onPage={(at) => setSheet({ ...sheet, at })}
          onClose={close}
          onSkip={skip}
          startsDay={clockWaits()}
        />
      )}
      {!sheet && task && !task.done && (
        <GuidePointer key={showing!.n} session={session} task={task} onDone={() => setShowing(null)} />
      )}
    </>
  );
}

/**
 * The seat's own list, with the partner's in a line under it, or folded to a pill. While the first days
 * run this is the card on the table: it lies where the card lies, on the same stock, and turns over to
 * the same back (ui/table/TableCard.tsx).
 */
function GuideCard({
  session,
  g,
  lens,
  ticked,
  onNote,
  onShow,
}: {
  session: Session;
  g: GuideView;
  lens: Lens;
  ticked: string[];
  onNote: (list: GuideTaskView[], id: string) => void;
  onShow: (id: string) => void;
}) {
  const [folded, setFolded] = useState(readFolded);
  const [picked, setPicked] = useState<string | null>(null);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const { room, tucked } = useCorner(session);
  const fold = (on: boolean) => {
    setFolded(on);
    saveFolded(on);
  };
  // Its back is up, or there is no room for so much as its pill.
  if (session.ui.tableBack.value ? !tucked : tucked && room.narrow) return null;
  const mine = guideList(g, lens);
  const count = listCount(mine);
  const other = otherLens(lens);
  const theirs = guideList(g, other);
  const theirCount = listCount(theirs);
  const solo = soloGuide(g);
  const style = { '--lane': LANE_INK[lens] };
  const next = mine.find((t) => !t.done);
  const pickedTask = picked ? mine.find((t) => t.id === picked) : undefined;
  const open = pickedTask && !(pickedTask.done && ticked.includes(pickedTask.id)) ? pickedTask : next;
  if (folded || tucked) {
    return (
      <TableCorner session={session} room={room} bare={tucked}>
        <CardStock session={session} face="strip">
          <div
            class={`guide-card folded lane-${lens}`}
            data-testid="guide-card"
            data-step={g.id}
            data-lens={lens}
            style={style}
          >
            {tucked && open ? (
              <p class="card-in-hand guide-in-hand" data-testid="guide-in-hand">
                <span class="card-side">
                  <span class="guide-tick" aria-hidden="true" />
                </span>
                <span class="card-words">
                  <span class="card-text">{open.title}</span>
                  <span class="card-closes">{open.hint}</span>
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
    );
  }
  const titles = (g.tasks ?? []).filter((t) => ticked.includes(t.id)).map((t) => t.title);
  return (
    <TableCorner session={session} room={room}>
      <CardStock session={session} face="guide">
        <div
          class={`guide-card lane-${lens}`}
          data-testid="guide-card"
          data-step={g.id}
          data-lens={lens}
          style={style}
          role="group"
          aria-label={guideCopy.heading}
        >
          <header class="guide-head">
            <h2 class="guide-heading">{guideCopy.heading}</h2>
            <span class="guide-lane-tag">{guideCopy.lane[lens]}</span>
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
          <ul class="guide-tasks">
            {mine.map((t) => (
              <li
                key={t.id}
                class={`guide-task${t.done ? ' done' : ''}${ticked.includes(t.id) ? ' fresh' : ''}`}
              >
                <button
                  type="button"
                  class={`guide-row${t === open ? ' open' : ''}`}
                  data-testid={`guide-task-${t.id}`}
                  data-done={t.done ? 'true' : 'false'}
                  aria-expanded={t === open}
                  onClick={() => setPicked(t.id)}
                >
                  <span class="guide-tick" aria-hidden="true" />
                  <span class="guide-title">
                    {t.title}
                    {t.done && <span class="sr-only"> (ticked off)</span>}
                  </span>
                  {t === next && <span class="guide-next">{guideCopy.next}</span>}
                </button>
                {t === open && (
                  <div class="guide-more">
                    <p class="guide-hint" data-testid="guide-hint">
                      {t.hint}
                    </p>
                    <div class="guide-buttons">
                      {!t.done && t.point && (
                        <button
                          type="button"
                          class="guide-button show"
                          data-testid="guide-show"
                          onClick={() => onShow(t.id)}
                        >
                          {guideCopy.showMe}
                        </button>
                      )}
                      <button
                        type="button"
                        class="guide-button"
                        data-testid="guide-why"
                        onClick={() => onNote(mine, t.id)}
                      >
                        {guideCopy.why}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {titles.length > 0 && (
            <p class="guide-ticked" role="status" data-testid="guide-ticked">
              {guideCopy.ticked(titles)}
            </p>
          )}
          {theirs.length > 0 && (
            <div class={`guide-partner lane-${other}`} style={{ '--lane': LANE_INK[other] }}>
              <button
                type="button"
                class="guide-partner-line"
                data-testid="guide-partner"
                aria-expanded={partnerOpen}
                onClick={() => setPartnerOpen(!partnerOpen)}
              >
                <span class="guide-caret" aria-hidden="true" />
                {guideCopy.partner(other, theirCount.done, theirCount.of, solo)}
              </button>
              {partnerOpen && (
                <ul class="guide-tasks partner">
                  {theirs.map((t) => (
                    <li
                      key={t.id}
                      class={`guide-task${t.done ? ' done' : ''}${ticked.includes(t.id) ? ' fresh' : ''}`}
                    >
                      <button
                        type="button"
                        class="guide-row"
                        data-testid={t.lens === 'both' ? undefined : `guide-task-${t.id}`}
                        data-done={t.done ? 'true' : 'false'}
                        onClick={() => onNote(theirs, t.id)}
                      >
                        <span class="guide-tick" aria-hidden="true" />
                        <span class="guide-title">
                          {t.title}
                          {t.done && <span class="sr-only"> (ticked off)</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <CardFoot session={session} />
      </CardStock>
    </TableCorner>
  );
}

/**
 * On the first morning the welcome letter stood over the hamlet it describes. Unless the
 * player has moved the camera, the town's start area moves to the middle of the room right of the
 * letter (none on a narrow screen, where the letter is most of it). True when it moved.
 */
export function frameTownBeside(session: Session, letter: HTMLElement): boolean {
  const renderer = session.renderer;
  if (!renderer || !renderer.atStartView()) return false;
  const width = renderer.three.domElement.clientWidth || innerWidth;
  const right = letter.getBoundingClientRect().right;
  const room = width - right;
  if (room < width * 0.3) return false;
  const [x, z] = startCenter(session);
  const at = renderer.rig.offsetFocus(x, z, right + room / 2 - width / 2);
  renderer.rig.focus(at.x, at.z);
  renderer.rig.snap();
  renderer.markStartView();
  return true;
}

/** When the notes close on a view the player has not moved, the town glides back to the middle. */
function centerTown(session: Session): void {
  const renderer = session.renderer;
  if (!renderer || !renderer.atStartView()) return;
  const [x, z] = startCenter(session);
  renderer.rig.focus(x, z);
  renderer.markStartView();
}

function startCenter(session: Session): [number, number] {
  const [x0, z0, x1, z1] = session.mirror.meta.startArea;
  return [(x0 + x1 + 1) / 2, (z0 + z1 + 1) / 2];
}

/** The note sheet: the welcome and a list's notes on the story letter sheet, paged. */
function GuideNote({
  session,
  g,
  sheet,
  onPage,
  onClose,
  onSkip,
  startsDay,
}: {
  session: Session;
  g: GuideView;
  sheet: Sheet;
  onPage: (at: number) => void;
  onClose: () => void;
  onSkip: () => void;
  startsDay: boolean;
}) {
  const { pages, at } = sheet;
  const id = pages[at] ?? 'welcome';
  const town = session.mirror.settings.value.townName;
  const me = session.mirror.seats.value.find((s) => s.seat === session.seat);
  // A solo valley has one founder: the surveyor writes to them by name (it reads "Dear both" again
  // from the day the valley moves online). A valley file with two seats opened solo still has its
  // pair, and its together task, so it reads as written.
  const solo = session.target.mode === 'solo' && session.mirror.seats.value.length < 2;
  const note = noteText(id, g, solo);
  const reader = solo ? founderName(me?.name, loadProfile().name) : (givenName(me?.name) ?? 'neighbor');
  const { salutation, body, signature } = letterParts(fillLetter(note.letter, town, reader));
  const farewell = id === 'farewell';
  const task = g.tasks?.find((t) => t.id === id);
  const lane: GuideView['lens'] = task?.lens ?? 'both';
  const paged = pages.length > 1;
  const letter = useRef<HTMLDivElement>(null);
  const framed = useRef(false);
  // The welcome stands on the left; the town it describes stands in the light beside it.
  useEffect(() => {
    if (id === 'welcome' && letter.current && frameTownBeside(session, letter.current)) framed.current = true;
  }, [id, session]);
  useEffect(
    () => () => {
      if (framed.current) centerTown(session);
    },
    [session],
  );
  const page = useRef({ at, n: pages.length, onPage, onClose });
  page.current = { at, n: pages.length, onPage, onClose };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // A field over the letter (a note to the builders) keeps its own keys: Esc, and the arrows
      // that move its caret.
      if (isTyping(e)) return;
      const p = page.current;
      if (e.key === 'Escape') {
        e.stopPropagation();
        p.onClose();
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // The arrows page the notes here, not the camera behind the sheet.
      e.stopPropagation();
      e.preventDefault();
      const to = p.at + (e.key === 'ArrowLeft' ? -1 : 1);
      if (to >= 0 && to < p.n) p.onPage(to);
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, []);
  const meta = farewell ? guideCopy.farewell : id === 'welcome' ? guideCopy.welcome : (note.title ?? '');
  return (
    <div
      class="modal-backdrop letter-backdrop guide-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={letter}
        class={`away-letter story-letter guide-letter lane-${lane}`}
        role="dialog"
        aria-label="A note from the County surveyor"
        data-testid="guide-letter"
        data-step={id}
      >
        <span class="postage guide-postage" aria-hidden="true">
          <SurveyorStamp />
          <span class="guide-stamp-lane" style={{ '--lane': LANE_INK[lane] }} />
        </span>
        <p class="letter-meta">
          {meta}
          {task && <span>, {guideCopy.lane[task.lens]}</span>}
          {task?.done && <span class="guide-letter-done"> (done)</span>}
        </p>
        <p class="letter-salutation">{salutation}</p>
        {body.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        {signature && (
          <p class="letter-signoff">
            <span class="signature">{signature}</span>
          </p>
        )}
        {note.hint && (
          <p class="letter-ps" data-testid="guide-ps">
            P.S. {note.hint}
          </p>
        )}
        {paged && (
          <nav class="guide-pager" aria-label="Notes">
            <button
              type="button"
              class="guide-page-button"
              data-testid="guide-prev"
              aria-label={guideCopy.prev}
              disabled={at === 0}
              onClick={() => onPage(at - 1)}
            >
              <span aria-hidden="true">&#8249;</span>
            </button>
            <span class="guide-page-count" data-testid="guide-page">
              {guideCopy.note(at + 1, pages.length)}
            </span>
            <button
              type="button"
              class="guide-page-button"
              data-testid="guide-next"
              aria-label={guideCopy.nextNote}
              disabled={at >= pages.length - 1}
              onClick={() => onPage(at + 1)}
            >
              <span aria-hidden="true">&#8250;</span>
            </button>
          </nav>
        )}
        <div class="actions">
          {id === 'welcome' && (
            <button
              type="button"
              class="link guide-skip"
              data-testid="guide-skip"
              title={guideCopy.skipHint}
              onClick={onSkip}
            >
              {guideCopy.skip}
            </button>
          )}
          <button type="button" class="primary" data-testid="guide-letter-close" onClick={onClose}>
            {farewell ? guideCopy.done : startsDay ? guideCopy.startDay : guideCopy.close}
          </button>
        </div>
      </div>
    </div>
  );
}

/** What Show me draws this frame. */
interface Marks {
  /** A pulsing outline round a control, with a paper label beside it. */
  ui?: { id: string; box: Rect; label: string; below: boolean; lx: number };
  /** A ring on the ground and a pin above it, for a tile on screen. */
  pin?: { x: number; y: number };
  /** A paper chip at the screen edge, for a tile off screen. */
  chip?: { x: number; y: number; angle: number };
}

/**
 * Show me: for about twelve seconds, or until its job is done, an outline and a label at the
 * control the task is about (or the way to it), and at its place on the map a ring and a pin, or
 * when it is off screen a named chip at the edge that flies the camera there. Redrawn each frame so
 * it follows the camera.
 */
function GuidePointer({
  session,
  task,
  onDone,
}: {
  session: Session;
  task: GuideTaskView;
  onDone: () => void;
}) {
  const [marks, setMarks] = useState<Marks>({});
  const [fading, setFading] = useState(false);
  const chipRef = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const step = () => {
      const left = SHOW_MS - (performance.now() - start);
      if (left <= 0) {
        done.current();
        return;
      }
      frame = requestAnimationFrame(step);
      setFading(left < 900);
      const r = chipRef.current?.getBoundingClientRect();
      const size = r && r.width > 0 ? { w: r.width, h: r.height } : { w: 180, h: 36 };
      const next = pointerMarks(session, task, size);
      if (!next) {
        done.current();
        return;
      }
      setMarks((m) => (sameMarks(m, next) ? m : next));
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [session, task.id]);
  const tile = task.point?.tile;
  const fly = () => {
    if (tile) session.renderer?.focus(tile[0] + 0.5, tile[1] + 0.5);
  };
  const { ui, pin, chip } = marks;
  return (
    <div class={`guide-layer${fading ? ' fading' : ''}`}>
      {ui && (
        <>
          <span
            class="guide-outline"
            data-testid="guide-outline"
            data-target={ui.id}
            style={{ left: ui.box.x, top: ui.box.y, width: ui.box.w, height: ui.box.h }}
          />
          <span
            class={`guide-label ${ui.below ? 'below' : 'above'}`}
            data-testid="guide-label"
            style={{ left: ui.lx, top: ui.below ? ui.box.y + ui.box.h + 8 : ui.box.y - 8 }}
          >
            {ui.label}
          </span>
        </>
      )}
      {pin && (
        <>
          <span class="guide-ring" style={{ left: pin.x, top: pin.y }} />
          <span class="guide-pin" data-testid="guide-pin" style={{ left: pin.x, top: pin.y }}>
            <svg viewBox="0 0 20 28" aria-hidden="true">
              <path d="M10 27 C4 18 1 14 1 9.5 A9 9 0 0 1 19 9.5 C19 14 16 18 10 27 Z" />
              <circle cx="10" cy="9.5" r="3.4" />
            </svg>
          </span>
        </>
      )}
      {chip && (
        <button
          ref={chipRef}
          type="button"
          class="guide-chip"
          data-testid="guide-chip"
          style={{ left: chip.x, top: chip.y }}
          aria-label={`${placeName(task.id)}: take me there`}
          onClick={fly}
        >
          <span class="guide-chip-caret" style={{ transform: `rotate(${chip.angle}rad)` }} aria-hidden="true">
            <svg viewBox="0 0 12 12">
              <path d="M2 2 L10 6 L2 10" />
            </svg>
          </span>
          {placeName(task.id)}
        </button>
      )}
    </div>
  );
}

const PAD = 6;
/** Where the chip may never sit: the toolbar, the minimap, the corner buttons, the card and the columns. */
const BLOCKERS = [
  '.toolbar',
  '[data-testid="minimap"]',
  '.view-corner',
  '.table-corner',
  '.side.left > *',
  '.side.right > *',
  '.debug-overlay',
];

/** What Show me draws this frame, or null once there is nothing left to point at. */
function pointerMarks(
  session: Session,
  task: GuideTaskView,
  chipSize: { w: number; h: number },
): Marks | null {
  const ui = session.ui;
  const now: GuideUiNow = {
    lens: ui.lens.value,
    panel: ui.panel.value,
    overlay: ui.overlay.value,
    tool: session.tools?.active.value ?? null,
    overlayListOpen: !!document.querySelector('[data-testid="overlay-list"]'),
  };
  const tile = task.point?.tile;
  if (!tile && pointDone(task, now)) return null;
  const out: Marks = {};
  // A letter, the Settings card or a dialog over the valley: nothing until it is put away.
  if (document.querySelector('.modal-backdrop')) return out;
  const w = innerWidth;
  const h = innerHeight;
  for (const id of pointTargets(task, now)) {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const r = el?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) continue;
    // Toolbar buttons sit low: the label stands above. Anything near the top: below.
    out.ui = {
      id,
      box: { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 },
      label: targetLabel(id, task),
      below: r.top < 140,
      lx: Math.min(w - 70, Math.max(70, r.left + r.width / 2)),
    };
    break;
  }
  const api = session.renderer as unknown as Partial<RenderApi> | null;
  if (tile && api?.project) {
    const x = Math.max(0, Math.min(MAP_SIZE - 1, tile[0]));
    const z = Math.max(0, Math.min(MAP_SIZE - 1, tile[1]));
    const p = api.project.call(api, x + 0.5, levelY(session.mirror.height(x, z)), z + 0.5);
    if (p) {
      const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 60;
      const frame: Rect = { x: 8, y: top + 8, w: w - 16, h: h - top - 16 };
      const blocked = blockedRects();
      const inside =
        p.onScreen &&
        p.x > frame.x + 20 &&
        p.x < frame.x + frame.w - 20 &&
        p.y > frame.y + 30 &&
        p.y < frame.y + frame.h - 10 &&
        !blocked.some((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (inside) out.pin = { x: p.x, y: p.y };
      else out.chip = edgeChip(p, chipSize, frame, blocked);
    }
  }
  return out;
}

function blockedRects(): Rect[] {
  const out: Rect[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(BLOCKERS.join(','))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return out;
}

function near(a: number | undefined, b: number | undefined): boolean {
  return a === b || (a !== undefined && b !== undefined && Math.abs(a - b) < 0.5);
}

function sameMarks(a: Marks, b: Marks): boolean {
  if (a.ui?.id !== b.ui?.id || !near(a.ui?.box.x, b.ui?.box.x) || !near(a.ui?.box.y, b.ui?.box.y))
    return false;
  if (!near(a.ui?.box.w, b.ui?.box.w)) return false;
  if (!near(a.pin?.x, b.pin?.x) || !near(a.pin?.y, b.pin?.y)) return false;
  if (!near(a.chip?.x, b.chip?.x) || !near(a.chip?.y, b.chip?.y)) return false;
  return Math.abs((a.chip?.angle ?? 0) - (b.chip?.angle ?? 0)) < 0.01;
}

/** Settings: show or hide the guide for this seat only. Only while the guide is still running. */
export function GuideSetting({ session }: { session: Session }) {
  const g = session.mirror.guide.value;
  if (!g || g.over) return null;
  const on = !g.hidden[session.seat];
  return (
    <label class="check">
      <input
        type="checkbox"
        checked={on}
        data-testid="guide-setting"
        onChange={(e) =>
          session.submit({ t: 'guide.setHidden', on: !(e.target as HTMLInputElement).checked })
        }
      />
      <span>
        {guideCopy.show}{' '}
        <span class="muted">
          {session.target.mode === 'solo' ? guideCopy.settingsHintSolo : guideCopy.settingsHint}
        </span>
      </span>
    </label>
  );
}

const FAREWELL_KEY = 'qoti.guide.farewell.v1';
const WELCOME_KEY = 'qoti.guide.welcome.v1';
const FOLD_KEY = 'qoti.guide.fold.v1';

/** Whether this browser already read a letter in this valley (a per-viewer nicety). */
function readSeen(key: string, valley: string): boolean {
  try {
    const seen = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(seen) && seen.includes(valley);
  } catch {
    return false;
  }
}

function saveSeen(key: string, valley: string): void {
  try {
    const seen = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    const list = Array.isArray(seen) ? (seen as string[]).slice(-49) : [];
    if (!list.includes(valley)) list.push(valley);
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Optional storage: the letter may show again next visit.
  }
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
