// P7B: the big moments' fanfares (docs/build/cycle-p7b-big-moments.md). What the session does with an
// update's big moments: the Charter's proclamation (the hall's bell, the `charter` stinger, then the
// card when it ends or at once on a click), and a stinger for a pattern found, a master made, a new
// season, a project finished and a rosette at the County Show. `stinger()` plays the moment's synth
// cue when there is no recording, the music is muted or the festival band is playing, and returns 0;
// then the card opens at once, as it did before.
import type { RankId } from '@qoti/sim';
import { audio, type StingerId } from '../audio/api';
import type { MomentReads } from '../render/moments';
import { townHall } from '../render/proclamation';
import type { MirrorChange } from '../state/mirror';
import type { UiState } from '../ui/state';

/** The card opens this long before the fanfare's end: as its final chord lands. */
export const CARD_BEFORE_END = 2;
/** The card never waits longer than this after the claim (seconds). */
export const CARD_WAIT_MAX = 10;

/** Seconds from the claim until the card opens, for a fanfare that ends in `seconds` (0: at once). */
export function cardWait(seconds: number): number {
  if (!(seconds > 0.05)) return 0;
  return Math.min(CARD_WAIT_MAX, Math.max(0, seconds - CARD_BEFORE_END));
}

/** A rosette proper: third place or better (1 is highly commended, a card). */
export const ROSETTE_FROM = 2;

/** What the hook reads off the Mirror (a structural slice, so tests can fake it). */
export interface StingerReads {
  readonly patterns: ReadonlyMap<string, { discovered: boolean }>;
  readonly projectsDone: { readonly value: readonly unknown[] };
  readonly show: {
    readonly value: readonly { tick: number; classes: readonly { rosette: number }[] }[];
  };
}

export interface StingerHost {
  ui: UiState;
  mirror: StingerReads;
}

interface Seen {
  patterns: number;
  projects: number;
  showTick: number;
}

const seen = new WeakMap<UiState, Seen>();

function tally(m: StingerReads): Seen {
  let patterns = 0;
  for (const p of m.patterns.values()) if (p.discovered) patterns++;
  const shows = m.show.value;
  return {
    patterns,
    projects: m.projectsDone.value.length,
    showTick: shows.length ? Math.max(...shows.map((r) => r.tick)) : -1,
  };
}

/**
 * The stingers an update calls for, in the order they play (one at a time, the engine's queue): the
 * Charter is announced separately (`announceRankUp`). Nothing on a full load (a valley opened, a resync).
 */
export function stingersFor(
  prev: Seen | undefined,
  next: Seen,
  m: StingerReads,
  change: MirrorChange,
): StingerId[] {
  if (change.full || !prev) return [];
  const out: StingerId[] = [];
  if (change.seasonCard) out.push('season');
  if (next.patterns > prev.patterns) out.push('pattern');
  if (change.life.some((l) => l.kind === 'master')) out.push('master');
  if (next.projects > prev.projects) out.push('project');
  if (next.showTick > prev.showTick) {
    const r = m.show.value.find((x) => x.tick === next.showTick);
    if (r?.classes.some((c) => c.rosette >= ROSETTE_FROM)) out.push('rosette');
  }
  return out;
}

export function stingersAfterUpdate(s: StingerHost, change: MirrorChange): void {
  const next = tally(s.mirror);
  const prev = seen.get(s.ui);
  seen.set(s.ui, next);
  for (const id of stingersFor(prev, next, s.mirror, change)) audio().stinger?.(id);
}

// --- The Charter ---------------------------------------------------------------------------------

interface Pending {
  up: { rank: RankId; text: string };
  stop: () => void;
}

const pending = new WeakMap<UiState, Pending>();

/** The card waiting for its fanfare, if any (tests and the debug hook). */
export function pendingRankUp(ui: UiState): { rank: RankId; text: string } | null {
  return pending.get(ui)?.up ?? null;
}

/** Opens the waiting card now (the fanfare ended, or the player clicked). */
export function openRankUp(ui: UiState): void {
  const p = pending.get(ui);
  if (!p) return;
  pending.delete(ui);
  p.stop();
  ui.rankUp.value = p.up;
}

/**
 * The Charter claimed: the town hall's bell, the `charter` fanfare, and the card as its final chord
 * lands (two seconds before its end, never more than ten after the claim), or at once on any click or key. With no recording (or no sound yet) the card opens at once.
 */
export function announceRankUp(
  s: { ui: UiState; mirror: unknown },
  up: { rank: RankId; text: string },
): void {
  const ui = s.ui;
  // A second rank-up while the first waits (never in play): the first opens, the second follows.
  openRankUp(ui);
  const hall = townHall(s.mirror as MomentReads);
  // P7D's chime takes this call when it lands; until then the recorded bell, from the hall.
  if (hall) audio().cueAt?.('bell', hall.x + 1, hall.z + 1, 0.2);
  const wait = cardWait(audio().stinger?.('charter') ?? 0);
  if (wait <= 0 || typeof window === 'undefined') {
    ui.rankUp.value = up;
    return;
  }
  const open = (): void => openRankUp(ui);
  const timer = setTimeout(open, wait * 1000);
  window.addEventListener('pointerdown', open, true);
  window.addEventListener('keydown', open, true);
  pending.set(ui, {
    up,
    stop: () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', open, true);
      window.removeEventListener('keydown', open, true);
    },
  });
}
