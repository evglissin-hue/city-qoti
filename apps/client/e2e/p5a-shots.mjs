// P5A shots and word counts (a script, not a spec):
//   QOTI_CLIENT_PORT=5261 QOTI_RELAY_PORT=8871 npm run dev
//   QOTI_PREFIX=p5a-before node apps/client/e2e/p5a-shots.mjs [bar|cards|counts|all]
// Opens the grown fixture. `bar` shoots the top bar at 1250, 1366, 1440 and 2000 wide in both lenses
// by day and lamplight (the top 200 px only); `cards` shoots the granary, the cider maker, a tavern,
// a cottage, a site, a resident and a place at 1366 x 768 in the Ledger by day (and the cider maker
// by lamplight); `counts` prints each card's visible words at rest. Shots go to
// docs/build/screenshots/<prefix>-*.jpg.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5261}`;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p5a-after';
const mode = process.argv[2] ?? 'all';
const only = process.env.QOTI_ONLY ? process.env.QOTI_ONLY.split(',') : null;

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
const q = (fn, arg) => page.evaluate(fn, arg);

await page.goto(`${base}/?debug&clean&quality=${process.env.QOTI_QUALITY ?? 'low'}&noguide&fixture=grown`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.waitForTimeout(1500);
await q(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
await q(() => {
  for (const [n, v] of [
    ['festivalCard', null],
    ['raidCard', null],
    ['almanac', null],
    ['edition', null],
    ['chapter', false],
    ['letter', null],
    ['rankUp', null],
    ['storyLetter', null],
    ['seasonCard', null],
  ])
    try {
      window.__qoti.setUi(n, v);
    } catch {
      /* none */
    }
});
await page.evaluate(() => {
  for (const b of document.querySelectorAll('button'))
    if (/Thank you, Tobias|Back to it|Done/.test(b.textContent ?? '')) b.click();
});
await page.waitForTimeout(500);

const subjects = await q(() => {
  const m = window.__qoti.mirror();
  const bs = [...m.buildings.values()];
  const first = (f) => bs.find(f)?.id ?? null;
  const resident =
    [...m.residents.values()].find((r) => r.jobId && r.stage === 'adult') ?? [...m.residents.values()][0];
  return {
    granary: first((b) => b.def === 'granary' && b.stage === 'built'),
    cider: first((b) => b.trade === 'cider-maker' && b.stage === 'built'),
    tavern: first((b) => b.def === 'tavern' && b.stage === 'built'),
    cottage: first((b) => b.def === 'cottage' && b.stage === 'built'),
    site: first((b) => b.stage === 'construction'),
    workshop: first((b) => b.trade && b.trade !== 'cider-maker' && b.stage === 'built'),
    resident: resident?.id ?? null,
    place: [...m.places.values()].sort((a, b) => b.draw - a.draw)[0]?.id ?? null,
  };
});
console.log(JSON.stringify(subjects));

const selFor = (name, id) => ({
  kind: name === 'resident' ? 'resident' : name === 'place' ? 'place' : 'building',
  id,
});
const CARD =
  '[data-testid="building-inspector"],[data-testid="resident-inspector"],[data-testid="place-card"]';

async function open(name) {
  const id = subjects[name];
  if (id === null) return false;
  await q((s) => window.__qoti.select(s), selFor(name, id));
  await page.waitForTimeout(1500);
  // The worker's detail answers a little later on a busy machine.
  if (name !== 'place' && name !== 'site') await page.waitForTimeout(6000);
  return true;
}

async function count(name) {
  if (!(await open(name))) {
    console.log(name, 'none');
    return;
  }
  const info = await q((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const t = el.innerText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      lines: t,
      words: t
        .join(' ')
        .split(/\s+/)
        .filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
      h: el.getBoundingClientRect().height,
    };
  }, CARD);
  console.log(`=== ${name}: ${info?.words} words, ${Math.round(info?.h ?? 0)}px`);
  if (process.env.QOTI_LINES) for (const l of info?.lines ?? []) console.log('  | ' + l);
}

async function focus(name) {
  const where = await q(
    ([n, id]) => {
      const m = window.__qoti.mirror();
      if (n === 'resident') {
        const r = m.residents.get(id);
        const b = m.buildings.get(r.homeId);
        return [b.x, b.z];
      }
      if (n === 'place') {
        const p = m.places.get(id);
        const t = p.tiles[0];
        return [t % 256, Math.floor(t / 256)];
      }
      const b = m.buildings.get(id);
      return [b.x, b.z];
    },
    [name, subjects[name]],
  );
  await q(([x, z]) => window.__qoti.focusTile(x, z, 16), where);
  await page.waitForTimeout(1200);
}

const shoot = async (file, clip) => {
  await page.screenshot({ path: `${out}/${file}`, type: 'jpeg', quality: 82, timeout: 240000, clip });
  console.log('shot', file);
};

if (mode === 'counts' || mode === 'all') {
  await q(() => window.__qoti.setLens('hearth'));
  for (const n of ['granary', 'cider', 'tavern', 'cottage', 'site', 'workshop', 'resident', 'place'])
    await count(n);
  await q((s) => window.__qoti.select(s), null);
}

if (mode === 'measure') {
  // The one-row bar: at each width and lens, how much room the strip has and needs, and the bar's
  // height. A strip that needs more than it has overflows into its neighbors.
  const widths = (process.env.QOTI_WIDTHS ?? '1250,1366,1440,1599,1600,1699,1700,1799,1800,1899,1900,2000')
    .split(',')
    .map(Number);
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 768 });
    for (const lens of ['ledger', 'hearth']) {
      await q((l) => window.__qoti.setLens(l), lens);
      await page.waitForTimeout(700);
      const r = await q(() => {
        const mid = document.querySelector('.topbar-middle');
        const strip = mid?.firstElementChild;
        const bar = document.querySelector('.topbar');
        return {
          room: mid?.clientWidth,
          need: strip ? Math.ceil(strip.scrollWidth) : 0,
          stripW: strip ? Math.round(strip.getBoundingClientRect().width) : 0,
          barH: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
          cls: bar?.className.replace(/topbar panel one-row ?/, ''),
        };
      });
      console.log(
        `${w} ${lens}: room ${r.room} need ${r.need} (${r.need > r.room ? 'OVER' : 'ok'}) h ${r.barH} [${r.cls}]`,
      );
    }
  }
}

