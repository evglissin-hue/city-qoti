// A light in the empty house (riddles.ts): in a home that nobody lives in, at two in the morning.
import type { RiddleDef } from './riddleTypes';

export const aLightInTheEmptyHouse: RiddleDef = {
  id: 'a-light-in-the-empty-house',
  title: 'A light in the empty house',
  question: [
    'There was a light in the empty house {where} last night. Nobody lives in the empty house.',
    'There is a light in the empty house {where} most nights, at two in the morning, and nobody lives there, and nobody will say that they have seen it.',
  ],
  about: 'the empty house',
  thing: 'the lamp',
  thanks: 'the lamp',
  stopped:
    'The house {where} is dark again of a night. Nobody found out who the light belonged to. It has been noticed that the front step has been swept.',
  spot: 'the empty house',
  deed: 'light',
  needs: ['empty-home'],
  nights: [0, 1, 3, 4],
  at: [2, 0],
  stay: 180,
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
      id: 'yellow',
      who: { apart: true },
      other: { partner: true },
      page: [
        '"It is not for anything," says {who}, and then, almost at once: "It is for {other}."',
        '{Other} has a room and {who} has a room, and they are in two different houses, and neither of them is big enough for two. There is one house in {town} that is, and nobody lives in it. So {who} goes there at two in the morning with a candle and a pot of paint, and does it one wall at a time.',
        '"{Other} wanted yellow," says {who}. "Quite a particular yellow. I have done it three times now. It has been three yellows."',
        'You ask whether {other} knows.',
        '"{Other} thinks that I have a cold," says {who}. "I have been yawning. It is nearly done. There is only one corner that I cannot get right. I sit in the corner and look at the rest of it."',
        'So you go and see. It is very yellow. There is one chair in the middle of the floor, turned to the window, and you can tell that somebody has sat in it for a long time, getting used to living there.',
      ],
      told: 'The light was {who}, painting the house for {other}, who had wanted yellow. The whole town has been round to look, and everybody brought a chair. There are nineteen chairs in there now, and they have had to take the door off to fit the last one. There is a lamp outside, so that {other} can find the right house in the dark.',
      kept: '{Who} is still painting. {Other} still thinks that {who} has a cold, and has started bringing round soup. It is a very good yellow. You have not said a word.',
    },
    {
      id: 'a-middle',
      who: { crowd: 4 },
      page: [
        '"I am not doing anything in there," says {who}. "That is what I am doing in there."',
        "There are {size} people in {who}'s house, and {who} is fond of every one of them, and says so, at some length. And there is one good room in it, and there is always somebody in the room, and somebody is always asking somebody to pass something.",
        '"So at two in the morning I go and stand in the empty house," says {who}. "In the big room. In the middle. It has a middle. Ours does not have a middle. Ours has a table."',
        'And then what, you ask.',
        '"And then I stand there," says {who}, "and nobody asks me to pass anything. And after an hour or so I start to miss them, and I go home."',
        '{Who} thinks about it.',
        '"Sometimes I say, could you pass the salt," says {who}. "Only to hear what it is like when nobody does."',
      ],
      told: 'The light was {who}, standing in the middle of the empty house, being asked for nothing. The town talked it over, and has made a rule about it. The house is for anybody who needs an hour in a room by themselves, and the lamp by the door is lit when there is somebody in it. It is booked solid until the end of the season.',
      kept: 'When there is a light in the empty house, it is {who}, standing in the middle of a room. You went past it once and heard somebody ask for the salt. You very nearly said something.',
    },
    {
      id: 'the-play',
      who: { traits: ['bookish', 'artistic', 'romantic', 'curious', 'shy', 'night-owl'] },
      page: [
        '"It is a play," says {who}. You had not expected that. Nor, by the look of it, had {who}.',
        'It is about a town. It is not this town. {Who} is very firm on that. "It has a well in it, but a lot of towns have a well," says {who}. "There is somebody who is always late. There is somebody who is very kind, and does not know it, and never stops talking. There is somebody with a wheelbarrow."',
        '{Who} writes it in the empty house because at home somebody always asks how it is going. "How is it going," says {who}, in the voice of everybody who has ever asked. "It was going. And then you asked."',
        'You are shown a page, held up a long way off and the wrong way round. It has your name in it. {Who} sees you see it.',
        '"That is a different one of you," says {who}.',
      ],
      told: 'The light was {who}, writing a play that is not about {town}. Everybody has asked which one is them. {Who} says that none of them is anybody, and that they are all very good. There is a lamp by the door of the empty house now, and when it is lit, nobody knocks, and nobody asks how it is going.',
      kept: '{Who} is still writing the play that is not about {town}. There is somebody in it who finds something out, and does not say. You think it is rather a good part.',
    },
  ],
  told: {
    piece: 'lamp-post',
    says: [
      "There was a light in this house when nobody lived in it. It was {who}'s.",
      '{Who} sat in here at two in the morning, and was not lonely, and would like that understood.',
    ],
  },
};
