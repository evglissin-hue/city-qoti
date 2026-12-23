// The petitions about streets and lanes (petitions.ts says how they are written).
import type { PetitionDef } from './petitionTypes';

export const benches: PetitionDef = {
  id: 'benches',
  title: 'A bench where two people ask, or where it is planned',
  about: 'where the benches go',
  needs: ['benches'],
  sides: [
    {
      custom: 'bench-where-two-ask',
      name: 'A bench where two people ask',
      by: [
        { trait: 'romantic' },
        { stage: 'elder' },
        { trait: 'cheerful' },
        { trait: 'shy' },
        { trait: 'homebody' },
      ],
      asks: {
        gruff: 'My knees do not consult a plan.',
        warm: 'If two people want to sit down together, that is the survey. You may put your string away.',
        quiet:
          'There is a place by the wall where the sun comes at four. I have told one person. That makes two.',
      },
      gives:
        'Somewhere to sit wherever somebody wanted to, and the talk that comes of it. A new bench turns up every season.',
      costs: 'More to mend, including the silly ones.',
      effects: [
        { key: 'friendship', n: 8 },
        { key: 'draw', n: 3, where: { kind: 'sit' } },
        { key: 'upkeep', n: 9 },
      ],
      seen: 'A new bench each season, where two people asked for it.',
      book: 'If two people in {town} want to sit down together, there is a bench. It is usually there by the next season. The two people are usually still talking.',
      won: 'We have a place in mind. We have had it in mind for some time.',
      lost: {
        gruff: 'I will bring a bucket, and sit on that.',
        warm: 'Then we shall find one that they have planned, and squeeze up.',
        quiet: 'I will tell the other person. We can stand. We are used to it.',
      },
      facts: [
        {
          reads: 'by-and-friend',
          says: [
            '{By} has somebody in mind for the other end of the bench. It is {other}, who lives {n} steps away.',
            '{By} and {other} are the best of friends and live {n} steps apart. There is nothing to sit on in between.',
            "It is {n} steps from {by}'s door to {other}'s. They have been stopping in the middle, standing up.",
          ],
        },
        {
          reads: 'stood',
          says: [
            '{N} people stood about last night for want of somewhere to sit. They made it look like a choice.',
            'Last night {n} people in town could not find a seat. Nobody had thought of asking them where.',
            '{N} people spent some of last evening on their feet. They were not dancing.',
          ],
        },
        {
          reads: 'elders',
          says: [
            '{N} elders live here. They do not want a bench. They want to know that there is one.',
            'There are {n} elders in town, and each of them knows to the step how far it is to the next bench.',
            '{A} could get to the market and back, with a bench halfway. There are {n} elders who would say the same.',
          ],
        },
        {
          reads: 'seats',
          says: [
            'There are {n} seats in town for {m} people. Somebody has done the sum, and it was somebody standing.',
            '{M} people, {n} seats. It is like that game with the music, and it has been going on for some time.',
            'The town has {n} places to sit and {m} people. They have been very good about it.',
          ],
        },
        {
          reads: 'couples',
          says: [
            'There are {n} couples in town. A bench holds two. It is what it was invented for.',
            '{N} couples live here. Some of them met standing up, and would like to go on with it sitting down.',
            'There are {n} couples in this town, and every one of them has a place. Hardly any of the places has a bench.',
          ],
        },
        {
          reads: 'far-from-a-seat',
          says: [
            "From {a}'s door to the nearest seat is {n} steps. You could put it another way: {a} does not sit.",
            "The nearest bench to {a}'s house is {n} steps off. By the time you have got there you have earned it.",
            "It is {n} steps from {a}'s house to anywhere you can sit down. There is a wall. People have looked at the wall.",
          ],
        },
        {
          reads: 'friendless',
          says: [
            '{N} grown people here have no friend in town. You cannot sit next to somebody on nothing.',
            '{A} has been here {days} days, and knows nobody. The other end of a bench is a very good place to start.',
            'There are {n} people in town with nobody to sit with. It would help if there were somewhere to do it.',
          ],
        },
      ],
    },
    {
      custom: 'benches-by-plan',
      name: 'Benches where they are planned',
      by: [
        { trait: 'practical' },
        { works: 'builder' },
        { trait: 'artistic' },
        { trait: 'thrifty' },
        { trait: 'curious' },
      ],
      asks: {
        gruff:
          'Somebody will ask for one behind the brickworks. Then they will move away, and we will have a bench that faces a wall for ever.',
        warm: 'Let us put six good ones where everybody goes, and paint them, and be proud of them.',
        quiet: 'I drew a map of where people really sit. It is not where they say they sit.',
      },
      gives: 'Fewer benches, better kept, in the places people go.',
      costs: 'If you want to sit where nobody else does, bring a chair.',
      effects: [
        { key: 'upkeep', n: -9 },
        { key: 'draw', n: 4, where: { kind: 'meet' } },
        { key: 'friendship', n: -6 },
      ],
      seen: 'A small brass plate on every bench, with a number on it.',
      book: 'Every bench in {town} has a number and a reason. Number four is the one everybody means when they say the bench.',
      won: 'I have a map. I have had it with me the whole time.',
      lost: {
        gruff: 'There will be one facing a wall by summer. Mark my words.',
        warm: 'Then I shall go round and oil all of them. Somebody will have to, and I have the can.',
        quiet: 'I made a map. It does not matter. It was a good map.',
      },
      facts: [
        {
          reads: 'empty-places',
          says: [
            'Nobody sat at {where} last night. Somebody once thought that they would.',
            '{N} places in town have seats, and last night nobody sat in them. They were put there by somebody with a feeling.',
            "There were {n} places last night with seats out and nobody in them. Each of them was somebody's good idea.",
          ],
        },
        {
          reads: 'busiest-place',
          says: [
            '{N} people were at {where} last night, round {seats} seats. It is not a mystery where the next bench should go.',
            '{Where} had {n} people last night, and {seats} seats. You do not need to wait for two of them to ask.',
            'There are {seats} seats at {where}. Last night there were {n} people. That is a plan, if you draw a line round it.',
          ],
        },
        {
          reads: 'benches',
          says: [
            '{N} benches, and nobody has a list. There may be one we have all forgotten. It will be facing a wall.',
            'There are {n} benches in town already. Everybody can tell you where one of them is, and it is always the same one.',
            'The town has {n} benches. Somebody has to paint them, and has noticed how far apart they are.',
          ],
        },
        {
          reads: 'practical',
          says: [
            '{N} people in town are practical. Each of them has thought about where the benches should go, and they have all thought of the same place.',
            'If you asked the {n} practical people in this town you would get one answer. If you asked everybody else you would get benches.',
            'There are {n} practical people here. They have measured it. They were going to say.',
          ],
        },
        {
          reads: 'treasury',
          says: [
            'The town spends {cost} a day on keeping itself mended. Every bench is in that, including the ones that face the wrong way.',
            'There are {coins} in the box, and {cost} a day goes out of it on upkeep. A bench is cheap. It is cheap every single day.',
            'It costs {cost} a day to look after what the town has already. A new bench does not come with a painter.',
          ],
        },
        {
          reads: 'busiest-street',
          says: [
            'Nobody lives in the middle of {where}, so nobody will ask for a bench there. It is the busiest street in town.',
            '{Where} is the busiest street in town. A bench there would be warm all day.',
            'More people go down {where} than down any street in town. It has not asked for a bench. Streets do not sign petitions.',
          ],
        },
      ],
    },
  ],
};

