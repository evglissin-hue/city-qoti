// P5B: trees in the game, before and after, from fixed cameras by season, hour and quality.
//   QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p5b-shots.mjs <tag> [season] [hours] [quality] [cams]
// e.g. ... before summer 11,18.5,23 medium open,village,edge,close,canopy
// saves docs/build/screenshots/p5b-<tag>-<season>-<hour>-<cam>[-<quality>].jpg and prints draws and
// triangles per shot. QOTI_OUT moves the output folder (scratch looks while iterating).
import { chromium } from '@playwright/test';
const [tag, season = 'summer', hours = '11', quality = 'medium', cams = 'open,village,edge,close,canopy'] =
  process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const HOUR_NAME = { 9: 'morning', 11: 'day', 18.5: 'golden', 23: 'night' };
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console', m.text()));
await page.goto(
  `http://localhost:${port}/?debug&fixture=grown&quality=${quality}&season=${season}&day=${process.env.QOTI_DAY ?? 3}&weather=clear&clean`,
);
await page.waitForFunction(() => window.__qoti?.grownInfo?.(), null, { timeout: 180000 });
await page.waitForTimeout(8000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
const info = await page.evaluate(() => ({ g: window.__qoti.grownInfo(), f: window.__qoti.forestEdge() }));
const c = [(info.g.box[0] + info.g.box[2]) / 2, (info.g.box[1] + info.g.box[3]) / 2];
const f = info.f ?? c;
// The street-level camera (P6C: down to 4.5 tiles) at a home's door.
const spots = await page.evaluate(() => window.__qoti.p5eSpots?.() ?? null);
const home = spots?.home ?? c;
// name: [at, distance, turn, tilt]
const CAMS = {
  open: [c, 60, 0, -0.5],
  village: [c, 30, 0, -0.35],
  edge: [f, 11, 0, -0.25],
  close: [f, 6, 0, -0.2],
  street: [home, 5, 0, 0],
  street2: [home, 5, 0, -0.6],
  // The owner's close-up: right over the canopy, looking down into the crowns.
  canopy: [[f[0] + 1, f[1] - 2], 3.2, 0, 0.1],
};
for (const h of hours.split(',')) {
  for (const n of cams.split(',')) {
    const [at, d, turn, tilt] = CAMS[n];
    await page.evaluate(
      ([x, z, dd, tu, t, hh]) => {
        window.__qoti.setHour(+hh);
        window.__qoti.look(x, z, dd, tu, t);
      },
      [at[0], at[1], d, turn, tilt, h],
    );
    await page.waitForTimeout(Number(process.env.QOTI_WAIT ?? 12000));
    const st = await page.evaluate(() => ({ s: window.__qoti.stats(), l: window.__qoti.layerTriangles?.() }));
    const name = `p5b-${tag}-${season}-${HOUR_NAME[h] ?? h}-${n}${quality === 'medium' ? '' : `-${quality}`}`;
    console.log(name, 'draws', st.s?.drawCalls, 'tris', st.s?.triangles, 'trees', st.l?.trees, st.s?.mode);
    if (process.env.QOTI_LAYERS) console.log(JSON.stringify(st.l));
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
  }
}
await browser.close();
