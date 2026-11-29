// P4E: trees in the game: the opening camera, a forest edge 11 tiles out and close at 6, by season and hour.
//   QOTI_CLIENT_PORT=5265 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p4e-game-shots.mjs <name> [look] [hour]
// e.g. ... spring "season=spring&day=3&weather=clear" 11   (saves docs/build/screenshots/p4e-game-<name>-{open,edge,close}.jpg)
import { chromium } from '@playwright/test';
const [name, look = 'season=summer&day=3&weather=clear', hour = '11'] = process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.goto(`http://localhost:${port}/?debug&fixture=grown&quality=medium&${look}`);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 120000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '#ui-root, .hud, #root > *:not(canvas) { display: none !important }' });
const info = await page.evaluate(() => ({ g: window.__qoti.grownInfo(), f: window.__qoti.forestEdge() }));
const c = [(info.g.box[0] + info.g.box[2]) / 2, (info.g.box[1] + info.g.box[3]) / 2];
const shots = [
  ['open', c, 60, -0.5],
  ['edge', info.f ?? c, 11, -0.25],
  ['close', info.f ?? c, 6, -0.2],
];
for (const [n, at, d, tilt] of shots) {
  await page.evaluate(
    ([x, z, dd, t, h]) => {
      window.__qoti.setHour(+h);
      window.__qoti.look(x, z, dd, 0, t);
    },
    [at[0], at[1], d, tilt, hour],
  );
  await page.waitForTimeout(12000);
  const st = await page.evaluate(() => ({ s: window.__qoti.stats(), l: window.__qoti.layerTriangles?.() }));
  console.log(name, n, 'draws', st.s?.drawCalls, 'tris', st.s?.triangles, 'trees', st.l?.trees);
  await page.screenshot({
    path: `docs/build/screenshots/p4e-game-${name}-${n}.jpg`,
    type: 'jpeg',
    quality: 82,
  });
}
await browser.close();