export const carts: PetitionDef = {
  id: 'carts',
  title: 'Carts to the edge, or down the middle',
  about: 'who has the middle of the lane',
  needs: ['barrows'],
  sides: [
    {
      custom: 'carts-keep-to-the-edge',
      name: 'Carts keep to the edge',
      by: [
        { stage: 'elder' },
        { trait: 'shy' },
        { folk: 'hedgehog' },
        { trait: 'homebody' },
        { trait: 'romantic' },
      ],
      asks: {
        gruff: "I am not slow. I am in the road. There is a difference, and it is the cart's job to know it.",
        warm: 'If the carts keep to the edge there is a whole middle left over. Imagine what we would do with a middle.',
        quiet: 'I walk close to the wall at the moment. I know the wall very well.',
      },
      gives: 'A whole middle to stroll down and stop in, and a quieter one.',
      costs: 'Loads arrive when they arrive.',
      effects: [
        { key: 'noise', n: -2 },
        { key: 'draw', n: 5, where: { kind: 'walk' } },
        { key: 'friendship', n: 4 },
        { key: 'carting', n: -8 },
      ],
      seen: 'White stones set along the lanes, and the wheels kept to the far side of them.',
      book: 'Wheels keep to the edge. The middle is for walking, standing, and remembering what you came out for.',
      won: 'I am going to walk down the middle of it this evening. Slowly. With my hands behind my back.',
      lost: {
        gruff: 'I will keep my elbows in, then. That is as far as I go.',
        warm: 'Never mind. We had only got as far as the bandstand.',
        quiet: 'The wall and I will manage. We have got used to each other.',
      },
      facts: [
        {
          reads: 'elders',
          says: [
            '{N} elders use the lanes every day. They hear the cart. They are deciding.',
            'There are {n} elders in town. None of them is slow. Several of them are thinking.',
            'There are {n} elders here, and {a} in particular does not intend to be hurried.',
          ],
        },
        {
          reads: 'strollers',
          says: [
            '{N} people took a stroll last evening. A stroll is two people wide, and so is a cart.',
            '{N} people went for a walk last evening, for no reason. It is a good reason. It wants a bit of room.',
            'Last evening {n} people were out walking. They were not going anywhere, and they would like the middle of the road to do it in.',
          ],
        },
        {
          reads: 'children',
          says: [
            'The town has {n} children in it, and every one of them crosses the lane the same way, which is without deciding to.',
            'There are {n} children in town, and they play in the lane. A cart cannot tell a game when it sees one.',
            '{N} children live here. The middle of the road is where the ball goes.',
          ],
        },
        {
          reads: 'noisy-doors',
          says: [
            'There are {n} homes here where you have to wait for the road before you can finish a sentence.',
            '{N} front doors in town open onto a noise. Some of it is opinions. Most of it is wheels.',
            'At {n} doors in town you can hear what is being delivered, and to whom, and that it is late.',
          ],
        },
        {
          reads: 'wheels',
          says: [
            'For every barrow in town there are {each} people on foot. They have never held a meeting about it before.',
            'There are {n} barrows and carts in this town, and {m} people on foot. It is a question of who goes round whom.',
            '{M} people walk about this town, and {n} push something. It is the {n} you hear from.',
          ],
        },
        {
          reads: 'busiest-street',
          says: [
            'On {where}, which is the busiest street in town, people have learned to say hello over their shoulders.',
            '{Where} is the busiest street in town. It is where you meet people, if you are quick.',
            'Everybody goes down {where}. It is the busiest street we have, and there is nowhere on it to stand still.',
          ],
        },
      ],
    },
    {
      custom: 'carts-take-the-middle',
      name: 'Carts take the middle',
      by: [
        { works: 'cart-shed' },
        { works: 'porter' },
        { works: 'builder' },
        { works: 'grain-farm' },
        { trait: 'practical' },
      ],
      asks: {
        gruff:
          'A road is for getting things along. If you want to stand and talk there are benches. I brought the benches.',
        warm: 'Let me have the middle and I will be past you before you have finished being annoyed.',
        quiet: 'I ring a small bell. People say they did not hear it. I have not liked to get a bigger one.',
      },
      gives: 'Everything arrives sooner: bread, bricks and bad news.',
      costs: 'You hear it coming, and you do not stroll in front of it.',
      effects: [
        { key: 'carting', n: 10 },
        { key: 'building', n: 5 },
        { key: 'noise', n: 2 },
        { key: 'draw', n: -3, where: { kind: 'walk' } },
      ],
      seen: 'Two clean ruts down the middle of every lane, and a polish on the stones of every street.',
      book: 'Carts have the middle of the lane in {town}. They are sorry about the noise. They are three streets away by the time they have said so.',
      won: 'I will be so quick you will hardly know I was annoying.',
      lost: {
        gruff: 'The edge. That is where the nettles are. I see.',
        warm: 'I shall go slowly, then, and see everybody. I had been wondering who lives here.',
        quiet: 'That is all right. People might wave, if I am going slower.',
      },
      facts: [
        {
          reads: 'stuck-in-store',
          says: [
            'There is {good} in the storehouse and none on any shelf. It has {steps} steps to come, and it has to say excuse me for all of them.',
            'Nobody could buy {good} in town this morning. There is {good} in the storehouse, {steps} steps from the counter, behind some people who have stopped to chat.',
            '{Good}: {n} in the storehouse, none in any shop, {steps} steps between the two, and a good many people in the way being pleasant.',
          ],
        },
        {
          reads: 'sites',
          says: [
            '{Sites} short of something this morning. It has left the storehouse. It is behind somebody who has stopped to say hello.',
            '{Sites} held up for want of materials. They are coming. They are coming at the pace of whoever is in front.',
            '{Sites} waiting for materials this morning. You can see them from the scaffolding, in the middle distance, ringing a small bell.',
          ],
        },
        {
          reads: 'loads',
          says: [
            'Some {n} loads a day are pushed through this town. A walk does not go off. Fish does.',
            'About {n} loads a day cross this town. Everything you have touched today was one of them.',
            '{N} loads go through town in a day. Nobody who is out for a walk has ever been asked where they have got to.',
          ],
        },
        {
          reads: 'empty-larders',
          says: [
            '{N} kitchens were bare this morning. Nobody in them minds the noise of the wheels. They are listening for it.',
            '{N} larders in town were empty this morning. Dinner is on a barrow somewhere, going slowly round a conversation.',
            'There are {n} families with nothing in the house this morning. It is coming by barrow, and it has been told to mind its manners.',
          ],
        },
        {
          reads: 'haulers',
          says: [
            'There are {n} porters in town. {A} is one. You know the face. You have only ever seen it saying excuse me.',
            'It takes {n} people to carry for this town. They walk farther in a day than anybody out for a walk.',
            '{N} people push barrows here, from eight in the morning until you have had your supper. It was on the barrow.',
          ],
        },
        {
          reads: 'workplaces',
          says: [
            'There are {n} workshops and farms in town, and nothing in any of them got there by itself.',
            'The town has {n} places where things are made. None of them is where the things are wanted.',
            '{N} workshops and farms, and at the door of every one of them somebody is looking down the lane.',
          ],
        },
      ],
    },
  ],
};

