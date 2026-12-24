// The evening walk (docs/spec/23-two-at-the-table.md, 3): its hours and its pace, what there is to notice
// along the way, and every word of it. The sim's readers (systems/walk/sights) look at the state and fill
// these in; nothing about a sight is worded or weighed anywhere else, so the walk is tuned here.
//
// A sight is two sentences: what somebody walking by would say of it, under `TABLE.most` characters once
// its names are in, since in the morning it lies on the card as it was said; and what would put it right,
// under `TABLE.mostCloses`. What is said is so: it is read from the town as you come to it. A third set is
// what whoever it was about says when it has been put right.
//
// Placeholders are filled by the reader that owns the words (`{street}`, `{n}`); a capital asks for one
// (`{N}`). `test/walk/words.test.ts` fills every one.

import type { MemoryKindDef } from './keepsakeTypes';

/** How the walk goes. Whole numbers. */
export const WALK = {
  /** A way may be laid from this hour, and set off on from the next. */
  layHour: 16,
  fromHour: 17,
  /** The last moment to set off, and the last to sit down: a way too long for what is left is joined part way along. */
  lastOff: [20, 30],
  lastSit: [21, 20],
  /** Whoever is still sitting gets up at this hour. */
  homeHour: 21,
  /** Points a way may be laid by, and the longest it may be, in tiles. */
  points: 8,
  tiles: 110,
  /** Ticks to a tile: a stroll, and a little slower than folk with somewhere to be. */
  pace: 6,
  /** Turns of the relay to a tick while a walk is out: an evening walked is longer than an evening sat out. */
  turnsPerTick: 3,
  /** Ticks at the first step while the other of you may still find a coat, and with nobody to wait for. */
  coats: 30,
  coatsAlone: 8,
  /** How near a click has to be to somewhere one can stand, in tiles. */
  snap: 4,
  /** What a step over open ground costs against one on a road or a path: the way keeps to those where it can. */
  overGround: 6,
  /** How far from the last point a seat may be for the way to end on it, in tiles. */
  seatReach: 3,
  /** A place is gone by when it lies this near the way, in tiles. */
  passes: 3,

  // --- What there is to notice ---
  /** How far off the way a thing may be, in tiles, and from how many steps away it can be noticed. */
  reach: 5,
  notice: 7,
  /** Steps it must lie before you on the way up to it: what is only seen over a shoulder is nobody's to notice. */
  seen: 2,
  /** Sights each of you may notice of an evening, and whoever comes along. */
  each: 3,
  /** Sights along a way at the most, the fewest steps between two, and the most of one kind. */
  sights: 9,
  apart: 5,
  ofAKind: 2,
  /** Every so many ticks what lies more than `ahead` steps on is looked at again. */
  refresh: 40,
  ahead: 9,
  /** Whoever comes along notices what was passed by this many steps ago. */
  passed: 3,

  /** Ticks a seat may be gone before it is taken to have gone home. */
  dropped: 60,
  /** Mornings a sight waits to be put right before it is let go. */
  days: 3,
  /** What a noticed thing weighs on the card. */
  weight: 88,

  // --- What the readers look for ---
  /** Steps of the way with no light on them, one after another, and folk an evening who walk them. */
  darkTiles: 4,
  darkFolk: 2,
  /** Steps of the way with nothing kind by them, and the charm under which a tile counts as bare. */
  bareTiles: 6,
  bareCharm: 14,
  barePieces: 2,
  /** Evenings a place has stood empty. */
  emptyEvenings: 2,
  /** How much a place's draw must rise for it to have been seen to, or how many kind things be put by it. */
  drawUp: 8,
  quietPieces: 2,
  /** Trodden tiles that make a shortcut. */
  shortcutTiles: 4,
  /** Days in town before somebody with no friend is somebody alone. */
  aloneDays: 3,
  /** How near the water a view is, and how far the nearest seat must be. */
  viewWater: 3,
  viewSeat: 7,
  /** How near a thing a piece must stand to have been put there for it. */
  by: 3,
} as const;

/** The kinds of sight there are, in alphabetical order. */
export const SIGHT_KINDS = [
  'alone',
  'bare',
  'cold',
  'dark',
  'empty',
  'idle',
  'loud',
  'quiet',
  'shortcut',
  'shut',
  'stood',
  'view',
] as const;
export type SightKind = (typeof SIGHT_KINDS)[number];

export interface SightWords {
  /** What somebody walking by would say of it. */
  text: readonly string[];
  /** What would put it right. */
  closes: readonly string[];
  /** What whoever it was about says when it has been. */
  right: readonly string[];
}

