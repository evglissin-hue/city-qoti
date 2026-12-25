// How each kind of valley looks on its card at New Valley: its emblem, and a picture of a village that was founded in
// one, by the game's own renderer (`npm run shots -- kinds` redraws all five). The paint of its plate is in
// valleyStep.css. The surveyor's welcome is a postcard with the same picture on it (ui/firstDays/Postcard.tsx).
// The pictures are files of their own, fetched when the step opens; until one is there the card shows its paint.
import type { LeanId } from '@qoti/sim';
import type { Surveyed } from './valleySurvey';
import day from './stills/day.webp';
import garden from './stills/garden.webp';
import plain from './stills/plain.webp';
import river from './stills/river.webp';
import shrine from './stills/shrine.webp';
import works from './stills/works.webp';

export const PICTURES: Record<LeanId, string> = { river, plain, works, garden, shrine };

/** The picture for a valley of any kind: an ordinary one has the grown village of the title. */
export const pictureOf = (lean?: LeanId): string => (lean ? PICTURES[lean] : day);

export const EMBLEMS: Record<LeanId, string> = {
  river: 'dock',
  plain: 'zone-farmland',
  works: 'zone-workshops',
  garden: 'flowers',
  shrine: 'lantern',
};

/** The emblem of a valley with no lean. */
export const ORDINARY_EMBLEM = 'land';

/** The mark over each of the survey's five. */
export const SURVEY_MARKS: Record<Surveyed, string> = {
  water: 'coverage',
  soil: 'field',
  woods: 'tree',
  stone: 'good:stone',
  room: 'home',
};
