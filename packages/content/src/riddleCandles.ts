// Every third night (riddles.ts): one candle fewer in the store, for three reasons that are not stealing.
import type { RiddleDef } from './riddleTypes';

export const everyThirdNight: RiddleDef = {
  id: 'every-third-night',
  title: 'Every third night',
  question: [
    '{Spot} is one candle short this morning. It has been counted twice, by two people, and both of them are sure.',
    'One candle goes from {spot} every third night. It has been counted so often now that people have started to count other things.',
  ],
  about: 'the candles',
  thing: 'the candle',
  thanks: 'the candles',
  stopped:
    'No more candles have gone from {spot}. Nobody ever found out where the others went. It has been noticed, all the same, that nobody in {town} has walked into anything.',
  spot: 'the storehouse',
  deed: 'candle',
  needs: ['candles'],
  nights: [0, 3],
  at: [3, 0],
  stay: 30,
  numbers: ['steps', 'hour', 'roll', 'unrolled', 'visitors', 'arrived', 'cups', 'unlit'],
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
      id: 'draught',
      who: { works: ['chandler'] },
      page: [
        '"It is not stealing," says {who}. "It is a return."',
        "{Who} makes the candles. You knew that. What you had not thought about is what it would be like to make a thing, and then to have to look at it, every evening, in other people's windows, burning a little to one side.",
        '"There is a draught in some of them," says {who}. "It is in the wick. You cannot see it. I can. I send them to {spot} with the rest, because they are expected, and then I lie there, and I know which ones they are. So every third night I go and get one back. Only the worst one."',
        'And then what, you ask.',
        '"I melt it down and make it again," says {who}. "Properly. And then there is a new worst one."',
        'You think about every candle you have ever lit in {town}, and how you had never once noticed. You say so.',
        '{Who} looks at you for a good while. "No," says {who}. "Nobody ever says."',
      ],
      told: "The candles were going back to {who}, who had made them, and did not think that they were good enough. The town was asked not to say that they are very good candles. It has said so all week, at {who}'s window, with the lights out, so as to show them properly.",
      kept: 'Every third night one candle goes back to {who} to be made again. You have started to notice which ones burn a little to one side. You have not said so.',
    },
    {
      id: 'not-afraid',
      who: { child: true },
      other: { ownChild: true },
      page: [
        '"It is for {other}," says {who}. "{Other} is not afraid of the dark."',
        '{Who} says this very firmly, the way you say something that you have agreed with somebody that you will both say.',
        '"{Other} is too big now to be afraid of the dark," says {who}. "We have talked about it. So there is no night light, because {other} does not need one. And there is a box by the bed, and every third night, when the last one has burned down, there is another candle in the box. And neither of us has ever mentioned it."',
        'You ask why {who} does not just buy one.',
        '{Who} looks at you as if you had suggested selling the bed. "Because {other} would see me buying it," says {who}.',
        'There is a light in that window now. You can see it from where you are standing. Nobody mentions it.',
      ],
      told: 'The candles were for {other}, who is not afraid of the dark. The town has taken this very seriously. There is a lantern up by {spot} now, lit until morning, and everybody has been told that it is for the porters.',
      kept: "Every third night a candle goes from {spot} to a box by {other}'s bed. {Other} is still not afraid of the dark. You have never mentioned it, and {who} has noticed that you have not.",
    },
    {
      id: 'the-quiet-room',
      indoors: true,
      who: { traits: ['bookish', 'curious', 'night-owl', 'shy'], crowd: 3 },
      page: [
        '"I was going to put it back," says {who}. "Not the same one. But one."',
        "There are {size} people in {who}'s house, and every one of them has something to say, and there is exactly one room in {town} where nobody does. It is {spot}, after midnight, between the flour and the furniture. {Who} sits on a sack there and reads. One candle lasts three nights, if you read quickly and do not stop to look at the pictures.",
        '"It is about a ship," says {who}. "They have been in the same storm since last week. I want to know what happens, and I cannot find out what happens at home, because at home somebody tells me what happened at work."',
        'As {who} says this somebody shouts from inside the house to know who is at the door, and somebody else shouts that it is nobody, and a third person begins to sing.',
        '"One more candle," says {who}. "Two at the most. They have just sighted land."',
      ],
      told: 'It was {who}, reading, in {spot}, because there is no quiet room at home. {Town} has put a lantern up by the door, and leaves the door on the latch, and has put a chair inside, and nobody goes in when the lamp is lit.',
      kept: "{Who} still reads in {spot} every third night. You have taken to leaving the door on the latch. The ship got home. It was the captain's fault.",
    },
  ],
  told: {
    piece: 'hanging-lantern',
    says: [
      'There was a candle missing from here every third night. It was {who}.',
      '{Who} came here for a candle, in the small hours, and had a reason.',
    ],
  },
};
