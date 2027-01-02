import type { FirstAskDef, FirstAsksDef, WishTemplate } from './types';

// What the two founding families ask for as they come in at the gate (docs/spec/12-hearth.md, The first asks): one
// thing of the Hearth and one of the Ledger, so that of a pair each is asked by somebody. They are wishes like any
// other, kept in the Wishes book and granted by the same rules; only what is said aloud on the morning itself lives
// here. By the kind of valley, as the guide's lists are, the first that can be done: a seat, a tree or a way there
// for the Hearth, and for the Ledger the work its second family walked here to do.
//
// What is said is theirs, in the first person, 84 characters at the most: it hangs over somebody's head.

const HAS_HOME = { not: { resident: { noHome: true } } } as const;
/** As long as the surveyor is about. A wish made on the doorstep is not one they forget in a week. */
const FIRST_DAYS = 11;

/** A path of the players' own, from the town to the river, or to what the valley was founded with. */
const wayTo = (place: 'bank' | 'landmark', within: number) => ({
  code: 'guidePathTo',
  params: [['within', within]] as [string, number][],
  ref: place,
});

export const aWayToTheLake: WishTemplate = {
  id: 'a-way-to-the-lake',
  name: 'A Way to the Lake',
  lane: 'hearth',
  text: ['{name} has been told there is a lake, and would like a path to go and look at it by.'],
  when: HAS_HOME,
  target: wayTo('landmark', 3),
  expiryDays: FIRST_DAYS,
  reward: { mood: 18, bond: 1 },
  thanks: ['We have been to see the lake. It was all there, and so were our boots.'],
  digest: ['a way to the lake for {name}'],
};

export const aWayToTheShrine: WishTemplate = {
  id: 'a-way-to-the-shrine',
  name: 'A Way to the Shrine',
  lane: 'hearth',
  text: ['{name} came a long way for the shrine on the hill, and would like a path for the last of it.'],
  when: HAS_HOME,
  target: wayTo('landmark', 3),
  expiryDays: FIRST_DAYS,
  reward: { mood: 18, bond: 1 },
  thanks: ['I have been up, and I have been quiet for very nearly an hour. Thank you for the path.'],
  digest: ['a way up to the shrine for {name}'],
};

export const aWayToTheWater: WishTemplate = {
  id: 'a-way-to-the-water',
  name: 'A Way to the Water',
  lane: 'hearth',
  text: ['{name} can hear the river from the {place}, and would like to reach it with both boots on.'],
  when: HAS_HOME,
  target: wayTo('bank', 2),
  expiryDays: FIRST_DAYS,
  reward: { mood: 18, bond: 1 },
  thanks: ['Down to the river and back, and not a wet foot among us. Thank you.'],
  digest: ['a way down to the water for {name}'],
};

export const workOfTheirOwn: WishTemplate = {
  id: 'work-of-their-own',
  name: 'Work of Their Own',
  lane: 'ledger',
  text: [
    '{name} is no good on ladders and worse at carrying. Other work, please: a fishery, a quarry or a lodge.',
    '{name} fished the last river until it asked for a rest, and would like a fishery on this one.',
    '{name} knows good stone when standing on it, and would like a quarry to go to of a morning.',
    '{name} has farmed worse ground than this with less to do it with, and would like some land to start on.',
  ],
  when: HAS_HOME,
  target: { code: 'worksAtOwn' },
  expiryDays: FIRST_DAYS,
  reward: { mood: 18, bond: 1 },
  thanks: ['I have work, and it has me. We are getting on very well.'],
  digest: ['work of their own for {name}'],
};

/** The wishes that only a founding family makes. `content.wishes`, which the mornings pick from, leaves them out. */
// prettier-ignore
export const foundingWishes: readonly WishTemplate[] = [
  aWayToTheLake,
  aWayToTheShrine,
  aWayToTheWater,
  workOfTheirOwn,
];