if (mode === 'bar' || mode === 'all') {
  // The bar alone, every width, both lenses, day and lamplight; a clip of the top of the screen.
  let n = 0;
  for (const w of [1250, 1366, 1440, 2000]) {
    await page.setViewportSize({ width: w, height: 768 });
    for (const lens of ['ledger', 'hearth']) {
      for (const hour of [11, 21]) {
        n++;
        if (only && !only.includes(String(n))) continue;
        await q((l) => window.__qoti.setLens(l), lens);
        await q((h) => window.__qoti.setHour(h), hour);
        await page.waitForTimeout(1500);
        const file = `${prefix}-bar-${String(n).padStart(2, '0')}-${w}-${lens}-${hour === 11 ? 'day' : 'lamp'}.jpg`;
        await shoot(file, { x: 0, y: 0, width: w, height: 150 });
      }
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

if (mode === 'cards' || mode === 'all') {
  let n = 0;
  await q(() => window.__qoti.setLens('ledger'));
  for (const [name, hour] of [
    ['cider', 11],
    ['cider', 21],
    ['granary', 11],
    ['tavern', 11],
    ['cottage', 11],
    ['site', 11],
    ['resident', 11],
    ['place', 21],
  ]) {
    n++;
    if (only && !only.includes(name)) continue;
    if (subjects[name] === null) continue;
    await q((h) => window.__qoti.setHour(h), hour);
    await q((s) => window.__qoti.select(s), null);
    await focus(name);
    await open(name);
    await page.waitForTimeout(800);
    await shoot(`${prefix}-card-${String(n).padStart(2, '0')}-${name}-${hour === 11 ? 'day' : 'lamp'}.jpg`);
  }
}
await browser.close();