export interface SightDef {
  id: SightKind;
  lane: 'hearth' | 'ledger';
  /** How much it says, 0 to 100, before what the reader counted is added. */
  weight: number;
  /** What there is once it is put right, as the edition has it: "Ada saw to {mended}". */
  mended: string;
  words: SightWords;
  /** The same sight for other causes, by the reader's word for them (a building idle for want of a road, a field). */
  other?: ReadonlyMap<string, Pick<SightWords, 'text' | 'closes'>>;
}

// prettier-ignore
export const sights: readonly SightDef[] = [
  {
    id: 'alone', lane: 'hearth', weight: 62,
    mended: 'company for somebody who had none',
    // {name} of whoever it is, {n} days in town.
    words: {
      text: [
        '{name} nods to everybody and talks to nobody. It is not for want of things to say.',
        '{N} days in town, and {name} has yet to be asked in anywhere.',
        "There is one light on at {name}'s, and one cup on the sill.",
        "{name} knows everybody's name here, and has nobody to say it to.",
      ],
      closes: [
        'A seat by the door, where somebody passing might stop.',
        'Somewhere to sit close by. Folk who sit side by side get talking.',
      ],
      right: [
        'Somebody asked me how I take my tea. I had to think.',
        'I had company on the step last night. We ran out of weather and went on to other things.',
        'I have been invited to supper. I have been practicing sitting down.',
      ],
    },
  },
  {
    id: 'bare', lane: 'hearth', weight: 44,
    mended: 'something to look at where there was nothing',
    // {street} by name, {n} people a day.
    words: {
      text: [
        'There is nothing to look at here but the road, and the road knows it.',
        '{street} is as plain as a plate along here.',
        'You start walking faster on this stretch. Everybody does.',
        '{N} people a day come this way, and all of them look at their feet.',
      ],
      closes: [
        'Something in flower on either side, or a tree to walk under.',
        'A pot, a flower bed, a tree: two of anything would do it.',
      ],
      right: [
        'I walked slower than I meant to this morning, and was late, and did not mind.',
        'Somebody has put flowers out along our stretch. I have started going the long way to everything.',
        'I stopped to look at something on the way home. There has never been anything to stop for.',
      ],
    },
  },
  {
    id: 'cold', lane: 'ledger', weight: 82,
    mended: 'a fire in a cold house',
    // {family} by name.
    words: {
      text: [
        'No smoke from the {family} chimney, and it is no night for that.',
        'The {family}s have gone to bed at seven with their coats on.',
        'That is frost on the {family} window, and it is on the inside.',
      ],
      closes: [
        'Firewood in the stores, and some put by for the week after.',
        'Somebody cutting wood, or a neighbor in the County who will sell some.',
      ],
      right: [
        'The kettle was warm when I came down. I stood by it longer than I needed to.',
        'We had a fire last night, and nobody went to bed until it had finished.',
        'You can see out of our window again. It turns out there is a street there.',
      ],
    },
  },
  {
    id: 'dark', lane: 'hearth', weight: 58,
    mended: 'a light on a dark stretch',
    // {street} by name, {n} people an evening.
    words: {
      text: [
        'It is black as a boot along here. {N} people an evening do it by feel.',
        'You could lose a cow on this stretch of {street} and not find it till morning.',
        'Somebody went by just now with one hand on the wall. There is no light here at all.',
        'Mind the step. Nobody can see it, and {n} people an evening have met it.',
        'This is where {street} pulls its hat down. {N} of an evening, and no lamp.',
      ],
      closes: [
        'A lantern on this stretch, and a candle to go in it.',
        'One lantern, about here, where the wall runs out.',
      ],
      right: [
        'I walked home last night and saw my own feet the whole way. They have aged.',
        'There is a lamp on our stretch now. I have stopped counting the steps.',
        'You can see who you are saying good evening to now. It has changed who I say it to.',
      ],
    },
  },
  {
    id: 'empty', lane: 'ledger', weight: 40,
    mended: 'somebody home in an empty house',
    // {street} by name.
    words: {
      text: [
        'There is a house here with its curtains drawn, and nobody behind them.',
        'A whole house on {street}, and the only one at home is a draft.',
        'Nobody has come to live in this one yet. The doorstep looks new, and a bit hurt.',
      ],
      closes: [
        'Work for somebody to come to, and an evening worth coming for.',
        'Folk move where there is a job going and somewhere to sit after it.',
      ],
      right: [
        'The house was cold when we came in. By supper it was ours.',
        'We have found out which stair creaks. All of them.',
        'Somebody had swept the step before we came. We never found out who.',
      ],
    },
  },
  {
    id: 'idle', lane: 'ledger', weight: 66,
    mended: 'work going on again where it had stopped',
    // {shop} by name; {good} and {store} where the cause has them.
    words: {
      text: [
        'There is nobody at {shop}. The door stands open and the bench is dusty.',
        'There is one thing working at {shop} tonight, and it is the clock.',
      ],
      closes: [
        'Hands to work it: more homes, or fewer jobs going begging elsewhere.',
      ],
      right: [
        'We were busy today. I had forgotten what it does to an afternoon.',
        'I went home tired. It was the good sort.',
        'There is sawdust in my tea again, so all is well.',
      ],
    },
    other: new Map([
      ['road', {
        text: [
          '{shop} stands in the grass with no way to the door. The cart gave up at the gate.',
          'They wade in to work at {shop}. You can see where.',
        ],
        closes: ['A path to its door, joined to the street.'],
      }],
      ['fields', {
        text: [
          '{shop} has a barn, a rake, and no field.',
          'They are leaning on the gate at {shop}. There is nothing on the other side of it.',
        ],
        closes: ['Farmland zoned close by, for them to work.'],
      }],
      ['full', {
        text: [
          '{shop} is full to the rafters with {good}, and has had to stop.',
          'They have {good} on the stairs at {shop}, and an eye on the bath.',
        ],
        closes: ["A {store} within a porter's walk of it."],
      }],
      ['input', {
        text: [
          '{shop} is waiting on {good}, and has swept the floor twice.',
          'They have run out of {good} at {shop}, and very nearly out of conversation.',
        ],
        closes: ['Somebody in town to make some, or the carrier told to buy it in.'],
      }],
    ]),
  },
  {
    id: 'loud', lane: 'ledger', weight: 54,
    mended: 'a quiet supper where there was none',
    // {shop} that makes the noise, the {family} that lives by it, {n} lengths of hedge that would do.
    words: {
      text: [
        'That is {shop}, still at it. The {family}s are having supper through the wall.',
        'The cups on the {family} dresser are humming along with {shop}.',
        'You can hear {shop} from the {family} supper table. So can the {family}s.',
      ],
      closes: [
        '{N} lengths of hedge right by the door. It drinks the noise.',
        'Hedge right by the door, on whichever side will have it.',
        'A length of hedge at each elbow of the doorstep, and they could hear themselves chew.',
      ],
      right: [
        'We heard the clock tick at supper. None of us knew we had one.',
        'It was so quiet last night that we had to talk to each other. It went well.',
        'I slept through. I woke up once to see if I had.',
      ],
    },
  },
  {
    id: 'quiet', lane: 'hearth', weight: 50,
    mended: 'a reason to sit where nobody sat',
    // {place} by name.
    words: {
      text: [
        'Nobody has sat at {place} in days. The moss is winning.',
        '{Place}: a seat, a bit of sky, and not a soul.',
        'Somebody made {place}, and then everybody forgot about it, the bench included.',
      ],
      closes: [
        'A lantern by it and something in flower, and folk would give it a try.',
        'Something more to sit there for: a light, a bit of color, a tree at its back.',
      ],
      right: [
        'I sat down there last night. I had walked past it for a season, like a fool.',
        'We tried the seat nobody sits on. It is taken now. By us.',
        'There were three of us there last evening, and one of us had brought cake.',
      ],
    },
  },
  {
    id: 'shortcut', lane: 'ledger', weight: 46,
    mended: 'a path where folk were walking anyway',
    // {n} steps of it.
    words: {
      text: [
        'Folk have walked a line across the grass here. It is a better road than the road.',
        'Everybody cuts the corner here. The grass has stopped arguing.',
        'The town has made its own path, and is waiting for the Town Hall to notice.',
      ],
      closes: [
        'A footpath laid where they walk.',
        'Some gravel under it, and it would be a path in the morning.',
      ],
      right: [
        'The mud is off my boots, and my own hallway has let me back in.',
        'They have put a path where we walk. It is almost as if somebody had asked.',
        'I went the short way with my good shoes on, just because I could.',
      ],
    },
  },
  {
    id: 'shut', lane: 'ledger', weight: 60,
    mended: 'something to buy off a bare shelf',
    // {shop} by name, {n} people who pass its door of an evening.
    words: {
      text: [
        '{shop} has nothing left on the shelf, and the evening has hardly begun.',
        '{N} people go by {shop} of an evening, and there is nothing in it to go in for.',
        'The light is on in {shop}, and the shelf is bare enough to dance on.',
      ],
      closes: [
        'Something good to eat made in town, or the carrier told to bring some in.',
        'Buns, cider, honey: anything a person might stop for on the way.',
      ],
      right: [
        'There was something in the window last night, so I went in. It is gone now, and so is my penny.',
        'We sold out by seven, which is not the same as having nothing.',
        'I bought two, one for the walk home. Neither of them got there.',
      ],
    },
  },
  {
    id: 'stood', lane: 'hearth', weight: 70,
    mended: 'a seat for two who were standing',
    // {name} and {other} who are standing there, {place} by name.
    words: {
      text: [
        '{name} and {other} are standing up at {place}, and have been a while.',
        '{name} and {other} have been talking on four sore feet. There is no seat left.',
        'There is nowhere left to sit at {place}, so {name} is leaning on {other}.',
      ],
      closes: [
        'Another bench there, close to the one it has.',
        'One more seat, where they are standing.',
      ],
      right: [
        'We sat down. We had not planned to say so much.',
        'There is a seat there now. We tried both ends of it and could not decide.',
        'I have found out that my feet were in a bad mood, and not me.',
      ],
    },
  },
  {
    id: 'view', lane: 'hearth', weight: 48,
    mended: 'somewhere to look at the water from',
    // {water}: the river, the lake, the pond.
    words: {
      text: [
        'This is the best of the {water}, and there is nowhere to look at it from.',
        'Stop here a moment. You can see clear across, standing on one leg.',
        'Somebody ought to put a seat here before somebody puts a shed.',
      ],
      closes: [
        'A bench here, turned to the water.',
        'Somewhere to sit, with its back to the town.',
      ],
      right: [
        'I sat and watched the {water} go by. It did all the work.',
        'You can sit by the water now. I went to see it for a minute, and that was at six.',
        'We took our supper down there. So had everybody.',
      ],
    },
  },
];

