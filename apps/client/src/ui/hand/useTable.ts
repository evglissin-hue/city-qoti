// How the table moves from one state to the next on this screen: what stands on it now (which may be a
// moment behind the sim, for a pass or a turn-over to be seen), its measures, and where the other player's
// attention is.
import type { DraftView, HandView } from '@qoti/sim';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Session } from '../../app/session';
import { audio } from '../../audio/api';
import { CARD, type Stage, stageFor } from './poses';
import { between } from './tableState';
import type { Other } from './words';

/** Whether things should simply be where they are going: the calm motion setting, or the system's own. */
export function still(): boolean {
  return (
    document.documentElement.classList.contains('reduced-motion') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
}

/** How long two finished choices are looked at before the cards go across, and before they turn, in ms. */
const PASS_AFTER = 520;
const TURN_AFTER = 900;
/** How long the cards that are not the season's take to leave the table (hand.css). */
export const AWAY_MS = 900;

/**
 * The table as it is to be drawn. A choice that ends a round arrives with everything it brings; this
 * stops at the two finished choices first, then lets go. Whatever has come in meanwhile is shown at once.
 */
export function useShown(view: HandView): { shown: HandView; moving: boolean } {
  const [shown, setShown] = useState(view);
  const latest = useRef(view);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [moving, setMoving] = useState(false);
  latest.current = view;
  useEffect(() => {
    if (timer.current !== null) return;
    const stop = still() ? null : between(shown, view);
    if (!stop) {
      setShown(view);
      return;
    }
    setShown(stop);
    setMoving(true);
    timer.current = setTimeout(
      () => {
        timer.current = null;
        setMoving(false);
        setShown(latest.current);
      },
      view.draft ? PASS_AFTER : TURN_AFTER,
    );
  }, [view]);
  useEffect(() => () => void (timer.current !== null && clearTimeout(timer.current)), []);
  return { shown, moving };
}

/** The sounds of the table, from what changed on it: cards down, across, turned over. */
export function useTableSounds(shown: HandView): void {
  const was = useRef<HandView | null>(null);
  useEffect(() => {
    const before = was.current;
    was.current = shown;
    const d = shown.draft;
    if (!before) {
      if (d && d.round === 1 && d.picked.every((p) => p === null)) audio().cue('card-deal');
      return;
    }
    const b = before.draft;
    if (!b) {
      if (d) audio().cue('card-deal');
      return;
    }
    if (!d) {
      if (shown.season) audio().cue('card-turn');
      return;
    }
    if (d.round !== b.round) audio().cue('card-pass');
    else if (d.picked.some((p, i) => p !== null && p !== b.picked[i])) audio().cue('card-down');
  }, [shown]);
}

/** When whoever sits in thinks about it: which card of theirs is up, from when, in ms from the round's start. */
const MUSING: readonly (readonly [at: number, up: number | null])[] = [
  [900, 0],
  [1700, 1],
  [2500, null],
  [3000, 0],
  [3900, null],
];
const MUSED = 4300;

/**
 * The town's own choose the moment a round begins, and are seen to think about it for a few seconds all
 * the same: which of their cards is up now, null for none, undefined once they have made up their mind.
 * Whoever is quicker does not wait for them.
 */
export function useMusing(
  draft: DraftView,
  other: Other,
  held: number,
  chosen: boolean,
): number | null | undefined {
  const [up, setUp] = useState<number | null | undefined>(null);
  const muses = other.kind !== 'founder' && held > 1 && !chosen;
  useEffect(() => {
    if (!muses || still()) {
      setUp(undefined);
      return;
    }
    setUp(null);
    // Not the same card first every time: it is their hand, and it changes.
    const from = draft.season + draft.round;
    const timers = MUSING.map(([at, n]) =>
      setTimeout(() => setUp(n === null ? null : (from + n * 2) % held), at),
    );
    timers.push(setTimeout(() => setUp(undefined), MUSED));
    return () => timers.forEach(clearTimeout);
  }, [draft.season, draft.round, muses]);
  return muses ? up : undefined;
}

/** The table's measures, kept current as the window or the size of the interface changes. */
export function useStage(): [RefObject<HTMLDivElement | null>, Stage] {
  const ref = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>(() => stageFor(1280, 740, 16));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const { width, height } = el.getBoundingClientRect();
      // A test's window has no size: the table keeps the measures of a small laptop.
      if (width < 1 || height < 1) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setStage((s) => (s.w === width && s.h === height && s.rem === rem ? s : stageFor(width, height, rem)));
    };
    read();
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    watcher?.observe(el);
    addEventListener('resize', read);
    return () => {
      watcher?.disconnect();
      removeEventListener('resize', read);
    };
  }, []);
  return [ref, stage];
}

// --- Turned over once a screen ----------------------------------------------------------------------

const KEY = 'qoti.hand.turned.';

const turnedKey = (s: Session) => `${KEY}${s.target.valleyId}.${s.seat}`;

/** Whether this seat has seen the season's two turned over. */
export function hasSeenTurn(session: Session, season: number): boolean {
  try {
    return Number(localStorage.getItem(turnedKey(session)) ?? -1) >= season;
  } catch {
    return true;
  }
}

export function markSeenTurn(session: Session, season: number): void {
  try {
    localStorage.setItem(turnedKey(session), String(season));
  } catch {
    // Optional storage: they may turn over again next visit.
  }
}

/** A card's printed size as the stylesheet takes it. */
export const CARD_SIZE = { '--card-w': `${CARD.w}rem`, '--card-h': `${CARD.h}rem` } as const;
