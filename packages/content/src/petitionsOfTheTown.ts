// The petitions about trade and strangers (petitions.ts says how they are written).
import type { PetitionDef } from './petitionTypes';

export const bread: PetitionDef = {
  id: 'bread',
  title: "One price for bread, or the baker's own",
  about: 'the price of bread',
  needs: ['baker'],
  sides: [
    {
      custom: 'one-price',
      name: 'One price for bread',
      by: [{ trait: 'generous' }, { trait: 'thrifty' }, { stage: 'elder' }, { trait: 'grumpy' }],
      asks: {
        gruff:
          'A loaf is a loaf. It does not know what sort of week you have had, and I do not see why the baker should.',
        warm: 'I would like to send a child out with a coin and have a loaf come back. Not a loaf and a conversation about the harvest.',
        quiet: 'I count it out before I leave the house, so that I need not count it there.',
      },
      gives: 'Prices that stay put, in a fat week or a thin one.',
      costs: 'Nobody bakes extra for a hungry week when it pays the same as any other.',
      effects: [
        { key: 'prices', n: -35 },
        { key: 'mood', n: 1 },
        { key: 'making', n: -6 },
      ],
      seen: "The same number painted over every baker's door.",
      book: 'A loaf in {town} costs what a loaf costs. It is painted over the door, so that nobody has to ask and nobody has to be told.',
      won: 'Good. I will tell my purse. It worries.',
      lost: {
        gruff: 'I shall count my change, then. Out loud.',
        warm: 'Well. We shall eat more porridge, and think better of you by and by.',
        quiet: 'I will go early, before I have had time to worry about it.',
      },
      facts: [
        {
          reads: 'purses',
          says: [
            'One family in town has {rich} put by. Another has {poor}. They stand in the same line for bread.',
            'The {family} family have {rich} put by. Another family, who would rather not be named, have {poor}.',
            'The fullest purse in town has {rich} in it, and the thinnest has {poor}. The loaf is the same size.',
          ],
        },
        {
          reads: 'one-baker',
          says: [
            'There are {n} people in this town and one oven. You can see how an oven might get ideas.',
            'One baker feeds {n} people here. It is not that anybody distrusts them. It is that there is one of them.',
            'There is one baker in town, and {n} people. If you do not care for the price you may walk to the next valley.',
          ],
        },
        {
          reads: 'thin-purses',
          says: [
            'There are {n} families here who know what a loaf costs without looking.',
            '{N} families in town could not buy five loaves this morning if all five were on the shelf.',
            'In {n} houses today somebody will count the coins before going out. They will do it with the door shut.',
          ],
        },
        {
          reads: 'loaf-price',
          says: [
            'A loaf is {now} this morning. It is usually {usual}. It is the same loaf.',
            'Bread costs {now} today, where it generally costs {usual}. Nobody can tell you what the loaf has done.',
            'A loaf was {usual}. A loaf is {now}. If you want to hear about it, stand in any line.',
          ],
        },
        {
          reads: 'big-family',
          says: [
            'There are {n} people in the {family} house. A penny on the loaf is a thing they notice by the second slice.',
            'The {family} family sit down {n} at table. When bread goes up, somebody gets the crust.',
            '{N} people live at the {family} house, and all of them like the end piece. It matters to them what a loaf costs.',
          ],
        },
        {
          reads: 'loaves-eaten',
          says: [
            '{N} loaves went yesterday. There is nothing else this town agrees about {n} times a day.',
            'The town ate {n} loaves yesterday. That is {n} separate opinions of the baker.',
            'Yesterday the town got through {n} loaves, mostly without looking at them. It is a great thing not to have to look.',
          ],
        },
      ],
    },
    {
      custom: 'own-price',
      name: "The baker's own price",
      by: [{ works: 'baker' }],
      asks: {
        gruff: 'I get up at three. If grain is dear I would like the loaf to know about it.',
        warm: 'Let me put a penny on in a thin week and I will bake till the tins give out. Hold me to one price and I will bake what I bake, and go to bed.',
        quiet: 'I have never been any good at asking for more. I would like to be allowed to try.',
      },
      gives: 'Workshops that put their backs into it when a thing is wanted.',
      costs: 'Prices that wander, and thin purses that notice first.',
      effects: [
        { key: 'making', n: 8 },
        { key: 'prices', n: 25 },
        { key: 'mood', n: -1 },
      ],
      seen: "A slate by every baker's door, rubbed out and chalked again each morning.",
      book: 'The price of bread is chalked up fresh each morning, and read aloud to anybody who has forgotten their glasses. It is never the same, and neither is the bread.',
      won: 'I will not go mad. A penny. Perhaps a penny and a bun.',
      lost: {
        gruff: 'One price. Then it is one size, and I am choosing the size.',
        warm: 'As you like. I could not bake a worse loaf for it if I tried.',
        quiet: 'That is a relief, in a way. I had practiced what I would say, and it was not very good.',
      },
      facts: [
        {
          reads: 'by-purse',
          says: [
            '{N} families in town have more put by than {by}, who feeds them.',
            '{By} bakes for the whole town, and has {coins} put by. There are {n} families with more.',
            'If you are worried about what {by} would do with a free hand, {by} has {coins} in the tin. {N} families here have more.',
          ],
        },
        {
          reads: 'grain-price',
          says: [
            'Grain is {now} this morning. It is usually {usual}. The loaf has not been told.',
            "Grain stands at {now} today, and generally at {usual}. One price for bread is a bet on somebody else's field.",
            'Grain goes up and down. Today it is {now} and most days it is {usual}. The baker gets up at three either way.',
          ],
        },
        {
          reads: 'bread-left',
          says: [
            "{N} loaves, {m} people: that was this morning's sum. For a penny more, somebody would have stayed up to make it come out.",
            'There were {n} loaves in the whole town this morning, and {m} people.',
            'This morning there were {n} loaves in town and {m} people who might want one. Somebody is going to be early.',
          ],
        },
        {
          reads: 'by-worked',
          says: [
            '{By} has baked here for {n} days, and was up before you on every one of them.',
            'That is {n} days {by} has stood at the oven. The bread has been remarked on. The hour has not.',
            '{By} has worked {n} days at the oven. Nobody has ever asked what the flour cost.',
          ],
        },
        {
          reads: 'loaves-baked',
          says: [
            'The oven gave {n} loaves yesterday. It would give more. It is a matter of somebody wanting to stand there.',
            '{N} loaves came out of the oven yesterday, and not one of them was carried out by anybody who had slept.',
            "Yesterday's baking was {n} loaves. Everybody said how good they smelled. Nobody said it to the baker.",
          ],
        },
        {
          reads: 'workplaces',
          says: [
            'There are {n} trades at work here, and people only ever have an opinion about the one they can smell.',
            'The town has {n} workshops and farms, and only one of them is being told what to ask.',
            'There are {n} workshops and farms in town. Nobody has painted a price over any of their doors.',
          ],
        },
      ],
    },
  ],
};

