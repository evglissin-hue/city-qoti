// P6G shots (a script, not a spec): the figures up close on the grown fixture. The sim runs from the
// fixture's 23:00 to the morning (speed 3, the camera parked on empty ground), then pauses; each
// spot is shot at 12, 8 and 5 tiles (photo mode's free camera, at the pitch P6C's zoom curve gives),
// first with the near level off (before), then on.
//   QOTI_CLIENT_PORT=5267 QOTI_RELAY_PORT=8877 npm run dev
//   QOTI_CLIENT_PORT=5267 node apps/client/e2e/p6g-shots.mjs [spot ...]   (street, door, sheep, cows, cart, dog)
// Env: QOTI_HOURS (the light, "11,18.6"), QOTI_DISTS ("12,8,5"), QOTI_LEVELS ("before,after"),
// QOTI_AT (the sim hour to run to, 13), QOTI_OUT, QOTI_QUALITY (medium).
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/p6g-<before|after>-<spot>-<dist>-<hour>.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5267}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const hours = (process.env.QOTI_HOURS ?? '11,18.6').split(',').map(Number);
const dists = (process.env.QOTI_DISTS ?? '12,8,5').split(',').map(Number);
const levels = (process.env.QOTI_LEVELS ?? 'before,after').split(',');
const at = Number(process.env.QOTI_AT ?? 13);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const PITCH = { 12: 31, 8: 21.5, 5: 18 };

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(
  `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=summer&day=3&weather=clear`,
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
await page.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
const start = await page.evaluate(() => {
  const c = window.__qoti.mirror().clock.value;
  return c.day * 24 + c.hour + c.minute / 60;
});
// The next time the clock reads `at`.
const target = Math.floor(start / 24) * 24 + at + (start % 24 > at ? 24 : 0);
await page.waitForFunction(
  (tg) => {
    const c = window.__qoti.mirror().clock.value;
    return c.day * 24 + c.hour + c.minute / 60 >= tg;
  },
  target,
  { timeout: 1800000, polling: 1000 },
);
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
await page.waitForTimeout(1500);

// The spots, in world tiles with the yaw that looks at them best.
const spots = await page.evaluate(() => {
  const q = window.__qoti;
  const s = {};
  // The street: the three-tile cell with the most folk out of doors.
  const info = q.grownInfo();
  const p5 = q.p5eSpots();
  s.door = [p5.home[0], p5.home[1], p5.homeYaw];
  s.street = [info.street[0], info.street[1], 0.5];
  const folk = q.p6gFolk?.();
  if (folk) s.street = [folk[0], folk[1], 0.5];
  const beasts = q.p6gSpots?.() ?? {};
  for (const k of Object.keys(beasts)) s[k] = beasts[k];
  return s;
});
console.log(JSON.stringify(spots));
for (const [name, spot] of Object.entries(spots)) {
  if (only.length && !only.includes(name)) continue;
  if (!spot) continue;
  // A clear view: of twelve ways round, the one with the least standing between the camera and the spot
  // (buildings other than the spot's own, and trees, nearer ones counting more). The door keeps its front.
  if (name !== 'door') {
    let best = Infinity;
    for (let k = 0; k < 12; k++) {
      const yaw = (k / 12) * Math.PI * 2;
      const score = await page.evaluate(
        ([x, z, yaw]) =>
          new Promise((res) => {
            const r = window.__qoti.renderer();
            const m = window.__qoti.mirror();
            r.photo.setPhoto(true);
            r.rig.focus(x, z, 8, (21.5 * Math.PI) / 180);
            r.rig.rotateBy(yaw - r.rig.look.yaw, 0);
            r.rig.snap();
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const c = r.camera.position;
                const own = m.occupant(Math.floor(x), Math.floor(z));
                let sum = 0;
                for (let t = 0.5; t <= 7; t += 0.5) {
                  const px = Math.floor(x + ((c.x - x) * t) / 8);
                  const pz = Math.floor(z + ((c.z - z) * t) / 8);
                  for (const [ox, oz] of [
                    [0, 0],
                    [1, 0],
                    [-1, 0],
                    [0, 1],
                    [0, -1],
                  ]) {
                    const o = m.occupant(px + ox, pz + oz);
                    if ((o && o !== own) || m.tree(px + ox, pz + oz)) sum += (ox || oz ? 0.4 : 1) / t;
                  }
                }
                res(sum);
              }),
            );
          }),
        [spot[0], spot[1], yaw],
      );
      if (score < best - 1e-6) {
        best = score;
        spot[2] = yaw;
      }
    }
    console.log(name, 'yaw', spot[2].toFixed(2), 'blocked', best.toFixed(2));
  }
  for (const hour of hours)
    for (const dist of dists) {
      const cur = await page.evaluate(() => window.__qoti.renderer().rig.look.yaw);
      // Photo mode's free camera at the pitch P6C's zoom curve gives the default tilt at this distance.
      await page.evaluate(
        ([x, z, d, yaw, h, pitch]) => {
          const r = window.__qoti.renderer();
          r.photo.setPhoto(true);
          window.__qoti.setHour(h);
          r.rig.focus(x, z, d, pitch);
          r.rig.rotateBy(yaw, 0);
          r.rig.snap();
        },
        [spot[0], spot[1], dist, spot[2] - cur, hour, (PITCH[dist] ?? 25) * (Math.PI / 180)],
      );
      await page.waitForTimeout(4000);
      for (const level of levels) {
        await page.evaluate((on) => window.__qoti.p6gNear(on), level === 'after');
        await page.waitForTimeout(2500);
        const file = `${out}/p6g-${level}-${name}-${dist}-${String(hour).replace('.', '')}.jpg`;
        await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
        const st = await page.evaluate(() => {
          const s = window.__qoti.stats();
          return [s?.drawCalls, s?.triangles, JSON.stringify(window.__qoti.renderer().layer('agents').drawn)];
        });
        console.log(file, ...st);
      }
    }
}
await browser.close();
