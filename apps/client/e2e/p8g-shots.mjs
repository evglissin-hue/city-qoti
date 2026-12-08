// P8G shots (a script, not a spec): wildflowers seeded along a footpath with the Flowers brush, a
// dragged row of flower beds, and a close look, in a fresh standard valley at noon.
//   QOTI_CLIENT_PORT=5287 QOTI_RELAY_PORT=8897 npm run dev
//   QOTI_CLIENT_PORT=5287 node apps/client/e2e/p8g-shots.mjs [out dir]
// Saves p8g-wildflowers.png (about 16 tiles across), p8g-beds.png and p8g-close.png (about 9 tiles).
// Prints the frame's draw calls and triangles, and the decor layer's triangles, along the way.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = `http://localhost:${process.env.QOTI_CLIENT_PORT ?? 5287}`;
const out = process.argv[2] ?? 'docs/build/screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM ?? '/opt/pw-browsers/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
await page.route('**/api/**', (r) => r.abort());
await page.goto(`${base}/?debug&clean&noguide&fixedres&quality=medium&season=summer&day=4`);
await page.getByTestId('new-solo').click();
await page.locator('details.tf-more-options').evaluate((d) => (d.open = true));
await page.getByTestId('seed').fill(process.env.P8G_SEED ?? 'p8g-flowers');
await page.getByTestId('found-valley').click();
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 480000 });
for (const label of ['Done', 'Close', 'Later', 'Thank you', 'Back to it', 'Skip the guide']) {
  const b = page.getByRole('button', { name: label, exact: true });
  if (await b.count())
    await b
      .first()
      .click()
      .catch(() => {});
}
await page.evaluate(() => {
  window.__qoti.setHour(12);
  window.__qoti.setLens('hearth');
});

const snap = async (name) => {
  await page.addStyleTag({ content: '.game-ui { visibility: hidden !important; }' });
  await page.screenshot({ path: `${out}/p8g-${name}.png` });
};
const frame = async () => {
  await page.waitForTimeout(2500);
  return page.evaluate(() => {
    const s = window.__qoti.stats();
    return {
      draws: s.drawCalls,
      tris: s.triangles,
      decorTris: window.__qoti.layerTriangles()?.decor,
      decorDraws: window.__qoti.layerDraws()?.decor,
    };
  });
};
const px = async (x, z) => {
  const p = await page.evaluate(
    ([a, b]) => window.__qoti.screenOfFp(Math.round(a * 256), Math.round(b * 256)),
    [x, z],
  );
  if (!p) throw new Error('off screen ' + x + ',' + z);
  return p;
};

// Open ground: a clear box 18 wide and 12 deep near the start, off roads, water, trees, buildings.
const box = await page.evaluate(() => {
  const q = window.__qoti;
  const m = q.mirror();
  const free = (x, z) => !q.occupantAt(x, z) && !q.roadAt(x, z) && !q.waterAt(x, z) && !m.tree(x, z);
  const [a0, b0, a1, b1] = m.meta.startArea;
  const cx = Math.floor((a0 + a1) / 2);
  const cz = Math.floor((b0 + b1) / 2);
  for (let r = 0; r < 90; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        let ok = true;
        for (let z = cz + dz; z < cz + dz + 12 && ok; z++)
          for (let x = cx + dx; x < cx + dx + 18 && ok; x++) ok = free(x, z);
        if (ok) return [cx + dx, cz + dz];
      }
  return null;
});
console.log('box', JSON.stringify(box));
if (!box) throw new Error('no clear ground');
const [x0, z0] = [box[0] + 1, box[1] + 3];
const run = Array.from({ length: 16 }, (_, i) => [x0 + i, z0]);

/** Frames a spot so about `tiles` tiles span the screen. */
async function frameTiles(at, tiles) {
  let d = tiles * 1.15;
  for (let i = 0; i < 5; i++) {
    await page.evaluate(([x, z, dist]) => window.__qoti.focusTile(x, z, dist), [...at, d]);
    await page.waitForTimeout(600);
    const a = await page.evaluate(([x, z]) => window.__qoti.screenOf(x, z), at);
    const b = await page.evaluate(([x, z]) => window.__qoti.screenOf(x + 1, z), at);
    if (!a || !b) break;
    console.log('  across', (1440 / (b.x - a.x)).toFixed(1), 'at', d.toFixed(1));
    d = d * (tiles / (1440 / (b.x - a.x)));
  }
  await page.evaluate(([x, z, dist]) => window.__qoti.focusTile(x, z, dist), [...at, d]);
  await page.waitForTimeout(1200);
}
await frameTiles([x0 + 8, z0 + 2], 16);
console.log('before', JSON.stringify(await frame()));

