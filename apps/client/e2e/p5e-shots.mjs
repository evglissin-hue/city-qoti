// P5E shots (a script, not a spec): a living village on the grown fixture, at the sim's own hours.
// The sim runs from the fixture's 23:00 to each shot's day and hour (at speed 3, the camera parked
// on empty ground meanwhile), then slows to speed 1 and shoots, so who is out is the sim's own.
//   QOTI_CLIENT_PORT=5267 QOTI_RELAY_PORT=8877 npm run dev
//   QOTI_PREFIX=p5e-before QOTI_CLIENT_PORT=5267 node apps/client/e2e/p5e-shots.mjs [spring|winter]
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
// Days are the fixture's calendar days of its season (it opens on day 2 at 23:00; day 3 rains).
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5267}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p5e-after';
const wait = Number(process.env.QOTI_WAIT ?? 5000);

// Each run: its URL look, then shots in time order: [name, day, hour, spot, distance, tilt, turn].
const RUNS = {
  spring: {
    query: '',
    shots: [
      ['rain-mid', 3, 10, 'home', 20, -0.3, 0],
      ['rain-close', 3, 10.2, 'home', 6, -0.42, 0],
      ['0800-mid', 4, 8, 'home', 20, -0.3, 0],
      ['0800-close', 4, 8.2, 'home', 6, -0.42, 0],
      ['1300-mid', 4, 13, 'home', 20, -0.3, 0],
      ['1300-close', 4, 13.2, 'home', 6, -0.42, 0],
      ['play-close', 4, 13.5, 'play', 6, -0.42, 0],
      ['play-mid', 4, 13.7, 'play', 20, -0.3, 0],
      ['bench-close', 4, 15, 'bench', 6, -0.42, 0],
      ['1800-mid', 4, 18, 'home', 20, -0.3, 0],
      ['1800-close', 4, 18.2, 'home', 6, -0.42, 0],
      ['2100-mid', 4, 21, 'home', 20, -0.3, 0],
      ['2100-close', 4, 21.2, 'home', 6, -0.42, 0],
    ],
  },
  winter: {
    query: '&season=winter&day=3&weather=snow',
    winter: true,
    shots: [
      ['winter-mid', 3, 11, 'home', 20, -0.3, 0],
      ['winter-close', 3, 11.2, 'home', 6, -0.42, 0],
      ['winter-play', 3, 13, 'play', 7, -0.42, 0],
    ],
  },
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [runName, run] of Object.entries(RUNS)) {
  if (only.length && !only.includes(runName)) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=medium${run.query}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const label of ['Done', 'Close', 'Later']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  const keepLook = async () => {
    if (!run.winter) return;
    // The URL pins the winter look; the doings read the Mirror's calendar and weather, so set them too.
    await page.evaluate(() => {
      const m = window.__qoti.mirror();
      m.clock.value = { ...m.clock.value, season: 3 };
      if (m.weather.value) m.weather.value = { ...m.weather.value, today: 'snow' };
    });
  };
  // The spots: the home door with the most neighbors' doors near it, and the bench nearest it.
  const spots = await page.evaluate(() => window.__qoti.p5eSpots?.() ?? null);
  if (!spots) throw new Error('__qoti.p5eSpots is missing');
  console.log(runName, JSON.stringify(spots));
  for (const [name, day, hour, spot, dist, tilt, turn] of run.shots) {
    if (only.length > 1 && !only.slice(1).some((o) => name.startsWith(o))) continue;
    // Park the camera on empty ground and run the sim to the shot's hour.
    await page.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));
    await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
    const target = day * 24 + hour;
    await page.waitForFunction(
      (tg) => {
        const c = window.__qoti.mirror().clock.value;
        return c.day * 24 + c.hour + c.minute / 60 >= tg;
      },
      target,
      { timeout: 1800000, polling: 1000 },
    );
    await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));
    await keepLook();
    const at =
      spot === 'play'
        ? await page.evaluate(() => window.__qoti.p5eSpots().play)
        : spot === 'bench'
          ? spots.bench
          : spots.home;
    // Face the home door (the camera in front of it); other spots keep the opening camera's yaw.
    const yaw = spot === 'home' ? spots.homeYaw : 0.5;
    const cur = await page.evaluate(() => window.__qoti.renderer().rig.look.yaw);
    await page.evaluate(
      ([x, z, d, tl, tn, h]) => {
        window.__qoti.setHour(h);
        // `look` adds the half tile; the spots are world tiles.
        window.__qoti.look(x - 0.5, z - 0.5, d, tn, tl);
      },
      [at[0], at[1], dist, tilt, turn + yaw - cur, hour],
    );
    await page.waitForTimeout(wait);
    const file = `${out}/${prefix}-${name}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
    const c = await page.evaluate(() => window.__qoti.mirror().clock.value);
    console.log(file, `day ${c.day} ${c.hour}:${String(c.minute).padStart(2, '0')}`);
  }
  await page.close();
}
await browser.close();
