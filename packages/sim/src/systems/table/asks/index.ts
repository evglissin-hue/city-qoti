// The sources of the card's asks: one line each, in alphabetical order (docs/spec/23-two-at-the-table.md, 1).
import type { AskSource } from '../source';
import { charterAsks } from './charter';
import { commissionAsks } from './commission';
import { contractAsks } from './contract';
import { dangerAsks } from './danger';
import { duetAsks } from './duets';
import { eveningAsks } from './evenings';
import { festivalAsks } from './festival';
import { gapAsks } from './gap';
import { handAsks } from './hand';
import { idleAsks } from './idle';
import { landAsks } from './land';
import { larderAsks } from './larder';
import { meetingAsks } from './meeting';
import { nameAsks } from './names';
import { notebookAsks } from './notebook';
import { outingAsks } from './outing';
import { patternAsks } from './pattern';
import { projectAsks } from './project';
import { purseAsks } from './purse';
import { riddleAsks } from './riddle';
import { seatAsks } from './seats';
import { storyAsks } from './story';
import { streetAsks } from './street';
import { walkAsks } from './walk';
import { wildsAsks } from './wilds';
import { wishAsks } from './wish';

// prettier-ignore
export const askSources: readonly AskSource[] = [
  charterAsks,
  commissionAsks,
  contractAsks,
  dangerAsks,
  duetAsks,
  eveningAsks,
  festivalAsks,
  gapAsks,
  handAsks,
  idleAsks,
  landAsks,
  larderAsks,
  meetingAsks,
  nameAsks,
  notebookAsks,
  outingAsks,
  patternAsks,
  projectAsks,
  purseAsks,
  riddleAsks,
  seatAsks,
  storyAsks,
  streetAsks,
  walkAsks,
  wildsAsks,
  wishAsks,
];

const byId = new Map<string, AskSource>(askSources.map((s) => [s.id, s]));

/** The source a key belongs to, or undefined (a line of a source that has gone). */
export function askSourceOf(key: string): AskSource | undefined {
  return byId.get(key.slice(0, key.indexOf(':')));
}
