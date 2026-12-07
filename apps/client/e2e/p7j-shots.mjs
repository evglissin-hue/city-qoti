// P7J shots (a script, not a spec): the County Show on the grown valley. The judge is staged today with
// the debug hook (`__qoti.judge(hour)`), at a stop with the crowd, walking, and at the town hall for
// the results; the rosettes and plaque on the hall from a made-up result; the results card.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7j-shots.mjs [shot ...]
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/p7j-<shot>.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 6000);

// name: [what, stop index (-1 the hall), ticks into the stop, light hour, distance, yaw, tilt, weather]
const SHOTS = {
  'judge-stop': ['judge', 0, 30, 17.5, 3, 0.6, -0.1],
  'judge-garden': ['judge', 1, 30, 18.5, 4.5, -0.4, 0.1],
  'judge-walk': ['walk', 2, -25, 18, 3.2, 0.3, -0.1],
  'judge-mid': ['judge', 2, 30, 18.5, 9, 0.4, 0.05],
  'hall-results': ['judge', -1, 110, 19.8, 3.6, 0.2, -0.1],
  'hall-rosettes': ['rosettes', -1, 0, 15, 3.2, 0.1, -0.15],
  'hall-rosettes-dusk': ['rosettes', -1, 0, 19.6, 4.5, -0.35, -0.05],
  'storm-walk': ['judge', -1, 40, 19.8, 4, 0.2, -0.05, 'storm'],
  card: ['card'],
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, [what, stop, into, hour, dist, yaw, tilt, weather]] of Object.entries(SHOTS)) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=medium&season=summer&day=4${weather ? `&weather=${weather}` : ''}`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const label of ['Done', 'Close', 'Later']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  if (what === 'card') {
    await page.evaluate(() => window.__qoti.showCard());
    await page.waitForTimeout(1500);
    const file = `${out}/p7j-${name}.jpg`;
    await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
    console.log(file);
    await page.close();
    continue;
  }
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  if (weather === 'storm') {
    await page.evaluate(() => {
      const m = window.__qoti.mirror();
      m.weather.value = { ...m.weather.value, today: 'storm' };
    });
  }
  const plan = await page.evaluate(() => window.__qoti.judge(17));
  if (!plan) {
    console.log(name, 'no judge planned');
    await page.close();
    continue;
  }
  const s = plan.stops[stop < 0 ? plan.stops.length - 1 : Math.min(stop, plan.stops.length - 1)];
  // The hour that puts the judge `into` ticks into the stop (before it, when negative: walking up).
  const day0 = plan.day * 4800 - 1200;
  const at = (s.from + into - day0) / 200;
  let [x, z, face] = [s.at.x, s.at.z, s.at.heading];
  if (what === 'rosettes') {
    await page.evaluate(() => {
      const m = window.__qoti.mirror();
      m.show.value = [
        {
          year: 0,
          tick: m.tick.value - 100,
          classes: [
            { cls: 'harvest', raw: 1, value: 1, rosette: 3 },
            { cls: 'bake', raw: 1, value: 1, rosette: 1 },
            { cls: 'stall', raw: 1, value: 1, rosette: 2 },
            { cls: 'trades', raw: 1, value: 1, rosette: 0 },
            { cls: 'gardens', raw: 1, value: 1, rosette: 4 },
            { cls: 'evenings', raw: 1, value: 1, rosette: 2 },
            { cls: 'naturalist', raw: 1, value: 1, rosette: 0 },
            { cls: 'village', raw: 1, value: 1, rosette: 3 },
          ],
        },
      ];
    });
    await page.evaluate(() => window.__qoti.judge(null));
    // Face the hall's front: from the judge's spot on the step, looking back at the door.
    face = face + Math.PI;
  } else {
    await page.evaluate((h) => window.__qoti.judge(h), at);
  }
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
  await page.evaluate(
    ([px, pz, d, h, yw, tl]) => {
      window.__qoti.setHour(h);
      window.__qoti.look(px, pz, d, yw, tl);
    },
    [x, z, dist, hour, face - Math.PI + yaw, tilt],
  );
  await page.waitForTimeout(wait);
  const file = `${out}/p7j-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log(file, JSON.stringify({ x, z, stops: plan.stops.map((t) => t.kind), crowd: s.crowd.length }));
  await page.close();
}
await browser.close();
