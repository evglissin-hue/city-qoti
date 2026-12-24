// The petitions about farms, trees and water (petitions.ts says how they are written).
import type { PetitionDef } from './petitionTypes';

export const hens: PetitionDef = {
  id: 'hens',
  title: 'Hens in the lanes, or behind a fence',
  about: 'where the hens may go',
  needs: ['farm'],
  sides: [
    {
      custom: 'hens-in-the-lanes',
      name: 'Hens in the lanes',
      by: [
        { trait: 'cheerful' },
        { works: 'dairy' },
        { trait: 'generous' },
        { works: 'grain-farm' },
        { trait: 'sweet-tooth' },
        { stage: 'elder' },
      ],
      asks: {
        gruff:
          'You cannot teach a hen about property. I have tried. She knew what I meant and she did not care.',
        warm: 'A hen in the lane is company. She has views, she walks you home, and now and then she leaves you an egg and says nothing about it.',
        quiet:
          'I was afraid of most things until I was followed home by a hen. It is hard to go on being afraid after that.',
      },
      gives: 'Company in every lane, an egg where you least expect one, and a reason to stop and talk.',
      costs: 'Barrows wait for hens. Lettuces do not survive them.',
      effects: [
        { key: 'friendship', n: 6 },
        { key: 'mood', n: 2 },
        { key: 'carting', n: -4 },
        { key: 'crops', n: -6 },
      ],
      seen: 'Hens about the lanes all day, going nowhere in particular.',
      book: 'The hens have the freedom of the lanes. They were not told, but they have been behaving as though they knew.',
      won: 'They will be so pleased. They will not show it.',
      lost: {
        gruff: 'A hen behind a fence is only a noise.',
        warm: 'I will go and explain it to them. One at a time. They get upset in groups.',
        quiet: 'She used to walk me to the well. I will miss that.',
      },
      facts: [
        {
          reads: 'friends-not-met',
          says: [
            '{A} and {other} are friends, and have not stopped to talk in {days} days. Nobody stops for nothing. People stop for a hen.',
            'It is {days} days since {a} and {other}, who are friends, last spoke. They want something in the road.',
            '{A} and {other} have not met for {days} days, and they like each other. They could do with something to both look at.',
          ],
        },
        {
          reads: 'same-breakfast',
          says: [
            '{N} families have had the same breakfast three days running. An egg would be news.',
            'The {family} family have had nothing but {food} for three days. They have not complained. They have stopped mentioning it.',
            'In {n} houses this morning, breakfast is whatever breakfast was yesterday. You cannot say that of a house with a hen in it.',
          ],
        },
        {
          reads: 'children',
          says: [
            '{N} children live here. Every one of them has a favorite hen, and it is the same hen.',
            'There are {n} children in town. Ask any one of them about the hens. Do not ask all of them.',
            'Not one of the {n} children in this town has ever walked past a hen without saying something to it.',
          ],
        },
        {
          reads: 'quiet-street',
          says: [
            'Somebody goes down {where} about {n} times a day. One hen would double it.',
            'There are streets in this town where nothing happens. {Where} is gone down {n} times a day. A hen would be an event.',
            '{Where} is gone down {n} times a day, mostly by people who live on it. It could do with somebody looking in.',
          ],
        },
        {
          reads: 'friendless',
          says: [
            'There are {n} people in town with nobody to walk home with. A hen will do it for a crust.',
            '{A} has been here {days} days and has nobody to talk to yet. A hen is not much of a talker. It is a way of starting.',
            '{N} grown people here have no friend in town. A hen would not count. It would help.',
          ],
        },
        {
          reads: 'cross',
          says: [
            '{N} people in town got up cross this morning. It is very hard to be cross at a hen. People have tried.',
            'There are {n} people in a poor mood this morning. Nobody has thought of sending them a hen.',
            '{N} people here are out of sorts today. Somebody ought to walk down the lane in front of them and look back.',
          ],
        },
        {
          reads: 'farms',
          says: [
            'There are {n} farms in town, and the hens belong to all of them. They have never agreed with that.',
            'The nearest farm is {steps} steps from the Town Hall. That is no distance for a hen with something on its mind.',
            '{N} farms keep hens here. The hens have seen the lanes over the gate, and they have views.',
          ],
        },
      ],
    },
    {
      custom: 'hens-behind-fences',
      name: 'Hens behind a fence',
      by: [
        { works: 'market-garden' },
        { trait: 'green-fingered' },
        { works: 'porter' },
        { trait: 'practical' },
        { trait: 'grumpy' },
      ],
      asks: {
        gruff: 'I planted forty lettuces. The hens planted nothing, and had forty lettuces.',
        warm: 'I am very fond of the hens. I was fond of the beans, too, and the hens knew it.',
        quiet:
          'One of them comes in by the kitchen window. We have never discussed it. It has gone on too long now to raise.',
      },
      gives: 'Gardens that keep what is planted in them, and a clear road.',
      costs: 'The lanes are quieter, and not in the good way.',
      effects: [
        { key: 'crops', n: 7 },
        { key: 'carting', n: 4 },
        { key: 'friendship', n: -5 },
        { key: 'draw', n: -2, where: { kind: 'walk' } },
      ],
      seen: 'A wattle run beside every farm, with hens looking out of it.',
      book: 'Every farm has a wattle fence, and every fence has a gap in it that a hen knows about. On the whole the lettuces are winning.',
      won: 'I shall plant forty more. I shall plant forty-one.',
      lost: {
        gruff: 'Then I am planting thistles.',
        warm: 'I suppose I could grow things they do not like. I will have to find out what that is.',
        quiet: 'I will leave the window open, then. It is easier for both of us.',
      },
      facts: [
        {
          reads: 'against-farms',
          says: [
            'The hens come from {work}, and so does {against}. Only one of them wipes their feet.',
            '{Against} works at {work}. You will find the hens there. You will find them everywhere.',
            '{Against} works at {work}, which is where the hens are from. You might ask whose lettuces they had for lunch.',
          ],
        },
        {
          reads: 'gardens',
          says: [
            '{N} gardens grow vegetables here. To a hen that is {n} shops with nobody behind the counter.',
            'There are {n} gardens in town growing things to eat, and not one fence between them that a hen respects.',
            'The town has {n} vegetable gardens. The hens have been round all of them. It is called a tour.',
          ],
        },
        {
          reads: 'food-days',
          says: [
            'There is food in the town for {n} days. A hen does not plan that far ahead.',
            'At the rate people eat there is enough put by for {n} days. At the rate hens eat, nobody has liked to work it out.',
            'The shelves and stores come to {n} days of food. That is {n} days of everybody being reasonable, and nobody has told the hens.',
          ],
        },
        {
          reads: 'vegetables',
          says: [
            'The gardens brought in {n} vegetables yesterday. The hens have seen the list.',
            "Yesterday's picking was {n} vegetables. That is after the hens had had theirs.",
            '{N} vegetables came out of the ground yesterday. Nobody has asked a hen how many there should have been.',
          ],
        },
        {
          reads: 'haulers',
          says: [
            '{N} people in town push barrows for a living. You cannot steer a barrow round a hen. The hen is going that way too.',
            'There are {n} porters here, and every one of them has stopped for a hen and been looked at as if it were their fault.',
            'A barrow takes six steps to stop. A hen takes none to change her mind. There are {n} barrows out most days.',
          ],
        },
        {
          reads: 'green-fingers',
          says: [
            'There are {n} pairs of green fingers in town. They all know which hen it was.',
            '{A} talks to the tomatoes. It is not easy with a hen in the conversation. There are {n} gardeners like that in town.',
            '{N} people here are good with plants. It means they notice.',
          ],
        },
        {
          reads: 'made',
          says: [
            'The town grew or made {n} things yesterday. Not one of them was made by a hen, whatever you may be told about eggs.',
            '{N} things were turned out here yesterday, by people who all had to look where they were putting their feet.',
            "Yesterday's work came to {n} things. It would have been a few more, but there was a hen on one of them.",
          ],
        },
      ],
    },
  ],
};

