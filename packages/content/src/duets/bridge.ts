// Open the bridge (docs/spec/23-two-at-the-table.md, 8): half a ribbon at each bank. The two walk out from
// either end in step, left foot and right, neither of them ever more than a step ahead; and on the crown of it
// they tie the halves into a bow, a loop each, which ought to match. Times are in counts, a tenth of a second
// each, and a loop goes from nothing to a hundred, which is more ribbon than there is.
import type { ChronicleTemplate, DecorDef } from '../types';
import { plate } from './plate';
import type { DuetDef, DuetMemory } from './types';

export const BRIDGE = {
  /** Steps from a bank to the crown, whatever the bridge. */
  steps: 8,
  /** Counts a step takes: nobody's next can begin before the last one is down. */
  step: 4,
  /** Counts the one ahead stands with a foot in the air before anybody says so. */
  waits: 12,
  /** From the last step to the ribbon being in both their hands, and from a bow that was not one to the next. */
  ties: 16,
  again: 12,
  /** How much of a loop is pulled out in ten counts, how big both have to be, and how near each other. */
  pull: 34,
  least: 52,
  even: 13,
  /** Past this there is no ribbon left to hold it with. */
  most: 100,
  /** Counts both hands have to be still for it to be a bow. */
  still: 6,
  /** The shortest bridge that wants opening, in tiles over the water. */
  long: 2,
  /** Counts in which nobody does anything before everybody goes home. */
  idle: 330,
} as const;

/** What is said. {who} and {other} the two of them. */
export const bridgeSays = {
  first: ['From both ends, and in step. Left foot first.'],
  /** The whole bank counting. */
  feet: ['Left.', 'Right.'],
  waits: ['{who} is a step ahead. {other} has the bridge.', 'Wait for {other}.'],
  crown: ['Now the bow. A loop each, and they ought to match.'],
  /** One of them has much the bigger half of it. */
  uneven: ["It is all on {who}'s side. A little more from {other}.", '{other} wants a bit more of that.'],
  slipped: ['That has come undone. It was a good idea. Again.', 'Too much of a good thing. Again.'],
  done: ['That will hold. Well, go on, then. It is open.'],
} as const;

export const bridgeDuet: DuetDef = {
  id: 'bridge',
  name: 'Open the bridge',
  plaque: 'This bridge was opened by',
  here: [
    'The bridge has never been opened properly. People have only been walking over it, which is not the same thing. There is half a ribbon on a post at either end.',
    'Somebody has tied half a ribbon to a post at each end of the bridge. A good many people are standing about as if by accident.',
  ],
  how: 'Walk out from both banks in step, a left foot and then a right. On the crown, tie the halves in a bow.',
  take: 'Take your half',
  invite: ['{who} is at one end of the bridge with half a ribbon. The other half is at yours.'],
  news: [
    'It has come out that the bridge was never opened. People have been crossing it all this time regardless. There is half a ribbon at each end of it now.',
    'There is a ribbon on the bridge, or there are two halves of one. It looks very much as if it wants opening.',
  ],
  hours: [8, 19],
  notNow: 'People like to see who is walking toward them. It keeps till the morning.',
  ask: ['The bridge has never been opened properly, and there is half a ribbon at each end of it.'],
  closes: {
    pair: ['Daylight, one of you on each bank, and the same foot first.'],
    solo: ['Daylight, you on one bank, {helper} on the other, and the same foot first.'],
  },
  said: [
    'I had crossed it four hundred times. I crossed it again, and it was different.',
    'They met in the middle. You do not often see that.',
    'It is a very good bow. One side of it is bigger. I would not have it any other way.',
  ],
};

export const plaqueBridge: DecorDef = plate('bridge', 'Plate for the bridge');

/** {hands} "Ada and Bo". */
export const duetBridge: ChronicleTemplate = {
  kind: 'duet-bridge',
  text: [
    '{hands} opened the bridge this {part}. It has been open for some time, but nobody had said so. They walked out from either bank, in step, and tied a bow on the crown of it.',
    'The bridge was opened today by {hands}, who came at it from both ends and met in the middle. There was a ribbon. Then everybody crossed it at once, in both directions.',
    'Half a ribbon came from the one bank today and half from the other. {hands} tied them together over the water, and the bridge was declared to be a bridge.',
  ],
  notable: true,
};

export const bridgeMemory: DuetMemory = {
  kind: 'duet-bridge',
  weight: 10,
  keepsake: 'ribbon',
  leaves: 'a snip of red ribbon',
  says: [
    '{who} walked out from the one bank and {other} from the other, in {when}, and they met here and tied a bow.',
    'In {when} the bridge was opened, by {who} and {other}. Everybody crossed it at once, and then they all had to cross back.',
    '{who} and {other} had half a ribbon each in {when}. It took both of them to make a bow of it.',
  ],
  tells: {
    gruff: 'It was a bridge before. I will allow that it is more of one now.',
    warm: 'We counted the steps out loud, both banks of us. Left, right. I was hoarse.',
    quiet: 'You could hear their feet on it, and the river, and nothing else at all.',
  },
  mine: {
    gruff: 'I kept in step. It is not as easy as it looks, with people counting.',
    warm: 'I only looked at the other one coming, and my feet did the rest.',
    quiet: 'You walk out over the water and there is somebody coming. I think of it a good deal.',
  },
};
