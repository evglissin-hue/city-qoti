// The petitions about evenings and nights (petitions.ts says how they are written).
import type { PetitionDef } from './petitionTypes';

export const bell: PetitionDef = {
  id: 'bell',
  title: 'The bell on the hour, or when it matters',
  about: 'when the hall bell is rung',
  needs: [],
  sides: [
    {
      custom: 'bell-when-it-matters',
      name: 'The bell when it matters',
      by: [
        { near: true, trait: 'bookish' },
        { near: true, trait: 'homebody' },
        { trait: 'night-owl' },
        { trait: 'bookish' },
        { stage: 'elder' },
        { near: true },
      ],
      asks: {
        gruff: 'If it rings all day for nothing, who is going to look up on the day it rings for something?',
        warm: 'I should like to be late for things in peace.',
        quiet: 'I lose count at seven. Then I have to wait an hour to find out.',
      },
      gives: 'Nobody is chased about by a clock, and when it does ring, everybody comes.',
      costs: 'Nobody is quite sure when anything starts.',
      effects: [
        { key: 'festival', n: 4 },
        { key: 'mood', n: 1 },
        { key: 'making', n: -4 },
      ],
      seen: 'The bell rope tied up in a red ribbon, and a quiet roof.',
      book: 'The bell is rung when it matters. It was rung once for a pie, and there was a meeting about that.',
      won: 'Listen to that. Exactly.',
      lost: {
        gruff: 'Every hour. I will be able to tell you precisely how long I have been annoyed.',
        warm: 'Well, I shall be on time for everything. It will frighten people.',
        quiet: 'I will start counting at one and hope for the best.',
      },
      facts: [
        {
          reads: 'hall-beds',
          says: [
            "{N} people sleep within a stone's throw of the bell. The stone has been discussed.",
            'There are {n} beds within ten steps of the bell. It is a good bell. It is just very near.',
            'Go ten steps from the bell in any direction and you will find {n} people who can tell you what note it is.',
          ],
        },
        {
          reads: 'two-clocks',
          says: [
            '{A} and {other} live in the same town, four hours apart.',
            '{A} is up at four. {Other} is up at eight. There is no hour you could strike that would please them both, and you would be striking all of them.',
            'When {a} gets up, {other} has been asleep for four hours. A bell is going to be wrong for one of them, on the hour.',
          ],
        },
        {
          reads: 'last-festival',
          says: [
            'The bell rang for the last festival, and {came} people came, out of {asked}. It had already rung twice that day for nothing in particular.',
            '{Came} people came to the last festival, of the {asked} within reach. The others heard a bell, and thought: that bell.',
            'The last festival was rung in, and {came} came out of {asked}. You can only ring for a thing once. After that it is the time.',
          ],
        },
        {
          reads: 'elders',
          says: [
            '{N} elders live here. They have got this far without being told what time it is.',
            'There are {n} elders in town. They lie down after lunch. It is not on any list, and it is not to be rung at.',
            '{A} stopped being expected anywhere, and has not been late since. There are {n} elders like that.',
          ],
        },
        {
          reads: 'children',
          says: [
            'Of the {n} children in town, not one has ever come in to supper because of a clock. They come in when they are shouted for.',
            'There are {n} children in town, and each of them can be woken by a bell and by nothing else.',
            '{N} children live here. At the third hour they begin to join in.',
          ],
        },
        {
          reads: 'cross',
          says: [
            '{N} people in town are in a poor mood this morning. Something had just told them what time it was.',
            '{N} people here got up cross. They had been going to get up in a minute.',
            'There are {n} people out of sorts today. If you do not know that you are late, it is a very nice morning.',
          ],
        },
      ],
    },
    {
      custom: 'bell-on-the-hour',
      name: 'The bell on the hour',
      by: [
        { trait: 'early-bird' },
        { trait: 'practical' },
        { works: 'workshop' },
        { trait: 'cheerful' },
        { works: 'school' },
      ],
      asks: {
        gruff: 'I have had nine people come to start work at eight, at nine different eights.',
        warm: 'It is a cheerful thing, a bell. It says that we are all in the same day. I like to be told.',
        quiet: 'At our place we stop for lunch when the sun is on the pump. In winter we get very hungry.',
      },
      gives: "The same eight o'clock for everybody, and no standing about waiting for the last of them.",
      costs: "The same eight o'clock for everybody, including everybody who had other plans.",
      effects: [
        { key: 'making', n: 5 },
        { key: 'carting', n: 4 },
        { key: 'mood', n: -1 },
      ],
      seen: 'The hall bell strikes every hour from eight in the morning till nine at night.',
      book: 'The bell strikes every hour. People set their kettles by it. A few set their watches, and those are the ones who are late.',
      won: 'There. That was ten past. I would like it noted that nobody knew.',
      lost: {
        gruff: 'Then I will buy a clock, and I will not tell anybody what it says.',
        warm: 'I shall go round and knock, then. I rather like a knock.',
        quiet: 'I can hear the bell in the next valley when the wind is right. I will wait for the wind.',
      },
      facts: [
        {
          reads: 'two-clocks-one-roof',
          says: [
            '{A} is up at four. {Other} is up at eight. They work in the same building, and have been introduced.',
            '{A} and {other} share a bench at {work}, four hours apart.',
            'At {work}, {a} is ready for lunch by the time {other} has found an apron.',
          ],
        },
        {
          reads: 'workers',
          says: [
            '{N} people went to work yesterday. The first of them waited for the second.',
            'There are {n} people at work here, and no two of them could agree when they started.',
            '{N} people in town have work to be at. Somebody is always standing at the door, waiting for the rest of them.',
          ],
        },
        {
          reads: 'workplaces',
          says: [
            '{N} places of work in town start at eight, going by {n} different windows.',
            "There are {n} workshops and farms here, and each of them has its own idea of eight o'clock.",
            '{N} workshops and farms, and not one clock that agrees with the next. They have stopped comparing.',
          ],
        },
        {
          reads: 'early-birds',
          says: [
            'The {n} early risers in this town have learned a great deal about locked doors.',
            '{N} people in town are up two hours before the rest, and stand outside wherever it is.',
            '{A} is always early. There are {n} like that. They have each stood on a step and wondered whether they had the day right.',
          ],
        },
        {
          reads: 'work-walk',
          says: [
            '{A} walks {n} steps to work every morning, and sets out by guesswork.',
            'It is {n} steps to work for {a}. From halfway you can hear a bell. You cannot hear a sunbeam.',
            "From {a}'s door to work is {n} steps. {A} has been early, and has been late, and would like to have been told which.",
          ],
        },
        {
          reads: 'made',
          says: [
            '{N} things got made in town yesterday, between about eight and about five.',
            'The town made {n} things yesterday. It would have been more, but there was some waiting about.',
            "Yesterday's work came to {n} things. Nobody can say when it stopped. They noticed that it had.",
          ],
        },
      ],
    },
  ],
};

