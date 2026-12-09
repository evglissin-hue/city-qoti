// P9E shots (a script, not a spec): the folk on the grown fixture, before and after the human figure,
// from the same cameras. Timed runs open the fixture (23:00), run the sim at speed 3 to each shot's
// hour with the camera parked on empty ground, pause, and shoot where the most folk are out; staged
// runs (a bench, the festival's ring, the harvest supper's tables, a wedding) need no clock.
//   QOTI_CLIENT_PORT=5295 QOTI_RELAY_PORT=8905 npm run dev
//   QOTI_PREFIX=p9e-before QOTI_CAMS=/tmp/cams.json node apps/client/e2e/p9e-shots.mjs [run ...] [shot ...]
// Runs: summer, winter, rain (timed), staged. The cameras found on a run are kept in QOTI_CAMS (a JSON
// file) and used again when it has them, so an after is shot from its before's camera.
// 1280 x 720 JPEG (quality 85) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5295}`;
const args = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p9e-after';
const wait = Number(process.env.QOTI_WAIT ?? 5000);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const camsFile = process.env.QOTI_CAMS ?? '';
const cams = camsFile && existsSync(camsFile) ? JSON.parse(readFileSync(camsFile, 'utf8')) : {};

// Timed shots: [name, hour, spot, distance, tilt]. Spots: crowd (where the most folk are out),
// street (the shops' middle), walk (beside one grown-up, the near level).
// Staged shots: [name, stage, hour, distance, tilt, turn].
const RUNS = {
  summer: {
    query: '&season=summer&day=3&weather=clear',
    shots: [
      ['street-0800', 8, 'crowd', 10, -0.3],
      ['street-0800-close', 8, 'crowd', 5, -0.42],
      ['market-noon', 12, 'street', 11, -0.3],
      ['market-noon-close', 12, 'crowd', 5, -0.42],
      ['walk-near', 12, 'walk', 0, 0],
    ],
  },
  winter: {
    query: '&season=winter&day=3&weather=snow',
    weather: 'snow',
    season: 3,
    shots: [
      ['winter-street', 10, 'crowd', 10, -0.3],
      ['winter-close', 10, 'crowd', 5, -0.42],
    ],
  },
  rain: {
    query: '&season=spring&day=3&weather=rain',
    weather: 'rain',
    shots: [
      ['rain-street', 10, 'crowd', 10, -0.3],
      ['rain-close', 10, 'crowd', 5, -0.42],
    ],
  },
  staged: {
    query: '&season=summer&day=3&weather=clear',
    staged: [
      ['bench', 'bench', 12, 4.5, -0.42, 0],
      ['bench-wide', 'bench', 12, 10, -0.3, 0],
      ['festival-ring', 'ring', 14, 6.5, -0.35, 0],
      ['festival-ring-wide', 'ring', 14, 13, -0.3, 0],
      ['supper-night', 'supper', 20.5, 7, -0.3, 0.5],
      ['supper-night-close', 'supper', 20.5, 4.5, -0.42, 0.5],
      ['wedding', 'wedding', 17.5, 6.5, -0.35, 0],
    ],
  },
};
const runNames = args.filter((a) => a in RUNS);
const shotNames = args.filter((a) => !(a in RUNS));
const wanted = (name) => !shotNames.length || shotNames.some((o) => name.startsWith(o));

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

