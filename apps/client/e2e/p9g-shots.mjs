// P9G screenshot script (not a spec): the seven trees in a fresh valley. Needs the dev server:
//   QOTI_CLIENT_PORT=5297 QOTI_RELAY_PORT=8907 npm run dev
//   QOTI_CLIENT_PORT=5297 node apps/client/e2e/p9g-shots.mjs [scene ...]
// Scenes: valley (from above), willows (close, by the river), poplars (an avenue along the road,
// planted with real commands, then grown in this client's mirror only, since saplings take years),
// maples (a maple wood in autumn), picker (the Tree tool's species cards), map (the paper map).
// Saves docs/build/screenshots/p9g-<scene>.png (QOTI_OUT for another folder) and prints each scene's
// draws and triangles. Env: QOTI_SEED (p9g-trees), QOTI_QUALITY (high), QOTI_WAIT (ms a shot).
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const port = Number(process.env.QOTI_CLIENT_PORT ?? 5297);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const seed = process.env.QOTI_SEED ?? 'p9g-trees';
const quality = process.env.QOTI_QUALITY ?? 'high';
const wait = Number(process.env.QOTI_WAIT ?? 9000);
const only = process.argv.slice(2);
const want = (s) => !only.length || only.includes(s);

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

async function open(season, day) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript((root) => (window.__p9gRoot = root), process.cwd());
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
  await page.goto(
    `http://localhost:${port}/?debug&quality=${quality}&noguide&fixedres&season=${season}&day=${day}&weather=clear`,
  );
  await page.getByTestId('new-solo').click({ timeout: 240000 });
  await page.locator('.tf-more-options summary').click();
  await page.getByTestId('seed').fill(seed);
  await page.getByTestId('found-valley').click();
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  await page.waitForTimeout(2000);
  for (const name of ['Done', 'Close', 'Later']) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  return page;
}

/** The densest spot of a species (a 9 by 9 window), optionally near water. */
function densest(page, species, nearWater) {
  return page.evaluate(
    ([sp, wet]) => {
      const m = window.__qoti.mirror();
      const N = m.size;
      const L = m.layers;
      const [x0, z0, x1, z1] = m.meta.startArea;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      let best = -1;
      let at = null;
      for (let z = 6; z < N - 6; z += 2)
        for (let x = 6; x < N - 6; x += 2) {
          let n = 0;
          let w = 0;
          for (let dz = -4; dz <= 4; dz++)
            for (let dx = -4; dx <= 4; dx++) {
              const i = (z + dz) * N + x + dx;
              if (L.tree[i] >> 3 === sp) n++;
              if (L.water[i]) w++;
            }
          if (wet && !w) continue;
          const score = n * 10 - Math.hypot(x - cx, z - cz) * 0.2;
          if (score > best) {
            best = score;
            at = [x, z, n];
          }
        }
      return at;
    },
    [species, nearWater],
  );
}

async function shoot(page, name, at, dist, pitch, yaw, hour = 11) {
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  await page.evaluate(
    ([a, d, p, y, h]) => {
      const q = window.__qoti;
      q.setHour(h);
      const r = q.renderer();
      r.focus(a[0] + 0.5, a[1] + 0.5, d);
      r.rig.goal.pitch = (p * Math.PI) / 180;
      r.rig.goal.yaw = y;
      r.rig.snap();
      r.invalidate();
    },
    [at, dist, pitch, yaw, hour],
  );
  await page.waitForTimeout(wait);
  const st = await page.evaluate(() => {
    const s = window.__qoti.stats();
    return s ? { draws: s.drawCalls, tris: s.triangles } : null;
  });
  console.log(name, JSON.stringify(at), JSON.stringify(st));
  await page.screenshot({ path: `${out}/p9g-${name}.png` });
}

