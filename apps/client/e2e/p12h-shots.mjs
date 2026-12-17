// P12H: the New Valley picker with its three valleys, then a founded valley of each lean from above.
// Needs the client dev server on QOTI_CLIENT_PORT (5258 in the P12 wave).
//   node apps/client/e2e/p12h-shots.mjs <out dir> [leans, comma separated]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'p12h-shots', only = 'river,plain,works,garden,shrine'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = process.env.QOTI_CLIENT_PORT ?? 5258;
const browser = await chromium.launch({
  ...(process.env.QOTI_CHROMIUM ? { executablePath: process.env.QOTI_CHROMIUM } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`http://localhost:${port}/?debug&quality=low&noguide`);

const mapsReady = () =>
  page.waitForFunction(() => document.querySelectorAll('.tf-valley-map.is-ready').length === 3, null, {
    timeout: 240000,
  });

await page.getByTestId('new-solo').click({ timeout: 240000 });
await mapsReady();
await page.getByTestId('valley-card-0').click();
await page.screenshot({ path: `${out}/picker.png` });
console.log(`${out}/picker.png`);

for (const lean of only.split(',')) {
  if (
    !(await page
      .getByTestId('valley-picker')
      .isVisible()
      .catch(() => false))
  ) {
    await page.getByTestId('new-solo').click({ timeout: 240000 });
  }
  // Deal until a card of this lean is on offer.
  for (let k = 0; k < 20 && (await page.locator(`[data-lean="${lean}"]`).count()) === 0; k++)
    await page.getByTestId('valley-deal').click();
  const card = page.locator(`[data-lean="${lean}"]`).first();
  const seed = await card.getAttribute('data-seed');
  await card.click();
  await page.getByTestId('found-valley').click();
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  const at = await page.evaluate((l) => {
    const mark = l === 'garden' ? 'old-summerhouse' : l === 'shrine' ? 'old-shrine' : null;
    const piece = mark ? window.__qoti.decorOf(mark)[0] : null;
    const [x0, z0, x1, z1] = window.__qoti.mirror().meta.startArea;
    return {
      start: [(x0 + x1) / 2, (z0 + z1) / 2],
      piece,
      lean: window.__qoti.mirror?.().settings?.value?.lean,
    };
  }, lean);
  await page.evaluate(() => window.__qoti.setHour?.(11));
  // From above, over the town and (where there is one) its landmark.
  const [sx, sz] = at.start;
  const [cx, cz] = at.piece ? [(sx + at.piece[0]) / 2, (sz + at.piece[1]) / 2] : [sx, sz];
  const span = at.piece ? Math.hypot(at.piece[0] - sx, at.piece[1] - sz) : 0;
  await page.evaluate(
    ([x, z, d]) => window.__qoti.look(x, z, d, 0, -0.5),
    [cx, cz, Math.max(90, span * 1.6)],
  );
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}/${lean}.png` });
  console.log(`${out}/${lean}.png`, seed, JSON.stringify(at));
  if (at.piece) {
    await page.evaluate(([x, z]) => window.__qoti.look(x, z, 28, 0, -0.2), at.piece);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/${lean}-landmark.png` });
    console.log(`${out}/${lean}-landmark.png`);
  }
  await page.getByTestId('menu-open').click();
  await page.getByTestId('leave').click();
  await page.getByTestId('new-solo').waitFor({ timeout: 240000 });
}
await browser.close();
