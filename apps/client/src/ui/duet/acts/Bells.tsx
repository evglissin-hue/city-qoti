// Three bells on the grass: what the keeper of the tower says at the foot of the picture; under it the slate
// the phrase is chalked on, a bell for each note, the big one low and the small one high, in the color of its
// rope's wool; and a number over each of one's own ropes, till they are known.
import { bellCounts, BELLS, bellsSays } from '@qoti/content';
import { BELL_NOW, BELLS_AT, type Duet } from '@qoti/sim';
import { duetPress } from '../../../app/duet';
import type { Session } from '../../../app/session';
import { hasRopes, LATE, slateOf, type Chalk } from '../../../render/duets/bells/turn';
import { fill, nameOf, quietName } from '../duetWords';
import type { ActProps } from './types';

const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? '';

/** What the keeper of the tower has to say to one of the two at a count. */
export function keeperSays(m: Session['mirror'], d: Duet, hand: 0 | 1, count: number): string {
  const { data } = d;
  const n = data[BELLS_AT.says]!;
  if (d.beat >= d.beats) return pick(bellsSays.done, n);
  if (d.slack > 0) return `${quietName(m, d)} has gone quiet. Hold on.`;
  const lead = data[BELLS_AT.lead] as 0 | 1;
  const mine = hasRopes(d, hand);
  const round = data[BELLS_AT.round]!;
  if (mine && data[BELLS_AT.now] !== BELL_NOW.peal && count - data[BELLS_AT.last]! > BELLS.waits)
    return pick(bellsSays.waits, n);
  switch (data[BELLS_AT.now]) {
    case BELL_NOW.rest:
      return round === 0 ? pick(bellsSays.first, 0) : pick(bellsSays.right, n);
    case BELL_NOW.lead: {
      const words = { who: nameOf(m, d, lead), n: bellCounts[data[BELLS_AT.want]!] ?? '' };
      return fill(
        pick(lead === hand ? bellsSays.yours : bellsSays.theirs, round >> (lead === hand ? 0 : 1)),
        words,
      );
    }
    case BELL_NOW.answer: {
      // Not before the last of it has been heard.
      if (lead !== hand && count < data[BELLS_AT.next]! + LATE) return '';
      const who = nameOf(m, d, lead === 0 ? 1 : 0);
      return fill(pick(lead === hand ? bellsSays.backTheirs : bellsSays.back, round), { who });
    }
    case BELL_NOW.again:
      return pick(bellsSays.wrong, n);
    default:
      return pick(bellsSays.peal, 0);
  }
}

/** A bell in chalk, big or small, as high up the slate as it is up the scale. */
function ChalkBell({ bell, how, x }: Chalk & { x: number }) {
  if (how === 'blank') return <path class="chalk-dash" d={`M${x - 7} 47h14`} />;
  const k = [1, 0.84, 0.7][bell - 1]!;
  const y = [40, 27, 14][bell - 1]!;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} class={`chalk-bell wool-${bell} is-${how}`}>
      <path d="M-3 -10.500c-5.5 1.5 -5.5 8 -6.5 12.500c-.6 2.6 -2 4 -3.5 5.500h26c-1.5 -1.5 -2.9 -2.9 -3.5 -5.500c-1 -4.5 -1 -11 -6.5 -12.500a3.2 3.2 0 0 0 -6 0z" />
      <circle cx="0" cy="10.5" r="2.4" />
      {how === 'wrong' && <path class="chalk-strike" d="M-15 11L15 -11" />}
    </g>
  );
}

const STEP = 38;

export function BellsUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const says = keeperSays(m, d, at.hand, count);
  const slate = closing || at.done ? null : slateOf(d, at.hand, count);
  const mine = !closing && !at.done && hasRopes(d, at.hand);
  // A phrase from each end, and everybody knows which rope is which.
  const knows = d.beat >= 2;
  const w = (slate?.notes.length ?? 3) * STEP + 22;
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
        {slate && (
          <div class={`duet-slate ${slate.right ? 'right' : ''}`} data-testid="duet-slate">
            <svg
              width={w}
              height="58"
              viewBox={`0 0 ${w} 58`}
              role="img"
              aria-label={slate.notes.map((n) => (n.bell ? String(n.bell) : 'nothing yet')).join(', ')}
            >
              {slate.notes.map((n, i) => (
                <ChalkBell key={`${i}:${n.bell}:${n.how}`} {...n} x={11 + STEP * (i + 0.5)} />
              ))}
              {slate.right && <path class="chalk-line" d={`M14 54.500q${w / 2 - 14} -4 ${w - 28} -.500`} />}
            </svg>
          </div>
        )}
      </div>
      {([1, 2, 3] as const).map((bell) => (
        <button
          key={bell}
          type="button"
          class={`own-plate rope-plate enamel ${mine && !knows ? '' : 'knows'}`}
          data-place={`rope-${bell}`}
          data-testid={`duet-rope-${bell}`}
          tabIndex={mine ? 0 : -1}
          onPointerDown={() => duetPress(session, bell)}
        >
          {bell}
        </button>
      ))}
    </>
  );
}