export const gate: PetitionDef = {
  id: 'gate',
  title: 'A penny at the gate, or the gate stood open',
  about: 'whether anybody pays at the gate',
  needs: ['gate', 'bandits'],
  sides: [
    {
      custom: 'gate-stands-open',
      name: 'The gate stands open',
      by: [{ trait: 'generous' }, { trait: 'reformed' }, { trait: 'curious' }, { trait: 'cheerful' }],
      asks: {
        gruff: 'A gate is for shutting. The rest of the time it is a hole, and you do not charge for a hole.',
        warm: 'You cannot charge people to arrive. It gives them the idea that they are customers.',
        quiet: 'I came through that gate with one bag and no penny. I often think about that.',
      },
      gives: 'More people come up the road, and fewer of them go past.',
      costs: 'The road wears out, and nobody can say whose boots it was.',
      effects: [
        { key: 'arrivals', n: 10 },
        { key: 'guests', n: 6 },
        { key: 'upkeep', n: 8 },
      ],
      seen: 'The gate hooked back, with a pot of geraniums in front of it.',
      book: 'The gate at {town} is hooked back, and there is a pot of geraniums in front of it, so that nobody shuts it by accident.',
      won: 'I will see to the hinges. They have never had to do nothing before.',
      lost: {
        gruff: 'A penny. Then I will pay it going out.',
        warm: 'I will sit by the gate with a purse. Somebody is bound to be short.',
        quiet: 'I will leave a penny on the post, now and then. For whoever has not got one.',
      },
      facts: [
        {
          reads: 'by-arrived',
          says: [
            '{By} has been here {n} days. The day before that, {by} was somebody at the gate.',
            'It is {n} days since {by} came up that road with whatever would fit in one hand.',
            '{By} came in by the gate {n} days ago. Nobody asked for anything. It has been remembered.',
          ],
        },
        {
          reads: 'thin-purses',
          says: [
            '{N} families here would have to think about a penny. They were all let in.',
            'There are {n} families in town who could not have paid at the gate and had supper. They live here now.',
            '{N} families in this town count the pennies. They are very good neighbors. You would have had to send them round.',
          ],
        },
        {
          reads: 'families',
          says: [
            'There are {n} families in this town. Each of them once stood outside that gate, deciding.',
            '{N} families live here. A penny is not much. It is just enough to make a person wonder whether they are wanted.',
            '{N} families have come up that road and stayed. Nobody had charged them for looking.',
          ],
        },
        {
          reads: 'empty-homes',
          says: [
            '{N} houses in town are standing empty. It is a strange time to start charging people to come in.',
            'There are {n} empty houses here. An open gate is the cheapest thing you can put in front of one.',
            '{N} houses in town have nobody in them. Nobody has ever been talked into a house by a tin with a slot in it.',
          ],
        },
        {
          reads: 'newest-family',
          says: [
            '{N} days ago the {family} family walked in. The gate was open. It is as simple as that.',
            'The last people to settle here were the {family} family, {n} days ago. You may ask them what they had in their pockets.',
            'The {family} family came through that gate {n} days ago, and stopped, and put their bags down. It is a good place to put a bag down.',
          ],
        },
        {
          reads: 'gate-walkers',
          says: [
            'People go through that gate about {n} times a day. Some of them have only gone out to see whether it looks like rain.',
            'About {n} times a day somebody goes through the gate. Most of them live here, and would have to be told so.',
            'Somebody would have to say good morning {n} times a day, and a penny {n} times a day, and mean one of them.',
          ],
        },
      ],
    },
    {
      custom: 'penny-at-the-gate',
      name: 'A penny at the gate',
      by: [
        { trait: 'thrifty' },
        { works: 'watch-house' },
        { trait: 'practical' },
        { trait: 'shy' },
        { trait: 'grumpy' },
      ],
      asks: {
        gruff: 'The road wants mending, and it is not me that wore it out. It is people arriving.',
        warm: 'A penny. People like to pay a penny. It makes them feel that it must be worth coming in.',
        quiet: 'I would sit there. I would not mind. I would like to be the first person somebody meets.',
      },
      gives:
        'A road that pays for itself, and somebody at the gate who sees every face that comes through it.',
      costs: 'Some people would rather have the penny.',
      effects: [
        { key: 'upkeep', n: -10 },
        { key: 'threat', n: -8 },
        { key: 'arrivals', n: -10 },
      ],
      seen: 'A stool by the gate, a lantern, and a tin with a slot in it.',
      book: 'It is a penny at the gate. The tin has a slot in it, and somebody sits beside it who remembers every face, and has only once been wrong.',
      won: 'I will need a tin. I have a tin.',
      lost: {
        gruff: 'Then I will walk round the holes.',
        warm: 'I will stand there anyway, and say good morning. It is worth a penny.',
        quiet: 'I will sit there sometimes. I need not have a tin.',
      },
      facts: [
        {
          reads: 'raid',
          says: [
            'Some people came over the hill {days} days ago and left with {n} things. Nobody was sitting at the gate with a lantern and a tin.',
            '{N} things went out of this town {days} days ago without anybody seeing a face. A person on a stool sees faces.',
            'It is {days} days since a raid took {n} things. A penny is a very cheap way of asking somebody who they are.',
          ],
        },
        {
          reads: 'treasury',
          says: [
            'There are {coins} in the box and {cost} a day going out of it. A penny at a time is how it left. It could come back the same way.',
            'It costs {cost} a day to have a town worth walking to. The walking is free.',
            'The town costs {cost} a day to keep, and some of that is the road, which is worn out by people on their way in.',
          ],
        },
        {
          reads: 'gate-walkers',
          says: [
            'People go through that gate about {n} times a day. At a penny a time it would come to {coins}, and nobody would have had to make anything.',
            '{N} times a day somebody comes or goes by the gate. At present the only one keeping count is the gate.',
            'About {n} times a day somebody goes through that gate, and nobody says good morning to them. It could be a post.',
          ],
        },
        {
          reads: 'lanes',
          says: [
            'There are {n} paces of road in this town, and every boot that comes in at the gate takes a little of it away.',
            'The town has {n} paces of road. The holes in it are free to residents and visitors alike.',
            '{N} paces of road, and somebody has to go round with the gravel. The gravel is not a present.',
          ],
        },
        {
          reads: 'stores-worth',
          says: [
            'The goods in the stores would fetch {coins}. A penny is a cheap way of finding out who is asking.',
            'What is in the stores would sell for {coins}. It would be nice to know who had been in to look at it.',
            'The stores would fetch {coins}, and the gate has nobody at it. One of those two things is a surprise to visitors.',
          ],
        },
        {
          reads: 'watch',
          says: [
            'The Watch is {n} strong, and cannot be everywhere. A person with a tin can be in one place all day.',
            'There are {n} people in the Watch and {m} to be watched. An honest stool at the gate would take a good deal off their minds.',
            '{N} people keep the Watch here, mostly in the dark. By day anybody may walk in, and does.',
          ],
        },
        {
          reads: 'shy',
          says: [
            'There are {n} shy people in town. A penny is a very good thing to say to a stranger, when you cannot think of anything.',
            '{N} people here find it hard to say hello. It is easier from behind a tin.',
            'There are {n} shy people in this town, and one stool at the gate would give one of them something to say all day.',
          ],
        },
      ],
    },
  ],
};