export const lamps: PetitionDef = {
  id: 'lamps',
  title: 'The lamps all night, or out at midnight',
  about: 'how long the lamps burn',
  needs: ['lanterns'],
  sides: [
    {
      custom: 'lamps-all-night',
      name: 'The lamps all night',
      by: [{ trait: 'romantic' }, { trait: 'night-owl' }, { trait: 'shy' }, { stage: 'elder' }],
      asks: {
        gruff: 'I come home at one. I would like to come home to my own house.',
        warm: 'A lit street at three in the morning is the town leaving the door on the latch for you.',
        quiet:
          'When I cannot sleep I look out, and it is all still there. I would not like to look out and have to take it on trust.',
      },
      gives: 'A town that is still there at three in the morning, for anybody who looks.',
      costs: 'Candles, all night, for the benefit of the cats.',
      effects: [
        { key: 'mood', n: 2 },
        { key: 'draw', n: 2, where: { kind: 'walk' } },
        { key: 'candles', n: 25 },
        { key: 'wildlife', n: -8 },
      ],
      seen: 'Every lamp alight till dawn, and a ladder left out for the one who sees to them.',
      book: 'The lamps burn till morning. There is hardly ever anybody under them. It has been agreed that this is not the point.',
      won: 'Good. I shall be late tonight, then. To make use of it.',
      lost: {
        gruff: 'Then I will carry a stick, and apologize to the bushes.',
        warm: 'I will leave one in my own window. It is only the one, but it is on the latch.',
        quiet: 'I will look anyway. I know where everything is.',
      },
      facts: [
        {
          reads: 'lonely-house',
          says: [
            'The {family} house is {n} steps from the next one. It is the lamp that makes it part of the town.',
            'There are {n} steps of nothing between the {family} house and the next. A light at the end of it is most of the difference.',
            "It is {n} steps to the {family} house from anybody else's. In the dark nobody would know it was there.",
          ],
        },
        {
          reads: 'romantics',
          says: [
            'There are {n} romantics in town. Put the lamps out on them and see what happens. Nothing happens. That is the trouble.',
            '{N} people in this town will walk twice as far if there are lanterns. It is a matter of record.',
            '{N} people here will tell you that a dark street is only a way home.',
          ],
        },
        {
          reads: 'lanterns',
          says: [
            'The town keeps {n} lanterns. Each of them is somebody saying: this way.',
            'There are {n} lanterns in town. From the hill it looks as though somebody has put the stars where they will be useful.',
            '{N} lanterns burn here of an evening. They are the last thing anybody sees at night. After midnight it would be the door.',
          ],
        },
        {
          reads: 'dark-lanterns',
          says: [
            'Last night {n} of the lanterns were out. You could tell which, by the running.',
            '{N} lanterns stood dark last night as it was. Nobody said that they preferred it.',
            'There were {n} dark lanterns last night, and people went round by the lit ones. They did not decide to. They just did.',
          ],
        },
        {
          reads: 'night-owls',
          says: [
            '{A} does not think of midnight as late. There are {n} like that, and they are all going to walk into something.',
            'There are {n} night owls in town. Midnight is when they have got the table clear.',
            '{N} people here are still up at midnight. They would like to be able to find the step.',
          ],
        },
        {
          reads: 'tavern-walk',
          says: [
            '{A} has {n} steps to go home from {place}, and knows every one of them by the light on it.',
            'It is {n} steps home from {place} for {a}. In the dark it is about as many, but they are not all the same direction.',
            'Somebody walked {n} steps home from {place} last night. It was {a}. It was lit all the way, and nobody had to be told so.',
          ],
        },
        {
          reads: 'elders',
          says: [
            '{N} elders live here. They are up in the night, and they look out, and there is the street. It is a great thing, a street.',
            'There are {n} elders in town, and every one of them has told somebody to mind the step.',
            '{A} is awake at three, most nights. There are {n} elders in town. It is pleasant to have something to be awake at.',
          ],
        },
      ],
    },
    {
      custom: 'lamps-out-at-midnight',
      name: 'The lamps out at midnight',
      by: [
        { trait: 'curious' },
        { trait: 'thrifty' },
        { trait: 'practical' },
        { trait: 'bookish' },
        { trait: 'homebody' },
      ],
      asks: {
        gruff: 'There is nobody under them after twelve. I went and looked. There was only me.',
        warm: 'Have you seen the stars? I do not mean lately. I mean have you been shown them.',
        quiet: 'The moths go round and round until they fall down. I would like them to be able to stop.',
      },
      gives: 'Candles saved, stars, and whatever comes out when it is properly dark.',
      costs: 'It is properly dark.',
      effects: [
        { key: 'candles', n: -35 },
        { key: 'wildlife', n: 15 },
        { key: 'mood', n: -2 },
      ],
      seen: 'At midnight the lamps go out, one street after another, and there are the stars.',
      book: 'The lamps go out at twelve. There were some complaints about the dark, and then somebody looked up.',
      won: 'Come out at five past. Bring a coat. Do not bring a lamp.',
      lost: {
        gruff: 'Then I will go and stand under one. Somebody should.',
        warm: 'There is a field past the last house where you can still see them. I will show you.',
        quiet: 'I will put out the one by my door, if that is allowed. For the moths.',
      },
      facts: [
        {
          reads: 'guide-blank',
          says: [
            'There are {n} things out there the Field Guide has no page for yet. Some of them only come out when we have gone in.',
            '{N} pages of the Field Guide are blank. Something is waiting, very politely, for the light to go off.',
            'The Field Guide is {n} pages short. A moth does not count, if it only came about the lamp.',
          ],
        },
        {
          reads: 'candles',
          says: [
            "Yesterday's candles came to {coins}. Some of that was spent so that a cat could see where it was going. It knew.",
            'The town burned {n} candles yesterday. After midnight they were mostly lighting other candles.',
            '{N} candles went yesterday, at {coins} the lot. The small hours had their share, and nobody came to collect it.',
          ],
        },
        {
          reads: 'asleep',
          says: [
            'By midnight {n} people in this town have their eyes shut. It is an odd time to light the street for them.',
            'At midnight {n} people in this town are asleep. The lamps are up for company.',
            '{N} people are in bed by midnight. You could read a book by the light they are not using.',
          ],
        },
        {
          reads: 'lanterns',
          says: [
            'The town has {n} lanterns. There are rather more stars, and nobody has to fill them.',
            '{N} lanterns burn all night, each of them with a moth that thinks it has found the moon.',
            'There are {n} lanterns in town. From the hill it is very pretty. From the hill you cannot see a single star.',
          ],
        },
        {
          reads: 'thrifty',
          says: [
            "{N} people here put out their own candle before they undress. Then they lie in the glow of everybody's.",
            '{N} people in this town keep string. They have seen the candles go. They have been very brave.',
            'There are {n} thrifty people here. They lie awake, counting the light.',
          ],
        },
        {
          reads: 'candle-price',
          says: [
            'A candle is {coins} this morning. It burns just as fast when nobody is looking.',
            'Candles are at {coins} each. The moon is coming round anyway.',
            'At {coins} a candle, the small hours are the dearest part of the night, and the least used.',
          ],
        },
      ],
    },
  ],
};

