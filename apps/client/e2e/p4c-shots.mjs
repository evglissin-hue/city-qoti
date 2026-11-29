// P4C signs screenshots (a script, not a spec). Needs the client dev server:
//   QOTI_CLIENT_PORT=5263 QOTI_RELAY_PORT=8873 npm run dev
//   QOTI_PREFIX=p4c-before node apps/client/e2e/p4c-shots.mjs [scene ...]
// Scenes: poles (specialized buildings at levels 1 to 3), grown (the grown village, day and lamplight,
// with and without the Status overlay), probe (print what troubles the grown village holds).
// Env: QOTI_CLIENT_PORT, QOTI_OUT, QOTI_PREFIX, QOTI_CHROMIUM, QOTI_WAIT (game hours to run the sim before the grown shots).
import { chromium } from '@playwright/test';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5263);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p4c-after';
const scenes = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());

async function open(query) {
  await page.goto(`http://localhost:${port}/?debug&clean&quality=medium&noguide&${query}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const name of ['Done', 'Close', 'Later', 'Back to it']) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.count())
      await b
        .first()
        .click({ timeout: 1500 })
        .catch(() => {});
  }
}
async function shot(name, wait = 4000) {
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log('shot', file);
}

if (scenes.includes('poles')) {
  await open('fixture=village&season=summer&day=3');
  const placed = await page.evaluate(() => {
    const r = window.__qoti.villageShowcase(false, true);
    window.__qoti.submit({ t: 'time.setSpeed', speed: 0 });
    return r;
  });
  await page.addStyleTag({ content: '.game-ui { visibility: hidden !important; }' });
  for (const r of placed.levelRows) {
    if (!['foresters-lodge', 'quarry', 'fishery', 'brickworks'].includes(r.def)) continue;
    const span = 3 * (r.w + 1) - 1;
    await page.evaluate(
      ([h, x, z]) => {
        window.__qoti.setHour(h);
        window.__qoti.focusTile(x, z, 22);
      },
      [11, Math.round(r.x + span / 2), Math.round(r.z + r.d / 2)],
    );
    await shot(`levels-${r.def}`, 8000);
  }
}

if (scenes.includes('probe') || scenes.includes('grown')) {
  await open('fixture=grown');
  const info = await page.evaluate(() => {
    const m = window.__qoti.mirror();
    const rows = [];
    for (const b of m.buildings.values())
      if (b.rt?.status) rows.push([b.id, b.def, b.stage, b.rt.status, b.x, b.z]);
    return { tick: m.tick.value, n: m.buildings.size, rows };
  });
  console.log(JSON.stringify(info));
  const cpu = [];
  for (let i = 0; i < 5; i++) cpu.push(await page.evaluate(() => window.__qoti.layerCpu('overlays', 400)));
  console.log('overlays cpu ms/frame', cpu.map((x) => x.toFixed(4)).join(' '));
  if (scenes.includes('grown')) {
    const hours = Number(process.env.QOTI_WAIT ?? 0);
    if (hours > 0) {
      // Run the sim on (fast) so lasting troubles have held long enough to show.
      const start = info.tick;
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
      await page.waitForFunction(
        (t) => window.__qoti.mirror().tick.value >= t,
        start + hours * 200,
        { timeout: 600000 },
      );
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
    }
    const spot = await page.evaluate(() => {
      const m = window.__qoti.mirror();
      let sx = 0;
      let sz = 0;
      let n = 0;
      for (const b of m.buildings.values()) {
        sx += b.x;
        sz += b.z;
        n++;
      }
      return [Math.round(sx / n), Math.round(sz / n)];
    });
    await page.addStyleTag({ content: '.game-ui { visibility: hidden !important; }' });
    for (const dist of [70, 28]) {
      for (const [tag, hour] of [
        ['day', 11],
        ['night', 22],
      ]) {
        for (const lens of [null, 'status']) {
          await page.evaluate(
            ([h, s, d, l]) => {
              window.__qoti.setHour(h);
              window.__qoti.focusTile(s[0], s[1], d);
              window.__qoti.ui().overlay.value = l;
            },
            [hour, spot, dist, lens],
          );
          await shot(`grown-${dist}-${tag}-${lens ?? 'none'}`);
        }
      }
    }
  }
}
await browser.close();
