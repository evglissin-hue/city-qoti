import type { CommissionDef } from './types';

// I3 commissions (docs/spec/13-ledger.md, Commissions; C5B). Neighbors ask from Village rank;
// notable visitors come as renown grows. Goods asks are met from town stock (the goods leave with
// the asker); condition asks are met when the condition holds. A missed deadline only closes the
// offer. Nothing is asked of a town that cannot make it yet: a goods ask waits until the town has
// made that good once, a condition ask until its building can be built (`builds`).

export const countySurveyor: CommissionDef = {
  id: 'county-surveyor',
  name: 'A landing for the County barge',
  from: 'visitor',
  visitor: 'Surveyor Hobbs',
  blurb: 'The County barge would stop here, if there were anywhere to tie it.',
  ask: { condition: { count: { what: 'buildings', ref: 'river-dock', atLeast: 1 } } },
  builds: 'river-dock',
  deadlineDays: 12,
  reward: { coins: 60, renown: 4 },
  renown: 2,
};

export const millhavenBread: CommissionDef = {
  id: 'millhaven-bread',
  name: 'Bread for the Millhaven threshers',
  from: 'millhaven',
  blurb: 'Our threshers eat like threshers. Could you spare a few loaves?',
  ask: { goods: [['bread', 24]] },
  deadlineDays: 4,
  reward: { coins: 60, renown: 2 },
};

export const millhavenFurniture: CommissionDef = {
  id: 'millhaven-furniture',
  name: 'Chairs for the Millhaven hall',
  from: 'millhaven',
  blurb: 'The hall has a roof and a dance floor. It would like chairs.',
  ask: { goods: [['furniture', 6]] },
  deadlineDays: 6,
  reward: { coins: 110, renown: 3, unlock: ['festival-table'] },
};

export const minstrelCandles: CommissionDef = {
  id: 'minstrel-candles',
  name: 'Candles for a long recital',
  from: 'visitor',
  visitor: 'Wren Ashdown, minstrel',
  blurb: 'I play until the candles go out. Make sure that is very late.',
  ask: { goods: [['candles', 20]] },
  deadlineDays: 6,
  reward: { coins: 40, renown: 3, unlock: ['bunting'] },
  renown: 2,
};

export const stonecrossCloth: CommissionDef = {
  id: 'stonecross-cloth',
  name: 'Cloth for the Stonecross quarrymen',
  from: 'stonecross',
  blurb: 'The wind up here has opinions. Our quarrymen would like warm cloth to argue back.',
  ask: { goods: [['cloth', 12]] },
  deadlineDays: 6,
  reward: { coins: 100, renown: 3 },
};

export const stonecrossTimber: CommissionDef = {
  id: 'stonecross-timber',
  name: 'Timber for the Stonecross scaffolds',
  from: 'stonecross',
  blurb: 'We have plenty of stone and nothing to stand on while we stack it.',
  ask: { goods: [['timber', 30]] },
  deadlineDays: 5,
  reward: { coins: 90, renown: 2 },
};

export const theDowager: CommissionDef = {
  id: 'the-dowager',
  name: 'Cider for the Dowager of Amberly',
  from: 'visitor',
  visitor: 'the Dowager of Amberly',
  blurb: 'One has heard about the cider. One would like to stop hearing and start sipping.',
  ask: { goods: [['cider', 30]] },
  deadlineDays: 6,
  reward: { coins: 90, renown: 5, unlock: ['flower-arch'] },
  renown: 3,
};

// P12I: asks that come only once the good they name is asked for by name (its standing at 150 or
// more: docs/build/cycle-p12-one-valley.md, The trade page), each from a neighbor that buys it. The
// goods the asks above already name need none.

export const millhavenBrick: CommissionDef = {
  id: 'millhaven-brick',
  name: 'Brick for the Millhaven granary',
  from: 'millhaven',
  blurb: 'Our granary was built by optimists. We would like the next one built of your brick.',
  ask: { goods: [['brick', 30]] },
  deadlineDays: 6,
  reward: { coins: 150, renown: 3 },
  askedFor: true,
};

export const millhavenCordial: CommissionDef = {
  id: 'millhaven-cordial',
  name: 'Cordial for the Millhaven harvest supper',
  from: 'millhaven',
  blurb: 'Harvest supper is long and the speeches are longer. Your cordial would help with both.',
  ask: { goods: [['cordial', 15]] },
  deadlineDays: 6,
  reward: { coins: 85, renown: 2 },
  askedFor: true,
};