export const oakOrLane: PetitionDef = {
  id: 'oak-or-lane',
  title: 'The old {tree}, or a wider lane',
  about: 'the old {tree} on {street}',
  needs: ['lane-tree', 'barrows'],
  sides: [
    {
      custom: 'old-tree-stays',
      name: 'The old {tree} stays',
      by: [
        { near: true, trait: 'romantic' },
        { folk: 'squirrel' },
        { near: true, stage: 'elder' },
        { trait: 'artistic' },
        { trait: 'green-fingered' },
        { near: true },
      ],
      asks: {
        gruff: 'It was here first. Nobody asks the lane to explain what it is for.',
        warm: 'Half of this town was proposed to under that {tree}. Some of us said yes. You cannot do that under a wider lane.',
        quiet:
          'There are four kinds of moss on the north side. I have told you because you looked as if you could keep it.',
      },
      gives:
        'Shade that people stop for, here and under every old tree in town, and somewhere for the birds.',
      costs: 'Every barrow in town goes round it, for ever.',
      effects: [
        { key: 'draw', n: 4, where: { by: 'tree' } },
        { key: 'wildlife', n: 10 },
        { key: 'carting', n: -6 },
      ],
      seen: 'A ring of flat stones laid at its foot, the right height for sitting on.',
      book: 'The lane goes round the {tree} on {street}, and so does everybody. It adds nine steps. Nobody has ever been able to say what they were in a hurry for.',
      won: 'It will not thank you. It will drop a twig on you, some time in the autumn. That is the same thing.',
      lost: {
        gruff: 'I will want the wood. Not for anything. I will just want it.',
        warm: 'I picked up a twig of it on the way in. I had a feeling.',
        quiet: 'I went and told it. It took it better than I did.',
      },
      facts: [
        {
          reads: 'tree-timber',
          says: [
            'There are {n} loads of timber in the {tree}, and a good many years. You can only get the timber out.',
            'Cut up, the {tree} would come to {n} loads of timber. A cottage takes {m}. You would have no tree, and not enough cottage to stand in.',
            'As timber the {tree} is worth {coins}. As an old {tree} nobody has ever been able to put a figure on it, and people have tried.',
          ],
        },
        {
          reads: 'guide',
          says: [
            'The Field Guide has {n} pages filled in so far. It is, if you think about it, a book about going the long way round.',
            "There are {n} finds in the town's Field Guide. Not one of them was made by widening anything.",
            '{N} pages of the Field Guide are filled in, every one of them by somebody standing still.',
          ],
        },
        {
          reads: 'tree-walkers',
          says: [
            'About {n} times a day somebody walks under the {tree}. Nobody has been charged for the shade.',
            'Some {n} times a day somebody goes by the {tree} and does not look up. You would notice if it were gone, though. That is the trouble with trees.',
            'The {tree} is gone past about {n} times a day. It has not once been in a hurry itself.',
          ],
        },
        {
          reads: 'by-tree',
          says: [
            "The {tree} is {n} steps from {by}'s bed. In a wind it is less.",
            '{By} lives {n} steps from the {tree}. They see more of each other than most married people.',
            "It is {n} steps from {by}'s door to the {tree}. {By} has a favorite side of it.",
          ],
        },
        {
          reads: 'tree-next',
          says: [
            'The next grown tree is {n} steps off. A bird could do it, but it would want a reason.',
            'After this one, the nearest tree of any size is {n} steps away. That is a long way to carry a conversation in the sun.',
            'It is {n} steps from the {tree} to the next good tree. They have been looking at each other over the roofs for years.',
          ],
        },
        {
          reads: 'under-trees',
          says: [
            '{N} people spent part of last evening under one old tree or another. Nobody has ever gone out of their way to sit under a lane.',
            'Last night {n} people in town chose somewhere with a tree over it. They had the whole sky to pick from.',
            '{N} people sat out under old trees last night. If you asked them why, they would look at you, and then up.',
          ],
        },
        {
          reads: 'tree-homes',
          says: [
            '{N} families live near enough to the {tree} to hear it in a wind. None of them has ever asked it to stop.',
            '{N} homes stand within a few steps of the {tree}. It is how they tell visitors which street.',
            '{N} families have the {tree} outside the window. It is the one neighbor none of them has ever quarreled with.',
          ],
        },
      ],
    },
    {
      custom: 'lane-widened',
      name: 'The lane made wider',
      by: [
        { works: 'porter' },
        { works: 'cart-shed' },
        { works: 'builder' },
        { trait: 'practical' },
        { works: 'grain-farm' },
        { trait: 'thrifty' },
      ],
      asks: {
        gruff:
          'I have gone round that {tree} with a full barrow every day since I came. I worked it out. It comes to eleven miles of {tree}.',
        warm: 'It is a lovely {tree}. It is a lovely {tree} in the middle of the road. I would gladly visit it somewhere else.',
        quiet:
          'My barrow went over there, with eggs in. People were very kind about it, which I found I minded.',
      },
      gives: 'Loads go straight through, and the builders stop standing about waiting for them.',
      costs: 'The {tree} comes down, and the shade with it.',
      effects: [
        { key: 'carting', n: 8 },
        { key: 'building', n: 5 },
        { key: 'draw', n: -3, where: { by: 'tree' } },
        { key: 'wildlife', n: -8 },
      ],
      seen: 'A sanded stump at the edge of the lane, and two barrows stopped side by side, because they can.',
      book: 'Two barrows can pass on {street} now. They generally stop, so as to say so. The stump has been sanded, and is used for putting things down on.',
      won: 'I am sorry about it. I want that written down. Now mind your feet.',
      lost: {
        gruff: 'Round it is. I know the way.',
        warm: 'I shall say good morning to it, then, as we are going to be seeing so much of each other.',
        quiet: 'That is all right. I will put the eggs on the other side.',
      },
      facts: [
        {
          reads: 'sites',
          says: [
            '{Sites} waiting for materials this morning. They are on their way. They are going round a tree.',
            '{Sites} held up this morning. Ask the builders what they are waiting for, and they will point down the lane.',
            '{Sites} short of something this morning. The something has left the storehouse. It has met the {tree}.',
          ],
        },
        {
          reads: 'grown-trees',
          says: [
            'There are {n} full-grown trees within a walk of the Town Hall. This is the one that is in the way.',
            'The town has {n} grown trees about it. It would have {m}, and a road.',
            'Count the grown trees round the town and you get to {n} before you get tired. Only one of them is standing in the lane.',
          ],
        },
        {
          reads: 'haulers',
          says: [
            '{N} people in town carry things for a living. The {tree} has never carried anything.',
            'There are {n} porters in town. Between them they have gone round the {tree} more times than anybody has counted, except {a}, who has.',
            'It takes {n} people to fetch and carry for this town, and two hands each. Not one of those hands is free to hold back a branch.',
          ],
        },
        {
          reads: 'loads',
          says: [
            'About {n} loads a day cross this town. If the {tree} costs each of them a minute, that is {n} minutes, and the {tree} does not even sell anything.',
            'About {n} loads a day are carried through town, by hand, round corners. Nobody who says that it is good for them has one.',
            "{N} loads of one thing and another cross the town in a day. Every one of them is somebody's afternoon.",
          ],
        },
        {
          reads: 'street-busy',
          says: [
            '{Street} is the {rank} street in town. It is also the only one you have to breathe in for.',
            'Of all the streets in town {street} is the {rank}. The {tree} is not on any of the others.',
            '{Street} is the {rank} street we have, and the narrowest, at one particular spot.',
          ],
        },
        {
          reads: 'stuck-in-store',
          says: [
            'Nobody could buy {good} in town this morning. There is {good} in the storehouse, {steps} steps from the counter.',
            '{Good}: {n} in the storehouse this morning, none in any shop, and {steps} steps between the two. It is not a long way. It is a slow one.',
            'There is {good} in the storehouse and none on any shelf in town. The way between them is {steps} steps, going round things.',
          ],
        },
        {
          reads: 'by-work-tree',
          says: [
            '{By} works {n} steps from the {tree}. They have met.',
            '{By} works {n} steps from the {tree}, and has apologized to it more than once, out of habit.',
            'The {tree} stands {n} steps from where {by} works. You get to know a thing when you have gone round it that often.',
          ],
        },
      ],
    },
  ],
};

