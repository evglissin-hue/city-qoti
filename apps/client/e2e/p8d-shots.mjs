// P8D shots (a script, not a spec): the hover cards on a small town, raised by real pointer moves.
//   QOTI_CLIENT_PORT=5284 QOTI_RELAY_PORT=8894 npm run dev
//   QOTI_CLIENT_PORT=5284 node apps/client/e2e/p8d-shots.mjs [out dir]
// Saves 2x shots clipped round each card: a top bar chip, a toolbar button with its key cap, a sign
// over a building, a merged group of signs, the peek on a building with a sign, and the road, lot,
// water, tree and decor cards. Prints what each card said.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5284}`;
const out = process.argv[2] ?? 'docs/build/screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`${base}/?debug&quality=low&noguide&clean&fixture=${process.env.QOTI_FIXTURE ?? 'hamlet'}`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
for (const label of ['Done', 'Close', 'Later', 'Thank you', 'Back to it']) {
  const b = page.getByRole('button', { name: label, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.mouse.move(5, 450);
await page.waitForTimeout(1500);

/** Saves a shot about 600 by 400 round a box (the card's), kept on the page. */
async function shot(name, box) {
  const w = 600;
  const h = 400;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const x = Math.max(0, Math.min(1440 - w, cx - w / 2));
  const y = Math.max(0, Math.min(900 - h, cy - h / 2));
  await page.screenshot({ path: `${out}/p8d-${name}.png`, clip: { x, y, width: w, height: h } });
}

/** Rests the pointer on a point and waits for a card; returns its box and text. */
async function rest(x, y, testid, wait = 1600) {
  await page.mouse.move(x - 30, y - 30);
  await page.mouse.move(x, y, { steps: 4 });
  await page.waitForTimeout(wait);
  const card = page.getByTestId(testid);
  if (!(await card.count())) {
    await page.waitForTimeout(2500);
    console.log('  late?', await card.count(), await page.evaluate(() => performance.now() | 0));
    if (!(await card.count())) return null;
  }
  const box = await card.boundingBox();
  if (!box) return null;
  return { box, text: (await card.innerText()).replace(/\s+/g, ' ') };
}

async function hover(name, x, y, testid) {
  let r = await rest(x, y, testid);
  if (!r) {
    console.log(name.padEnd(10), '(no card at first; once more)');
    await page.mouse.move(5, 450);
    await page.waitForTimeout(400);
    r = await rest(x, y, testid);
  }
  console.log(name.padEnd(10), r ? r.text : '(no card)');
  if (r)
    await shot(name, {
      x: Math.min(r.box.x, x),
      y: Math.min(r.box.y, y),
      width: Math.abs(r.box.x - x) + r.box.width,
      height: Math.abs(r.box.y - y) + r.box.height,
    });
  await page.mouse.move(5, 450);
  await page.waitForTimeout(400);
  return r;
}

const only = process.argv.slice(3);
const want = (n) => only.length === 0 || only.includes(n);

// A top bar chip and a toolbar button with a key cap.
if (want('chip')) {
  const chip = page.locator('.topbar [title*="Opens the Townsfolk"]').first();
  const b = await chip.boundingBox();
  if (b) await hover('chip', b.x + b.width / 2, b.y + b.height / 2, 'tip-card');
}
if (want('toolbar')) {
  const undo = page.locator('[data-tip*="Ctrl+Z"]').first();
  const b = await undo.boundingBox();
  if (b) await hover('toolbar', b.x + b.width / 2, b.y + b.height / 2, 'tip-card');
}

// The signs show once a trouble has held two game hours: run the clock until some do, then stop it.
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 3 }));
await page
  .waitForFunction(() => window.__qoti.renderer().layer('overlays').signsShown().signs >= 3, null, {
    timeout: 240000,
    polling: 1000,
  })
  .catch(() => console.log('few signs'));
await page.evaluate(() => window.__qoti.submit({ t: 'time.setSpeed', speed: 0 }));
await page.waitForTimeout(1500);
console.log(
  'shown',
  JSON.stringify(await page.evaluate(() => window.__qoti.renderer().layer('overlays').signsShown())),
);

// The signs: scan the screen for one, and for a group.
const signs = await page.evaluate(() => {
  const r = window.__qoti.renderer();
  const found = [];
  const seen = new Set();
  for (let y = 120; y < 800; y += 6)
    for (let x = 40; x < 1400; x += 6) {
      const hit = r.pickSign(x, y);
      if (hit && !seen.has(hit.building)) {
        seen.add(hit.building);
        found.push({ x, y, ...hit });
      }
    }
  return found;
});
console.log('signs', JSON.stringify(signs));
const single = signs.find((s) => s.group.length === 1);
const group = signs.find((s) => s.group.length > 1);
if (single && want('sign')) {
  await hover('sign', single.x + 3, single.y + 3, 'peek-card');
}
if (group && want('group')) await hover('group', group.x + 3, group.y + 3, 'peek-card');

// The peek on a building with a sign (its body, not the sign).
if (want('peek')) {
  const spot = await page.evaluate((found) => {
    const r = window.__qoti.renderer();
    // Below a sign: the roof of its building.
    for (const s of found)
      for (let dy = 25; dy < 90; dy += 5) {
        const e = r.pickEntity(s.x, s.y + dy);
        if (e?.kind === 'building' && e.id === s.building && !r.pickSign(s.x, s.y + dy))
          return { x: s.x, y: s.y + dy };
      }
    return null;
  }, signs);
  if (spot) await hover('peek', spot.x, spot.y, 'peek-card');
  else console.log('peek: no building with a sign in view');
}

// The ground: a road, a lot, water, a tree and a piece, found near the middle of the screen.
const ground = await page.evaluate(() => {
  const q = window.__qoti;
  const m = q.mirror();
  const r = q.renderer();
  const found = {};
  for (let y = 260; y < 760; y += 9)
    for (let x = 200; x < 1240; x += 9) {
      if (r.pickSign(x, y)) continue;
      const e = r.pickEntity(x, y);
      if (e) {
        if ((e.kind === 'tree' || e.kind === 'decor') && !found[e.kind]) found[e.kind] = { x, y };
        continue;
      }
      const t = r.pickTile(x, y);
      if (!t) continue;
      const i = t.z * m.size + t.x;
      if (!found.road && m.road(t.x, t.z)) found.road = { x, y };
      else if (!found.water && m.water(t.x, t.z)) found.water = { x, y };
      else if (
        !found.lot &&
        m.layers.lot[i] > 0 &&
        m.lots.get(m.layers.lot[i])?.buildingId &&
        !m.occupant(t.x, t.z)
      )
        found.lot = { x, y };
      else if (!found.field && m.layers.fieldOwner[i] > 0) found.field = { x, y };
    }
  return found;
});
console.log('ground', JSON.stringify(ground));
for (const k of ['road', 'lot', 'field', 'water', 'tree', 'decor'])
  if (ground[k] && want(k)) await hover(k, ground[k].x, ground[k].y, 'peek-card');

await browser.close();
