// How a source puts an ask together: the key, the words, and nothing it does not say.
import type { Ask, AskRef, AskTool, TableLane, WorldState } from '../../contracts';
import { type Fills, say } from './words';

export interface Want {
  /** The source's id and what this ask is about: the key. */
  source: string;
  subject: string | number;
  lane: TableLane;
  weight: number;
  /** The row of the card's words (content's `askWords`). */
  words: string;
  /** The row that says what would do it, when it is another. */
  lever?: string;
  fills?: Fills;
  ref?: AskRef;
  /** The tool that would do it, when `ref` is a place (nothing when the town has none that would). */
  take?: AskTool | null;
  about?: string;
  value?: number;
  target?: number;
  base?: number;
}

export function ask(state: WorldState, w: Want): Ask {
  const key = `${w.source}:${w.subject}`;
  const out: Ask = {
    key,
    lane: w.lane,
    weight: Math.max(0, Math.min(100, Math.round(w.weight))),
    ...say(state, w.words, key, w.fills ?? [], w.lever),
  };
  if (w.value !== undefined && w.target !== undefined) {
    out.value = w.value;
    out.target = w.target;
  }
  if (w.ref) out.ref = w.ref;
  if (w.take) out.take = w.take;
  if (w.about !== undefined) out.about = w.about;
  if (w.base !== undefined) out.base = w.base;
  return out;
}
