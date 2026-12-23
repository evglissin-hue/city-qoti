// The things on the table beside the card: small painted objects one can pick up, each there only while
// what it belongs to has something live. A petition with its nail, a fan of undertakings, a note tied
// with string: a feature puts itself here instead of adding a book to the shelf. One line per object,
// alphabetical by id.
import type { FunctionComponent } from 'preact';
import type { Session } from '../../app/session';
import {
  PetitionPicture,
  petitionNews,
  petitionTitle,
  petitionUp,
  takePetition,
} from '../meeting/onTheTable';

export interface TableObject {
  id: string;
  /** Its hover and its accessible name. */
  title(session: Session): string;
  /** Whether it lies on the table now: its feature has something live. */
  shown(session: Session): boolean;
  /** Picks it up: opens what the feature opens. */
  open(session: Session): void;
  /** The thing itself, about 44 by 44, in the pictograms' hand. */
  Picture: FunctionComponent<{ session: Session }>;
  /**
   * What is new about it: while this differs from what it was when this seat last picked it up, the
   * object wears a small mark. Its title does when there is none (leave numbers that tick out of either).
   */
  news?(session: Session): string;
}

// prettier-ignore
export const tableObjects: readonly TableObject[] = [
  { id: 'meeting', title: petitionTitle, shown: petitionUp, open: takePetition, news: petitionNews, Picture: PetitionPicture },
];