export const millhavenMead: CommissionDef = {
  id: 'millhaven-mead',
  name: 'Mead for a Millhaven wedding',
  from: 'millhaven',
  blurb: 'Both families have asked for your mead by name. It is the one thing they agree on.',
  ask: { goods: [['mead', 12]] },
  deadlineDays: 6,
  reward: { coins: 95, renown: 3 },
  askedFor: true,
};

export const millhavenSoap: CommissionDef = {
  id: 'millhaven-soap',
  name: 'Soap for the Millhaven shearing',
  from: 'millhaven',
  blurb: 'Shearing week leaves the whole town smelling of sheep. Send soap, and do not be shy about it.',
  ask: { goods: [['soap', 20]] },
  deadlineDays: 6,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const millhavenToys: CommissionDef = {
  id: 'millhaven-toys',
  name: 'Toys for the Millhaven fair',
  from: 'millhaven',
  blurb: 'The fair needs prizes, and our children have heard about yours. They have not stopped hearing.',
  ask: { goods: [['toys', 10]] },
  deadlineDays: 6,
  reward: { coins: 110, renown: 3 },
  askedFor: true,
};

export const stonecrossButter: CommissionDef = {
  id: 'stonecross-butter',
  name: 'Butter for the Stonecross bakers',
  from: 'stonecross',
  blurb: 'Our bakers make good bread and talk about your butter. We would like them to stop talking.',
  ask: { goods: [['butter', 15]] },
  deadlineDays: 6,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossCheese: CommissionDef = {
  id: 'stonecross-cheese',
  name: 'Cheese for the Stonecross quarry',
  from: 'stonecross',
  blurb: "A quarryman's lunch is bread, cheese and complaints. We have the bread and the complaints.",
  ask: { goods: [['cheese', 12]] },
  deadlineDays: 6,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossCoats: CommissionDef = {
  id: 'stonecross-coats',
  name: 'Coats for the Stonecross night watch',
  from: 'stonecross',
  blurb: 'Our night watch stands on a hill in a gale. They would like to stand there warmly.',
  ask: { goods: [['coats', 5]] },
  deadlineDays: 6,
  reward: { coins: 85, renown: 2 },
  askedFor: true,
};

export const stonecrossFish: CommissionDef = {
  id: 'stonecross-fish',
  name: 'Fish for the Stonecross fast days',
  from: 'stonecross',
  blurb: 'Our fast days call for fish, and the nearest river worth the name is yours.',
  ask: { goods: [['fish', 30]] },
  deadlineDays: 5,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossGrain: CommissionDef = {
  id: 'stonecross-grain',
  name: 'Grain for the Stonecross mill',
  from: 'stonecross',
  blurb: 'Our mill wheel turns all day and grinds nothing. It has started to look embarrassed.',
  ask: { goods: [['grain', 40]] },
  deadlineDays: 5,
  reward: { coins: 55, renown: 2 },
  askedFor: true,
};

export const stonecrossHoney: CommissionDef = {
  id: 'stonecross-honey',
  name: 'Honey for the Stonecross apothecary',
  from: 'stonecross',
  blurb: 'Our apothecary swears by honey for every ailment, including the ones honey causes.',
  ask: { goods: [['honey', 20]] },
  deadlineDays: 6,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossJam: CommissionDef = {
  id: 'stonecross-jam',
  name: 'Jam for the Stonecross winter',
  from: 'stonecross',
  blurb: 'Up here the winters are long and the bread is plain. Your jam has been mentioned. Often.',
  ask: { goods: [['jam', 15]] },
  deadlineDays: 6,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossPies: CommissionDef = {
  id: 'stonecross-pies',
  name: 'Pies for the Stonecross foremen',
  from: 'stonecross',
  blurb: 'The foremen ask for your pies by name, which is more than they do for each other.',
  ask: { goods: [['pies', 15]] },
  deadlineDays: 5,
  reward: { coins: 80, renown: 2 },
  askedFor: true,
};

export const stonecrossSmokedFish: CommissionDef = {
  id: 'stonecross-smoked-fish',
  name: 'Smoked fish for the Stonecross larders',
  from: 'stonecross',
  blurb: 'Smoked fish keeps through a hill winter. So does a grudge, but we would rather have the fish.',
  ask: { goods: [['smoked-fish', 20]] },
  deadlineDays: 6,
  reward: { coins: 100, renown: 3 },
  askedFor: true,
};