const bench: FirstAskDef = {
  wish: 'somewhere-to-sit',
  variant: 0,
  task: 'first-wish',
  title: 'A bench for {name}',
  said: 'A bench by our door would be a fine thing. My knees have asked twice.',
  thanks: 'That is exactly the right height. I may be some time.',
  covers: 'first-seat',
  use: 'Put it by their own front door, a few steps off at the most.',
};

const tree: FirstAskDef = {
  wish: 'tree-by-my-window',
  variant: 1,
  task: 'first-wish',
  title: 'A tree for {name}',
  said: 'All this sky, and nothing to stand under. One tree by the house would do.',
  thanks: 'It is not much of a shade yet. Neither was I, at that age.',
  covers: 'plain-trees',
  use: 'Plant it a step or two from their house, where the light comes in.',
};

/** Work for the second family, in the words of whoever they were before they came. */
const work = (task: string, variant: number, title: string, said: string, thanks: string): FirstAskDef => ({
  wish: 'work-of-their-own',
  variant,
  task,
  title,
  said,
  thanks,
});

const anyWork = work(
  'lane-to-gate',
  0,
  'Work for {name}',
  'I am no good on ladders, and worse at carrying. Is there any other work going?',
  'First day. Do I look like I know what I am doing?',
);

export const firstAsks: Readonly<Record<string, FirstAsksDef>> = {
  ordinary: { hearth: [bench], ledger: [anyWork] },
  river: {
    hearth: [
      {
        wish: 'a-way-to-the-water',
        variant: 0,
        task: 'first-wish',
        title: 'A path to the water for {name}',
        said: 'I can hear the river from here. I would like to reach it with both boots on.',
        thanks: 'Both boots! I am going down to look at it this minute.',
        covers: 'river-path',
      },
      bench,
    ],
    ledger: [
      work(
        'river-fishery',
        1,
        'A fishery for {name}',
        'I fished the last river until it asked me to stop. This one looks patient.',
        'They are biting. I have told them nothing.',
      ),
    ],
  },
  plain: {
    hearth: [tree, bench],
    ledger: [
      work(
        'farmland',
        3,
        'Farmland for {name}',
        'I have farmed worse than this with a spoon. Where would you like me?',
        'Good soil. I have apologized to it in advance for the plow.',
      ),
    ],
  },
  works: {
    hearth: [
      {
        ...bench,
        said: 'Before the noise starts: somewhere to sit, please, by our own front door.',
        thanks: 'There. Now it can be as loud as it likes.',
      },
    ],
    ledger: [
      work(
        'works-quarry',
        2,
        'A quarry for {name}',
        'That is good stone you are standing on. I would like to be introduced.',
        'We have been introduced. It does not say much, but it listens.',
      ),
    ],
  },
  garden: {
    hearth: [
      {
        wish: 'a-way-to-the-lake',
        variant: 0,
        task: 'first-wish',
        title: 'A path to the lake for {name}',
        said: 'They tell me there is a lake. We would go and look, if there were a way to.',
        thanks: 'Then we are off to see a lake. Nobody wait supper.',
        covers: 'garden-path',
        most: 50,
      },
      bench,
    ],
    ledger: [
      {
        ...anyWork,
        said: 'I can turn a hand to most things, once somebody gives it something to turn.',
      },
    ],
  },
  shrine: {
    hearth: [
      {
        wish: 'a-way-to-the-shrine',
        variant: 0,
        task: 'first-wish',
        title: 'A path to the shrine for {name}',
        said: 'We came for the shrine on the hill. Nobody had mentioned the brambles.',
        thanks: 'Dry feet all the way up. That is half a blessing before one arrives.',
        covers: 'shrine-path',
        most: 60,
      },
      bench,
    ],
    ledger: [
      {
        ...anyWork,
        said: 'I walked all this way to think, and I think best with something in my hands.',
      },
    ],
  },
};