export const lateTavern: PetitionDef = {
  id: 'late-tavern',
  title: "Eleven o'clock, or nine",
  about: 'how late the tavern stays open',
  needs: ['tavern'],
  sides: [
    {
      custom: 'music-till-eleven',
      name: 'Music till eleven',
      by: [{ trait: 'night-owl' }, { trait: 'romantic' }, { works: 'tavern' }, { trait: 'cheerful' }],
      asks: {
        gruff: 'I work all day. I would like two hours of it back, with a fiddle in them.',
        warm: 'The tune is always just getting good when somebody stands up and says it is late. Leave the door open till eleven. We will be very quiet about how loud it is.',
        quiet:
          'There are people in this town I have only ever spoken to after the second song. I would like there to be a third.',
      },
      gives: 'Two more hours at the tavern, and the friends people make in them.',
      costs: 'Slow mornings in every workshop. Some of the slowness hums.',
      effects: [
        { key: 'draw', n: 8, where: { host: 'tavern' } },
        { key: 'friendship', n: 8 },
        { key: 'making', n: -6 },
      ],
      seen: 'A fiddle by the tavern door until eleven, and people walking home under the lamps.',
      book: 'The tavern door stays open till eleven. There is always one last song, and most nights there are four of them.',
      won: 'Good. I will go and tell the fiddle.',
      lost: {
        gruff: "Nine o'clock. I own socks that stay up later than that.",
        warm: 'Never mind. We will simply have to enjoy ourselves faster.',
        quiet: 'I will hum it at home. The first two songs, anyway.',
      },
      facts: [
        {
          reads: 'against-at-tavern',
          says: [
            '{Against} would like it shut at nine. {Against} was in there last night, along with everybody else.',
            "Among last night's company at {place}: {against}, who would like it shut. It is a good place to complain about it from.",
            '{Against} was at {place} last night. You might ask whether it was research.',
          ],
        },
        {
          reads: 'tavern',
          says: [
            '{N} people were at {place} last night. That is {tenth} in every ten of the grown people in town. The other {rest} did the washing up.',
            '{N} people were at {place} last night. Nobody sent for them.',
            'If you want to find {n} people at once in this town, you go to {place} after supper. There is no second way.',
          ],
        },
        {
          reads: 'friends-made',
          says: [
            "{N} pairs of people became friends over the last week's evenings. Nobody has ever been able to do it at a desk.",
            '{N} times this past week somebody went out for an hour and came home with a friend. You cannot set out to do it. You can only be out.',
            "The past week's evenings have made {n} pairs of new friends. The past week's mornings made breakfast.",
          ],
        },
        {
          reads: 'friendless',
          says: [
            '{A} has lived here for {days} days and has no friend in town yet. It is hard to meet anybody in an hour.',
            '{N} grown people in this town have not one friend in it. They are mostly free in the evenings.',
            'There are {n} people here who would have nobody to ask to a birthday. None of them will say so.',
          ],
        },
        {
          reads: 'night-owls',
          says: [
            'There are {n} night owls in town. At nine in the evening {a} is, by any fair measure, just finishing lunch.',
            '{N} people here are at their best after dark. Most of the town has never met them at it.',
            '{A} wakes up properly at about eight in the evening. There are {n} like that, and they have been very polite about mornings.',
          ],
        },
        {
          reads: 'tavern-till',
          says: [
            '{Place} took {coins} last night. Nobody had to be asked twice.',
            'People gave {place} {coins} last night of their own free will. There is very little you can say that of.',
            'The till at {place} came to {coins} last night, in small coins, from people who were pleased about it.',
          ],
        },
        {
          reads: 'stayed-in',
          says: [
            '{N} people did not go out at all last night. Nobody asked them why. That is the sort of thing you find out in a tavern.',
            '{N} grown people stayed in last night. Some of them like it. Some of them had nowhere to be.',
            'Last night {n} people in town looked at their own four walls. They are good walls. They will be there tomorrow.',
          ],
        },
      ],
    },
    {
      custom: 'shutters-at-nine',
      name: 'Shutters at nine',
      by: [
        { trait: 'early-bird' },
        { works: 'baker' },
        { works: 'dairy' },
        { trait: 'homebody' },
        { stage: 'elder' },
      ],
      asks: {
        gruff:
          "I am up at four. They are up at four as well, but they come at it from the other end. Nine o'clock, shutters to, and we can all be civil at breakfast.",
        warm: 'I love a tune. I have loved the same tune every night since spring, through a wall. Shutters at nine, and we can all love it again tomorrow.',
        quiet:
          'It is the walking home I hear. They say good night at my window, to each other, for a quarter of an hour.',
      },
      gives: 'A rested town. More is done by noon, and fewer candles are burned at the other end.',
      costs: 'The tavern is sent home while the night is young, and some of the people are, too.',
      effects: [
        { key: 'making', n: 6 },
        { key: 'candles', n: -15 },
        { key: 'draw', n: -8, where: { host: 'tavern' } },
        { key: 'friendship', n: -5 },
      ],
      seen: 'At nine every shutter in town goes to, one house after another.',
      book: 'At nine the shutters go to, all down the street, like a hand of cards being put away. After that the town belongs to the watchman and a few cats.',
      won: 'Thank you. I would shake your hand, but it is nearly nine.',
      lost: {
        gruff: 'Eleven. Then I will thank people to be in tune.',
        warm: 'Well, I shall put the pillow over my head and be glad for you.',
        quiet: 'I will move my bed to the other wall. It is a good wall.',
      },
      facts: [
        {
          reads: 'tavern-children',
          says: [
            '{N} children sleep within earshot of {place}. They have begun to ask what the third verse means.',
            'Ask any of the {n} children who sleep near {place} for a song. Then do not ask for another.',
            'There are {n} children in bed within earshot of {place}. By all accounts they are learning a great deal.',
          ],
        },
        {
          reads: 'by-tavern',
          says: [
            '{By} sleeps {n} steps from the door of {place}. You could throw a slipper that far. It has been considered.',
            "From {by}'s pillow to the door of {place} is {n} steps. The chorus does it in no time at all.",
            '{By} lives {n} steps from {place} and knows all the words.',
          ],
        },
        {
          reads: 'tavern-and-work',
          says: [
            'Of the people at {place} last night, {n} have work this morning. They will all come. Some of them will come in person.',
            '{A} was at {place} last night and is due at {work} this morning. You may decide which of the two will get the best of it.',
            "{N} of last night's company at {place} will be lifting something this morning. It is worth knowing, if you stand underneath.",
          ],
        },
        {
          reads: 'tavern-beds',
          says: [
            'There are {n} beds within ten steps of {place}. The tune gets to all of them, and so does the discussion of the tune.',
            'Draw a ring ten steps wide round {place} and there are {n} people inside it, lying down.',
            "{N} people sleep within ten steps of {place}. They could each tell you the fiddler's favorite tune.",
          ],
        },
        {
          reads: 'early-birds',
          says: [
            '{N} people in town are up before the birds. That is not the same as being up late, and they would like you to know it.',
            '{A} is up two hours before everybody else. There are {n} people like that. They have never once sung about it under a window.',
            'By the time the shutters open, {n} people in this town have been up two hours, and have mentioned it only twice.',
          ],
        },
        {
          reads: 'candles',
          says: [
            'The town burned {n} candles yesterday. The sun comes up by itself, and charges nothing.',
            "Yesterday's light came to {n} candles. There is not much you can see by a candle except how late it is.",
            '{N} candles went yesterday, which is {coins} of candle. A good deal of it lit people saying good night to each other.',
          ],
        },
        {
          reads: 'made',
          says: [
            'Yesterday the town turned out {n} of one thing and another. You should see it when everybody is awake.',
            'The town made {n} things yesterday, if you count every turnip as a thing. The turnips would want you to.',
            '{N} things were made or grown here yesterday, all of them by daylight and none of them by anybody humming.',
          ],
        },
      ],
    },
  ],
};