export const sightById: ReadonlyMap<string, SightDef> = new Map(sights.map((s) => [s.id, s]));

/** The letter that brings the walk up, once, from whoever in town thinks best of you. */
export const walkLetter = {
  pair: 'You have built a good many streets now, and I do not believe you have ever stood in one. The light goes gold at five. Put a coat on, the pair of you, take a lantern each and come and see the place from where the rest of us do. Look at whatever wants looking at: three things each is plenty for one evening. In the morning that is your card, and very little else.\n{name}',
  solo: 'You have built a good many streets now, and I do not believe you have ever stood in one. The light goes gold at five. Put a coat on, take a lantern and come and see the place from where the rest of us do. You will not go alone: there is always one of us who wants the air, and likes to point at things. Look at whatever wants looking at: three things is plenty for one evening. In the morning that is your card, and very little else.\n{name}',
  /** Who signs it while nobody grown up lives here. */
  nobody: 'The clerk at the Town Hall',
} as const;

/** What the feed says of a walk, and of what became of what was noticed. */
export const walkWords = {
  /** Put right: {name} says {line}. */
  right: ['{name}: "{line}"'],
  /** The last of what was noticed was put right. */
  all: [
    'Everything you noticed has been put right. The next walk is a lap of honor.',
    'Nothing is left of what you saw on your walk but the walk. The next one, the street comes out for.',
  ],
  /** Let go after its three days. */
  letGo: ['What was left over from the walk has been let go. It will still be there on the next one.'],
} as const;