// Cost mode (P8G_COST=beds26 or mix): the decor layer's draws and triangles for twenty-six flower
// beds, or six beds and about twenty wildflowers, in this frame; no shots.
if (process.env.P8G_COST) {
  const bedsRow = async (z, n) => {
    await page.evaluate(() => window.__qoti.selectTool('decor', 'flower-bed'));
    const a = await px(x0 + 1.5, z);
    const b = await px(x0 + 0.5 + n, z);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  if (process.env.P8G_COST === 'beds26') {
    await bedsRow(z0 + 0.5, 13);
    await bedsRow(z0 + 3.5, 13);
  } else {
    await bedsRow(z0 + 0.5, 6);
    await brushAlong(2.2, x0 + 1, x0 + 5, 0.2);
    await brushAlong(3.6, x0 + 1, x0 + 3, 0.2);
  }
  await page.evaluate(() => window.__qoti.selectTool(null));
  await page.mouse.move(5, 5);
  const q = await page.evaluate(() => [
    window.__qoti.decorOf('flower-bed').length,
    window.__qoti.decorOf('wildflowers').length,
  ]);
  console.log(
    'cost',
    process.env.P8G_COST,
    'beds, wildflowers',
    JSON.stringify(q),
    JSON.stringify(await frame()),
  );
  await browser.close();
  process.exit(0);
}

// A footpath, laid with the game's own command.
await page.evaluate((tiles) => {
  window.__qoti.submit({ t: 'road.paint', kind: 'path', tiles });
}, run);
await page.waitForTimeout(2500);

// Wildflowers with the real brush: drags along both sides of the path.
async function brushAlong(zOff, from, to, wiggle, zb = z0) {
  await page.evaluate(() => window.__qoti.selectTool('flowers'));
  const a = await px(from, zb + zOff);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const p = await px(t, zb + zOff + Math.sin(i * 1.3) * wiggle);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  }
  await page.mouse.up();
  await page.waitForTimeout(800);
}
await brushAlong(-1.3, x0 + 1, x0 + 5, 0.2);
await brushAlong(1.9, x0 + 6, x0 + 10, 0.2);
await brushAlong(-1.4, x0 + 10, x0 + 13, 0.2);
await page.evaluate(() => window.__qoti.selectTool(null));
console.log('wild count', await page.evaluate(() => window.__qoti.decorOf('wildflowers')?.length));
await page.mouse.move(5, 5);
await page.waitForTimeout(2500);
await snap('wildflowers');
console.log('wild', JSON.stringify(await frame()));

// A dragged row of flower beds (the Decor tool with the bed chosen), south of the path.
const bz = z0 + 6;
await frameTiles([x0 + 6, bz], 16);
await page.evaluate(() => window.__qoti.selectTool('decor', 'flower-bed'));
const b0 = await px(x0 + 1.5, bz + 0.5);
const b1 = await px(x0 + 6.5, bz + 0.5);
await page.mouse.move(b0.x, b0.y);
await page.mouse.down();
await page.mouse.move(b1.x, b1.y, { steps: 12 });
await page.mouse.up();
await page.evaluate(() => window.__qoti.selectTool(null));
await page.mouse.move(5, 5);
await page.waitForTimeout(2500);
console.log('beds', JSON.stringify(await page.evaluate(() => window.__qoti.decorOf('flower-bed'))));
await snap('beds');
console.log('all', JSON.stringify(await frame()));

// By a cottage door: a few drifts beside a small building, framed at about nine tiles.
const home = await page.evaluate(() => {
  const all = [...window.__qoti.mirror().buildings.values()];
  const b = all.find((x) => /cottage|house|home/.test(x.def)) ?? all[0];
  return b ? [b.x, b.z, b.def] : null;
});
console.log('home', JSON.stringify(home));
if (home) {
  await frameTiles([home[0] + 1, home[1] + 3], 9);
  await brushAlong(0.5, home[0] - 1, home[0] + 4, 0.15, home[1] + 3);
  await page.evaluate(() => window.__qoti.selectTool(null));
  await page.mouse.move(5, 5);
  await page.waitForTimeout(2500);
}
await snap('close');
await browser.close();
