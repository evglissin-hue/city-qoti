import type { StoryArc } from './types';

// Captain Wendell Rook, a retired river captain (docs/spec/11-residents.md, Story characters;
// docs/build/i4-wave-notes.md, Ruling 40). He comes to a Town and misses the water out loud until
// the river has a front: a Promenade by the Water, mooring posts, an inn within six tiles of the
// river (the river, never a pond), a lit door with something in its cellar, and one good evening
// under its roof. His finale is the Lighthouse, a landmark raised by hand. His letters are written
// to the town, not to a pair, so a valley of one founder reads them as they stand; where a step has
// a part for each lane, it names the lane.

export const captain: StoryArc = {
  id: 'captain',
  character: {
    given: 'Wendell',
    family: 'Rook',
    species: 'otter',
    traits: ['early-bird', 'generous', 'practical'],
    stage: 'elder',
    bio: 'A river captain, retired after thirty-one years of cargo, fog and other people being late to the quay. He still wakes with the tide, which is awkward in a house that does not float.',
  },
  arrival: { count: { what: 'rank', atLeast: 2 } },
  hello: [
    'To {town}, from the bank,',
    'Wendell Rook, river captain, retired. Thirty-one years on the water with a cargo of whatever would float, and now I have a house that stays where it is put. I am told one gets used to it. I have been told so for a week.',
    'I chose {town} because the river runs through it and nobody was using the view. It is a fine stretch of water. At present you seem to look at it mostly to check that it is still there.',
    'I shall write again when I have found my land legs. They were in a trunk somewhere.',
    'Yours on dry ground,',
    'W. Rook, Captain (retired)',
  ].join('\n'),
  steps: [
    {
      letter: [
        'To {town}, from a bench I had to bring myself,',
        'A captain ashore does one thing every evening: he walks down to the water to see that it is behaving. I have done so each night this week, through a patch of nettles, and stood there like a mooring post with opinions.',
        'A river wants a front. A long walk right along the bank, a couple of benches for those of us whose knees have retired too, and a couple of lanterns so the evening lasts. The Pattern Book calls it a Promenade by the Water, which is a grand name for a plain truth: folk will walk beside a river every night of their lives, if you let them.',
        'I would take it kindly. So would the nettles, I expect. They have seen enough of me.',
        'W. Rook',
      ].join('\n'),
      goal: { count: { what: 'pattern', ref: 'promenade-by-the-water', atLeast: 1 } },
      reward: { coins: 20, mood: 10 },
      hint: 'A Promenade by the Water from the Pattern Book: a long walk right beside the river, with places to sit and lights to see by.',
    },
    {
      letter: [
        'To {town}, from the new promenade,',
        'Now that is a waterfront. I walked it end to end four times last night and nodded at everyone, as is the custom on a quay.',
        'One thing troubles me. A boatman coming down this river would find a handsome bank and nowhere to tie up, which in my trade is called an insult. The promenade taught your builders the mooring post, so the remedy is to hand. Two of them in the water would do: one for a boat, and one so that the first does not look lonely.',
        'Nobody may ever moor there. That is not the point of a mooring post. The point is that somebody could.',
        'W. Rook',
      ].join('\n'),
      goal: { count: { what: 'decor', ref: 'mooring-post', atLeast: 2 } },
      reward: { mood: 10, bond: 1 },
      hint: 'Two mooring posts set in the water. Discovering the Promenade by the Water unlocks them.',
    },
    {
      letter: [
        'To {town}, from the foot of the second post,',
        'Two posts, plumb and true. I tied my hat to one for an hour, for the practice.',
        'Here is a thing every river town learns. Folk who come by water, or by road for that matter, want a bed and a hot supper within sight of where they stopped. A Town may build an inn. Build yours within six tiles of the river, close enough that a guest can hear the water from the pillow, and mind that it is the river: a pond is a puddle with ambitions, and no captain ever came ashore at one.',
        'Guests will walk up the valley road of an afternoon, take a room, join your evening and leave their coins behind them. The better the evening, the more of them come. I can think of no fairer trade.',
        'W. Rook',
      ].join('\n'),
      goal: { code: 'innByRiver', params: [['within', 6]] },
      reward: { coins: 30, mood: 10 },
      hint: 'An inn built within six tiles of the river. A pond does not count.',
    },
    {
      letter: [
        'To {town}, from the front step of the inn,',
        'It has a sign, a door and a smell of new timber. What it lacks is a welcome, and on a river a welcome is two things.',
        'The first is light. A boat finds its berth by the lamps on the bank, and so does a guest who has walked the round and forgotten which street he is staying in. From the Hearth: three lanterns within four tiles of the inn.',
        'The second is something in the cellar. An inn pours what it is given, as the tavern does, and a new cellar is an empty one. From the Ledger: cider in the stock of the inn, ready to pour. The porters carry it over once the stores have some to spare.',
        'A lit door and a full jug. Harbors have been founded on less.',
        'W. Rook',
      ].join('\n'),
      goal: {
        all: [
          {
            code: 'decorBy',
            ref: 'lantern:inn',
            params: [
              ['within', 4],
              ['atLeast', 3],
            ],
          },
          { code: 'innPours' },
        ],
      },
      reward: { coins: 20, bond: 1 },
      hint: 'The Hearth: three lanterns within four tiles of an inn. The Ledger: a Treat in the stock of the inn, ready to pour.',
      parts: [
        {
          lane: 'hearth',
          text: 'three lanterns within four tiles of an inn',
          goal: {
            code: 'decorBy',
            ref: 'lantern:inn',
            params: [
              ['within', 4],
              ['atLeast', 3],
            ],
          },
        },
        {
          lane: 'ledger',
          text: 'a Treat in the stock of the inn, ready to pour',
          goal: { code: 'innPours' },
        },
      ],
    },
    {
      letter: [
        'To {town}, from the corner table,',
        'The lamps are lit and the jug is full. I have taken the table by the window, the one that sees the water, and I intend to be difficult to move.',
        'One last thing, and then I will stop giving orders, a habit I was meant to leave on the boat. An inn is only timber until it has had an evening: six folk under its roof in one night, your own or guests, it makes no difference which, with the noise that six folk make. Keep the walk there pleasant and the cider coming, and the evening will see to itself.',
        'I will know it when I hear it. I shall be the one pretending to read.',
        'W. Rook',
      ].join('\n'),
      goal: {
        code: 'innEvening',
        params: [
          ['folk', 6],
          ['within', 6],
        ],
      },
      reward: { mood: 15, bond: 1 },
      hint: 'Six folk, residents or guests, stopping at the inn by the river in one evening.',
    },
  ],
  finale: {
    letter: [
      'To {town}, from the corner table, late,',
      'Last night the inn was full. Somebody sang. Somebody else asked him not to. A guest from down the valley told me a story about a pike that I have been telling, better, for twenty years, and I let him finish. That is what a good evening does to a man.',
      'I came here to sit beside a river and miss it. Instead there is a promenade to walk, posts to tie up at, a lit door and a room full of strangers who will go home and say they were well looked after in {town}. I find I miss the water less now that it has this much company.',
      'So here is my chart, the last I shall draw: a Lighthouse. A river hardly needs one, which is exactly why you should have it. Set it at the edge of the water and let it say what every light on every bank has ever said: here is a town, and it is expecting you.',
      'I am staying. A captain goes down with his ship, and mine appears to be this table.',
      'Your obedient servant on dry land,',
      'Wendell Rook, Captain (retired, more or less)',
    ].join('\n'),
    unlock: ['lighthouse'],
    renown: 3,
    coins: 60,
    bond: 1,
    mood: 20,
  },
};
