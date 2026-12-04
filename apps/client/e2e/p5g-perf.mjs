// P5G perf probe (a script, not a spec): draws and triangles in the grown village with each moment
// on and off, from the moment's own camera (Medium, 16 tiles) and the opening camera (Low), plus the
// moments layer's own triangles and whether a resting view settles to idle.
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p5g-perf.mjs
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const rows = [];
for (const quality of ['low', 'medium']) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  const measure = async () => {
    await page.waitForTimeout(5000);
    return page.evaluate(() => {
      const st = window.__qoti.stats();
      const lt = window.__qoti.layerTriangles() ?? {};
      return {
        draws: st?.drawCalls,
        tris: st?.triangles,
        moments: lt.moments ?? lt['layer:moments'] ?? 0,
        mode: st?.mode,
      };
    });
  };
  rows.push({ quality, what: 'opening camera', ...(await measure()) });
  for (const kind of quality === 'medium' ? ['wedding', 'baby', 'supper', 'snow'] : []) {
    const at = await page.evaluate((k) => {
      window.__qoti.moment(k, 0);
      const p = window.__qoti
        .moments()
        .find((q) => q.kind === k && (q.key.endsWith('forced') || k === 'supper' || k === 'snow'));
      window.__qoti.moment(null);
      return p?.at;
    }, kind);
    if (!at) continue;
    await page.evaluate(([x, z]) => window.__qoti.look(x, z, 16, 0, 0), at);
    rows.push({ quality, what: `${kind} off`, ...(await measure()) });
    await page.evaluate((k) => window.__qoti.moment(k, k === 'wedding' ? 100 : 0), kind);
    rows.push({ quality, what: `${kind} on`, ...(await measure()) });
    await page.evaluate(() => window.__qoti.moment(null));
  }
  await page.close();
}
console.log('| preset | view | draws | triangles | moments layer | mode |');
console.log('|---|---|---|---|---|---|');
for (const r of rows)
  console.log(`| ${r.quality} | ${r.what} | ${r.draws} | ${r.tris} | ${r.moments} | ${r.mode} |`);
await browser.close();
