// P9H shots (a script, not a spec): house dressing and the bandstand's program, on the grown valley
// with the Village projects finished (`project=all` puts up the bandstand).
//   QOTI_CLIENT_PORT=5298 QOTI_RELAY_PORT=8908 npm run dev
//   QOTI_CLIENT_PORT=5298 node apps/client/e2e/p9h-shots.mjs [shot ...]
// Every home is dressed the same (the whole valley at once, as Dress the whole street does a street),
// then the camera looks along the busiest street. 1366 x 768 JPEG (quality 85) into
// docs/build/screenshots/p9h-<shot>.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5298}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const wait = Number(process.env.QOTI_WAIT ?? 6000);
// Camera tweaks for trying angles (added to the shot's own).
const yawAdd = Number(process.env.QOTI_YAW ?? 0);
const tiltAdd = Number(process.env.QOTI_TILT ?? 0);

// name: [what, season, dressing or tune, hour, distance, yaw off the front, tilt, focus ahead of the front]
const STREET = [-0.4, -0.25, 0.5];
const SHOTS = {
  'spring-door': ['street', 'spring', 'door', 12, 7, ...STREET],
  'spring-front': ['street', 'spring', 'front', 12, 7, ...STREET],
  'summer-door': ['street', 'summer', 'door', 12, 7, ...STREET],
  'summer-front': ['street', 'summer', 'front', 12, 7, ...STREET],
  'autumn-door': ['street', 'autumn', 'door', 12, 7, ...STREET],
  'autumn-front': ['street', 'autumn', 'front', 12, 7, ...STREET],
  'winter-door': ['street', 'winter', 'door', 12, 7, ...STREET],
  'winter-front': ['street', 'winter', 'front', 12, 7, ...STREET],
  'winter-night': ['street', 'winter', 'front', 21, 6, ...STREET],
  'customize-home': ['customize-home', 'autumn', 'front', 12, 8, 0, 0, 0],
  'customize-bandstand': ['customize-band', 'summer', 'reels', 12, 9, 0, 0, 0],
  band: ['band', 'summer', 'airs', 16, 6.5, -0.4, -0.4, 2.4],
  'band-close': ['band', 'summer', 'airs', 16, 6, 0.35, -0.2, 0],
};

const HOMES = ['cottage', 'house', 'townhouse', 'herbalists-cottage', 'farmhouse', 'longhouse', 'terrace'];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [name, [what, season, pick, hour, d0, yaw, tilt, ahead]] of Object.entries(SHOTS)) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&project=all&clean&noguide&fixedres&quality=medium&season=${season}&day=2&weather=clear`,
  );
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
  for (const label of ['Done', 'Close', 'Later', 'Thank you', 'Back to it']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  // The weather and no festival, so the band plays on the day of the shot.
  await page.evaluate(() => {
    const m = window.__qoti.mirror();
    m.weather.value = { ...m.weather.value, today: 'clear' };
    m.festival.value = null;
  });
  const band = what === 'band' || what === 'customize-band';
  const spot = await page.evaluate(
    ([homes, band, pick]) => {
      const q = window.__qoti;
      const m = q.mirror();
      const all = [...m.buildings.values()];
      if (band) {
        const b = all.find((x) => x.def === 'bandstand');
        if (!b) return null;
        q.submit({ t: 'build.customize', id: b.id, custom: { tune: pick } });
        // Look only (this page's Mirror, never the sim): the grown fixture's trees crowd the stand's
        // front, so the shot clears them to see the listeners.
        q.paintLayer('tree', b.x - 6, b.z + 3, b.x + 9, b.z + 12, 0);
        return { id: b.id, x: b.x + 1.5, z: b.z + 1.5, rot: b.rot };
      }
      const hs = all.filter((b) => homes.includes(b.def) && b.stage === 'built');
      for (const h of hs) q.submit({ t: 'build.customize', id: h.id, custom: { dressing: pick } });
      let best = null;
      let most = -1;
      for (const h of hs) {
        const n = hs.filter((o) => Math.abs(o.x - h.x) + Math.abs(o.z - h.z) <= 9 && o.rot === h.rot).length;
        if (n > most) [best, most] = [h, n];
      }
      return best
        ? { id: best.id, x: best.x + 1, z: best.z + 1, rot: best.rot, homes: hs.length, near: most }
        : null;
    },
    [HOMES, band, pick],
  );
  if (!spot) {
    console.log(name, 'nothing to look at');
    await page.close();
    continue;
  }
  await page.waitForTimeout(1500);
  if (what.startsWith('customize')) {
    await page.evaluate((id) => {
      window.__qoti.setHour(12);
      window.__qoti.customize(id);
    }, spot.id);
    await page.evaluate(([x, z, d]) => window.__qoti.look(x, z, d, 0, 0), [spot.x, spot.z, d0]);
    // The panel scrolled to this track's row (and the street button under it).
    const row = page.getByTestId(band ? 'program-pick' : 'dress-street');
    await row.waitFor({ timeout: 20000 }).catch(() => {});
    await row.evaluate((el) => el.scrollIntoView({ block: 'end' })).catch(() => {});
  } else {
    await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
    await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
    // Look at the front: the camera stands out from the door side (rot 0 faces +z; the view starts at
    // a yaw of 0.5 and the camera sits at the focus plus (sin yaw, cos yaw)).
    // The focus `ahead` tiles out from the front (between the band and its listeners, say).
    const outward = (-spot.rot * Math.PI) / 2;
    const [fx, fz] = [spot.x + Math.sin(outward) * ahead, spot.z + Math.cos(outward) * ahead];
    await page.evaluate(
      ([x, z, d, h, turn, tl]) => {
        window.__qoti.setHour(h);
        window.__qoti.look(x, z, d, turn, tl);
      },
      [fx, fz, d0, hour, outward - 0.5 + yaw + yawAdd, tilt + tiltAdd],
    );
  }
  await page.waitForTimeout(wait);
  const file = `${out}/p9h-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 240000 });
  const extra = band
    ? await page.evaluate(() => {
        const p = window.__qoti.band();
        const on = (l) => window.__qoti.screenOfFp(Math.round(l.x * 256), Math.round(l.z * 256));
        return (
          p && {
            sound: p.sound,
            tick: p.tick,
            players: p.players.map((l) => [l.who, l.kind, on(l)]),
            listeners: p.listeners.map((l) => [l.who, l.from, l.to, on(l)]),
          }
        );
      })
    : null;
  console.log(file, JSON.stringify(spot), extra ? JSON.stringify(extra).slice(0, 600) : '');
  await page.close();
}
await browser.close();