export const snow: PetitionDef = {
  id: 'snow',
  title: "Your own step, or the hall's shovel",
  about: 'who clears the snow',
  needs: [],
  seasons: [2, 3],
  sides: [
    {
      custom: 'own-step',
      name: 'Everybody clears their own step',
      by: [{ trait: 'sporty' }, { trait: 'cheerful' }, { trait: 'thrifty' }, { trait: 'generous' }],
      asks: {
        gruff: 'I have a step. I have a shovel. I do not need the two of them introduced by a committee.',
        warm: 'It is the only morning of the year we are all out of doors at once. I have met half my friends over a shovel.',
        quiet:
          "I do the old people's step before they are up. They think it is the wind. I would be sorry to have that taken off me.",
      },
      gives: 'Everybody out at once with a shovel and something to say, and no bill for it.',
      costs: "The lane between the steps is nobody's, and stays white.",
      effects: [
        { key: 'friendship', n: 6 },
        { key: 'upkeep', n: -4 },
        { key: 'snow', n: 30 },
      ],
      seen: 'After snow, every doorstep swept to the road, and here and there a snowman.',
      book: 'When it snows in {town} everybody clears their own step, and then, because they are out, the next one. It takes till noon. Nobody minds.',
      won: 'I will start before it is light. You will not see me.',
      lost: {
        gruff: 'I will do it anyway. They can sweep round me.',
        warm: 'I shall have to think of another reason to be out at six with a shovel. I will.',
        quiet: 'They will think the wind has stopped liking them.',
      },
      facts: [
        {
          reads: 'neighbors-not-friends',
          says: [
            '{A} and {other} have lived next door to each other for {days} days, and are not friends. It has not snowed enough.',
            'In {days} days of living next door, {a} and {other} have not got as far as first names. Give them a cold morning and two shovels.',
            '{A} and {other} have been neighbors for {days} days. They have never had a reason to lean on a shovel at the same time.',
          ],
        },
        {
          reads: 'old-alone',
          says: [
            'There are {n} houses in town with only elders in them. Somebody does their step. They think it is the wind.',
            'In {n} houses the only people are elders. The hall would put them on a list. A neighbor puts the kettle on.',
            '{N} homes here have nobody young in them. Their steps have been clear every morning it has snowed. Nobody has said anything.',
          ],
        },
        {
          reads: 'friendless',
          says: [
            '{N} grown people here have no friend in town. Nobody ever made one by having their snow taken away.',
            'There are {n} people here with nobody to talk to. A shovel is a thing you can lean on while you think what to say.',
            '{A} has been here {days} days and knows nobody. There is nothing like a white street for finding out who is on it.',
          ],
        },
        {
          reads: 'treasury',
          says: [
            'The town spends {cost} a day already. Snow is free, and so is shifting it.',
            'Keeping the town costs {cost} a day. Nobody has ever sent a bill for their own step.',
            'There are {coins} in the box. None of it needs to go on what a person can do in slippers before breakfast.',
          ],
        },
        {
          reads: 'sporty',
          says: [
            '{N} people in this town run for pleasure. Give one of them a shovel and stand back.',
            'There are {n} people here who take exercise on purpose. Snow is wasted on the rest of us.',
            '{N} people in town are never happier than when a thing is heavy and out of doors.',
          ],
        },
        {
          reads: 'doors',
          says: [
            '{N} front steps in town, and each is about four good shovels. It is a long way from being a job for a committee.',
            'There are {n} doorsteps in town. That is {n} people with a shovel and something to say.',
            'The town has {n} front doors. If everybody looks after a yard of snow, that is most of the places anybody wants to get out of.',
          ],
        },
      ],
    },
    {
      custom: 'snow-by-the-hall',
      name: 'The hall clears the snow',
      by: [
        { stage: 'elder' },
        { works: 'porter' },
        { works: 'cart-shed' },
        { trait: 'shy' },
        { trait: 'practical' },
        { trait: 'homebody' },
      ],
      asks: {
        gruff: 'My step is clear. So is yours. It is the quarter mile in between I was hoping to use.',
        warm: 'The hall has the big shovel. I have seen it. It has never been out.',
        quiet: 'I did not go out for four days. Nobody asked, and I did not say.',
      },
      gives: 'Every lane clear by eight, for feet and for wheels.',
      costs: 'Shovels, sand and wages, all year round, for six days of snow.',
      effects: [
        { key: 'snow', n: -50 },
        { key: 'upkeep', n: 8 },
      ],
      seen: 'After snow the lanes are swept bare, with the snow banked along the sides.',
      book: 'The hall clears the snow. It owns nine shovels and a list, and the lanes are open by eight. You may still do your own step, if you like to be ahead of the list.',
      won: 'I shall go out on the very first morning, and come back again. Just to have done it.',
      lost: {
        gruff: "A quarter of a mile of somebody else's snow. I will see you in the spring.",
        warm: 'Then I shall knock on the wall, and you can tell me the news through it.',
        quiet: 'It is all right. I had got a lot of reading done.',
      },
      facts: [
        {
          reads: 'cold-last-winter',
          says: [
            'Last winter there were {n} cold houses in town. Every one of them had a very tidy step.',
            'Last winter {n} homes went a whole day without a fire. Wood does not walk.',
            '{N} families were cold for a day last winter. There was wood in the valley. There was also snow in it.',
          ],
        },
        {
          reads: 'well-walk',
          says: [
            'The {family} family walk {n} steps for water. Their own step is the first of them. It is the others they would like a word about.',
            'It is {n} steps from the {family} house to the well, with a bucket. In snow it comes to {m}.',
            'From the {family} door to the well is {n} steps. In snow a step counts as a step and a third.',
          ],
        },
        {
          reads: 'lanes',
          says: [
            'There are {n} paces of lane in this town, and {m} front steps. The steps would all be beautiful.',
            'The town has {n} paces of road. Nobody lives in most of it.',
            'If everybody clears their own step, that is {m} steps clear, and {n} paces of lane that are not.',
          ],
        },
        {
          reads: 'haulers',
          says: [
            '{N} people push barrows here. It is no use telling a wheel that the doorstep is lovely.',
            'There are {n} porters in town. In snow they go slower, and so does supper.',
            '{N} people carry this town about on wheels. A barrow does not use the step.',
          ],
        },
        {
          reads: 'elders',
          says: [
            'There are {n} elders in town. A shovel weighs the same for everybody.',
            '{N} elders live here, and they will all do their own step, if you let them. That is the difficulty.',
            'There are {n} elders here who would be out at six with a shovel, to show that they could. It would be a kindness to get there first.',
          ],
        },
        {
          reads: 'old-alone',
          says: [
            'There are {n} houses here with only elders in them. When it snows they stay in. They do not mention it.',
            'In {n} houses the only people are elders. The snow comes to them at the same depth.',
            '{N} homes have only elders in them. A list is not a warm thing, but it does get to everybody.',
          ],
        },
        {
          reads: 'loads',
          says: [
            'About {n} loads a day cross this town. You can clear your step for them. They would like the rest of it.',
            '{N} loads a day go through town on wheels, and wheels have never once been delighted by snow.',
            'Some {n} loads a day have to get from one end of town to the other. A doorstep is about a third of a barrow long.',
          ],
        },
      ],
    },
  ],
};

