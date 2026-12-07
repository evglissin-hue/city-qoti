// P7B: what the gathering and the bunting cost (a script, not a spec): draws and triangles at the
// gathering's camera on the grown valley, without and with a claim, on Low and Medium.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7b-perf.mjs
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const quality of ['low', 'medium']) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=summer&day=3`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  const at = await page.evaluate(() => {
    const p = window.__qoti.proclaim(260);
    window.__qoti.proclaim(null);
    return p.at;
  });
  const measure = async () => {
    await page.evaluate(([x, z]) => window.__qoti.look(x, z, 14, 0, 0), at);
    await page.waitForTimeout(5000);
    return page.evaluate(() => {
      const s = window.__qoti.stats();
      const layers = window.__qoti.layerTriangles?.() ?? {};
      return { draws: s.drawCalls, triangles: s.triangles, proclamation: layers.proclamation ?? 0 };
    });
  };
  const before = await measure();
  await page.evaluate(() => window.__qoti.proclaim(260));
  const after = await measure();
  console.log(quality, JSON.stringify({ before, after }));
  await page.close();
}
await browser.close();
