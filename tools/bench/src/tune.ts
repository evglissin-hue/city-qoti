// `npm run tune -w @qoti/bench [days] [seed] [economy] [villageDay] [handsOffDay]`: plays the
// standard start with the autoplayer and prints a line per in-game day (C3X tuning). With a village
// day the County grants Village rank that morning (through the real claim), the Ledger lays
// and zones a high street, and the run ends with a top-down map of what grew there ('-' skips it).
// TUNE_SAVE=<file.qoti> writes the valley out, to open in the game (title screen, More, Open a valley
// file) or shoot with the e2e scripts. TUNE_ACTIONS=1 lists everything the player tried. P12H:
// TUNE_LEAN=<lean> founds the valley with a lean. TUNE_LOAD=<file> plays on from a saved valley (a .qoti
// file, a TUNE_SAVE of an earlier run) instead of founding one: `days` more days (the threat dial is this run's; the rest is the valley's).
// TUNE_PURSE=<coins>, with TUNE_LOAD, puts that many coins in the valley's hand first, from outside it (a
// pictures' valley has to afford what it shows: the Town fixture's).
// TUNE_PROFILE=newcomer plays the newcomer pair (profile.ts).
//
// One run plays every advisor whose system it finds (the Village's services and Craftsfolk
// included; R1.0: the chains are gone, businesses grow on the zoned streets), so the old `TUNE_VILLAGE=1` is the default and `TUNE_POST` is gone (it lent
// the storehouses the Trading Post's tag until C4C's post landed, and did nothing since). Last comes
// the year view: a line per day with the season, weather, cold households, festival stars, threat
// band and raid results ('-' until the I3 systems fill them).
import { deserialize, PENNIES_PER_COIN, serialize, type WorldState, type ValleySettings } from '@qoti/sim';
import { standingLine, StandingWatch } from './standing';
import { readFileSync, writeFileSync } from 'node:fs';
import { autoplay, formatDays } from './autoplay';
import { DECISIONS_DAYS, formatDecisions } from './decisions';
import { frontageAscii, grownSummary, streetRect } from './village';
import { businessesSummary, formatLedger, nextTierSummary } from './ledgerRow';
import { YEAR_HEAD, yearRow } from './yearRow';

const days = Number(process.argv[2] ?? 12);
const seed = process.argv[3] ?? 'hazel';
const economy = (process.argv[4] ?? 'standard') as ValleySettings['economy'];
const villageDay = process.argv[5] && process.argv[5] !== '-' ? Number(process.argv[5]) : undefined;
const handsOff = process.argv[6] ? Number(process.argv[6]) : undefined;
const year: string[] = [];
// When each good first came to be asked for, and the town first known for something.
const standing = new StandingWatch();
const onDay = (w: WorldState, line: { day: number }) => {
  year.push(yearRow(w, line.day));
  standing.day(w, line.day);
};
const t0 = performance.now();
// Every system on, raids included (the threat dial, argument 7; Standard unless given).
const threat = (process.argv[7] ?? 'standard') as 'peaceful' | 'standard' | 'fierce';
// TUNE_LEAN=river (plain, works, garden, shrine) founds the valley with that lean.
const lean = (process.env.TUNE_LEAN || undefined) as ValleySettings['lean'];
const from = process.env.TUNE_LOAD ? deserialize(readFileSync(process.env.TUNE_LOAD)) : undefined;
if (from && process.env.TUNE_PURSE) {
  const pennies = Math.round(Number(process.env.TUNE_PURSE) * PENNIES_PER_COIN);
  from.economy.treasury += pennies;
  from.economy.external += pennies;
}
const newcomer = process.env.TUNE_PROFILE === 'newcomer';
const run = autoplay(from?.seed ?? seed, days, {
  economy,
  villageDay,
  handsOff,
  village: true,
  threat,
  onDay,
  lean,
  from,
  newcomer,
});
console.log(
  `Autoplay ${from ? `${from.seed}, played on from ${process.env.TUNE_LOAD}` : seed}${newcomer ? '/newcomer' : ''}${lean ? ` (${lean})` : ''}, ${economy}, ${days} days (${((performance.now() - t0) / 1000).toFixed(1)} s)`,
);
console.log(formatDays(run.days));
console.log(`\nLedger view\n${formatLedger(run.days)}`);
if (run.street) {
  const rect = streetRect(run.street);
  console.log(`\n${grownSummary(run.hamlet.world)}`);
  console.log(`high street around (${(rect[0] + rect[2]) >> 1}, ${(rect[1] + rect[3]) >> 1})`);
  console.log(`\n${frontageAscii(run.hamlet.world, rect)}`);
}
if (process.env.TUNE_SAVE) {
  const w = run.hamlet.world;
  w.time.connected = [];
  // The players of a grown valley have said goodbye to the surveyor: a finished guide is hidden
  // for every seat, or its farewell letter opens over the valley on every load (the grown fixture's
  // letter blocked the R3D thread spec's lens buttons on CI, and the chair met it on each reload).
  if (w.guide.over) w.guide.hidden = w.guide.hidden.map(() => true);
  writeFileSync(process.env.TUNE_SAVE, serialize(w));
  console.log(`saved ${process.env.TUNE_SAVE}`);
}
if (process.env.TUNE_ACTIONS) console.log(run.actions.join('\n'));
console.log(`\nDecisions\n${formatDecisions(run.decisions, Math.min(days, DECISIONS_DAYS))}`);
console.log(`\nBusinesses: ${businessesSummary(run.hamlet.world)}`);
console.log(`Next tier: ${nextTierSummary(run.hamlet.world)}`);
console.log(`\nYear view\n${YEAR_HEAD}\n${year.join('\n')}`);
console.log(`\nStanding (P12I)\n${standing.lines().join('\n')}\n${standingLine(run.hamlet.world)}`);
