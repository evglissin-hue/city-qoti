// P9K shots (a script, not a spec): the portraits in the real game, on the grown fixture.
//   QOTI_CLIENT_PORT=5301 QOTI_RELAY_PORT=8911 npm run dev
//   QOTI_CLIENT_PORT=5301 node apps/client/e2e/p9k-shots.mjs [shot ...]
// Shots: topbar, people, card, letter, storybook, same. JPEG about quality 85, under 400 KB, into
// docs/build/screenshots/p9k-<shot>.jpg (QOTI_OUT to change). `same` puts three or four residents'
// portraits beside a close shot of their own figure in the street.
import { statSync } from 'node:fs';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5301}`;
const out = process.env.QOTI_OUT ?? 'docs/build/screenshots';
const only = process.argv.slice(2);
const wanted = (name) => !only.length || only.includes(name);

const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});

async function saveJpeg(buffer, file) {
  for (let quality = 85; ; quality -= 3) {
    await sharp(buffer).jpeg({ quality, mozjpeg: true }).toFile(file);
    const kb = Math.round(statSync(file).size / 1024);
    if (kb < 395 || quality <= 70) {
      console.log(`saved ${file} (${kb} KB, quality ${quality})`);
      return;
    }
  }
}

async function open(scale = 1, width = 1440, height = 900) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
  await page.route('**/api/**', (r) => r.abort());
  await page.goto(
    `${base}/?debug&fixture=grown&noguide&fixedres&quality=medium&season=summer&day=3&weather=clear`,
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
  await page.addStyleTag({ content: '.debug-overlay { display: none !important; }' });
  await page.waitForTimeout(1500);
  return page;
}

const shoot = async (page, locator, name) => {
  // A clip of the page, not an element shot: the clock and the chips never sit still long enough.
  const box = await page.locator(locator).first().boundingBox();
  if (!box) return console.log(`no ${locator} for ${name}`);
  const buf = await page.screenshot({ clip: box, animations: 'disabled', timeout: 60000 });
  await saveJpeg(buf, `${out}/p9k-${name}.jpg`);
};

const page = await open(2, 1440, 900);

if (wanted('topbar')) {
  await page.evaluate(() => window.__qoti.setLens('ledger'));
  await page.waitForTimeout(600);
  await shoot(page, 'header.topbar', 'topbar');
}

if (wanted('people')) {
  await page.evaluate(() => window.__qoti.openPanel('people'));
  await page.waitForTimeout(800);
  await shoot(page, '[data-testid="people"]', 'people-panel');
  await page.evaluate(() => window.__qoti.openPanel(null));
}

/** A resident worth a close look: one with a hat or a beard, an adult, near the middle of town. */
const pickResidents = () =>
  page.evaluate(() => {
    const m = window.__qoti.mirror();
    return [...m.residents.values()].map((r) => ({
      id: r.id,
      name: `${r.given} ${r.family}`,
      stage: r.stage,
      job: r.jobId ? m.buildings.get(r.jobId)?.def : null,
    }));
  });

if (wanted('card')) {
  const all = await pickResidents();
  const who =
    all.find((r) => r.stage === 'adult' && r.job === 'bakery') ?? all.find((r) => r.stage === 'adult');
  await page.evaluate((id) => window.__qoti.select({ kind: 'resident', id }), who.id);
  await page.waitForTimeout(1200);
  await shoot(page, '[data-testid="resident-inspector"]', 'resident-card');
  await page.evaluate(() => window.__qoti.select(null));
}

if (wanted('letter')) {
  await page.evaluate(() => window.__qoti.openPanel('letters'));
  await page.waitForTimeout(800);
  const has = await page.locator('.story-card').count();
  console.log('story cards:', has);
  if (has) await shoot(page, '[data-testid="letters"]', 'letters');
  // The opened letter itself carries the character's portrait as its postage stamp.
  const envelope = page.locator('[data-testid^="envelope-"]');
  if (await envelope.count()) {
    await envelope.first().evaluate((e) => e.click());
    await page.waitForTimeout(900);
    await shoot(page, '[data-testid="story-letter"]', 'letter');
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => {
    window.__qoti.ui().storyLetter.value = null;
    window.__qoti.openPanel(null);
  });
}

if (wanted('storybook')) {
  await page.evaluate(() => window.__qoti.openPanel('storybook'));
  await page.waitForTimeout(1500);
  const folk = page.locator('[data-testid="storybook-folk"]');
  if (await folk.count()) {
    // The folk's faces are in the printed book, which only the print stylesheet shows.
    await page.emulateMedia({ media: 'print' });
    await folk.first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(800);
    await shoot(page, '[data-testid="storybook-folk"]', 'storybook');
    await page.emulateMedia({ media: 'screen' });
  } else {
    console.log('no storybook folk section; shooting the panel');
    await shoot(page, '[data-testid="storybook"]', 'storybook');
  }
  await page.evaluate(() => window.__qoti.openPanel(null));
}

await browser.close();
