// P7C numbers (a script, not a spec): draw calls, triangles and the frame's mode with the musicians
// out and with nobody out, from the same cameras on the grown valley, on Medium and Low.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7c-perf.mjs
// "None" plans the music as at 03:00 (nobody out) under the same light and the same doings.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
// [name, season, the place to look at (null: the opening camera), distance, hour with, hour without]
const CAMS = [
  ['opening', 'summer', null, 0, 10.5, 3],
  ['market-10', 'summer', 'market', 10, 10.5, 3],
  ['fields-25', 'summer', 'fields', 25, 10.5, 3],
  ['carolers-10', 'winter', 'street', 10, 19.25, 3],
];
for (const quality of ['medium', 'low']) {
  for (const season of ['summer', 'winter']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('pageerror:', e.message));
    await page.route('**/api/**', (r) => r.abort());
    await page.goto(
      `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=${season}&day=3`,
    );
    await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
    for (const [name, s, place, dist, withHour, noneHour] of CAMS) {
      if (s !== season) continue;
      const at = await page.evaluate(
        ([h, p]) => {
          window.__qoti.setHour(h);
          return window.__qoti.musicians().find((m) => m.place === p) ?? null;
        },
        [withHour, place],
      );
      if (place && at)
        await page.evaluate(([x, z, d]) => window.__qoti.look(x, z, d, 0.4, 0.08), [at.x, at.z, dist]);
      const row = {};
      for (const [label, hour] of [
        ['with', withHour],
        ['none', noneHour],
      ]) {
        await page.evaluate((h) => window.__qoti.musiciansHour(h), hour);
        // The stats swing with the kind of frame last drawn (a still frame's parts, a moving one):
        // the most over twenty looks in ten seconds is the number that holds.
        await page.waitForTimeout(4000);
        const st = { draws: 0, tris: 0, out: 0, layer: 0 };
        for (let i = 0; i < 20; i++) {
          await page.waitForTimeout(500);
          const one = await page.evaluate(() => {
            const s = window.__qoti.stats();
            const lt = window.__qoti.layerTriangles?.() ?? {};
            return {
              draws: s.drawCalls,
              tris: s.triangles,
              out: window.__qoti.musicians().length,
              layer: lt.musicians ?? 0,
            };
          });
          st.draws = Math.max(st.draws, one.draws);
          st.tris = Math.max(st.tris, one.tris);
          st.out = one.out;
          st.layer = one.layer;
        }
        row[label] = st;
      }
      console.log(quality, name, JSON.stringify(row));
    }
    await page.close();
  }
}
await browser.close();
