// An oak going in: what whoever knows about trees says at the foot of the picture, and under it the hole itself
// with its spadefuls; what the one with the spade calls, over their head, for the one who cannot see; and by
// one's own hands, till they know them, what each of them does.
import { OAK, oakSays } from '@qoti/content';
import { leanAt, OAK_AT, OAK_NOW, OAK_WORD, type Duet } from '@qoti/sim';
import { duetPress } from '../../../app/duet';
import type { Session } from '../../../app/session';
import { holds, mine } from '../../../render/duets/oak/mine';
import { fill, nameOf, quietName } from '../duetWords';
import type { ActProps } from './types';

const pick = (list: readonly string[], n: number): string => list[n % list.length] ?? '';

/** Counts a word about the last spadeful stays, and a call hangs over whoever called it. */
const STAYS = 26;
const HANGS = 14;

/** What whoever knows about trees has to say to one of the two at a count. */
export function treeSays(m: Session['mirror'], d: Duet, hand: 0 | 1, count: number): string {
  const { data } = d;
  const n = data[OAK_AT.says]!;
  if (d.beat >= d.beats) return pick(oakSays.done, n);
  if (d.slack > 0) return `${quietName(m, d)} has gone quiet. Hold on.`;
  const who = nameOf(m, d, data[OAK_AT.holds] as 0 | 1);
  const other = nameOf(m, d, data[OAK_AT.holds] === 0 ? 1 : 0);
  switch (data[OAK_AT.now]) {
    case OAK_NOW.settle:
      return pick(oakSays.first, 0);
    case OAK_NOW.swap:
      return pick(oakSays.swap, 0);
    case OAK_NOW.tread:
      return pick(oakSays.tread, 0);
  }
  const s = d.struck;
  if (s && count - s.count < STAYS) return pick(s.why === 'true' ? oakSays.good : oakSays.crooked, n);
  if (count - data[OAK_AT.last]! > OAK.waits) return pick(oakSays.waits, 0);
  return fill(pick(holds(d, hand) ? oakSays.hold : oakSays.fill, 0), { who, other });
}

/** What is in the air over whoever fills: the last call, for as long as it hangs there. */
export function calledOut(d: Duet, count: number): string | null {
  const { data } = d;
  if (data[OAK_AT.now] !== OAK_NOW.fill) return null;
  const called = data[OAK_AT.called]!;
  if (data[OAK_AT.call] && count - called < HANGS) {
    const lines = data[OAK_AT.call] === OAK_WORD.off ? oakSays.off : oakSays.on;
    const far = Math.abs(leanAt(d, called)) > OAK.far;
    // One after another, however evenly they come.
    return pick(far ? lines.far : lines.near, data[OAK_AT.thrown]! + Math.floor(called / 7));
  }
  const s = d.struck;
  if (s && s.why === 'true' && data[OAK_AT.thrown]! > 0 && count - s.count < 8)
    return pick(oakSays.there, s.count);
  return null;
}

export function OakUi({ session, at, d, count, closing }: ActProps) {
  const m = session.mirror;
  const { data } = d;
  const over = closing || at.done !== null;
  const says = treeSays(m, d, at.hand, count);
  const holding = holds(d, at.hand);
  const working = !over && data[OAK_AT.now] === OAK_NOW.fill;
  const treading = !over && data[OAK_AT.now] === OAK_NOW.tread;
  const call = over ? null : calledOut(d, count);
  const filler = data[OAK_AT.holds] === 0 ? 1 : 0;
  // They know what an arrow does after a few of them, and what a spade is for after two spadefuls.
  const pushed = holding ? mine.pushes.length + (mine.from > 0 ? 3 : 0) >= 4 : d.beat % OAK.swap >= 2;
  return (
    <>
      {call && (
        <span
          class="call-word"
          data-place={`hand-${filler}`}
          data-testid="duet-call"
          key={`${call}:${data[OAK_AT.called]}`}
        >
          {call}
        </span>
      )}
      <div class="duet-foot">
        <p class="spoken" aria-live="polite">
          {says && (
            <span key={says} class="remark" data-testid="duet-remark">
              {says}
            </span>
          )}
        </p>
        <div class="hole-row" role="img" aria-label={`${Math.min(d.beat, OAK.spades)} of ${OAK.spades}`}>
          {Array.from({ length: OAK.spades }, (_, i) => (
            <i key={i} class={`${i < d.beat ? 'in' : ''} ${i === OAK.swap ? 'after' : ''}`} />
          ))}
        </div>
      </div>
      {working && holding && (
        <>
          <Plate place="away" word={OAK_WORD.off} knows={pushed} session={session} key="off">
            Off you <kbd>↑</kbd>
          </Plate>
          <Plate place="toward" word={OAK_WORD.on} knows={pushed} session={session} key="on">
            To you <kbd>↓</kbd>
          </Plate>
        </>
      )}
      {working && !holding && (
        <>
          <Plate place="off" word={OAK_WORD.off} knows={pushed} session={session} key="say-off">
            <kbd>←</kbd> "Off you"
          </Plate>
          <Plate place="on" word={OAK_WORD.on} knows={pushed} session={session} key="say-on">
            "To you" <kbd>→</kbd>
          </Plate>
          <Plate place="spade" word={OAK_WORD.spade} knows={pushed} session={session} key="spade">
            A spadeful <kbd>Space</kbd>
          </Plate>
        </>
      )}
      {treading && (
        <Plate
          place="feet"
          word={OAK_WORD.tread}
          knows={data[OAK_AT.trod + at.hand]! >= OAK.treads}
          session={session}
          key="tread"
        >
          Tread <kbd>Space</kbd>
        </Plate>
      )}
    </>
  );
}

function Plate({
  place,
  word,
  knows,
  session,
  children,
}: {
  place: string;
  word: number;
  knows: boolean;
  session: Session;
  children: preact.ComponentChildren;
}) {
  return (
    <button
      type="button"
      class={`own-plate enamel ${knows ? 'knows' : ''}`}
      data-place={place}
      data-testid={`duet-oak-${place}`}
      tabIndex={knows ? -1 : 0}
      onPointerDown={() => duetPress(session, word)}
    >
      {children}
    </button>
  );
}