export const sixthDay: PetitionDef = {
  id: 'sixth-day',
  title: 'The sixth day off, or a market on it',
  about: 'what the sixth day is for',
  needs: ['stalls'],
  sides: [
    {
      custom: 'sixth-day-closed',
      name: 'The sixth day off',
      by: [
        { trait: 'homebody' },
        { trait: 'romantic' },
        { works: 'market-stall' },
        { stage: 'elder' },
        { trait: 'bookish' },
      ],
      asks: {
        gruff: 'A day off on your own is no use. I have tried it. You end up mending something.',
        warm: 'One day in six when everybody is free at once. You could have a picnic. You could have an argument. You could have both.',
        quiet:
          'We keep saying we must all sit down together. There is never a day for it. I would like there to be a day for it.',
      },
      gives: 'One day in six that everybody has off together, and a festival they are awake for.',
      costs: "Half a day's work in every workshop, every sixth day, gone for good.",
      effects: [
        { key: 'friendship', n: 40, day: 6 },
        { key: 'festival', n: 4 },
        { key: 'mood', n: 1 },
        { key: 'making', n: -50, day: 6 },
      ],
      seen: 'On the sixth day the stalls are sheeted over, and there is a sign by every shop door.',
      book: 'On the sixth day nobody in {town} makes anything but lunch.',
      won: 'I have already decided what I am going to do with it. Nothing. I have a list.',
      lost: {
        gruff: 'Then I will rest standing up. I have had the practice.',
        warm: "Then we shall have the picnic in the market, and be in everybody's way.",
        quiet: 'I had thought of somewhere to go. It will keep.',
      },
      facts: [
        {
          reads: 'friends-not-met',
          says: [
            '{A} and {other} are friends, and have not seen each other for {days} days. They live {n} steps apart.',
            '{A} keeps meaning to call on {other}. It has been {days} days. It is {n} steps.',
            'It is {days} days since {a} last sat down with {other}. Neither of them is cross. They have both been busy.',
          ],
        },
        {
          reads: 'workers',
          says: [
            '{N} people work in this town. If they all stopped at once you would hear the river.',
            '{N} people went to work yesterday, and the day before, and it was the same {n}.',
            "There are {n} people in town with a day's work to go to. None of them could tell you when they last had nothing to do.",
          ],
        },
        {
          reads: 'couples-apart',
          says: [
            '{A} and {other} are a couple, and work in different places. They have been told that they get on very well.',
            '{N} couples in town work in different places. They meet at supper, and on the stairs.',
            'There are {n} couples here who see more of a wheelbarrow than of each other.',
          ],
        },
        {
          reads: 'last-festival',
          says: [
            '{Asked} people were asked to the last festival and {came} came. The rest were very sorry, and very tired.',
            'The last festival could have had {asked} people at it, and had {came}. It fell on the sixth day, after work, with the work still on them.',
            '{Came} people came to the last festival, out of {asked}. Some of the others were seen asleep in their good shoes.',
          ],
        },
        {
          reads: 'by-worked',
          says: [
            '{By} has worked {n} days in this town. You may check. {By} has.',
            'That makes {n} working days for {by} so far. The number of other days is easier to remember.',
            "{By} has done {n} days' work here, and can account for all of them. That is rather the trouble.",
          ],
        },
        {
          reads: 'cross',
          says: [
            '{N} people here are out of sorts. Nobody can remember when they were last in them.',
            'There are {n} people in a poor mood today. They are all going to work anyway.',
            '{N} people in town got up cross this morning. There is one way to find out whether they need a day off.',
          ],
        },
        {
          reads: 'families',
          says: [
            'There are {n} families in town, and not one hour of daylight when they are all at home. Somebody has looked.',
            '{N} families live here. Get them all to one table and you would need a longer table. It is a nice sort of problem.',
            'It would take {n} notes under {n} doors to get this town to sit down at once. Or it would take a day off.',
          ],
        },
      ],
    },
    {
      custom: 'market-on-the-sixth',
      name: 'A market on the sixth day',
      by: [
        { works: 'market-stall' },
        { works: 'shop' },
        { folk: 'fox' },
        { trait: 'practical' },
        { trait: 'thrifty' },
        { trait: 'sporty' },
      ],
      asks: {
        gruff: 'People eat on the sixth day. I have watched them.',
        warm: 'Everybody has time to stop and talk on the sixth day. I only ask that they do it in front of the stall.',
        quiet: 'If I stop for a day I start thinking. I would rather weigh onions.',
      },
      gives: 'A market on the day everybody has a coin and a minute to spend.',
      costs: 'Nobody is ever quite off.',
      effects: [
        { key: 'making', n: 4 },
        { key: 'treats', n: 40, day: 6 },
        { key: 'guests', n: 8 },
        { key: 'mood', n: -2 },
      ],
      seen: 'On the sixth day the stalls hang out their flags, and there is a line by nine.',
      book: 'The market runs on the sixth day too. People come for one onion and go home at dusk with the onion, a hat, and no idea where the day went.',
      won: 'Wear sensible shoes.',
      lost: {
        gruff: 'Then I will be at home with my boots off, and you may buy your onions from the door.',
        warm: 'A whole day shut. Well. I suppose I shall find out who I am without an apron.',
        quiet: 'I will weigh them anyway. Quietly. With the door shut.',
      },
      facts: [
        {
          reads: 'idle',
          says: [
            '{N} grown people in town have no work. They have plenty of sixth days.',
            "{N} people in town would be glad of a day's work, even that one.",
            'There are {n} people here looking for something to do. They would mind the stall.',
          ],
        },
        {
          reads: 'treasury',
          says: [
            'The town has {coins} in the box, and spends {cost} a day on being a town. It spends it on the sixth day, too.',
            'It costs {cost} a day to keep the town standing up. It does not lie down on the sixth.',
            'There are {coins} in the box this morning. A day when nobody earns anything still has a whole day of roofs in it.',
          ],
        },
        {
          reads: 'empty-larders',
          says: [
            '{N} kitchens in town were bare this morning. People do not mean to run out on the sixth day. That is how it is done.',
            '{N} larders in town had nothing in them this morning. A shut shop is a long day.',
            'There are {n} families with nothing in the house this morning. They will be wanting a shop, whatever day it is.',
          ],
        },
        {
          reads: 'shop-walk',
          says: [
            'From the {family} door to the nearest shop is {n} steps. If it turns out to be shut, that is {twice}.',
            'It is {n} steps from the {family} house to the nearest counter. Nobody minds the walk. They mind the sign on the door.',
            'The {family} family walk {n} steps to a shop. It would be kind to tell them before they set out.',
          ],
        },
        {
          reads: 'shops',
          says: [
            'There are {n} shops and stalls here for {m} people. On the one day they are all free there would be none.',
            '{N} shops and stalls look after {m} people. Shut them, and you have {m} people with a day off and nothing to do but want things.',
            'Every one of the {n} shops in town has somebody in it who likes a busy day better than a quiet one. Ask them on a quiet one.',
          ],
        },
        {
          reads: 'sweet-tooths',
          says: [
            '{N} people here have a sweet tooth, and none of them has ever managed to save anything for the next day.',
            'There are {n} people in town with a sweet tooth. A shut shop does not cure it. It only gives them time to think about it.',
            'A day with the shops shut would be hard on {n} people in particular. They know who they are. So does everybody.',
          ],
        },
        {
          reads: 'bought',
          says: [
            '{N} things went over the counters yesterday. Leave a day out and you have to think of {n} things in advance.',
            "Yesterday's shopping came to {n} things. Some of it was onions. A good deal of it was talking.",
            'People bought {n} things in town yesterday. That is {n} times somebody looked up and was pleased to see somebody.',
          ],
        },
      ],
    },
  ],
};

