// The chapters of a valley's story (playtest item 13, then the Town's). When a Charter's trial is
// weathered and the County seals it, a chapter closes: each seat sees a card once with the story so
// far, what is still open and the way on (the Town Charter after the Village's, the next age after
// the Town's). This file is the pure part: which chapters are done, whether a seat has seen one, and
// the numbers on the card, all from what the mirror already has.
import { content } from '@qoti/content';
import { calendar, SEASON_NAMES, type RankId } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { RANK_WORD } from './village';

/** The Charter whose first winter closes the first chapter. */
export const CHAPTER_CHARTER = 'village';

/** A chapter: the Charter whose seal closes it, and the words of its card. */
export interface ChapterDef {
  charter: string;
  /** "The Village chapter". */
  name: string;
  /** The card's headline. */
  headline: (town: string) => string;
  /** The first sentence of the card's lede (the second says whose work it was). */
  lede: string;
}

/** In order: a chapter closes when its Charter is sealed, and the next opens the same morning. */
export const CHAPTERS: readonly ChapterDef[] = [
  {
    charter: CHAPTER_CHARTER,
    name: 'The Village chapter',
    headline: (town) => `${town} stood its first winter`,
    lede: 'The County has counted the chimneys and sealed the Charter.',
  },
  {
    charter: 'town',
    name: 'The Town chapter',
    headline: (town) => `${town} saw the gang off`,
    lede: 'The County has come out from behind its hedge and sealed the Charter.',
  },
];

/** "The Town chapter" for a Charter id (the Village's for one that closes no chapter). */
export function chapterName(charter: string): string {
  return (CHAPTERS.find((c) => c.charter === charter) ?? CHAPTERS[0]!).name;
}

/**
 * The Charters sealed so far, in order (`CharterView.sealed`). The one trial slot moves on to the
 * next Charter's trial after its claim, so a chapter is never read off the trial alone; a valley
 * whose view carries no list yet still counts the trial it has passed.
 */
export function sealedCharters(m: Pick<Mirror, 'charter' | 'trial'>): string[] {
  const sealed = [...(m.charter.value?.sealed ?? [])];
  const t = m.trial.value;
  if (t && t.status === 'passed' && !sealed.includes(t.charter)) sealed.push(t.charter);
  return sealed;
}

/** A chapter is complete: a standard valley, and the Charter that closes it is sealed. */
export function chapterDone(m: Mirror, charter: string = CHAPTER_CHARTER): boolean {
  return m.settings.value.mode === 'standard' && sealedCharters(m).includes(charter);
}

/** The chapters that have closed, in order (their Charters' ids). */
export function chaptersDone(m: Mirror): string[] {
  if (m.settings.value.mode !== 'standard') return [];
  const sealed = sealedCharters(m);
  return CHAPTERS.filter((c) => sealed.includes(c.charter)).map((c) => c.charter);
}

/** The latest chapter a seat has not seen yet, or null (the older ones are read from the board). */
export function chapterUnseen(m: Mirror, valleyId: string, seat: number): string | null {
  const done = chaptersDone(m);
  for (let i = done.length - 1; i >= 0; i--) {
    if (!chapterSeen(valleyId, seat, done[i]!)) return done[i]!;
  }
  return null;
}

/** Where a seat's "I have seen the chapter" lives, per valley, seat and chapter. */
export function chapterKey(valleyId: string, seat: number, charter: string = CHAPTER_CHARTER): string {
  const base = `qoti.chapter.v1.${valleyId}.${seat}`;
  // The Village's key is the one valleys already hold, so nobody sees that card a second time.
  return charter === CHAPTER_CHARTER ? base : `${base}.${charter}`;
}

export function chapterSeen(valleyId: string, seat: number, charter: string = CHAPTER_CHARTER): boolean {
  try {
    return localStorage.getItem(chapterKey(valleyId, seat, charter)) === '1';
  } catch {
    return false;
  }
}

