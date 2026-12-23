// What the town leaves at a place (docs/spec/23-two-at-the-table.md, 2): a raid turned round, a captive
// taken, a picnic, a tea party, a good festival, the first of a wild thing anybody saw, the river's
// highest mark. How they are written is in `memoriesOfFolk.ts`.
import type { MemoryKindDef } from './keepsakeTypes';

/** The gang looked at a lit place full of folk and went home. {who} {other} of the {n} who sat there */
export const raidTurned: MemoryKindDef = {
  kind: 'raid-turned',
  weight: 7,
  keepsake: 'horseshoe',
  leaves: 'a horseshoe, nailed up with its ends up',
  says: [
    'The night the bandits came, in {when}, {n} people sat here with the lamp lit and would not get up. The gang looked at them for a while and went home.',
    'In {when} the gang came as far as this. {who} said good evening. It is thought to have been the tone.',
    '{who} and {other} were here the night of the raid, in {when}, with {n} of them round the one lamp. Nobody ran. Nobody has stopped talking about it, either.',
  ],
  tells: {
    gruff: 'I was cold, and I was comfortable, and I was not getting up for anybody.',
    warm: 'We held hands under the table, all of us. It was a very odd evening.',
    quiet: 'I kept on knitting. I still have it. It is forty stitches too wide.',
  },
  mine: {
    gruff: 'I would have run, but I had only just sat down.',
    warm: 'Somebody started humming, and then we all were, and then they had gone.',
    quiet: 'I kept my eyes on the lamp. That was all I did.',
  },
};

/** The Watch turned the gang here. {who} of the Watch */
export const gangStopped: MemoryKindDef = {
  kind: 'gang-stopped',
  weight: 6,
  keepsake: 'horseshoe',
  leaves: 'a horseshoe, nailed up with its ends up',
  says: [
    '{who} of the Watch turned the gang round on this spot, in {when}, with a lantern and a very loud voice.',
    'This is as far as the bandits got in {when}. {who} of the Watch was standing here, and went on standing here.',
    'In {when} a whole gang came up to this spot and thought again. {who} of the Watch would like it known that there was only the one lantern.',
  ],
  tells: {
    gruff: 'I watched from behind the curtain. I would have gone out, but there was a button off my coat.',
    warm: 'I brought tea out, after. My hands shook so much that I brought half of it.',
    quiet: 'You could hear their boots stop.',
  },
  mine: {
    gruff: 'It was that or walk all the way back for help.',
    warm: 'I have been told all my life that I am in the way. Well.',
    quiet: 'I did not feel brave. I felt like a post.',
  },
};

/** One of the gang was caught here. {who} and {other} of the Watch */
export const captiveTaken: MemoryKindDef = {
  kind: 'captive-taken',
  weight: 5,
  rest: 6,
  keepsake: 'rope',
  leaves: 'an end of rope, with a very good knot in it',
  says: [
    '{who} and {other} of the Watch caught one of the gang here, in {when}. The bandit asked what there was for supper. There was soup.',
    'One of the gang was taken on this spot in {when}. {who} had the arms and {other} had the legs, and nobody had brought any rope.',
    'In {when} a bandit ran as far as here and no farther. {who} said boo. {other} had been going to say something better.',
  ],
  tells: {
    gruff: 'Smaller than I expected.',
    warm: 'Somebody brought out a chair for the poor thing. It was quite a nice chair.',
    quiet: 'Those boots were worse than mine. I have thought about that.',
  },
  mine: {
    gruff: 'I tripped, is how it was done. You can leave that out.',
    warm: 'It was so cold that we all three had the one blanket until morning.',
    quiet: 'I said sorry. I do not know why.',
  },
};

/** A picnic that people came to. {n} came */
export const picnic: MemoryKindDef = {
  kind: 'picnic',
  weight: 3,
  rest: 9,
  keepsake: 'cork',
  leaves: 'a cork, on a string',
  says: [
    'A picnic, {when}: {n} people, one blanket, and a pie that is still spoken of.',
    '{n} people had their dinner on the grass here, in {when}. It did not rain. Nobody said so until they were home.',
    'In {when} {n} of them ate out of doors here, and agreed that it tasted better, and that somebody else should carry it next time.',
  ],
  tells: {
    gruff: 'Wasps.',
    warm: 'Somebody had brought a whole cheese, as a surprise. So had somebody else.',
    quiet: 'I fell asleep in the middle of it. That was the best part.',
  },
};

