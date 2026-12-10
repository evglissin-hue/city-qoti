// P9E shots (a script, not a spec): the folk on the grown fixture, before and after the human figure,
// from the same cameras. A run opens the fixture (23:00) and plays its steps in order: each step runs
// the sim at speed 3 to its hour with the camera parked on empty ground, pauses, and shoots. Timed
// steps shoot where the most folk are out, on the shops' street, or beside one grown-up on a walk;
// staged steps stand a scene in this client's Mirror first (benches with sitters, the festival's
// ring, the harvest supper's tables), with the folk who are out at that hour.
//   QOTI_CLIENT_PORT=5295 QOTI_RELAY_PORT=8905 npm run dev
//   QOTI_PREFIX=p9e-before QOTI_CAMS=/tmp/cams.json node apps/client/e2e/p9e-shots.mjs [run ...] [shot ...]
// Runs: summer, winter, rain. The cameras found on a run are kept in QOTI_CAMS (a JSON file) and
// used again when it has them, so an after is shot from its before's camera.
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

// Steps: [name, the sim's hour, spot, distance, the hour the light is set to (the sim's when left
// out), a turn of the camera about the spot (radians, a bench from its front)].
// Spots: crowd (where the most folk are out), group (the tightest knot of them, for a close look at
// the near level), street (the shops' middle), walk (beside one grown-up), bench, ring and supper
// (staged).
const RUNS = {
  summer: {
    query: '&season=summer&day=3&weather=clear',
    steps: [
      ['street-0800', 8, 'crowd', 8],
      ['street-0800-close', 8, 'crowd', 5],
      ['market-noon', 12, 'street', 9],
      ['market-noon-close', 12, 'crowd', 5],
      ['walk-near', 12, 'walk', 0],
      ['noon-near', 12, 'group', 2.6],
      ['bench', 12, 'bench', 4.5],
      ['bench-wide', 12, 'bench', 10],
      ['bench-front', 12, 'bench', 3.6, 12, Math.PI],
      ['festival-ring', 12, 'ring', 6.5, 14],
      ['festival-ring-wide', 12, 'ring', 13, 14],
      ['supper-night', 18.5, 'supper', 7, 20.5],
      ['supper-night-close', 18.5, 'supper', 4.5, 20.5],
    ],
  },
  winter: {
    query: '&season=winter&day=3&weather=snow',
    weather: 'snow',
    season: 3,
    steps: [
      ['winter-street', 10, 'crowd', 8],
      ['winter-close', 10, 'crowd', 5],
    ],
  },
  rain: {
    query: '&season=spring&day=3&weather=rain',
    weather: 'rain',
    steps: [
      ['rain-street', 10, 'crowd', 8],
      ['rain-close', 10, 'crowd', 5],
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
  // A dev server just started reloads the page once it has optimized its dependencies: wait until
  // the game has stayed live for a few seconds.
  for (let tries = 0; tries < 5; tries++) {
    await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
    await page.waitForTimeout(4000);
    const live = await page.evaluate(() => window.__qoti?.status() === 'live').catch(() => false);
    if (live) break;
  }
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

const clock = (page) =>
  page.evaluate(() => {
    const c = window.__qoti.mirror().clock.value;
    return c.day * 24 + c.hour + c.minute / 60;
  });
const speed = (page, v) => page.evaluate((s) => window.__qoti.submit({ t: 'time.setSpeed', speed: s }), v);

async function shoot(page, name, at, yaw, dist, hour) {
  const cur = await page.evaluate(() => window.__qoti.renderer().rig.look.yaw);
  await page.evaluate(
    ([x, z, d, tn, h]) => {
      window.__qoti.setHour(h);
      // `look` adds the half tile; the spots are world tiles. The turn is relative; the tilt is the game's own.
      window.__qoti.look(x - 0.5, z - 0.5, d, tn, 0);
    },
    [at[0], at[1], dist, yaw - cur, hour],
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

/** Where the most folk are out within four tiles of one of them: [x, z, how many]. */
const crowd = (page) =>
  page.evaluate(() => {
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

/** The one out of doors with the most company within a tile and a half, for a close look: [x, z, how many]. */
const group = (page) =>
  page.evaluate(() => {
    const L = window.__qoti.mirror().agents.latest;
    let best = null;
    let bn = -1;
    for (let o = 0; o + 8 <= L.length; o += 8) {
      let n = 0;
      for (let q = 0; q + 8 <= L.length; q += 8)
        if ((L[o + 1] - L[q + 1]) ** 2 + (L[o + 2] - L[q + 2]) ** 2 < 2.25) n++;
      if (n > bn) {
        bn = n;
        best = [L[o + 1], L[o + 2], n];
      }
    }
    return best;
  });

/** Open ground (no building, water or tree) for the folk showcase, the nearest such box to a point. */
const openGround = (page, near) =>
  page.evaluate(([sx, sz]) => {
    const m = window.__qoti.mirror();
    const free = (x, z) => !m.occupant(x, z) && !m.water(x, z) && !m.tree(x, z);
    let best = null;
    let bd = Infinity;
    for (let z0 = Math.floor(sz) - 30; z0 <= sz + 30; z0++)
      for (let x0 = Math.floor(sx) - 30; x0 <= sx + 30; x0++) {
        const d = (x0 + 5 - sx) ** 2 + (z0 + 4 - sz) ** 2;
        if (d >= bd) continue;
        let ok = true;
        for (let z = z0 - 1; ok && z <= z0 + 8; z++)
          for (let x = x0 - 1; ok && x <= x0 + 10; x++) ok = free(x, z);
        if (ok) [bd, best] = [d, [x0, z0]];
      }
    return best;
  }, near);

for (const [runName, run] of Object.entries(RUNS)) {
  if (runNames.length && !runNames.includes(runName)) continue;
  const todo = run.steps.filter((s) => wanted(s[0]));
  if (!todo.length) continue;
  const page = await open(run);
  // The URL pins the look; the folk dress by the Mirror's calendar and weather, so set them too.
  const keepLook = () =>
    page.evaluate(
      ([weather, season]) => {
        const m = window.__qoti.mirror();
        if (season !== null) m.clock.value = { ...m.clock.value, season };
        if (weather && m.weather.value) m.weather.value = { ...m.weather.value, today: weather };
      },
      [run.weather ?? null, run.season ?? null],
    );
  const start = await clock(page);
  const street = (await page.evaluate(() => window.__qoti.grownInfo())).street;
  let benchAt = null;
  let ringAt = null;
  let supperAt = null;
  for (const [name, hour, spot, dist, light = hour, turn = 0] of todo) {
    // The next time the clock reads the step's hour: park the camera and run the sim there.
    const target = Math.floor(start / 24) * 24 + hour + (start % 24 > hour ? 24 : 0);
    if ((await clock(page)) < target) {
      await page.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));
      await speed(page, 3);
      await page.waitForFunction(
        (tg) => {
          const c = window.__qoti.mirror().clock.value;
          return c.day * 24 + c.hour + c.minute / 60 >= tg;
        },
        target,
        { timeout: 1800000, polling: 250 },
      );
      await speed(page, 0);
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
      await page.evaluate((h) => window.__qoti.setHour(h), light);
      await page.evaluate((r) => window.__qoti.renderer().walkWith(r), id);
      await speed(page, 1);
      await page.waitForTimeout(9000);
      await speed(page, 0);
      await page.waitForTimeout(2500);
      const file = `${out}/${prefix}-${name}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 85, timeout: 240000 });
      console.log(file);
      await page.evaluate(() => window.__qoti.renderer().walkWith(null));
      continue;
    }
    let cam = cams[name];
    if (spot === 'bench') {
      // The folk showcase: two benches with sitters, a chat, two walkers who wave.
      if (!benchAt) {
        const g = cams.benchGround ?? (await openGround(page, street));
        cams.benchGround = g;
        console.log('bench ground', JSON.stringify(g));
        const r = await page.evaluate(([x, z]) => window.__qoti.folkShowcase(x + 4.5, z + 0.5), g ?? street);
        benchAt = [r.center[0] + 1.6, r.center[1] + 1.2];
        await speed(page, 1);
        await page.waitForTimeout(7000);
        await speed(page, 0);
      }
      // From the front the camera looks at the two benches themselves.
      cam = { at: turn ? [benchAt[0] + 0.4, benchAt[1] - 0.7] : benchAt, yaw: 0.5 + turn };
    } else if (spot === 'ring') {
      // The seasons showcase stands a festival site in this Mirror; every resident out dances at it.
      if (!ringAt) {
        const sc = await page.evaluate(() => window.__qoti.seasonsShowcase());
        const f = sc.spots.find((p) => p[0] === 'festival');
        ringAt = f ? [f[1], f[2]] : sc.center;
        await page.evaluate(() => window.__qoti.festivalLive?.(true));
        await speed(page, 1);
        await page.waitForTimeout(9000);
        await speed(page, 0);
      }
      cam = { at: ringAt, yaw: 0.5 };
    } else if (spot === 'supper') {
      // The harvest supper's tables, started now in this client's view; the farm folk out take their seats.
      if (!supperAt) {
        await page.evaluate(() => window.__qoti.festivalLive?.(false));
        const plan = await page.evaluate(() => {
          window.__qoti.moment('supper', 0);
          return window.__qoti.moments().find((p) => p.kind === 'supper');
        });
        if (!plan?.at) {
          console.log(name, 'no supper planned');
          continue;
        }
        await speed(page, 1);
        await page.waitForTimeout(8000);
        await speed(page, 0);
        supperAt = [plan.at[0] + 0.5, plan.at[1] + 0.5];
      }
      cam = { at: supperAt, yaw: 1 };
    } else if (!cam) {
      const c = spot === 'crowd' ? await crowd(page) : spot === 'group' ? await group(page) : null;
      if (spot !== 'street') console.log(name, spot, JSON.stringify(c));
      cam = { at: c ? [c[0], c[1]] : street, yaw: 0.5 };
      cams[name] = cam;
    }
    await shoot(page, name, cam.at, cam.yaw, dist, light);
  }
  await page.close();
}
if (camsFile) writeFileSync(camsFile, JSON.stringify(cams, null, 1));
await browser.close();
