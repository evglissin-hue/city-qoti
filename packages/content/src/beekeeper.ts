import type { DecorDef, StoryArc } from './types';

// Myrtle Applewhite, the beekeeper (docs/spec/11-residents.md, Story characters; P7H). She walks in
// once a Village keeps bees (an apiary or hives on Farmland), after the herbalist and the stonemason
// if they are waiting for a home. Every step of hers has a part for the Hearth and a part for the
// Ledger: flowers by the hives and an orchard, a seat to tell the bees from and a rain barrel for
// them to drink at, a second apiary and honey put by, a skep by the stall and honey on it, a seat in
// the orchard and a second Treat to go with the honey. Her finale is the Honey Stand; done, she is a
// master beekeeper (R3B: a story master, by title).

export const beekeeper: StoryArc = {
  id: 'beekeeper',
  // R3B: a master by her arc, once it is done (counts for Master of the House, not a trade's season).
  mastery: 'hives',
  character: {
    given: 'Myrtle',
    family: 'Applewhite',
    species: 'squirrel',
    traits: ['green-fingered', 'generous', 'homebody'],
    stage: 'elder',
    bio: 'A beekeeper who tells the bees everything and has never once been interrupted. She walks slowly on purpose, and recommends it.',
  },
  arrival: {
    all: [
      { count: { what: 'rank', atLeast: 1 } },
      { count: { what: 'buildings', ref: 'hives', atLeast: 1 } },
      { code: 'storySettled', ref: 'herbalist' },
      { code: 'storySettled', ref: 'stonemason' },
    ],
  },
  hello: [
    'Dear hearts, both of you,',
    'I have taken the house nearest the blossom, or what will be blossom, and I have told the bees I am here. They took it well. They take most things well, which is one reason I keep bees and not committees.',
    'My name is Myrtle Applewhite. I am a squirrel who does not hurry, and I am told that is unusual. I came because somebody in {town} has set up hives, and hives are a promise: you have told forty thousand small persons that there will be flowers. I have come to help the two of you keep it.',
    'There is no rush. There is never any rush. The bees do the rushing and we do the thinking.',
    'Slowly yours,',
    'Myrtle Applewhite',
  ].join('\n'),
  steps: [
    {
      letter: [
        'Dear hearts,',
        'A bee will fly a long way for a flower, but she would rather not, and neither would I. So the first thing is the nearest thing. This part is for whoever keeps the Hearth: three beds of flowers within three tiles of an apiary. Honey comes in only as fast as the flowers around the hives allow, and at present they allow very little.',
        'This part is for whoever keeps the Ledger: an orchard on the Farmland. Blossom in spring is the best breakfast a hive ever had, and the bees pay for it in fruit. It is the only bargain I know where both sides come out ahead and nobody had to raise their voice.',
        'Flowers from one of you, fruit trees from the other. I asked the bees which should come first, and they said both.',
        'Myrtle',
      ].join('\n'),
      goal: {
        all: [
          {
            code: 'decorBy',
            ref: 'flower:apiary',
            params: [
              ['within', 3],
              ['atLeast', 3],
            ],
          },
          { count: { what: 'businesses', ref: 'orchard', atLeast: 1 } },
        ],
      },
      reward: { coins: 20, mood: 10 },
      hint: 'The Hearth: three flower beds or planters within three tiles of an apiary. The Ledger: an orchard at work on Farmland.',
      parts: [
        {
          lane: 'hearth',
          text: 'three flower beds or planters within three tiles of an apiary',
          goal: {
            code: 'decorBy',
            ref: 'flower:apiary',
            params: [
              ['within', 3],
              ['atLeast', 3],
            ],
          },
        },
        {
          lane: 'ledger',
          text: 'an orchard at work on Farmland',
          goal: { count: { what: 'businesses', ref: 'orchard', atLeast: 1 } },
        },
      ],
    },
    {
      letter: [
        'Dear hearts,',
        'There is an old custom called telling the bees. A wedding, a new baby, a change of price at the market: somebody goes and tells the hives, quietly, or they sulk. I do not know that it is true. I do know that I have never had a sulking hive, and I have told mine everything since I was a kit.',
        'It is easier on the knees with a seat. Hearth, a bench within two tiles of an apiary, if you would. Anybody may use it. The bees are discreet.',
        'Ledger, the bees want a drink. They will fly to the river for it, and some of them will not fly back. A rain barrel within three tiles of an apiary, please, the plain sort you keep by the storehouses. I will float a few corks in it so that nobody drowns, and they will stand on them like very small ferrymen.',
        'Myrtle',
      ].join('\n'),
      goal: {
        all: [
          { code: 'decorBy', ref: 'seat:apiary', params: [['within', 2]] },
          { code: 'decorBy', ref: 'rain-barrel:apiary', params: [['within', 3]] },
        ],
      },
      reward: { unlock: ['skep-stand'], bond: 1 },
      hint: 'The Hearth: a seat within two tiles of an apiary. The Ledger: a rain barrel within three tiles of an apiary.',
      parts: [
        {
          lane: 'hearth',
          text: 'a seat within two tiles of an apiary',
          goal: { code: 'decorBy', ref: 'seat:apiary', params: [['within', 2]] },
        },
        {
          lane: 'ledger',
          text: 'a rain barrel within three tiles of an apiary',
          goal: { code: 'decorBy', ref: 'rain-barrel:apiary', params: [['within', 3]] },
        },
      ],
    },
    {
      letter: [
        'Dear hearts,',
        'One hive is a household. Two is a neighborhood, and neighborhoods get things done. Hearth, a second apiary, please, a little way from the first, so they need not queue at the same flowers. Bees are polite about queues, but they remember.',
        'Ledger, I should like to see a dozen jars of honey in store at once. Not sold, not yet turned into candles: put by. Farmland among the flowers will keep hives of its own if you give it room, and that is honey by the crock instead of the spoon. Mind that the bees rest in winter, as all sensible creatures would if they were let. What you hold at the first frost is what you have until spring, and the lanterns want their candles out of the same crock.',
        'Two apiaries and a dozen jars. Then I think we may show our faces at the market.',
        'Myrtle',
      ].join('\n'),
      goal: {
        all: [
          { count: { what: 'buildings', ref: 'apiary', atLeast: 2 } },
          { stock: { good: 'honey', atLeast: 12 } },
        ],
      },
      reward: { coins: 30, mood: 5 },
      hint: 'The Hearth: two apiaries. The Ledger: twelve honey in store at once. The bees rest in winter.',
      parts: [
        {
          lane: 'hearth',
          text: 'two apiaries',
          goal: { count: { what: 'buildings', ref: 'apiary', atLeast: 2 } },
        },
        {
          lane: 'ledger',
          text: 'twelve honey in store at once (the bees rest in winter)',
          goal: { stock: { good: 'honey', atLeast: 12 } },
        },
      ],
    },
    {
      letter: [
        'Dear hearts,',
        'Market day. I am not nervous. I have simply walked round the stall four times to see it from every side.',
        'Ledger, honey on the market stall nearest my door, two jars or more, where folk can see it and want it. Honey is a Treat. Nobody needs it, and that is exactly why it sells.',
        'Hearth, a bee skep on a stand within three tiles of that stall. I have shown you how they are made. It tells people whose honey it is, and it tells the bees they are getting the credit, which matters to them more than you would think.',
        'Myrtle',
      ].join('\n'),
      goal: {
        all: [
          { near: { decor: 'skep-stand', of: 'nearestMarket', within: 3 } },
          { stock: { good: 'honey', at: 'nearestMarket', atLeast: 2 } },
        ],
      },
      reward: { bond: 1, mood: 10 },
      hint: "The Hearth: a bee skep stand within three tiles of the market stall nearest Myrtle's home. The Ledger: two honey on that stall.",
      parts: [
        {
          lane: 'hearth',
          text: "a bee skep stand within three tiles of the market stall nearest Myrtle's home",
          goal: { near: { decor: 'skep-stand', of: 'nearestMarket', within: 3 } },
        },
        {
          lane: 'ledger',
          text: 'two honey on that stall',
          goal: { stock: { good: 'honey', at: 'nearestMarket', atLeast: 2 } },
        },
      ],
    },
    {
      letter: [
        'Dear hearts,',
        'Last thing, and it is hardly a lesson. Honey is good alone and better in company: on fruit, beside a pie, in a mug of cider on a cold night. A town with one Treat has a habit. A town with two has a choice, and choosing is half the pleasure.',
        'Ledger, a second Treat on offer beside the honey: cider, or whatever the valley presses and pots best. Hearth, somewhere to enjoy it: a seat among the fruit trees, within three tiles of an orchard, where a person can sit with something sweet and watch the bees do all the work.',
        'I have been practicing that last part for years. I am very good at it.',
        'Myrtle',
      ].join('\n'),
      goal: {
        all: [
          { code: 'decorBy', ref: 'seat:orchard', params: [['within', 3]] },
          { count: { what: 'foodFlavors', ref: 'treats', atLeast: 2 } },
        ],
      },
      reward: { coins: 20, mood: 10 },
      hint: 'The Hearth: a seat within three tiles of an orchard. The Ledger: two kinds of Treats on offer in town.',
      parts: [
        {
          lane: 'hearth',
          text: 'a seat within three tiles of an orchard',
          goal: { code: 'decorBy', ref: 'seat:orchard', params: [['within', 3]] },
        },
        {
          lane: 'ledger',
          text: 'two kinds of Treats on offer in town',
          goal: { count: { what: 'foodFlavors', ref: 'treats', atLeast: 2 } },
        },
      ],
    },
  ],
  finale: {
    letter: [
      'Dear hearts,',
      'Flowers by the hives, a seat for the news, honey on the shelf and on the stall, and something to go with it. {town} kept its promise to the bees, and they have noticed. I can tell. They hum a little lower when they are content.',
      'So here is mine. I have drawn you a Honey Stand for the roadside: jars on a shelf and a box for the coins, with nobody minding it. In a town that keeps its promises, nobody needs to. And I notice folk have begun calling me the master beekeeper. I have not corrected them. The bees do all the work, but they have never wanted the title.',
      'I am staying. I have told the bees. They said they had assumed so.',
      'Slowly, and gratefully,',
      'Myrtle Applewhite',
    ].join('\n'),
    unlock: ['honey-stand'],
    coins: 40,
    bond: 1,
    mood: 15,
    renown: 2,
  },
};

/** Myrtle Applewhite's finale: jars on a roadside shelf and a box for the coins. */
export const honeyStand: DecorDef = {
  id: 'honey-stand',
  name: 'Honey stand',
  lane: 'hearth',
  radius: 56,
  onRoad: true,
  blocksWalking: true,
  tags: ['bees', 'honey', 'stand'],
  art: { kit: 'honey-stand' },
  charm: [{ category: 'comfort', value: 4, radius: 2 }],
  locked: true,
  earn: "See Myrtle's story through. She trusts you with the coin box.",
  cost: { coins: 12, goods: [['timber', 4]] },
};
