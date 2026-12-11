// P11G shots (a script, not a spec): a dog at heel and a dog on its doorstep in the grown fixture, at
// the play camera and close. `heel`: the sim runs from the fixture's evening to QOTI_AT (8.5) at speed
// 3, then at speed 1 a dog out with one of its family is found and shot as it goes (the camera put on
// it just before each shot). `home`: with the sim paused at the fixture's start, the day's weather
// made fine in this client's mirror (the grown fixture rains), each of QOTI_HOURS is lit and a dog
// keeping its step is shot (sitting at 19, flopped at noon, asleep at 23).
//   QOTI_CLIENT_PORT=5284 QOTI_RELAY_PORT=5384 npm run dev
//   QOTI_CLIENT_PORT=5284 node apps/client/e2e/p11g-game-shots.mjs <before|after> [heel|home]
// Env: QOTI_HOURS (home: "19,12,23"), QOTI_DAY (the fixture day, 3), QOTI_AT (the sim hour, 8.5), QOTI_DISTS ("9,3"), QOTI_OUT, QOTI_QUALITY (medium).
// 1366 x 768 JPEG (quality 82) into <out>/p11g-<label>-game-<heel|home>-<dist>[-<k>].jpg.
import { chromium } from '@playwright/test';

const label = process.argv[2] ?? 'after';
const which = process.argv[3] ?? 'heel';
const hours = (process.env.QOTI_HOURS ?? '19,12,23').split(',').map(Number);
const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5284}`;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const dists = (process.env.QOTI_DISTS ?? '9,3').split(',').map(Number);
const at = Number(process.env.QOTI_AT ?? 8.5);
const quality = process.env.QOTI_QUALITY ?? 'medium';

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=summer&day=${process.env.QOTI_DAY ?? 3}&weather=clear`,
);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
for (const name of ['Done', 'Close', 'Later']) {
  const b = page.getByRole('button', { name, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
await page.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));

/** Puts the play camera on a spot [x, z, heading], from the dog's side a little ahead, `dist` away. */
async function aim(spot, dist) {
  await page.evaluate(
    ([x, z, h, d]) => {
      const q = window.__qoti;
      // Looking along the dog's left, turned 40 degrees toward its front.
      const a = h + Math.PI / 2 + 0.7;
      const dx = -Math.sin(a);
      const dz = -Math.cos(a);
      const want = Math.atan2(-dx, -dz);
      const cur = q.renderer().rig.look.yaw;
      q.look(x - 0.5, z - 0.5, d, want - cur, 0);
    },
    [spot[0], spot[1], spot[2], dist],
  );
}

if (which === 'home') {
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  await page.evaluate(() => {
    const w = window.__qoti.mirror().weather;
    w.value = { ...w.value, today: 'clear' };
  });
  for (const hour of hours) {
    await page.evaluate((h) => window.__qoti.setHour(h), hour);
    await page.waitForTimeout(3000);
    const home = await page.evaluate(() => window.__qoti.p6gSpots().dogHome ?? null);
    console.log('home', hour, JSON.stringify(home));
    if (!home) continue;
    for (const dist of dists) {
      await aim(home, dist);
      await page.waitForTimeout(4000);
      const file = `${out}/p11g-${label}-game-home-${hour}-${dist}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
      console.log(file);
    }
  }
  await browser.close();
  process.exit(0);
}
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
const start = await page.evaluate(() => {
  const c = window.__qoti.mirror().clock.value;
  return c.day * 24 + c.hour + c.minute / 60;
});
const target = Math.floor(start / 24) * 24 + at + (start % 24 > at ? 24 : 0);
await page.waitForFunction(
  (tg) => {
    const c = window.__qoti.mirror().clock.value;
    return c.day * 24 + c.hour + c.minute / 60 >= tg;
  },
  target,
  { timeout: 1800000, polling: 1000 },
);
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));

// At heel: a few tries, each aimed just before its shot.
for (const dist of dists)
  for (let k = 0; k < 3; k++) {
    const spot = await page.evaluate(() => window.__qoti.p6gSpots().dogHeel ?? null);
    if (!spot) {
      console.log('no dog at heel yet');
      await page.waitForTimeout(3000);
      continue;
    }
    await aim(spot, dist);
    await page.waitForTimeout(300);
    const file = `${out}/p11g-${label}-game-heel-${dist}-${k}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
    console.log(file, JSON.stringify(spot));
    await page.waitForTimeout(1500);
  }

await browser.close();
