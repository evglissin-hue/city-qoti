// A crash that reaches the builders (P13). Three ways an error surfaces: the interface's error
// boundary (ui/CrashCard.tsx), the window's `error` and `unhandledrejection` events, and the sim
// worker's own error message. Each is reported once, with the build, the sim version, the turn, the
// state hash and the seat, and kept with the valley beside the perf runs (net/reports.ts); the player
// sees a calm card with a way back (ui/CrashCard.tsx). A crash on the title screen has no valley to
// be kept with, so it only shows the card.
import { signal } from '@preact/signals';
import type { CrashWhere, ReportContext } from '@qoti/protocol';
import { reportStore, type ReportTarget } from '../net/reports';

/** What the card shows: the first crash of this page, until the player carries on. */
export interface Crash {
  where: CrashWhere;
  message: string;
  /** True when the part of the screen that failed is gone (the boundary caught it). */
  fatal: boolean;
  /** Whether the report was kept with the valley (null while it is on its way, or with no valley). */
  kept: boolean | null;
}

export const crashed = signal<Crash | null>(null);

/** The valley on screen, as the game chunk registers it (GameView); null on the title. */
export interface CrashHost {
  target: ReportTarget;
  context(): ReportContext;
}

let host: CrashHost | null = null;

export function setCrashHost(h: CrashHost | null): void {
  host = h;
}

/** At most this many reports a page, so a loop that throws every frame sends a handful, not a flood. */
export const CRASHES_PER_PAGE = 5;
/** Each crash this page has reported (by where, message and first stack line), and whether it was kept. */
const fates = new Map<string, boolean>();
let sent = 0;

/**
 * Errors that are the browser's, an extension's or the network's, not the game's: a fetch that
 * could not reach the relay is a condition the connection handles, not a crash.
 */
export function isNoise(message: string, filename?: string): boolean {
  if (/ResizeObserver loop/i.test(message)) return true;
  if (/^(AbortError|NotAllowedError)\b/.test(message)) return true;
  if (/Failed to fetch|NetworkError|Load failed|network connection was lost/i.test(message)) return true;
  // A cross-origin script's error arrives as just "Script error." with nothing to act on.
  if (/^Script error\.?$/i.test(message.trim())) return true;
  if (filename && typeof location !== 'undefined' && !filename.startsWith(location.origin)) {
    // Extensions inject their own scripts; their errors are not ours.
    if (/^(chrome|moz|safari)(-web)?-extension:/.test(filename)) return true;
  }
  return false;
}

function describeError(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) {
    return { message: `${error.name}: ${error.message}`, stack: error.stack ?? '' };
  }
  try {
    return { message: typeof error === 'string' ? error : JSON.stringify(error), stack: '' };
  } catch {
    return { message: String(error), stack: '' };
  }
}

export interface CrashOptions {
  /** The part of the screen that failed is gone (the boundary caught it): no carrying on. */
  fatal?: boolean;
  /** False when another card already tells the player (the session's own failure screen). */
  show?: boolean;
}

/** Reports an error and puts the card up. Returns the report's fate (false when not sent). */
export async function reportCrash(
  error: unknown,
  where: CrashWhere,
  { fatal = false, show = true }: CrashOptions = {},
): Promise<boolean> {
  const { message, stack } = describeError(error);
  const firstLine = stack.split('\n').find((l) => l.trim().startsWith('at ')) ?? '';
  const key = `${where}|${message}|${firstLine.trim()}`;
  // The card shows the first crash of the page, or a fatal one over a passing one.
  const current = crashed.value;
  let card: Crash | null = null;
  if (show && (!current || (fatal && !current.fatal))) {
    card = { where, message, fatal, kept: host ? null : false };
    crashed.value = card;
  }
  const known = fates.get(key);
  if (known !== undefined || sent >= CRASHES_PER_PAGE || !host) {
    // Already reported this page (or too many, or no valley): the card says how the first went.
    if (card && crashed.value === card) crashed.value = { ...card, kept: known ?? false };
    console.error(`[qoti] ${where} error:`, error);
    return false;
  }
  fates.set(key, false);
  sent++;
  // The store never throws, but the context is read from a session that may be half torn down.
  const h = host;
  const kept = await Promise.resolve()
    .then(() => reportStore(h.target).put({ kind: 'crash', ...h.context(), where, message, stack }))
    .catch(() => false);
  fates.set(key, kept);
  if (card && crashed.value === card) crashed.value = { ...card, kept };
  // Kept for whoever looks at the console too.
  console.error(`[qoti] ${where} error${kept ? ' (kept with the valley)' : ''}:`, error);
  return kept;
}

/** The player carries on after a crash that left the screen working. */
export function dismissCrash(): void {
  if (crashed.value && !crashed.value.fatal) crashed.value = null;
}

let installed = false;

/** The window's handlers, once per page (main.tsx). */
export function installCrashHandlers(target: Window = window): void {
  if (installed) return;
  installed = true;
  target.addEventListener('error', (e: ErrorEvent) => {
    if (isNoise(e.message ?? '', e.filename)) return;
    void reportCrash(e.error ?? new Error(e.message), 'window');
  });
  target.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
    const { message } = describeError(e.reason);
    if (isNoise(message)) return;
    void reportCrash(e.reason, 'promise');
  });
}

/** Tests only: forget what this page has sent. */
export function resetCrashesForTest(): void {
  fates.clear();
  sent = 0;
  host = null;
  crashed.value = null;
}
