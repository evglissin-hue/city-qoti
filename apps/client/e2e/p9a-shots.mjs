// P9A shots (a script, not a spec): the town hall's clock by day, dusk and night, close and wide.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8901 npm run dev
//   QOTI_PREFIX=p9a-before QOTI_CLIENT_PORT=5291 node apps/client/e2e/p9a-shots.mjs [shot names]
// 1366 x 768 JPEG (quality 85) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p9a-after';

// [name, hour, distance, turn, tilt, side (quarter turns from the hall's front)]
const SHOTS = [
  ['night-owner', 22, 3.2, 0, 0.35, 0],
  ['night-belfry', 22, 3.5, 0, -1.2, 0],
  ['night-front', 22, 5, 0, -0.25, 0],
  ['night-right', 22, 5, 0, -0.25, 1],
  ['night-back', 22, 5, 0, -0.25, 2],
  ['day-front', 13, 5, 0, -0.25, 0],
  ['day-right', 13, 5, 0, -0.25, 1],
  ['day-back', 13, 5, 0, -0.25, 2],
  ['day-left', 13, 5, 0, -0.25, 3],
  ['dusk-front', 18.5, 5, 0, -0.25, 0],
  ['night-wide', 22, 26, 0, -0.5, 0],
  ['night-street', 22, 9, 0, -0.3, 0],
];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=medium&season=autumn&day=3&weather=clear`,
);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
for (const label of ['Done', 'Close', 'Later']) {
  const b = page.getByRole('button', { name: label, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
for (const [name, hour, dist, turn, tilt, side] of SHOTS) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  await page.evaluate(
    ([h, d, tn, tl, sd, def]) => {
      const q = window.__qoti;
      const hall = [...q.mirror().buildings.values()].find((b) => b.def === def);
      q.setHour(h);
      q.look(hall.x + 1, hall.z + 1, d, tn, tl);
      const a = (-(hall.rot + sd) * Math.PI) / 2;
      q.face(-Math.sin(a), -Math.cos(a));
    },
    [hour, dist, turn, tilt, side, process.env.QOTI_DEF ?? 'town-hall'],
  );
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${prefix}-${name}.jpg`, type: 'jpeg', quality: 85 });
  console.log('shot', name);
}
await browser.close();
