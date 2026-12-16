// P12F (water meadows): the bank's words. A coming flood's alert names the buildings still on bare
// bank, and a building's card on the floodplain says what guards it, or what would. The sim sends
// the numbers (`WeatherEventView.exposed`, `BuildingDetail.bank`); the words are here.
import { floodShelter, type ShelterKind } from '@qoti/content';
import type { BuildingBankView, FloodExposedView } from '@qoti/sim';

const NUMBER_WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];

function count(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function pointsOf(kind: ShelterKind): number {
  return floodShelter.sources.find((s) => s.kind === kind)?.points ?? 1;
}

/** "Four reed beds would do it, or eight hedges." for a bank at `shelter`. */
export function wouldDo(shelter: number, more: boolean): string {
  const short = Math.max(0, floodShelter.full - shelter);
  const reeds = Math.max(1, Math.ceil(short / pointsOf('reeds')));
  const hedges = Math.max(1, Math.ceil(short / pointsOf('hedge')));
  const extra = more ? ' more' : '';
  return `${capital(count(reeds))}${extra} reed ${reeds === 1 ? 'bed' : 'beds'} would do it, or ${count(hedges)}${extra} ${hedges === 1 ? 'hedge' : 'hedges'}.`;
}

/** One exposed building: "The sawmill stands on bare bank. Four reed beds would do it, or eight hedges." */
export function exposedLine(e: Pick<FloodExposedView, 'name' | 'shelter'>): string {
  if (e.shelter <= 0) return `${capital(e.name)} stands on bare bank. ${wouldDo(0, false)}`;
  return `${capital(e.name)} has some shelter, not enough. ${wouldDo(e.shelter, true)}`;
}

/** A coming flood's line about what it would reach, or null when the whole bank is covered. */
export function exposedAlert(exposed: readonly FloodExposedView[] | undefined): string | null {
  if (!exposed || exposed.length === 0) return null;
  if (exposed.length === 1) return exposedLine(exposed[0]!);
  const names = exposed.map((e) => e.name);
  const shown =
    names.length === 2
      ? `${names[0]} and ${names[1]}`
      : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
  return `${capital(shown)} stand on open bank. Reeds, a pond or a run of hedge beside each would keep them dry.`;
}

const GUARD: Readonly<Record<ShelterKind, [one: string, many: string]>> = {
  reeds: ['reed bed', 'reed beds'],
  pond: ['tile of pond', 'tiles of pond'],
  hedge: ['hedge', 'hedges'],
  tree: ['tree', 'trees'],
};

/** "four reed beds and two hedges": what shelters a chunk, largest share first. */
export function guardWords(guards: readonly [ShelterKind, number][]): string {
  const parts = guards.map(([kind, n]) => `${count(n)} ${GUARD[kind][n === 1 ? 0 : 1]}`);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The card's line for a building on the floodplain. */
export function bankLine(bank: BuildingBankView): string {
  if (bank.spared === 'sandbags') return 'Sandbagged for the coming flood. The river can knock all it likes.';
  if (bank.spared === 'shelter')
    return `On the floodplain, sheltered by ${guardWords(bank.guards)}. The river can rise all it likes.`;
  if (bank.shelter <= 0) return `On the floodplain, on bare bank. ${wouldDo(0, false)}`;
  return `On the floodplain, sheltered by ${guardWords(bank.guards)}, not enough. ${wouldDo(bank.shelter, true)}`;
}