export const nightCall: PetitionDef = {
  id: 'night-call',
  title: 'The hour called, or slept through',
  about: 'whether the watchman calls the hours',
  needs: ['bandits'],
  sides: [
    {
      custom: 'let-them-sleep',
      name: 'Nobody calls the hour',
      by: [
        { near: true, trait: 'early-bird' },
        { near: true, trait: 'homebody' },
        { trait: 'grumpy' },
        { works: 'baker' },
        { trait: 'early-bird' },
        { near: true },
      ],
      asks: {
        gruff: 'He wakes me at two to tell me that all is well. It was. It was going very well indeed.',
        warm: 'He has a beautiful voice. I have now heard it say every hour there is.',
        quiet: 'I lie there from about one, waiting for him to say two.',
      },
      gives: 'Sleep, and the tempers that come of it.',
      costs: 'A town that is silent at night sounds empty from the hills.',
      effects: [
        { key: 'mood', n: 2 },
        { key: 'making', n: 3 },
        { key: 'threat', n: 18 },
      ],
      seen: 'The watchman still goes his round, in felt slippers, and says nothing.',
      book: 'The watchman goes his round in felt slippers now. He still knows what time it is. He has been asked to keep it to himself.',
      won: 'Tell him it is nothing against his voice.',
      lost: {
        gruff: 'Wool. I am going to need a great deal of wool.',
        warm: 'I will learn to find it comforting. I have found a way with the rooster.',
        quiet: 'I will be awake anyway. It will be nice to be told what time it is.',
      },
      facts: [
        {
          reads: 'children',
          says: [
            'There are {n} children in town. It takes an hour to get one to sleep. He undoes it in four words.',
            '{N} children live here, and each of them can do the watchman. They do him at breakfast.',
            'There are {n} children in this town, and they are all in favor of him. That should tell you something.',
          ],
        },
        {
          reads: 'quiet-nights',
          says: [
            'Nobody has come over the hill for {n} days. He has said so every night.',
            'It is {n} days since there was anything at night worth waking up for.',
            'There have been {n} good nights running, and people were woken up on every one of them to be told so.',
          ],
        },
        {
          reads: 'against-watches',
          says: [
            '{Against} would like the hours called. {Against} is in the Watch, and will not be in bed for it.',
            'You might ask {against} how often the watchman wakes {against}. They are both in the Watch. They wave.',
            '{Against} is in the Watch, and is up at that hour anyway. It is worth bearing in mind.',
          ],
        },
        {
          reads: 'cross',
          says: [
            '{N} people in town got up in a poor mood this morning. Nobody has asked them how often they got up.',
            'There are {n} cross people in town this morning. It may be nothing to do with him. It started at two.',
            '{N} people are out of sorts today. Each of them can tell you, to the hour, how long they have been awake.',
          ],
        },
        {
          reads: 'hall-beds',
          says: [
            'There are {n} beds within ten steps of the Town Hall. He does not need to raise his voice. He raises it.',
            '{N} people sleep within ten steps of the Town Hall, which is where he starts.',
            "{N} people sleep close round the Town Hall. They have all been told that it is two o'clock, and that it is well.",
          ],
        },
        {
          reads: 'early-birds',
          says: [
            '{A} is up before anybody. There are {n} people in town who are, and they would like to have been asleep first.',
            '{N} people in this town are up at four. At three they are told that it is three.',
            'By two in the morning {a} has two hours of the night left. There are {n} people who keep those hours, and he goes by all of them.',
          ],
        },
        {
          reads: 'made',
          says: [
            'The town made {n} things yesterday on the sleep it had. Nobody knows what it could do on a whole night of it.',
            '{N} things were made in town yesterday, by people who could all have told you what time it was at two.',
            'Yesterday came to {n} things made. It is not bad, for a town that was woken up on the hour.',
          ],
        },
      ],
    },
    {
      custom: 'hour-called',
      name: 'The hour called all night',
      by: [
        { works: 'watch-house' },
        { trait: 'shy' },
        { stage: 'elder' },
        { trait: 'thrifty' },
        { trait: 'practical' },
      ],
      asks: {
        gruff: 'I do not want him to be quiet. I want him to be there, and I cannot see him from my bed.',
        warm: 'I like to wake at two and hear that it is two and nothing is the matter. I go straight back. It is the nicest part of the night.',
        quiet: 'If he stopped calling I would have to get up and look.',
      },
      gives:
        'Anybody on the hill can hear that somebody down here is up, and whoever cannot sleep has company.',
      costs: 'So can everybody who was asleep.',
      effects: [
        { key: 'threat', n: -15 },
        { key: 'friendship', n: 3 },
        { key: 'mood', n: -2 },
      ],
      seen: 'The watchman calls every hour from ten till three, with a bigger lantern.',
      book: 'Every hour from ten till three the town is told what time it is and that nothing is the matter. Some people sit up for it.',
      won: 'I will sleep through every one of them now. You will see.',
      lost: {
        gruff: 'Then I will sit up and count it myself.',
        warm: 'I shall miss him. I had got to thinking he said it to me.',
        quiet: 'I will leave a candle in the window. So that he knows somebody is in.',
      },
      facts: [
        {
          reads: 'friendless',
          says: [
            '{N} people in this town have no friend in it. There is one person who tells them, every night, that all is well.',
            '{A} has lived here {days} days and has no friend yet. At two in the morning somebody goes by and says that all is well. It is not nothing.',
            'There are {n} people here with nobody to say good night to them. He says it to all of them.',
          ],
        },
        {
          reads: 'raid',
          says: [
            'The last time anybody came over the hill it was {days} days ago, and {n} things went home with them.',
            'Some people came over the hill {days} days ago and took {n} things away. They had not been told that anybody was up.',
            '{N} things went over the hill {days} days ago. Nobody had called anything.',
          ],
        },
        {
          reads: 'lonely-house',
          says: [
            "The {family} house is {n} steps from anybody else's. It is a long way to wonder about a noise.",
            'The nearest neighbor to the {family} house is {n} steps off. They sleep better for knowing that somebody else does not.',
            'It is {n} steps from the {family} door to the next one. On a still night you can hear the hour from there.',
          ],
        },
        {
          reads: 'elders',
          says: [
            'There are {n} elders in town. They are awake at two in any case, and would like the company.',
            '{A} is usually awake at two. There are {n} elders in town, and it is a long time till breakfast. He breaks it up.',
            '{N} elders live here. They were always told the hour, when they were small, by somebody going past. They slept very well.',
          ],
        },
        {
          reads: 'stores-worth',
          says: [
            'What is in the stores this morning would cost you {coins}. It would cost somebody else a walk over the hill.',
            'The goods in the stores would fetch {coins} this morning. The door has a latch.',
            'The stores would fetch {coins}, all told. At night they are looked after by whoever happens to be awake.',
          ],
        },
        {
          reads: 'dark-lanterns',
          says: [
            '{N} lanterns stood dark last night. He walked past every one of them.',
            'There were {n} lanterns with nothing in them last night. A voice is cheaper than a candle.',
            "Last night {n} of the town's lanterns were out. It is a comfort to hear somebody in the dark who is supposed to be there.",
          ],
        },
        {
          reads: 'watch',
          says: [
            '{N} people in this town have agreed to be awake so that {m} need not be. One of them says so on the hour.',
            'There are {n} people in the Watch, and {m} in the town they are watching.',
            'The Watch is {n} strong. They would tell you it is plenty. They would tell you on the hour.',
          ],
        },
      ],
    },
  ],
};
