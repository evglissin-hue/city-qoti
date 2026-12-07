// P7A listening log (a script, not a spec): what plays on the grown fixture by day, dusk and night
// over the green, at the street (4.5 tiles), at a farmstead (by day and at first light), and on a
// winter morning. Prints `__qoti.audio.playing()` per situation, with the game clock and the cost.
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev
//   QOTI_CLIENT_PORT=5291 node apps/client/e2e/p7a-listen.mjs [situation prefixes]
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5291}`;
const only = process.argv.slice(2);
const settle = Number(process.env.QOTI_WAIT ?? 5000);

// [name, place, hour, distance, query]
const SITUATIONS = [
  ['green-day', 'green', 11, 24, ''],
  ['green-dusk', 'green', 19.5, 24, ''],
  ['green-night', 'green', 23, 24, ''],
  ['village-far', 'green', 11, 60, ''],
  ['street-day', 'street', 11, 4.5, ''],
  ['street-dusk', 'street', 19, 4.5, ''],
  ['farm-day', 'farm', 11, 12, ''],
  ['farm-dawn', 'farm', 6, 12, ''],
  ['river-day', 'river', 13, 10, ''],
  ['winter-morning', 'street', 9, 6, '&season=winter&day=3'],
];

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(`${base}/?debug&fixture=grown&clean&noguide&fixedres&quality=low&audio${query}`);
  await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
  for (const label of ['Done', 'Close', 'Later']) {
    const b = page.getByRole('button', { name: label, exact: true });
    if (await b.count())
      await b
        .first()
        .click()
        .catch(() => {});
  }
  await page.mouse.click(683, 400);
  await page.waitForFunction(() => window.__qoti.audio.state() === 'running', null, { timeout: 30000 });
  const places = await page.evaluate(() => {
    const m = window.__qoti.mirror();
    const bs = [...m.buildings.values()];
    // The green, else the well or the market square: where the children play.
    const green =
      [...m.patterns.values()].find((p) => p.id === 'village-green')?.sites[0] ??
      bs.find((b) => b.def === 'well') ??
      bs.find((b) => b.def === 'market-square');
    const farm = bs.find((b) => b.def === 'farmstead');
    const home = bs.find((b) => b.def.includes('cottage') || b.def.includes('house'));
    let river = null;
    for (let z = 0; z < 192 && !river; z++)
      for (let x = 0; x < 192 && !river; x++) if (m.water(x, z) === 1) river = [x, z];
    return {
      green: green ? [green.x, green.z] : null,
      farm: farm ? [farm.x, farm.z] : null,
      street: home ? [home.x + 1, home.z + 1] : null,
      river,
    };
  });
  return { page, places };
}

const pages = new Map();
for (const [name, place, hour, dist, query] of SITUATIONS) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  if (!pages.has(query)) pages.set(query, await open(query));
  const { page, places } = pages.get(query);
  const at = places[place];
  if (!at) {
    console.log(name, 'no place', place);
    continue;
  }
  await page.evaluate(
    ([x, z, d, h, s]) => {
      // The fixture's clock stands still (paused); the audio reads it, so pin it to the hour (and the
      // season, for the winter morning) as the render's debug hour pins the light.
      const m = window.__qoti.mirror();
      m.clock.value = { ...m.clock.value, hour: Math.floor(h), minute: Math.round((h % 1) * 60), season: s };
      window.__qoti.setHour(h);
      window.__qoti.look(x, z, d, 0, 0);
    },
    [at[0], at[1], dist, hour, query.includes('winter') ? 3 : 0],
  );
  await page.evaluate(() => (window.__spotCost = {}));
  await page.waitForTimeout(settle);
  const log = await page.evaluate(() => {
    const p = window.__qoti.audio.playing();
    return {
      clock: window.__qoti.mirror().clock?.value ?? null,
      ambience: p?.ambience.map((a) => `${a.id} ${a.gain.toFixed(2)}${a.recorded ? '' : ' (synth)'}`),
      spots: p?.spots.map((s) => `${s.key} ${s.sound} ${s.level}`),
      music: p ? `${p.music} ${p.track ?? '-'}` : null,
      live: p?.live,
      cost: Math.round(window.__qoti.audio.cost() * 100) / 100,
      // A temporary probe (not committed in soundSpots.ts): the providers' mean ms per mix.
      providers: Object.fromEntries(
        Object.entries(window.__spotCost ?? {}).map(([k, v]) => [
          k,
          Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 1000) / 1000,
        ]),
      ),
    };
  });
  console.log(`## ${name} (${place} ${at.join(',')}, hour ${hour}, distance ${dist})`);
  console.log(JSON.stringify(log, null, 1));
}
await browser.close();
