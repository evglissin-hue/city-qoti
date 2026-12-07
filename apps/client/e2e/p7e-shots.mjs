// P7E shots (a script, not a spec): the sky and the seasons on the grown fixture. Each group loads
// the page once with its own debug query (season, day, wind, weather); the cameras are found from
// the mirror's own tiles and buildings.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_PREFIX=p7e-before QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7e-shots.mjs [shot prefixes]
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
// QOTI_QUALITY=low prints the numbers on Low (QOTI_NOSHOT=1 leaves the pictures out).
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p7e-after';
const wait = Number(process.env.QOTI_WAIT ?? 5000);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const noShot = !!process.env.QOTI_NOSHOT;

// A shot: [name, spot, hour, distance, turn, tilt, prepare]. `prepare` names a step run in the page
// before the picture (after shots: bring a bird out, hold a kite up).
const GROUPS = [
  ['', [
    ['spring-roofs', 'roofs', 7.5, 13, 0, -0.45, 'stork'],
    ['spring-stork-near', 'stork', 7.5, 5, 0, -0.3, 'stork'],
  ]],
  ['&season=summer&day=3&weather=clear', [
    ['summer-meadow-dusk', 'meadow', 19.4, 14, 0, -0.45, 'swallows'],
  ]],
  ['&season=autumn&day=3&weather=clear', [
    ['autumn-sky', 'meadow', 7.6, 24, 0, -0.6, 'geese'],
    ['night-full', 'meadow', 23.5, 6, 0, -0.3, 'moon'],
    ['night-harvest', 'meadow', 19.6, 6, 0, -0.3, 'moon'],
    ['night-harvest-wide', 'hall', 20.75, 9, 0, -0.25, 'moon'],
  ]],
  ['&season=autumn&day=6&weather=clear', [['night-waning', 'meadow', 4, 6, 0, -0.3, 'moon']]],
  ['&season=summer&day=5&weather=clear', [['night-crescent', 'meadow', 20.8, 6, 0, -0.3, 'moon']]],
  ['&season=summer&day=3&weather=clear', [['night-new', 'meadow', 23, 6, 0, -0.3, 'star']]],
  ['&season=spring&day=1&weather=clear', [['night-quarter', 'meadow', 21.5, 6, 0, -0.3, 'moon']]],
  ['&season=spring&day=4&weather=clear&wind=0.9', [
    ['windy-green', 'hall', 14, 11, 0, -0.35, 'kites'],
    ['windy-hall-near', 'hall', 14.5, 5, 0, -0.3],
  ]],
  ['&season=winter&day=5&weather=frozen', [
    ['frost-street', 'door', 9, 4.5, 0, 0],
    ['frost-street-mid', 'door', 9.2, 22, 0, 0],
  ]],
];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
for (const [query, shots] of GROUPS) {
  const mine = shots.filter(([name]) => !only.length || only.some((o) => name.startsWith(o)));
  if (!mine.length) continue;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}${query}`);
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
  const spots = await page.evaluate(() => {
    const q = window.__qoti;
    const m = q.mirror();
    const info = q.grownInfo();
    const [cx, cz] = info.center.map(Math.floor);
    const nearest = (ok) => {
      let best = null;
      let bd = Infinity;
      for (let z = cz - 60; z < cz + 60; z++)
        for (let x = cx - 60; x < cx + 60; x++) {
          if (x < 2 || z < 2 || x > 252 || z > 252 || !ok(x, z)) continue;
          const d = (x - cx) ** 2 + (z - cz) ** 2;
          if (d < bd) {
            bd = d;
            best = [x, z];
          }
        }
      return best;
    };
    const around = (x, z, r, f) => {
      let n = 0;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (f(x + dx, z + dz)) n++;
      return n;
    };
    const open = (x, z) => !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z) && !m.tree(x, z);
    const hall = [...m.buildings.values()].find((b) => b.def === 'town-hall');
    const stork = q.birds?.().stork ?? null;
    return {
      roofs: stork ? [stork[0], stork[1]] : info.street,
      stork: stork ? [stork[0], stork[1]] : info.street,
      hall: hall ? [hall.x + 1, hall.z + 1] : info.center,
      door: info.door ? [info.door.x, info.door.z] : info.street,
      meadow: nearest(
        (x, z) => m.terrain(x, z) === 1 && around(x, z, 2, (a, b) => m.terrain(a, b) === 1 && open(a, b)) >= 18,
      ),
    };
  });
  console.log(query, JSON.stringify(spots));
  for (const [name, spot, hour, dist, turn, tilt, prepare] of mine) {
    const at = spots[spot];
    if (!at) {
      console.log('no spot for', name);
      continue;
    }
    await page.evaluate(
      ([x, z, d, tn, tl, h]) => {
        window.__qoti.setHour(h);
        window.__qoti.look(x, z, d, tn, tl);
      },
      [at[0], at[1], dist, turn, tilt, hour],
    );
    if (prepare === 'moon')
      await page.evaluate(() => {
        const [x, , z] = window.__qoti.moon().at;
        window.__qoti.face(x, z);
      });
    else if (prepare) {
      const to = await page.evaluate((p) => window.__qoti.birdsShow?.(p) ?? null, prepare);
      if (to)
        await page.evaluate(
          ([x, z, d, tn, tl]) => window.__qoti.look(x, z, d, tn, tl),
          [to[0], to[1], to[2] ?? dist, to[3] ?? turn, to[4] ?? tilt],
        );
    }
    await page.waitForTimeout(wait);
    const stats = await page.evaluate(() => {
      const s = window.__qoti.stats();
      const lt = window.__qoti.layerTriangles?.() ?? {};
      return { draws: s.drawCalls, tris: s.triangles, mode: s.mode, birds: lt.birds ?? 0, sky: lt.sky ?? 0 };
    });
    console.log(prefix, quality, name, JSON.stringify(stats));
    if (!noShot) await page.screenshot({ path: `${out}/${prefix}-${name}.jpg`, type: 'jpeg', quality: 82 });
  }
  await page.close();
}
await browser.close();
