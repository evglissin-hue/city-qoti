// P7B shots (a script, not a spec): the Village Charter's day at the town hall on the grown valley,
// by day and at dusk, mid and close, and the title.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_PREFIX=p7b-after QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7b-shots.mjs [shot ...]
// With a prefix holding "before" no proclamation is started: the card is opened the old way.
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p7b-after';
const before = prefix.includes('before');
const wait = Number(process.env.QOTI_WAIT ?? 6000);
const quality = process.env.QOTI_QUALITY ?? 'medium';

// name: [hour, distance, yaw, tilt, ticks since the claim, card shown]
const SHOTS = {
  'day-mid': [11.5, 22, 0.25, 0.1, 260, false],
  'day-close': [11.5, 7, 0.1, -0.1, 260, false],
  'day-walk': [11.5, 14, 0.3, 0.05, 70, false],
  'day-card': [11.5, 22, 0.25, 0.1, 40, true],
  'dusk-mid': [19.4, 22, 0.25, 0.1, 260, false],
  'dusk-close': [19.4, 7, 0.1, -0.1, 260, false],
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

if (!only.length || only.includes('title')) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/`);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${prefix}-title.jpg`, type: 'jpeg', quality: 82 });
  console.log(`${out}/${prefix}-title.jpg`);
  await page.close();
}

for (const [name, [hour, dist, yaw, tilt, ago, card]] of Object.entries(SHOTS)) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=summer&day=3`,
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
  if (!card) await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  const hall = await page.evaluate(
    ([b, a]) => {
      const q = window.__qoti;
      const plan = !b && q.proclaim ? q.proclaim(a) : null;
      if (plan)
        return { x: plan.at[0], z: plan.at[1], turn: plan.at[2], folk: plan.folk.length, spans: plan.spans };
      const id = q.buildingsOf('town-hall')[0];
      const h = id === undefined ? null : q.mirror().buildings.get(id);
      return h ? { x: h.x + 1.5, z: h.z + 1.5, turn: 0 } : null;
    },
    [before, ago],
  );
  if (!hall) {
    console.log(name, 'no town hall');
    await page.close();
    continue;
  }
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
  await page.evaluate(
    ([px, pz, d, h, yw, tl]) => {
      window.__qoti.setHour(h);
      window.__qoti.look(px, pz, d, yw, tl);
    },
    [hall.x, hall.z, dist, hour, (hall.turn ?? 0) - 0.5 + yaw, tilt],
  );
  if (card) {
    await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(false));
    await page.evaluate(() => window.__qoti.rankUp('village'));
  }
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log(file, JSON.stringify(hall));
  await page.close();
}
await browser.close();
