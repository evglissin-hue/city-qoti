// Taking the card up, turning it over and folding it down: what the pointer and the keyboard both do.
import type { Session } from '../../app/session';

/** How long the face in view takes to turn edge-on, and the other to come round, in ms (table.css). */
export const TURN_OUT_MS = 120;
export const TURN_IN_MS = 190;

/** Whether things should simply be where they are going: the calm motion setting, or the system's own. */
export function still(): boolean {
  return (
    document.documentElement.classList.contains('reduced-motion') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

/** Turns the card over (or to the face asked for). */
export function turnCard(session: Session, back = !session.ui.tableBack.peek()): void {
  const ui = session.ui;
  if (ui.tableBack.peek() === back || ui.tableTurning.peek() === 'out') return;
  if (still()) {
    ui.tableBack.value = back;
    return;
  }
  ui.tableTurning.value = 'out';
  setTimeout(() => {
    ui.tableBack.value = back;
    ui.tableTurning.value = 'in';
    setTimeout(() => {
      if (ui.tableTurning.peek() === 'in') ui.tableTurning.value = null;
    }, TURN_IN_MS);
  }, TURN_OUT_MS);
}

/** Where this browser remembers that the player folded the card down (or unfolded it on a narrow window). */
const FOLD_KEY = 'qoti.table.folded';

/** Whether the player folded the card down, or null when they never said. */
export function readFold(): boolean | null {
  try {
    const raw = localStorage.getItem(FOLD_KEY);
    return raw === null ? null : raw === '1';
  } catch {
    return null;
  }
}

export function foldCard(session: Session, on: boolean): void {
  session.ui.tableFolded.value = on;
  try {
    localStorage.setItem(FOLD_KEY, on ? '1' : '0');
  } catch {
    // Optional storage: the card lies open again next visit.
  }
}

// --- The keyboard ----------------------------------------------------------------------------------

/** Everything on the table that takes the keyboard, top to bottom. */
function stops(corner: Element): HTMLElement[] {
  return [...corner.querySelectorAll<HTMLElement>('button:not(:disabled)')].filter(
    (el) => el.tabIndex >= 0 && !el.closest('[hidden]'),
  );
}

/** The table's corner as it stands, if anything lies on it and nothing hides it. */
function corner(): Element | null {
  return [...document.querySelectorAll('.table-corner')].find((el) => !el.closest('[hidden]')) ?? null;
}

function takeUp(): void {
  const at = corner();
  if (!at) return;
  const first = at.querySelector<HTMLElement>('.card-ask, .alert-body, .guide-row, .card-token');
  (first ?? stops(at)[0])?.focus({ preventScroll: true });
}

/**
 * The card's key (T): takes the card up, so the keyboard is on its first line; with the card already in
 * hand it turns it over. False when nothing lies on the table.
 */
export function tableKey(session: Session): boolean {
  const at = corner();
  if (!at) return false;
  if (!at.contains(document.activeElement)) {
    takeUp();
    return true;
  }
  turnCard(session);
  setTimeout(takeUp, still() ? 0 : TURN_OUT_MS + 30);
  return true;
}

/** The arrows walk the card's lines, their corners and the things beside it; Escape puts the card down. */
export function tableArrows(e: KeyboardEvent): void {
  const at = e.currentTarget as Element;
  if (e.key === 'Escape') {
    (document.activeElement as HTMLElement | null)?.blur();
    e.stopPropagation();
    return;
  }
  const down = e.key === 'ArrowDown' || e.key === 'ArrowRight';
  const up = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
  if (!down && !up) return;
  // Anywhere else the arrows are the camera's.
  e.preventDefault();
  e.stopPropagation();
  const all = stops(at);
  const now = all.indexOf(document.activeElement as HTMLElement);
  all[(now + (down ? 1 : -1) + all.length) % all.length]?.focus({ preventScroll: true });
}