export const orchard: PetitionDef = {
  id: 'orchard',
  title: "Everybody's orchard, or the keeper's",
  about: 'who may pick the fruit',
  needs: ['orchard'],
  sides: [
    {
      custom: 'orchard-for-all',
      name: "Everybody's orchard",
      by: [
        { trait: 'generous' },
        { trait: 'sweet-tooth' },
        { folk: 'squirrel' },
        { trait: 'cheerful' },
        { trait: 'curious' },
      ],
      asks: {
        gruff: 'It is an apple. It fell on my side. I do not see what there is to write down.',
        warm: 'Let the children have the low branches. They have had them every year anyway, and this way nobody has to run.',
        quiet: 'I only ever take the one. I would like to take it with my head up.',
      },
      gives: 'Fruit for whoever is passing, and people under the trees of an evening.',
      costs: 'A lighter picking. There is no use asking who.',
      effects: [
        { key: 'mood', n: 2 },
        { key: 'draw', n: 3, where: { by: 'tree' } },
        { key: 'crops', n: -8 },
      ],
      seen: 'The gate off its hinges, and baskets out under the trees for whoever wants one.',
      book: 'The orchard belongs to whoever is in it. The low branches are for the children, the high ones for the tall, and the ones in the middle for whoever thinks nobody is looking.',
      won: 'I am going there now. I shall walk in at the front. I have never seen it from the front.',
      lost: {
        gruff: 'I know where the wall is low. I am only saying that I know.',
        warm: 'I shall ask, then. I shall ask so nicely, and so often.',
        quiet: 'I will wave at it as I go past.',
      },
      facts: [
        {
          reads: 'orchard-child',
          says: [
            "The nearest child to the orchard is {a}, who sleeps {n} steps from it. That is about an hour's resolve.",
            '{A} sleeps {n} steps from the apple trees, and is a child. You may put up what gate you like.',
            "It is {n} steps from {a}'s bed to the orchard. {A} could tell you that, too, and would look surprised to be asked.",
          ],
        },
        {
          reads: 'fruit-price',
          says: [
            'An apple costs {coins} by the time it has been picked, carried, stored and thought about. It was free when it fell.',
            'The price of fruit this morning is {coins}. The wasps have never paid it.',
            'Fruit is {coins} at the stall this morning. On the ground it is nothing at all.',
          ],
        },
        {
          reads: 'children',
          says: [
            'There are {n} children in town, and not one of them has ever eaten an apple, if you ask.',
            '{N} children live here. They all know which tree.',
            'There are {n} children in this town. That is the number of people who will be up that tree either way.',
          ],
        },
        {
          reads: 'fruit-in-store',
          says: [
            'The stores hold {n} fruit this morning. Nobody could tell you if it were {m}.',
            '{N} fruit in the stores, all counted. The ones in the grass have never been counted, and have never been wasted either.',
            'There are {n} apples and pears put by. The town can afford to drop one.',
          ],
        },
        {
          reads: 'sweet-tooths',
          says: [
            '{N} people in this town think about pudding before lunch. Let them have an apple.',
            '{N} people here have a sweet tooth. Fruit is the least that can be done about it.',
            'There are {n} people in town with a sweet tooth. An apple by the lane has saved many of them from worse.',
          ],
        },
        {
          reads: 'same-breakfast',
          says: [
            'In {n} houses the breakfast has not changed for three days. Nobody there is asking for much. A pear.',
            'The {family} family have lived on {food} for three days. They can see the orchard from the lane.',
            '{N} families have had the same breakfast three days running. An apple would be an occasion.',
          ],
        },
      ],
    },
    {
      custom: 'orchard-kept',
      name: "The keeper's orchard",
      by: [{ works: 'orchard' }],
      asks: {
        gruff: 'I prune it in the snow. I have not noticed everybody in the snow.',
        warm: 'Ask me and I will fill your apron. It is the not asking.',
        quiet: 'I know each of those trees. I can tell when one of them has been leaned on.',
      },
      gives: 'An orchard somebody minds, which is an orchard that bears.',
      costs: 'A gate, a latch, and children on the wrong side of it.',
      effects: [
        { key: 'crops', n: 8 },
        { key: 'making', n: 3 },
        { key: 'mood', n: -2 },
      ],
      seen: 'A gate with a latch, and a painted board: very polite, and very clear.',
      book: 'The orchard has a gate, and the gate has a latch, and you have only to ask. Nobody has been refused yet. A good many have been given a lecture on grafting first.',
      won: 'Come by in the autumn. I will fill your apron. But come by the gate.',
      lost: {
        gruff: 'Then everybody can prune it.',
        warm: 'Well, take the ripe ones. And mind the old one by the wall, she does not like to be climbed.',
        quiet: 'I will leave the ladder out. Otherwise they will climb, and the branches are tired.',
      },
      facts: [
        {
          reads: 'by-worked',
          says: [
            '{By} has put {n} days into that orchard. Everybody else has put in a hand, in the autumn, over the wall.',
            '{By} has worked among those trees for {n} days. The trees could not tell you about anybody else.',
            'That is {n} days {by} has spent in the orchard, and not one of them under a tree with a book.',
          ],
        },
        {
          reads: 'no-fruit',
          says: [
            'It is {season}, and there is nothing in the orchard but work. Nobody has asked to share it.',
            'There is not one apple on the trees this morning. It is the best time to decide about them. Nobody has their mouth full.',
            'The trees are bare of fruit just now. You will notice that nobody is climbing the wall.',
          ],
        },
        {
          reads: 'children',
          says: [
            'There are {n} children in town, and a low branch bears one child. It does not bear two. This is known.',
            'An unripe apple is a stomach ache with a stalk. There are {n} children in town.',
            'There are {n} children in this town, and they are not going to wait until it is ripe.',
          ],
        },
        {
          reads: 'fruit-picked',
          says: [
            "Yesterday's picking was {n}. The trees remember it as more.",
            '{N} fruit were picked yesterday. That is the number that reached the basket.',
            'The pickers brought in {n} yesterday, and counted the gaps on the way out.',
          ],
        },
        {
          reads: 'orchard-hands',
          says: [
            "The orchard is {n} people's whole living. It is everybody else's short cut.",
            '{N} people look after the orchard, in the snow as well. Nobody has ever helped themselves to that.',
            "It takes {n} people to bring the fruit in. It would take one more, if it were everybody's, to say who had had it.",
          ],
        },
        {
          reads: 'cider',
          says: [
            "{N} mugs of cider went at {place} last night. Every one of them was somebody's apples.",
            'They drank {n} mugs of cider at {place} last night. You cannot press an apple that has been eaten on the wall.',
            "Last night's cider came to {n} mugs. It starts with a gate.",
          ],
        },
        {
          reads: 'fruit-eaten',
          says: [
            'The town ate {n} fruit yesterday, and paid for every one. As far as anybody knows.',
            '{N} fruit were eaten in town yesterday. Somebody pruned for each of them.',
            'Yesterday the town got through {n} fruit. None of it came off a branch that had been swung on.',
          ],
        },
        {
          reads: 'made',
          says: [
            'The town grew and made {n} things yesterday. Every one of them belonged to somebody until it was sold. It is how there came to be {n}.',
            '{N} things were grown or made in town yesterday, by people who expected to find them there in the morning.',
            'Yesterday came to {n} things. Nobody has suggested that the cheese belongs to whoever is passing.',
          ],
        },
      ],
    },
  ],
};

