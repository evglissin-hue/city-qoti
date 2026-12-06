// P6C: the closer camera's shots and numbers (a script, not a spec), the same cameras before and
// after: a street before a home door, where the children play and the bench on the green, at the
// given distances, by day, golden hour and night; draws and triangles at rest and moving.
//   QOTI_CLIENT_PORT=5296 QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p6c-shots.mjs <prefix> [distances] [hours] [spots] [quality]
// e.g. ... p6c-before 12 11,18.5,22 street,play,green medium
// A distance written `12p30` also pins the pitch (degrees), for today's closest view (12 tiles, 30).
// Saves docs/build/screenshots/<prefix>-<spot>-<distance>-<hour>.jpg (QOTI_SHOTS=0 for numbers only).
import { chromium } from '@playwright/test';

const [
  prefix = 'p6c-before',
  distances = '12p30',
  hours = '11,18.5,22',
  spots = 'street,play,green',
  quality = 'medium',
] = process.argv.slice(2);
const port = process.env.QOTI_CLIENT_PORT ?? 5173;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const shots = process.env.QOTI_SHOTS !== '0';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('console.error', m.text().slice(0, 400));
});
await page.route('**/api/**', (r) => r.abort());
await page.goto(`http://localhost:${port}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.waitForTimeout(6000);
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
const s = await page.evaluate(() => window.__qoti.p5eSpots());
const at = { street: s.home, play: s.play, green: s.bench };
const yawOf = { street: s.homeYaw, play: 0.5, green: 0.5 };
const rows = [];
const stats = () =>
  page.evaluate(() => {
    const st = window.__qoti.stats();
    return { draws: st?.drawCalls, tris: st?.triangles, mode: st?.mode };
  });
for (const spot of spots.split(',')) {
  for (const dist of distances.split(',')) {
    const [d, p] = dist.split('p').map(Number);
    for (const hour of hours.split(',').map(Number)) {
      await page.evaluate((h) => window.__qoti.setHour(h), hour);
      await page.evaluate(
        ([x, z, dd, yaw, pitch]) => {
          const q = window.__qoti;
          const rig = q.renderer().rig;
          q.look(x - 0.5, z - 0.5, dd, yaw - rig.look.yaw, 0);
          if (pitch) {
            const v = rig.saveView();
            rig.restoreView({ ...v, pitch: (pitch * Math.PI) / 180 });
          }
        },
        [at[spot][0], at[spot][1], d, yawOf[spot], p || 0],
      );
      await page.waitForTimeout(6000);
      const rest = await stats();
      const name = `${prefix}-${spot}-${dist}-${hour}`;
      if (shots)
        await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 80, timeout: 240000 });
      // Moving: a slow turn, sampled mid-turn.
      await page.evaluate(() => window.__qoti.renderer().rig.rotateBy(0.15, 0));
      await page.waitForTimeout(120);
      const moving = await stats();
      rows.push({ spot, dist, hour, rest, moving });
      console.log(name, JSON.stringify(rest), JSON.stringify(moving));
    }
  }
}
console.log(`| ${quality} | distance | hour | at rest: draws, triangles, mode | moving: draws, triangles |`);
console.log('|---|---|---|---|---|');
for (const r of rows)
  console.log(
    `| ${r.spot} | ${r.dist} | ${r.hour} | ${r.rest.draws}, ${r.rest.tris}, ${r.rest.mode} | ${r.moving.draws}, ${r.moving.tris} |`,
  );
await browser.close();