export const strangers: PetitionDef = {
  id: 'strangers',
  title: 'Strangers at the inn, or asked in',
  about: 'where a stranger sleeps',
  needs: ['inn'],
  sides: [
    {
      custom: 'strangers-asked-in',
      name: 'Strangers asked in',
      by: [{ trait: 'generous' }, { trait: 'curious' }, { trait: 'cheerful' }, { trait: 'sweet-tooth' }],
      asks: {
        gruff:
          'I have never met a stranger I could not put up with for two nights. There are people here I could not say that about.',
        warm: 'We have a spare bed and a great deal of soup. It seems rude to send anybody past both.',
        quiet: 'Nobody comes to see me. If somebody had to, I think I would get used to it.',
      },
      gives: 'Whoever is asked in is known by breakfast, and some of them stay for good.',
      costs: 'Beds turned down at the inn, and nobody in them.',
      effects: [
        { key: 'arrivals', n: 15 },
        { key: 'friendship', n: 5 },
        { key: 'guests', n: -20 },
      ],
      seen: 'A candle in the window of every house with a bed to spare.',
      book: 'A stranger in {town} sleeps where they are asked, and they are generally asked before they have put their bag down. It is usual to leave in the morning. It is not compulsory.',
      won: 'I had better air the bed. I have had it aired since Tuesday, to be truthful.',
      lost: {
        gruff: 'A pity. I had put the good blanket out, and I do not put it out twice.',
        warm: 'I shall ask them to supper, then. Nobody said anything about supper.',
        quiet: 'I suppose it was nice having the room ready.',
      },
      facts: [
        {
          reads: 'by-spare-room',
          says: [
            "{By}'s house would sleep {n} more. It has been very quiet in there.",
            "There is room for {n} more at {by}'s house. {By} has counted.",
            '{By} has {n} beds that nobody sleeps in. You can hear that, once you know it.',
          ],
        },
        {
          reads: 'newest-family',
          says: [
            'The newest people in town are the {family} family, {n} days in. They have stopped knocking.',
            '{N} days ago the {family} family were strangers. You would not know it to hear them on the subject of the well.',
            'The {family} family came {n} days ago with a bag each. Somebody said come in.',
          ],
        },
        {
          reads: 'empty-homes',
          says: [
            '{N} houses in town have nobody in them. A stranger is how you fix that.',
            'There are {n} empty houses here. People do not fall in love with a town from the inn.',
            '{N} houses are standing empty. Somebody who had been given soup might ask about one.',
          ],
        },
        {
          reads: 'guests-so-far',
          says: [
            '{N} guests have stayed at the inn so far. The town knows the names of two of them, and one of those is wrong.',
            '{N} people have come to stay at the inn, and were given a key, and gave it back.',
            'The inn has had {n} guests so far. Ask anybody to tell you about one.',
          ],
        },
        {
          reads: 'spare-beds',
          says: [
            "There are {n} beds in people's houses with nobody in them. They are made up. Somebody airs them, and shuts the door again.",
            "There is room in people's houses tonight for {n} more. Nobody has liked to say.",
            "{N} beds in town will be empty tonight, and those are only the ones in people's houses.",
          ],
        },
        {
          reads: 'families',
          says: [
            '{N} families live here now. Every one of them was a stranger, on a particular day.',
            '{N} families, and each of them once stood in the road with a bag, wondering which door.',
            'There are {n} families in this town. Somebody asked each of them in.',
          ],
        },
        {
          reads: 'friendless',
          says: [
            '{N} grown people in town have no friend here. It would do no harm to have somebody at breakfast who does not know that.',
            '{A} has been here {days} days, and knows nobody. {A} has a table.',
            'There are {n} people here with nobody to talk to. A stranger has the same trouble, and a bag.',
          ],
        },
      ],
    },
    {
      custom: 'strangers-at-the-inn',
      name: 'Strangers at the inn',
      by: [
        { works: 'inn' },
        { trait: 'shy' },
        { works: 'tavern' },
        { folk: 'fox' },
        { trait: 'grumpy' },
        { trait: 'thrifty' },
      ],
      asks: {
        gruff:
          'There are good rooms at the inn with the beds turned down. There is a wool merchant in my hayloft.',
        warm: "A guest at the inn is everybody's guest. A guest in your kitchen is your problem, and they are always up so early.",
        quiet:
          'I came down on Thursday and there was a man eating my porridge. He was very pleasant. I did not know what to say.',
      },
      gives: 'More guests, who know what to expect, and pay for it.',
      costs: 'They leave as strangers, too.',
      effects: [
        { key: 'guests', n: 18 },
        { key: 'arrivals', n: -8 },
        { key: 'friendship', n: -3 },
      ],
      seen: 'A lamp over the inn door that burns all night.',
      book: 'Strangers sleep at the inn, where there are clean sheets, a bell to ring, and somebody whose job it is to be pleased to see them.',
      won: "Eleven o'clock is too late for breakfast. I hope somebody will be firm about it.",
      lost: {
        gruff: 'Then the wool merchant stays in the hayloft. I am not finding him a pillow.',
        warm: 'I shall send round the good towels. I would not have them think we do not have towels.',
        quiet: 'I will make more porridge, then. I suppose I could ask what he is called.',
      },
      facts: [
        {
          reads: 'treasury',
          says: [
            'The town spends {cost} a day, and has {coins} in the box. A stranger at the inn adds to it. A stranger on the sofa adds to the washing.',
            'It costs {cost} a day to keep the town. A guest pays to be here, which is more than can be said for the rest of us.',
            "There are {coins} in the town's box. Strangers put some of it there, and they were all asleep at the inn at the time.",
          ],
        },
        {
          reads: 'full-homes',
          says: [
            '{N} houses in town are full to the stairs. You would be asking the stranger to sleep on them.',
            'There is not a spare bed in {n} of the houses here. People would offer anyway. That is what worries their families.',
            'In {n} homes every bed is taken. Somebody would give theirs up, and not say so, and have a bad back for a week.',
          ],
        },
        {
          reads: 'shy',
          says: [
            'There are {n} shy people in this town. They are all very hospitable, through a door.',
            '{N} people here would give a stranger their last loaf, so long as they could leave it on the step.',
            'There are {n} shy people in town. A stranger at breakfast is a great deal to ask of them.',
          ],
        },
        {
          reads: 'guests-so-far',
          says: [
            "The inn's guests spent {coins} here last season. A guest in your kitchen spends your butter.",
            'Guests left {coins} in town last season. They also left an umbrella.',
            '{N} guests so far, and {coins} from them last season. You cannot very well charge a person for soup.',
          ],
        },
        {
          reads: 'inn-rooms',
          says: [
            'There are {n} rooms at the inn with nobody in them this morning. The sheets have been ironed.',
            'The inn could take {n} more tonight. It has put out the soap.',
            '{N} rooms at the inn stood empty last night. Somebody turned the beds down, and in the morning somebody turned them up again.',
          ],
        },
        {
          reads: 'inn-hands',
          says: [
            '{N} people work at the inn. Being pleased to see you is what they are for.',
            'The inn keeps {n} people in work. A stranger in your spare room keeps you in work.',
            'There are {n} people at the inn who do this every day, and are good at it, and know about the towels.',
          ],
        },
      ],
    },
  ],
};