if (want('valley') || want('willows') || want('poplars') || want('picker') || want('map')) {
  const page = await open('summer', 20);
  const willow = await densest(page, 4, true);
  console.log('willow', JSON.stringify(willow));
  if (want('valley') && willow) await shoot(page, 'valley', willow, 90, 55, 0.4);
  if (want('willows') && willow) await shoot(page, 'willows', willow, 16, 30, 0.4);
  if (want('poplars')) {
    // The longest straight run of road near the start; poplars planted on both sides of it.
    const avenue = await page.evaluate(async () => {
      const q = window.__qoti;
      const m = q.mirror();
      const N = m.size;
      const L = m.layers;
      const [x0, z0, x1, z1] = m.meta.startArea;
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const free = (x, z) => {
        const i = z * N + x;
        return (
          x > 0 &&
          z > 0 &&
          x < N - 1 &&
          z < N - 1 &&
          !L.road[i] &&
          !L.water[i] &&
          !L.occupant[i] &&
          m.parcelUnlocked(x, z)
        );
      };
      let best = null;
      for (let z = 2; z < N - 2; z++)
        for (let x = 2; x < N - 2; x++)
          for (const [dx, dz] of [
            [1, 0],
            [0, 1],
          ]) {
            let n = 0;
            while (L.road[(z + dz * n) * N + x + dx * n] && n < 16) n++;
            if (n < 8 || !m.parcelUnlocked(x, z) || !m.parcelUnlocked(x + dx * (n - 1), z + dz * (n - 1)))
              continue;
            const score = n - Math.hypot(x - cx, z - cz) * 0.05;
            if (!best || score > best.score) best = { x, z, dx, dz, n, score };
          }
      if (!best) return null;
      const { x, z, dx, dz, n } = best;
      const rules = await import(`/@fs${window.__p9gRoot}/packages/sim/src/rules/tree.ts`);
      const planted = [];
      // One a tile apart on each side, as near the road as the verge's flowers and stones allow.
      for (let k = 0; k < n; k += 2)
        for (const side of [-1, 1])
          for (const off of [1, 2]) {
            const tx = x + dx * k + dz * side * off;
            const tz = z + dz * k + dx * side * off;
            if (!free(tx, tz) || L.tree[tz * N + tx] || !rules.canPlantTree(m, tx, tz).ok) continue;
            q.submit({ t: 'tree.plant', species: 'poplar', x: tx, z: tz });
            planted.push([tx, tz]);
            break;
          }
      q.submit({ t: 'time.setSpeed', speed: 1 });
      for (let k = 0; k < 40 && planted.length && !q.mirror().tree(...planted[0]); k++)
        await new Promise((r) => setTimeout(r, 250));
      q.submit({ t: 'time.setSpeed', speed: 0 });
      // Grown in this client's mirror alone (the look; the sim keeps its saplings).
      let ok = 0;
      const T = q.mirror().layers.tree;
      const seen = planted.map(([tx, tz]) => T[tz * N + tx]);
      console.log('planted values', JSON.stringify(seen), JSON.stringify(planted));
      for (const [tx, tz] of planted)
        if (T[tz * N + tx] >> 3 === 6) {
          q.paintLayer('tree', tx, tz, tx, tz, 6 * 8 + 3);
          ok++;
        }
      return {
        mid: [x + (dx * n) / 2, z + (dz * n) / 2],
        along: [dx, dz],
        planted: planted.length,
        ok,
        seen,
      };
    });
    console.log('avenue', JSON.stringify(avenue));
    if (avenue) await shoot(page, 'poplars', avenue.mid, 20, 24, avenue.along[0] ? 0.35 : Math.PI / 2 + 0.35);
  }
  if (want('map')) {
    const png = await page.evaluate(async () => {
      const ep = await import('/src/render/endpaper.ts');
      const input = ep.endpaperInput(window.__qoti.renderer().mirror);
      const w = new Worker(new URL('/src/worker/endpaper.worker.ts', location.href), { type: 'module' });
      const bitmap = await new Promise((res) => {
        w.onmessage = (e) => e.data?.bitmap && res(e.data.bitmap);
        w.postMessage({ type: 'draw', id: 1, size: 1400, input });
      });
      const c = document.createElement('canvas');
      c.width = bitmap.width;
      c.height = bitmap.height;
      c.getContext('2d').drawImage(bitmap, 0, 0);
      return c.toDataURL('image/png').split(',')[1];
    });
    writeFileSync(`${out}/p9g-map.png`, Buffer.from(png, 'base64'));
    console.log('map saved');
  }
  if (want('picker')) {
    await page.addStyleTag({ content: '.game-ui { display: revert !important; }' });
    await page.evaluate(() => window.__qoti.selectTool('tree', 'willow'));
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${out}/p9g-picker.png` });
    console.log('picker saved');
  }
  await page.close();
}

if (want('maples')) {
  const page = await open('autumn', Number(process.env.QOTI_AUTUMN_DAY ?? 6));
  const maple = await densest(page, 5, false);
  console.log('maple', JSON.stringify(maple));
  if (maple) await shoot(page, 'maples', maple, 22, 32, 0.8, 14);
  await page.close();
}
await browser.close();
