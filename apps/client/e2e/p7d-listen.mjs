// P7D listening log (a script, not a spec): the grown Village at 3x, `__qoti.audio.playing()` read
// every game hour (and at each chime hour's first minutes), then a wedding, the harvest supper and
// the first snow forced with `__qoti.moment` and listened to from their place.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7d-listen.mjs [day|wedding|supper|snow|baby ...] > log.txt
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const want = (n) => !only.length || only.includes(n);

const browser = await chromium.launch({
  timeout: 0,
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-dev-shm-usage',
  ],
});

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('crash', () => console.log('page crashed'));
  page.on('close', () => console.log('page closed'));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 200));
  });
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&audio&quality=low${query}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const label of ['Done', 'Close', 'Later']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  const vp = page.viewportSize();
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await page.waitForFunction(() => window.__qoti.audio.state() === 'running', null, { timeout: 30000 });
  return page;
}

const brief = (p) =>
  p
    ? [
        `music=${p.music}`,
        `track=${p.track ?? '-'}${p.recorded ? '(rec)' : ''}`,
        `live=${p.live ?? '-'}`,
        `ducks=${p.ducks.join('+') || '-'}`,
        `amb=${p.ambience
          .filter((a) => a.gain > 0.01)
          .map((a) => a.id + (a.recorded ? '*' : ''))
          .join(',')}`,
        `spots=${p.spots.map((s) => s.sound).join(',') || '-'}`,
      ].join(' ')
    : 'no engine';

const stamp = (c) => {
  const m = Math.floor(((c.tick % 200) / 200) * 60);
  return `${String(c.hour).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

async function sample(page, label = '') {
  const [c, p] = await page.evaluate(() => [window.__qoti.clock(), window.__qoti.audio.playing()]);
  console.log(`${label}d${c.day} ${stamp(c)} ${brief(p)}`);
  return c;
}

if (want('day')) {
  const page = await open('&season=summer&day=4');
  const hall = await page.evaluate(() => {
    const m = window.__qoti.mirror();
    const b = [...m.buildings.values()].find((x) => x.def === 'town-hall');
    return b ? { x: b.x + 1, z: b.z + 1 } : null;
  });
  console.log(
    '# day: town hall at',
    JSON.stringify(hall),
    'rank',
    await page.evaluate(() => window.__qoti.town()?.rank),
  );
  if (hall) await page.evaluate(({ x, z }) => window.__qoti.look(x, z, 18), hall);
  await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  let last = -1;
  let started = false;
  for (let i = 0; i < 600; i++) {
    const c = await page.evaluate(() => window.__qoti.clock());
    const h = c.hour;
    if (h === Number(process.env.QOTI_FROM ?? 7)) started = true;
    if (started && (h !== last || [8, 17, 21].includes(h))) {
      await sample(page);
      last = h;
    }
    if (started && h >= 22) break;
    await page.waitForTimeout(h === 8 || h === 17 || h === 21 ? 2500 : 5000);
  }
  await page.close();
}

for (const [kind, season, day] of [
  ['wedding', 'summer', 3],
  ['supper', 'autumn', 5],
  ['snow', 'winter', 2],
  ['baby', 'spring', 3],
]) {
  if (!want(kind)) continue;
  const page = await open(`&season=${season}&day=${day}`);
  const plan = await page.evaluate((k) => {
    window.__qoti.moment(k, 0);
    return window.__qoti.moments().find((p) => p.kind === k);
  }, kind);
  console.log(`# ${kind}:`, plan ? JSON.stringify({ key: plan.key, at: plan.at }) : 'none planned');
  if (plan?.at) await page.evaluate(([x, z]) => window.__qoti.look(x, z, 8), plan.at);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(4000);
    await sample(page, `${kind} `);
  }
  await page.close();
}
await browser.close();
