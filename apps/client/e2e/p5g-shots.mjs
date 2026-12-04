// P5G shots (a script, not a spec): the moments on the grown valley, each started now with the
// debug hook (`__qoti.moment(kind, ago)`), close and mid, by day, at golden hour and at night.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_PREFIX=p5g-after QOTI_CLIENT_PORT=5291 node apps/client/e2e/p5g-shots.mjs [shot ...]
// With QOTI_PREFIX=p5g-before no moment is started (the same cameras on the plain village).
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p5g-after';
const before = prefix.includes('before');
const wait = Number(process.env.QOTI_WAIT ?? 6000);
const quality = process.env.QOTI_QUALITY ?? 'medium';

// name: [moment, ticks ago, season, hour, distance, yaw, tilt, where: 'start' (the couple's door) or 'at']
const SHOTS = {
  'wedding-walk': ['wedding', 150, 'summer', 18.4, 5, 0.15, -0.3, 'walk'],
  'wedding-hall': ['wedding', 'pause', 'summer', 18.8, 7.5, 0, 0.12, 'at'],
  'wedding-mid': ['wedding', 'pause', 'summer', 17.2, 20, 0.4, 0.1, 'at'],
  'baby-day': ['baby', 0, 'spring', 11, 6, -0.3, 0.05, 'at'],
  'baby-mid': ['baby', 0, 'spring', 16.5, 20, 0.3, 0.1, 'at'],
  'supper-dusk': ['supper', 0, 'autumn', 19.2, 7.5, 0.5, 0.05, 'at'],
  'supper-night': ['supper', 0, 'autumn', 21.5, 8.5, 0.9, 0.05, 'at'],
  'supper-mid': ['supper', 0, 'autumn', 18.2, 20, 0.5, 0.1, 'at'],
  'snow-morning': ['snow', 0, 'winter', 9.5, 7, 0.3, 0.1, 'at'],
  'snow-mid': ['snow', 0, 'winter', 10, 20, 0.3, 0.1, 'at'],
};

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, [kind, ago, season, hour, dist, yaw, tilt, where]] of Object.entries(SHOTS)) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=${season}&day=${kind === 'snow' ? 2 : 3}`,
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
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  // Plan the moment to find the camera's spot (before shots plan it too, then stop it again).
  const plan = await page.evaluate((k) => {
    window.__qoti.moment(k, 0);
    return (
      window.__qoti.moments().find((p) => p.kind === k && p.key.endsWith('forced')) ??
      window.__qoti.moments().find((p) => p.kind === k)
    );
  }, kind);
  if (!plan?.at) {
    console.log(name, 'no moment planned');
    await page.close();
    continue;
  }
  let [x, z, face] = plan.at;
  let turn = face - 0.5 + yaw;
  // The wedding: a little way along the walk, or the pause at the hall's door.
  let back = ago;
  if (kind === 'wedding') {
    if (ago === 'pause') back = plan.outTicks + 30;
    if (where === 'walk') {
      let d = back * 0.045;
      for (let i = 1; i < plan.path.length; i++) {
        const [ax, az] = plan.path[i - 1];
        const [bx, bz] = plan.path[i];
        const l = Math.hypot(bx - ax, bz - az);
        if (d <= l || i === plan.path.length - 1) {
          const t = Math.min(1, d / l);
          [x, z] = [ax + (bx - ax) * t, az + (bz - az) * t];
          turn = Math.atan2(bx - ax, bz - az) - 0.5 + yaw;
          break;
        }
        d -= l;
      }
    }
  }
  await page.evaluate(([k, a]) => window.__qoti.moment(k, a), [before ? null : kind, back]);
  // Photo mode's free camera, so the close shots can come in near and low.
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
  await page.evaluate(
    ([px, pz, d, h, yw, tl]) => {
      window.__qoti.setHour(h);
      window.__qoti.look(px, pz, d, yw, tl);
    },
    [x, z, dist, hour, turn, tilt],
  );
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log(file, JSON.stringify({ x, z, people: plan.people.length }));
  await page.close();
}
await browser.close();
