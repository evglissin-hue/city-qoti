// P8G screenshots (not a spec). Needs the client dev server:
//   QOTI_CLIENT_PORT=5287 QOTI_RELAY_PORT=8897 npm run dev -w @qoti/client
//   QOTI_CLIENT_PORT=5287 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p8g-shots.mjs docs/build/screenshots p8g
// Pass `p8g-before` as the prefix on the unmodified code for the "before" shots.
// A fresh standard valley at 1440 x 900: a footpath with wildflowers scattered along it by the
// Flowers brush, a dragged row of six flower beds, and a close shot at about nine tiles.
import { chromium } from '@playwright/test';

const port = process.env.QOTI_CLIENT_PORT ?? '5287';
const out = process.argv[2] ?? 'docs/build/screenshots';
const prefix = process.argv[3] ?? 'p8g';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM || undefined,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.addInitScript(() =>
  localStorage.setItem('qoti.settings.v1', JSON.stringify({ uiScale: 1, reducedMotion: true })),
);
await page.goto(`http://localhost:${port}/?debug&quality=low&noguide&hour=13&season=summer`);
await page.getByTestId('new-solo').click();
await page.getByTestId('found-valley').click();
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 180000 });

// A footpath across open ground, and a second open run for the beds.
const run = await page.evaluate(() => {
  const q = window.__qoti;
  q.focusStart(28, true);
  const tiles = q.findRoadRun(16);
  if (tiles) q.submit({ t: 'road.paint', kind: 'path', tiles });
  return tiles;
});
if (!run) throw new Error('no room for a footpath');
await page.waitForTimeout(1500);
const [x0, z0] = run[0];
const [x1] = run[run.length - 1];
await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 16), [Math.round((x0 + x1) / 2), z0]);
await page.waitForTimeout(1500);

async function drag(tiles) {
  const pts = [];
  for (const [x, z] of tiles) pts.push(await page.evaluate(([a, b]) => window.__qoti.screenOf(a, b), [x, z]));
  await page.mouse.move(pts[0].x, pts[0].y);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(600);
}

// Twenty or so scattered along both sides of the path with the Flowers brush.
await page.evaluate(() => window.__qoti.setLens('hearth'));
await page.evaluate(() => window.__qoti.selectTool('flowers'));
await drag(run.slice(1, 9).map(([x, z]) => [x, z - 1]));
await drag(run.slice(7, 15).map(([x, z]) => [x, z + 1]));
await page.evaluate(() => window.__qoti.selectTool('inspect'));
await page.waitForTimeout(1500);
await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 13), [x0 + 7, z0]);
await page.waitForTimeout(1200);
console.log(
  'flowers placed',
  await page.evaluate(() => [
    window.__qoti.decorOf('wildflowers').length,
    window.__qoti.decorOf('flower-bed').length,
    window.__qoti.counts().decor,
  ]),
);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/${prefix}-wildflowers.png`, timeout: 120000 });

// A dragged row of six beds, three tiles off the path.
await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 12), [x0 + 10, z0 + 4]);
await page.waitForTimeout(800);
await page.evaluate(() => window.__qoti.selectTool('decor', 'flower-bed'));
const bedRow = Array.from({ length: 6 }, (_, i) => [x0 + 8 + i, z0 + 4]);
await drag(bedRow);
await page.evaluate(() => window.__qoti.selectTool('inspect'));
await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 12), [x0 + 10, z0 + 4]);
await page.waitForTimeout(1500);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/${prefix}-beds.png`, timeout: 120000 });

// Close, about nine tiles.
await page.evaluate(([x, z]) => window.__qoti.focusTile(x, z, 9), [x0 + 5, z0]);
await page.waitForTimeout(1500);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/${prefix}-close.png`, timeout: 120000 });
console.log('draw numbers', JSON.stringify(await page.evaluate(() => window.__qoti.layerTriangles?.())));
console.log('stats', JSON.stringify(await page.evaluate(() => window.__qoti.stats)));
await browser.close();
