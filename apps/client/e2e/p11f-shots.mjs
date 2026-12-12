// P11F shots (a script, not a spec; from P6E's): each wild animal in the grown fixture at the hours
// it keeps, close (4.5 tiles) and at the play camera (14 tiles, 45 degrees), the rabbit first.
//   QOTI_CLIENT_PORT=5283 QOTI_RELAY_PORT=5383 npm run dev
//   QOTI_PREFIX=p11f-before QOTI_CLIENT_PORT=5283 node apps/client/e2e/p11f-shots.mjs [shot prefixes]
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p11f-after';
const wait = Number(process.env.QOTI_WAIT ?? 6000);
const query = process.env.QOTI_QUERY ?? '';

// [name, spot, hour, distance, tilt, kind]: with a kind, the camera goes on to the nearest of that
// kind the wildlife layer drew (after shots only; P6E's `__qoti.wildlifeSpots`).
const SHOTS = [
  ['rabbit-near', 'meadow', 11.4, 4.5, -0.55, 'rabbit'],
  ['rabbit-play', 'meadow', 11.4, 14, -0.4, 'rabbit', 0.785],
  ['meadow-day-mid', 'meadow', 11.2, 20, -0.25],
  ['deer-near', 'edge', 6.9, 3.5, -0.55, 'deer', 0.6, 'photo'],
  ['deer-play', 'edge', 6.9, 14, -0.3, 'deer', 0.785],
  ['fox-near', 'field', 23.3, 4.5, -0.5, 'fox'],
  ['heron-near', 'river', 13.4, 4.5, -0.5, 'heron'],
  ['heron-play', 'river', 13.4, 14, -0.3, 'heron', 0.785],
];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=medium${query}`);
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
  const [x0, z0, x1, z1] = m.meta.startArea;
  const cx = Math.floor((x0 + x1) / 2);
  const cz = Math.floor((z0 + z1) / 2);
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
  return {
    edge: q.forestEdge(),
    meadow: nearest(
      (x, z) => m.terrain(x, z) === 1 && around(x, z, 2, (a, b) => m.terrain(a, b) === 1 && open(a, b)) >= 18,
    ),
    field: nearest((x, z) => around(x, z, 2, (a, b) => m.layers.fieldOwner[b * 192 + a] > 0) >= 8),
    river: nearest((x, z) => m.water(x, z) === 1 && around(x, z, 1, (a, b) => !m.water(a, b)) >= 2),
  };
});
console.log(JSON.stringify(spots));
for (const [name, spot, hour, dist, tilt, kind, pitch = 0.6, photo] of SHOTS) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const at = spots[spot];
  if (!at) {
    console.log('no spot for', name);
    continue;
  }
  await page.evaluate(
    ([x, z, d, tl, h]) => {
      window.__qoti.setHour(h);
      window.__qoti.look(x, z, d, 0, tl);
    },
    [at[0], at[1], dist, tilt, hour],
  );
  if (kind) {
    await page
      .waitForFunction(
        (k) => {
          // The software renderer runs at about a frame a second: move the animals' clock on.
          if (k !== 'fox') {
            if ((window.__qoti.wildlife?.()[k] ?? 0) > 0) return true;
            // Not out today (they are rare by design): look on the next day's plan.
            const w = (window.__p6eDays = (window.__p6eDays ?? 0) + 1);
            window.__qoti.wildlifeSkip(0, undefined, Math.floor(w / 3));
            return false;
          }
          if ((window.__qoti.wildlife?.()[k] ?? 0) > 0) {
            window.__qoti.wildlifeSkip(0, true);
            return true;
          }
          window.__qoti.wildlifeSkip(2);
          return false;
        },
        kind,
        {
          timeout: 90000,
          polling: 500,
        },
      )
      .catch(() => {});
    // The play camera (P6C): down to street level, 4.5 tiles.
    // Photo mode's free camera for a higher look over the wood's edge (it holds the moving layers
    // still, so it comes after the animal is found).
    if (photo) await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
    const near = await page.evaluate(
      ([k, x, z]) => {
        const all = (window.__qoti.wildlifeSpots?.() ?? []).filter((w) => w[0] === k);
        all.sort((a, b) => (a[1] - x) ** 2 + (a[2] - z) ** 2 - ((b[1] - x) ** 2 + (b[2] - z) ** 2));
        return all[0] ?? null;
      },
      [kind, at[0], at[1]],
    );
    if (!near) {
      console.log(
        'no',
        kind,
        'for',
        name,
        await page.evaluate(() => JSON.stringify(window.__qoti.wildlife())),
      );
      await page.evaluate(([tl]) => window.__qoti.renderer().rig.rotateBy(0, -tl), [tilt]);
      continue;
    }
    await page.evaluate(
      ([x, z, d, p]) => {
        const rig = window.__qoti.renderer().rig;
        rig.focus(x, z, d, p);
        rig.snap();
      },
      [near[1], near[2], dist, pitch],
    );
  }
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
  const wl = await page.evaluate(() => window.__qoti.wildlife?.() ?? null);
  const pl = await page.evaluate(() => window.__qoti.wildlifePlanned?.() ?? null);
  const later = await page.evaluate(() => Math.floor((window.__p6eDays ?? 0) / 3));
  if (later) console.log(`  (the plan of ${later} day(s) later)`);
  await page.evaluate(() => {
    window.__qoti.wildlifeSkip?.(0, false, 0);
    window.__p6eDays = 0;
  });
  await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(false));
  console.log(file, wl ? JSON.stringify(wl) : '', pl ? `planned ${JSON.stringify(pl)}` : '');
  // Back to the opening yaw for the next shot (look turns relative to the current view).
  await page.evaluate(([tl]) => window.__qoti.renderer().rig.rotateBy(0, -tl), [tilt]);
}
await browser.close();