export const swimming: PetitionDef = {
  id: 'swimming',
  title: 'Swim where you like, or from the steps',
  about: 'where people may swim',
  needs: ['river'],
  seasons: [0, 1],
  sides: [
    {
      custom: 'swim-anywhere',
      name: 'Swim where you like',
      by: [{ folk: 'otter' }, { trait: 'sporty' }, { trait: 'curious' }, { trait: 'cheerful' }],
      asks: {
        gruff: 'I have swum off that bank since the week I came. The bank has not complained.',
        warm: 'The river does not have a front door. That is the whole of its charm.',
        quiet: 'I do not like to be looked at. The steps are for people who like to be looked at.',
      },
      gives: 'The whole bank is yours, and every seat beside it.',
      costs:
        'The kingfisher was also fond of the bank. And on a warm afternoon people are not where you left them.',
      effects: [
        { key: 'draw', n: 6, where: { by: 'water' } },
        { key: 'mood', n: 4, season: 1 },
        { key: 'wildlife', n: -12 },
        { key: 'making', n: -6, season: 1 },
      ],
      seen: 'Clothes in small heaps along the bank on a warm day, and heads in the water.',
      book: 'You may swim where you like in {town}. It is considered polite to say hello to anybody you surface beside.',
      won: 'The water is cold. I should have said that before.',
      lost: {
        gruff: 'I will use the steps. I will not use the rail.',
        warm: 'At least we shall all be in the same place. It will be like soup.',
        quiet: 'I know a bend nobody else knows. I will go there and not swim in it.',
      },
      facts: [
        {
          reads: 'river-folk',
          says: [
            'There are {n} Riverfolk in town. They will be in the water whatever you decide. It is a question of whether they are in trouble.',
            '{N} Riverfolk live here. They chose the town for the river, and they had not pictured a rail.',
            'You could ask the {n} Riverfolk in this town to use the steps. They would be very nice about it, and wet.',
          ],
        },
        {
          reads: 'against-fishes',
          says: [
            '{Against} would like the river kept quiet. {Against} fishes for a living. The fish would also like it kept quiet, for other reasons.',
            '{Against} fishes for a living. Bear it in mind, before you feel too sorry for the moorhens.',
            'It is only fair to say that {against} catches fish for a living, and that the moorhens have not been asked.',
          ],
        },
        {
          reads: 'children',
          says: [
            'There are {n} children in town. A child does not go into a river. A child is suddenly in it.',
            '{N} children live here. You may show them the steps.',
            'With {n} children in town there will be swimming wherever there is water. It might as well be allowed.',
          ],
        },
        {
          reads: 'river-near',
          says: [
            'The {family} family live {n} steps from the river. In a warm week it is less.',
            'From the {family} house to the water is {n} steps, and with a good run it is two.',
            'It is {n} steps from the {family} door to the water. They have never in their lives gone round by some stairs.',
          ],
        },
        {
          reads: 'bank',
          says: [
            'There are about {n} paces of riverbank within a walk of the Town Hall. The steps would take up three.',
            'You could stand {n} people along the bank and each would have a bit to themselves. Or you could have a rail.',
            'The town has {n} paces of bank. It is a good deal of river to look at from one set of steps.',
          ],
        },
        {
          reads: 'water-last-night',
          says: [
            '{N} people went down to the water last evening and sat by it. They were very close to getting in.',
            '{N} people were by the water last evening, all along it, wherever they happened to be. That is how people like a river.',
            'Last night {n} people spent the evening beside the water. Nobody had told them which bit.',
          ],
        },
      ],
    },
    {
      custom: 'bathing-steps',
      name: 'Bathing from the steps',
      by: [
        { works: 'fishery' },
        { trait: 'bookish' },
        { trait: 'shy' },
        { trait: 'green-fingered' },
        { stage: 'elder' },
      ],
      asks: {
        gruff: 'I put a line in at six. At seven somebody jumped on it.',
        warm: 'One good set of steps, with a rail, and a place to hang your things. You will like it. The moorhens will like it more.',
        quiet: 'There is a nest. I will not say where. That is rather the point.',
      },
      gives:
        'The rest of the river goes back to whoever lives in it, and the steps are a thing visitors write home about.',
      costs: 'One place to swim, and everybody in it.',
      effects: [
        { key: 'wildlife', n: 12 },
        { key: 'guests', n: 6 },
        { key: 'draw', n: -3, where: { by: 'water' } },
        { key: 'mood', n: -2, season: 1 },
      ],
      seen: 'A flight of wooden steps into the river, with a rail and six pegs for your things.',
      book: "Bathing in {town} is from the steps. There are six pegs. The seventh person holds everybody's things and is thanked.",
      won: 'The nest has three eggs in it. I can tell you that now.',
      lost: {
        gruff: 'I will fish higher up. And then, I expect, higher up than that.',
        warm: 'I shall wave to you all. You will not see me for the splashing, but I shall be waving.',
        quiet: 'It may hatch before the weather turns. It sometimes does.',
      },
      facts: [
        {
          reads: 'river-wildlife',
          says: [
            '{Wild} has turned up by the water {n} times. It did not have to. There are other rivers.',
            '{Wild} has been seen here {n} times. Never twice beside a swimmer.',
            'There have been {n} sightings of {wild} by the water. Nobody was splashing at the time.',
          ],
        },
        {
          reads: 'fishers',
          says: [
            '{N} people fish here. If you want to know what they think, stand beside one and be quiet. That is what they think.',
            '{N} people in town fish for a living. They have asked for quiet {n} different ways.',
            'There are {n} people here whose whole work is sitting still beside the water. It is easily undone.',
          ],
        },
        {
          reads: 'elders',
          says: [
            '{N} elders live here. Every one of them remembers jumping in. A rail would do now.',
            'There are {n} elders in town. They swim. They would like something to hold.',
            'You might ask {a} about a rail. There are {n} elders in town, and nobody has asked any of them.',
          ],
        },
        {
          reads: 'fish-landed',
          says: [
            "Yesterday's catch was {n} fish. A fish can hear a person get in from the far bank, and it tells the others.",
            '{N} fish were landed yesterday. Not one of them came from under a swimmer.',
            '{N} fish came out of the river yesterday. It takes a quiet hour to catch one and half a second to lose the lot.',
          ],
        },
        {
          reads: 'river-guide',
          says: [
            'There are {n} river pages in the Field Guide. Whatever is on them was here first, and does not own a towel.',
            '{N} pages of the Field Guide are about the river. Nobody on any of them has been consulted.',
            'The Field Guide has {n} river pages, all of them filled in by somebody sitting very still, and none by somebody surfacing.',
          ],
        },
        {
          reads: 'bank-beds',
          says: [
            '{N} people sleep within sight of the water. They know every swimmer in town by the splash.',
            '{N} people live near enough to the river to see it from the window. They have seen a good deal.',
            'There are {n} people whose windows look out on the bank. They would like it to go on being mostly bank.',
          ],
        },
        {
          reads: 'bank',
          says: [
            'There are {n} paces of bank within a walk of the Town Hall. At present every one of them is somewhere a moorhen has to look up.',
            '{N} paces of riverbank, and a swimmer may come out of any of them. It makes it hard to sit and read.',
            'The town has {n} paces of bank and one river. It would be good manners to leave it most of them.',
          ],
        },
      ],
    },
  ],
};
