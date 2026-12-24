// What the bells were rung in with (docs/spec/23-two-at-the-table.md, 8): the last phrase of it is the tower's
// from then on, and it rings it once of an evening, in the time the two of them rang it in.
import { effect } from '@preact/signals';
import { BELLS } from '@qoti/content';
import { audio } from '../audio/api';
import { BELL_NOTES } from '../render/duets/bells/notes';
import type { Mirror } from '../state/mirror';

const COUNT_S = 0.1;

export interface TowerNote {
  /** Seconds from the first of them. */
  at: number;
  /** Semitones over the big bell. */
  up: number;
}

/** A tune as it is kept (contracts `DuetDone.kept`), to be played. */
export function towerNotes(tune: readonly number[]): TowerNote[] {
  const out: TowerNote[] = [];
  for (let i = 0; i + 1 < tune.length; i += 2)
    out.push({ at: tune[i + 1]! * COUNT_S, up: BELL_NOTES[tune[i]! - 1] ?? 0 });
  return out;
}

/** Whether the hour has just struck: the clock went on into it, and did not jump there. */
export const strikes = (before: number, now: number): boolean =>
  now === BELLS.rings && before === BELLS.rings - 1;

/** Rings it, from the tower, as the hour comes round. Returns the undo. */
export function mindTower(m: Mirror): () => void {
  let before = -1;
  return effect(() => {
    const { hour, speed } = m.clock.value;
    const due = strikes(before, hour) && speed > 0;
    before = hour;
    if (!due) return;
    const row = m.duets.peek()?.done.find((d) => d.act === 'bells');
    const tower = row && m.buildings.get(row.subject);
    if (!row?.kept || !tower) return;
    for (const n of towerNotes(row.kept))
      audio().cueAt?.('duet-bell', tower.x + 1, tower.z + 1, 0.2 + n.at, n.up);
  });
}
