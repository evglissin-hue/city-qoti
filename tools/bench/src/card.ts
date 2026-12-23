// The card on the table, day by day (docs/spec/23-two-at-the-table.md, 1), for reading as a player would:
// what was dealt, what stamped it and when, and what a player who follows it could not do.
//
//   npm run card -w @qoti/bench -- [seed] [first day] [days] [--ignore] [--raids]
//
// `--ignore` lifts no hand, to see what the card says to a town that is left alone; `--raids` sets the
// threat dial to standard.
import { DAYS_PER_SEASON, SEASON_NAMES } from '@qoti/sim';
import { autoplay } from './autoplay';
import { followCard, type CardLine } from './cardFollower';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [seed = 'oak', first = '8', days = '30'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const h = autoplay(seed, Number(first), { village: true }).hamlet;
if (flags.includes('--raids')) h.world.settings.threat = 'standard';

function stamp(l: CardLine): string {
  if (l.done === undefined) return '[         ]';
  const who = l.by?.length ? `seat ${l.by.join('+')}` : 'the town';
  return `[${String(l.done).padStart(2, '0')}h ${who}]`;
}

const lanes = new Map<string, number>();
const kinds = new Map<string, [dealt: number, done: number]>();
const left: string[] = [];
const played = followCard(h, Number(days), {
  follow: !flags.includes('--ignore'),
  onDay(d) {
    console.log(
      `\nDay ${d.day} (${SEASON_NAMES[d.season]} ${(d.day % DAYS_PER_SEASON) + 1}), ${d.rank}: ${d.people} people, ` +
        `${d.coins} coins, mood ${d.mood}, ${d.out} of ${d.grownups} out${d.clear ? ', a clear table' : ''}`,
    );
    for (const l of d.lines) {
      const kind = l.key.slice(0, l.key.indexOf(':'));
      const k = kinds.get(kind) ?? [0, 0];
      if (l.dealt === l.day) k[0]++;
      if (l.done !== undefined) k[1]++;
      else if (l.tried) left.push(`day ${l.day}, ${l.key} (${l.tried}): ${l.text} ${l.closes}`);
      kinds.set(kind, k);
      lanes.set(l.lane, (lanes.get(l.lane) ?? 0) + 1);
      const count = l.target === undefined ? '' : ` (${l.value} of ${l.target})`;
      const since = l.dealt === l.day ? '' : `, since day ${l.dealt}`;
      console.log(
        `  ${l.lane.padEnd(6)} ${String(l.weight).padStart(3)} ${stamp(l)} ${l.text}\n      ${l.closes}${count}`,
      );
      console.log(`      ${l.key}${since}${l.tried ? `: ${l.tried}` : ''}`);
    }
  },
});

const clear = played.filter((d) => d.clear).length;
console.log(
  `\n${played.length} days, ${clear} clear tables. Lines: ${[...lanes].map(([l, n]) => `${l} ${n}`).join(', ')}.`,
);
console.log(
  [...kinds]
    .sort((a, b) => b[1][0] - a[1][0])
    .map(([k, [n, done]]) => `${k} ${done} of ${n}`)
    .join(', '),
);
if (left.length > 0) console.log(`\nTried and not stamped that day:\n${left.join('\n')}`);