/** A tea party that people came to. {n} came */
export const teaParty: MemoryKindDef = {
  kind: 'tea',
  weight: 3,
  rest: 9,
  keepsake: 'spoon',
  leaves: 'a teaspoon nobody has claimed',
  says: [
    '{n} people took tea here in {when}, out of whatever there was. One of the cups was a jug.',
    'There was a tea party on this spot in {when}, and {n} came. The cake was cut by somebody who had never done it before.',
    'In {when} {n} of them had tea here with the good cloth out, and sat up straight for nearly a quarter of an hour.',
  ],
  tells: {
    gruff: 'I do not hold with cake that small.',
    warm: 'One of the cups has a chip in it now. I would not mend it for anything.',
    quiet: 'Nobody asked me a single question. I had two slices.',
  },
};

/** The circus put up its ring on the green. {n} live in town */
export const circusCame: MemoryKindDef = {
  kind: 'circus',
  weight: 5,
  keepsake: 'ribbon',
  leaves: 'a ribbon, off a pony',
  says: [
    'The circus put up its ring here for one evening in {when}. {n} people laughed at the same thing at the same time.',
    'In {when} there was a circus on this spot, with a pony that could count. It counted {n} of us, and it was right.',
  ],
  tells: {
    gruff: 'I have seen better. I have not seen it lately.',
    warm: 'Somebody stood on somebody, and somebody stood on them. I have been trying to describe it ever since.',
    quiet: 'The grass was yellow in a ring for a month. I used to walk round it.',
  },
};

/** Four stars or more at a festival. {thing} the festival, {n} came */
export const goodFestival: MemoryKindDef = {
  kind: 'festival',
  weight: 5,
  keepsake: 'star',
  leaves: 'a paper star, left over',
  says: [
    'They held the {thing} here in {when}, and it was one of the good ones. {n} people came, and most of them remember it.',
    '{thing}, {when}: {n} people danced here, and at least one table.',
    'In {when} the {thing} was held here, and the judges, who are hard to please, were pleased. {n} people came and stayed for the washing up.',
  ],
  tells: {
    gruff: 'Too loud, and it went on too long. I was there until the end.',
    warm: 'I danced with four people I had never spoken to, and one I had stopped speaking to.',
    quiet: 'I put the lamps out, after. It was very still. I liked that best.',
  },
};

/** The first of a wild thing anybody saw. {who} saw {thing} ("kingfisher") */
export const firstSighting: MemoryKindDef = {
  kind: 'first-sighting',
  weight: 4,
  rest: 6,
  keepsake: 'feather',
  leaves: 'a feather in a crack, to mark the place',
  says: [
    "The valley's first {thing} was seen from here, in {when}, by {who}, who had been told there were none.",
    "{who} sat very still here in {when}, and so did the valley's first {thing}. One of the two has told everybody since.",
    "In {when} {who} stood up here and pointed, and that was the last of the valley's first {thing} until everybody had gone in.",
  ],
  tells: {
    gruff: 'I was looking the other way. I have been looking this way ever since.',
    warm: 'We all came down the next night, twelve of us, keeping very quiet. Nothing at all.',
    quiet: 'It has been back. I know when. I would rather not say.',
  },
  mine: {
    gruff: 'Nobody believed me. It is in the Field Guide now, so there it is.',
    warm: 'I held my breath so long that I had to be sat down.',
    quiet: 'It saw me first.',
  },
};

/** How high the river came. {who} drew the line */
export const highWater: MemoryKindDef = {
  kind: 'high-water',
  weight: 6,
  keepsake: 'chalk',
  leaves: 'a chalk line, with the date by it',
  says: [
    'The river came up to here in {when}. {who} drew the line while it was still wet.',
    'This is how high the water stood in {when}. {who} put the chalk mark there, and it has been moved twice by people who remember it higher.',
    'In {when} you could have rowed to this spot. {who} says that somebody did.',
  ],
  tells: {
    gruff: 'It was higher than that.',
    warm: "We carried all the chairs upstairs, and next door's as well, and had supper on the landing.",
    quiet: 'You could hear it all night. It sounded quite friendly.',
  },
};
