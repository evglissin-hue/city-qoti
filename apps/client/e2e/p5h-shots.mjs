// Screenshot script for P5H's decor (not a spec). Needs the client dev server:
//   QOTI_CLIENT_PORT=5291 QOTI_RELAY_PORT=8891 npm run dev -w @qoti/client
//   QOTI_CHROMIUM=/opt/pw-browsers/chromium node apps/client/e2e/p5h-shots.mjs <what> <prefix> [pieces]
// <what>: picker-hamlet, picker-village (both lenses, Hearth and Ledger), or scene (a yard and a green
// dressed with `pieces`, a comma list, close and mid, by day, golden hour and night). One scene a run:
// software rendering is about a second a frame.
import { chromium } from '@playwright/test';

const port = process.env.QOTI_CLIENT_PORT ?? '5291';
const what = process.argv[2] ?? 'picker-hamlet';
const prefix = process.argv[3] ?? 'docs/build/screenshots/p5h-before';
const pieces = (process.argv[4] ?? '').split(',').filter(Boolean);
const hours = (process.env.P5H_HOURS ?? '11,18.5,22').split(',').map(Number);
const quality = process.env.P5H_QUALITY ?? 'medium';
const browser = await chromium.launch({
  executablePath: process.env.QOTI_CHROMIUM || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => console.log('pageerror:', e.message));
page.on('console', (m) => process.env.P5H_DRY && console.log('console:', m.text().slice(0, 200)));
await page.addInitScript(() =>
  localStorage.setItem('qoti.settings.v1', JSON.stringify({ uiScale: 1, reducedMotion: true })),
);
const fixture = what === 'picker-village' ? 'village' : what === 'scene' ? 'grown' : 'hamlet';
const unlock = what === 'scene' ? '&unlock=decor' : '';
await page.goto(`http://localhost:${port}/?debug&clean&quality=${quality}&fixture=${fixture}${unlock}`);
await page.waitForFunction(() => window.__qoti?.status() === 'live', null, { timeout: 240000 });
await page.keyboard.press('Space');
const shot = async (name) => {
  await page.screenshot({ path: `${prefix}-${name}.jpg`, type: 'jpeg', quality: 82, timeout: 240000 });
  console.log('shot', name);
};

if (what.startsWith('picker')) {
  await page.evaluate(() => window.__qoti.focusStart(16, true));
  for (const lens of ['hearth', 'ledger']) {
    await page.evaluate((l) => {
      window.__qoti.setLens(l);
      window.__qoti.selectTool('decor', l === 'hearth' ? 'bench' : 'barrels');
    }, lens);
    await page.waitForTimeout(1500);
    const groups = await page.$$eval('[data-testid^=decor-group-]', (els) =>
      els.map((e) => e.getAttribute('data-testid')),
    );
    for (const g of groups.length ? groups : [null]) {
      if (g) await page.getByTestId(g).click();
      await page.waitForTimeout(600);
      const hint = await page.$('[data-testid^=variant-].locked');
      if (hint) await hint.hover();
      await page.waitForTimeout(400);
      await shot(`${what}-${lens}${g ? '-' + g.replace('decor-group-', '') : ''}`);
    }
  }
} else {
  // An open patch of ground near the start (no building, road, water, tree or lot), the pieces laid
  // in it in rows a tile and a half apart, the way a player might dress a green.
  const cols = Number(process.env.P5H_COLS ?? 5);
  const rows = Math.ceil(pieces.length / cols);
  const w = Math.ceil(cols * 1.5) + 1;
  const d = Math.ceil(rows * 1.5) + 1;
  const origin = await page.evaluate(
    ([w, d]) => {
      const q = window.__qoti;
      const m = q.mirror();
      const [x0, z0, x1, z1] = m.meta.startArea;
      const cx = Math.floor((x0 + x1) / 2);
      const cz = Math.floor((z0 + z1) / 2);
      const free = (x, z) =>
        !q.occupantAt(x, z) && !q.roadAt(x, z) && !q.waterAt(x, z) && !m.tree(x, z) && !q.zoneAt(x, z);
      for (let r = 0; r < 60; r++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const ox = cx + dx;
            const oz = cz + dz;
            let ok = true;
            for (let z = oz; z < oz + d && ok; z++) for (let x = ox; x < ox + w && ok; x++) ok = free(x, z);
            if (ok) return [ox, oz];
          }
      return null;
    },
    [w, d],
  );
  console.log('open ground at', origin);
  const spots = [];
  for (const [i, def] of pieces.entries()) {
    const x = origin[0] + 1 + (i % cols) * 1.5;
    const z = origin[1] + 1 + Math.floor(i / cols) * 1.5;
    await page.evaluate(
      ([dd, fx, fz, r]) => window.__qoti.submit({ t: 'decor.place', def: dd, fx, fz, rot: r }),
      [def, Math.round(x * 256), Math.round(z * 256), Number(process.env.P5H_ROT ?? 0)],
    );
    spots.push([x, z]);
    if (process.env.P5H_DRY) {
      await page.waitForTimeout(1200);
      const t = await page.evaluate(() => window.__qoti.ui().toasts.value.map((x) => x.text));
      if (t.length) console.log(def, '->', t.join(' | '));
    }
  }
  const placed = {
    at: spots.length
      ? [
          spots.reduce((t, p) => t + p[0], 0) / spots.length,
          spots.reduce((t, p) => t + p[1], 0) / spots.length,
        ]
      : [128, 128],
  };
  console.log('placed near', placed);
  await page.waitForTimeout(2500);
  const have = await page.evaluate(() => [...window.__qoti.mirror().decor.values()].map((d) => d.def));
  const missing = pieces.filter((p) => !have.includes(p));
  if (missing.length) console.log('not placed:', missing.join(', '));
  if (process.env.P5H_DRY) process.exit(0);
  await page.waitForTimeout(4000);
  const [x, z] = placed.at;
  // Close views of each pair of rows (P5H_PAIRS=1), so every piece is seen near.
  const pairs = [];
  if (process.env.P5H_PAIRS)
    for (let r = 0; r * cols < spots.length; r += 2) {
      const part = spots.slice(r * cols, (r + 2) * cols);
      pairs.push([
        part.reduce((t, p) => t + p[0], 0) / part.length,
        part.reduce((t, p) => t + p[1], 0) / part.length,
      ]);
    }
  // __qoti.look turns and tilts relative to the current view, so keep track and pass the change.
  let turned = 0;
  let tilted = 0;
  const look = async (px, pz, dist, tilt) => {
    const turn = Number(process.env.P5H_TURN ?? 0.6);
    await page.evaluate(
      ([a, b, dd, t, tl]) => window.__qoti.look(a, b, dd, t, tl),
      [px, pz, dist, turn - turned, tilt - tilted],
    );
    turned = turn;
    tilted = tilt;
    await page.waitForTimeout(3500);
  };
  for (const h of hours) {
    await page.evaluate((hh) => window.__qoti.setHour(hh), h);
    // Near views go inside the play clamp, as photo mode's free camera does.
    await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(true));
    for (const [i, [px, pz]] of pairs.entries()) {
      await look(px, pz, Number(process.env.P5H_NEAR ?? 5), -0.3);
      await shot(`near${i + 1}-${h}`);
    }
    await page.evaluate(() => window.__qoti.renderer().photo.setPhoto(false));
    await look(x, z, Number(process.env.P5H_CLOSE ?? 7), -0.25);
    await shot(`close-${h}`);
    await look(x, z, Number(process.env.P5H_MID ?? 16), 0);
    await shot(`mid-${h}`);
  }
}
await browser.close();