/**
 * What the evening edition says of a walk, put together by `view/walk.ts`: who went (`{who}` by name, `{friend}`
 * for company), where (down `{from}`, a street, as far as `{end}`, where they sat down), and what they saw.
 */
export const walkPage = {
  two: '{who} went out with a lantern each',
  friend: '{who} went out with a lantern, {friend} for company',
  one: '{who} went out with a lantern',
  way: {
    both: ', down {from} as far as {end}',
    from: ', down {from} and home again',
    end: ', as far as {end}',
  },
  saw: ', and noticed {n}.',
  nothing: ', and could find nothing to put right. The street takes it as a compliment.',
  /** The lap of honor, and what has been put right since the walk before: whoever did it, then what. */
  lap: 'The street came out for {who} tonight{way}: everything noticed last time has been put right.',
  first: '{who} saw to {what}',
  next: ', {who} to {what}',
  last: ', and {who} to {what}',
  town: 'the town',
  more: 'and {n} more besides',
  end: ', as noticed on the walk.',
} as const;

/** What a place remembers of a walk that ended at it with everything put right: a lap of honor's. */
export const walkMemory: MemoryKindDef = {
  kind: 'walk',
  weight: 6,
  keepsake: 'ribbon',
  leaves: "a ribbon off somebody's lantern",
  says: [
    'A lap of honor ended here in {when}. Everything that had wanted putting right had been, and people stood at their doors with a light to say so.',
    'In {when} a walk came to its end here with nothing left to notice, which hardly ever happens to anybody.',
    'They sat down here in {when}, after a lap of honor, and the street that had come out to wave them by was in no hurry to go in.',
  ],
  tells: {
    gruff: 'I held a light at my door for twenty minutes. Nobody has thanked my arm.',
    warm: 'We all came out to our doors with a light. It was like a birthday that belonged to the street.',
    quiet: 'They sat there a good while. Nobody went over. It did not want going over.',
  },
  mine: {
    gruff: 'All I ever did was mention it. The rest was them.',
    warm: 'I waved so hard that I put my own lantern out.',
    quiet: 'It had been put right for me, and not a word said about it. I noticed.',
  },
};
