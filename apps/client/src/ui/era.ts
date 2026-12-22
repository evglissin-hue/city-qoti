// The era moment, the pure part (docs/spec/18-eras.md, The era moment). When the valley's era turns
// (the Town Charter sealed: `era.changed`), every connected seat sees a title card once, "The Age of
// Steam", and a seat that joins later sees it once too. This file holds what the card says, the
// seen-once memory (per valley, seat and era, as the chapter's is) and the order of the eras, all
// from content and what the Mirror already has.
import { content, type Era } from '@qoti/content';
import { ERA_ORDER, type EraView } from '@qoti/sim';

/** An era's place in content's order (0 the Old Age); -1 for an id that is no era. */
export function eraPlace(era: string): number {
  return content.era.eras.findIndex((e) => e.id === era);
}

/** True once the valley's era (`now`; absent reads the Old Age) has reached `era`. */
export function eraReachedBy(now: Era | undefined, era: Era): boolean {
  return eraPlace(now ?? 'old') >= eraPlace(era);
}

/** "The Age of Steam". */
export function eraName(era: string): string {
  return content.era.eras.find((e) => e.id === era)?.name ?? 'A new age';
}

/** "Steam", for a small tag where the whole name will not fit. */
export function eraShort(era: string): string {
  const name = eraName(era);
  return name.replace(/^The (Age of )?/, '').replace(/ Age$/, '');
}

/** The Chronicle's chapter title for an era ("The Age of Steam"). */
export function eraChapter(era: string): string {
  return content.era.eras.find((e) => e.id === era)?.chapter ?? eraName(era);
}

/** The era has left the Old Age: there is a moment to show and a list of what it opened. */
export function pastOldAge(v: EraView | null | undefined): v is EraView {
  return !!v && eraPlace(v.era) > 0;
}

/** Where a seat's "I have seen this era's title card" lives, per valley, seat and era. */
export function eraKey(valleyId: string, seat: number, era: string): string {
  return `qoti.era.v1.${valleyId}.${seat}.${era}`;
}

/**
 * A solo valley that moves online is the same valley under a new id: the title cards this seat has
 * seen there stay seen, so opening the valley for two does not announce the age again.
 */
export function carryErasSeen(from: string, to: string, seat: number, toSeat: number = seat): void {
  for (const era of ERA_ORDER) if (eraSeen(from, seat, era)) markEraSeen(to, toSeat, era);
}

export function eraSeen(valleyId: string, seat: number, era: string): boolean {
  try {
    return localStorage.getItem(eraKey(valleyId, seat, era)) === '1';
  } catch {
    return false;
  }
}

export function markEraSeen(valleyId: string, seat: number, era: string): void {
  try {
    localStorage.setItem(eraKey(valleyId, seat, era), '1');
  } catch {
    // Storage blocked: the card may come back next visit, which is harmless.
  }
}

/** The line under the title: when the age began, in the valley's own calendar words. */
export function eraSince(dateWords: string): string {
  return `Begun on ${dateWords}.`;
}

/** The line over what the era opened: to the pair, or in a solo valley to the one founder. */
export function eraOpensTo(solo: boolean): string {
  return solo ? 'What it opens to you:' : 'What it opens to you both:';
}

/** The quiet line at the foot of the card, until that evening is over: what waits for dusk. */
export const ERA_DUSK_LINE = 'The town marks it properly at dusk. Bring a coat.';
