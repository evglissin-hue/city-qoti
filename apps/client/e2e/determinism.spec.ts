import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEBUG_QUERY } from './helpers';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const golden = JSON.parse(readFileSync(`${root}/packages/sim/test/golden/i0-basic.json`, 'utf8')) as unknown;

// Acceptance: the golden script gives the same hash in a browser worker as in Node.
test(
  'the golden script hashes the same in a browser worker and in Node',
  { tag: '@smoke' },
  async ({ page }) => {
    const nodeHash = execFileSync('npx', ['tsx', 'packages/sim/scripts/golden-hash.ts'], {
      cwd: root,
      encoding: 'utf8',
    }).trim();
    expect(nodeHash).toMatch(/^[0-9a-f]{16}$/);

    await page.goto(`/${DEBUG_QUERY}`);
    await page.waitForFunction(() => typeof window.__qoti?.runGolden === 'function');
    const browserHash = await page.evaluate((script) => window.__qoti.runGolden(script), golden);
    console.log(`golden i0-basic: node ${nodeHash}, browser ${browserHash}`);
    expect(browserHash).toBe(nodeHash);
  },
);

// A standard valley with residents walking about, two and a half days at 3x.
test('the golden hamlet script hashes the same in a browser worker and in Node', async ({ page }) => {
  const hamlet = JSON.parse(
    readFileSync(`${root}/packages/sim/test/golden/i1-hamlet.json`, 'utf8'),
  ) as unknown;
  const nodeHash = execFileSync('npx', ['tsx', 'packages/sim/scripts/golden-hash.ts', 'i1-hamlet'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  expect(nodeHash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runGolden === 'function');
  const browserHash = await page.evaluate((script) => window.__qoti.runGolden(script), hamlet);
  console.log(`golden i1-hamlet: node ${nodeHash}, browser ${browserHash}`);
  expect(browserHash).toBe(nodeHash);
});

// The threat fixture's raid (an hour before dusk on the raid day, through to the end of the
// raid) replays to the same hash in a browser worker as in Node.
test('the threat fixture raid hashes the same in a browser worker and in Node', async ({ page }) => {
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/raid-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`threat fixture raid: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// The night the river, the wood and the hill take their turns (docs/spec/23-two-at-the-table.md, 7), from ten in
// the evening until it has been found in the morning: the same hash in a browser worker as in Node.
test('a night of the valley’s own hashes the same in a browser worker and in Node', async ({ page }) => {
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/valley-night-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`the valley's night: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// A full year of the threat fixture at Standard (its raid included) replays to the same
// hash in a browser worker as in Node (the I3 acceptance: hashes match over a full year).
test('a year of the threat fixture hashes the same in a browser worker and in Node', async ({ page }) => {
  test.setTimeout(600_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/year-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`threat fixture year: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// A year of a Town with an inn (guests arriving, planning, buying and leaving through every season)
// replays to the same hash in a browser worker as in Node.
test('a year of a Town with guests at its inn hashes the same in a browser worker and in Node', async ({
  page,
}) => {
  test.setTimeout(600_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/guests-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`a Town with guests, a year: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// A year of a Town with trade contracts (the grown willow Village raised to Town rank, a post office
// and three contracts taken on) replays to the same hash in a browser worker as in Node: the cart's
// loads, Port Amberly's trade, the neighbors' offers and the deadlines judged.
test('a year of a Town with trade contracts hashes the same in a browser worker and in Node', async ({
  page,
}) => {
  test.setTimeout(900_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/town-year-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`town year with contracts: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// A year of the Town pages fixture (the village fixture made a Town with every Town Pattern Book page
// laid out, its detectors running each hour) replays to the same hash in a browser worker as in Node.
test('a year of the Town pages fixture hashes the same in a browser worker and in Node', async ({ page }) => {
  test.setTimeout(600_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/town-pages-year-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`town pages fixture year: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// A year of the autoplayer's R1 game (seed hazel, standard, threat standard, every system on,
// its commands recorded by `npm run golden:year -w @qoti/bench`) hashes the same in a browser worker
// as in Node.
test('a year of the R1 game hashes the same in a browser worker and in Node', async ({ page }) => {
  test.setTimeout(900_000);
  const year = JSON.parse(readFileSync(`${root}/packages/sim/test/golden/r1-year.json`, 'utf8')) as unknown;
  const nodeHash = execFileSync('npx', ['tsx', 'packages/sim/scripts/golden-hash.ts', 'r1-year'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  expect(nodeHash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runGolden === 'function');
  const browserHash = await page.evaluate((script) => window.__qoti.runGolden(script), year);
  console.log(`golden r1-year: node ${nodeHash}, browser ${browserHash}`);
  expect(browserHash).toBe(nodeHash);
});

// Ten in-game days on the evening round's stand-ins, from a real version 6 valley (migrated to
// the current version as the worker loads it, through P2's step and R2.0's) and from a fresh
// standard valley, hash the same in a browser worker as in Node.
for (const which of ['v6', 'fresh'] as const) {
  test(`ten days from a ${which === 'v6' ? 'migrated version 6' : 'fresh'} valley hash the same in a browser worker and in Node`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/hash-v6.ts', which], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }).trim();
    const node = JSON.parse(out) as { data: string; to: number; hash: string };
    expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

    await page.goto(`/${DEBUG_QUERY}`);
    await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
    const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
      node.data,
      node.to,
    ] as const);
    console.log(`r2-0 ${which}: node ${node.hash}, browser ${browserHash}`);
    expect(browserHash).toBe(node.hash);
  });
}

// Ten in-game days on R3's stand-ins, from a real version 8 valley (migrated to version 9 as the
// worker loads it: padded goods, masters, the frozen river's spots) and from a fresh standard valley,
// hash the same in a browser worker as in Node.
for (const which of ['v8', 'fresh'] as const) {
  test(`R3.0: ten days from a ${which === 'v8' ? 'migrated version 8' : 'fresh'} valley hash the same in a browser worker and in Node`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/hash-v8.ts', which], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }).trim();
    const node = JSON.parse(out) as { data: string; to: number; hash: string };
    expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

    await page.goto(`/${DEBUG_QUERY}`);
    await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
    const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
      node.data,
      node.to,
    ] as const);
    console.log(`r3-0 ${which}: node ${node.hash}, browser ${browserHash}`);
    expect(browserHash).toBe(node.hash);
  });
}

// A year of a Town with districts (four quarters, one of each policy, one being restyled by the
// builders) replays to the same hash in a browser worker as in Node.
test('a year of a Town with districts hashes the same in a browser worker and in Node', async ({ page }) => {
  test.setTimeout(900_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/district-year-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`district year: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});

// The real thing: a Town the bench's players grew, past its trial and into the Age of Steam.
test('a year of the Town fixture hashes the same in a browser worker and in Node', async ({ page }) => {
  test.setTimeout(1_350_000);
  const out = execFileSync('npx', ['tsx', 'packages/sim/scripts/town-fixture-hash.ts'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  const node = JSON.parse(out) as { data: string; to: number; hash: string };
  expect(node.hash).toMatch(/^[0-9a-f]{16}$/);

  await page.goto(`/${DEBUG_QUERY}`);
  await page.waitForFunction(() => typeof window.__qoti?.runSnapshot === 'function');
  const browserHash = await page.evaluate(([data, to]) => window.__qoti.runSnapshot(data, to), [
    node.data,
    node.to,
  ] as const);
  console.log(`town fixture year: node ${node.hash}, browser ${browserHash}`);
  expect(browserHash).toBe(node.hash);
});
