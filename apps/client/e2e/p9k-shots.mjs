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

/**
 * Until the master wires it at merge, the agents layer builds its look without the resident's id and
 * names. With `wire`, the served agents layer is rewritten in the browser (the file on disk is not
 * touched) to take its input from render/lookInput.ts, as the portrait does.
 */
async function wireLook(page) {
  await page.route('**/src/render/layers/agents.ts*', async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    const from = 'const look = residentLook({';
    if (!body.includes(from)) console.log('agents layer: the look call moved; figure not wired');
    body =
      'import { lookInput as __p9kLook } from "/src/render/lookInput.ts";\n' +
      body.replace(from, 'const look = residentLook(r && ctx ? __p9kLook(ctx.mirror, r) : {');
    await route.fulfill({ response: res, body });
  });
}

async function open(scale = 1, width = 1440, height = 900, wire = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.log('pageerror:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)));
  await page.route('**/api/**', (r) => r.abort());
  if (wire) await wireLook(page);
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

const others = ['topbar', 'people', 'card', 'letter', 'storybook'].some(wanted);
const page = others ? await open(2, 1440, 900) : null;

if (others && wanted('topbar')) {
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

await page?.close();

if (wanted('same')) {
  // Each portrait beside a close shot of that resident's own figure in the street, mid-morning.
  const p = await open(1, 1280, 800, true);
  await p.evaluate(() => window.__qoti.look(8, 8, 30, 0, 0));
  await p.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
  await p.waitForFunction(
    () => {
      const c = window.__qoti.mirror().clock.value;
      return c.hour >= 10 && c.hour < 20;
    },
    null,
    { timeout: 1800000, polling: 250 },
  );
  await p.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
  await p.evaluate(() => window.__qoti.setHour(11));
  // A dry day, so nobody's face is under an umbrella (the folk dress by the Mirror's weather).
  await p.evaluate(() => {
    const m = window.__qoti.mirror();
    if (m.weather.value) m.weather.value = { ...m.weather.value, today: 'clear' };
  });
  await p.waitForTimeout(1500);
  // Grown-ups and elders out of doors, a few tiles from anyone else, so each fills their own frame.
  const picks = await p.evaluate(() => {
    const m = window.__qoti.mirror();
    const L = m.agents.latest;
    const out = [];
    for (let o = 0; o + 8 <= L.length && out.length < 4; o += 8) {
      const r = m.residents.get(L[o]);
      if (!r || r.stage === 'child' || L[o + 5] !== 1) continue;
      let near = 0;
      for (let q = 0; q + 8 <= L.length; q += 8)
        if (q !== o && (L[o + 1] - L[q + 1]) ** 2 + (L[o + 2] - L[q + 2]) ** 2 < 1.2) near++;
      if (near) continue;
      if (out.some((x) => (x.x - L[o + 1]) ** 2 + (x.z - L[o + 2]) ** 2 < 25)) continue;
      out.push({ id: L[o], x: L[o + 1], z: L[o + 2], name: `${r.given} ${r.family}` });
    }
    return out;
  });
  console.log('same person:', JSON.stringify(picks));
  const ui = await p.addStyleTag({ content: '.game-ui { visibility: hidden !important; }' });
  const tiles = [];
  for (const who of picks) {
    // Where the agents layer draws them, so the camera's middle is their feet.
    const at = await p.evaluate((id) => {
      const r = window.__qoti.renderer();
      const pos = r.layer('agents').positionOf(id);
      if (!pos) return null;
      r.rig.focus(pos.x, pos.z, 2.4);
      r.rig.rotateBy(0, -0.42);
      r.rig.snap();
      return pos;
    }, who.id);
    if (!at) continue;
    await p.waitForTimeout(3000);
    // The camera stops at its nearest; find their feet on screen and crop round them.
    const s = await p.evaluate((id) => {
      const pos = window.__qoti.renderer().layer('agents').positionOf(id);
      return pos && window.__qoti.screenOf(Math.floor(pos.x), Math.floor(pos.z));
    }, who.id);
    console.log(who.name, JSON.stringify(at), JSON.stringify(s));
    if (!s) continue;
    const x = Math.max(0, Math.min(1280 - 200, Math.round(s.x - 100)));
    const y = Math.max(0, Math.min(800 - 200, Math.round(s.y - 160)));
    const raw = await p.screenshot({ clip: { x, y, width: 200, height: 200 } });
    const fig = await sharp(raw).resize(400, 400, { kernel: 'lanczos3' }).png().toBuffer();
    tiles.push({ who, fig });
  }
  await ui.evaluate((e) => e.remove());
  await p.addStyleTag({
    content: '.resident-top svg.portrait { width: 200px !important; height: 200px !important; }',
  });
  for (const t of tiles) {
    await p.evaluate((id) => window.__qoti.select({ kind: 'resident', id }), t.who.id);
    await p.waitForTimeout(1200);
    const box = await p.locator('.resident-top svg.portrait').first().boundingBox();
    t.face = await p.screenshot({ clip: box });
  }
  await p.close();
  const W = 620;
  const composites = [];
  for (const [i, t] of tiles.entries()) {
    composites.push({ input: await sharp(t.fig).toBuffer(), left: 10, top: 10 + i * 420 });
    composites.push({ input: await sharp(t.face).toBuffer(), left: 410 + 5, top: 10 + i * 420 + 100 });
  }
  const sheet = await sharp({
    create: { width: W, height: 10 + tiles.length * 420, channels: 3, background: '#f6ecd6' },
  })
    .composite(composites)
    .png()
    .toBuffer();
  await saveJpeg(sheet, `${out}/p9k-same-person.jpg`);
}

await browser.close();
