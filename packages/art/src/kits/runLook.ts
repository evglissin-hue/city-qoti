// What a piece that stands in a run is told about it (`params.variant`, one number): its run's kind, what
// each of its ends does, whether a path goes over it, and which hand made this tile. The client works
// these out from where the pieces stand (`render/runs.ts`); a kit reads them back here. 0, or none, is a
// piece on its own: a portrait, a ghost under the cursor.
import type { KitBuildOptions } from './types';

/**
 * What an end does. Where two pieces meet one of them leads: it builds what they share, the post or the
 * corner stone, so there is one of it. `lead` and `follow` run on straight; `corner` and `cornerFollow`
 * turn; `gate` meets the post of a gate; `stop` is out in the open.
 */
export const RunEnd = { stop: 0, lead: 1, follow: 2, corner: 3, cornerFollow: 4, gate: 5 } as const;
export type RunEnd = (typeof RunEnd)[keyof typeof RunEnd];
const ENDS = 6;

/** How many kinds a run may be told by, and how many hands differ within one. */
export const RUN_KINDS = 6;
export const RUN_HANDS = 3;

export interface RunLook {
  left: RunEnd;
  right: RunEnd;
  /** The run's kind (which fence, which stone), 0 up. */
  kind: number;
  /** A small difference between one tile and the next, 0 up. */
  hand: number;
  /** A path goes over it here: a stile. */
  crossed: boolean;
}

/** The look as the one number a kit is built and cached by. */
export function packRunLook(l: RunLook): number {
  return (
    1 + l.left + ENDS * (l.right + ENDS * (l.kind + RUN_KINDS * (l.hand + RUN_HANDS * (l.crossed ? 1 : 0))))
  );
}

/** A build's run look; a piece on its own (no variant) stops at both ends. */
export function readRunLook(opts?: KitBuildOptions): RunLook {
  const v = opts?.params?.variant;
  if (typeof v !== 'number' || v < 1)
    return { left: RunEnd.stop, right: RunEnd.stop, kind: 0, hand: 0, crossed: false };
  let n = Math.floor(v) - 1;
  const take = (k: number): number => {
    const d = n % k;
    n = Math.floor(n / k);
    return d;
  };
  const left = take(ENDS) as RunEnd;
  const right = take(ENDS) as RunEnd;
  const kind = take(RUN_KINDS);
  const hand = take(RUN_HANDS);
  return { left, right, kind, hand, crossed: n > 0 };
}

/** Whether an end builds what it shares with its neighbor (or shares nothing). */
export const builds = (e: RunEnd): boolean => e !== RunEnd.follow && e !== RunEnd.cornerFollow;
