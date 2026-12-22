// `npm run fixture:grown -w @qoti/client`: regrows the grown village scene, the valley that
// `?debug&fixture=grown` opens (`npm run fixture:town` the Town's, `?debug&fixture=town`: below). The bench's autoplayer plays the standard start for DAYS in-game
// days on SEED (`tools/bench/src/tune.ts`, through its TUNE_SAVE output), and the valley it ends
// with is saved as apps/client/src/app/fixtures/grown.qoti, then summed up here.
//
// Why a script and not just a file: R1 starts every valley fresh (docs/spec/21-networking-and-saves.md,
// The fresh start), so once R1X merges this snapshot is refused like any older valley. R1X regrows
// it with this one command, and so must keep `TUNE_SAVE` working in tune.ts (and may need a new
// seed or day count to land near 150 residents at Village rank again). The run is deterministic:
// the same sim, seed and days write the same bytes.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

// Regrown under R1's rules: oak's 62 days landed at about 150 (152 residents in 60 households).
// After R2X's tuning oak's 62 days land at 108, under grownFixture.test's floor of 130. Tried on
// the merged R3.0 state (residents, decor): oak 62 108, oak 70 111, oak 100 120, willow 70 140 (only
// 360 decor, the test wants over 500), ash 70 130, ash 85 174, rowan 70 141 (635 decor, a corner shop,
// eight festivals). Rowan's 70 days clear the floor with a margin; R3X regrows the file on the merged wave.
// On the merged and tuned wave rowan grows faster: 70 days land at 228, 60 at 220 (over the
// ceiling of 180); 50 days land at 167 residents in 63 households, 544 decor, Village rank, eight
// festivals.
const GROWN = { file: 'grown.qoti', seed: 'rowan', legs: [{ days: 50 }] };

// The Town: the seed that claims its Town first, played from founding past the trial and the seal, on
// into the Age of Steam, then two seasons at a time until it has what the scene is for (any rule
// change moves the day an engine goes up). From the seal on it plays with a purse from outside the
// valley, because no bench seed's Town can yet pay for a steam mill, an inn and districts: at Town size
// upkeep runs ahead of taxes and every seed ends near its credit line. So read money from
// `npm run outcomes`, never from this file.
const TOWN = {
  file: 'town.qoti',
  seed: 'willow',
  legs: [{ days: 80 }, { days: 40, purse: 6000 }],
  until: (save) => ['steam-mill', 'inn'].every((def) => stands(save, def)) && save.districts.list.length > 0,
  more: { days: 12, purse: 1000, times: 4 },
};

const what = process.argv[2] === 'town' ? TOWN : GROWN;
const root = fileURLToPath(new URL('../../../', import.meta.url));
const file = fileURLToPath(new URL(`../src/app/fixtures/${what.file}`, import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const stands = (save, def) => save.buildings.some((b) => b.def === def && b.stage === 'built');
const read = () => JSON.parse(gunzipSync(readFileSync(file)).toString('utf8'));

let run;
function play(leg, i) {
  console.log(`Growing ${what.seed} for ${leg.days} days (about a minute for fifty)...`);
  run = spawnSync(npm, ['run', 'tune', '-w', '@qoti/bench', String(leg.days), what.seed], {
    cwd: root,
    env: {
      ...process.env,
      TUNE_SAVE: file,
      ...(i > 0 && { TUNE_LOAD: file }),
      ...(leg.purse && { TUNE_PURSE: String(leg.purse) }),
    },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (run.status !== 0) {
    console.error(run.stdout, run.stderr);
    console.error(`The tune run failed (exit ${run.status}).`);
    process.exit(1);
  }
}
what.legs.forEach(play);
if (what.until) {
  let times = 0;
  while (!what.until(read())) {
    if (times++ >= what.more.times) {
      console.error(
        'The Town still lacks something its scene is for: change its seed, its legs or its purse.',
      );
      process.exit(1);
    }
    play(what.more, times);
  }
}
// The tune's own lines worth keeping: the timing, the last day, what grew and where the street is.
const lines = run.stdout.split('\n');
const yearView = lines.indexOf('Year view');
const dayLines = lines
  .slice(0, yearView < 0 ? lines.length : yearView)
  .filter((l) => /^\s*\d+\s+\d+\s/.test(l));
for (const l of lines) if (l.startsWith('Autoplay ')) console.log(l);
if (dayLines.length) console.log(`last day: ${dayLines[dayLines.length - 1].trim()}`);
for (const l of lines) if (l.startsWith('grown: ') || l.startsWith('high street around')) console.log(l);

const bytes = readFileSync(file);
const save = read();
const byDef = (list) => {
  const m = new Map();
  for (const x of list) m.set(x.def, (m.get(x.def) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
};
const top = (list, n) =>
  byDef(list)
    .slice(0, n)
    .map(([k, c]) => `${k} ${c}`)
    .join(', ');
console.log(`\n${file}`);
console.log(
  `  ${bytes.length} bytes, sha256 ${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}`,
);
console.log(`  save version ${save.saveVersion}, turn ${save.lastTurn}, tick ${save.tick}`);
console.log(`  rank ${save.charter?.rank}, renown level ${save.renown?.level ?? '-'}`);
console.log(`  residents ${save.residents.length}, households ${save.households.length}`);
console.log(
  `  buildings ${save.buildings.length} (${save.buildings.filter((b) => b.lot).length} grown on lots): ${top(save.buildings, 8)}`,
);
console.log(`  decor ${save.decor.length}: ${top(save.decor, 8)}`);
// The history keeps the last eight festivals only, so it says "at least" once full.
const held = save.festival?.history ?? [];
console.log(
  `  festivals held ${held.length >= 8 ? 'at least ' : ''}${held.length}, stars ${held.map((f) => f.stars).join(' ')}`,
);
