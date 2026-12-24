// A bridge being opened: both banks counting the steps out loud, the two of them as they come toward each
// other over a line of planks, and then the two halves of a bow. By one's own feet, till they know it, a pair
// of plates for the left one and the right.
import { BRIDGE, bridgeSays } from '@qoti/content';
import { BRIDGE_AT, BRIDGE_NOW, BRIDGE_WORD, type Duet } from '@qoti/sim';
import { duetPress } from '../../../app/duet';
import type { Session } from '../../../app/session';
import { footOf, loopOf, mayTie, stepsOf } from '../../../render/duets/bridge/mine';
import { fill, nameOf, quietName } from '../duetWords';
import type { ActProps } from './types';

const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? '';
const STAYS = 40;

/** What is said on the banks at a count: a foot, a name, or what sort of a bow that is. */
export function banksSay(m: Session['mirror'], d: Duet, count: number): string {
  const { data } = d;
  const n = data[BRIDGE_AT.says]!;
  if (d.beat >= d.beats) return pick(bridgeSays.done, n);
  if (d.slack > 0) return `${quietName(m, d)} has gone quiet. Hold on.`;
  const [a, b] = [data[BRIDGE_AT.steps]!, data[BRIDGE_AT.steps + 1]!];
  const words = (ahead: 0 | 1): Record<string, string> => ({
    who: nameOf(m, d, ahead),
    other: nameOf(m, d, ahead === 0 ? 1 : 0),
  });
  if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
    if (a === 0 && b === 0) return pick(bridgeSays.first, 0);
    if (a !== b && count - data[BRIDGE_AT.last]! > BRIDGE.waits)
      return fill(pick(bridgeSays.waits, Math.max(a, b)), words(a > b ? 0 : 1));
    return pick(bridgeSays.feet, Math.max(a, b) - 1);
  }
  const s = d.struck;
  if (s && count - s.count < STAYS && (s.hand === 0 || s.hand === 1)) {
    if (s.why === 'late') return pick(bridgeSays.slipped, n);
    if (s.why === 'early') return fill(pick(bridgeSays.uneven, n), words(s.hand));
  }
  return pick(bridgeSays.crown, 0);
}

export function BridgeUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const { data } = d;
  const over = closing || at.done !== null;
  const says = banksSay(m, d, count);
  const own = at.hand;
  const them = own === 0 ? 1 : 0;
  const mine = stepsOf(d, own, own);
  const theirs = data[BRIDGE_AT.steps + them]!;
  const walking = data[BRIDGE_AT.now] === BRIDGE_NOW.walk;
  const foot = footOf(mine);
  const free = mine <= theirs && mine < BRIDGE.steps && count >= data[BRIDGE_AT.next]!;
  const pulled = loopOf(d, own, own, count) >= BRIDGE.least;
  // Counted aloud, a foot is the whole of what is said.
  const counted = walking && !closing && (bridgeSays.feet as readonly string[]).includes(says);
  return (
    <>
      <div class="duet-foot">
        <p class="spoken" aria-live="polite">
          {says && (
            <span
              key={counted ? `${says}:${Math.max(mine, theirs)}` : says}
              class={counted ? 'word beat said' : 'remark'}
              data-testid="duet-remark"
            >
              {says}
            </span>
          )}
        </p>
        <div class="deck-row" role="img" aria-label={`${Math.min(d.beat, BRIDGE.steps)} of ${BRIDGE.steps}`}>
          {Array.from({ length: BRIDGE.steps }, (_, i) => (
            <i key={`a${i}`} class={i < mine || over || !walking ? 'mine' : ''} />
          ))}
          <b class={over ? 'tied' : ''} />
          {Array.from({ length: BRIDGE.steps }, (_, i) => (
            <i key={`b${i}`} class={i >= BRIDGE.steps - theirs || over || !walking ? 'theirs' : ''} />
          ))}
        </div>
      </div>
      {!over && walking && (
        <div class="feet" data-testid="duet-feet">
          {([BRIDGE_WORD.left, BRIDGE_WORD.right] as const).map((w) => (
            <button
              key={w}
              type="button"
              class={`own-plate foot enamel ${free && foot === w ? 'now' : ''} ${mine >= 5 ? 'knows' : ''}`}
              data-testid={`duet-foot-${w === BRIDGE_WORD.left ? 'left' : 'right'}`}
              tabIndex={mine >= 5 ? -1 : 0}
              onPointerDown={() => duetPress(session, 1)}
            >
              {w === BRIDGE_WORD.left ? (
                <>
                  <kbd>←</kbd> Left
                </>
              ) : (
                <>
                  Right <kbd>→</kbd>
                </>
              )}
            </button>
          ))}
        </div>
      )}
      {!over && !walking && mayTie(d, count) && (
        <button
          type="button"
          class={`own-plate enamel ${pulled ? 'knows' : ''}`}
          data-place="loop"
          data-testid="duet-pull"
          tabIndex={pulled ? -1 : 0}
          onPointerDown={() => duetPress(session, 1)}
          onPointerUp={() => duetPress(session, 0)}
          onPointerCancel={() => duetPress(session, 0)}
        >
          Hold to pull <kbd>Space</kbd>
        </button>
      )}
    </>
  );
}
