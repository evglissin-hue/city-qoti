// The loaf that walks (riddles.ts): out of the store and onto somebody's step, every other night.
import type { RiddleDef } from './riddleTypes';

export const theLoafThatWalks: RiddleDef = {
  id: 'the-loaf-that-walks',
  title: 'The loaf that walks',
  question: [
    'There is a loaf missing from {spot} this morning, and a loaf on a step on {theirStreet} that nobody put there. It is the same loaf.',
    'Every other night a loaf walks out of {spot} and goes to live on {theirStreet}. It is always the same step. It is never the same loaf.',
  ],
  about: 'the bread',
  thing: 'the loaf',
  thanks: 'the bread',
  stopped:
    'The loaf has stopped walking. Nobody found out who was walking it. There is a small plate on the step on {theirStreet} now, in case it starts again.',
  spot: 'the storehouse',
  deed: 'loaf',
  needs: ['bread'],
  nights: [0, 2, 4],
  at: [3, 20],
  stay: 30,
  numbers: ['steps', 'hour', 'roll', 'unrolled', 'visitors', 'arrived', 'cups'],
  sights: [
    'toward',
    'thread',
    'yawn',
    'unhurried',
    'window',
    'trait',
    'stick',
    'puddle',
    'quiet',
    'called',
    'toy',
  ],
  reasons: [
    {
      id: 'isnt-it-funny',
      who: { traits: ['generous', 'cheerful', 'homebody', 'practical', 'shy'], older: 4 },
      other: { neighbor: 14, poorest: true },
      page: [
        '"You will not tell {other}," says {who}. It is not quite a question.',
        "{Other} would not take a loaf, if you asked. {Other} has said so, to everybody: we are managing, thank you, and how are you. {Who} knows how {other} is managing. {Who} can see {other}'s kitchen from the gate, and what is on the table in it, and what is not.",
        '"So I thought, what does nobody ever mind," says {who}. "Nobody minds a mistake. So every other night a loaf gets delivered to the wrong house. And {other} asks about, and nobody knows whose it was, and it would only go stale, and {other} does not hold with waste."',
        'You say that you think {other} must know by now.',
        '"Of course {other} knows," says {who}. "Every morning {other} says to me over the wall, isn\'t it funny about the bread. And I say, very funny. And that is how we say good morning."',
      ],
      told: 'The loaves were from {who}, and {other} says that {other} knew it all along, and that it was very funny. There is a crate by {spot} now with a cloth over it. You leave a loaf in it, or you take one out. Nobody looks.',
      kept: '{Other} still says that it is funny about the bread, and {who} still says that it is. You have never said anything, and so it is still funny.',
    },
    {
      id: 'the-geese',
      who: { traits: ['grumpy', 'sporty', 'cheerful', 'practical', 'thrifty', 'curious'] },
      other: { friend: 1 },
      page: [
        '"I lost," says {who}. "I do not want to talk about it."',
        'It was the geese. {Who} said, in front of {other}, that the geese would never get over the river before the cart got to the bridge. The geese did. They did not even hurry. They walked the last bit.',
        '"A loaf, I said," says {who}. "And {other} said, one loaf? And I said, a loaf every other night, for a season. That is how sure I was about the geese."',
        'You ask why {who} did not just pay up, all at once, and get it over with.',
        '"Because then {other} would say something," says {who}. "This way {other} finds one on the step in the morning, and picks it up, and looks up the lane, and I am behind the curtain, and neither of us has said a word about it. Not once. {Other} is enjoying it a great deal more than I am."',
        'You ask how long is left. {Who} says until the geese go home again. And then, after a moment: "I have a bet on that as well."',
      ],
      told: 'It was a bet about geese, and {who} lost it, and {other} would like it known that {other} has never once mentioned it. There is a crate by {spot} now, with a cloth on it and a small goose painted on the side. {Who} says that {other} painted the goose. {Other} says that it was like that when they found it.',
      kept: "Every other night a loaf crosses {town} to {other}'s step, and nobody is to know why. You know why. The geese know why.",
    },
    {
      id: 'thumbprint',
      who: { works: ['baker'] },
      other: { neighbor: 40 },
      page: [
        '"That one had my thumb in it," says {who}.',
        "Not the whole thumb, {who} would like to make clear. The mark of one. In every batch there is a loaf that gets picked up too soon, to see if it is done, because it is four in the morning and {who} is not at {who}'s best. You cannot sell a loaf with a thumbprint in it. You cannot throw it away either. It is bread.",
        '"So I took it to {other}," says {who}. "Because {other} said something about my crust once. In front of people. I thought, right. {Other} can have the one with the thumb."',
        'And then {other} ate it, and said nothing, and {who} did it again two nights later, and then it was a thing that happened.',
        '"I keep meaning to stop," says {who}. "But if I stopped now, {other} would think that something had happened to me."',
        'You happen to know what {other} thinks of the bread. {Other} thinks that it is the best in the valley. {Other} has said so, to several people, and has asked them all not to tell the baker.',
      ],
      told: "The loaf with the thumbprint in it was {who}'s, and it was always the best one. Everybody asks for it now. {Who} has had to start making them on purpose, and says that it is not the same. There is a crate by {spot} for the ones that come out too well.",
      kept: "Every other night {who} puts a thumb in a loaf and leaves it on {other}'s step. {Other} says that the baker must have a heavy hand. Nobody else knows how carefully it is done.",
    },
  ],
  told: {
    piece: 'crates',
    says: [
      'A loaf walked out of here every other night. It was {who} doing the walking.',
      '{Who} took a loaf from here in the dark, and carried it a long way, to the right door.',
    ],
  },
};
