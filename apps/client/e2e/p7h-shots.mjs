// P7H shots: the two new characters' letters and the Hearth's letter box in place (a script, not a
// spec), 1366 x 768 JPEG into docs/build/screenshots/p7h-*:
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npx vite --config apps/client/vite.config.ts apps/client --port 5291
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7h-shots.mjs
// The story views and letters are laid into this client's Mirror from content, exactly as the sim's
// story.step events carry them (the sim never hears of it): Myrtle on her fourth letter, Ansel on his
// second, then both finished.
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5291);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const root = process.cwd();

const browser = await chromium.launch({
  executablePath:
    process.env.QOTI_CHROMIUM ??
    '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://localhost:${port}/?debug&fixture=village&quality=low&noguide`);
await page.waitForFunction(() => window.__qoti?.mirror?.()?.residents.size > 0, null, { timeout: 180_000 });
await page.waitForTimeout(4000);

/** Lays the two arcs into the Mirror at the given steps; returns the letters' indexes by arc. */
async function lay(steps) {
  return page.evaluate(
    async ({ steps, root }) => {
      const { content } = await import(`/@fs${root}/packages/content/src/index.ts`);
      const q = window.__qoti;
      const m = q.mirror();
      const ids = q.residentIds();
      const letters = [];
      let k = 0;
      for (const [arcId, step] of Object.entries(steps)) {
        const arc = content.storyById.get(arcId);
        // A neighbor of the right species lends their face to the stamp.
        const face = ids.find((id) => m.residents.get(id)?.species === arc.character.species) ?? ids[k++];
        const name = `${arc.character.given} ${arc.character.family}`;
        const view = {
          arc: arcId,
          name,
          species: arc.character.species,
          residentId: face,
          step,
          steps: arc.steps.length,
        };
        if (arc.steps[step]) view.hint = arc.steps[step].hint;
        // The open step's parts, the first one done (as the sim's view would tick it).
        if (arc.steps[step]?.parts)
          view.parts = arc.steps[step].parts.map((p, i) => ({ lane: p.lane, text: p.text, done: i === 0 }));
        m.stories.set(arcId, view);
        const text = (i) =>
          i < 0 ? arc.hello : i < arc.steps.length ? arc.steps[i].letter : arc.finale.letter;
        for (let i = -1; i <= step; i++)
          letters.push({
            arc: arcId,
            from: name,
            residentId: face,
            text: text(i),
            tick: 4800 * (20 + i) + 2000,
            step: i,
          });
      }
      m.letters.value = letters;
      m.villageRevision.value++;
      return Object.fromEntries(
        Object.keys(steps).map((a) => [
          a,
          letters.map((l, i) => (l.arc === a ? i : -1)).filter((i) => i >= 0),
        ]),
      );
    },
    { steps, root },
  );
}

const shot = async (name) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/p7h-${name}.jpg`, type: 'jpeg', quality: 85 });
  console.log('shot', name);
};
const letter = async (index, name) => {
  await page.evaluate((i) => {
    window.__qoti.openPanel(null);
    window.__qoti.openLetter(i);
  }, index);
  await shot(name);
  await page.keyboard.press('Escape');
};

let at = await lay({ beekeeper: 3, clockmaker: 1 });
await letter(at.beekeeper[0], 'letter-beekeeper-hello');
await letter(at.beekeeper.at(-1), 'letter-beekeeper-step4');
await letter(at.clockmaker[0], 'letter-clockmaker-hello');
await letter(at.clockmaker.at(-1), 'letter-clockmaker-step2');
await page.evaluate(() => window.__qoti.openPanel('letters'));
await shot('letters-open-steps');
at = await lay({ beekeeper: 5, clockmaker: 4 });
await letter(at.beekeeper.at(-1), 'letter-beekeeper-finale');
await letter(at.clockmaker.at(-1), 'letter-clockmaker-finale');
await page.evaluate(() => window.__qoti.openPanel('letters'));
await shot('letters-finished');
await browser.close();
