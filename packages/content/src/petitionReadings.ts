// What a brief can read off the town on the morning a petition goes up (docs/spec/23-two-at-the-table.md,
// 5). A reading is one honest count or name, and the words it hands to a sentence; the sim takes it
// (systems/meeting/facts.ts), and a petition says it its own way (petitions.ts). A reading with nothing
// to say is silent, so a sentence never says "one people" or "0 loaves".
//
// "Last night" is the evening that closed the day before; "yesterday" the day that ended at midnight.
// Counts come as words up to twelve and as figures from there; a sum comes as coins. Every word can start
// a sentence: `{N}` is `{n}` with a capital.

/** The words any sentence of a petition can use: the town, and who brings it and who brings the other. */
export const PETITION_WORDS = ['town', 'by', 'against'] as const;

/** And the words of a petition about a spot: its street, and the kind of tree that stands in it. */
export const SPOT_WORDS = ['street', 'tree'] as const;

/** By id: the words each reading adds. */
export const READINGS = [
  // Who brings it, and who brings the other
  /** The other petitioner was at the tavern last night. */
  ['against-at-tavern', ['place']],
  /** The other petitioner works on a farm, by its name. */
  ['against-farms', ['work']],
  /** The other petitioner fishes for a living. */
  ['against-fishes', []],
  /** The other petitioner does not live on the street it is about: how many steps away they do. */
  ['against-off-street', ['n']],
  /** The other petitioner is in the Watch. */
  ['against-watches', []],
  /** The one who brings it and their best friend, and the steps between their doors with no seat halfway. */
  ['by-and-friend', ['other', 'n']],
  /** Days since the one who brings it came here. */
  ['by-arrived', ['n']],
  /** What the one who brings it has put by, and how many families have more. */
  ['by-purse', ['coins', 'n']],
  /** Beds standing empty where the one who brings it lives. */
  ['by-spare-room', ['n']],
  /** Steps from their door to the tavern's, when it is near enough to hear. */
  ['by-tavern', ['place', 'n']],
  /** Steps from their door to the tree. */
  ['by-tree', ['n']],
  /** Steps from their work to the tree. */
  ['by-work-tree', ['n']],
  /** Days they have worked at what they do. */
  ['by-worked', ['n']],

  // People, by what they are: how many, and one of them by name
  ['children', ['n']],
  /** Couples, and couples whose work keeps them in different places. */
  ['couples', ['n']],
  ['couples-apart', ['n', 'a', 'other']],
  /** Grown people in a poor mood this morning. */
  ['cross', ['n']],
  ['early-birds', ['n', 'a']],
  ['elders', ['n', 'a']],
  ['fishers', ['n', 'a']],
  /** Grown people with not one friend in town, one of them by name, and the days they have been here. */
  ['friendless', ['n', 'a', 'days']],
  /** Two friends who have not met for days, and the steps between their doors. */
  ['friends-not-met', ['a', 'other', 'days', 'n']],
  ['green-fingers', ['n', 'a']],
  /** Porters and carters. */
  ['haulers', ['n', 'a']],
  /** Grown people without work. */
  ['idle', ['n']],
  ['inn-hands', ['n', 'a']],
  /** Two who live next door to each other and are not friends, and for how many days. */
  ['neighbors-not-friends', ['a', 'other', 'days']],
  ['night-owls', ['n', 'a']],
  /** Homes with nobody in them but elders. */
  ['old-alone', ['n']],
  ['orchard-hands', ['n', 'a']],
  ['practical', ['n', 'a']],
  ['river-folk', ['n']],
  ['romantics', ['n', 'a']],
  ['shy', ['n', 'a']],
  ['sporty', ['n', 'a']],
  ['sweet-tooths', ['n', 'a']],
  ['thrifty', ['n', 'a']],
  /** An early bird and a night owl; the second reading when they work under one roof. */
  ['two-clocks', ['a', 'other']],
  ['two-clocks-one-roof', ['a', 'other', 'work']],
  /** Members of the Watch, and everybody they watch over. */
  ['watch', ['n', 'm']],
  /** Everybody with work to go to. */
  ['workers', ['n']],
  /** Whoever walks farthest to work, and the steps. */
  ['work-walk', ['a', 'n']],

  // Homes and families
  /** The biggest family in town, and how many they are. */
  ['big-family', ['family', 'n']],
  ['empty-homes', ['n']],
  ['empty-larders', ['n']],
  ['families', ['n']],
  /** Homes with every bed taken. */
  ['full-homes', ['n']],
  /** The house farthest from any other, and the steps to the next. */
  ['lonely-house', ['family', 'n']],
  /** The family who came last, and how many days ago. */
  ['newest-family', ['family', 'n']],
  ['one-baker', ['n']],
  /** The fullest purse and the thinnest. */
  ['purses', ['family', 'rich', 'poor']],
  /** Families who have eaten one thing for three days, one of them, and what. */
  ['same-breakfast', ['n', 'family', 'food']],
  ['spare-beds', ['n']],
  /** Families who could not buy five loaves this morning. */
  ['thin-purses', ['n']],
  ['doors', ['n']],

  // Evenings
  /** The place most people went last night, how many, and its seats: more people than seats. */
  ['busiest-place', ['where', 'n', 'seats']],
  ['cider', ['place', 'n']],
  /** Places with seats where nobody sat last night, and one of them. */
  ['empty-places', ['n', 'where']],
  /** Whoever lives farthest from a seat, and the steps. */
  ['far-from-a-seat', ['a', 'n']],
  /** Pairs who became friends over the past week's evenings. */
  ['friends-made', ['n']],
  /** The last festival: asked, and came. */
  ['last-festival', ['asked', 'came']],
  ['benches', ['n']],
  /** Seats in town, and people: fewer seats. */
  ['seats', ['n', 'm']],
  ['stayed-in', ['n']],
  ['stood', ['n']],
  /** People out for a walk last evening. */
  ['strollers', ['n']],
  /** People at the tavern last night, and how many that is in every ten grown people, and the rest of the ten. */
  ['tavern', ['place', 'n', 'tenth', 'rest']],
  /** Of them, those with work this morning; one, and where. */
  ['tavern-and-work', ['place', 'n', 'a', 'work']],
  /** People and children asleep within earshot of the tavern. */
  ['tavern-beds', ['place', 'n']],
  ['tavern-children', ['place', 'n']],
  ['tavern-till', ['place', 'coins']],
  /** Whoever came farthest to the tavern last night, and the steps home. */
  ['tavern-walk', ['place', 'a', 'n']],
  /** People who spent part of last evening under an old tree, or by the water. */
  ['under-trees', ['n']],
  ['water-last-night', ['n']],

  // The street it is about
  ['street-busy', ['rank']],
  ['street-charm', ['rank', 'm']],
  /** Homes on it that look straight across at another. */
  ['street-doors', ['n']],
  /** The biggest household on it. */
  ['street-family', ['family', 'n']],
  /** Two friends with the street between them. */
  ['street-friends', ['a', 'other']],
  ['street-length', ['n']],
  ['street-people', ['n']],
  ['street-shops', ['n']],
  ['street-shy', ['n']],
  /** Families on it, and not one friendship across it. */
  ['street-strangers', ['n']],
  /** How many times a day somebody goes down it. */
  ['street-walkers', ['n']],

  // The tree it is about
  ['tree-homes', ['n']],
  ['tree-next', ['n']],
  /** The timber in it, what a cottage takes, and what it would sell for. */
  ['tree-timber', ['n', 'm', 'coins']],
  ['tree-walkers', ['n']],
  /** Grown trees within a walk of the Town Hall, and one fewer. */
  ['grown-trees', ['n', 'm']],

  // Lanes, doors and what is carried
  /** The busiest street in town, by name. */
  ['busiest-street', ['where']],
  /** People asleep close round the Town Hall. */
  ['hall-beds', ['n']],
  ['gate-walkers', ['n', 'coins']],
  /** Paces of lane in town, and front doors. */
  ['lanes', ['n', 'm']],
  ['loads', ['n']],
  /** Homes with wheels or workshops loud at the door. */
  ['noisy-doors', ['n']],
  /** The quietest street, by name, and how many times a day somebody goes down it. */
  ['quiet-street', ['where', 'n']],
  /** The house farthest from a shop, the steps, and twice that. */
  ['shop-walk', ['family', 'n', 'twice']],
  /** Building sites short of materials: "three buildings are". */
  ['sites', ['sites']],
  /** Something in the storehouse and on no shelf in town: what, how much, and the steps to the nearest shop. */
  ['stuck-in-store', ['good', 'n', 'steps']],
  /** The house farthest from a well, the steps, and what they come to in snow. */
  ['well-walk', ['family', 'n', 'm']],
  /** Barrows and carts, everybody on foot, and how many of those to one of these. */
  ['wheels', ['n', 'm', 'each']],

  // Work and stores
  ['bread-left', ['n', 'm']],
  ['candle-price', ['coins']],
  ['candles', ['n', 'coins']],
  /** Yesterday's eating. */
  ['fruit-eaten', ['n']],
  ['loaves-eaten', ['n']],
  /** Yesterday's making. */
  ['fish-landed', ['n']],
  ['fruit-picked', ['n']],
  ['loaves-baked', ['n']],
  ['made', ['n']],
  ['vegetables', ['n']],
  ['bought', ['n']],
  /** Farms, and the steps from the nearest to the Town Hall. */
  ['farms', ['n', 'steps']],
  /** Days of food in the shops and stores. */
  ['food-days', ['n']],
  /** Fruit in the stores, and one fewer. */
  ['fruit-in-store', ['n', 'm']],
  ['fruit-price', ['coins']],
  ['gardens', ['n']],
  /** This morning's price and the usual one. */
  ['grain-price', ['now', 'usual']],
  ['loaf-price', ['now', 'usual']],
  /** The season, when no fruit grows in it. */
  ['no-fruit', ['season']],
  ['shops', ['n', 'm']],
  /** What the goods in the stores would sell for. */
  ['stores-worth', ['coins']],
  /** What is in the town's box, and what a day of keeping it costs. */
  ['treasury', ['coins', 'cost']],
  ['workplaces', ['n']],

  // The orchard, the river and what lives there
  /** The child who sleeps nearest the orchard, and the steps. */
  ['orchard-child', ['a', 'n']],
  /** Paces of bank within a walk of the Town Hall. */
  ['bank', ['n']],
  /** People asleep within sight of the water. */
  ['bank-beds', ['n']],
  /** Something that lives by the water, as "a kingfisher", and its sightings. */
  ['river-wildlife', ['wild', 'n']],
  ['river-guide', ['n']],
  /** The house nearest the water, and the steps. */
  ['river-near', ['family', 'n']],
  /** Pages filled in the Field Guide, and pages still blank. */
  ['guide', ['n']],
  ['guide-blank', ['n']],

  // The night
  /** People asleep at midnight. */
  ['asleep', ['n']],
  /** Lanterns that stood dark last night, and all of them. */
  ['dark-lanterns', ['n']],
  ['lanterns', ['n']],
  /** Homes that went a whole day cold last winter. */
  ['cold-last-winter', ['n']],
  /** Days since anybody last came over the hill, when it is a while ago or never. */
  ['quiet-nights', ['n']],
  /** Days since a raid took something, and how many things. */
  ['raid', ['days', 'n']],
  /** Dry and bright this morning. */
  ['drying-day', []],
  /** Guests who have ever stayed, and what guests left in town last season. */
  ['guests-so-far', ['n', 'coins']],
  /** Rooms at the inns with nobody in them, and guests in the others. */
  ['inn-rooms', ['n', 'm']],
  /** Guests staying at the inns. */
  ['guests', ['n']],
] as const satisfies readonly (readonly [id: string, words: readonly string[]])[];

export type ReadingId = (typeof READINGS)[number][0];
