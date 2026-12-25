// The cards' rules: one file a card, one line each here, in alphabetical order. A test holds this list and
// the deck to each other.
import { askNicely } from './ask-nicely';
import { bigPlant } from './big-plant';
import { dayOff } from './day-off';
import { drySummer } from './dry-summer';
import { earlyIce } from './early-ice';
import { ghost } from './ghost';
import { goose } from './goose';
import { hedges } from './hedges';
import { hillFair } from './hill-fair';
import { homeAtTen } from './home-at-ten';
import { honestPound } from './honest-pound';
import { lamplightersHoliday } from './lamplighters-holiday';
import { lanternsOut } from './lanterns-out';
import { lastApples } from './last-apples';
import { longStory } from './long-story';
import { marrow } from './marrow';
import { nightMarket } from './night-market';
import { nobodyStands } from './nobody-stands';
import { nothingBoughtIn } from './nothing-bought-in';
import { noWheels } from './no-wheels';
import { oldDebt } from './old-debt';
import { onePudding } from './one-pudding';
import { oneRoof } from './one-roof';
import { openDoors } from './open-doors';
import { parliament } from './parliament';
import { passClosed } from './pass-closed';
import { players } from './players';
import { raiseTheRoof } from './raise-the-roof';
import { riversTurn } from './rivers-turn';
import type { CardRule } from './rule';
import { sledgeRoad } from './sledge-road';
import { soup } from './soup';
import { strongWind } from './strong-wind';
import { swarm } from './swarm';
import { toolsDown } from './tools-down';
import { twoEnds } from './two-ends';
import { wager } from './wager';
import { wedding } from './wedding';
import { wetPaint } from './wet-paint';
import { writer } from './writer';

// prettier-ignore
export const rules: ReadonlyMap<string, CardRule> = new Map<string, CardRule>([
  ['ask-nicely', askNicely],
  ['big-plant', bigPlant],
  ['day-off', dayOff],
  ['dry-summer', drySummer],
  ['early-ice', earlyIce],
  ['ghost', ghost],
  ['goose', goose],
  ['hedges', hedges],
  ['hill-fair', hillFair],
  ['home-at-ten', homeAtTen],
  ['honest-pound', honestPound],
  ['lamplighters-holiday', lamplightersHoliday],
  ['lanterns-out', lanternsOut],
  ['last-apples', lastApples],
  ['long-story', longStory],
  ['marrow', marrow],
  ['night-market', nightMarket],
  ['no-wheels', noWheels],
  ['nobody-stands', nobodyStands],
  ['nothing-bought-in', nothingBoughtIn],
  ['old-debt', oldDebt],
  ['one-pudding', onePudding],
  ['one-roof', oneRoof],
  ['open-doors', openDoors],
  ['parliament', parliament],
  ['pass-closed', passClosed],
  ['players', players],
  ['raise-the-roof', raiseTheRoof],
  ['rivers-turn', riversTurn],
  ['sledge-road', sledgeRoad],
  ['soup', soup],
  ['strong-wind', strongWind],
  ['swarm', swarm],
  ['tools-down', toolsDown],
  ['two-ends', twoEnds],
  ['wager', wager],
  ['wedding', wedding],
  ['wet-paint', wetPaint],
  ['writer', writer],
]);

/** A card's rule, or undefined for a card this version does not know. */
export function ruleOf(card: string): CardRule | undefined {
  return rules.get(card);
}
