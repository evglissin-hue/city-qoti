// The sources of the card's asks: one line each, in alphabetical order (docs/spec/23-two-at-the-table.md, 1).
import type { AskSource } from '../source';
import { duetAsks } from './duets';
import { handAsks } from './hand';
import { meetingAsks } from './meeting';
import { riddleAsks } from './riddle';
import { walkAsks } from './walk';
import { wildsAsks } from './wilds';

// prettier-ignore
export const askSources: readonly AskSource[] = [
  duetAsks,
  handAsks,
  meetingAsks,
  riddleAsks,
  walkAsks,
  wildsAsks,
];

const byId = new Map<string, AskSource>(askSources.map((s) => [s.id, s]));

/** The source a key belongs to, or undefined (a line of a source that has gone). */
export function askSourceOf(key: string): AskSource | undefined {
  return byId.get(key.slice(0, key.indexOf(':')));
}
