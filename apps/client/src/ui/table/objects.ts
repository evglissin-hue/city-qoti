// The things on the table beside the card: small painted objects one can pick up, each there only while
// what it belongs to has something live. A petition with its nail, a fan of undertakings, a note tied
// with string: a feature puts itself here instead of adding a book to the shelf. One line per object,
// alphabetical by id; the row (Things.tsx) lays itself out, marks what is new and takes the keyboard.
import type { FunctionComponent } from 'preact';
import type { Session } from '../../app/session';
import { cardQueue } from '../cards';
import { duetNews, DuetPicture, duetTitle, duetWaits, openDuet } from '../duet/onTheTable';
import { handNews, HandPicture, handShown, handTitle, openHand } from '../hand/onTheTable';
import {
  PetitionPicture,
  petitionNews,
  petitionTitle,
  petitionUp,
  takePetition,
} from '../meeting/onTheTable';
import { riddleNews, RiddlePicture, riddleTitle, riddleUp, takeRiddle } from '../riddle/onTheTable';
import { lanternShown, LanternThing, lanternTitle, takeLantern } from '../walk/onTheTable';
import { TwigPicture } from '../wilds/onTheTable';
import { openTurn, turnNews, turnShown, turnTitle } from '../wilds/words';
import { FileAll, PostPicture, postWaiting } from './post';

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
  /** Something else to do with it than pick it up: a small slip that shows while the pointer rests on it. */
  Slip?: FunctionComponent<{ session: Session }>;
}

/** The post waiting to be read, a line a piece, the one a click opens first. */
const postTitles = (s: Session) =>
  postWaiting(s)
    .map((w) => w.title)
    .join('\n');

// prettier-ignore
export const tableObjects: readonly TableObject[] = [
  { id: 'duet', title: duetTitle, shown: duetWaits, open: openDuet, news: duetNews, Picture: DuetPicture },
  { id: 'hand', title: handTitle, shown: handShown, open: openHand, news: handNews, Picture: HandPicture },
  { id: 'lantern', title: lanternTitle, shown: lanternShown, open: takeLantern, Picture: LanternThing },
  { id: 'meeting', title: petitionTitle, shown: petitionUp, open: takePetition, news: petitionNews, Picture: PetitionPicture },
  // The post steps back while a letter is open: one thing at a time.
  { id: 'post', title: postTitles, shown: (s) => cardQueue(s).length === 0 && postWaiting(s).length > 0, open: (s) => postWaiting(s)[0]?.open(), Picture: PostPicture, Slip: FileAll },
  { id: 'riddle', title: riddleTitle, shown: riddleUp, open: takeRiddle, news: riddleNews, Picture: RiddlePicture },
  { id: 'wilds', title: turnTitle, shown: turnShown, open: openTurn, news: turnNews, Picture: TwigPicture },
];

/** The most that lie beside the card: past four the corner would be a shelf again. */
export const MOST_OBJECTS = 4;

/** What lies on the table now, in the registry's order. */
export function objectsShown(session: Session, all: readonly TableObject[] = tableObjects): TableObject[] {
  return all.filter((o) => o.shown(session)).slice(0, MOST_OBJECTS);
}

// --- What this seat has picked up already -----------------------------------------------------------

const KEY = 'qoti.table.seen.';

const storeKey = (s: Session) => `${KEY}${s.target.valleyId}.${s.seat}`;

function readSeen(session: Session): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey(session)) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(
      Object.entries(raw as Record<string, unknown>).filter(
        (e): e is [string, string] => typeof e[1] === 'string',
      ),
    );
  } catch {
    return {};
  }
}

const newsOf = (o: TableObject, session: Session) => (o.news ?? o.title)(session);

/** Whether there is something about it this seat has not picked it up for yet. */
export function isNews(session: Session, o: TableObject): boolean {
  return readSeen(session)[o.id] !== newsOf(o, session);
}

/** Notes that this seat has picked it up as it is now. */
export function markPickedUp(session: Session, o: TableObject): void {
  try {
    localStorage.setItem(
      storeKey(session),
      JSON.stringify({ ...readSeen(session), [o.id]: newsOf(o, session) }),
    );
  } catch {
    // Optional storage: the mark may show again next visit.
  }
}
