// The raising: a foreman's words over the foreman's head, the last of which comes down on the beat; a length of
// the timber itself with a hole bored in it for every heave; and a handle for whoever has no keys.
import { duetPress } from '../../../app/duet';
import { FRAME_DATA } from '../../../render/duets/frame/scene';
import { callWords, quietName, remark } from '../duetWords';
import type { ActProps } from './types';

export function FrameUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const words = closing || at.done || d.slack > 0 ? [] : callWords(d, count);
  const made = d.data[FRAME_DATA.made];
  return (
    <>
      <p class="caller-says" data-place="caller" aria-live="polite">
        {words.length > 0 ? (
          words.map((w, i) => (
            <span key={`${made}:${i}`} class={`word ${w.beat ? 'beat' : ''} ${w.coming ? 'coming' : ''}`}>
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
      {!closing && !at.done && (
        <div class={`own-end side-${at.hand}`}>
          <button
            type="button"
            class="toggle"
            data-testid="duet-pull"
            onPointerDown={() => duetPress(session)}
          >
            Pull
          </button>
          <kbd>Space</kbd>
        </div>
      )}
    </>
  );
}