export function markChapterSeen(valleyId: string, seat: number, charter: string = CHAPTER_CHARTER): void {
  try {
    localStorage.setItem(chapterKey(valleyId, seat, charter), '1');
  } catch {
    // Storage blocked: the card may come back next visit, which is harmless.
  }
}

export interface ChapterStory {
  town: string;
  valley: string;
  rank: RankId;
  /** "Year 1, Spring". */
  founded: string;
  now: string;
  residents: number;
  households: number;
  homes: number;
  festivalsHeld: number;
  bestStars: number;
  species: number;
  patterns: number;
  plaques: number;
  wishes: number;
  renownName: string;
  renownPoints: number;
  /** One recent Chronicle line, or null in an empty Chronicle. */
  headline: string | null;
}

export interface ChapterOpen {
  /** Renown points to the next level, or null at the top. */
  renownToNext: number | null;
  renownNext: string | null;
  plaques: { have: number; of: number };
  species: { have: number; of: number };
  patterns: { have: number; of: number };
  commissionsOpen: number;
  commissionsDone: number;
}

function dateWords(tick: number): string {
  const c = calendar(tick);
  return `Year ${c.year}, ${SEASON_NAMES[c.season]}`;
}

/** Homes standing: built buildings that house households. */
export function homesStanding(m: Mirror): number {
  let n = 0;
  for (const b of m.buildings.values()) {
    if (b.stage === 'built' && content.buildingById.get(b.def)?.housing) n++;
  }
  return n;
}

/** The number on the card for each thing the town has done. */
export function chapterStory(m: Mirror): ChapterStory {
  const town = m.town.value;
  const settings = m.settings.value;
  const chronicle = m.chronicle.value;
  let latest = null as (typeof chronicle)[number] | null;
  for (const e of chronicle) if (!latest || e.tick >= latest.tick) latest = e;
  const renown = m.renown.value;
  let plaques = 0;
  for (const a of m.achievements.values()) if (a.unlocked) plaques++;
  let patterns = 0;
  for (const p of m.patterns.values()) if (p.discovered) patterns++;
  return {
    town: settings.townName,
    valley: settings.valleyName,
    rank: town?.rank ?? 'hamlet',
    founded: dateWords(0),
    now: dateWords(m.tick.value),
    residents: town?.population ?? m.residents.size,
    households: town?.households ?? m.households.size,
    homes: homesStanding(m),
    festivalsHeld: town?.festivals?.held ?? 0,
    bestStars: town?.festivals?.bestStars ?? 0,
    species: m.fieldGuide.size,
    patterns,
    plaques,
    wishes: town?.wishesGranted ?? 0,
    renownName: renown?.name ?? 'Unknown',
    renownPoints: renown?.points ?? 0,
    headline: latest ? latest.text : null,
  };
}

/** What is still open after the chapter, with counts. */
export function chapterOpen(m: Mirror): ChapterOpen {
  const story = chapterStory(m);
  const renown = m.renown.value;
  const next = renown?.next ?? null;
  const nextName = renown ? (content.renown.find((r) => r.level === renown.level + 1)?.name ?? null) : null;
  let open = 0;
  let done = 0;
  for (const c of m.commissions.values()) {
    if (c.status === 'offered' || c.status === 'accepted') open++;
    else if (c.status === 'done') done++;
  }
  return {
    renownToNext: next === null ? null : Math.max(0, next - story.renownPoints),
    renownNext: next === null ? null : nextName,
    plaques: { have: story.plaques, of: content.achievements.length },
    species: { have: story.species, of: content.wildlife.length },
    patterns: { have: story.patterns, of: content.patterns.length },
    commissionsOpen: open,
    commissionsDone: done,
  };
}

export function rankWord(rank: RankId): string {
  return RANK_WORD[rank];
}

/** A valley that moves online keeps what this seat has read of its chapters (the id is new, the valley is not). */
export function carryChaptersSeen(from: string, to: string, seat: number, toSeat: number = seat): void {
  for (const c of CHAPTERS) if (chapterSeen(from, seat, c.charter)) markChapterSeen(to, toSeat, c.charter);
}
