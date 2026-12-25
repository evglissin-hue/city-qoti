import { TICKS_PER_HOUR } from '@qoti/sim';
import { useEffect, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { cardQueue } from '../cards';
import { Note } from '../firstDays/Note';
import { Postcard } from '../firstDays/Postcard';
import { StepCard } from '../firstDays/StepCard';
import { guideShown, holdsClock, withPartner } from '../guide';
import './guide.css';

/** How long a task that has just been ticked is looked at before the card asks for the next. */
const TICKED_MS = 3_600;

/** Per session: the clock held for the welcome ('held'), or already decided ('done'). */
const clockHold = new WeakMap<Session, 'held' | 'done'>();

/**
 * The first days guide: the County surveyor's welcome on a postcard, then one thing to do at a time on the card on
 * the table (ui/firstDays), his reasons for whoever asks, and his goodbye at the end. Hidden per seat; the progress
 * is shared. The welcome lies there by itself once per browser and valley, and the farewell comes at the end.
 */
export function GuidePanel({ session }: { session: Session }) {
  const view = session.mirror.guide.value;
  const g = view && withPartner(view, session.mirror.seats.value.length);
  const seat = session.seat;
  const ui = session.ui;
  const valley = session.target.valleyId;
  const [note, setNote] = useState<string | null>(null);
  const [welcomeRead, setWelcomeRead] = useState(() => readSeen(WELCOME_KEY, valley));
  const [farewellRead, setFarewellRead] = useState(() => readSeen(FAREWELL_KEY, valley));
  const [ticked, setTicked] = useState<string[]>([]);
  const shown = guideShown(g, seat) && !(g.id === 'farewell' && farewellRead);
  // Only a card actually on show holds it back; post waiting in the pile does not.
  const busy = ui.inviteOpen.value || !!ui.dialog.value || cardQueue(session).length > 0;
  const tool = session.tools?.active.value ?? 'inspect';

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

  // The farewell comes by itself, and waits its turn behind the invite, a story letter and any dialog.
  useEffect(() => {
    if (shown && !busy && !note && g.id === 'farewell') setNote('farewell');
  }, [shown, busy, g?.id]);

  // A tick lands: the card says so for a moment, and goes on.
  const fresh = g?.fresh?.join(',') ?? '';
  useEffect(() => {
    if (!fresh) return;
    setTicked(fresh.split(','));
    const t = setTimeout(() => setTicked([]), TICKED_MS);
    return () => clearTimeout(t);
  }, [fresh, g?.step]);

  const start = () => {
    if (!welcomeRead) {
      setWelcomeRead(true);
      saveSeen(WELCOME_KEY, valley);
    }
    // The clock the welcome was holding goes, unless somebody has seen to it already.
    if (clockHold.get(session) === 'held' && session.mirror.clock.value.speed === 0)
      session.submit({ t: 'time.setSpeed', speed: 1 });
    clockHold.set(session, 'done');
  };

  // Whoever takes up a tool with the postcard still lying there has begun.
  useEffect(() => {
    if (shown && !welcomeRead && !g.over && tool !== 'inspect') start();
  }, [tool]);

  if (!shown) return null;
  if (note) {
    const close = () => {
      setNote(null);
      if (note !== 'farewell') return;
      setFarewellRead(true);
      saveSeen(FAREWELL_KEY, valley);
    };
    return <Note session={session} g={g} id={note} onClose={close} />;
  }
  if (g.over) return null;
  if (!welcomeRead) {
    const skip = () => {
      session.submit({ t: 'guide.setHidden', on: true });
      start();
    };
    return <Postcard session={session} onStart={start} onSkip={skip} />;
  }
  return <StepCard session={session} g={g} ticked={ticked} onNote={setNote} />;
}

const FAREWELL_KEY = 'qoti.guide.farewell.v1';
const WELCOME_KEY = 'qoti.guide.welcome.v1';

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
