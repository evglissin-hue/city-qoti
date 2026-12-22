// What the session does with the season events of an update. The season card and report,
// the evening edition and a festival's result arrive as quiet post (ui/cards.ts: a small pile in the
// corner, opened by a click), never as a card that opens by itself. The raid's result is a moment and
// keeps the middle of the screen. First sightings and together moments get a quiet line, and notable
// Chronicle entries a snapshot (app/snapshots.ts).
import { TICKS_PER_DAY, TICKS_PER_HOUR, type FestivalResultView } from '@qoti/sim';
import { loadSettings } from '../ui/settings';
import type { MirrorChange } from '../state/mirror';
import { CARDS, cardQueue, openCard, pileEntries, postQuietly } from '../ui/cards';
import type { Almanac, UiState } from '../ui/state';
import { speciesName } from '../ui/seasons';
import { markNewsRead } from '../ui/whatsNew';

/** A together moment's note stays this long. */
const TOGETHER_MS = 45_000;

const TOGETHER_TEXT: Record<string, string> = {
  dance: 'You are both here: stay for the closing dance.',
  fireworks: 'You are both here: fireworks over the green, for the two of you.',
  stroll: 'You are both here: an evening stroll is on, if you fancy it.',
};

export function togetherText(kind: string): string {
  return TOGETHER_TEXT[kind] ?? 'You are both here: something nice is happening. Have a look round.';
}

interface Hooked {
  ui: UiState;
  toast(text: string): void;
  mirror: { festivalResult: { value: FestivalResultView | null }; tick?: { value: number } };
}

const lastFestival = new WeakMap<UiState, FestivalResultView | null>();
const togetherTimers = new WeakMap<UiState, ReturnType<typeof setTimeout>>();

/** The evening edition files itself when the next morning's work begins (06:00). */
export function editionFilesAt(day: number): number {
  return (day + 1) * TICKS_PER_DAY + 6 * TICKS_PER_HOUR;
}

/** Puts a page in the pile, or behind the one already there (one waits under another). */
export function showAlmanac(ui: UiState, a: Almanac): void {
  if (!ui.almanac.value) {
    ui.almanac.value = a;
    postQuietly(ui, 'season-card');
    return;
  }
  ui.almanacQueue.value = [...ui.almanacQueue.value, a];
}

/**
 * Closes the page on the desk. The next one waiting goes back to the pile: closing a card never brings
 * another up by itself.
 */
export function closeAlmanac(ui: UiState): void {
  const [next, ...rest] = ui.almanacQueue.value;
  ui.almanacQueue.value = rest;
  ui.almanac.value = next ?? null;
  if (next) postQuietly(ui, 'season-card');
}

/** Closes one card by its panel id, as its own close button does. */
export function closeCard(ui: UiState, panel: string): void {
  switch (panel) {
    case 'away':
      ui.letter.value = null;
      break;
    case 'chapter':
      ui.chapter.value = false;
      break;
    case 'edition':
      ui.edition.value = null;
      break;
    case 'era':
      ui.eraCard.value = null;
      break;
    case 'festival-result':
      ui.festivalCard.value = null;
      break;
    case 'raid':
      ui.raidCard.value = null;
      break;
    case 'rankup':
      ui.rankUp.value = null;
      break;
    case 'season-card':
      closeAlmanac(ui);
      break;
    case 'show-results':
      ui.showCard.value = null;
      break;
    case 'story-letter':
      ui.storyLetter.value = null;
      break;
    case 'whats-new':
      ui.whatsNew.value = null;
      markNewsRead();
      break;
  }
  // A mark left behind would make a later piece of the same value (the chapter) arrive quiet.
  if (!CARDS.find((c) => c.panel === panel)?.ref({ ui }) && ui.quiet.value.has(panel)) {
    const next = new Map(ui.quiet.value);
    next.delete(panel);
    ui.quiet.value = next;
  }
}

/** "File all": puts every piece in the pile away. What is filed stays readable in its book. */
export function fileAll(ui: UiState): void {
  for (const e of pileEntries({ ui })) {
    if (e.panel === 'season-card') ui.almanacQueue.value = [];
    closeCard(ui, e.panel);
  }
}

export function seasonsAfterUpdate(s: Hooked, change: MirrorChange): void {
  const ui = s.ui;
  if (change.seasonReport) showAlmanac(ui, { kind: 'report', view: change.seasonReport, page: 0 });
  if (change.seasonCard) showAlmanac(ui, { kind: 'card', view: change.seasonCard });
  // The evening edition is post at 21:00 (it replaces the one before it), or a line in the feed
  // when the player chose that.
  if (change.evening && !loadSettings().editionInFeed) {
    ui.edition.value = change.evening;
    postQuietly(ui, 'edition');
  }
  // Yesterday's edition, still unread, files itself when the next morning's work begins.
  const ed = ui.edition.value;
  const tick = s.mirror.tick?.value;
  if (ed && tick !== undefined && tick >= editionFilesAt(ed.tally.day)) {
    if (!cardQueue({ ui }).includes('edition')) closeCard(ui, 'edition');
  }
  if (change.raidResult) ui.raidCard.value = change.raidResult;
  const fr = s.mirror.festivalResult.value;
  if (change.full) lastFestival.set(ui, fr);
  else if (fr && fr !== lastFestival.get(ui)) {
    lastFestival.set(ui, fr);
    ui.festivalCard.value = fr;
    postQuietly(ui, 'festival-result');
  }
  for (const g of change.sightings) {
    // The Field Guide's sighting is a toast only while the Hearth lens is out; otherwise it waits in the
    // Field Guide without a word.
    if (ui.lens.value === 'hearth') {
      s.toast(`${speciesName(g.species, g.name)} seen! The Field Guide has a new page.`);
    }
  }
  const kind = change.together[change.together.length - 1];
  if (kind) {
    ui.together.value = togetherText(kind);
    clearTimeout(togetherTimers.get(ui));
    togetherTimers.set(
      ui,
      setTimeout(() => (ui.together.value = null), TOGETHER_MS),
    );
  }
}

/** Esc: photo mode first, then the card on show, one at a time. The pile is not a card; Esc leaves it be. */
export function seasonsEscape(ui: UiState): boolean {
  if (ui.photo.value) {
    ui.photo.value = false;
    return true;
  }
  const front = cardQueue({ ui })[0];
  if (!front) return false;
  closeCard(ui, front);
  return true;
}

/** A card the player asked for opens now, and not as post. */
export { openCard };
