// What a sign over a building means, in words. The sign itself is a small picture (render/signs.ts
// and the status atlas in render/icons.ts); resting on it shows these: the trouble's short words
// (STATUS_WORDS) and one line of what would mend it. Pure, so the words are tested for every bit.
import { BuildingStatus } from '@qoti/sim';
import { signBits, STATUS_ORDER, STATUS_PRIORITY } from '../render/signs';
import { STATUS_WORDS } from './hamlet';

/** One line of what to do, by BuildingStatus bit. Every bit STATUS_WORDS names has one. */
export const SIGN_FIX: [bit: number, fix: string][] = [
  [BuildingStatus.noWorkers, 'It needs hands: more homes bring more folk looking for work.'],
  [
    BuildingStatus.missingInput,
    'Something it uses has run short. Make more of it, or let the carrier bring some.',
  ],
  [BuildingStatus.outputFull, 'Porters carry it off: food to a granary, the rest to a storehouse.'],
  [BuildingStatus.noRoad, 'Draw a path or a lane to its door.'],
  [BuildingStatus.noPorters, 'Give a storehouse some hands: its porters do the carrying.'],
  [BuildingStatus.paused, 'Paused by choice. Its card has the switch.'],
  [BuildingStatus.disrepair, 'It wears while upkeep goes unpaid. Get the treasury back in the black.'],
  [BuildingStatus.waitingMaterials, 'Make or buy the timber and stone it is waiting on.'],
  [BuildingStatus.waitingBuilders, 'Builders come from the town hall; a builder’s yard adds more.'],
  [BuildingStatus.noTrees, 'Plant trees nearby, or set it closer to the woods.'],
  [BuildingStatus.noFields, 'Paint fields beside it with the Fields tool.'],
  [BuildingStatus.fallow, 'Nothing to mend: grain goes in from spring.'],
];

/** A trouble a sign can show: its bit, the atlas icon, the short words and the fix. */
export interface SignTrouble {
  bit: number;
  /** Index into the status icon atlas (STATUS_ORDER). */
  icon: number;
  words: string;
  fix: string;
}

const wordsOf = (bit: number): string => STATUS_WORDS.find(([b]) => b === bit)?.[1] ?? 'Something is amiss';
const fixOf = (bit: number): string => SIGN_FIX.find(([b]) => b === bit)?.[1] ?? '';

/** Words and fix for one status bit. */
export function troubleOf(bit: number): SignTrouble {
  return { bit, icon: STATUS_ORDER.indexOf(bit), words: wordsOf(bit), fix: fixOf(bit) };
}

/**
 * The troubles a building's sign may show, most pressing first (the order its sign picks by,
 * STATUS_PRIORITY). Empty when nothing would draw a sign.
 */
export function signTroubles(b: { stage: string; rt?: { status: number } | null }): SignTrouble[] {
  const bits = signBits(b.stage, b.rt?.status ?? 0);
  if (!bits) return [];
  const out: SignTrouble[] = [];
  for (const icon of STATUS_PRIORITY) {
    const bit = STATUS_ORDER[icon]!;
    if (bits & bit) out.push(troubleOf(bit));
  }
  return out;
}

/** The trouble a building's sign shows first, or null. */
export function topTrouble(b: { stage: string; rt?: { status: number } | null }): SignTrouble | null {
  return signTroubles(b)[0] ?? null;
}

/** Rank for "most pressing first" across buildings: the top trouble's place in STATUS_PRIORITY. */
export function troubleRank(b: { stage: string; rt?: { status: number } | null }): number {
  const t = topTrouble(b);
  return t ? STATUS_PRIORITY.indexOf(t.icon) : STATUS_PRIORITY.length;
}

/** Which of the sim's status lines (the inspect detail) speak of each trouble. */
const DETAIL_OF: [bit: number, line: RegExp][] = [
  [BuildingStatus.noWorkers, /^Nobody works/],
  [BuildingStatus.missingInput, /^Waiting for/],
  [BuildingStatus.outputFull, /^Output/],
  [BuildingStatus.noRoad, /^No road/],
  [BuildingStatus.noPorters, /^(Nobody carries|Far from every storehouse)/],
  [BuildingStatus.disrepair, /^In disrepair/],
  [BuildingStatus.waitingMaterials, /^(Waiting for (?!a builder)|Still to come)/],
  [BuildingStatus.waitingBuilders, /^Waiting for a builder/],
  [BuildingStatus.noTrees, /^No mature trees/],
  [BuildingStatus.noFields, /^No fields/],
];

/**
 * The sim's own line about a trouble when it says more than the sign's short words ("Waiting for
 * flour", "Waiting for a builder: 2 sites are ahead in the queue"), as a sentence; null when the
 * detail has not come yet or only repeats the words.
 */
export function specificLine(detail: readonly string[] | undefined, trouble: SignTrouble): string | null {
  const re = DETAIL_OF.find(([bit]) => bit === trouble.bit)?.[1];
  if (!detail || !re) return null;
  const plain = trouble.words.toLowerCase();
  const line = detail.find((l) => re.test(l) && l.trim().replace(/\.$/, '').toLowerCase() !== plain);
  if (!line) return null;
  const t = line.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}