async function open(run) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}${run.query}`);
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
  return page;
}

async function shoot(page, name, at, yaw, dist, tilt, hour) {
  const cur = await page.evaluate(() => window.__qoti.renderer().rig.look.yaw);
  await page.evaluate(
    ([x, z, d, tl, tn, h]) => {
      window.__qoti.setHour(h);
      // `look` adds the half tile; the spots are world tiles.
      window.__qoti.look(x - 0.5, z - 0.5, d, tn, tl);
    },
    [at[0], at[1], dist, tilt, yaw - cur, hour],
  );
  await page.waitForTimeout(wait);
  const file = `${out}/${prefix}-${name}.jpg`;
  await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 240000 });
  const st = await page.evaluate(() => {
    const s = window.__qoti.stats();
    const d = window.__qoti.renderer().layer?.('agents')?.drawn;
    return { draws: s?.drawCalls, tris: s?.triangles, drawn: d ? { ...d } : null };
  });
  console.log(file, JSON.stringify(at.map((v) => +v.toFixed(2))), JSON.stringify(st));
}

for (const [runName, run] of Object.entries(RUNS)) {
  if (runNames.length && !runNames.includes(runName)) continue;
  const todo = [...(run.shots ?? []), ...(run.staged ?? [])].filter((s) => wanted(s[0]));
  if (!todo.length) continue;
  const page = await open(run);
  // The URL pins the look; the folk dress by the Mirror's calendar and weather, so set them too.
  const keepLook = async () => {
    await page.evaluate(
      ([weather, season]) => {
        const m = window.__qoti.mirror();
        if (season !== null) m.clock.value = { ...m.clock.value, season };
        if (weather && m.weather.value) m.weather.value = { ...m.weather.value, today: weather };
      },
      [run.weather ?? null, run.season ?? null],
    );
  };
  const start = await page.evaluate(() => {
    const c = window.__qoti.mirror().clock.value;
    return c.day * 24 + c.hour + c.minute / 60;
  });
  for (const [name, hour, spot, dist, tilt] of run.shots ?? []) {
    if (!wanted(name)) continue;
    // The next time the clock reads the shot's hour: park the camera and run the sim there.
    const target = Math.floor(start / 24) * 24 + hour + (start % 24 > hour ? 24 : 0);
    const now = await page.evaluate(() => {
      const c = window.__qoti.mirror().clock.value;
      return c.day * 24 + c.hour + c.minute / 60;
    });
    if (now < target) {
      await page.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
      await page.waitForFunction(
        (tg) => {
          const c = window.__qoti.mirror().clock.value;
          return c.day * 24 + c.hour + c.minute / 60 >= tg;
        },
        target,
        { timeout: 1800000, polling: 250 },
      );
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
      await page.waitForTimeout(1500);
    }
    await keepLook();
    if (spot === 'walk') {
      // Beside the grown-up out walking with the most company: the walk's own camera, the near level.
      const id = await page.evaluate(() => {
        const m = window.__qoti.mirror();
        const L = m.agents.latest;
        let best = null;
        let bn = -1;
        for (let o = 0; o + 8 <= L.length; o += 8) {
          const r = m.residents.get(L[o]);
          if (!r || r.stage !== 'adult' || L[o + 5] !== 1) continue;
          let n = 0;
          for (let q = 0; q + 8 <= L.length; q += 8)
            if ((L[o + 1] - L[q + 1]) ** 2 + (L[o + 2] - L[q + 2]) ** 2 < 9) n++;
          if (n > bn) {
            bn = n;
            best = L[o];
          }
        }
        return best;
      });
      console.log('walk with', id);
      if (id === null) continue;
      await page.evaluate((h) => window.__qoti.setHour(h), hour);
      await page.evaluate((r) => window.__qoti.renderer().walkWith(r), id);
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));
      await page.waitForTimeout(9000);
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
      await page.waitForTimeout(2500);
      const file = `${out}/${prefix}-${name}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 240000 });
      console.log(file);
      await page.evaluate(() => window.__qoti.renderer().walkWith(null));
      continue;
    }
    let cam = cams[name];
    if (!cam) {
      if (spot === 'street') {
        cam = { at: (await page.evaluate(() => window.__qoti.grownInfo())).street, yaw: 0.5 };
      } else {
        // Where the most folk are out within four tiles of one of them.
        const c = await page.evaluate(() => {
          const L = window.__qoti.mirror().agents.latest;
          let best = null;
          let bn = -1;
          for (let o = 0; o + 8 <= L.length; o += 8) {
            let n = 0;
            let sx = 0;
            let sz = 0;
            for (let q = 0; q + 8 <= L.length; q += 8) {
              if ((L[o + 1] - L[q + 1]) ** 2 + (L[o + 2] - L[q + 2]) ** 2 > 16) continue;
              n++;
              sx += L[q + 1];
              sz += L[q + 2];
            }
            if (n > bn) {
              bn = n;
              best = [sx / n, sz / n, n];
            }
          }
          return best;
        });
        console.log(name, 'crowd', JSON.stringify(c));
        cam = {
          at: c ? [c[0], c[1]] : (await page.evaluate(() => window.__qoti.grownInfo())).street,
          yaw: 0.5,
        };
      }
      cams[name] = cam;
    }
    await shoot(page, name, cam.at, cam.yaw, dist, tilt, hour);
  }
  let benchAt = null;
  let ringAt = null;
  for (const [name, stage, hour, dist, tilt, turn] of run.staged ?? []) {
    if (!wanted(name)) continue;
    let at;
    if (stage === 'bench') {
      // The folk showcase: two benches with sitters, a chat, two walkers who wave.
      if (!benchAt) {
        const g = cams.benchGround ?? (await page.evaluate(() => window.__qoti.findOpenGround(9)));
        cams.benchGround = g;
        const from = g?.from ?? [52, 104];
        const r = await page.evaluate(([x, z]) => window.__qoti.folkShowcase(x + 4, z + 1), from);
        benchAt = [r.center[0] + 1.6, r.center[1] + 1.2];
        await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));
        await page.waitForTimeout(7000);
      }
      at = benchAt;
    } else if (stage === 'ring') {
      // The seasons showcase stands a festival site in this Mirror; every resident dances at it.
      if (!ringAt) {
        const sc = await page.evaluate(() => window.__qoti.seasonsShowcase());
        const f = sc.spots.find((p) => p[0] === 'festival');
        ringAt = f ? [f[1], f[2]] : sc.center;
        await page.evaluate(() => window.__qoti.festivalLive?.(true));
        await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));
        await page.waitForTimeout(9000);
      }
      at = ringAt;
    } else {
      // A moment started now in this client's view (the harvest supper's tables, a wedding).
      const plan = await page.evaluate((k) => {
        window.__qoti.moment(k, 0);
        const all = window.__qoti.moments();
        return all.find((p) => p.kind === k && p.key.endsWith('forced')) ?? all.find((p) => p.kind === k);
      }, stage);
      if (!plan?.at) {
        console.log(name, 'no moment planned');
        continue;
      }
      const back = stage === 'wedding' ? plan.outTicks + 30 : 0;
      await page.evaluate(([k, a]) => window.__qoti.moment(k, a), [stage, back]);
      await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 1 }));
      await page.waitForTimeout(4000);
      at = [plan.at[0] + 0.5, plan.at[1] + 0.5];
    }
    await shoot(page, name, at, 0.5 + turn, dist, tilt, hour);
  }
  await page.close();
}
if (camsFile) writeFileSync(camsFile, JSON.stringify(cams, null, 1));
await browser.close();