export const washing: PetitionDef = {
  id: 'washing',
  title: 'Washing across the street, or round the back',
  about: 'the washing on {street}',
  needs: ['facing-homes'],
  sides: [
    {
      custom: 'washing-across',
      name: 'Washing across the street',
      by: [
        { near: true, folk: 'mouse' },
        { near: true, trait: 'cheerful' },
        { near: true, trait: 'generous' },
        { near: true },
        { trait: 'cheerful' },
      ],
      asks: {
        gruff: 'That is where the sun is. I did not put it there.',
        warm: 'You cannot be on bad terms with somebody who has the other end of your line.',
        quiet:
          'It is the only time I ever speak to the house opposite. I would be sorry if it were put round the back.',
      },
      gives: 'A line between two windows: a friendship with pegs on.',
      costs: 'Visitors form opinions about your nightshirts.',
      effects: [
        { key: 'friendship', n: 10 },
        { key: 'guests', n: -8 },
        { key: 'draw', n: -3, where: { kind: 'walk' } },
      ],
      seen: "Lines from window to window, and on a fine morning the whole street's washing on them.",
      book: "On a fine morning you walk down {street} under everybody's sheets. It is like being told a secret by the whole street at once.",
      won: 'I shall go home and iron. People will be looking.',
      lost: {
        gruff: 'I will put a line round the back. I will not enjoy it.',
        warm: 'We shall just have to find something else to hold the two ends of.',
        quiet: 'I expect I could just go across and knock.',
      },
      facts: [
        {
          reads: 'street-strangers',
          says: [
            '{N} families live on {street}, on two sides, like a game nobody has started.',
            'There are {n} families on {street}, and not one of them has a friend on the other side. It is not a wide street.',
            'Nobody on {street} is friends with anybody across it. They have waved. It has not led to anything.',
          ],
        },
        {
          reads: 'street-friends',
          says: [
            '{A} and {other} live across {street} from each other, and are friends. That is one line up already.',
            '{A} and {other} are friends, and have {street} between them. They have been making do with shouting.',
            '{A} is friends with {other}, over the way. It is the one thing on {street} that already goes straight across.',
          ],
        },
        {
          reads: 'street-family',
          says: [
            'The {family} family are {n} in one house on {street}. It is not washing. It is weather.',
            'There are {n} people in the {family} house on {street}. Consider the socks.',
            '{N} people live in the {family} house on {street}, and all of them own a shirt. It has to go somewhere.',
          ],
        },
        {
          reads: 'drying-day',
          says: [
            'It is fine this morning. Round the back it is fine from about four.',
            'There is sun on {street} this morning. There is also sun round the back of it, in summer, if you lean.',
            'This is a drying day. There are not many, and nobody on {street} is thinking of anything else.',
          ],
        },
        {
          reads: 'street-people',
          says: [
            'There are {n} people on {street} and one sun. It comes down the middle.',
            '{N} people live on {street}. Allow two socks each.',
            '{Street} has {n} people on it. You could hang all of their sheets end to end, and one day somebody will.',
          ],
        },
        {
          reads: 'street-doors',
          says: [
            'On {street} there are {n} houses with another house straight across from them. They might as well hold hands.',
            '{N} houses on {street} look straight at another one. It would be odd not to speak.',
            "From {n} of the houses on {street} you look out of your kitchen and into somebody else's. One of you has to be the first to wave.",
          ],
        },
      ],
    },
    {
      custom: 'washing-behind',
      name: 'Washing round the back',
      by: [
        { near: true, trait: 'artistic' },
        { near: true, trait: 'bookish' },
        { near: true, trait: 'shy' },
        { near: true, trait: 'grumpy' },
        { works: 'shop' },
        { trait: 'artistic' },
        { trait: 'shy' },
      ],
      asks: {
        gruff: 'I opened my window on Tuesday and was struck by a wet sheet. It was not even a good sheet.',
        warm: 'We have such a pretty street. I would love to see the far end of it.',
        quiet: 'I know a great deal about my neighbors now. I did not ask to.',
      },
      gives: 'A street you can see down, which people walk for its own sake.',
      costs: 'Fewer words over fewer pegs.',
      effects: [
        { key: 'draw', n: 4, where: { kind: 'walk' } },
        { key: 'guests', n: 8 },
        { key: 'friendship', n: -6 },
      ],
      seen: 'A clear street, with a window box where each line used to end.',
      book: 'The washing on {street} goes round the back. You can see from one end of the street to the other, and at the far end, if you are lucky, somebody is doing the same.',
      won: 'I will buy them all a drink. When the sheets are down.',
      lost: {
        gruff: 'Then I shall duck.',
        warm: 'At least I shall know everybody is clean.',
        quiet: 'I will try not to learn anything else.',
      },
      facts: [
        {
          reads: 'against-off-street',
          says: [
            '{Against} would like the washing to hang across {street}. {Against} does not live on {street}.',
            'It may help to know that {against} lives {n} steps from {street}, and does not have to walk under it.',
            "{Against} is very keen on washing across {street}. {Against}'s own window is {n} steps from there.",
          ],
        },
        {
          reads: 'street-shops',
          says: [
            'There are {n} shops on {street}. A customer who has been hit in the face by a sheet does not stop to look in the window.',
            '{Street} has {n} shops with painted signs. You can read most of them, if you duck.',
            '{N} shops look out on {street}. On a fine morning they look out on pillowcases.',
          ],
        },
        {
          reads: 'street-shy',
          says: [
            '{N} people on {street} are shy. Their nightshirts are, too.',
            'There are {n} shy people living on {street}. They would rather you did not know about the patch.',
            '{N} of the people on {street} would sooner not be looked at. It is worth asking how they feel about their stockings.',
          ],
        },
        {
          reads: 'street-walkers',
          says: [
            'Somebody goes down {street} about {n} times a day. That is a great many people to have met your stockings.',
            'About {n} times a day somebody comes along {street} with something better to look at than a sheet. It is behind the sheet.',
            '{Street} is walked down some {n} times a day, mostly by people looking up. They have to.',
          ],
        },
        {
          reads: 'street-length',
          says: [
            '{Street} is {n} steps from end to end. On a washday you have to take that on trust.',
            'There are {n} steps of {street}. On a drying day you see about four of them.',
            "From one end of {street} to the other is {n} steps. It would make a very good view, with nobody's vest in it.",
          ],
        },
        {
          reads: 'street-charm',
          says: [
            'Of the {m} streets in town {street} is the {rank}, going by the look of it. You would want to be able to see it.',
            'People say {street} is the {rank} street we have. They are going by the bit you can see.',
            '{Street} is the {rank} street in town, and there are {m}. That is with the pillowcases counted.',
          ],
        },
        {
          reads: 'guests',
          says: [
            'There are {n} guests at the inn. They walk about. They look up.',
            'The inn has {n} guests this morning. They came for the view, and they were told that there was one.',
            '{N} strangers are staying in town this morning. They will write to somebody about it. It is a question of whether it is about pillowcases.',
          ],
        },
        {
          reads: 'street-people',
          says: [
            '{N} people live on {street}. You could tell most of them by their bloomers, and you ought not to be able to.',
            'There are {n} people on {street}, and every one of them has something they would rather dry in private.',
            '{Street} has {n} people on it. They are very nice people. That is a great many vests.',
          ],
        },
      ],
    },
  ],
};
