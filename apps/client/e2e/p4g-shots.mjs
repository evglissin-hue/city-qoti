// P4G shots (a script, not a spec): the festival site by day and at dusk, in each season, and the
// fireworks finale, from the seasons showcase (`__qoti.seasonsShowcase()`) on the hamlet fixture.
//   QOTI_CLIENT_PORT=5267 QOTI_RELAY_PORT=8877 npm run dev
//   QOTI_PREFIX=p4g-before QOTI_CLIENT_PORT=5267 node apps/client/e2e/p4g-shots.mjs [shot ...]
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5267}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p4g-after';
const wait = Number(process.env.QOTI_WAIT ?? 6000);

// name: [season, hour, camera distance, yaw, what: 'festival' | 'fireworks' | 'dance']
const SHOTS = {
  'spring-day': ['spring', 14, 11, 0.5, 'festival'],
  'summer-day': ['summer', 14, 11, 0.5, 'festival'],
  'autumn-day': ['autumn', 14, 11, 0.5, 'festival'],
  'winter-day': ['winter', 14, 11, 0.5, 'festival'],
  'autumn-dusk': ['autumn', 19.4, 11, 0.5, 'festival'],
  'spring-dusk': ['spring', 19.4, 11, 0.5, 'festival'],
  'summer-dusk': ['summer', 19.4, 11, 0.5, 'festival'],
  'winter-dusk': ['winter', 19.4, 11, 0.5, 'festival'],
  'autumn-night': ['autumn', 21.3, 12, 0.5, 'festival'],
  fireworks: ['autumn', 21.5, 26, 0.3, 'fireworks'],
  // Every resident of the grown valley dances at the site (the debug hook forces it).
  dance: ['summer', 19.3, 6.5, 0.5, 'dance'],
  'dance-wide': ['spring', 14, 16, 0.5, 'dance'],
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, [season, hour, dist, yaw, what]] of Object.entries(SHOTS)) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=${what === 'dance' ? 'grown' : 'hamlet'}&clean&noguide&fixedres&quality=medium&season=${season}&day=3`,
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
  // The season's name in the URL tints the world; the festival's dressing reads the clock's, so set it too.
  await page.evaluate((n) => {
    const m = window.__qoti.mirror();
    m.clock.value = { ...m.clock.value, season: n };
  }, ['spring', 'summer', 'autumn', 'winter'].indexOf(season));
  const sc = await page.evaluate(() => window.__qoti.seasonsShowcase());
  const s = sc.spots.find((p) => p[0] === 'festival');
  const [x, z] = s ? [s[1], s[2]] : sc.center;
  if (what === 'dance') await page.evaluate(() => window.__qoti.festivalLive?.(true));
  if (what === 'fireworks') await page.evaluate(([fx, fz]) => window.__qoti.fireworks(fx, fz, 3.9), [x, z]);
  await page.evaluate(
    ([px, pz, d, h, yw]) => {
      window.__qoti.setHour(h);
      window.__qoti.look(px, pz, d, yw, 0);
    },
    [x, z, dist, hour, yaw],
  );
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log(file);
  await page.close();
}
await browser.close();
