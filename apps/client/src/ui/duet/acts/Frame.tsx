// The raising: what the foreman says, spoken along the foot of the picture with the last word of it on the
// beat; under it a length of the timber itself with a hole bored in it for every heave; and by this seat's own
// hands, till they have the way of it, a small plate that says what they do. The rope is the thing to hold.
import { duetPress } from '../../../app/duet';
import { FRAME_DATA } from '../../../render/duets/frame/scene';
import { callWords, quietName, remark } from '../duetWords';
import type { ActProps } from './types';

/** Heaves that have to land before nobody needs telling what a rope is for. */
const KNOWS = 2;

export function FrameUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const words = closing || at.done || d.slack > 0 ? [] : callWords(d, count);
  const made = d.data[FRAME_DATA.made];
  const knows = d.beat >= KNOWS && d.struck !== null && d.struck.off[at.hand] !== null;
  return (
    <>
      <div class="duet-foot">
        <p class="spoken" aria-live="polite">
          {words.some((w) => w.said) ? (
            words.map((w, i) => (
              <span
                key={`${made}:${i}`}
                class={`word ${w.beat ? 'beat' : ''} ${w.said ? 'said' : w.coming ? 'coming' : ''}`}
              >
                {w.text}
              </span>
            ))
          ) : (
            <span key={`r${made}:${d.beat}`} class="remark" data-testid="duet-remark">
              {d.slack > 0 ? `${quietName(m, d)} has gone quiet. Hold on.` : remark(m, d)}
            </span>
          )}
        </p>
        <div class="peg-board" role="img" aria-label={`${d.beat} of ${d.beats}`}>
          {Array.from({ length: d.beats }, (_, i) => (
            <i key={i} class={i < d.beat ? 'in' : ''} />
          ))}
        </div>
      </div>
      {!closing && !at.done && (
        <button
          type="button"
          class={`own-plate enamel ${knows ? 'knows' : ''}`}
          data-place="own"
          data-testid="duet-pull"
          tabIndex={knows ? -1 : 0}
          onPointerDown={() => duetPress(session)}
        >
          Pull <kbd>Space</kbd>
        </button>
      )}
    </>
  );
}
