// The era turning (docs/spec/18-eras.md, The era moment; docs/build/i4-wave-notes.md, Ruling 12).
// Sealing the Town Charter opens the Age of Steam, with the day: the Chronicle opens the chapter,
// `era.changed` carries what the era opened to every seat, and the County writes. Nothing standing
// changes: a building keeps the era it was raised in, and the next site laid out takes the new one
// (state/place.ts reads `valleyEra`). An era never turns back and never turns twice.
import type { Era } from '@qoti/content';
import { content } from '@qoti/content';
import type { TickCtx, WorldState } from '../../contracts';
import { eraView } from '../../view/era';
import { chronicle } from '../chronicle/api';
import { dayIndex } from '../economy/time';
import { eraIndex } from './api';

/** The era each sealed Charter opens: the Town's the Age of Steam, the City's the Bright Age. */
export const ERA_AT_SEAL: readonly [charter: string, era: Era][] = [
  ['city', 'bright'],
  ['town', 'steam'],
];

/** The era the seal of `charter` opens, or null (the Village and Market Town keep their era). */
export function eraSealedBy(charter: string): Era | null {
  for (const [id, era] of ERA_AT_SEAL) if (id === charter) return era;
  return null;
}

/**
 * Turns the valley's era to `era`, once: false (and nothing happens) when the valley has already
 * reached it. The Chronicle's variant comes from the day, so the moment rolls no dice.
 */
export function turnEra(state: WorldState, ctx: TickCtx, era: Era): boolean {
  if (eraIndex(era) <= eraIndex(state.era.now)) return false;
  const today = dayIndex(state.tick);
  state.era = { now: era, since: today };
  const def = content.era.eras.find((e) => e.id === era);
  chronicle(state, ctx, 'era-began', {
    text: [['era', def?.chapter ?? era]],
    seats: [...state.time.connected],
    variant: today,
  });
  ctx.events.push({ e: 'era.changed', v: eraView(state) });
  if (def?.letter) {
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: def.letter.split('{town}').join(state.settings.townName),
    });
  }
  return true;
}
