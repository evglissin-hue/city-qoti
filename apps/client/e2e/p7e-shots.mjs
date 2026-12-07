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
// QOTI_PLAIN=1: the numbers' cameras, the same on any build: no prepare step, one shot a group and the opening camera.
const plain = !!process.env.QOTI_PLAIN;

// A shot: [name, spot, hour, distance, turn, tilt, prepare]. `prepare` names a step run in the page
// before the picture (after shots: bring a bird out, hold a kite up).
const GROUPS = [
  [
    '',
    [
      ['spring-roofs', 'roofs', 8.5, 13, 0, -0.45, 'stork'],
      ['spring-stork-near', 'stork', 9, 4.5, 0, -0.3, 'stork'],
      ['spring-stork-dawn', 'stork', 6.25, 4.5, 0, -0.3, 'clatter'],
    ],
  ],
  ['&season=summer&day=3&weather=clear', [['summer-meadow-dusk', 'meadow', 19.4, 14, 0, -0.45, 'swallows']]],
  [
    '&season=autumn&day=3&weather=clear',
    [
      ['autumn-sky', 'meadow', 7.6, 45, 0, 0, 'geese'],
      ['night-full', 'meadow', 23.5, 6, 0, -0.3, 'moon'],
      ['night-harvest', 'meadow', 21.6, 6, 0, -0.3, 'moon'],
      ['night-harvest-wide', 'hall', 20.75, 9, 0, -0.25, 'moon'],
    ],
  ],
  ['&season=autumn&day=6&weather=clear', [['night-waning', 'meadow', 3, 6, 0, -0.3, 'moon']]],
  ['&season=summer&day=6&weather=clear', [['night-crescent', 'meadow', 20.3, 6, 0, -0.3, 'moon']]],
  ['&season=summer&day=3&weather=clear', [['night-new', 'meadow', 23, 6, 0, -0.3, 'star']]],
  ['&season=spring&day=1&weather=clear', [['night-quarter', 'meadow', 21.5, 6, 0, -0.3, 'moon']]],
  ['&season=spring&day=3&weather=clear', [['night-silver', 'meadow', 23.5, 6, 0, -0.3, 'moon']]],
  [
    '&season=spring&day=4&weather=clear&wind=0.9',
    [
      ['windy-green', 'meadow', 14, 9, 0, -0.3, 'kites'],
      ['windy-hall', 'hall', 14.5, 7, 0, -0.3],
      ['hall-clock', 'hall', 15.25, 5.5, 0, -0.3, 'hallFront'],
    ],
  ],
  [
    '&season=winter&day=5&weather=frozen',
    [
      ['frost-street', 'door', 9, 4.5, 0, 0],
      ['frost-street-mid', 'door', 9.2, 22, 0, 0],
    ],
  ],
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
        (x, z) =>
          m.terrain(x, z) === 1 && around(x, z, 2, (a, b) => m.terrain(a, b) === 1 && open(a, b)) >= 18,
      ),
    };
  });
  console.log(query, JSON.stringify(spots));
  if (plain) {
    await page.evaluate(() => window.__qoti.focusStart());
    await page.waitForTimeout(wait);
    const o = await page.evaluate(() => window.__qoti.stats());
    console.log(
      prefix,
      quality,
      `opening${query}`,
      JSON.stringify({ draws: o.drawCalls, tris: o.triangles, mode: o.mode }),
    );
  }
  for (const [name, spot, hour, dist, turn, tilt, prepareStep] of plain ? mine.slice(0, 1) : mine) {
    const prepare = plain ? undefined : prepareStep;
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
    if (prepare === 'moon' || prepare === 'star') {
      // A clear view toward the moon (or, for the star, the bearing the page gives): open ground
      // under the camera and ahead of it, roofs a little way off for the skyline.
      const view = await page.evaluate(
        ([kind, d]) => {
          const q = window.__qoti;
          const m = q.mirror();
          const [mx, , mz] = kind === 'star' ? [0.4, 0, 0.9] : q.moon().at;
          const len = Math.hypot(mx, mz) || 1;
          const dx = mx / len;
          const dz = mz / len;
          const c = q.grownInfo().center;
          const clear = (x, z) => {
            const tx = Math.floor(x);
            const tz = Math.floor(z);
            return (
              tx > 2 &&
              tz > 2 &&
              tx < 189 &&
              tz < 189 &&
              !m.tree(tx, tz) &&
              !m.occupant(tx, tz) &&
              !m.water(tx, tz)
            );
          };
          let best = null;
          let score = -1;
          for (let z = c[1] - 40; z <= c[1] + 40; z += 2)
            for (let x = c[0] - 40; x <= c[0] + 40; x += 2) {
              let ok = true;
              for (let s = -d - 2; s <= 9 && ok; s++)
                for (const w of [-2, 0, 2]) if (!clear(x + dx * s - dz * w, z + dz * s + dx * w)) ok = false;
              if (!ok) continue;
              let roofs = 0;
              for (let s = 10; s <= 26; s += 2)
                for (const w of [-6, -3, 0, 3, 6])
                  if (m.occupant(Math.floor(x + dx * s - dz * w), Math.floor(z + dz * s + dx * w))) roofs++;
              if (roofs > score) {
                score = roofs;
                best = [x, z];
              }
            }
          return best ? [best[0], best[1], dx, dz] : null;
        },
        [prepare, dist],
      );
      if (view)
        await page.evaluate(
          ([x, z, dx, dz, d, tl, kind]) => {
            window.__qoti.look(x, z, d, 0, tl);
            window.__qoti.face(dx, dz);
            if (kind === 'star') window.__qoti.star(dx + dz * 0.12, dz - dx * 0.12);
          },
          [...view, dist, tilt, prepare],
        );
      else console.log('no clear view for', name);
    } else if (prepare === 'hallFront') {
      // In front of the town hall, looking at its clock face.
      await page.evaluate(() => {
        const hall = [...window.__qoti.mirror().buildings.values()].find((b) => b.def === 'town-hall');
        const a = (-hall.rot * Math.PI) / 2;
        window.__qoti.face(-Math.sin(a), -Math.cos(a));
      });
    } else if (prepare === 'geese') {
      // The skein crosses on some autumn days, morning or dusk: find the hour it is over the valley.
      let found = null;
      for (const h of [7.4, 7.9, 8.4, 17.9, 18.4, 18.9, 7, 8.8, 17.5, 19.3]) {
        await page.evaluate((hh) => window.__qoti.setHour(hh), h);
        await page.waitForTimeout(1500);
        const g = await page.evaluate(() => window.__qoti.birds().geese);
        if (g && g[0] > 20 && g[0] < 172 && g[1] > 20 && g[1] < 172) {
          found = g;
          break;
        }
      }
      if (found) {
        // The software renderer is slow to show a new hour: read where they are once it has.
        await page.waitForTimeout(3000);
        found = (await page.evaluate(() => window.__qoti.birds().geese)) ?? found;
        // They fly high: look at the ground behind them along the view, so the skein is mid picture.
        await page.evaluate(
          ([x, z, d, tn, tl]) => window.__qoti.look(x, z, d, tn, tl),
          [found[0], found[1], dist, turn, tilt],
        );
        await page.waitForTimeout(800);
        await page.evaluate(
          ([x, z, y, d]) => {
            const r = window.__qoti.renderer();
            const c = r.camera.position;
            const f = r.env.focus;
            const hx = f.x - c.x;
            const hz = f.z - c.z;
            const h = Math.hypot(hx, hz) || 1;
            const back = (y * h) / Math.max(1, c.y - f.y);
            window.__qoti.look(x + (hx / h) * back - 0.5, z + (hz / h) * back - 0.5, d, 0, 0);
          },
          [found[0], found[1], found[2], dist],
        );
      } else console.log('no geese on this day');
    } else if (prepare === 'kites') {
      // The doings showcase stands children on open ground by the view and has them all fly kites.
      await page.evaluate(() => {
        const [x0, z0, x1, z1] = window.__qoti.startArea();
        window.__qoti.look((x0 + x1) / 2, (z0 + z1) / 2, 90, 0, 0);
      });
      await page.waitForTimeout(1500);
      const show = await page.evaluate(() =>
        window.__qoti.doingsShowcase(['kite', 'kite', 'none', 'none', 'none', 'kite']),
      );
      if (show) {
        await page
          .waitForFunction(() => window.__qoti.windToys().kites > 0, null, { timeout: 60000 })
          .catch(() => console.log('no kites'));
        await page.evaluate(
          ([x, z, d, tn, tl]) => window.__qoti.look(x, z, d, tn, tl),
          [show.center[0], show.center[1], dist, turn, tilt],
        );
      } else console.log('no ground for the kites');
    } else if (prepare) {
      if (prepare === 'clatter')
        await page
          .waitForFunction(
            () => {
              if (window.__qoti.birds().clatter) {
                window.__qoti.birdsSkip(0.6, true);
                return true;
              }
              window.__qoti.birdsSkip(0.5);
              return false;
            },
            null,
            { timeout: 60000, polling: 400 },
          )
          .catch(() => console.log('no clatter'));
      await page.waitForTimeout(1500);
      const to = await page.evaluate(
        (p) => window.__qoti.birdsShow?.(p === 'clatter' ? 'stork' : p) ?? null,
        prepare,
      );
      if (to)
        await page.evaluate(
          ([x, z, d, tn, tl]) => window.__qoti.look(x, z, d, tn, tl),
          [to[0], to[1], dist, turn, tilt],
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
