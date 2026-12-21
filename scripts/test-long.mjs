// The long tier of the unit tests (vitest.config.ts) in two runs: the *.long.test.ts files whole,
// then the tests tagged long in the other files. Each run loads only the files it needs: loading a
// test file costs about a second, so loading every file to find a few would double the tier's time.
// Arguments pass through to both runs: `npm run test:long -- --reporter=dot`.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.test.ts'],
  {
    encoding: 'utf8',
  },
)
  .split('\0')
  .filter((f) => f !== '');
const whole = files.filter((f) => f.endsWith('.long.test.ts'));
const tagged = files.filter(
  (f) => !f.endsWith('.long.test.ts') && readFileSync(f, 'utf8').includes("tags: ['long']"),
);

function vitest(args) {
  const run = spawnSync('npx', ['vitest', 'run', ...process.argv.slice(2), ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return run.status ?? 1;
}

const a = whole.length ? vitest(whole) : 0;
const b = tagged.length ? vitest(['--tagsFilter=long', ...tagged]) : 0;
process.exit(a || b);
