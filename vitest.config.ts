import { defineConfig } from 'vitest/config';

// One Vitest project per area, so failures say where they live. The tests come in two tiers:
// - fast (`npm test`): every test file but the *.long.test.ts ones, less the tests tagged long. Three
//   to four minutes on a four-core machine; run it on every change.
// - long (`npm run test:long`, scripts/test-long.mjs): the *.long.test.ts files and the tests tagged
//   long, which play the simulation for days, seasons and years (the autoplayer, the golden year, the
//   advisors, seed sweeps). CI runs it beside the fast tier; run it before a pull request.
// A file of nothing but such tests is named *.long.test.ts, so the fast tier never loads it; a slow
// test among quick ones is tagged `{ tags: ['long'] }`, on itself or its describe (keep its heavy
// setup in a hook, not the describe's body, which runs even when its tests are filtered out). Slow
// means it plays more than a day or two of the sim, sweeps many seeds, or takes more than about a
// second and a half on its own. `npx vitest run <file>` runs a whole file, both tiers.
export default defineConfig({
  // Client components are Preact; compile their JSX the same way Vite does for the app.
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: {
    // Generous: the sim tests are quick alone but share the machine with builds and browsers.
    testTimeout: 20_000,
    // Workers: Vitest's own count, one fewer than the cores. Every core is about a fifth faster (on
    // four cores, 285 s with three workers, 236 with four), but the tests that hold code to a time
    // budget (terrain and meadow chunks, street furniture, sound spots, gaps) then share their core
    // with a neighbor: on the CI host they ran two to four times slower and failed budgets the code
    // meets. Keep the spare core. (What is left is the host's own speed, which those tests allow for
    // with tools/measure/hostSpeed.ts.)
    tags: [
      {
        name: 'long',
        description: 'Plays the sim for days or more, or sweeps seeds: npm run test:long, not npm test.',
        timeout: 120_000,
      },
    ],
    projects: [
      { extends: true, test: { name: 'content', include: ['packages/content/**/*.test.ts'] } },
      {
        extends: true,
        test: {
          name: 'sim',
          include: ['packages/sim/**/*.test.ts'],
          setupFiles: ['packages/sim/test/places-verify.setup.ts'],
        },
      },
      { extends: true, test: { name: 'protocol', include: ['packages/protocol/**/*.test.ts'] } },
      { extends: true, test: { name: 'art', include: ['packages/art/**/*.test.ts'] } },
      { extends: true, test: { name: 'client', include: ['apps/client/src/**/*.test.ts'] } },
      { extends: true, test: { name: 'tools', include: ['tools/**/*.test.ts'] } },
      { extends: true, test: { name: 'repo', include: ['test/**/*.test.ts'] } },
    ],
  },
});
