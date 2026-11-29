// P4A shots and word counts (a script, not a spec):
//   QOTI_CLIENT_PORT=5261 QOTI_RELAY_PORT=8871 npm run dev
//   QOTI_PREFIX=p4a-before node apps/client/e2e/p4a-shots.mjs [counts|shots]
// Opens the grown fixture, selects each subject and prints the visible words of its card; the
// shots set (granary, a resident and a place, in both lenses, by day and by lamplight) goes to
// docs/build/screenshots/<prefix>-*.jpg at 1366 x 768.
import { chromium } from '@playwright/test';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5261}`;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const prefix = process.env.QOTI_PREFIX ?? 'p4a-after';
const mode = process.argv[2] ?? 'counts';

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
const q = (fn, arg) => page.evaluate(fn, arg);

await page.goto(`${base}/?debug&clean&quality=medium&noguide&fixture=grown`);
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
    tavern: first((b) => b.def === 'tavern' && b.stage === 'built'),
    cottage: first((b) => b.def === 'cottage' && b.stage === 'built'),
    site: first((b) => b.stage === 'construction'),
    workshop: first((b) => b.trade && b.stage === 'built'),
    resident: resident?.id ?? null,
    place: [...m.places.values()].sort((a, b) => b.draw - a.draw)[0]?.id ?? null,
  };
});
console.log(JSON.stringify(subjects));

const selFor = (name, id) => ({
  kind: name === 'resident' ? 'resident' : name === 'place' ? 'place' : 'building',
  id,
});
async function card(name) {
  const id = subjects[name];
  if (id === null) {
    console.log(name, 'none');
    return;
  }
  await q((s) => window.__qoti.select(s), selFor(name, id));
  await page.waitForTimeout(1500);
  // The worker's detail answers a little later on a busy machine.
  if (name !== 'place' && name !== 'site') await page.waitForTimeout(8000);
  await page.waitForTimeout(500);
  const info = await q(() => {
    const el = document.querySelector(
      '[data-testid="building-inspector"],[data-testid="resident-inspector"],[data-testid="place-card"]',
    );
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
  });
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

if (mode === 'counts') {
  await q(() => window.__qoti.setLens('hearth'));
  for (const n of ['granary', 'tavern', 'cottage', 'site', 'workshop', 'resident', 'place']) await card(n);
} else if (mode === 'peek') {
  // Rest the pointer on a building, then on open ground; click bare ground with a card open.
  await q(() => window.__qoti.setLens('hearth'));
  await q((h) => window.__qoti.setHour(h), 11);
  await focus('granary');
  const where = await q((id) => {
    const b = window.__qoti.mirror().buildings.get(id);
    return window.__qoti.screenOf(b.x + 1, b.z + 1);
  }, subjects.granary);
  console.log('granary at', JSON.stringify(where));
  await page.mouse.move(where.x - 40, where.y - 40);
  await page.mouse.move(where.x, where.y);
  await page.waitForTimeout(1500);
  const peeked = await q(() => document.querySelector('[data-testid="peek-card"]')?.innerText ?? null);
  console.log('peek over building:', JSON.stringify(peeked));
  await page.screenshot({
    path: `${out}/${prefix}-13-peek-building.jpg`,
    type: 'jpeg',
    quality: 82,
    timeout: 240000,
  });
  // Open ground: nothing.
  await page.mouse.move(60, 600);
  await page.mouse.move(64, 604);
  await page.waitForTimeout(1500);
  console.log('peek over ground:', await q(() => !!document.querySelector('[data-testid="peek-card"]')));
  // Open the card, then click bare ground: the card closes.
  await q((s) => window.__qoti.select(s), selFor('granary', subjects.granary));
  await page.waitForTimeout(1500);
  console.log('card open:', await q(() => !!document.querySelector('[data-testid="building-inspector"]')));
  await page.mouse.click(64, 604);
  await page.waitForTimeout(800);
  console.log(
    'card after bare-ground click:',
    await q(() => !!document.querySelector('[data-testid="building-inspector"]')),
  );
  console.log('tile card after click:', await q(() => !!document.querySelector('[data-testid="inspector"]')));
} else if (mode === 'sizes') {
  // The granary and the resident at 1250 and 1440 px, and at 120% interface size.
  await q(() => window.__qoti.setLens('ledger'));
  let n = 20;
  for (const [w, scale] of [
    [1250, 1],
    [1440, 1],
    [1366, 1.2],
  ]) {
    await page.setViewportSize({ width: w, height: 768 });
    await q((s) => window.__qoti.setUiScale(s), scale);
    for (const name of ['granary', 'resident']) {
      await q((s) => window.__qoti.select(s), selFor(name, subjects[name]));
      await page.waitForTimeout(6000);
      const info = await q(() => {
        const el = document.querySelector(
          '[data-testid="building-inspector"],[data-testid="resident-inspector"]',
        );
        const r = el?.getBoundingClientRect();
        return r
          ? {
              w: Math.round(r.width),
              h: Math.round(r.height),
              bottom: Math.round(r.bottom),
              scrollH: el.scrollHeight,
              clientH: el.clientHeight,
            }
          : null;
      });
      console.log(`${w}px x${scale} ${name}`, JSON.stringify(info));
      n++;
      await page.screenshot({
        path: `${out}/${prefix}-${n}-${name}-${w}-x${scale}.jpg`,
        type: 'jpeg',
        quality: 82,
        timeout: 240000,
      });
    }
  }
} else {
  let n = 0;
  for (const name of ['granary', 'resident', 'place']) {
    for (const lens of ['hearth', 'ledger']) {
      for (const hour of [11, 21]) {
        await q((l) => window.__qoti.setLens(l), lens);
        await q((h) => window.__qoti.setHour(h), hour);
        await q((s) => window.__qoti.select(s), null);
        await focus(name);
        await q((s) => window.__qoti.select(s), selFor(name, subjects[name]));
        await page.waitForTimeout(2200);
        n++;
        const file = `${out}/${prefix}-${String(n).padStart(2, '0')}-${name}-${lens}-${hour === 11 ? 'day' : 'lamp'}.jpg`;
        await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 240000 });
        console.log('shot', file);
      }
    }
  }
}
await browser.close();
