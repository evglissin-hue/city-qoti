// The sources of the card's asks: one line each, in alphabetical order (docs/spec/23-two-at-the-table.md, 1).
import type { AskSource } from '../source';
import { charterAsks } from './charter';
import { civicAsks } from './civic';
import { commissionAsks } from './commission';
import { contractAsks } from './contract';
import { dangerAsks } from './danger';
import { dealAsks } from './deal';
import { duetAsks } from './duets';
import { eveningAsks } from './evenings';
import { festivalAsks } from './festival';
import { gapAsks } from './gap';
import { handAsks } from './hand';
import { idleAsks } from './idle';
import { keepsakeAsks } from './keepsakes';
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
import { surplusAsks } from './surplus';
import { walkAsks } from './walk';
import { waterAsks } from './water';
import { wildsAsks } from './wilds';
import { wishAsks } from './wish';
import { workAsks } from './work';
import { worksAsks } from './works';

// prettier-ignore
export const askSources: readonly AskSource[] = [
  charterAsks,
  civicAsks,
  commissionAsks,
  contractAsks,
  dangerAsks,
  dealAsks,
  duetAsks,
  eveningAsks,
  festivalAsks,
  gapAsks,
  handAsks,
  idleAsks,
  keepsakeAsks,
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
  surplusAsks,
  walkAsks,
  waterAsks,
  wildsAsks,
  wishAsks,
  workAsks,
  worksAsks,
];

const byId = new Map<string, AskSource>(askSources.map((s) => [s.id, s]));

/** The source a key belongs to, or undefined (a line of a source that has gone). */
export function askSourceOf(key: string): AskSource | undefined {
  return byId.get(key.slice(0, key.indexOf(':')));
}
