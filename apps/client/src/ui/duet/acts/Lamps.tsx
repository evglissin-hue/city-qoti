// The walk lit from both ends: what the lamplighter says from the chair, at the foot of the picture; under it
// the lamps themselves in a row, coming on from the two ends; and by one's own hand a small sign that says
// what the flame wants just now, till they know.
import { LAMPS, lampsSays } from '@qoti/content';
import { LAMP_DOES, LAMPS_AT, ownLamps, type Duet } from '@qoti/sim';
import { duetPress } from '../../../app/duet';
import { lampHint } from '../../../app/duetHands/lamps';
import type { Session } from '../../../app/session';
import { fill, nameOf, quietName } from '../duetWords';
import type { ActProps } from './types';

const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? '';

/** How long a word about the wind stays, in counts. */
const STAYS = 34;

/** What the lamplighter has to say at a count, or nothing: it is an evening for looking. */
export function lamplighterSays(m: Session['mirror'], d: Duet, count: number): string {
  const { data } = d;
  const n = data[LAMPS_AT.says]!;
  if (d.beat >= d.beats) return pick(lampsSays.done, n);
  if (d.slack > 0) return `${quietName(m, d)} has gone quiet. Hold on.`;
  const gust = data[LAMPS_AT.gust]!;
  if (gust >= 0 && count >= gust - LAMPS.gust.warned && count < gust + LAMPS.gust.lasts)
    return pick(lampsSays.wind, n + data[LAMPS_AT.gusts]!);
  const s = d.struck;
  if (s && count - s.count < STAYS) {
    if (s.why === 'true') return pick(lampsSays.held, n);
    if (s.hand === 2) return pick(lampsSays.bothBlown, n);
    if (s.hand === 0 || s.hand === 1) return fill(pick(lampsSays.blown, n), { who: nameOf(m, d, s.hand) });
  }
  const own = ownLamps(d.beats);
  const there = ([0, 1] as const).filter(
    (i) => data[LAMPS_AT.lit + i]! >= own && count >= data[LAMPS_AT.there + i]!,
  );
  if (there.length === 2) return pick(lampsSays.meet, n);
  if (there.length === 1) return fill(pick(lampsSays.waits, n), { who: nameOf(m, d, there[0]!) });
  return d.beat === 0 ? pick(lampsSays.first, d.tile) : '';
}

const HINTS = {
  wick: 'Hold it to the lamp',
  shelter: 'A hand round it',
  back: 'Take a light again',
} as const;

export function LampsUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const { data } = d;
  const says = lamplighterSays(m, d, count);
  const hint = closing || at.done ? null : lampHint(d, at.hand, count);
  // They know what a taper is for after two lamps, and what a hand is for after a gust seen out.
  const knows =
    hint === 'wick'
      ? data[LAMPS_AT.lit + at.hand]! >= 2
      : hint === 'shelter' && data[LAMPS_AT.gusts]! >= 1 && d.struck?.why === 'true';
  const lit = [data[LAMPS_AT.lit]!, data[LAMPS_AT.lit + 1]!] as const;
  const n = d.beats;
  // One's own end of the road is the left one, on either screen.
  const mine = lit[at.hand]!;
  const other = lit[at.hand === 0 ? 1 : 0]!;
  const middle = ownLamps(n);
  const doing = data[LAMPS_AT.does + at.hand];
  return (
    <>
      <div class="duet-foot">
        <p class="spoken" aria-live="polite">
          {says && (
            <span key={says} class="remark" data-testid="duet-remark">
              {says}
            </span>
          )}
        </p>
        <div class="lamp-row" role="img" aria-label={`${d.beat} of ${n}`}>
          {Array.from({ length: n }, (_, i) => (
            <i
              key={i}
              class={`${closing || i < mine || i > n - 1 - other ? 'lit' : ''} ${i === middle ? 'both' : ''}`}
            />
          ))}
        </div>
      </div>
      {hint && (
        <button
          type="button"
          class={`own-plate enamel ${knows ? 'knows' : ''} ${hint === 'shelter' ? 'now' : ''}`}
          data-place="own"
          data-testid="duet-pull"
          data-hint={hint}
          data-doing={doing === LAMP_DOES.shelter ? 'shelter' : undefined}
          onPointerDown={() => duetPress(session, 1)}
          onPointerUp={() => duetPress(session, 0)}
          onPointerCancel={() => duetPress(session, 0)}
        >
          {HINTS[hint]} <kbd>Space</kbd>
        </button>
      )}
    </>
  );
}
