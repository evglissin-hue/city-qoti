// P7C shots and listening log (a script, not a spec): the musicians' places on the grown valley at
// 10 and 25 tiles, by day and in the evening, and a winter street for the carolers.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_PREFIX=p7c-after QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7c-shots.mjs [shot ...]
//   QOTI_LISTEN=1 ... the same cameras with sound on: prints `__qoti.audio.playing()` at each, no shots.
// 1366 x 768 JPEG (quality 82) into docs/build/screenshots/<prefix>-<shot>.jpg, the interface hidden.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p7c-after';
const wait = Number(process.env.QOTI_WAIT ?? 6000);
const quality = process.env.QOTI_QUALITY ?? 'medium';
const listen = !!process.env.QOTI_LISTEN;

// place: [season, x, z] in tiles on the grown fixture (the market square, the well by the hall, the
// farmsteads, a street of homes), or what `__qoti.musicians()` says once the plan is in.
const PLACES = {
  market: ['summer', 150.5, 96],
  green: ['summer', 129.5, 91],
  fields: ['summer', 131, 114],
  street: ['winter', 131, 98.5],
};
// time: the pinned hour. The fields' piper is out 6 to 11, so the day is mid-morning.
const TIMES = { day: 10.5, evening: 19.25 };
const DISTANCES = [10, 25];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    ...(listen ? ['--autoplay-policy=no-user-gesture-required'] : []),
  ],
});
// A page a place: the fixture starts at 23:00 and the next day may bring rain, which keeps the players in.
for (const entry of Object.entries(PLACES)) {
  if (only.length && !only.some((o) => entry[0].startsWith(o))) continue;
  const season = entry[1][0];
  const places = [entry];
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=${quality}&season=${season}&day=3${listen ? '&audio' : ''}`,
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
  if (listen) {
    await page.mouse.click(683, 384);
    await page.waitForFunction(() => window.__qoti.audio.state() === 'running', null, { timeout: 60000 });
  }
  await page.addStyleTag({ content: '.game-ui { display: none !important; }' });
  for (const [name, [, px, pz]] of places) {
    for (const [time, hour] of Object.entries(TIMES)) {
      for (const dist of DISTANCES) {
        // The plan's own spot for the place, when the build has one (the after set).
        const at = await page.evaluate(
          ([n, h]) => {
            window.__qoti.setHour(h);
            return window.__qoti.musicians?.()?.find((m) => m.place === n || m.kind === n) ?? null;
          },
          [name, hour],
        );
        const x = at?.x ?? px;
        const z = at?.z ?? pz;
        await page.evaluate(([lx, lz, d]) => window.__qoti.look(lx, lz, d, 0.4, 0.08), [x, z, dist]);
        const shot = `${name}-${time}-${dist}`;
        if (listen) {
          // Long enough for a fade and a soundtrack handover.
          await page.waitForTimeout(Number(process.env.QOTI_WAIT ?? 9000));
          const p = await page.evaluate(() => {
            const a = window.__qoti.audio.playing();
            const c = window.__qoti.clock();
            return {
              clock: `day ${c.day} ${String(c.hour).padStart(2, '0')}:${String(c.minute ?? 0).padStart(2, '0')}`,
              track: a.track,
              live: a.live,
              ducks: a.ducks,
              spots: a.spots.map((s) => `${s.key}=${s.sound}@${s.level.toFixed(2)}`),
              musicians: a.musicians ?? undefined,
              ambience: a.ambience.map((v) => v.id).join(' '),
              cost: +window.__qoti.audio.cost().toFixed(2),
            };
          });
          console.log(shot, `pinned ${hour}`, JSON.stringify(p));
          continue;
        }
        await page.waitForTimeout(wait);
        const file = `${out}/${prefix}-${shot}.jpg`;
        await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
        console.log(file, JSON.stringify({ x, z, who: at?.who ?? null }));
      }
    }
  }
  await page.close();
}
await browser.close();
