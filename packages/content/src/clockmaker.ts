import type { DecorDef, StoryArc } from './types';

// Ansel Pendle, the clockmaker (docs/spec/11-residents.md, Story characters; P7H). He arrives in a
// Village that has seen one story through or built its Market Square, after the herbalist, the stonemason and the beekeeper if
// they are waiting for a home. Every step of his has a part for the Hearth and a part for the Ledger:
// a lantern at the market and five goods on the shelves, seats and a weathervane by the Town Hall
// with a sundial between them, a Tower on the Hall and a Trading Post for its brass, lanterns round
// the Hall and a Cart Shed (his third step gives the Carts innovation if the town has not earned it). His finale teaches the Town Hall's bell the valley's whole
// tune (the chime, apps/client/src/audio/bells.ts, reads the finished arc) and leaves a street clock.

export const clockmaker: StoryArc = {
  id: 'clockmaker',
  character: {
    given: 'Ansel',
    family: 'Pendle',
    species: 'mouse',
    traits: ['early-bird', 'practical', 'shy'],
    stage: 'elder',
    bio: 'A clockmaker who has never been late and has never quite forgiven anyone who has. He has heard the rhyme about the mouse and the clock, and does not care to hear it again.',
  },
  arrival: {
    all: [
      { count: { what: 'rank', atLeast: 1 } },
      {
        any: [
          { code: 'storiesFinished', params: [['atLeast', 1]] },
          { count: { what: 'buildings', ref: 'market-square', atLeast: 1 } },
        ],
      },
      { code: 'storySettled', ref: 'herbalist' },
      { code: 'storySettled', ref: 'stonemason' },
      { code: 'storySettled', ref: 'beekeeper' },
    ],
  },
  hello: [
    'Dear both, at 8:04 by my watch,',
    'Ansel Pendle, clockmaker. I arrived on the stroke of eight, and I mention it only because nobody was there to notice. I have taken a house, unpacked eleven clocks and set them going. They agree with one another, which is more than I can say for {town}.',
    'I do not mean it unkindly. Your Town Hall has a fine bell, and it knows the first few notes of a very good tune. Then it stops, like a guest who has forgotten the end of a story. I should like to teach it the rest. First the valley must learn to keep time, and that is a job for both of you: one to make the hours pleasant, one to make them run.',
    'I will write again at a reasonable hour.',
    'Punctually,',
    'A. Pendle',
  ].join('\n'),
  steps: [
    {
      letter: [
        'Dear both, at 7:50,',
        'I stood at the market this morning from first light. I did not know when the stall would open, because nothing in the street said so, and by the time it did there were six of us pretending we had not been waiting.',
        'A market one can be on time for is a promise kept daily, and it wants two things. From the Ledger: shelves worth being early for, with five kinds of goods across the markets of the valley. Folk are punctual for cheese. From the Hearth: a lantern within two tiles of the stall nearest my door, so that the early can see the shelves and the shelves can see the early. On a winter morning the sun is late, and I have told it so.',
        'I shall be there tomorrow. I shall try not to look as though I am checking.',
        'A. Pendle',
      ].join('\n'),
      goal: {
        all: [
          { near: { tag: 'lantern', of: 'nearestMarket', within: 2 } },
          { count: { what: 'goodsAtMarket', atLeast: 5 } },
        ],
      },
      reward: { unlock: ['sundial'], coins: 20 },
      hint: "The Hearth: a lantern within two tiles of the market stall nearest Ansel's home. The Ledger: five kinds of goods on the valley's market shelves.",
      parts: [
        {
          lane: 'hearth',
          text: "a lantern within two tiles of the market stall nearest Ansel's home",
          goal: { near: { tag: 'lantern', of: 'nearestMarket', within: 2 } },
        },
        {
          lane: 'ledger',
          text: "five kinds of goods on the valley's market shelves",
          goal: { count: { what: 'goodsAtMarket', atLeast: 5 } },
        },
      ],
    },
    {
      letter: [
        'Dear both, at noon exactly,',
        'Thank you. I was early again, and this time I could see what I was early for.',
        'Now. A clock is a private opinion until the town can check it. Every valley wants one place where anybody may look up and know the hour, and yours should be the Town Hall, since the bell lives there. I enclose the pattern for a sundial, if you have not one already: either of you may set it within three tiles of the Hall. A sundial is right all day when the sun is out, which is more than most people manage.',
        'Hearth, two seats beside it, within three tiles of the Hall. People will come to check the time and stay to discuss it. Ledger, a brass weathervane in the same place. The sun gives the hour and the wind gives the afternoon, and a town that reads both is seldom caught out.',
        'A. Pendle',
      ].join('\n'),
      goal: {
        all: [
          {
            code: 'decorBy',
            ref: 'seat:town-hall',
            params: [
              ['within', 3],
              ['atLeast', 2],
            ],
          },
          { code: 'decorBy', ref: 'weathervane:town-hall', params: [['within', 3]] },
          { code: 'decorBy', ref: 'sundial:town-hall', params: [['within', 3]] },
        ],
      },
      reward: { bond: 1, mood: 10 },
      hint: 'The Hearth: two seats within three tiles of the Town Hall. The Ledger: a brass weathervane within three tiles of it. Either of you: a sundial there too.',
      parts: [
        {
          lane: 'hearth',
          text: 'two seats within three tiles of the Town Hall',
          goal: {
            code: 'decorBy',
            ref: 'seat:town-hall',
            params: [
              ['within', 3],
              ['atLeast', 2],
            ],
          },
        },
        {
          lane: 'ledger',
          text: 'a brass weathervane within three tiles of the Town Hall',
          goal: { code: 'decorBy', ref: 'weathervane:town-hall', params: [['within', 3]] },
        },
        {
          lane: 'either',
          text: 'a sundial within three tiles of the Town Hall',
          goal: { code: 'decorBy', ref: 'sundial:town-hall', params: [['within', 3]] },
        },
      ],
    },
    {
      letter: [
        'Dear both, at 9:15,',
        "The Hall's clock keeps fair time for a clock that lives so near the ground. It deserves better, and so does the bell. Height is everything: a clock in a tower is seen from the fields, and a bell in a tower is heard past the last farm.",
        'Hearth, the Town Hall will take a Tower on its top. It is your sort of work, stone and a view, and I will see to what goes inside. Ledger, what goes inside is brass, and there is no brass in these hills. I have looked. A Trading Post will fetch springs and wheels from the towns that make them, along with everything else a valley cannot dig up for itself.',
        'I have sixty-one small parts laid out on my table in order. Please do not let anyone sneeze.',
        'A. Pendle',
      ].join('\n'),
      goal: {
        all: [
          { code: 'fitted', ref: 'tower:town-hall' },
          { count: { what: 'buildings', ref: 'trading-post', atLeast: 1 } },
        ],
      },
      reward: { innovation: ['carts'], coins: 30, bond: 1 },
      hint: 'The Hearth: fit a Tower on the Town Hall. The Ledger: build a Trading Post.',
      parts: [
        {
          lane: 'hearth',
          text: 'fit a Tower on the Town Hall',
          goal: { code: 'fitted', ref: 'tower:town-hall' },
        },
        {
          lane: 'ledger',
          text: 'build a Trading Post',
          goal: { count: { what: 'buildings', ref: 'trading-post', atLeast: 1 } },
        },
      ],
    },
    {
      letter: [
        'Dear both, at 8:58 in the evening,',
        'One more, and then the bell. A day wants an end as much as a beginning. I keep quiet hours: at nine the lamps are lit, the shutters are to, and nobody is hammering anything. A town that knows when to stop can start again in the morning.',
        'Hearth, four lanterns within four tiles of the Town Hall, so the hands can be read after dark and people can find their way home from under them.',
        'Ledger, a Cart Shed. The brass came up from the south in a pony cart, and I had a word with the carter: you will find the plans in your notebook, if they were not there already. Goods that go by cart go in fewer trips, and at dusk the cart goes home like everybody else. A porter at midnight is the loudest thing in any valley, and I include the owls.',
        'Then I will climb the tower with my oil can, and we shall see what the bell remembers.',
        'A. Pendle',
      ].join('\n'),
      goal: {
        all: [
          {
            code: 'decorBy',
            ref: 'lantern:town-hall',
            params: [
              ['within', 4],
              ['atLeast', 4],
            ],
          },
          { count: { what: 'buildings', ref: 'cart-shed', atLeast: 1 } },
        ],
      },
      reward: { coins: 20, mood: 10 },
      hint: 'The Hearth: four lanterns within four tiles of the Town Hall. The Ledger: build a Cart Shed on a lane or a street.',
      parts: [
        {
          lane: 'hearth',
          text: 'four lanterns within four tiles of the Town Hall',
          goal: {
            code: 'decorBy',
            ref: 'lantern:town-hall',
            params: [
              ['within', 4],
              ['atLeast', 4],
            ],
          },
        },
        {
          lane: 'ledger',
          text: 'build a Cart Shed on a lane or a street',
          goal: { count: { what: 'buildings', ref: 'cart-shed', atLeast: 1 } },
        },
      ],
    },
  ],
  finale: {
    letter: [
      'Dear both, at 8:00 precisely,',
      'Listen.',
      'That is the whole of it. All this while your bell has been starting a sentence, and this morning it finished one. It will do so at eight, at five and at nine, and you may set your day by it. I have, and I am difficult to please.',
      '{town} keeps time now: a market one can be early for, a sundial with company, a tower, lamps lit when they should be. I did very little. I wound things. The two of you did the rest, and I notice you did it together, and on time.',
      'I have left you the drawings for a street clock, for wherever people wait. And I am staying, naturally. A clock that is not wound is only furniture.',
      'Yours, to the minute,',
      'Ansel Pendle',
    ].join('\n'),
    unlock: ['street-clock'],
    coins: 40,
    bond: 1,
    mood: 15,
    renown: 2,
  },
};

/** Ansel Pendle's finale: a clock on a post, for wherever people wait. */
export const streetClock: DecorDef = {
  id: 'street-clock',
  name: 'Street clock',
  lane: 'shared',
  radius: 32,
  onRoad: true,
  tags: ['clock', 'landmark'],
  art: { kit: 'street-clock' },
  charm: [{ category: 'view', value: 4, radius: 3 }],
  locked: true,
  earn: "See Ansel's story through. He leaves the drawings, and expects it wound.",
  cost: {
    coins: 20,
    goods: [
      ['stone', 2],
      ['timber', 3],
    ],
  },
};
